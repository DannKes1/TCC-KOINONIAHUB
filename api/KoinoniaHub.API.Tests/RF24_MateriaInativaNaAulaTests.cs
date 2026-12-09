using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // RF24 / RF32 / RF45: matéria inativa não recebe aula nova. A aula antiga de uma matéria
    // inativada continua abrindo (aula, chamada) e pode ser editada mantendo a própria
    // matéria; trocar a matéria da aula só por uma ativa.
    public class RF24_MateriaInativaNaAulaTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private const string Mensagem = "Esta matéria está inativa. Escolha uma matéria ativa da turma ou reative a matéria.";

        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF24_MateriaInativaNaAulaTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task CriarAula_ComMateriaInativa_Retorna400ENaoGrava()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf24mi1");
            await InativarMateriaAsync(cenario.MateriaId);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);

            var resposta = await professor.PostAsJsonAsync("/api/aulas", new
            {
                Data = DateTime.UtcNow.Date,
                MateriaId = cenario.MateriaId,
                ProfessorId = cenario.ProfessorPessoaId
            });

            Assert.Equal(HttpStatusCode.BadRequest, resposta.StatusCode);
            Assert.Equal(Mensagem, await MensagemAsync(resposta));
            Assert.Equal(0, await ContarAulasAsync(cenario.MateriaId));
        }

        [Fact]
        public async Task AulaAntiga_DeMateriaInativada_AbreEEditaComAPropriaMateria()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf24mi2");
            var aulaId = await cenario.CriarAulaAsync(_fabrica, SituacaoAula.EmAberto);
            await InativarMateriaAsync(cenario.MateriaId);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);

            Assert.Equal(HttpStatusCode.OK, (await professor.GetAsync($"/api/aulas/{aulaId}")).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await professor.GetAsync($"/api/aulas/{aulaId}/chamada")).StatusCode);

            var aula = await CenarioAula.LerAulaAsync(_fabrica, aulaId);
            var editar = await professor.PutAsJsonAsync($"/api/aulas/{aulaId}", new
            {
                Data = DateTime.SpecifyKind(aula.Data, DateTimeKind.Utc),
                Tema = "Tema novo",
                MateriaId = cenario.MateriaId,
                ProfessorId = cenario.ProfessorPessoaId
            });

            Assert.Equal(HttpStatusCode.OK, editar.StatusCode);
            Assert.Equal("Tema novo", (await CenarioAula.LerAulaAsync(_fabrica, aulaId)).Tema);
        }

        [Fact]
        public async Task EditarAula_TrocandoPorOutraMateriaInativa_Retorna400_EPorAtivaAceita()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf24mi3");
            var aulaId = await cenario.CriarAulaAsync(_fabrica, SituacaoAula.EmAberto);
            var inativaId = await CriarMateriaAsync(cenario.TurmaId, "Inativa rf24mi3", ativa: false);
            var ativaId = await CriarMateriaAsync(cenario.TurmaId, "Ativa rf24mi3", ativa: true);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);
            var data = DateTime.SpecifyKind((await CenarioAula.LerAulaAsync(_fabrica, aulaId)).Data, DateTimeKind.Utc);

            var paraInativa = await professor.PutAsJsonAsync($"/api/aulas/{aulaId}", new
            {
                Data = data, MateriaId = inativaId, ProfessorId = cenario.ProfessorPessoaId
            });
            Assert.Equal(HttpStatusCode.BadRequest, paraInativa.StatusCode);
            Assert.Equal(Mensagem, await MensagemAsync(paraInativa));
            Assert.Equal(cenario.MateriaId, (await CenarioAula.LerAulaAsync(_fabrica, aulaId)).MateriaId);

            var paraAtiva = await professor.PutAsJsonAsync($"/api/aulas/{aulaId}", new
            {
                Data = data, MateriaId = ativaId, ProfessorId = cenario.ProfessorPessoaId
            });
            Assert.Equal(HttpStatusCode.OK, paraAtiva.StatusCode);
            Assert.Equal(ativaId, (await CenarioAula.LerAulaAsync(_fabrica, aulaId)).MateriaId);
        }

        private async Task InativarMateriaAsync(int materiaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            var materia = await db.Materias.SingleAsync(m => m.Id == materiaId);
            materia.Ativo = false;
            await db.SaveChangesAsync();
        }

        private async Task<int> CriarMateriaAsync(int turmaId, string nome, bool ativa)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            var materia = new Materia { Nome = nome, DepartamentoId = turmaId, Ativo = ativa };
            db.Add(materia);
            await db.SaveChangesAsync();
            return materia.Id;
        }

        private async Task<int> ContarAulasAsync(int materiaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            return await db.Aulas.CountAsync(a => a.MateriaId == materiaId);
        }

        private static async Task<string?> MensagemAsync(HttpResponseMessage resposta)
        {
            using var json = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
            return json.RootElement.GetProperty("mensagem").GetString();
        }
    }
}
