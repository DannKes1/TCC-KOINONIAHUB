using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KoinoniaHub.API.Tests.Infraestrutura;

namespace KoinoniaHub.API.Tests
{
    // RF17 e RF18 / CSU17 (Gerir Turmas): cadastro, edição e inativação de turma pela API.
    // Passos 3 a 6 (turma nova gravada e listada como ativa), nome repetido no mesmo tipo
    // recusado, edição do nome, inativação pela situação (a turma não é excluída e continua
    // na listagem, inativa) e as RNFs 17.1/18.1 (só Admin, Pastor ou Superintendente: o
    // Professor recebe 403 e nada muda).
    public class RF17_RF18_TurmaTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private const string MensagemNomeRepetido = "Já existe um departamento com este nome e tipo nesta igreja.";

        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF17_RF18_TurmaTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task Cadastrar_GravaTurmaAtiva_ERecusaNomeRepetido()
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf17a");
            var superintendente = await ClienteDoPerfilAsync(cenario, "Superintendente", "rf17a2");

            var criada = await superintendente.PostAsJsonAsync("/api/departamentos", new { Nome = "  Adolescentes  ", Tipo = "EBD" });

            Assert.Equal(HttpStatusCode.Created, criada.StatusCode);
            var id = await IdAsync(criada);
            var listada = (await ListarAsync(superintendente)).Single(t => t.GetProperty("id").GetInt32() == id);
            Assert.Equal("Adolescentes", listada.GetProperty("nome").GetString());
            Assert.True(listada.GetProperty("ativo").GetBoolean());

            var repetida = await superintendente.PostAsJsonAsync("/api/departamentos", new { Nome = "ADOLESCENTES", Tipo = "EBD" });

            Assert.Equal(HttpStatusCode.BadRequest, repetida.StatusCode);
            Assert.Equal(MensagemNomeRepetido, await MensagemAsync(repetida));
            Assert.Equal(3, (await ListarAsync(superintendente)).Count);
        }

        [Fact]
        public async Task Editar_AlteraNome_EInativarMantemATurmaNaListagemComoInativa()
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf18a");
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            var id = cenario.TurmaSemAtribuicaoId;

            var edicao = await admin.PutAsJsonAsync($"/api/departamentos/{id}", new { Nome = "Turma B renomeada", Tipo = "EBD", Ativo = true });

            Assert.Equal(HttpStatusCode.NoContent, edicao.StatusCode);
            var lida = await LerAsync(admin, id);
            Assert.Equal("Turma B renomeada", lida.GetProperty("nome").GetString());
            Assert.True(lida.GetProperty("ativo").GetBoolean());

            // Inativar é a mesma edição com Ativo = false (o botão da tela envia o nome atual).
            var inativacao = await admin.PutAsJsonAsync($"/api/departamentos/{id}", new { Nome = "Turma B renomeada", Tipo = "EBD", Ativo = false });

            Assert.Equal(HttpStatusCode.NoContent, inativacao.StatusCode);
            Assert.False((await LerAsync(admin, id)).GetProperty("ativo").GetBoolean());
            var naLista = (await ListarAsync(admin)).Single(t => t.GetProperty("id").GetInt32() == id);
            Assert.False(naLista.GetProperty("ativo").GetBoolean());

            // E pode voltar a ser ativada.
            var reativacao = await admin.PutAsJsonAsync($"/api/departamentos/{id}", new { Nome = "Turma B renomeada", Tipo = "EBD", Ativo = true });
            Assert.Equal(HttpStatusCode.NoContent, reativacao.StatusCode);
            Assert.True((await LerAsync(admin, id)).GetProperty("ativo").GetBoolean());
        }

        [Fact]
        public async Task CadastrarEEditar_ComoProfessor_Retorna403ENadaMuda()
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf17b");
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);

            var cadastro = await professor.PostAsJsonAsync("/api/departamentos", new { Nome = "Turma do Professor", Tipo = "EBD" });
            // Nem a turma em que ele tem atribuição pode ser editada ou inativada por ele.
            var edicao = await professor.PutAsJsonAsync($"/api/departamentos/{cenario.TurmaComAtribuicaoId}",
                new { Nome = "Turma A rf17b", Tipo = "EBD", Ativo = false });

            Assert.Equal(HttpStatusCode.Forbidden, cadastro.StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, edicao.StatusCode);
            Assert.Equal(2, (await ListarAsync(admin)).Count);
            Assert.True((await LerAsync(admin, cenario.TurmaComAtribuicaoId)).GetProperty("ativo").GetBoolean());
        }

        private async Task<HttpClient> ClienteDoPerfilAsync(CenarioAcessoPessoa cenario, string perfil, string sufixo)
        {
            var (email, _) = await CenarioAcessoPessoa.CriarContaAsync(_fabrica, cenario.IgrejaId, perfil, sufixo);
            return await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, email);
        }

        private static async Task<int> IdAsync(HttpResponseMessage resposta)
        {
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.GetProperty("id").GetInt32();
        }

        private static async Task<JsonElement> LerAsync(HttpClient cliente, int departamentoId)
        {
            var resposta = await cliente.GetAsync($"/api/departamentos/{departamentoId}");
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.Clone();
        }

        private static async Task<List<JsonElement>> ListarAsync(HttpClient cliente)
        {
            var resposta = await cliente.GetAsync("/api/departamentos");
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.EnumerateArray().Select(t => t.Clone()).ToList();
        }

        private static async Task<string?> MensagemAsync(HttpResponseMessage resposta)
        {
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.GetProperty("mensagem").GetString();
        }
    }
}
