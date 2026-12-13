using System.Net;
using System.Text.Json;
using KoinoniaHub.API.Aplicacao.Tempo;
using KoinoniaHub.API.Dominio.Entidades;
using KoinoniaHub.API.Infraestrutura.Dados;
using KoinoniaHub.API.Tests.Infraestrutura;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace KoinoniaHub.API.Tests
{
    // Painel da gestão (RF3; RNFs 3.4 a 3.6; CSU04 passo 3, FA1 e FE1): uma rota só de leitura,
    // GET /api/relatorios/ebd/painel-gestao, só para os perfis de gestão, sem nomes de alunos.
    // Os números por turma são os mesmos dos relatórios (RF35, RF36, RF38) no mesmo período.
    public class RF3_PainelGestaoTests : IClassFixture<KoinoniaHubWebApplicationFactory>
    {
        private const string Rota = "/api/relatorios/ebd/painel-gestao";
        private readonly KoinoniaHubWebApplicationFactory _fabrica;

        public RF3_PainelGestaoTests(KoinoniaHubWebApplicationFactory fabrica)
        {
            _fabrica = fabrica;
        }

        private RelogioIgreja Relogio => _fabrica.Services.GetRequiredService<RelogioIgreja>();

        [Fact]
        public async Task SoOsPerfisDeGestao_ProfessorEUsuarioRecebem403_SemLogin401()
        {
            var cenario = await CenarioAula.CriarAsync(_fabrica, "rf3pg1");

            foreach (var perfil in new[] { "Pastor", "Superintendente" })
            {
                var (email, _) = await CenarioAcessoPessoa.CriarContaAsync(_fabrica, cenario.IgrejaId, perfil, $"rf3pg1{perfil}");
                var cliente = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, email);
                Assert.Equal(HttpStatusCode.OK, (await cliente.GetAsync(Rota)).StatusCode);
            }

            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailAdmin);
            Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync(Rota)).StatusCode);

            var professor = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, cenario.EmailProfessor);
            var recusa = await professor.GetAsync(Rota);
            Assert.Equal(HttpStatusCode.Forbidden, recusa.StatusCode);
            using (var json = JsonDocument.Parse(await recusa.Content.ReadAsStringAsync()))
                Assert.False(string.IsNullOrWhiteSpace(json.RootElement.GetProperty("mensagem").GetString()));

            var (emailUsuario, _) = await CenarioAcessoPessoa.CriarContaAsync(_fabrica, cenario.IgrejaId, "Usuario", "rf3pg1usuario");
            var usuario = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, emailUsuario);
            Assert.Equal(HttpStatusCode.Forbidden, (await usuario.GetAsync(Rota)).StatusCode);

            Assert.Equal(HttpStatusCode.Unauthorized, (await _fabrica.CreateClient().GetAsync(Rota)).StatusCode);
        }

        [Fact]
        public async Task VisaoRapida_ContaPessoasDistintas_SoTurmasAtivas_SemOutraIgreja()
        {
            var c = await MontarAsync("rf3pg2");
            await CenarioAula.CriarAsync(_fabrica, "rf3pg2outra"); // outra igreja, com alunos

            using var json = await LerPainelAsync(c.EmailAdmin);
            var raiz = json.RootElement;

            // Turma 1 (A e B) e turma 2 (A e C) ativas; a turma inativa (D) não entra.
            Assert.Equal(2, raiz.GetProperty("turmasAtivas").GetInt32());
            // A está nas duas turmas e conta uma vez; o aluno inativo da turma 1 e D não contam.
            Assert.Equal(3, raiz.GetProperty("alunosMatriculados").GetInt32());

            var turmas = raiz.GetProperty("turmas").EnumerateArray().ToList();
            Assert.Equal(new[] { c.TurmaUmId, c.TurmaDoisId }.OrderBy(x => x), turmas.Select(t => t.GetProperty("departamentoId").GetInt32()).OrderBy(x => x));
            // Na coluna, matrículas: a soma (4) passa do total de pessoas (3).
            Assert.Equal(4, turmas.Sum(t => t.GetProperty("matriculas").GetInt32()));
        }

        [Fact]
        public async Task EmAtencao_ContaPessoasDistintas_CriticaSeCriticaEmAlgumaTurma()
        {
            var c = await MontarAsync("rf3pg3");

            using var json = await LerPainelAsync(c.EmailAdmin);
            var raiz = json.RootElement;

            // A crítica nas duas turmas (conta uma vez); C em atenção na turma 2; B sem alerta.
            Assert.Equal(2, raiz.GetProperty("alunosEmAtencao").GetInt32());
            Assert.Equal(1, raiz.GetProperty("alunosCriticos").GetInt32());

            var porTurma = raiz.GetProperty("turmas").EnumerateArray()
                .ToDictionary(t => t.GetProperty("departamentoId").GetInt32());
            Assert.Equal(1, porTurma[c.TurmaUmId].GetProperty("emAtencao").GetInt32());
            Assert.Equal(1, porTurma[c.TurmaUmId].GetProperty("criticos").GetInt32());
            Assert.Equal(2, porTurma[c.TurmaDoisId].GetProperty("emAtencao").GetInt32());
            Assert.Equal(1, porTurma[c.TurmaDoisId].GetProperty("criticos").GetInt32());
        }

        [Fact]
        public async Task NumerosPorTurma_IguaisAosDosRelatorios_NoMesmoPeriodo()
        {
            var c = await MontarAsync("rf3pg4");
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, c.EmailAdmin);

            using var json = await LerPainelAsync(c.EmailAdmin);
            var raiz = json.RootElement;
            var inicio = raiz.GetProperty("dataInicio").GetString();
            var fim = raiz.GetProperty("dataFim").GetString();
            Assert.Equal(Relogio.HojeLocal().ToString("yyyy-MM-dd"), fim);
            Assert.Equal(Relogio.HojeLocal().AddDays(-90).ToString("yyyy-MM-dd"), inicio);
            Assert.Equal(75m, raiz.GetProperty("limiarAtencao").GetDecimal());
            Assert.Equal(50m, raiz.GetProperty("limiarCritico").GetDecimal());
            Assert.Equal(3, raiz.GetProperty("faltasConsecutivasCritico").GetInt32());

            foreach (var turma in raiz.GetProperty("turmas").EnumerateArray())
            {
                var id = turma.GetProperty("departamentoId").GetInt32();
                using var freq = JsonDocument.Parse(await admin.GetStringAsync(
                    $"/api/relatorios/ebd/frequencia-turma?departamentoId={id}&dataInicio={inicio}&dataFim={fim}"));
                using var acomp = JsonDocument.Parse(await admin.GetStringAsync(
                    $"/api/relatorios/ebd/acompanhamento?departamentoId={id}&dataInicio={inicio}&dataFim={fim}"));

                Assert.Equal(freq.RootElement.GetProperty("percentualPresencaGeral").GetDecimal(), turma.GetProperty("frequencia").GetDecimal());
                Assert.Equal(freq.RootElement.GetProperty("totalAulas").GetInt32(), turma.GetProperty("aulasConsolidadas").GetInt32());
                Assert.Equal(acomp.RootElement.GetProperty("totalAlunos").GetInt32(), turma.GetProperty("matriculas").GetInt32());
                Assert.Equal(
                    acomp.RootElement.GetProperty("totalAtencao").GetInt32() + acomp.RootElement.GetProperty("totalCritico").GetInt32(),
                    turma.GetProperty("emAtencao").GetInt32());
                Assert.Equal(acomp.RootElement.GetProperty("totalCritico").GetInt32(), turma.GetProperty("criticos").GetInt32());
            }

            // Último dia com aulas Consolidadas: os mesmos totais do Resumo do dia dessa data.
            var ultimo = raiz.GetProperty("ultimoDia");
            var data = ultimo.GetProperty("data").GetString();
            Assert.Equal(Relogio.HojeLocal().AddDays(-8).ToString("yyyy-MM-dd"), data);
            using var resumo = JsonDocument.Parse(await admin.GetStringAsync($"/api/relatorios/ebd/resumo-dia?data={data}"));
            Assert.Equal(resumo.RootElement.GetProperty("totalPresentes").GetInt32(), ultimo.GetProperty("presentes").GetInt32());
            Assert.Equal(resumo.RootElement.GetProperty("totalAusentes").GetInt32(), ultimo.GetProperty("ausentes").GetInt32());
            Assert.Equal(resumo.RootElement.GetProperty("totalVisitantes").GetInt32(), ultimo.GetProperty("visitantes").GetInt32());
            Assert.Equal(2, ultimo.GetProperty("visitantes").GetInt32());
        }

        [Fact]
        public async Task AulasEmAberto_TodasAsDatas_PendentesEmDestaque_ChamadasDoGestorQueDaAula()
        {
            var c = await MontarAsync("rf3pg5");

            using var json = await LerPainelAsync(c.EmailAdmin);
            var raiz = json.RootElement;

            // Turma 1: Em aberto há 3 dias (pendente) e daqui a 2 dias; turma 2: Em aberto ontem
            // (pendente); a da turma inativa não entra.
            Assert.Equal(3, raiz.GetProperty("aulasEmAberto").GetInt32());
            Assert.Equal(2, raiz.GetProperty("aulasPendentesFechamento").GetInt32());
            var pendentes = raiz.GetProperty("aulasPendentes").EnumerateArray().Select(a => a.GetProperty("id").GetInt32()).ToList();
            Assert.Equal(new[] { c.AulaPendenteTurmaUm, c.AulaPendenteTurmaDois }.OrderBy(x => x), pendentes.OrderBy(x => x));

            var porTurma = raiz.GetProperty("turmas").EnumerateArray()
                .ToDictionary(t => t.GetProperty("departamentoId").GetInt32());
            Assert.Equal(2, porTurma[c.TurmaUmId].GetProperty("aulasEmAberto").GetInt32());
            Assert.Equal(1, porTurma[c.TurmaUmId].GetProperty("aulasPendentesFechamento").GetInt32());

            // O Admin tem atribuição na turma 2: só a aula dela vem como chamada pendente.
            var chamada = Assert.Single(raiz.GetProperty("chamadasPendentes").EnumerateArray());
            Assert.Equal(c.AulaPendenteTurmaDois, chamada.GetProperty("aulaId").GetInt32());
            Assert.True(chamada.GetProperty("pendenteFechamento").GetBoolean());

            // O Pastor, sem atribuição, não tem chamadas pendentes.
            var (emailPastor, _) = await CenarioAcessoPessoa.CriarContaAsync(_fabrica, c.IgrejaId, "Pastor", "rf3pg5pastor");
            using var doPastor = await LerPainelAsync(emailPastor);
            Assert.Empty(doPastor.RootElement.GetProperty("chamadasPendentes").EnumerateArray());
        }

        [Fact]
        public async Task SemAulaConsolidada_FrequenciaNulaEUltimoDiaNulo_ERespostaSemNomesDeAlunos()
        {
            var vazio = await CenarioAula.CriarAsync(_fabrica, "rf3pg6");
            using (var json = await LerPainelAsync(vazio.EmailAdmin))
            {
                var turma = Assert.Single(json.RootElement.GetProperty("turmas").EnumerateArray());
                Assert.Equal(JsonValueKind.Null, turma.GetProperty("frequencia").ValueKind);
                Assert.Equal(0, turma.GetProperty("aulasConsolidadas").GetInt32());
                Assert.Equal(JsonValueKind.Null, json.RootElement.GetProperty("ultimoDia").ValueKind);
            }

            var c = await MontarAsync("rf3pg7");
            var admin = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, c.EmailAdmin);
            var bruto = await admin.GetStringAsync(Rota);
            foreach (var nome in c.NomesDosAlunos)
                Assert.DoesNotContain(nome, bruto);
        }

        private async Task<JsonDocument> LerPainelAsync(string email)
        {
            var cliente = await CenarioAcessoPessoa.ClienteAutenticadoAsync(_fabrica, email);
            var resposta = await cliente.GetAsync(Rota);
            Assert.Equal(HttpStatusCode.OK, resposta.StatusCode);
            return JsonDocument.Parse(await resposta.Content.ReadAsStringAsync());
        }

        // Cenário do Painel, sobre o CenarioAula (turma 1 com A e B ativos e um aluno inativo):
        // - turma 2 ativa, com A (de novo) e C; o Admin tem atribuição nela;
        // - turma inativa, com D matriculado ativo e uma aula Em aberto;
        // - aulas Consolidadas há 10, 9 e 8 dias nas duas turmas: A falta todas (crítica nas
        //   duas), B vem a todas, C falta só a última (em atenção, 66,67%); 2 visitantes no dia -8;
        // - Em aberto: turma 1 há 3 dias (pendente) e daqui a 2 dias; turma 2 ontem (pendente).
        private async Task<CenarioPainel> MontarAsync(string sufixo)
        {
            var baseAula = await CenarioAula.CriarAsync(_fabrica, sufixo);
            var hoje = Relogio.HojeLocal();
            DateTime Dia(int deslocamento) => Relogio.InicioDoDiaUtc(hoje.AddDays(deslocamento)).AddHours(10);

            using var escopo = _fabrica.Services.CreateScope();
            var db = escopo.ServiceProvider.GetRequiredService<KoinoniaHubDbContext>();

            var igreja = await db.Igrejas.SingleAsync(i => i.Id == baseAula.IgrejaId);
            var pessoaA = await db.AlunosDepartamentos.Where(m => m.Id == baseAula.MatriculaAId).Select(m => m.PessoaId).SingleAsync();
            var adminPessoaId = await db.Usuarios.Where(u => u.Email == baseAula.EmailAdmin).Select(u => u.PessoaId!.Value).SingleAsync();

            var turmaDois = new Departamento { Nome = $"Turma Dois {sufixo}", Igreja = igreja };
            var materiaDois = new Materia { Nome = $"Materia Dois {sufixo}", Departamento = turmaDois };
            var turmaInativa = new Departamento { Nome = $"Turma Inativa {sufixo}", Igreja = igreja, Ativo = false };
            var materiaInativa = new Materia { Nome = $"Materia Inativa {sufixo}", Departamento = turmaInativa };
            var alunoC = new Pessoa { Nome = $"Aluno C {sufixo}", Igreja = igreja };
            var alunoD = new Pessoa { Nome = $"Aluno D {sufixo}", Igreja = igreja };
            db.AddRange(materiaDois, materiaInativa);

            var entrada = CenarioAula.EntradaDosAlunos;
            var matriculaA2 = new AlunoDepartamento { PessoaId = pessoaA, Departamento = turmaDois, DataMatricula = entrada };
            var matriculaC = new AlunoDepartamento { Pessoa = alunoC, Departamento = turmaDois, DataMatricula = entrada };
            var matriculaD = new AlunoDepartamento { Pessoa = alunoD, Departamento = turmaInativa, DataMatricula = entrada };
            db.AddRange(matriculaA2, matriculaC, matriculaD);
            db.Add(new Atribuicao { Funcao = "Professor", PessoaId = adminPessoaId, Departamento = turmaDois });
            await db.SaveChangesAsync();

            foreach (var d in new[] { -10, -9, -8 })
            {
                var visitantes = d == -8 ? 2 : 0;
                AdicionarAula(db, baseAula.MateriaId, baseAula.ProfessorPessoaId, Dia(d), SituacaoAula.Consolidada, visitantes,
                    (baseAula.MatriculaAId, false), (baseAula.MatriculaBId, true));
                AdicionarAula(db, materiaDois.Id, baseAula.ProfessorPessoaId, Dia(d), SituacaoAula.Consolidada, 0,
                    (matriculaA2.Id, false), (matriculaC.Id, d != -8));
            }

            var pendenteUm = AdicionarAula(db, baseAula.MateriaId, baseAula.ProfessorPessoaId, Dia(-3), SituacaoAula.EmAberto, 0);
            AdicionarAula(db, baseAula.MateriaId, baseAula.ProfessorPessoaId, Dia(2), SituacaoAula.EmAberto, 0);
            var pendenteDois = AdicionarAula(db, materiaDois.Id, baseAula.ProfessorPessoaId, Dia(-1), SituacaoAula.EmAberto, 0);
            AdicionarAula(db, materiaInativa.Id, baseAula.ProfessorPessoaId, Dia(-3), SituacaoAula.EmAberto, 0);
            await db.SaveChangesAsync();

            return new CenarioPainel(
                baseAula.IgrejaId, baseAula.EmailAdmin, baseAula.TurmaId, turmaDois.Id,
                pendenteUm.Id, pendenteDois.Id,
                new[] { baseAula.NomeAlunoA, baseAula.NomeAlunoB, baseAula.NomeAlunoInativo, alunoC.Nome, alunoD.Nome });
        }

        private static Aula AdicionarAula(
            KoinoniaHubDbContext db, int materiaId, int professorId, DateTime data, string situacao, int visitantes,
            params (int matriculaId, bool presente)[] presencas)
        {
            var aula = new Aula
            {
                Data = data,
                MateriaId = materiaId,
                ProfessorId = professorId,
                Situacao = situacao,
                QuantidadeVisitantes = visitantes
            };
            db.Add(aula);
            foreach (var (matriculaId, presente) in presencas)
                db.Add(new Presenca { Aula = aula, AlunoDepartamentoId = matriculaId, Presente = presente });
            return aula;
        }

        private sealed record CenarioPainel(
            int IgrejaId,
            string EmailAdmin,
            int TurmaUmId,
            int TurmaDoisId,
            int AulaPendenteTurmaUmId,
            int AulaPendenteTurmaDoisId,
            string[] NomesDosAlunos)
        {
            public int AulaPendenteTurmaUm => AulaPendenteTurmaUmId;
            public int AulaPendenteTurmaDois => AulaPendenteTurmaDoisId;
        }
    }
}
