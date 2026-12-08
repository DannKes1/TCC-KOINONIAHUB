using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KoinoniaHub.API.Tests.Infraestrutura;

namespace KoinoniaHub.API.Tests
{
    // RF24 e RF25 / CSU08 (Gerir Matérias): cadastro e edição pela API. Passos 3 a 6 (nome e
    // ordem de exibição gravados e devolvidos), FA1 (nome repetido na turma recusado, sem
    // diferenciar maiúsculas) e as RNFs 24.1/25.1 (gestão ou atribuição ativa na turma; o
    // Professor fora da turma e a conta de perfil Usuário recebem 403, RNF 21.4).
    public class RF24_RF25_MateriaTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private const string MensagemNomeRepetido = "Já existe uma matéria com este nome neste departamento.";

        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF24_RF25_MateriaTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task Criar_GravaNomeEOrdem_ERecusaNomeRepetidoNaTurma()
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf24a");
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);

            var criada = await admin.PostAsJsonAsync("/api/materias", new
            {
                Nome = "  Evangelhos  ",
                OrdemExibicao = 3,
                DepartamentoId = cenario.TurmaSemAtribuicaoId
            });

            Assert.Equal(HttpStatusCode.Created, criada.StatusCode);
            var id = await IdAsync(criada);
            var lida = await LerAsync(admin, id);
            Assert.Equal("Evangelhos", lida.GetProperty("nome").GetString());
            Assert.Equal(3, lida.GetProperty("ordemExibicao").GetInt32());
            Assert.True(lida.GetProperty("ativo").GetBoolean());
            Assert.Equal(cenario.TurmaSemAtribuicaoId, lida.GetProperty("departamentoId").GetInt32());

            // FA1: o mesmo nome com outra caixa, na mesma turma, é recusado e não grava.
            var repetida = await admin.PostAsJsonAsync("/api/materias", new
            {
                Nome = "EVANGELHOS",
                DepartamentoId = cenario.TurmaSemAtribuicaoId
            });

            Assert.Equal(HttpStatusCode.BadRequest, repetida.StatusCode);
            Assert.Equal(MensagemNomeRepetido, await MensagemAsync(repetida));
            Assert.Equal(2, await QuantidadeNaTurmaAsync(admin, cenario.TurmaSemAtribuicaoId));

            // Em outra turma o nome é livre.
            var outraTurma = await admin.PostAsJsonAsync("/api/materias", new
            {
                Nome = "Evangelhos",
                DepartamentoId = cenario.TurmaComAtribuicaoId
            });
            Assert.Equal(HttpStatusCode.Created, outraTurma.StatusCode);
        }

        [Fact]
        public async Task Editar_AlteraNomeEOrdem_ERecusaNomeDeOutraMateriaDaTurma()
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf25a");
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            var id = await IdAsync(await admin.PostAsJsonAsync("/api/materias", new
            {
                Nome = "Atos",
                OrdemExibicao = 1,
                DepartamentoId = cenario.TurmaSemAtribuicaoId
            }));

            var edicao = await admin.PutAsJsonAsync($"/api/materias/{id}", new { Nome = "Atos dos Apóstolos", OrdemExibicao = 5 });

            Assert.Equal(HttpStatusCode.NoContent, edicao.StatusCode);
            var lida = await LerAsync(admin, id);
            Assert.Equal("Atos dos Apóstolos", lida.GetProperty("nome").GetString());
            Assert.Equal(5, lida.GetProperty("ordemExibicao").GetInt32());

            // O nome da outra matéria da mesma turma (semeada) não pode ser reaproveitado.
            var repetida = await admin.PutAsJsonAsync($"/api/materias/{id}", new { Nome = "materia b rf25a", OrdemExibicao = 5 });

            Assert.Equal(HttpStatusCode.BadRequest, repetida.StatusCode);
            Assert.Equal(MensagemNomeRepetido, await MensagemAsync(repetida));
            Assert.Equal("Atos dos Apóstolos", (await LerAsync(admin, id)).GetProperty("nome").GetString());
        }

        [Fact]
        public async Task ProfessorComAtribuicao_CriaNaSuaTurma_EForaDelaOuComPerfilUsuarioRecebe403()
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf24b");
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);
            var (emailUsuario, _) = await CenarioAcessoPessoa.CriarContaAsync(
                _fabrica, cenario.IgrejaId, "Usuario", "rf24b2", cenario.TurmaComAtribuicaoId);
            var usuario = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, emailUsuario);
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);

            var naSuaTurma = await professor.PostAsJsonAsync("/api/materias", new { Nome = "Salmos", DepartamentoId = cenario.TurmaComAtribuicaoId });
            var foraDaTurma = await professor.PostAsJsonAsync("/api/materias", new { Nome = "Provérbios", DepartamentoId = cenario.TurmaSemAtribuicaoId });
            var perfilUsuario = await usuario.PostAsJsonAsync("/api/materias", new { Nome = "Jó", DepartamentoId = cenario.TurmaComAtribuicaoId });

            Assert.Equal(HttpStatusCode.Created, naSuaTurma.StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, foraDaTurma.StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, perfilUsuario.StatusCode);

            // A edição segue a mesma regra: a matéria da turma sem atribuição fica intacta.
            var materiaForaId = (await ListarAsync(admin, cenario.TurmaSemAtribuicaoId)).Single().GetProperty("id").GetInt32();
            var edicaoFora = await professor.PutAsJsonAsync($"/api/materias/{materiaForaId}", new { Nome = "Alterada", OrdemExibicao = 0 });
            Assert.Equal(HttpStatusCode.Forbidden, edicaoFora.StatusCode);
            Assert.Equal("Materia B rf24b",(await LerAsync(admin, materiaForaId)).GetProperty("nome").GetString());

            Assert.Equal(2, await QuantidadeNaTurmaAsync(admin, cenario.TurmaComAtribuicaoId));
            Assert.Equal(1, await QuantidadeNaTurmaAsync(admin, cenario.TurmaSemAtribuicaoId));
        }

        private static async Task<int> IdAsync(HttpResponseMessage resposta)
        {
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.GetProperty("id").GetInt32();
        }

        private static async Task<JsonElement> LerAsync(HttpClient cliente, int materiaId)
        {
            var resposta = await cliente.GetAsync($"/api/materias/{materiaId}");
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.Clone();
        }

        private static async Task<List<JsonElement>> ListarAsync(HttpClient cliente, int departamentoId)
        {
            var resposta = await cliente.GetAsync($"/api/materias?departamentoId={departamentoId}");
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.EnumerateArray().Select(m => m.Clone()).ToList();
        }

        private static async Task<int> QuantidadeNaTurmaAsync(HttpClient cliente, int departamentoId) =>
            (await ListarAsync(cliente, departamentoId)).Count;

        private static async Task<string?> MensagemAsync(HttpResponseMessage resposta)
        {
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.GetProperty("mensagem").GetString();
        }
    }
}
