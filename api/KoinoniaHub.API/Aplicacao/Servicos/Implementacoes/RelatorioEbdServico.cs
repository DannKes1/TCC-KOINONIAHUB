using KoinoniaHub.API.Aplicacao.DTOs.Respostas;
using KoinoniaHub.API.Aplicacao.Regras;
using KoinoniaHub.API.Aplicacao.Servicos.Interfaces;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Infraestrutura.Dados;
using Microsoft.EntityFrameworkCore;

namespace KoinoniaHub.API.Aplicacao.Servicos.Implementacoes
{
    // Relatórios da EBD (RF6, RF35–RF38). Regra comum (RNFs 35.5, 37.5, 38.4; RF36;
    // CSU07/CSU15/CSU21; registro do projeto, 6.9): só aulas Consolidadas entram nos cálculos;
    // aulas Não realizadas ficam de fora e aulas Em aberto com data já ocorrida são
    // devolvidas à parte como pendentes de fechamento (AulasPendentes).
    // Dias (período, resumo do dia, "hoje") são dias civis da igreja (RelogioIgreja);
    // o banco continua em UTC e cada dia vira o intervalo de instantes UTC dele.
    public class RelatorioEbdServico : IRelatorioEbdServico
    {
        private readonly KoinoniaHubDbContext _db;
        private readonly RelogioIgreja _relogio;

        public RelatorioEbdServico(KoinoniaHubDbContext db, RelogioIgreja relogio)
        {
            _db = db;
            _relogio = relogio;
        }

        private static DateTime ToUtc(DateTime dt) =>
            dt.Kind switch
            {
                DateTimeKind.Utc => dt,
                DateTimeKind.Local => dt.ToUniversalTime(),
                _ => DateTime.SpecifyKind(dt, DateTimeKind.Utc)
            };

        // Primeiro instante (UTC) de hoje no dia civil da igreja: aula Em aberto com Data
        // anterior a ele já ocorreu (mesma regra de AulaServico.CalcularPendenteFechamento).
        private DateTime InicioDeHojeUtc() => _relogio.InicioDoDiaUtc(_relogio.HojeLocal());

        // Período de entrada (dias locais, inclusivos) → instantes UTC [início, fim].
        private (DateTime inicio, DateTime fim) PeriodoUtc(DateOnly dataInicio, DateOnly dataFim) =>
            (_relogio.InicioDoDiaUtc(dataInicio), _relogio.FimDoDiaUtc(dataFim));

        // Aulas Em aberto de data já ocorrida no intervalo; departamentoId null = todas as turmas da igreja.
        private async Task<List<AulaResumidaRespostaDto>> ListarAulasPendentesAsync(
            int igrejaId, int? departamentoId, DateTime inicio, DateTime fim)
        {
            var hoje = InicioDeHojeUtc();

            return await _db.Aulas
                .AsNoTracking()
                .Where(a =>
                    a.Materia.Departamento.IgrejaId == igrejaId &&
                    (departamentoId == null || a.Materia.DepartamentoId == departamentoId) &&
                    a.Situacao == SituacaoAula.EmAberto &&
                    a.Data >= inicio && a.Data <= fim &&
                    a.Data < hoje)
                .OrderBy(a => a.Data)
                .Select(a => new AulaResumidaRespostaDto
                {
                    Id = a.Id,
                    Data = a.Data,
                    Materia = a.Materia.Nome,
                    Professor = a.Professor.Nome,
                    DepartamentoId = a.Materia.DepartamentoId,
                    Departamento = a.Materia.Departamento.Nome
                })
                .ToListAsync();
        }

        public async Task<ResumoDiaRespostaDto> ObterResumoDoDiaAsync(int igrejaId, DateOnly data)
        {
            var inicio = _relogio.InicioDoDiaUtc(data);
            var fim = _relogio.InicioDoDiaUtc(data.AddDays(1));
            var hoje = InicioDeHojeUtc();

            var aulasDoDia = await (
                from a in _db.Aulas.AsNoTracking()
                join m in _db.Materias.AsNoTracking() on a.MateriaId equals m.Id
                join d in _db.Departamentos.AsNoTracking() on m.DepartamentoId equals d.Id
                join p in _db.Pessoas.AsNoTracking() on a.ProfessorId equals p.Id
                where d.IgrejaId == igrejaId && a.Data >= inicio && a.Data < fim
                select new
                {
                    a.Id,
                    a.Data,
                    a.Situacao,
                    a.QuantidadeVisitantes,
                    DepartamentoId = d.Id,
                    NomeDepartamento = d.Nome,
                    NomeMateria = m.Nome,
                    NomeProfessor = p.Nome
                }
            ).ToListAsync();

            // RNF 38.4: só aulas Consolidadas compõem presentes, ausentes e visitantes.
            var aulasConsolidadasIds = aulasDoDia
                .Where(a => a.Situacao == SituacaoAula.Consolidada)
                .Select(a => a.Id)
                .ToList();

            var contagens = await _db.Presencas.AsNoTracking()
                .Where(p => aulasConsolidadasIds.Contains(p.AulaId))
                .GroupBy(p => p.AulaId)
                .Select(g => new
                {
                    AulaId = g.Key,
                    Presentes = g.Count(p => p.Presente),
                    Ausentes = g.Count(p => !p.Presente)
                })
                .ToListAsync();
            var porAula = contagens.ToDictionary(c => c.AulaId);

            // Turmas ativas e, mesmo inativadas depois, as que tiveram aula na data: assim os
            // totais de presença, ausência e visitantes cobrem as mesmas aulas que os totais
            // de aulas e as listas de Não realizadas e pendentes (RF38, RNF 38.4).
            var turmasComAulaNaData = aulasDoDia.Select(a => a.DepartamentoId).Distinct().ToList();

            var departamentos = await _db.Departamentos.AsNoTracking()
                .Where(d => d.IgrejaId == igrejaId && (d.Ativo || turmasComAulaNaData.Contains(d.Id)))
                .OrderBy(d => d.Nome)
                .Select(d => new { d.Id, d.Nome })
                .ToListAsync();

            // Data devolvida como antes: o dia pedido, à meia-noite UTC.
            var resposta = new ResumoDiaRespostaDto { Data = data.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc) };

            foreach (var dep in departamentos)
            {
                var aulasDep = aulasDoDia.Where(a => a.DepartamentoId == dep.Id).ToList();
                var consolidadas = aulasDep.Where(a => a.Situacao == SituacaoAula.Consolidada).ToList();
                var emAberto = aulasDep.Count(a => a.Situacao == SituacaoAula.EmAberto);

                var presentes = consolidadas.Sum(a => porAula.TryGetValue(a.Id, out var c) ? c.Presentes : 0);
                var ausentes = consolidadas.Sum(a => porAula.TryGetValue(a.Id, out var c) ? c.Ausentes : 0);
                var visitantes = consolidadas.Sum(a => a.QuantidadeVisitantes);

                resposta.Turmas.Add(new ResumoDiaTurmaDto
                {
                    DepartamentoId = dep.Id,
                    Nome = dep.Nome,
                    TemChamada = presentes + ausentes > 0,
                    Presentes = presentes,
                    Ausentes = ausentes,
                    Visitantes = visitantes,
                    AulasConsolidadas = consolidadas.Count,
                    AulasNaoRealizadas = aulasDep.Count(a => a.Situacao == SituacaoAula.NaoRealizada),
                    AulasEmAberto = emAberto,
                    PendenteFechamento = emAberto > 0 && inicio < hoje
                });
            }

            resposta.TotalPresentes = resposta.Turmas.Sum(x => x.Presentes);
            resposta.TotalAusentes = resposta.Turmas.Sum(x => x.Ausentes);
            resposta.TotalVisitantes = resposta.Turmas.Sum(x => x.Visitantes);
            resposta.TotalAulasConsolidadas = aulasDoDia.Count(a => a.Situacao == SituacaoAula.Consolidada);
            resposta.TotalAulasNaoRealizadas = aulasDoDia.Count(a => a.Situacao == SituacaoAula.NaoRealizada);

            // Listas à parte (RNF 38.4 / registro do projeto, 6.9): Não realizadas e Em aberto de data já ocorrida.
            resposta.AulasNaoRealizadas = aulasDoDia
                .Where(a => a.Situacao == SituacaoAula.NaoRealizada)
                .OrderBy(a => a.NomeDepartamento)
                .Select(a => new AulaResumidaRespostaDto
                {
                    Id = a.Id,
                    Data = a.Data,
                    Materia = a.NomeMateria,
                    Professor = a.NomeProfessor,
                    DepartamentoId = a.DepartamentoId,
                    Departamento = a.NomeDepartamento
                })
                .ToList();

            if (inicio < hoje)
            {
                resposta.AulasPendentes = aulasDoDia
                    .Where(a => a.Situacao == SituacaoAula.EmAberto)
                    .OrderBy(a => a.NomeDepartamento)
                    .Select(a => new AulaResumidaRespostaDto
                    {
                        Id = a.Id,
                        Data = a.Data,
                        Materia = a.NomeMateria,
                        Professor = a.NomeProfessor,
                        DepartamentoId = a.DepartamentoId,
                        Departamento = a.NomeDepartamento
                    })
                    .ToList();
            }

            resposta.TotalAulasPendentes = resposta.AulasPendentes.Count;

            return resposta;
        }

        public async Task<FrequenciaTurmaRespostaDto> ObterFrequenciaTurmaAsync(
            int igrejaId, int departamentoId, DateOnly dataInicio, DateOnly dataFim)
        {
            var (inicio, fim) = PeriodoUtc(dataInicio, dataFim);

            var departamento = await _db.Departamentos
                .AsNoTracking()
                .FirstOrDefaultAsync(d => d.IgrejaId == igrejaId && d.Id == departamentoId);

            if (departamento is null)
                throw new InvalidOperationException("Departamento não encontrado para esta igreja.");

            var aulasPendentes = await ListarAulasPendentesAsync(igrejaId, departamentoId, inicio, fim);

            // RNF 35.5: só aulas Consolidadas contam.
            var aulas = await _db.Aulas
                .AsNoTracking()
                .Where(a =>
                    a.Materia.DepartamentoId == departamentoId &&
                    a.Materia.Departamento.IgrejaId == igrejaId &&
                    a.Situacao == SituacaoAula.Consolidada &&
                    a.Data >= inicio && a.Data <= fim)
                .OrderByDescending(a => a.Data)
                .Select(a => new { a.Id, a.Data, a.Tema })
                .ToListAsync();

            var totalAulas = aulas.Count;
            var diaDaAula = aulas.ToDictionary(a => a.Id, a => _relogio.DataLocal(a.Data));

            // RF35 / RF37 com a regra única de aluno da aula (AlunoDaAula): o relatório não
            // esquece quem saiu. Entram as matrículas ativas no período, como antes, e as
            // encerradas no período ou depois, desde que a pessoa tenha sido aluno de alguma
            // aula Consolidada dele; essas vêm com a data de saída. Cada aluno conta só as
            // aulas em que era aluno da aula, mais as aulas em que já tem registro (registro
            // gravado antes da regra): as anteriores à entrada e as posteriores à saída não
            // viram "não registrado", e presenças + faltas + não registrado = aulas do aluno.
            var candidatas = await _db.AlunosDepartamentos
                .AsNoTracking()
                .Where(AlunoDaAula.NoPeriodo(_relogio, dataInicio, dataFim))
                .Where(m =>
                    m.DepartamentoId == departamentoId &&
                    m.Departamento.IgrejaId == igrejaId)
                .OrderBy(m => m.Pessoa.Nome)
                .Select(m => new
                {
                    MatriculaId = m.Id,
                    m.PessoaId,
                    NomeAluno = m.Pessoa.Nome,
                    m.DataMatricula,
                    m.DataSaida,
                    m.Ativo
                })
                .ToListAsync();

            var idsAulas = aulas.Select(a => a.Id).ToList();
            var idsCandidatas = candidatas.Select(m => m.MatriculaId).ToList();

            // Registros das aulas Consolidadas do período, de quem pode estar no relatório.
            var registros = await _db.Presencas
                .AsNoTracking()
                .Where(p => idsAulas.Contains(p.AulaId) && idsCandidatas.Contains(p.AlunoDepartamentoId))
                .Select(p => new { p.AulaId, p.AlunoDepartamentoId, p.Presente })
                .ToListAsync();

            var registrado = registros.Select(r => (r.AulaId, r.AlunoDepartamentoId)).ToHashSet();

            var alunosBase = candidatas
                .Select(m => new
                {
                    Matricula = m,
                    AulasDoAluno = aulas
                        .Where(a =>
                            AlunoDaAula.Era(_relogio, m.DataMatricula, m.DataSaida, m.Ativo, diaDaAula[a.Id]) ||
                            registrado.Contains((a.Id, m.MatriculaId)))
                        .Select(a => a.Id)
                        .ToHashSet()
                })
                .Where(x => x.Matricula.Ativo || x.AulasDoAluno.Count > 0)
                .ToList();

            var totalAlunos = alunosBase.Count;

            if (totalAulas == 0 || totalAlunos == 0)
            {
                return new FrequenciaTurmaRespostaDto
                {
                    DepartamentoId = departamento.Id,
                    NomeDepartamento = departamento.Nome,
                    DataInicio = inicio,
                    DataFim = fim,
                    TotalAulas = totalAulas,
                    TotalAlunos = totalAlunos,
                    TotalPresentes = 0,
                    TotalAusentesMarcados = 0,
                    TotalNaoRegistrado = 0,
                    PercentualPresencaGeral = 0,
                    Alunos = new List<FrequenciaAlunoRespostaDto>(),
                    Aulas = new List<FrequenciaAulaRespostaDto>(),
                    AulasPendentes = aulasPendentes
                };
            }

            var registrosPorMatricula = registros.ToLookup(r => r.AlunoDepartamentoId);

            var alunos = alunosBase
                .Select(x =>
                {
                    var m = x.Matricula;
                    var dele = registrosPorMatricula[m.MatriculaId].ToList();
                    var presentes = dele.Count(r => r.Presente);
                    var ausentesMarcados = dele.Count(r => !r.Presente);
                    var naoRegistrado = x.AulasDoAluno.Count(aulaId => !registrado.Contains((aulaId, m.MatriculaId)));

                    var percentual = dele.Count == 0
                        ? 0
                        : Math.Round((decimal)presentes / dele.Count * 100m, 2);

                    return new FrequenciaAlunoRespostaDto
                    {
                        MatriculaId = m.MatriculaId,
                        PessoaId = m.PessoaId,
                        NomeAluno = m.NomeAluno,
                        MatriculaAtiva = m.Ativo,
                        DataSaida = m.DataSaida is null ? null : ToUtc(m.DataSaida.Value),
                        TotalAulas = x.AulasDoAluno.Count,
                        Presentes = presentes,
                        AusentesMarcados = ausentesMarcados,
                        NaoRegistrado = naoRegistrado,
                        PercentualPresenca = percentual
                    };
                })
                .OrderBy(a => a.NomeAluno)
                .ToList();

            var registrosPorAula = registros.ToLookup(r => r.AulaId);

            var aulasResposta = aulas.Select(a =>
            {
                var daAula = registrosPorAula[a.Id].ToList();
                var presentes = daAula.Count(r => r.Presente);
                var ausentesMarcados = daAula.Count(r => !r.Presente);

                // Alunos da aula: quem estava matriculado no dia dela (inclusive quem saiu
                // depois). Matrícula criada depois da aula não a rebaixa (CSU15).
                var alunosDaAula = alunosBase.Where(x => x.AulasDoAluno.Contains(a.Id)).ToList();
                var naoRegistrado = alunosDaAula.Count(x => !registrado.Contains((a.Id, x.Matricula.MatriculaId)));

                // CSU15: percentual sobre os registros efetivos da aula (presentes + ausentes
                // marcados), como no geral e no por aluno.
                var percentual = daAula.Count == 0
                    ? 0
                    : Math.Round((decimal)presentes / daAula.Count * 100m, 2);

                return new FrequenciaAulaRespostaDto
                {
                    AulaId = a.Id,
                    Data = ToUtc(a.Data),
                    Tema = a.Tema,
                    TotalAlunos = alunosDaAula.Count,
                    Presentes = presentes,
                    AusentesMarcados = ausentesMarcados,
                    NaoRegistrado = naoRegistrado,
                    PercentualPresenca = percentual
                };
            }).ToList();

            var totalPresentes = alunos.Sum(x => x.Presentes);
            var totalAusentesMarcados = alunos.Sum(x => x.AusentesMarcados);
            var totalNaoRegistrado = alunos.Sum(x => x.NaoRegistrado);

            var totalRegistros = totalPresentes + totalAusentesMarcados;
            var percentualGeral = totalRegistros == 0
                ? 0
                : Math.Round((decimal)totalPresentes / totalRegistros * 100m, 2);

            return new FrequenciaTurmaRespostaDto
            {
                DepartamentoId = departamento.Id,
                NomeDepartamento = departamento.Nome,
                DataInicio = inicio,
                DataFim = fim,
                TotalAulas = totalAulas,
                TotalAlunos = totalAlunos,
                TotalPresentes = totalPresentes,
                TotalAusentesMarcados = totalAusentesMarcados,
                TotalNaoRegistrado = totalNaoRegistrado,
                PercentualPresencaGeral = percentualGeral,
                Alunos = alunos,
                Aulas = aulasResposta,
                AulasPendentes = aulasPendentes
            };
        }

        public async Task<RankingFaltasRespostaDto> ObterRankingFaltasAsync(
            int igrejaId, int departamentoId, DateOnly dataInicio, DateOnly dataFim, int top)
        {
            if (top <= 0) top = 10;

            // RNF 37.5: herda da frequência o recorte de aulas Consolidadas.
            var frequencia = await ObterFrequenciaTurmaAsync(igrejaId, departamentoId, dataInicio, dataFim);

            // RF37: o ranking lista os alunos com faltas; quem não faltou fica fora, e a lista
            // vem vazia quando ninguém faltou no período (a tela mostra a mensagem própria).
            var itens = frequencia.Alunos
                .Where(a => a.FaltasTotais > 0)
                .OrderByDescending(a => a.FaltasTotais)
                .ThenBy(a => a.PercentualPresenca)
                .ThenBy(a => a.NomeAluno)
                .Take(top)
                .Select(a => new RankingFaltasItemRespostaDto
                {
                    MatriculaId = a.MatriculaId,
                    PessoaId = a.PessoaId,
                    NomeAluno = a.NomeAluno,
                    MatriculaAtiva = a.MatriculaAtiva,
                    DataSaida = a.DataSaida,
                    TotalAulas = a.TotalAulas,
                    Presentes = a.Presentes,
                    FaltasTotais = a.FaltasTotais,
                    PercentualPresenca = a.PercentualPresenca
                })
                .ToList();

            return new RankingFaltasRespostaDto
            {
                DepartamentoId = frequencia.DepartamentoId,
                NomeDepartamento = frequencia.NomeDepartamento,
                DataInicio = frequencia.DataInicio,
                DataFim = frequencia.DataFim,
                Itens = itens,
                AulasPendentes = frequencia.AulasPendentes
            };
        }

        public async Task<PainelAcompanhamentoRespostaDto> ObterPainelAcompanhamentoAsync(
            int igrejaId,
            int departamentoId,
            DateOnly dataInicio,
            DateOnly dataFim,
            decimal limiarAtencao,
            decimal limiarCritico,
            int faltasConsecutivasCritico)
        {
            limiarAtencao = Math.Clamp(limiarAtencao, 0m, 100m);
            limiarCritico = Math.Clamp(limiarCritico, 0m, 100m);
            if (limiarCritico > limiarAtencao) limiarCritico = limiarAtencao;
            faltasConsecutivasCritico = Math.Max(1, faltasConsecutivasCritico);

            const int faltasConsecutivasAtencao = 2; // 2 faltas seguidas já entram como atenção

            var (inicio, fim) = PeriodoUtc(dataInicio, dataFim);

            var departamento = await _db.Departamentos
                .AsNoTracking()
                .FirstOrDefaultAsync(d => d.IgrejaId == igrejaId && d.Id == departamentoId);

            if (departamento is null)
                throw new InvalidOperationException("Departamento não encontrado para esta igreja.");

            var aulasPendentes = await ListarAulasPendentesAsync(igrejaId, departamentoId, inicio, fim);

            // RF36: só aulas Consolidadas entram nos indicadores.
            var aulas = await _db.Aulas
                .AsNoTracking()
                .Where(a =>
                    a.Materia.DepartamentoId == departamentoId &&
                    a.Materia.Departamento.IgrejaId == igrejaId &&
                    a.Situacao == SituacaoAula.Consolidada &&
                    a.Data >= inicio && a.Data <= fim)
                .OrderBy(a => a.Data)
                .Select(a => new { a.Id, a.Data })
                .ToListAsync();

            var totalAulas = aulas.Count;

            var alunosBase = await _db.AlunosDepartamentos
                .AsNoTracking()
                .Where(m =>
                    m.DepartamentoId == departamentoId &&
                    m.Departamento.IgrejaId == igrejaId &&
                    m.DataMatricula <= fim &&
                    m.Ativo &&
                    (m.DataSaida == null || m.DataSaida >= inicio))
                .Select(m => new
                {
                    MatriculaId = m.Id,
                    m.PessoaId,
                    NomeAluno = m.Pessoa.Nome
                })
                .ToListAsync();

            var totalAlunos = alunosBase.Count;

            var painel = new PainelAcompanhamentoRespostaDto
            {
                DepartamentoId = departamento.Id,
                NomeDepartamento = departamento.Nome,
                DataInicio = inicio,
                DataFim = fim,
                TotalAulas = totalAulas,
                TotalAlunos = totalAlunos,
                LimiarAtencao = limiarAtencao,
                LimiarCritico = limiarCritico,
                FaltasConsecutivasCritico = faltasConsecutivasCritico,
                Alunos = new List<AlunoEmAtencaoRespostaDto>(),
                AulasPendentes = aulasPendentes
            };

            if (totalAulas == 0 || totalAlunos == 0)
                return painel;

            var idsAulasCronologico = aulas.Select(a => a.Id).ToList();

            var presencas = await _db.Presencas
                .AsNoTracking()
                .Where(p =>
                    idsAulasCronologico.Contains(p.AulaId) &&
                    p.AlunoDepartamento.Ativo)
                .Select(p => new { p.AlunoDepartamentoId, p.AulaId, p.Presente })
                .ToListAsync();

            var mapaPresenca = presencas
                .GroupBy(p => (p.AlunoDepartamentoId, p.AulaId))
                .ToDictionary(g => g.Key, g => g.First().Presente);

            var datasPorAula = aulas.ToDictionary(a => a.Id, a => a.Data);

            foreach (var aluno in alunosBase)
            {
                var presentes = 0;
                var registros = 0;
                DateTime? ultimaPresenca = null;

                foreach (var aulaId in idsAulasCronologico)
                {
                    var temRegistro = mapaPresenca.TryGetValue((aluno.MatriculaId, aulaId), out var presente);
                    if (!temRegistro) continue;

                    registros++;
                    if (presente)
                    {
                        presentes++;
                        var data = datasPorAula[aulaId];
                        if (ultimaPresenca == null || data > ultimaPresenca) ultimaPresenca = data;
                    }
                }

                if (registros == 0) continue;

                var faltasTotais = registros - presentes; // ausências efetivamente marcadas
                var percentual = Math.Round((decimal)presentes / registros * 100m, 2);

                var faltasConsecutivas = 0;
                for (var i = idsAulasCronologico.Count - 1; i >= 0; i--)
                {
                    var aulaId = idsAulasCronologico[i];

                    var temRegistro = mapaPresenca.TryGetValue((aluno.MatriculaId, aulaId), out var presente);
                    if (!temRegistro) continue;
                    if (presente) break;
                    faltasConsecutivas++;
                }

                // ---- Classificação por critérios objetivos ----
                var motivos = new List<string>();
                var critico = false;
                var atencao = false;

                if (faltasConsecutivas >= faltasConsecutivasCritico)
                {
                    critico = true;
                    motivos.Add($"{faltasConsecutivas} faltas consecutivas");
                }
                else if (faltasConsecutivas >= faltasConsecutivasAtencao)
                {
                    atencao = true;
                    motivos.Add($"{faltasConsecutivas} faltas consecutivas");
                }

                if (percentual <= limiarCritico)
                {
                    critico = true;
                    motivos.Add($"Frequência crítica ({percentual:0.##}%)");
                }
                else if (percentual <= limiarAtencao)
                {
                    atencao = true;
                    motivos.Add($"Frequência abaixo do mínimo ({percentual:0.##}%)");
                }

                if (!critico && !atencao)
                    continue; // sem alerta: não entra no painel

                painel.Alunos.Add(new AlunoEmAtencaoRespostaDto
                {
                    MatriculaId = aluno.MatriculaId,
                    PessoaId = aluno.PessoaId,
                    NomeAluno = aluno.NomeAluno,
                    TotalAulas = totalAulas,
                    Presentes = presentes,
                    FaltasTotais = faltasTotais,
                    PercentualPresenca = percentual,
                    FaltasConsecutivas = faltasConsecutivas,
                    DataUltimaPresenca = ultimaPresenca,
                    Classificacao = critico ? "Critico" : "Atencao",
                    Motivos = motivos
                });
            }

            painel.Alunos = painel.Alunos
                .OrderByDescending(a => a.Classificacao == "Critico")
                .ThenByDescending(a => a.FaltasConsecutivas)
                .ThenBy(a => a.PercentualPresenca)
                .ThenBy(a => a.NomeAluno)
                .ToList();

            painel.TotalCritico = painel.Alunos.Count(a => a.Classificacao == "Critico");
            painel.TotalAtencao = painel.Alunos.Count(a => a.Classificacao == "Atencao");

            return painel;
        }

        public async Task<MinhaFrequenciaTurmaRespostaDto> ObterMinhaFrequenciaTurmaAsync(
            int igrejaId,
            int usuarioId,
            int departamentoId,
            DateOnly dataInicio,
            DateOnly dataFim)
        {
            var (inicio, fim) = PeriodoUtc(dataInicio, dataFim);

            var usuario = await _db.Usuarios
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == usuarioId && u.IgrejaId == igrejaId);

            if (usuario?.PessoaId is null)
                throw new InvalidOperationException("Seu usuário não está vinculado a uma pessoa.");

            var pessoaId = usuario.PessoaId.Value;

            var matricula = await _db.AlunosDepartamentos
                .AsNoTracking()
                .Include(m => m.Departamento)
                .FirstOrDefaultAsync(m =>
                    m.PessoaId == pessoaId &&
                    m.DepartamentoId == departamentoId &&
                    m.Departamento.IgrejaId == igrejaId &&
                    m.Ativo);

            if (matricula is null)
                throw new UnauthorizedAccessException("Você não está matriculado nesta turma.");

            var departamento = matricula.Departamento;

            // CSU07: só aulas Consolidadas entram no percentual e no histórico.
            var aulas = await _db.Aulas
                .AsNoTracking()
                .Where(a =>
                    a.Materia.DepartamentoId == departamentoId &&
                    a.Materia.Departamento.IgrejaId == igrejaId &&
                    a.Situacao == SituacaoAula.Consolidada &&
                    a.Data >= inicio && a.Data <= fim)
                .OrderByDescending(a => a.Data)
                .Select(a => new { a.Id, a.Data, a.Tema })
                .ToListAsync();

            var aulaIds = aulas.Select(a => a.Id).ToList();

            var presencas = await _db.Presencas
                .AsNoTracking()
                .Where(p =>
                    p.AlunoDepartamentoId == matricula.Id &&
                    aulaIds.Contains(p.AulaId))
                .Select(p => new { p.AulaId, p.Presente })
                .ToListAsync();

            var mapaPresenca = presencas
                .GroupBy(p => p.AulaId)
                .ToDictionary(g => g.Key, g => g.First().Presente);

            // RF6 com a regra única de aluno da aula, como no RF35: entram as aulas em que a
            // pessoa era aluno da aula (matriculada na data) e as em que já tem registro. As
            // anteriores à matrícula não viram "Não registrado".
            aulas = aulas
                .Where(a =>
                    mapaPresenca.ContainsKey(a.Id) ||
                    AlunoDaAula.Era(_relogio, matricula.DataMatricula, matricula.DataSaida, matricula.Ativo, _relogio.DataLocal(a.Data)))
                .ToList();

            var itens = new List<MinhaFrequenciaAulaRespostaDto>();
            var presentes = 0;
            var ausentes = 0;

            foreach (var a in aulas)
            {
                string situacao;
                if (mapaPresenca.TryGetValue(a.Id, out var presente))
                {
                    situacao = presente ? "Presente" : "Ausente";
                    if (presente) presentes++;
                    else ausentes++;
                }
                else
                {
                    situacao = "Não registrado";
                }

                itens.Add(new MinhaFrequenciaAulaRespostaDto
                {
                    AulaId = a.Id,
                    Data = a.Data,
                    Tema = a.Tema,
                    Situacao = situacao
                });
            }

            var totalAulas = aulas.Count;
            var naoRegistrado = totalAulas - presentes - ausentes;

            var registros = presentes + ausentes;
            var percentual = registros == 0
                ? 0m
                : Math.Round((decimal)presentes / registros * 100m, 2);

            return new MinhaFrequenciaTurmaRespostaDto
            {
                DepartamentoId = departamento.Id,
                NomeDepartamento = departamento.Nome,
                DataInicio = inicio,
                DataFim = fim,
                TotalAulas = totalAulas,
                Presentes = presentes,
                AusentesMarcados = ausentes,
                NaoRegistrado = naoRegistrado,
                PercentualPresenca = percentual,
                Aulas = itens,
                AulasPendentes = await ListarAulasPendentesAsync(igrejaId, departamentoId, inicio, fim)
            };
        }
    }
}
