using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KoinoniaHub.API.Aplicacao.Regras;
using KoinoniaHub.API.Dominio.Termos;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // Senha com espaço no começo ou no fim é recusada com 400 e a mensagem no campo, nos três
    // pontos que gravam senha: cadastro inicial (RF1), senha manual do novo usuário (RF13) e
    // primeiro acesso pelo convite (RF40). Antes, o primeiro acesso e o novo usuário gravavam a
    // senha aparada, e o login confere a senha como foi digitada: quem criava a senha com espaço
    // no fim não conseguia entrar. Espaço no meio continua valendo.
    public class RF1_RF13_RF40_SenhaSemEspacoTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF1_RF13_RF40_SenhaSemEspacoTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        private static async Task<string?> ErroDoCampoAsync(HttpResponseMessage resposta, string campo)
        {
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.GetProperty("errors").GetProperty(campo)[0].GetString();
        }

        private async Task<HttpStatusCode> LoginAsync(string email, string senha)
        {
            var resposta = await _fabrica.CreateClient().PostAsJsonAsync("/api/auth/login", new { Email = email, Senha = senha });
            return resposta.StatusCode;
        }

        [Theory]
        [InlineData("SenhaNova@456 ", "rf40sa")]
        [InlineData(" SenhaNova@456", "rf40sb")]
        [InlineData("SenhaNova@456\t", "rf40sc")]
        public async Task PrimeiroAcesso_SenhaComEspacoNasPontas_Recusada_ConviteContinuaValendo(string senha, string sufixo)
        {
            var cenario = await CenarioConvite.CriarAsync(_fabrica, sufixo);
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            var convite = await admin.PostAsync($"/api/usuarios/{cenario.AlvoId}/convite", content: null);
            using var jsonConvite = JsonDocument.Parse(await convite.Content.ReadAsStringAsync());
            var token = jsonConvite.RootElement.GetProperty("token").GetString();

            var publico = _fabrica.CreateClient();
            var resposta = await publico.PostAsJsonAsync("/api/auth/primeiro-acesso",
                new { Token = token, NovaSenha = senha, AceiteTermoVersao = TermosDeUso.Vigente.Versao });

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            Assert.Equal(SenhaSemEspacoNasPontas.Mensagem, await ErroDoCampoAsync(resposta, "NovaSenha"));
            // Nada foi gravado: o convite continua valendo.
            Assert.Equal(HttpStatusCode.OK, (await publico.GetAsync($"/api/auth/primeiro-acesso/{token}")).StatusCode);

            // Espaço no meio vale, e o login confere a senha exatamente como foi criada.
            var valida = await publico.PostAsJsonAsync("/api/auth/primeiro-acesso",
                new { Token = token, NovaSenha = "Senha Nova@456", AceiteTermoVersao = TermosDeUso.Vigente.Versao });
            Assert.Equal(HttpStatusCode.OK, valida.StatusCode);
            Assert.Equal(HttpStatusCode.OK, await LoginAsync(cenario.EmailAlvo, "Senha Nova@456"));
        }

        [Fact]
        public async Task CadastroInicial_SenhaComEspacoNoFim_Recusada_NadaCriado()
        {
            const string email = "admin.rf1senha@teste.com";

            var resposta = await _fabrica.CreateClient().PostAsJsonAsync("/api/auth/registrar-admin", new
            {
                Igreja = new { Nome = "Igreja RF1 Senha" },
                EmailAdmin = email,
                SenhaAdmin = "Cadastro@123 ",
                NomeAdmin = "Administrador RF1",
                AceiteTermoVersao = TermosDeUso.Vigente.Versao
            });

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            Assert.Equal(SenhaSemEspacoNasPontas.Mensagem, await ErroDoCampoAsync(resposta, "SenhaAdmin"));
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            Assert.False(await db.Usuarios.AnyAsync(u => u.Email == email));
            Assert.False(await db.Igrejas.AnyAsync(i => i.Nome == "Igreja RF1 Senha"));
        }

        [Theory]
        [InlineData("Inicial@123 ", "rf13sa")]
        [InlineData("      ", "rf13sb")]
        public async Task NovoUsuario_SenhaManualComEspacoNasPontas_Recusada_NadaCriado(string senha, string sufixo)
        {
            var email = $"nova.conta.{sufixo}@teste.com";
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, sufixo);
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);

            var resposta = await admin.PostAsJsonAsync("/api/usuarios", new
            {
                PessoaId = cenario.AlunoForaId,
                Email = email,
                Senha = senha,
                Perfil = "Usuario"
            });

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            Assert.Equal(SenhaSemEspacoNasPontas.Mensagem, await ErroDoCampoAsync(resposta, "Senha"));
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            Assert.False(await db.Usuarios.AnyAsync(u => u.Email == email));
        }

        [Fact]
        public async Task NovoUsuario_SenhaManualComEspacoNoMeio_GravadaComoDigitada()
        {
            const string email = "nova.conta.rf13sc@teste.com";
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, "rf13sc");
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);

            var resposta = await admin.PostAsJsonAsync("/api/usuarios", new
            {
                PessoaId = cenario.AlunoForaId,
                Email = email,
                Senha = "Inicial 123",
                Perfil = "Usuario"
            });

            Assert.True(resposta.IsSuccessStatusCode, await resposta.Content.ReadAsStringAsync());
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            var usuario = await db.Usuarios.AsNoTracking().SingleAsync(u => u.Email == email);
            Assert.True(BCrypt.Net.BCrypt.Verify("Inicial 123", usuario.SenhaHash));
        }
    }
}
