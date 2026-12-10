using System.Net;
using System.Text.Json;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // RF35 e RF37 com a regra única de aluno da aula: o relatório não esquece quem saiu. A
    // matrícula encerrada no período ou depois entra na frequência da turma e no ranking de
    // faltas, com matriculaAtiva = false e a data de saída, e cada aluno conta só as aulas em
    // que era aluno da aula. O acompanhamento (RF36) continua só com matrícula ativa.
    public class RF35_RF37_AlunoQueSaiuTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF35_RF37_AlunoQueSaiuTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task FrequenciaTurma_IncluiQuemSaiu_ComADataEContandoSoAsAulasDele()
        {
            var t = await PrepararAsync("rf35saiu1");

            var raiz = await LerAsync(t, "frequencia-turma");

            Assert.Equal(2, raiz.GetProperty("totalAulas").GetInt32());
            Assert.Equal(3, raiz.GetProperty("totalAlunos").GetInt32());

            var alunos = raiz.GetProperty("alunos").EnumerateArray().ToList();
            var saiu = alunos.Single(a => a.GetProperty("matriculaId").GetInt32() == t.MatriculaSaiuId);
            Assert.False(saiu.GetProperty("matriculaAtiva").GetBoolean());
            Assert.Equal(t.DataSaida, saiu.GetProperty("dataSaida").GetDateTime().ToUniversalTime(), TimeSpan.FromSeconds(1));
            Assert.Equal(1, saiu.GetProperty("totalAulas").GetInt32());
            Assert.Equal(1, saiu.GetProperty("ausentesMarcados").GetInt32());
            Assert.Equal(0, saiu.GetProperty("naoRegistrado").GetInt32());

            var alunoA = alunos.Single(a => a.GetProperty("matriculaId").GetInt32() == t.Cenario.MatriculaAId);
            Assert.True(alunoA.GetProperty("matriculaAtiva").GetBoolean());
            Assert.Equal(JsonValueKind.Null, alunoA.GetProperty("dataSaida").ValueKind);
            Assert.Equal(2, alunoA.GetProperty("totalAulas").GetInt32());

            // Quem saiu antes da primeira aula do período (o inativo do cenário, em 2020, e o que
            // saiu no início do período) não entra.
            Assert.DoesNotContain(alunos, a => a.GetProperty("matriculaId").GetInt32() == t.Cenario.MatriculaInativaId);
            Assert.DoesNotContain(alunos, a => a.GetProperty("matriculaId").GetInt32() == t.MatriculaSaiuSemAulaId);

            // A primeira aula tinha três alunos; a segunda, depois da saída, dois.
            var aulas = raiz.GetProperty("aulas").EnumerateArray()
                .ToDictionary(a => a.GetProperty("aulaId").GetInt32(), a => a);
            Assert.Equal(3, aulas[t.AulaComQuemSaiuId].GetProperty("totalAlunos").GetInt32());
            Assert.Equal(1, aulas[t.AulaComQuemSaiuId].GetProperty("ausentesMarcados").GetInt32());
            Assert.Equal(2, aulas[t.AulaDepoisDaSaidaId].GetProperty("totalAlunos").GetInt32());
            Assert.Equal(0, aulas[t.AulaDepoisDaSaidaId].GetProperty("naoRegistrado").GetInt32());

            Assert.Equal(0, raiz.GetProperty("totalNaoRegistrado").GetInt32());
        }

        [Fact]
        public async Task FrequenciaEMinhaFrequencia_QuemEntrouNoMeio_RegistroAntigo_SomasFecham()
        {
            // Entrou no dia D+3 (depois da primeira aula), está presente na de D+7 e tem um
            // registro antigo (ausente) na de D, gravado antes da regra. A aula com registro conta
            // como aula dele; a anterior à entrada não vira "não registrado".
            var t = await PrepararAsync("rf35saiu4");
            int entrouId;
            using (var escopo = _fabrica.Services.CreateScope())
            {
                var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
                var relogio = _fabrica.Services.GetRequiredService<RelogioIgreja>();
                var entrou = new AlunoDepartamento
                {
                    Pessoa = new Pessoa { Nome = "Entrou No Meio rf35saiu4", IgrejaId = t.Cenario.IgrejaId },
                    DepartamentoId = t.Cenario.TurmaId,
                    DataMatricula = relogio.InicioDoDiaUtc(t.Inicio.AddDays(4)).AddHours(10)
                };
                db.Add(entrou);
                await db.SaveChangesAsync();
                entrouId = entrou.Id;
                db.AddRange(
                    new Presenca { AulaId = t.AulaComQuemSaiuId, AlunoDepartamentoId = entrouId, Presente = false },
                    new Presenca { AulaId = t.AulaDepoisDaSaidaId, AlunoDepartamentoId = entrouId, Presente = true });
                await db.SaveChangesAsync();
            }

            var raiz = await LerAsync(t, "frequencia-turma");
            var linha = raiz.GetProperty("alunos").EnumerateArray().Single(a => a.GetProperty("matriculaId").GetInt32() == entrouId);
            Assert.Equal(2, linha.GetProperty("totalAulas").GetInt32());
            Assert.Equal(1, linha.GetProperty("presentes").GetInt32());
            Assert.Equal(1, linha.GetProperty("ausentesMarcados").GetInt32());
            Assert.Equal(0, linha.GetProperty("naoRegistrado").GetInt32());

            // Presenças + faltas + não registrado = aulas, por aluno e por aula.
            foreach (var a in raiz.GetProperty("alunos").EnumerateArray())
                Assert.Equal(a.GetProperty("totalAulas").GetInt32(),
                    a.GetProperty("presentes").GetInt32() + a.GetProperty("ausentesMarcados").GetInt32() + a.GetProperty("naoRegistrado").GetInt32());
            foreach (var a in raiz.GetProperty("aulas").EnumerateArray())
                Assert.Equal(a.GetProperty("totalAlunos").GetInt32(),
                    a.GetProperty("presentes").GetInt32() + a.GetProperty("ausentesMarcados").GetInt32() + a.GetProperty("naoRegistrado").GetInt32());

            // RF6: a Minha frequência mostra os mesmos números da linha dele no RF35.
            var email = await CenarioAula.CriarUsuarioDaMatriculaAsync(_fabrica, entrouId, "rf35saiu4");
            var aluno = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, email);
            var resposta = await aluno.GetAsync(
                $"/api/relatorios/ebd/minha-frequencia?departamentoId={t.Cenario.TurmaId}&dataInicio={t.Inicio:yyyy-MM-dd}&dataFim={t.Fim:yyyy-MM-dd}");
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            var minha = json.RootElement;
            Assert.Equal(2, minha.GetProperty("totalAulas").GetInt32());
            Assert.Equal(0, minha.GetProperty("naoRegistrado").GetInt32());
            Assert.Equal(2, minha.GetProperty("aulas").GetArrayLength());
        }

        [Fact]
        public async Task MinhaFrequencia_SemRegistro_NenhumaAulaENenhumNaoRegistrado()
        {
            // Entrou no dia D+3, sem registro. As aulas do período são Consolidadas, e numa aula
            // Consolidada é aluno da aula só quem tem registro nela: nenhuma aula é dele, nem a
            // anterior à entrada nem a de D+7, consolidada sem o registro dele.
            var t = await PrepararAsync("rf35saiu5");
            int entrouId;
            using (var escopo = _fabrica.Services.CreateScope())
            {
                var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
                var relogio = _fabrica.Services.GetRequiredService<RelogioIgreja>();
                var entrou = new AlunoDepartamento
                {
                    Pessoa = new Pessoa { Nome = "Entrou Sem Registro rf35saiu5", IgrejaId = t.Cenario.IgrejaId },
                    DepartamentoId = t.Cenario.TurmaId,
                    DataMatricula = relogio.InicioDoDiaUtc(t.Inicio.AddDays(4)).AddHours(10)
                };
                db.Add(entrou);
                await db.SaveChangesAsync();
                entrouId = entrou.Id;
            }

            var email = await CenarioAula.CriarUsuarioDaMatriculaAsync(_fabrica, entrouId, "rf35saiu5");
            var aluno = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, email);
            var resposta = await aluno.GetAsync(
                $"/api/relatorios/ebd/minha-frequencia?departamentoId={t.Cenario.TurmaId}&dataInicio={t.Inicio:yyyy-MM-dd}&dataFim={t.Fim:yyyy-MM-dd}");

            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            Assert.Equal(0, json.RootElement.GetProperty("totalAulas").GetInt32());
            Assert.Equal(0, json.RootElement.GetProperty("naoRegistrado").GetInt32());
            Assert.Equal(0, json.RootElement.GetProperty("aulas").GetArrayLength());
        }

        [Fact]
        public async Task RankingFaltas_IncluiQuemSaiu_ComADataDeSaida()
        {
            var t = await PrepararAsync("rf35saiu2");

            var itens = (await LerAsync(t, "ranking-faltas")).GetProperty("itens").EnumerateArray().ToList();

            var saiu = Assert.Single(itens);
            Assert.Equal(t.MatriculaSaiuId, saiu.GetProperty("matriculaId").GetInt32());
            Assert.Equal(1, saiu.GetProperty("faltasTotais").GetInt32());
            Assert.False(saiu.GetProperty("matriculaAtiva").GetBoolean());
            Assert.Equal(t.DataSaida, saiu.GetProperty("dataSaida").GetDateTime().ToUniversalTime(), TimeSpan.FromSeconds(1));
        }

        [Fact]
        public async Task Acompanhamento_ContinuaSoComMatriculaAtiva()
        {
            // Com 1 falta em 1 aula (0%), quem saiu seria Crítico se entrasse.
            var t = await PrepararAsync("rf35saiu3");

            var raiz = await LerAsync(t, "acompanhamento");

            Assert.Equal(2, raiz.GetProperty("totalAlunos").GetInt32());
            Assert.DoesNotContain(raiz.GetProperty("alunos").EnumerateArray(),
                a => a.GetProperty("matriculaId").GetInt32() == t.MatriculaSaiuId);
        }

        private async Task<JsonElement> LerAsync(Turma t, string relatorio)
        {
            var resposta = await t.Admin.GetAsync(
                $"/api/relatorios/ebd/{relatorio}?departamentoId={t.Cenario.TurmaId}&dataInicio={t.Inicio:yyyy-MM-dd}&dataFim={t.Fim:yyyy-MM-dd}");
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.Clone();
        }

        // Período de D-1 a D+10 (D = 14 dias atrás, no calendário da igreja). Aulas Consolidadas
        // em D (A e B presentes, quem saiu ausente) e em D+7 (A e B presentes). Quem saiu entrou
        // em 2020 e saiu em D+3; outra matrícula saiu em D-1, antes de qualquer aula do período.
        private async Task<Turma> PrepararAsync(string sufixo)
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, sufixo);
            var relogio = _fabrica.Services.GetRequiredService<RelogioIgreja>();
            var dia = relogio.HojeLocal().AddDays(-14);
            DateTime Instante(int dias) => relogio.InicioDoDiaUtc(dia.AddDays(dias));
            var dataSaida = Instante(3).AddHours(10);

            int saiuId, saiuSemAulaId;
            using (var escopo = _fabrica.Services.CreateScope())
            {
                var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
                var saiu = new AlunoDepartamento
                {
                    Pessoa = new Pessoa { Nome = $"Saiu {sufixo}", IgrejaId = cenario.IgrejaId },
                    DepartamentoId = cenario.TurmaId,
                    DataMatricula = CenarioAula.EntradaDosAlunos,
                    Ativo = false,
                    DataSaida = dataSaida
                };
                var saiuSemAula = new AlunoDepartamento
                {
                    Pessoa = new Pessoa { Nome = $"Saiu Sem Aula {sufixo}", IgrejaId = cenario.IgrejaId },
                    DepartamentoId = cenario.TurmaId,
                    DataMatricula = CenarioAula.EntradaDosAlunos,
                    Ativo = false,
                    DataSaida = Instante(-1).AddHours(10)
                };
                db.AddRange(saiu, saiuSemAula);
                await db.SaveChangesAsync();
                saiuId = saiu.Id;
                saiuSemAulaId = saiuSemAula.Id;
            }

            var aulaComQuemSaiu = await cenario.CriarAulaEmAsync(_fabrica, Instante(0), SituacaoAula.Consolidada, 0,
                (cenario.MatriculaAId, true), (cenario.MatriculaBId, true), (saiuId, false));
            var aulaDepoisDaSaida = await cenario.CriarAulaEmAsync(_fabrica, Instante(7), SituacaoAula.Consolidada, 0,
                (cenario.MatriculaAId, true), (cenario.MatriculaBId, true));

            return new Turma(
                cenario,
                await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin),
                dia.AddDays(-1), dia.AddDays(10),
                saiuId, saiuSemAulaId, dataSaida,
                aulaComQuemSaiu, aulaDepoisDaSaida);
        }

        private sealed record Turma(
            CenarioAula Cenario,
            HttpClient Admin,
            DateOnly Inicio,
            DateOnly Fim,
            int MatriculaSaiuId,
            int MatriculaSaiuSemAulaId,
            DateTime DataSaida,
            int AulaComQuemSaiuId,
            int AulaDepoisDaSaidaId);
    }
}
