using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // Isolamento por igreja (RNFs 7.4 e 17.3): cada consulta usa o IgrejaId do token. O
    // Administrador da igreja B não lista, não consulta e não altera pessoa nem turma da
    // igreja A; para ele o registro de outra igreja não existe (404), e nada muda no banco.
    public class RF7_RF17_IsolamentoIgrejaTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF7_RF17_IsolamentoIgrejaTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task Pessoa_DeOutraIgreja_NaoApareceNaoAbreENaoEAlterada()
        {
            var igrejaA = await CenarioAcessoPessoa.CriarAsync(_fabrica, "isoPa");
            var igrejaB = await CenarioAcessoPessoa.CriarAsync(_fabrica, "isoPb");
            var adminB = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, igrejaB.EmailAdmin);
            var pessoaDeA = igrejaA.AlunoDentroId;

            var lista = await adminB.GetAsync("/api/pessoas");
            Assert.Equal(HttpStatusCode.OK, lista.StatusCode);
            using (var json = JsonDocument.Parse(await lista.Content.ReadAsStringAsync()))
            {
                var ids = IdsDaLista(json.RootElement);
                Assert.NotEmpty(ids);
                Assert.DoesNotContain(pessoaDeA, ids);
            }

            Assert.Equal(HttpStatusCode.NotFound, (await adminB.GetAsync($"/api/pessoas/{pessoaDeA}")).StatusCode);

            var edicao = await adminB.PutAsJsonAsync($"/api/pessoas/{pessoaDeA}", new { Nome = "Alterada pela igreja B", Situacao = "Inativo" });
            Assert.Equal(HttpStatusCode.NotFound, edicao.StatusCode);

            var gravada = await LerAsync(db => db.Pessoas.AsNoTracking().SingleAsync(p => p.Id == pessoaDeA));
            Assert.Equal("Aluno Dentro isoPa", gravada.Nome);
            Assert.Equal("Ativo", gravada.Situacao);
        }

        [Fact]
        public async Task Turma_DeOutraIgreja_NaoApareceNaoAbreENaoEAlterada()
        {
            var igrejaA = await CenarioAcessoPessoa.CriarAsync(_fabrica, "isoTa");
            var igrejaB = await CenarioAcessoPessoa.CriarAsync(_fabrica, "isoTb");
            var adminB = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, igrejaB.EmailAdmin);
            var turmaDeA = igrejaA.TurmaComAtribuicaoId;

            var lista = await adminB.GetAsync("/api/departamentos");
            Assert.Equal(HttpStatusCode.OK, lista.StatusCode);
            using (var json = JsonDocument.Parse(await lista.Content.ReadAsStringAsync()))
            {
                var ids = IdsDaLista(json.RootElement);
                Assert.Equal(
                    new[] { igrejaB.TurmaComAtribuicaoId, igrejaB.TurmaSemAtribuicaoId }.OrderBy(id => id),
                    ids.OrderBy(id => id));
            }

            Assert.Equal(HttpStatusCode.NotFound, (await adminB.GetAsync($"/api/departamentos/{turmaDeA}")).StatusCode);

            var edicao = await adminB.PutAsJsonAsync($"/api/departamentos/{turmaDeA}", new { Nome = "Alterada pela igreja B", Tipo = "EBD", Ativo = false });
            Assert.Equal(HttpStatusCode.NotFound, edicao.StatusCode);

            var gravada = await LerAsync(db => db.Departamentos.AsNoTracking().SingleAsync(d => d.Id == turmaDeA));
            Assert.Equal("Turma A isoTa", gravada.Nome);
            Assert.True(gravada.Ativo);
        }

        private static List<int> IdsDaLista(JsonElement raiz) =>
            raiz.EnumerateArray().Select(e => e.GetProperty("id").GetInt32()).ToList();

        private async Task<T> LerAsync<T>(Func<KoinoniaHubDbContext, Task<T>> consulta)
        {
            using var escopo = _fabrica.Services.CreateScope();
            return await consulta(escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>());
        }
    }
}
