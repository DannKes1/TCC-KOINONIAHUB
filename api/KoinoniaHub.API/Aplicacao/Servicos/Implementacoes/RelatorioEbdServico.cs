using KoinoniaHub.API.Aplicacao.DTOs.Respostas;
using KoinoniaHub.API.Aplicacao.Regras;
using KoinoniaHub.API.Aplicacao.Servicos.Interfaces;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Dominio.Regras;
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

            // Um registro por pessoa em cada aula (AlunoDaAula), como na frequência da turma
            // (RF35) e na Minha frequência (RF6): os três dão os mesmos números para o dia.
            var registrosDoDia = await _db.Presencas.AsNoTracking()
                .Where(p => aulasConsolidadasIds.Contains(p.AulaId))
                .Select(p => new RegistroDaAula(
                    p.AulaId,
                    p.AlunoDepartamentoId,
                    p.AlunoDepartamento.PessoaId,
                    p.AlunoDepartamento.DataMatricula,
                    p.Presente))
                .ToListAsync();
            var porAula = AlunoDaAula.UmRegistroPorPessoa(registrosDoDia)
                .GroupBy(r => r.AulaId)
                .ToDictionary(
                    g => g.Key,
                    g => (Presentes: g.Count(r => r.Presente), Ausentes: g.Count(r => !r.Presente)));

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
            var idsAulas = aulas.Select(a => a.Id).ToList();

            // RF35 / RF37 com a regra única de aluno da aula (AlunoDaAula). Só aulas
            // Consolidadas entram, e numa aula Consolidada é aluno da aula quem tem registro
            // nela, um registro por pessoa. Matrícula feita depois da consolidação, mesmo no
            // mesmo dia, não conta. Entram no relatório as matrículas ativas na turma até o fim
            // do período (quem ainda não teve aula aparece sem aulas) e toda matrícula com
            // registro em aula do período, inclusive de quem saiu e de matrícula posterior ao
            // fim do período (registro gravado antes da regra); quem saiu vem com a data de
            // saída. Os números batem com a Minha frequência (RF6) e o Resumo do dia (RF38).
            var registros = AlunoDaAula.UmRegistroPorPessoa(await _db.Presencas
                .AsNoTracking()
                .Where(p => idsAulas.Contains(p.AulaId))
                .Select(p => new RegistroDaAula(
                    p.AulaId,
                    p.AlunoDepartamentoId,
                    p.AlunoDepartamento.PessoaId,
                    p.AlunoDepartamento.DataMatricula,
                    p.Presente))
                .ToListAsync());

            var idsComRegistro = registros.Select(r => r.MatriculaId).Distinct().ToList();

            var candidatas = await _db.AlunosDepartamentos
                .AsNoTracking()
                .Where(m =>
                    m.DepartamentoId == departamentoId &&
                    m.Departamento.IgrejaId == igrejaId &&
                    ((m.Ativo && m.DataMatricula <= fim) || idsComRegistro.Contains(m.Id)))
                .OrderBy(m => m.Pessoa.Nome)
                .Select(m => new
                {
                    MatriculaId = m.Id,
                    m.PessoaId,
                    NomeAluno = m.Pessoa.Nome,
                    m.DataSaida,
                    m.Ativo
                })
                .ToListAsync();

            var registrosPorMatricula = registros.ToLookup(r => r.MatriculaId);

            var alunosBase = candidatas
                .Select(m => new
                {
                    Matricula = m,
                    Registros = registrosPorMatricula[m.MatriculaId].ToList()
                })
                .Where(x => x.Matricula.Ativo || x.Registros.Count > 0)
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

            var alunos = alunosBase
                .Select(x =>
                {
                    var m = x.Matricula;
                    var dele = x.Registros;
                    var presentes = dele.Count(r => r.Presente);
                    var ausentesMarcados = dele.Count(r => !r.Presente);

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
                        // As aulas do aluno são as Consolidadas com registro dele: não há
                        // "não registrado" (a consolidação exigiu o registro de todos).
                        TotalAulas = dele.Count,
                        Presentes = presentes,
                        AusentesMarcados = ausentesMarcados,
                        NaoRegistrado = 0,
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

                // Alunos da aula Consolidada: quem tem registro nela, um por pessoa; matrícula
                // criada depois da consolidação não a rebaixa. CSU15: percentual sobre os
                // registros efetivos da aula (presentes + ausentes marcados), como no geral e
                // no por aluno.
                var percentual = daAula.Count == 0
                    ? 0
                    : Math.Round((decimal)presentes / daAula.Count * 100m, 2);

                return new FrequenciaAulaRespostaDto
                {
                    AulaId = a.Id,
                    Data = ToUtc(a.Data),
                    Tema = a.Tema,
                    TotalAlunos = daAula.Count,
                    Presentes = presentes,
                    AusentesMarcados = ausentesMarcados,
                    NaoRegistrado = 0,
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

            // RF6 com a regra única de aluno da aula, como no RF35: numa aula Consolidada é
            // aluno da aula quem tem registro nela. Entram só as aulas com registro desta
            // matrícula; as anteriores à matrícula e as consolidadas antes dela não viram
            // "Não registrado". A matrícula ativa é sempre a mais recente da pessoa na turma,
            // então o registro dela é o que vale também na frequência da turma.
            aulas = aulas.Where(a => mapaPresenca.ContainsKey(a.Id)).ToList();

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
                AulasPendentes = await ListarPendentesDoAlunoAsync(igrejaId, matricula, inicio, fim)
            };
        }

        // RF6 / CSU07 (Grupo 6c): das aulas pendentes da turma, só as em que o aluno está pela
        // regra única de aluno da aula (AlunoDaAula): a matrícula ativa era da turma no dia da
        // aula, ou já tem registro nela. A aula de antes da matrícula não aparece para ele.
        private async Task<List<AulaResumidaRespostaDto>> ListarPendentesDoAlunoAsync(
            int igrejaId, AlunoDepartamento matricula, DateTime inicio, DateTime fim)
        {
            var pendentes = await ListarAulasPendentesAsync(igrejaId, matricula.DepartamentoId, inicio, fim);
            if (pendentes.Count == 0) return pendentes;

            var ids = pendentes.Select(a => a.Id).ToList();
            var comRegistro = (await _db.Presencas
                .AsNoTracking()
                .Where(p => p.AlunoDepartamentoId == matricula.Id && ids.Contains(p.AulaId))
                .Select(p => p.AulaId)
                .ToListAsync())
                .ToHashSet();

            return pendentes
                .Where(a =>
                    comRegistro.Contains(a.Id) ||
                    AlunoDaAula.Era(_relogio, matricula.DataMatricula, matricula.DataSaida, matricula.Ativo, _relogio.DataLocal(a.Data)))
                .ToList();
        }

        // RF3 / RNFs 3.4 a 3.6: visão de gestão do Painel numa única leitura. Os números por
        // turma vêm dos mesmos cálculos dos relatórios (ObterFrequenciaTurmaAsync e
        // ObterPainelAcompanhamentoAsync, nos últimos 90 dias, com os limiares padrão) e o
        // último dia do Resumo do dia (ObterResumoDoDiaAsync): não há regra copiada. As
        // chamadas são em série, porque usam o mesmo DbContext da requisição.
        public async Task<PainelGestaoRespostaDto> ObterPainelGestaoAsync(int igrejaId, int usuarioId)
        {
            var hoje = _relogio.HojeLocal();
            var inicio = hoje.AddDays(-LimiaresAcompanhamento.JanelaPainelDias);
            var inicioDeHoje = InicioDeHojeUtc();

            var turmas = await _db.Departamentos
                .AsNoTracking()
                .Where(d => d.IgrejaId == igrejaId && d.Ativo)
                .OrderBy(d => d.Nome)
                .Select(d => new { d.Id, d.Nome })
                .ToListAsync();

            var painel = new PainelGestaoRespostaDto
            {
                DataInicio = inicio,
                DataFim = hoje,
                LimiarAtencao = LimiaresAcompanhamento.Atencao,
                LimiarCritico = LimiaresAcompanhamento.Critico,
                FaltasConsecutivasCritico = LimiaresAcompanhamento.FaltasConsecutivasCritico,
                TurmasAtivas = turmas.Count
            };

            // Pessoas distintas com matrícula ativa em turma ativa.
            painel.AlunosMatriculados = await _db.AlunosDepartamentos
                .AsNoTracking()
                .Where(m => m.Ativo && m.Departamento.Ativo && m.Departamento.IgrejaId == igrejaId)
                .Select(m => m.PessoaId)
                .Distinct()
                .CountAsync();

            // Aulas Em aberto das turmas ativas, de qualquer data; pendente de fechamento é a de
            // data anterior a hoje (mesma regra de ListarAulasPendentesAsync).
            var aulasEmAberto = await _db.Aulas
                .AsNoTracking()
                .Where(a =>
                    a.Materia.Departamento.IgrejaId == igrejaId &&
                    a.Materia.Departamento.Ativo &&
                    a.Situacao == SituacaoAula.EmAberto)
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

            painel.AulasEmAberto = aulasEmAberto.Count;
            painel.AulasPendentes = aulasEmAberto.Where(a => a.Data < inicioDeHoje).ToList();
            painel.AulasPendentesFechamento = painel.AulasPendentes.Count;

            painel.ChamadasPendentes = await ListarChamadasPendentesDoUsuarioAsync(
                igrejaId, usuarioId, aulasEmAberto, inicioDeHoje);

            painel.UltimoDia = await ObterUltimoDiaConsolidadoAsync(igrejaId, hoje);

            var pessoasEmAtencao = new HashSet<int>();
            var pessoasCriticas = new HashSet<int>();

            foreach (var turma in turmas)
            {
                var frequencia = await ObterFrequenciaTurmaAsync(igrejaId, turma.Id, inicio, hoje);
                var acompanhamento = await ObterPainelAcompanhamentoAsync(
                    igrejaId, turma.Id, inicio, hoje,
                    LimiaresAcompanhamento.Atencao,
                    LimiaresAcompanhamento.Critico,
                    LimiaresAcompanhamento.FaltasConsecutivasCritico);

                foreach (var aluno in acompanhamento.Alunos)
                {
                    pessoasEmAtencao.Add(aluno.PessoaId);
                    if (aluno.Classificacao == "Critico") pessoasCriticas.Add(aluno.PessoaId);
                }

                painel.Turmas.Add(new PainelGestaoTurmaDto
                {
                    DepartamentoId = turma.Id,
                    Nome = turma.Nome,
                    Matriculas = acompanhamento.TotalAlunos,
                    AulasConsolidadas = frequencia.TotalAulas,
                    Frequencia = frequencia.TotalAulas == 0 ? null : frequencia.PercentualPresencaGeral,
                    EmAtencao = acompanhamento.TotalAtencao + acompanhamento.TotalCritico,
                    Criticos = acompanhamento.TotalCritico,
                    AulasEmAberto = aulasEmAberto.Count(a => a.DepartamentoId == turma.Id),
                    AulasPendentesFechamento = painel.AulasPendentes.Count(a => a.DepartamentoId == turma.Id)
                });
            }

            painel.AlunosEmAtencao = pessoasEmAtencao.Count;
            painel.AlunosCriticos = pessoasCriticas.Count;
            return painel;
        }

        // Aulas Em aberto das turmas ativas em que a pessoa do usuário tem atribuição ativa
        // (Professor ou Auxiliar): a gestão que também dá aula (RF3, CSU04 FA1).
        private async Task<List<PainelGestaoChamadaPendenteDto>> ListarChamadasPendentesDoUsuarioAsync(
            int igrejaId, int usuarioId, List<AulaResumidaRespostaDto> aulasEmAberto, DateTime inicioDeHoje)
        {
            var pessoaId = await _db.Usuarios
                .AsNoTracking()
                .Where(u => u.Id == usuarioId && u.IgrejaId == igrejaId)
                .Select(u => u.PessoaId)
                .FirstOrDefaultAsync();

            if (pessoaId is null)
                return new List<PainelGestaoChamadaPendenteDto>();

            var turmasDoUsuario = await _db.Atribuicoes
                .AsNoTracking()
                .Where(a =>
                    a.Ativo &&
                    a.PessoaId == pessoaId &&
                    a.Departamento.IgrejaId == igrejaId &&
                    FuncoesAtribuicao.Todas.Contains(a.Funcao))
                .Select(a => a.DepartamentoId)
                .Distinct()
                .ToListAsync();

            return aulasEmAberto
                .Where(a => turmasDoUsuario.Contains(a.DepartamentoId))
                .Select(a => new PainelGestaoChamadaPendenteDto
                {
                    AulaId = a.Id,
                    Data = a.Data,
                    DepartamentoId = a.DepartamentoId,
                    Departamento = a.Departamento,
                    Materia = a.Materia,
                    PendenteFechamento = a.Data < inicioDeHoje
                })
                .ToList();
        }

        // Último dia civil, até hoje, com ao menos uma aula Consolidada em turma ativa, e os
        // totais do Resumo do dia (RF38) dessa data.
        private async Task<PainelGestaoUltimoDiaDto?> ObterUltimoDiaConsolidadoAsync(int igrejaId, DateOnly hoje)
        {
            var fimDeHoje = _relogio.FimDoDiaUtc(hoje);

            var ultimaAula = await _db.Aulas
                .AsNoTracking()
                .Where(a =>
                    a.Materia.Departamento.IgrejaId == igrejaId &&
                    a.Materia.Departamento.Ativo &&
                    a.Situacao == SituacaoAula.Consolidada &&
                    a.Data <= fimDeHoje)
                .OrderByDescending(a => a.Data)
                .Select(a => (DateTime?)a.Data)
                .FirstOrDefaultAsync();

            if (ultimaAula is null)
                return null;

            var dia = _relogio.DataLocal(ultimaAula.Value);
            var resumo = await ObterResumoDoDiaAsync(igrejaId, dia);

            return new PainelGestaoUltimoDiaDto
            {
                Data = dia,
                Presentes = resumo.TotalPresentes,
                Ausentes = resumo.TotalAusentes,
                Visitantes = resumo.TotalVisitantes,
                TurmasEmAberto = resumo.Turmas.Count(t => t.AulasEmAberto > 0)
            };
        }
    }
}
