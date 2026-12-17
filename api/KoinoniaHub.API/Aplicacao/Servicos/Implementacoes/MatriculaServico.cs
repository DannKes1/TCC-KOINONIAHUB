using KoinoniaHub.API.Aplicacao.DTOs.Requisicoes;
using KoinoniaHub.API.Aplicacao.DTOs.Respostas;
using KoinoniaHub.API.Aplicacao.Regras;
using System.Globalization;
using KoinoniaHub.API.Aplicacao.Servicos.Interfaces;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Dominio.Interfaces.Repositorios;
using KoinoniaHub.API.Infraestrutura.Dados;
using Microsoft.EntityFrameworkCore;

namespace KoinoniaHub.API.Aplicacao.Servicos.Implementacoes
{
    public class MatriculaServico : IMatriculaServico
    {
        private readonly IAlunoDepartamentoRepositorio _repositorio;
        private readonly KoinoniaHubDbContext _db;
        private readonly RelogioIgreja _relogio;

        // RNF 27.5: limite inferior da data de entrada, contra erro de digitação.
        public static readonly DateOnly DataEntradaMinima = new(2000, 1, 1);

        public MatriculaServico(IAlunoDepartamentoRepositorio repositorio, KoinoniaHubDbContext db, RelogioIgreja relogio)
        {
            _repositorio = repositorio;
            _db = db;
            _relogio = relogio;
        }

        public async Task<MatriculaRespostaDto> MatricularAsync(int igrejaId, int departamentoId, MatriculaCriarRequisicaoDto dto)
        {

            var dep = await _db.Departamentos.AsNoTracking()
                .FirstOrDefaultAsync(d => d.IgrejaId == igrejaId && d.Id == departamentoId);

            if (dep is null)
                throw new InvalidOperationException("Departamento não encontrado para esta igreja.");


            var pessoa = await _db.Pessoas.AsNoTracking()
                .FirstOrDefaultAsync(p => p.IgrejaId == igrejaId && p.Id == dto.PessoaId);

            if (pessoa is null)
                throw new InvalidOperationException("Pessoa não encontrada para esta igreja.");

            // Corretiva G6 (RNF 9.4 proposta): a lista de disponíveis já escondia a pessoa
            // inativa; a API passa a recusar também a matrícula pedida diretamente.
            PessoaInativa.Recusar(pessoa);

            var existenteAtiva = await _repositorio.ObterAtivaAsync(igrejaId, departamentoId, dto.PessoaId);
            if (existenteAtiva is not null)
                throw new InvalidOperationException("Esta pessoa já está matriculada (ativa) neste departamento.");

            // RF27 / RNF 27.5: sem data de entrada, vale o instante do registro.
            var dataMatricula = _relogio.AgoraUtc();
            if (dto.DataEntrada is DateOnly dataEntrada)
            {
                await ValidarDataEntradaAsync(departamentoId, dto.PessoaId, dataEntrada, matriculaIgnorada: null);
                dataMatricula = InstanteDaEntrada(dataEntrada);
            }

            var matricula = new AlunoDepartamento
            {
                PessoaId = dto.PessoaId,
                DepartamentoId = departamentoId,
                DataMatricula = dataMatricula,
                Ativo = true,
                Observacao = dto.Observacao
            };

            var criada = await _repositorio.CriarAsync(matricula);

            return new MatriculaRespostaDto
            {
                Id = criada.Id,
                PessoaId = pessoa.Id,
                NomePessoa = pessoa.Nome,
                DepartamentoId = dep.Id,
                NomeDepartamento = dep.Nome,
                Ativo = criada.Ativo,
                DataMatricula = criada.DataMatricula,
                DataSaida = criada.DataSaida,
                Observacao = criada.Observacao
            };
        }

        public async Task<List<AlunoDaClasseRespostaDto>> ListarAlunosDaClasseAsync(int igrejaId, int departamentoId)
        {
            var lista = await _repositorio.ListarAlunosDaClasseAsync(igrejaId, departamentoId);

            return lista.Select(m => new AlunoDaClasseRespostaDto
            {
                MatriculaId = m.Id,
                PessoaId = m.PessoaId,
                Nome = m.Pessoa.Nome,
                StatusPessoa = m.Pessoa.Situacao,
                MatriculaAtiva = m.Ativo,
                DataMatricula = m.DataMatricula,
                DataSaida = m.DataSaida
            }).ToList();
        }

        public async Task<bool> InativarMatriculaAsync(int igrejaId, int departamentoId, int matriculaId)
        {
            var matricula = await _repositorio.ObterPorIdAsync(igrejaId, departamentoId, matriculaId);
            if (matricula is null) return false;

            if (!matricula.Ativo) return true;

            matricula.Ativo = false;
            matricula.DataSaida = _relogio.AgoraUtc();

            await _repositorio.AtualizarAsync(matricula);
            return true;
        }

        // RF27 / CSU12 FA3 (RNFs 27.5 e 27.6): só matrícula ativa; a nova data não pode deixar
        // fora uma aula em que o aluno já tem registro. A correção substitui a data anterior.
        public async Task<AlunoDaClasseRespostaDto?> CorrigirDataEntradaAsync(int igrejaId, int departamentoId, int matriculaId, DateOnly dataEntrada)
        {
            var matricula = await _repositorio.ObterPorIdAsync(igrejaId, departamentoId, matriculaId);
            if (matricula is null) return null;

            if (!matricula.Ativo)
                throw new InvalidOperationException("Somente a data de entrada de uma matrícula ativa pode ser corrigida.");

            await ValidarDataEntradaAsync(departamentoId, matricula.PessoaId, dataEntrada, matriculaIgnorada: matricula.Id);

            var datasDasAulasComRegistro = await _db.Presencas.AsNoTracking()
                .Where(p => p.AlunoDepartamentoId == matricula.Id)
                .Select(p => p.Aula.Data)
                .ToListAsync();
            if (datasDasAulasComRegistro.Count > 0)
            {
                var primeiroRegistro = datasDasAulasComRegistro.Select(_relogio.DataLocal).Min();
                if (dataEntrada > primeiroRegistro)
                    throw new InvalidOperationException(
                        $"A nova data deixaria de fora o registro do aluno na aula de {Formatar(primeiroRegistro)}. Escolha uma data até {Formatar(primeiroRegistro)}.");
            }

            matricula.DataMatricula = InstanteDaEntrada(dataEntrada);
            await _repositorio.AtualizarAsync(matricula);

            return new AlunoDaClasseRespostaDto
            {
                MatriculaId = matricula.Id,
                PessoaId = matricula.PessoaId,
                Nome = matricula.Pessoa.Nome,
                StatusPessoa = matricula.Pessoa.Situacao,
                MatriculaAtiva = matricula.Ativo,
                DataMatricula = matricula.DataMatricula,
                DataSaida = matricula.DataSaida
            };
        }

        // RNF 27.5: dia civil, não futuro, não anterior ao limite e não anterior à saída de
        // outra matrícula da mesma pessoa na turma (a entrada no mesmo dia da saída vale).
        private async Task ValidarDataEntradaAsync(int departamentoId, int pessoaId, DateOnly dataEntrada, int? matriculaIgnorada)
        {
            if (dataEntrada > _relogio.HojeLocal())
                throw new InvalidOperationException("A data de entrada não pode ser futura.");

            if (dataEntrada < DataEntradaMinima)
                throw new InvalidOperationException($"A data de entrada não pode ser anterior a {Formatar(DataEntradaMinima)}.");

            var saidas = await _db.AlunosDepartamentos.AsNoTracking()
                .Where(m =>
                    m.DepartamentoId == departamentoId &&
                    m.PessoaId == pessoaId &&
                    m.Id != (matriculaIgnorada ?? 0) &&
                    m.DataSaida != null)
                .Select(m => m.DataSaida!.Value)
                .ToListAsync();
            if (saidas.Count == 0) return;

            var ultimaSaida = saidas.Select(_relogio.DataLocal).Max();
            if (dataEntrada < ultimaSaida)
                throw new InvalidOperationException(
                    $"A data de entrada não pode ser anterior à saída da matrícula anterior desta pessoa na turma ({Formatar(ultimaSaida)}).");
        }

        // A entrada informada vale desde o início do dia na igreja; a de hoje é o próprio
        // instante do registro, como numa matrícula sem data.
        private DateTime InstanteDaEntrada(DateOnly dataEntrada) =>
            dataEntrada == _relogio.HojeLocal() ? _relogio.AgoraUtc() : _relogio.InicioDoDiaUtc(dataEntrada);

        private static string Formatar(DateOnly data) => data.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);


        public async Task<List<PessoaRespostaDto>> ListarPessoasDisponiveisAsync(int igrejaId, int departamentoId)
        {
            var consulta = await ConsultarPessoasDisponiveisAsync(igrejaId, departamentoId);

            return await consulta
                .Select(p => new PessoaRespostaDto
                {
                    Id = p.Id,
                    Nome = p.Nome,
                    Email = p.Email,
                    Celular = p.Celular,
                    Situacao = p.Situacao
                })
                .ToListAsync();
        }

        public async Task<List<PessoaDisponivelRespostaDto>> ListarPessoasDisponiveisReduzidoAsync(int igrejaId, int departamentoId)
        {
            var consulta = await ConsultarPessoasDisponiveisAsync(igrejaId, departamentoId);

            return await consulta
                .Select(p => new PessoaDisponivelRespostaDto
                {
                    Id = p.Id,
                    Nome = p.Nome,
                    Situacao = p.Situacao
                })
                .ToListAsync();
        }

        private async Task<IQueryable<Pessoa>> ConsultarPessoasDisponiveisAsync(int igrejaId, int departamentoId)
        {
            var depOk = await _db.Departamentos.AsNoTracking()
                .AnyAsync(d => d.IgrejaId == igrejaId && d.Id == departamentoId);

            if (!depOk)
                throw new InvalidOperationException("Departamento não encontrado para esta igreja.");

            var jaMatriculadosIds = await _db.AlunosDepartamentos.AsNoTracking()
                .Where(m => m.DepartamentoId == departamentoId && m.Ativo)
                .Select(m => m.PessoaId)
                .ToListAsync();

            return _db.Pessoas.AsNoTracking()
                .Where(p =>
                    p.IgrejaId == igrejaId &&
                    p.Situacao == "Ativo" &&
                    !jaMatriculadosIds.Contains(p.Id))
                .OrderBy(p => p.Nome);
        }
    }
}