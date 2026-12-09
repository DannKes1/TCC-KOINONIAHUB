using KoinoniaHub.API.Aplicacao.DTOs.Requisicoes;
using KoinoniaHub.API.Aplicacao.DTOs.Respostas;
using KoinoniaHub.API.Aplicacao.Regras;
using KoinoniaHub.API.Aplicacao.Servicos.Interfaces;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Dominio.Interfaces.Repositorios;
using KoinoniaHub.API.Infraestrutura.Dados;
using Microsoft.EntityFrameworkCore;

namespace KoinoniaHub.API.Aplicacao.Servicos.Implementacoes
{
    public class ChamadaServico : IChamadaServico
    {
        private readonly IPresencaRepositorio _presencaRepositorio;
        private readonly IAulaRepositorio _aulaRepositorio;
        private readonly KoinoniaHubDbContext _db;
        private readonly RelogioIgreja _relogio;

        public ChamadaServico(IPresencaRepositorio presencaRepositorio, IAulaRepositorio aulaRepositorio, KoinoniaHubDbContext db, RelogioIgreja relogio)
        {
            _presencaRepositorio = presencaRepositorio;
            _aulaRepositorio = aulaRepositorio;
            _db = db;
            _relogio = relogio;
        }



        public async Task<List<ItemChamadaCompletaRespostaDto>> ObterChamadaCompletaAsync(int igrejaId, int aulaId)
        {
            var aula = await _aulaRepositorio.ObterPorIdAsync(igrejaId, aulaId);
            if (aula is null)
                throw new InvalidOperationException("Aula não encontrada para esta igreja.");

            var departamentoId = aula.Materia.DepartamentoId;

            // Alunos da aula (regra única, AlunoDaAula): matriculados na turma no dia da aula,
            // inclusive quem saiu depois dele, numa aula antiga reaberta, e quem já tem registro
            // nela (registro gravado antes da regra).
            var matriculas = await _db.AlunosDepartamentos
                .AsNoTracking()
                .Include(m => m.Pessoa)
                .Where(AlunoDaAula.DaAula(_relogio, aula))
                .Where(m =>
                    m.DepartamentoId == departamentoId &&
                    m.Departamento.IgrejaId == igrejaId &&
                    m.Pessoa.IgrejaId == igrejaId)
                .OrderBy(m => m.Pessoa.Nome)
                .ToListAsync();

            //  Presenças já registradas na aula
            var presencas = await _db.Presencas
                .AsNoTracking()
                .Where(p => p.AulaId == aulaId)
                .ToListAsync();

            var resposta = matriculas.Select(m =>
            {
                var p = presencas.FirstOrDefault(x => x.AlunoDepartamentoId == m.Id);

                return new ItemChamadaCompletaRespostaDto
                {
                    AlunoDepartamentoId = m.Id,
                    PessoaId = m.PessoaId,
                    NomeAluno = m.Pessoa.Nome,
                    Presente = p?.Presente ?? false,
                    Observacao = p?.Observacao,
                    Registrado = p is not null
                };
            }).ToList();

            return resposta;
        }
        public async Task<List<PresencaRespostaDto>> RegistrarAsync(int igrejaId, int aulaId, ChamadaRegistrarRequisicaoDto dto)
        {
            var aula = await _aulaRepositorio.ObterPorIdAsync(igrejaId, aulaId);
            if (aula is null)
                throw new InvalidOperationException("Aula não encontrada para esta igreja.");

            // RNF 32.2: somente aulas Em aberto permitem lançar ou alterar a chamada.
            if (aula.Situacao != SituacaoAula.EmAberto)
                throw new InvalidOperationException("Somente aulas Em aberto permitem lançar ou alterar a chamada.");

            var departamentoId = aula.Materia.DepartamentoId;

            var idsMatriculas = dto.Itens.Select(i => i.AlunoDepartamentoId).Distinct().ToList();

            var matriculas = await _db.AlunosDepartamentos
                .Include(m => m.Pessoa)
                .Include(m => m.Departamento)
                .Where(m =>
                    idsMatriculas.Contains(m.Id) &&
                    m.DepartamentoId == departamentoId &&
                    m.Departamento.IgrejaId == igrejaId &&
                    m.Pessoa.IgrejaId == igrejaId)
                .ToListAsync();

            if (matriculas.Count != idsMatriculas.Count)
                throw new InvalidOperationException("Uma ou mais matrículas são inválidas para esta aula/classe.");

            // RF32 / RNF 32.6: só aluno da aula recebe registro (regra única, AlunoDaAula): quem
            // estava matriculado no dia ou já tem registro nela. Tudo é validado antes de gravar:
            // com um item recusado, nem as presenças nem os visitantes mudam.
            var diaDaAula = AlunoDaAula.DiaDa(_relogio, aula);
            var comRegistro = (await _db.Presencas.AsNoTracking()
                    .Where(p => p.AulaId == aulaId && idsMatriculas.Contains(p.AlunoDepartamentoId))
                    .Select(p => p.AlunoDepartamentoId)
                    .ToListAsync())
                .ToHashSet();
            var foraDaAula = matriculas
                .Where(m =>
                    !comRegistro.Contains(m.Id) &&
                    !AlunoDaAula.Era(_relogio, m.DataMatricula, m.DataSaida, m.Ativo, diaDaAula))
                .Select(m => m.Pessoa.Nome)
                .OrderBy(n => n)
                .ToList();

            if (foraDaAula.Count > 0)
                throw new InvalidOperationException(AlunoDaAula.MensagemForaDaChamada(foraDaAula));

            if (dto.QuantidadeVisitantes.HasValue)
            {
                aula.QuantidadeVisitantes = Math.Max(0, dto.QuantidadeVisitantes.Value);
                await _db.SaveChangesAsync();
            }


            var respostas = new List<PresencaRespostaDto>();

            // Presente! : o [Required] do item garante o valor; item sem ele volta 400
            // pelo [ApiController] antes de a ação rodar (RNF 32.6).
            foreach (var item in dto.Itens)
            {
                var matricula = matriculas.First(m => m.Id == item.AlunoDepartamentoId);

                var existente = await _presencaRepositorio.ObterPorChaveAsync(aulaId, item.AlunoDepartamentoId);
                if (existente is null)
                {
                    var nova = new Presenca
                    {
                        AulaId = aulaId,
                        AlunoDepartamentoId = item.AlunoDepartamentoId,
                        Presente = item.Presente!.Value,
                        Observacao = item.Observacao
                    };

                    var criada = await _presencaRepositorio.CriarAsync(nova);

                    respostas.Add(new PresencaRespostaDto
                    {
                        Id = criada.Id,
                        AulaId = aulaId,
                        AlunoDepartamentoId = item.AlunoDepartamentoId,
                        PessoaId = matricula.PessoaId,
                        NomeAluno = matricula.Pessoa.Nome,
                        Presente = criada.Presente,
                        Observacao = criada.Observacao,
                        CriadoEm = criada.CriadoEm
                    });
                }
                else
                {
                    existente.Presente = item.Presente!.Value;
                    existente.Observacao = item.Observacao;

                    await _presencaRepositorio.AtualizarAsync(existente);

                    respostas.Add(new PresencaRespostaDto
                    {
                        Id = existente.Id,
                        AulaId = aulaId,
                        AlunoDepartamentoId = item.AlunoDepartamentoId,
                        PessoaId = matricula.PessoaId,
                        NomeAluno = matricula.Pessoa.Nome,
                        Presente = existente.Presente,
                        Observacao = existente.Observacao,
                        CriadoEm = existente.CriadoEm
                    });
                }
            }

            return respostas.OrderBy(r => r.NomeAluno).ToList();
        }

        public async Task<List<PresencaRespostaDto>> ListarAsync(int igrejaId, int aulaId)
        {
            var lista = await _presencaRepositorio.ListarPorAulaAsync(igrejaId, aulaId);

            return lista.Select(p => new PresencaRespostaDto
            {
                Id = p.Id,
                AulaId = p.AulaId,
                AlunoDepartamentoId = p.AlunoDepartamentoId,
                PessoaId = p.AlunoDepartamento.PessoaId,
                NomeAluno = p.AlunoDepartamento.Pessoa.Nome,
                Presente = p.Presente,
                Observacao = p.Observacao,
                CriadoEm = p.CriadoEm
            }).ToList();
        }
    }
}