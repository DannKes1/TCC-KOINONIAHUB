using System.Net;
using System.Net.Http.Json;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // Operações de turma com o Professor sem atribuição nela (RNFs 27.1, 29.1, 30.1, 31.1, 32.1,
    // 35.1, 36.1 e 37.1: "perfil administrativo ou atribuição ativa na turma"). Até 19/12/2026 o
    // 403 dessas rotas vinha só pelo mesmo guarda das RNFs 28.1, 33.1 e 45.1, e em 31.1 e 32.1 o
    // testado era a conta Usuario. Aqui o Professor tem atribuição na turma A e nenhuma na turma B:
    // a mesma conta lê a turma A (200), o que prova que o 403 na turma B vem da falta de atribuição.
    // Nas escritas, nada muda no banco.
    public class RF27_RF37_ProfessorSemAtribuicaoTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF27_RF37_ProfessorSemAtribuicaoTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        [Fact]
        public async Task MatricularEInativarMatricula_TurmaSemAtribuicao_Retorna403ENadaMuda()
        {
            var (cenario, professor, turmaB) = await PrepararAsync("rf27p");
            var matriculasAntes = await LerMatriculasAsync(cenario.TurmaSemAtribuicaoId);

            var matricular = await professor.PostAsJsonAsync($"/api/departamentos/{cenario.TurmaSemAtribuicaoId}/matriculas",
                new { PessoaId = cenario.UsuarioComumPessoaId });
            var inativar = await professor.DeleteAsync($"/api/departamentos/{cenario.TurmaSemAtribuicaoId}/matriculas/{turmaB.MatriculaForaId}");

            Assert.Equal(HttpStatusCode.Forbidden, matricular.StatusCode);   // 27.1
            Assert.Equal(HttpStatusCode.Forbidden, inativar.StatusCode);     // 29.1
            Assert.Equal(matriculasAntes, await LerMatriculasAsync(cenario.TurmaSemAtribuicaoId));
        }

        [Fact]
        public async Task CadastrarEListarAulas_TurmaSemAtribuicao_Retorna403ENadaMuda()
        {
            var (cenario, professor, turmaB) = await PrepararAsync("rf30p");
            var aulasAntes = await ContarAulasAsync(turmaB.MateriaId);

            var cadastrar = await professor.PostAsJsonAsync("/api/aulas", new
            {
                Data = DateTime.UtcNow,
                Tema = "Aula do Professor sem atribuição",
                MateriaId = turmaB.MateriaId,
                ProfessorId = cenario.ProfessorPessoaId
            });
            var listarB = await professor.GetAsync($"/api/aulas?departamentoId={cenario.TurmaSemAtribuicaoId}");
            var listarA = await professor.GetAsync($"/api/aulas?departamentoId={cenario.TurmaComAtribuicaoId}");

            Assert.Equal(HttpStatusCode.Forbidden, cadastrar.StatusCode);    // 30.1
            Assert.Equal(HttpStatusCode.Forbidden, listarB.StatusCode);      // 31.1
            Assert.Equal(HttpStatusCode.OK, listarA.StatusCode);
            Assert.Equal(aulasAntes, await ContarAulasAsync(turmaB.MateriaId));
        }

        [Fact]
        public async Task AbrirESalvarChamada_TurmaSemAtribuicao_Retorna403ENadaMuda()
        {
            var (cenario, professor, turmaB) = await PrepararAsync("rf32p");
            var presencasAntes = await LerPresencasAsync(turmaB.AulaId);

            var abrir = await professor.GetAsync($"/api/aulas/{turmaB.AulaId}/chamada");
            var salvar = await professor.PostAsJsonAsync($"/api/aulas/{turmaB.AulaId}/presencas", new
            {
                Itens = new[] { new { AlunoDepartamentoId = turmaB.MatriculaForaId, Presente = true } },
                QuantidadeVisitantes = 3
            });
            var abrirA = await professor.GetAsync($"/api/aulas/{turmaB.AulaDaTurmaAId}/chamada");

            Assert.Equal(HttpStatusCode.Forbidden, abrir.StatusCode);        // 32.1
            Assert.Equal(HttpStatusCode.Forbidden, salvar.StatusCode);       // 32.1
            Assert.Equal(HttpStatusCode.OK, abrirA.StatusCode);
            Assert.Equal(presencasAntes, await LerPresencasAsync(turmaB.AulaId));
            Assert.Equal(0, await LerVisitantesAsync(turmaB.AulaId));
        }

        [Theory]
        [InlineData("frequencia-turma")]   // 35.1
        [InlineData("acompanhamento")]     // 36.1
        [InlineData("ranking-faltas")]     // 37.1
        public async Task RelatoriosDaTurma_TurmaSemAtribuicao_Retorna403(string relatorio)
        {
            var (cenario, professor, _) = await PrepararAsync($"rf35p{relatorio[0]}");

            var turmaB = await professor.GetAsync($"/api/relatorios/ebd/{relatorio}?departamentoId={cenario.TurmaSemAtribuicaoId}");
            var turmaA = await professor.GetAsync($"/api/relatorios/ebd/{relatorio}?departamentoId={cenario.TurmaComAtribuicaoId}");

            Assert.Equal(HttpStatusCode.Forbidden, turmaB.StatusCode);
            Assert.Equal(HttpStatusCode.OK, turmaA.StatusCode);
        }

        private sealed record TurmaB(int MateriaId, int AulaId, int MatriculaForaId, int AulaDaTurmaAId);

        // Cenário: o Professor tem atribuição na turma A e não na B. A turma B tem matéria, uma
        // aula Em aberto e a matrícula do Aluno Fora (semente do CenarioAcessoPessoa).
        private async Task<(CenarioAcessoPessoa cenario, HttpClient professor, TurmaB turmaB)> PrepararAsync(string sufixo)
        {
            var cenario = await CenarioAcessoPessoa.CriarAsync(_fabrica, sufixo);
            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);

            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            var materiaB = await db.Materias.Where(m => m.DepartamentoId == cenario.TurmaSemAtribuicaoId).Select(m => m.Id).SingleAsync();
            var aulaB = await db.Aulas.Where(a => a.MateriaId == materiaB).Select(a => a.Id).SingleAsync();
            var aulaA = await db.Aulas.Where(a => a.Materia.DepartamentoId == cenario.TurmaComAtribuicaoId).Select(a => a.Id).SingleAsync();
            var matriculaFora = await db.AlunosDepartamentos
                .Where(m => m.DepartamentoId == cenario.TurmaSemAtribuicaoId && m.PessoaId == cenario.AlunoForaId)
                .Select(m => m.Id).SingleAsync();

            return (cenario, professor, new TurmaB(materiaB, aulaB, matriculaFora, aulaA));
        }

        private async Task<string> LerMatriculasAsync(int departamentoId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            var matriculas = await db.AlunosDepartamentos.AsNoTracking()
                .Where(m => m.DepartamentoId == departamentoId)
                .OrderBy(m => m.Id)
                .Select(m => $"{m.Id}:{m.PessoaId}:{m.Ativo}:{m.DataSaida}")
                .ToListAsync();
            return string.Join("|", matriculas);
        }

        private async Task<int> ContarAulasAsync(int materiaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            return await db.Aulas.CountAsync(a => a.MateriaId == materiaId);
        }

        private async Task<string> LerPresencasAsync(int aulaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            var presencas = await db.Presencas.AsNoTracking()
                .Where(p => p.AulaId == aulaId)
                .OrderBy(p => p.Id)
                .Select(p => $"{p.Id}:{p.AlunoDepartamentoId}:{p.Presente}")
                .ToListAsync();
            return string.Join("|", presencas);
        }

        private async Task<int> LerVisitantesAsync(int aulaId)
        {
            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();
            return await db.Aulas.Where(a => a.Id == aulaId).Select(a => a.QuantidadeVisitantes).SingleAsync();
        }
    }
}
