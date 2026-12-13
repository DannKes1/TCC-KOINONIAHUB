using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KoinoniaHub.API.Aplicacao.Regras;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // Grupo 6b. RF9: a situação da pessoa é "Ativo" ou "Inativo". Outro texto (inclusive com
    // outra caixa ou vazio) recebe 400 com a mensagem no campo Situacao, e nada muda: antes, um
    // valor diferente de "Inativo" deixava a pessoa fora das ativas sem encerrar a matrícula.
    public class RF9_SituacaoPessoaTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF9_SituacaoPessoaTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Theory]
        [InlineData("Afastado", "rf9sa1")]
        [InlineData("inativo", "rf9sa2")]
        [InlineData("Inativo ", "rf9sa3")]
        [InlineData("", "rf9sa4")]
        public async Task Atualizar_SituacaoForaDeAtivoOuInativo_Retorna400ENadaMuda(string situacao, string sufixo)
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, sufixo);
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);

            var resposta = await admin.PutAsJsonAsync($"/api/pessoas/{cenario.AlunoDentroId}", new { Nome = "Aluno Dentro alterado", Situacao = situacao });

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            Assert.Equal(SituacaoPessoa.Mensagem, await MensagemDoCampoAsync(resposta));

            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            var pessoa = await db.Pessoas.AsNoTracking().SingleAsync(p => p.Id == cenario.AlunoDentroId);
            Assert.Equal("Ativo", pessoa.Situacao);
            Assert.NotEqual("Aluno Dentro alterado", pessoa.Nome);
            Assert.True(await db.AlunosDepartamentos.AnyAsync(m => m.PessoaId == cenario.AlunoDentroId && m.Ativo));
        }

        [Fact]
        public async Task Criar_SituacaoForaDeAtivoOuInativo_Retorna400ENaoCria()
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf9sc");
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);

            var resposta = await admin.PostAsJsonAsync("/api/pessoas", new { Nome = "Pessoa Situacao rf9sc", Situacao = "Visitante" });

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            Assert.Equal(SituacaoPessoa.Mensagem, await MensagemDoCampoAsync(resposta));

            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            Assert.False(await db.Pessoas.AnyAsync(p => p.Nome == "Pessoa Situacao rf9sc"));
        }

        // Os dois valores válidos continuam aceitos, e a situação omitida continua "Ativo".
        [Fact]
        public async Task Criar_AtivoInativoOuSemSituacao_Cria()
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf9sd");
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);

            Assert.Equal(HttpStatusCode.Created,
                (await admin.PostAsJsonAsync("/api/pessoas", new { Nome = "Pessoa Ativa rf9sd", Situacao = "Ativo" })).StatusCode);
            Assert.Equal(HttpStatusCode.Created,
                (await admin.PostAsJsonAsync("/api/pessoas", new { Nome = "Pessoa Inativa rf9sd", Situacao = "Inativo" })).StatusCode);
            Assert.Equal(HttpStatusCode.Created,
                (await admin.PostAsJsonAsync("/api/pessoas", new { Nome = "Pessoa Sem Situacao rf9sd" })).StatusCode);

            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            var situacoes = await db.Pessoas.AsNoTracking()
                .Where(p => p.Nome.EndsWith(" rf9sd") && p.Nome.StartsWith("Pessoa "))
                .ToDictionaryAsync(p => p.Nome, p => p.Situacao);
            Assert.Equal("Ativo", situacoes["Pessoa Ativa rf9sd"]);
            Assert.Equal("Inativo", situacoes["Pessoa Inativa rf9sd"]);
            Assert.Equal("Ativo", situacoes["Pessoa Sem Situacao rf9sd"]);
        }

        private static async Task<string?> MensagemDoCampoAsync(HttpResponseMessage resposta)
        {
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            var mensagens = json.RootElement.GetProperty("errors").GetProperty("Situacao")
                .EnumerateArray().Select(e => e.GetString()).ToList();
            return Assert.Single(mensagens);
        }
    }
}
