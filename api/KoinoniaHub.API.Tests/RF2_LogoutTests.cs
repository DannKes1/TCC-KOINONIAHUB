using System.Net;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.Net.Http.Headers;

namespace KoinoniaHub.API.Tests
{
    // RF2 / CSU03 (Realizar Logout), passo 2: a operação de encerramento de sessão responde
    // com o cookie de autenticação expirado, e o navegador o remove. O HttpClient da fábrica
    // guarda cookies como o navegador: depois do logout, a requisição seguinte sai sem o
    // kh_token e a API responde 401.
    public class RF2_LogoutTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private const string NomeCookie = "kh_token";

        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF2_LogoutTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task Logout_DevolveCookieExpirado_EARequisicaoSeguinteRecebe401()
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf2logout");
            var cliente = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);

            // Sessão aberta: a rota autenticada responde.
            Assert.Equal(HttpStatusCode.OK, (await cliente.GetAsync("/api/meus-dados")).StatusCode);

            var logout = await cliente.PostAsync("/api/auth/logout", content: null);

            Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
            Assert.True(logout.Headers.TryGetValues("Set-Cookie", out var cabecalhos));
            var cookie = SetCookieHeaderValue.Parse(
                Assert.Single(cabecalhos!, c => c.StartsWith($"{NomeCookie}=", StringComparison.Ordinal)));

            // Mesmo cookie (httpOnly, Secure, caminho /), vazio e com validade já vencida.
            Assert.True(string.IsNullOrEmpty(cookie.Value.Value));
            Assert.True(cookie.Expires.HasValue && cookie.Expires.Value < DateTimeOffset.UtcNow);
            Assert.True(cookie.HttpOnly);
            Assert.True(cookie.Secure);
            Assert.Equal("/", cookie.Path.Value);

            // O cliente descartou o cookie: a mesma rota agora exige nova autenticação.
            Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync("/api/meus-dados")).StatusCode);
        }
    }
}
