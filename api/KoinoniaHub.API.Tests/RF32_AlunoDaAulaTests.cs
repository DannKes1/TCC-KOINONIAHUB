using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // Regra única de aluno da aula (RF32, RF33, RF45; RNFs 32.6 e 33.3): é aluno da aula quem
    // estava matriculado na turma no dia da aula (matrícula até esse dia e sem saída anterior a
    // ele). A mesma regra vale na lista da chamada, no salvar, na consolidação e na edição da
    // data da aula. O salvar valida tudo antes de gravar: com um item recusado, nem as
    // presenças nem os visitantes mudam.
    public class RF32_AlunoDaAulaTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF32_AlunoDaAulaTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task Chamada_ListaQuemEstavaMatriculadoNoDiaDaAula()
        {
            var t = await PrepararAsync("rf32ad1");
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, t.Instante(0), SituacaoAula.EmAberto, 0);

            var nomes = await NomesDaChamadaAsync(t.Professor, aulaId);

            Assert.Equal(new[] { t.Cenario.NomeAlunoA, t.Cenario.NomeAlunoB, t.NomeSaiuDepois, t.NomeSaiuNoDia }.OrderBy(n => n), nomes);
            Assert.DoesNotContain(t.NomeEntrouDepois, nomes);
            Assert.DoesNotContain(t.NomeSaiuAntes, nomes);
            Assert.DoesNotContain(t.Cenario.NomeAlunoInativo, nomes);
        }

        [Fact]
        public async Task Consolidar_ExigeRegistroSoDosAlunosDaAula()
        {
            var t = await PrepararAsync("rf32ad2");
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, t.Instante(0), SituacaoAula.EmAberto, 0,
                (t.Cenario.MatriculaAId, true), (t.Cenario.MatriculaBId, false));

            // Faltam os dois que saíram no dia ou depois; quem entrou depois e quem saiu antes não.
            var incompleta = await t.Professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null);
            Assert.Equal(HttpStatusCode.BadRequest, incompleta.StatusCode);
            using (var json = JsonDocument.Parse(await incompleta.Content.ReadAsStringAsync()))
            {
                var faltando = json.RootElement.GetProperty("alunosSemRegistro").EnumerateArray()
                    .Select(a => a.GetProperty("nomeAluno").GetString()).OrderBy(n => n).ToArray();
                Assert.Equal(new[] { t.NomeSaiuDepois, t.NomeSaiuNoDia }.OrderBy(n => n), faltando);
            }

            var salvar = await t.Professor.PostAsJsonAsync($"/api/aulas/{aulaId}/presencas", new
            {
                Itens = new[]
                {
                    new { AlunoDepartamentoId = t.MatriculaSaiuDepoisId, Presente = true },
                    new { AlunoDepartamentoId = t.MatriculaSaiuNoDiaId, Presente = false }
                }
            });
            Assert.Equal(HttpStatusCode.OK, salvar.StatusCode);

            Assert.Equal(HttpStatusCode.NoContent, (await t.Professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null)).StatusCode);
        }

        [Fact]
        public async Task AulaAntigaReaberta_ComAlunoQueJaSaiu_ListaCorrigeEReconsolida()
        {
            var t = await PrepararAsync("rf32ad3");
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, t.Instante(0), SituacaoAula.Consolidada, 0,
                (t.Cenario.MatriculaAId, true), (t.Cenario.MatriculaBId, true),
                (t.MatriculaSaiuDepoisId, true), (t.MatriculaSaiuNoDiaId, true));

            Assert.Equal(HttpStatusCode.NoContent, (await t.Admin.PatchAsync($"/api/aulas/{aulaId}/reabrir", null)).StatusCode);

            // Quem saiu depois da aula continua nela, com o registro; quem entrou depois não aparece
            // e não impede a nova consolidação.
            var chamada = await LerChamadaAsync(t.Professor, aulaId);
            var saiuDepois = chamada.Single(i => i.GetProperty("alunoDepartamentoId").GetInt32() == t.MatriculaSaiuDepoisId);
            Assert.True(saiuDepois.GetProperty("registrado").GetBoolean());
            Assert.DoesNotContain(chamada, i => i.GetProperty("alunoDepartamentoId").GetInt32() == t.MatriculaEntrouDepoisId);

            var corrigir = await t.Professor.PostAsJsonAsync($"/api/aulas/{aulaId}/presencas", new
            {
                Itens = new[] { new { AlunoDepartamentoId = t.MatriculaSaiuDepoisId, Presente = false } }
            });
            Assert.Equal(HttpStatusCode.OK, corrigir.StatusCode);

            Assert.Equal(HttpStatusCode.NoContent, (await t.Professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null)).StatusCode);
            var registro = (await CenarioAula.LerPresencasAsync(_fabrica, aulaId)).Single(p => p.AlunoDepartamentoId == t.MatriculaSaiuDepoisId);
            Assert.False(registro.Presente);
        }

        [Fact]
        public async Task Salvar_ComQuemNaoEraAlunoDaAula_Recusa400ENadaGrava()
        {
            var t = await PrepararAsync("rf32ad4");
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, t.Instante(0), SituacaoAula.EmAberto, 0);

            var resposta = await t.Professor.PostAsJsonAsync($"/api/aulas/{aulaId}/presencas", new
            {
                QuantidadeVisitantes = 5,
                Itens = new[]
                {
                    new { AlunoDepartamentoId = t.Cenario.MatriculaAId, Presente = true },
                    new { AlunoDepartamentoId = t.MatriculaSaiuAntesId, Presente = true },
                    new { AlunoDepartamentoId = t.MatriculaEntrouDepoisId, Presente = true }
                }
            });

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            var mensagem = json.RootElement.GetProperty("mensagem").GetString()!;
            Assert.Contains(t.NomeSaiuAntes, mensagem);
            Assert.Contains(t.NomeEntrouDepois, mensagem);
            Assert.DoesNotContain(t.Cenario.NomeAlunoA, mensagem);
            Assert.EndsWith("Nada foi gravado.", mensagem);

            // Nem o aluno válido nem os visitantes foram gravados.
            Assert.Empty(await CenarioAula.LerPresencasAsync(_fabrica, aulaId));
            Assert.Equal(0, (await CenarioAula.LerAulaAsync(_fabrica, aulaId)).QuantidadeVisitantes);
        }

        [Fact]
        public async Task Salvar_MatriculaInativaQueSaiuAntes_Recusa()
        {
            // Antes, o salvar aceitava qualquer matrícula da turma, ativa ou não.
            var t = await PrepararAsync("rf32ad5");
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, t.Instante(0), SituacaoAula.EmAberto, 0);

            var resposta = await t.Professor.PostAsJsonAsync($"/api/aulas/{aulaId}/presencas", new
            {
                Itens = new[] { new { AlunoDepartamentoId = t.Cenario.MatriculaInativaId, Presente = true } }
            });

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            Assert.Equal($"{t.Cenario.NomeAlunoInativo} não estava matriculado(a) na turma na data da aula. Nada foi gravado.",
                json.RootElement.GetProperty("mensagem").GetString());
            Assert.Empty(await CenarioAula.LerPresencasAsync(_fabrica, aulaId));
        }

        [Fact]
        public async Task EditarData_QueDeixariaForaQuemTemRegistro_Recusa400EMantemAData()
        {
            var t = await PrepararAsync("rf32ad6");
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, t.Instante(0), SituacaoAula.EmAberto, 0,
                (t.MatriculaSaiuNoDiaId, true));

            // Um dia depois, quem saiu no dia da aula já não era aluno; tem registro, então recusa.
            var resposta = await t.Professor.PutAsJsonAsync($"/api/aulas/{aulaId}", CorpoEdicao(t, t.Instante(1)));

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            Assert.Equal(
                $"Na nova data, {t.NomeSaiuNoDia} não estava matriculado(a) na turma, mas já tem registro nesta aula. Mantenha a data ou escolha outra.",
                json.RootElement.GetProperty("mensagem").GetString());
            Assert.Equal(t.Instante(0), DateTime.SpecifyKind((await CenarioAula.LerAulaAsync(_fabrica, aulaId)).Data, DateTimeKind.Utc));
            Assert.Single(await CenarioAula.LerPresencasAsync(_fabrica, aulaId));
        }

        [Fact]
        public async Task EditarData_SemConflito_MudaOsAlunosDaAula()
        {
            var t = await PrepararAsync("rf32ad7");
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, t.Instante(0), SituacaoAula.EmAberto, 0,
                (t.Cenario.MatriculaAId, true));

            // Para o dia +3: quem entrou nesse dia passa a ser aluno da aula e quem saiu nesse dia
            // continua; quem saiu no dia 0 deixa de ser (não tinha registro, então a edição é aceita).
            var resposta = await t.Professor.PutAsJsonAsync($"/api/aulas/{aulaId}", CorpoEdicao(t, t.Instante(3)));
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);

            var nomes = await NomesDaChamadaAsync(t.Professor, aulaId);
            Assert.Contains(t.NomeEntrouDepois, nomes);
            Assert.Contains(t.NomeSaiuDepois, nomes);
            Assert.DoesNotContain(t.NomeSaiuNoDia, nomes);
        }

        [Fact]
        public async Task Consolidar_AulaSemAlunosDaAulaESemVisitantes_Recusa_ComVisitantesAceita()
        {
            // Aula anterior a todas as matrículas da turma (A e B entraram em 2020): ninguém é
            // aluno dela. Sem visitantes, consolidar não registraria nada e é recusado.
            var t = await PrepararAsync("rf32ad8");
            var antesDeTodos = new DateTime(2019, 6, 2, 4, 0, 0, DateTimeKind.Utc);
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, antesDeTodos, SituacaoAula.EmAberto, 0);
            Assert.Empty(await NomesDaChamadaAsync(t.Professor, aulaId));

            var vazia = await t.Professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null);
            Assert.Equal(HttpStatusCode.BadRequest, vazia.StatusCode);
            using (var json = JsonDocument.Parse(await vazia.Content.ReadAsStringAsync()))
                Assert.Equal(
                    "Não há alunos matriculados na turma na data desta aula nem visitantes registrados. Marque a aula como Não realizada ou corrija a data.",
                    json.RootElement.GetProperty("mensagem").GetString());
            Assert.Equal(SituacaoAula.EmAberto, (await CenarioAula.LerAulaAsync(_fabrica, aulaId)).Situacao);

            // Aula só com visitantes aconteceu: grava os visitantes e consolida.
            var visitantes = await t.Professor.PostAsJsonAsync($"/api/aulas/{aulaId}/presencas", new
            {
                QuantidadeVisitantes = 3,
                Itens = Array.Empty<object>()
            });
            Assert.Equal(HttpStatusCode.OK, visitantes.StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await t.Professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null)).StatusCode);
        }

        // Registro gravado pela regra antiga: a matrícula é posterior à data da aula (aula
        // lançada com data anterior ao cadastro), mas a pessoa já tem registro nela. Quem tem
        // registro também é aluno da aula: aparece na chamada, pode ser corrigido e entra na
        // consolidação.
        [Fact]
        public async Task AulaAntiga_ComRegistroDeMatriculaPosterior_ReabreListaSalvaEConsolida()
        {
            var t = await PrepararAsync("rf32ad9");
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, t.Instante(0), SituacaoAula.Consolidada, 0,
                (t.Cenario.MatriculaAId, true), (t.Cenario.MatriculaBId, true),
                (t.MatriculaSaiuDepoisId, true), (t.MatriculaSaiuNoDiaId, true),
                (t.MatriculaEntrouDepoisId, false));

            Assert.Equal(HttpStatusCode.NoContent, (await t.Admin.PatchAsync($"/api/aulas/{aulaId}/reabrir", null)).StatusCode);

            var chamada = await LerChamadaAsync(t.Professor, aulaId);
            var entrouDepois = chamada.Single(i => i.GetProperty("alunoDepartamentoId").GetInt32() == t.MatriculaEntrouDepoisId);
            Assert.True(entrouDepois.GetProperty("registrado").GetBoolean());
            Assert.False(entrouDepois.GetProperty("presente").GetBoolean());
            Assert.DoesNotContain(t.NomeSaiuAntes, chamada.Select(i => i.GetProperty("nomeAluno").GetString()));

            var salvar = await t.Professor.PostAsJsonAsync($"/api/aulas/{aulaId}/presencas", new
            {
                Itens = new[] { new { AlunoDepartamentoId = t.MatriculaEntrouDepoisId, Presente = true } }
            });
            Assert.Equal(HttpStatusCode.OK, salvar.StatusCode);

            Assert.Equal(HttpStatusCode.NoContent, (await t.Professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null)).StatusCode);
            var registro = (await CenarioAula.LerPresencasAsync(_fabrica, aulaId)).Single(p => p.AlunoDepartamentoId == t.MatriculaEntrouDepoisId);
            Assert.True(registro.Presente);
        }

        [Fact]
        public async Task AulaAntiga_SoComRegistrosForaDaRegra_SemVisitantes_ReabreEConsolida()
        {
            // Aula anterior a todas as matrículas, com registros de A e B (gravados antes da
            // regra) e sem visitantes. Não pode ficar presa em Em aberto: com registro ela não
            // vira Não realizada, então a consolidação tem de aceitá-la.
            var t = await PrepararAsync("rf32ad10");
            var antesDeTodos = new DateTime(2019, 6, 2, 4, 0, 0, DateTimeKind.Utc);
            var aulaId = await t.Cenario.CriarAulaEmAsync(_fabrica, antesDeTodos, SituacaoAula.Consolidada, 0,
                (t.Cenario.MatriculaAId, true), (t.Cenario.MatriculaBId, false));

            Assert.Equal(HttpStatusCode.NoContent, (await t.Admin.PatchAsync($"/api/aulas/{aulaId}/reabrir", null)).StatusCode);
            Assert.Equal(new[] { t.Cenario.NomeAlunoA, t.Cenario.NomeAlunoB }.OrderBy(n => n), await NomesDaChamadaAsync(t.Professor, aulaId));

            var salvar = await t.Professor.PostAsJsonAsync($"/api/aulas/{aulaId}/presencas", new
            {
                Itens = new[] { new { AlunoDepartamentoId = t.Cenario.MatriculaBId, Presente = true } }
            });
            Assert.Equal(HttpStatusCode.OK, salvar.StatusCode);

            Assert.Equal(HttpStatusCode.NoContent, (await t.Professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null)).StatusCode);
            Assert.Equal(SituacaoAula.Consolidada, (await CenarioAula.LerAulaAsync(_fabrica, aulaId)).Situacao);
        }

        private static object CorpoEdicao(Turma t, DateTime data) => new
        {
            Data = data,
            Tema = "Tema",
            MateriaId = t.Cenario.MateriaId,
            ProfessorId = t.Cenario.ProfessorPessoaId
        };

        // Turma do CenarioAula (A e B desde 2020; o inativo saiu em 2020) com quatro matrículas a
        // mais em torno do dia D da aula (14 dias atrás, no calendário da igreja):
        // entrou no dia D+3; saiu no dia D-3; saiu no dia D+3; saiu no próprio dia D (às 15h).
        private async Task<Turma> PrepararAsync(string sufixo)
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, sufixo);
            var relogio = _fabrica.Services.GetRequiredService<RelogioIgreja>();
            var dia = relogio.HojeLocal().AddDays(-14);
            DateTime Instante(int dias) => relogio.InicioDoDiaUtc(dia.AddDays(dias));

            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();

            AlunoDepartamento Matricular(string nome, DateTime entrada, DateTime? saida)
            {
                var matricula = new AlunoDepartamento
                {
                    Pessoa = new Pessoa { Nome = nome, IgrejaId = cenario.IgrejaId },
                    DepartamentoId = cenario.TurmaId,
                    DataMatricula = entrada,
                    Ativo = saida is null,
                    DataSaida = saida
                };
                db.Add(matricula);
                return matricula;
            }

            var entrouDepois = Matricular($"Entrou Depois {sufixo}", Instante(3).AddHours(10), null);
            var saiuAntes = Matricular($"Saiu Antes {sufixo}", CenarioAula.EntradaDosAlunos, Instante(-3).AddHours(10));
            var saiuDepois = Matricular($"Saiu Depois {sufixo}", CenarioAula.EntradaDosAlunos, Instante(3).AddHours(10));
            var saiuNoDia = Matricular($"Saiu No Dia {sufixo}", CenarioAula.EntradaDosAlunos, Instante(0).AddHours(15));
            await db.SaveChangesAsync();

            return new Turma(
                cenario,
                Instante,
                await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin),
                await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor),
                entrouDepois.Id, entrouDepois.Pessoa.Nome,
                saiuAntes.Id, saiuAntes.Pessoa.Nome,
                saiuDepois.Id, saiuDepois.Pessoa.Nome,
                saiuNoDia.Id, saiuNoDia.Pessoa.Nome);
        }

        private static async Task<List<JsonElement>> LerChamadaAsync(HttpClient cliente, int aulaId)
        {
            var resposta = await cliente.GetAsync($"/api/aulas/{aulaId}/chamada");
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.EnumerateArray().Select(e => e.Clone()).ToList();
        }

        private static async Task<string[]> NomesDaChamadaAsync(HttpClient cliente, int aulaId) =>
            (await LerChamadaAsync(cliente, aulaId))
                .Select(i => i.GetProperty("nomeAluno").GetString()!)
                .OrderBy(n => n)
                .ToArray();

        private sealed record Turma(
            CenarioAula Cenario,
            Func<int, DateTime> Instante,
            HttpClient Admin,
            HttpClient Professor,
            int MatriculaEntrouDepoisId, string NomeEntrouDepois,
            int MatriculaSaiuAntesId, string NomeSaiuAntes,
            int MatriculaSaiuDepoisId, string NomeSaiuDepois,
            int MatriculaSaiuNoDiaId, string NomeSaiuNoDia);
    }
}
