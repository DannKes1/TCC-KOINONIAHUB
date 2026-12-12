using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // Data de entrada da matrícula (RF27; RNFs 27.4 a 27.7; CSU12 passos 4 e 6, FA3 e FA4).
    // A gestão informa a data ao matricular ou a corrige depois; o aluno passa a ser aluno das
    // aulas Em aberto a partir dela. Aula Consolidada não muda (só conta quem tem registro).
    public class RF27_DataEntradaTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF27_DataEntradaTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        private RelogioIgreja Relogio => _fabrica.Services.GetRequiredService<RelogioIgreja>();

        [Fact]
        public async Task Matricular_ComDataNoPassado_AulaConsolidadaNaoMuda_AulaEmAbertoPassaAIncluirOAluno()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf27de1");
            var hoje = Relogio.HojeLocal();
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);

            var consolidada = await cenario.CriarAulaEmAsync(_fabrica, Relogio.InicioDoDiaUtc(hoje.AddDays(-10)), SituacaoAula.Consolidada, 0,
                (cenario.MatriculaAId, true), (cenario.MatriculaBId, false));
            var emAberto = await cenario.CriarAulaEmAsync(_fabrica, Relogio.InicioDoDiaUtc(hoje.AddDays(-5)), SituacaoAula.EmAberto, 0,
                (cenario.MatriculaAId, true), (cenario.MatriculaBId, true));
            var pessoaId = await CriarPessoaAsync(cenario.IgrejaId, "Entrada Passada rf27de1");

            var resposta = await admin.PostAsJsonAsync($"/api/departamentos/{cenario.TurmaId}/matriculas",
                new { PessoaId = pessoaId, DataEntrada = hoje.AddDays(-20).ToString("yyyy-MM-dd") });
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            var matricula = await LerMatriculaDaPessoaAsync(cenario.TurmaId, pessoaId);
            Assert.Equal(Relogio.InicioDoDiaUtc(hoje.AddDays(-20)), DateTime.SpecifyKind(matricula.DataMatricula, DateTimeKind.Utc));

            // Consolidada: nada muda (A e B, sem o aluno novo).
            Assert.Equal(new[] { cenario.NomeAlunoA, cenario.NomeAlunoB }.OrderBy(n => n), await NomesDaChamadaAsync(professor, consolidada));

            // Em aberto: o aluno passa a constar, e a consolidação pede o registro dele.
            Assert.Contains("Entrada Passada rf27de1", await NomesDaChamadaAsync(professor, emAberto));
            var consolidar = await professor.PatchAsync($"/api/aulas/{emAberto}/consolidar", null);
            Assert.Equal(HttpStatusCode.BadRequest, consolidar.StatusCode);
            using var json = JsonDocument.Parse(await consolidar.Content.ReadAsStringAsync());
            var faltando = Assert.Single(json.RootElement.GetProperty("alunosSemRegistro").EnumerateArray());
            Assert.Equal(matricula.Id, faltando.GetProperty("alunoDepartamentoId").GetInt32());
        }

        [Fact]
        public async Task CorrigirDataDosAlunosDaTurma_PermiteLancarAsAulasDoMesAnterior()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf27de2");
            var hoje = Relogio.HojeLocal();
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);

            // Alunos cadastrados hoje, sem data de entrada (implantação no meio do mês).
            var novos = new List<(int PessoaId, int MatriculaId, string Nome)>();
            foreach (var nome in new[] { "Implantacao Um rf27de2", "Implantacao Dois rf27de2" })
            {
                var pessoaId = await CriarPessoaAsync(cenario.IgrejaId, nome);
                Assert.Equal(HttpStatusCode.OK,
                    (await admin.PostAsJsonAsync($"/api/departamentos/{cenario.TurmaId}/matriculas", new { PessoaId = pessoaId })).StatusCode);
                novos.Add((pessoaId, (await LerMatriculaDaPessoaAsync(cenario.TurmaId, pessoaId)).Id, nome));
            }

            // Aulas do mês anterior, lançadas agora a partir do caderno.
            var inicioMesAnterior = new DateOnly(hoje.Year, hoje.Month, 1).AddMonths(-1);
            var aulas = new[]
            {
                await cenario.CriarAulaEmAsync(_fabrica, Relogio.InicioDoDiaUtc(inicioMesAnterior.AddDays(3)), SituacaoAula.EmAberto, 0),
                await cenario.CriarAulaEmAsync(_fabrica, Relogio.InicioDoDiaUtc(inicioMesAnterior.AddDays(10)), SituacaoAula.EmAberto, 0)
            };
            foreach (var aulaId in aulas)
                Assert.DoesNotContain(novos[0].Nome, await NomesDaChamadaAsync(professor, aulaId));

            // A gestão corrige a data de entrada dos dois para o início do mês anterior.
            foreach (var novo in novos)
            {
                var correcao = await admin.PatchAsJsonAsync(
                    $"/api/departamentos/{cenario.TurmaId}/matriculas/{novo.MatriculaId}/data-entrada",
                    new { DataEntrada = inicioMesAnterior.ToString("yyyy-MM-dd") });
                Assert.Equal(HttpStatusCode.OK, correcao.StatusCode);
            }

            // As duas aulas passam a listar os alunos, a chamada é salva e as aulas consolidam.
            foreach (var aulaId in aulas)
            {
                var chamada = await LerChamadaAsync(professor, aulaId);
                Assert.All(novos, n => Assert.Contains(chamada, i => i.GetProperty("alunoDepartamentoId").GetInt32() == n.MatriculaId));
                var salvar = await professor.PostAsJsonAsync($"/api/aulas/{aulaId}/presencas", new
                {
                    Itens = chamada.Select(i => new { AlunoDepartamentoId = i.GetProperty("alunoDepartamentoId").GetInt32(), Presente = true }).ToArray()
                });
                Assert.Equal(HttpStatusCode.OK, salvar.StatusCode);
                Assert.Equal(HttpStatusCode.NoContent, (await professor.PatchAsync($"/api/aulas/{aulaId}/consolidar", null)).StatusCode);
            }
        }

        [Fact]
        public async Task DataDeEntrada_Recusada_FuturaAnteriorA2000OuAntesDaSaidaAnterior_NoMesmoDiaDaSaidaAceita()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf27de3");
            var hoje = Relogio.HojeLocal();
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            var turma = cenario.TurmaId;

            // Pessoa que saiu da turma há 5 dias (às 15h locais).
            var pessoaId = await CriarPessoaAsync(cenario.IgrejaId, "Volta rf27de3");
            using (var escopo = _fabrica.Services.CreateScope())
            {
                var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
                db.Add(new AlunoDepartamento
                {
                    PessoaId = pessoaId,
                    DepartamentoId = turma,
                    DataMatricula = CenarioAula.EntradaDosAlunos,
                    Ativo = false,
                    DataSaida = Relogio.InicioDoDiaUtc(hoje.AddDays(-5)).AddHours(15)
                });
                await db.SaveChangesAsync();
            }

            async Task<(HttpStatusCode Status, string Corpo)> MatricularEm(DateOnly data)
            {
                var r = await admin.PostAsJsonAsync($"/api/departamentos/{turma}/matriculas",
                    new { PessoaId = pessoaId, DataEntrada = data.ToString("yyyy-MM-dd") });
                return (r.StatusCode, await r.Content.ReadAsStringAsync());
            }

            var futura = await MatricularEm(hoje.AddDays(1));
            Assert.Equal(HttpStatusCode.BadRequest, futura.Status);
            Assert.Contains("não pode ser futura", futura.Corpo);

            var antiga = await MatricularEm(new DateOnly(1999, 12, 31));
            Assert.Equal(HttpStatusCode.BadRequest, antiga.Status);
            Assert.Contains("01/01/2000", antiga.Corpo);

            var antesDaSaida = await MatricularEm(hoje.AddDays(-6));
            Assert.Equal(HttpStatusCode.BadRequest, antesDaSaida.Status);
            Assert.Contains("anterior à saída da matrícula anterior", antesDaSaida.Corpo);
            Assert.Equal(0, await ContarMatriculasAtivasAsync(turma, pessoaId));

            var noDiaDaSaida = await MatricularEm(hoje.AddDays(-5));
            Assert.Equal(HttpStatusCode.OK, noDiaDaSaida.Status);
            Assert.Equal(1, await ContarMatriculasAtivasAsync(turma, pessoaId));
        }

        [Fact]
        public async Task Professor_ComDataDeEntrada_Recebe403ENadaGrava_SemDataMatricula()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf27de4");
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);
            var pessoaId = await CriarPessoaAsync(cenario.IgrejaId, "Pelo Professor rf27de4");

            var comData = await professor.PostAsJsonAsync($"/api/departamentos/{cenario.TurmaId}/matriculas",
                new { PessoaId = pessoaId, DataEntrada = Relogio.HojeLocal().AddDays(-3).ToString("yyyy-MM-dd") });
            Assert.Equal(HttpStatusCode.Forbidden, comData.StatusCode);
            Assert.Contains("Admin, Pastor e Superintendente", await comData.Content.ReadAsStringAsync());
            Assert.Equal(0, await ContarMatriculasAtivasAsync(cenario.TurmaId, pessoaId));

            var semData = await professor.PostAsJsonAsync($"/api/departamentos/{cenario.TurmaId}/matriculas", new { PessoaId = pessoaId });
            Assert.Equal(HttpStatusCode.OK, semData.StatusCode);
        }

        [Fact]
        public async Task Corrigir_SoGestao_SoMatriculaAtiva_NaoDeixaRegistroFora_E404ParaOutraTurma()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf27de5");
            var hoje = Relogio.HojeLocal();
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);
            var rota = (int matriculaId) => $"/api/departamentos/{cenario.TurmaId}/matriculas/{matriculaId}/data-entrada";
            object Corpo(DateOnly d) => new { DataEntrada = d.ToString("yyyy-MM-dd") };

            // A tem registro numa aula de 10 dias atrás.
            await cenario.CriarAulaEmAsync(_fabrica, Relogio.InicioDoDiaUtc(hoje.AddDays(-10)), SituacaoAula.Consolidada, 0,
                (cenario.MatriculaAId, true), (cenario.MatriculaBId, true));

            Assert.Equal(HttpStatusCode.Forbidden, (await professor.PatchAsJsonAsync(rota(cenario.MatriculaAId), Corpo(hoje.AddDays(-30)))).StatusCode);

            var deixaFora = await admin.PatchAsJsonAsync(rota(cenario.MatriculaAId), Corpo(hoje.AddDays(-5)));
            Assert.Equal(HttpStatusCode.BadRequest, deixaFora.StatusCode);
            Assert.Contains("deixaria de fora o registro do aluno", await deixaFora.Content.ReadAsStringAsync());

            var noDiaDoRegistro = await admin.PatchAsJsonAsync(rota(cenario.MatriculaAId), Corpo(hoje.AddDays(-10)));
            Assert.Equal(HttpStatusCode.OK, noDiaDoRegistro.StatusCode);
            Assert.Equal(Relogio.InicioDoDiaUtc(hoje.AddDays(-10)),
                DateTime.SpecifyKind((await LerMatriculaAsync(cenario.MatriculaAId)).DataMatricula, DateTimeKind.Utc));

            var inativa = await admin.PatchAsJsonAsync(rota(cenario.MatriculaInativaId), Corpo(hoje.AddDays(-30)));
            Assert.Equal(HttpStatusCode.BadRequest, inativa.StatusCode);
            Assert.Contains("matrícula ativa", await inativa.Content.ReadAsStringAsync());

            var futura = await admin.PatchAsJsonAsync(rota(cenario.MatriculaBId), Corpo(hoje.AddDays(1)));
            Assert.Equal(HttpStatusCode.BadRequest, futura.StatusCode);

            var outraTurma = await CenarioAula.CriarAsync(_fabrica, "rf27de5b");
            Assert.Equal(HttpStatusCode.NotFound, (await admin.PatchAsJsonAsync(rota(outraTurma.MatriculaAId), Corpo(hoje.AddDays(-30)))).StatusCode);
        }

        [Fact]
        public async Task Rematricula_ComEntradaNoDiaDaSaida_ChamadaUsaAMatriculaNova()
        {
            // A matrícula antiga entrou às 9h e saiu às 14h do mesmo dia D; a nova entra com
            // data D (início do dia). Pela data gravada, a nova parece "anterior" à antiga; a
            // mais recente é a criada por último (maior id).
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf27de6");
            var dia = Relogio.HojeLocal().AddDays(-3);
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);
            var pessoaId = await CriarPessoaAsync(cenario.IgrejaId, "Mesmo Dia rf27de6");
            using (var escopo = _fabrica.Services.CreateScope())
            {
                var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
                db.Add(new AlunoDepartamento
                {
                    PessoaId = pessoaId,
                    DepartamentoId = cenario.TurmaId,
                    DataMatricula = Relogio.InicioDoDiaUtc(dia).AddHours(9),
                    Ativo = false,
                    DataSaida = Relogio.InicioDoDiaUtc(dia).AddHours(14)
                });
                await db.SaveChangesAsync();
            }

            Assert.Equal(HttpStatusCode.OK, (await admin.PostAsJsonAsync($"/api/departamentos/{cenario.TurmaId}/matriculas",
                new { PessoaId = pessoaId, DataEntrada = dia.ToString("yyyy-MM-dd") })).StatusCode);
            var nova = await LerMatriculaDaPessoaAsync(cenario.TurmaId, pessoaId);

            var aulaId = await cenario.CriarAulaEmAsync(_fabrica, Relogio.InicioDoDiaUtc(dia), SituacaoAula.EmAberto, 0);
            var linha = Assert.Single(await LerChamadaAsync(professor, aulaId), i => i.GetProperty("pessoaId").GetInt32() == pessoaId);
            Assert.Equal(nova.Id, linha.GetProperty("alunoDepartamentoId").GetInt32());
        }

        private async Task<int> CriarPessoaAsync(int igrejaId, string nome)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            var pessoa = new Pessoa { Nome = nome, IgrejaId = igrejaId };
            db.Add(pessoa);
            await db.SaveChangesAsync();
            return pessoa.Id;
        }

        private async Task<AlunoDepartamento> LerMatriculaDaPessoaAsync(int turmaId, int pessoaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            return await db.AlunosDepartamentos.AsNoTracking().SingleAsync(m => m.DepartamentoId == turmaId && m.PessoaId == pessoaId && m.Ativo);
        }

        private async Task<AlunoDepartamento> LerMatriculaAsync(int matriculaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            return await db.AlunosDepartamentos.AsNoTracking().SingleAsync(m => m.Id == matriculaId);
        }

        private async Task<int> ContarMatriculasAtivasAsync(int turmaId, int pessoaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            return await db.AlunosDepartamentos.CountAsync(m => m.DepartamentoId == turmaId && m.PessoaId == pessoaId && m.Ativo);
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
    }
}
