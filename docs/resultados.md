# Resultados — KoinoniaHub

Material para o capítulo de Resultados do TCC (registro do projeto, seções 5 e
7.5; monografia, seção 5.1). Etapa 7.3, 19 a 22/10/2026; atualizado em 31/10/2026 com as entregas
de aderência à monografia (A a D, 28 a 31/10/2026; seção 7) e com a análise estática do código
(seção 8), em 02/11/2026 com a implantação em VPS (HTTPS e HSTS na nota 3.1; implantação e
backup na seção 4), em 03/11/2026 com a Corretiva G2 (um e-mail por pessoa: RNFs 7.6, 8.4 e 13.5
na seção 4; RF14 na seção 7) e em 04/11/2026 com a Corretiva G5 (pessoa inativa sem acesso e
sessão encerrada na hora: RNFs 9.3 e 14.4 na seção 7; diálogos e páginas conferidos a 360 px
pelos E2E-M4 e E2E-M5) em 05/11/2026 com a análise do SonarCloud depois das corretivas (seção
8.4) e em 07/11/2026 com os textos da conferência final aplicados no .docx e a Corretiva G6
(perfil alterado encerra a sessão e pessoa inativa sem acesso nem função: RNFs 14.5 e 9.4 na seção 7)
e com a análise do SonarCloud depois dela (seção 8.6), e em 08/11/2026 com o lote 4 de texto (RNFs
26.1 e 35.6 na seção 7) e com a revisão das tabelas das seções 2 a 4 (CSU01, CSU04 e CSU16 Aprovados, o CSU01
com a validação junto aos campos no FA1; FA2 do CSU12 com teste; RNFs 9.3, 9.4, 14.4 e 14.5 na seção 3). Fechado em 19/12/2026 com os testes de dezembro (CSU03, CSU08, CSU17 e CSU18
Aprovados, seção 2, e as linhas parciais de Segurança cobertas, seções 3 e 5), a análise do SonarCloud de 19/12 (seção
8.9) e a publicação final com a medição de desempenho (seção 9). Revisto em 22/12/2026 contra o código publicado: todas as
classes de teste da API e todos os specs do front citados nas seções 2 a 4, com as contagens de hoje, e as RNFs 3.4 a
3.7, 27.4 a 27.7, 30.3, 32.7 e 45.6 incluídas.

A monografia avalia o sistema por quatro características da ISO/IEC 25010. Este documento reúne
a evidência de três delas:

| Característica | Evidência | Seção |
| --- | --- | --- |
| Adequação Funcional | Tabela CSU → teste → resultado (CSU01–CSU24) | 2 |
| Segurança | Tabela RNF → teste → evidência | 3 |
| Confiabilidade | Tabela RNF → teste → resultado, incluindo a cópia e restauração dos dados e a implantação com backup | 4 |
| Desempenho (RNFs de tempo de resposta) | Medição no servidor implantado, operações uma a uma e 10 e 30 sessões simultâneas | 9 |

A Usabilidade é avaliada com os participantes (seção 5.1), sobre as telas a 360 px; os prints
`RNF-responsividade-*.png` estão em `docs/evidencias/`. A seção 8 reúne a análise estática do
código no SonarCloud, evidência complementar de Segurança, Confiabilidade e Manutenibilidade.

## 1. Base da avaliação

**Suítes automatizadas** (todas verdes em 19/12/2026, na versão publicada `daabcb2`):

| Ferramenta | Camada | Casos |
| --- | --- | --- |
| xUnit + WebApplicationFactory + SQLite em memória | API (regras, autorização, integridade) | 336 (61 classes) |
| Vitest + @vue/test-utils | Front (funções, componentes, guardas de rota) | 481 (60 arquivos) |
| Playwright | Fluxos ponta a ponta, desktop e celular 360 × 640 | 32 (12 `chromium` + 20 `mobile`) |

**Testes manuais**: registrados por etapa em `docs/testes.md`, com o passo, o resultado esperado,
a marca ✔ quando executado e o print correspondente em `docs/evidencias/`. Os roteiros da 7.3
(C, cópia e restauração; D1 a D10, evidências) estão em `docs/testes.md`, Etapa 7.3, e foram
executados pelo autor em 22/10/2026, todos ✔. Os roteiros das entregas de aderência (T1 a T10,
29 e 30/10/2026, 38 prints) estão nos blocos "Aderência à monografia — Entrega A" a "C" do
mesmo arquivo, todos ✔; são citados abaixo como "manual aderência Tn". Os da Entrega G (T1 a T7,
03/11/2026, 13 prints) estão no bloco "Entrega G" e são citados como "manual Entrega G"; os da
Corretiva G2 (T1 a T8, 03/11/2026, 12 prints), no bloco "Corretiva G2", citados como "manual G2 Tn";
os da Corretiva G4 (T1 a T8, 04/11/2026, 16 prints), no bloco "Corretiva G4", citados como "manual
G4"; os da Corretiva G5 (04/11/2026, 22 prints), no bloco "Corretiva G5", citados como "manual G5";
os da Corretiva G6 (07/11/2026, 13 prints), no bloco "Corretiva G6", citados como "manual G6"; os da
conferência de 08/11/2026 (T1 a T4, 4 prints), no bloco "Conferência de 08/11/2026", citados como
"manual conferência 08/11 Tn".

Os testes manuais de dezembro são citados pela data que está no título do bloco em `docs/testes.md`, por exemplo
"manual de 12/12/2026, T1 a T9".

**Como ler o resultado de cada caso de uso:**

- **Aprovado**: todos os passos do fluxo principal e todos os fluxos alternativos são exercitados
  por teste automatizado (em qualquer camada) ou por teste manual registrado com ✔, e todos os
  testes citados passam. Um dado exibido dentro de um passo exercitado sem asserção própria, ou o
  caminho negativo de uma validação de formulário, não rebaixa o resultado: fica entre as lacunas
  da seção 2.2.
- **Parcial**: todos os testes citados passam, mas algum passo do fluxo principal ou algum fluxo
  alternativo não tem teste, ou o comportamento difere do descrito no caso de uso (seção 6).
- **Não coberto**: nenhum teste exercita o caso de uso.

Nenhum teste citado falha; por isso não há a categoria "Reprovado" prevista na seção 7.5 da
registro do projeto.

**Como os testes são citados.** xUnit: `Classe.Metodo`; `Classe` (n) quando todos os n casos da
classe se aplicam (cada `InlineData` de um `[Theory]` conta um caso); para um recorte, os métodos
pelo nome ou "(k dos n casos: …)". Vitest: `arquivo.spec`, com a mesma regra para (n).
Playwright: E2E-01 a E2E-10 e E2E-M1 a E2E-M5 (seção 7.3 do registro do projeto). O E2E-09, o E2E-M4 e o E2E-M5
existem desde a Corretiva G5, e o E2E-10, desde 07/12/2026. Manual: "manual Etapa X,
passo N" (`docs/testes.md`).

## 2. Adequação Funcional — CSU → teste → resultado

### 2.1 Tabela

| CSU | Caso de uso | Testes que o cobrem | Resultado | Observação |
| --- | --- | --- | --- | --- |
| CSU01 | Realizar Cadastro Inicial | E2E-01 (desktop e celular)<br>`Etapa0_FumacaTests.CadastroInicial_Login_EListagem_Funcionam`<br>`RF42_TermoTests.RegistrarAdmin_ComAceite_GravaMeioCadastroInicialESemPendencia`, `RegistrarAdmin_SemAceite_Retorna400`<br>`RF1_CadastroInicialTests` (1: senha só como hash BCrypt), `RF1_RF13_RF40_SenhaSemEspacoTests.CadastroInicial_SenhaComEspacoNoFim_Recusada_NadaCriado`<br>`RF2_TokenSomenteNoCookieTests.RegistrarAdmin_NaoDevolveTokenNoCorpo_SoNoCookie`<br>`PaginaCadastroInicial.spec` (6: rótulos ligados aos campos; aviso de aceite obrigatório até marcar e Concluir enviando igreja, administrador e versão do termo; campos obrigatórios vazios e senha curta com a mensagem junto a cada campo, sem chamar a API, e o formulário corrigido reenviado; erro da API por campo junto ao campo, com a linha geral acima do botão, senha com espaço nas pontas recusada junto ao campo, legenda, dicas e o link de quem já tem conta)<br>manual Etapa 5.1, passo 2 (`RNF-42.1-400-cadastro-sem-aceite.png`); manual aderência T3 (`RNF-42.1-aviso-aceite-cadastro.png`); manual conferência 08/11 T1 a T3 (`RF1-cadastro-erros-junto-aos-campos.png`, `RF1-cadastro-erros-360.png`, `RF1-cadastro-email-invalido-api.png`) | Aprovado | Fluxo principal e FA2 (aviso "O aceite do termo é obrigatório para concluir." e conclusão desabilitada sem o aceite, RNF 42.1) no E2E-01 e no Vitest. FA1 (dados inválidos) no Vitest desde 08/11/2026: a validação da tela mostra a mensagem junto a cada campo, sem chamar a API, o erro da API por campo aparece junto ao campo e o formulário corrigido é reenviado; contra a API real, no manual T3 (e-mail da igreja inválido recusado pela API, com a mensagem junto ao campo). Antes, a validação da tela dava uma mensagem única abaixo do formulário (seção 7). O passo 5 (sessão iniciada e Painel) está conforme o texto desde a revisão do .docx de 31/10/2026 (seção 7). A senha com espaço no começo ou no fim é recusada na tela e na API, sem criar igreja nem conta. A precondição (igreja ainda sem cadastro) não tem teste e fica entre as lacunas (seção 2.2): não é passo do fluxo principal nem fluxo alternativo (seção 1). |
| CSU02 | Realizar Login | E2E-02 (desktop e celular), E2E-03, E2E-05<br>`RF2_GateTermoTests` (10)<br>`RF42_TermoTests.Login_SemAceiteVigente_RetornaTermoPendente`<br>`RF2_TokenSomenteNoCookieTests.Login_NaoDevolveTokenNoCorpo_SoNoCookie`<br>`Etapa0_FumacaTests.Login_ComSenhaErrada_Retorna400`; `RF39_RF40_ConviteTests.GerarConvite_SenhaAtualContinuaValidaAteOUso` (senha errada de conta existente → 400)<br>`RF9_InativarPessoaContaTests.InativarPessoaComConta_InativaAContaRecusaOLoginEDescartaOConvite`, `ReativarPessoa_ContaContinuaInativa` (login de conta inativa → 400)<br>`guardas.spec`, `autenticacaoStore.spec`<br>manual Etapas 2.4 e 5.1; manual G5 (`RF9-conta-inativa-login-recusado.png`) | Aprovado | FA2 (termo pendente) no E2E-02, no filtro global da API e nas guardas do front. FA1 (credenciais inválidas) provado na API (400), também para conta inativa; a mesma mensagem aparece na tela de login no teste manual da conta inativa, sem asserção automatizada na tela. |
| CSU03 | Realizar Logout | E2E-10 (Sair pelo menu: volta ao login, cookie da sessão descartado e a API passa a responder 401)<br>`RF2_LogoutTests.Logout_DevolveCookieExpirado_EARequisicaoSeguinteRecebe401`<br>`RF2_GateTermoTests.TermoELogout_SemAceite_Liberados`<br>`autenticacaoStore.spec` (sair limpa a sessão e a pendência), `MenuLateral.spec` (Sair limpa a sessão, chama o logout da API e volta para o login) | Aprovado | Desde 07/12/2026, o E2E-10 aciona Sair no menu e confere a volta ao login, o cookie descartado e o 401 na requisição seguinte, e o xUnit confere o cookie expirado na resposta do logout. A rota liberada sem aceite do termo e a limpeza do estado no front completam o fluxo. |
| CSU04 | Visualizar Painel | `RF3_PainelGestaoTests` (6: só a gestão lê o painel, com 403 ao Professor e ao Usuario e 401 sem sessão, totais por pessoa e só das turmas ativas da própria igreja, alunos em atenção e críticos, números por turma iguais aos dos relatórios no mesmo período, aulas Em aberto com as pendentes e as chamadas de quem também dá aula, e turma sem aula Consolidada)<br>`RF34_PresencasPessoaTests.Presencas_UsuarioComum_SoAsProprias`, `RF6_PendentesDoAlunoTests` (1: o aluno só vê como aberta a chamada de aula em que está)<br>`PaginaPainel.spec` (3: cada perfil recebe só o próprio painel), `PainelGestao.spec` (11), `PainelProfessor.spec` (17), `PainelAluno.spec` (21), os três com a API simulada, `painelAluno.spec` (14: regras da última aula, da sequência e das aulas perdidas), `usarMostrarMais.spec` (3: listas de cinco em cinco)<br>E2E-01, E2E-M3 e E2E-M5 (Painel da gestão com a visão rápida e o resumo por turma), E2E-M1 (Painéis do Professor e do aluno no celular, com o percentual do aluno igual ao da Minha frequência)<br>manual de 12/12/2026, T1 a T9 (`RF3-painel-gestao-visao-rapida.png`, `RF3-painel-gestao-pendentes.png`, `RF3-painel-gestao-resumo-turmas.png`, `RF3-painel-gestao-link-acompanhamento.png`, `RF3-painel-gestao-falha.png`)<br>manual de 13/12/2026, Painel do Professor, T1 a T11 (`RF3-painel-professor-visao-rapida.png`, `RF3-painel-professor-para-procurar.png`, `RF3-painel-professor-turmas.png`, `RF3-painel-professor-frequencia-relatorio.png`), e Painel do aluno, T1 a T9 (`RF3-painel-aluno-desktop.png`, `RF3-painel-aluno-frequencia-igual.png`, `RF3-painel-aluno-aula-perdida.png`) | Aprovado | O perfil define o painel, e cada conta recebe um só. **Gestão:** totais, aulas pendentes de fechamento, último dia com aulas Consolidadas e resumo por turma numa única leitura, com os mesmos números dos relatórios e sem nomes de alunos. Quem também dá aula vê as próprias chamadas pendentes no início (FA1). **Professor:** aulas Em aberto com o acesso à chamada, alunos para procurar com o motivo e a última presença, e a situação de cada turma. **Usuário comum:** a última aula, a frequência de cada turma calculada como na Minha frequência e as aulas perdidas, sem comparação com outros alunos. Na falha da carga, os três mostram a mensagem com Recarregar e nenhum número, e a conta sem pessoa vinculada recebe a orientação. |
| CSU05 | Gerenciar Meus Dados | E2E-01, E2E-02, E2E-03 (bloco do termo)<br>`RF42_TermoTests.MeusDados_EUsuarios_IncluemAceite`<br>`RF4_MeusDadosTests` (8: e-mail inválido, UF com três letras e CEP fora do formato → 400 com o erro no campo e nada gravado, com o CEP sem hífen gravado com hífen; e-mail diferente do da conta → 400 sem gravar; e-mail vazio → 204 mantendo o da conta; PUT válido → 204 e o GET reflete)<br>`PaginaMeusDados.spec` (8: carga; UF, celular e CEP inválidos barrados no campo sem chamar a API; envio com o e-mail da conta e UF em maiúsculas; Descartar restaura, 400 da API no topo do formulário, barra de ações e botão do termo), `cep.spec` (5), `PaginaTermoConsulta.spec` (4: versão, vigência, dados do aceite e o texto inteiro, a partir de Meus Dados)<br>manual Etapa 5.2, passo 3 (`RF43-meus-dados-termo.png`); manual aderência T4 (`RNF-4.3-meus-dados-*.png`, 5; `RNF-4.3-400-uf-api.png`) | Aprovado | Passos 1 e 2 (dados e aceite exibidos) no E2E e no xUnit do aceite; passos 3 a 5 (alterar, validar, salvar) no `PUT /api/meus-dados` com 400 por campo e 204, na validação prévia da tela e no manual aderência T4 (RNF 4.3). |
| CSU06 | Consultar Minhas Turmas | `RF5_AlunoEProfessorNaMesmaTurmaTests` (2: quem é professor e aluno da mesma turma recebe os dois vínculos e acessa a Minha frequência, quem é só um dos dois recebe só o seu)<br>`RF21_PerfilOperacionalTests.MinhasTurmas_UsuarioComAtribuicaoAtiva_SemVinculoDeAtribuicao`<br>`PaginaMinhasTurmas.spec` (12: filtro de situação começando em Ativas e guardado no endereço, mensagem de lista vazia, cabeçalho com Recarregar, duas etiquetas e duas ações só para quem é também aluno, no celular e no computador, colunas e cartões com o professor da turma), `vinculoTurma.spec` (3)<br>E2E-05, E2E-M1, E2E-04 (navegação)<br>manual Etapa 7.1, passos 6 e 10 (`RNF-21.4-minhas-turmas-usuario.png`); Etapa 7.2, T3 (`RNF-21.4-usuario-com-atribuicao-minhas-turmas.png`); Lote C, T13 a T15 (`RF5-minhas-turmas-filtro-inativas-1366.png`, `RF5-minhas-turmas-filtro-todas-360.png`); Lote D, T9 e T10 (`UI-minhas-turmas-cabecalho-1366.png`, `UI-minhas-turmas-cabecalho-360.png`) | Aprovado | Vínculos de Professor e de Aluno na API e na tela. Quem é professor e aluno da mesma turma vê as duas etiquetas, com Abrir turma e Minha frequência, na API, no Vitest e em teste manual de 08/12/2026, T9 (`RF5-professor-e-aluno.png`, `RF5-professor-e-aluno-393.png`). A conta Usuario com atribuição vê só o vínculo Aluno (RNF 21.4). O professor de cada turma aparece na tabela e no cartão (Vitest, API simulada). O filtro começa nas turmas ativas. |
| CSU07 | Consultar Minha Frequência | `RF35_RelatorioTests.MinhaFrequencia_SoConsolidadas_EListaPendentes`<br>`RF6_PendentesDoAlunoTests` (1: chamadas abertas só das aulas em que o aluno está)<br>`RF35_RF37_AlunoQueSaiuTests` (2 dos 5 casos: quem entrou no meio do período tem os mesmos números da Frequência da turma, e quem não tem registro não tem aula)<br>`RF33_RF35_AulaConsolidadaTests` (2: a aula consolidada antes da matrícula não conta, e os números batem com a Frequência da turma e o Resumo do dia)<br>`PaginaMinhaFrequencia.spec` (6: turma no subtítulo, voltar para a tela de origem, percentual igual ao do Painel, traço sem aula, período numa frase e chamadas ainda abertas à parte), `meusDadosServico.spec` (3), `origemNavegacao.spec` (2 dos 10 casos)<br>E2E-M1 (aluno, pelo Painel e por Minhas Turmas, com o percentual igual ao do Painel)<br>manual Etapas 4.2, passo 4 e 6.3, passo 4; Lote D, T7 e T8 (`UI-minha-frequencia-cabecalho.png`) | Aprovado | O cálculo conta só as aulas Consolidadas em que a pessoa tem registro, e as chamadas ainda abertas ficam à parte. Os números são os mesmos da Frequência da turma e do Painel do aluno. A tela abre pelo Painel e por Minhas Turmas (E2E-M1) e foi conferida no manual 4.2 e em 13/12/2026 (Painel do aluno, T2, T6 e T7). |
| CSU08 | Gerir Matérias | `RF24_RF25_MateriaTests` (3: criar grava nome e ordem e recusa o nome repetido na turma, editar altera nome e ordem e recusa o nome de outra matéria da turma, e o Professor com atribuição cria na sua turma e, fora dela ou com perfil Usuario, recebe 403)<br>`PaginaMateriasTurma.spec` (8: cartões na ordem de exibição, criação pelo diálogo, inativação pelo ⋮, 400 da API no topo do diálogo, nome vazio junto ao campo, colunas e ações no computador, diálogos sem a caixa Ativa e edição da matéria inativa sem confirmação, com a API simulada)<br>`RF26_ListarMateriasTests` (3)<br>E2E-M1 (listagem)<br>manual Etapa 6.4, passo 2, e manual G4 (`UI-g4-materia-campo.png`) | Aprovado | Listagem, criação, edição e inativação cobertas. Desde 07/12/2026, a criação e a edição têm xUnit pela API, com a recusa do nome repetido (FA1) contra a API real, e a tela tem o Vitest da criação, da inativação e do aviso do nome repetido. A listagem por perfil e atribuição também está na API. |
| CSU09 | Gerir Aulas | E2E-04 (cria a aula pela tela, desktop e celular), E2E-M1, E2E-06<br>`RF45_EditarAulaTests` (10: FA1, FA2, FA3)<br>`RF21_PerfilOperacionalTests.CriarAula_ResponsavelComAtribuicaoDeAuxiliar_Retorna400`; `RF30_CadastrarAulaTests` (2)<br>`RF24_MateriaInativaNaAulaTests` (3: matéria inativa não recebe aula nova, a aula antiga dela abre e é editada, e a troca só vale para matéria ativa)<br>`RF32_AlunoDaAulaTests` (2 dos 10 casos: a nova data que deixaria fora quem tem registro é recusada, e a data sem conflito muda os alunos da aula)<br>`PaginaAulasTurma.spec` (19), `PaginaPresencasAula.spec` (3), `TagSituacaoAula.spec` (6), `situacaoAula.spec` (13)<br>manual Etapa 3.2, passo 1 (`RF31-CSU09-listagem-tres-tags.png`); Etapa 6.5, passos 1 a 10; Etapa 6.4, passo 4 (`RF34-presencas-desktop.png`); Lote A, T4 a T6 (`CSU09-FA4-presencas-visitantes.png`, `RF31-acao-consolidada-desktop.png`, `RF31-acao-consolidada-360.png`) | Aprovado | Criação pela tela no E2E-04; pela API, responsável com atribuição de Auxiliar é recusado e o Professor é aceito (RNF 21.3). A aula só recebe matéria ativa, e a data não muda quando deixaria fora da aula um aluno com registro (manual de 08/12/2026, T2 e T10, `RF45-editar-data-recusada.png`, `RF24-materia-inativa-seletor.png`). FA1 a FA3 com xUnit, Vitest e manual; FA4 (presenças registradas, somente leitura, com o total de visitantes) pelo botão "Ver presenças" da aula Consolidada no E2E-06 e no `PaginaAulasTurma.spec`, no `PaginaPresencasAula.spec`, no E2E-M1 e em teste manual (`RF34-presencas-desktop.png`, `CSU09-FA4-presencas-visitantes.png`). |
| CSU10 | Lançar Chamada | E2E-04 (com a altura do cartão do aluno igual com e sem a etiqueta "Não marcado", a 1366 e a 360 px), E2E-M1, E2E-06<br>`RF32_ChamadaTests` (8), `RF32_AlunoDaAulaTests` (10: a chamada lista quem estava matriculado no dia da aula ou já tem registro nela, e recusa por inteiro o lote com quem não era aluno da aula), `RF32_RematriculaNoMesmoDiaTests` (3: quem saiu e voltou no mesmo dia aparece uma vez)<br>`AlunoDaAulaRegraTests` (14: a regra nas bordas do dia, em memória) e `AlunoDaAulaBordasNoBancoTests` (1: as mesmas bordas na consulta ao banco)<br>`RF21_PerfilOperacionalTests.RegistrarPresenca_UsuarioComAtribuicaoAtiva_Retorna403ENadaGravado`, `RF27_RF37_ProfessorSemAtribuicaoTests.AbrirESalvarChamada_TurmaSemAtribuicao_Retorna403ENadaMuda`<br>`chamada.spec` (9), `LinhaChamada.spec` (8), `PaginaChamadaAula.spec` (17), `usarAcaoUnica.spec` (3)<br>manual Etapa 6.4, passos 3 e 7 (`RF32-chamada-desktop-1920.png`, `RF32-chamada-toque-duplo-360.png`); Etapa 6.1, passo 1 (`RNF-32.5-dica-observacao.png`); Lote C, T1 a T4 (`RNF-32.6-sem-registro-altura-igual-1366.png`, `RNF-32.6-sem-registro-altura-igual-360.png`) | Aprovado | Marcar, observar (com a orientação da RNF 32.5) e salvar em lote. A lista traz os alunos da aula: quem estava matriculado no dia dela, inclusive quem saiu depois (manual de 08/12/2026, T1, `RF32-chamada-aluno-da-aula.png`, e de 09/12/2026, T5, `RF32-rematricula-uma-vez.png`). FA1 (aula Consolidada ou Não realizada) na API e na tela, em modo leitura e com a mensagem de cada situação (Vitest). O item de quem não era aluno da aula recusa o lote inteiro na API, e a tela recarrega a lista e mantém o que foi marcado (Vitest). Visitantes diferente de zero gravados pela API e devolvidos no GET da aula (`RF32_ChamadaTests`). Pela tela da chamada, só no front (`chamada.spec` monta o lote com 3). |
| CSU11 | Consolidar e Reabrir Aula | E2E-04, E2E-M1, E2E-06<br>`RF33_ConsolidarAulaTests` (5), `RF33_NaoRealizadaTests` (4), `RF33_ReabrirAulaTests` (7)<br>`RF32_AlunoDaAulaTests` (5 dos 10 casos: consolidar exige registro só dos alunos da aula, a aula sem alunos e sem visitantes é recusada, e a aula antiga reaberta lista, corrige e consolida de novo), `RF33_RF35_AulaConsolidadaTests` (2: a matrícula feita depois da consolidação não entra na aula)<br>`PaginaChamadaAula.spec` (17), `LinhaChamada.spec` (8), `PaginaAulasTurma.spec` (FA2 no ⋮ da aba Aulas e Reabrir aula só para o Admin)<br>manual Etapa 7.2, T2 e T4 (`CSU11-confirmacao-sem-registro.png`, `CSU11-reabrir-preserva.png`, `CSU11-reconsolidada.png`); Etapas 3.1, 3.2, 4.1 e 6.4 | Aprovado | Passos 2 a 6 no E2E-04 e no E2E-M1: a confirmação nomeia quem fica ausente (os dois cancelam nesse ponto) e o E2E-M1 confirma "Salvar e consolidar" com alteração pendente; gravar os nomeados como ausentes ao confirmar está no `PaginaChamadaAula.spec` (API simulada) e no manual 6.4, passo 4. FA1 na API e na tela, que recarrega a lista quando surge aluno sem registro (Vitest e manual de 09/12/2026, T4, `RF33-consolidar-lista-recarregada.png`). A aula sem alunos e sem visitantes não consolida (manual de 08/12/2026, T3, `RF33-aula-sem-alunos.png`). FA2 na API (400 com presenças), no `PaginaAulasTurma.spec` (a opção "Marcar como Não realizada" só em aula Em aberto sem presenças) e nos manuais 3.2 e aderência T5 (`RNF-33.7-*.png`, 2); FA3 (só o Admin; presenças preservadas) no E2E-06 e no xUnit. |
| CSU12 | Gerir Matrículas | `RF27_MatriculaTests` (4: matrícula ativa repetida recusada, nova matrícula depois da saída, e a data de saída na lista), `RF27_DataEntradaTests` (6: data informada ao matricular, correção que inclui o aluno nas aulas Em aberto, datas recusadas, 403 ao Professor, só matrícula ativa e sem deixar registro fora, e rematrícula no dia da saída), `RF28_DisponiveisTests` (4, com a pessoa inativa fora das disponíveis)<br>`RF9_PessoaInativaSemAcessoTests.Matricular_PessoaInativa_Retorna400ENaoMatricula`<br>`RF35_RelatorioTests.FrequenciaTurma_MatriculaCriadaDepoisDaAulaConsolidada_NaoAlteraPercentualDaAula` (matrícula pelo `POST /api/departamentos/{id}/matriculas` com sucesso)<br>`RF34_PresencasPessoaTests.Presencas_ProfessorNaTurma_MatriculaInativa_Retorna200ComAsPresencasDaTurma`, `Presencas_ProfessorForaDaTurma_MatriculaInativa_Retorna403`; `RF11_PessoaAcessoTests.ObterPessoa_ProfessorNaTurma_MatriculaInativa_RetornaDtoReduzido` (matrícula inativada com data de saída: o histórico continua gravado e acessível ao Professor da turma)<br>`PaginaMatriculasTurma.spec` (14: cartões e colunas, filtro no endereço, Matricular com a data de entrada e o aviso das aulas Em aberto que passam a incluir o aluno, o Professor sem o campo da data, Corrigir data de entrada com a recusa da API no diálogo, Inativar matrícula com a confirmação, e o histórico, com a API simulada), `dataEntrada.spec` (4: dia civil e contagem das aulas do aviso), `saidaMatricula.spec` (4)<br>E2E-M1 (listagem), E2E-M3 (matrícula inativada pela API real aparece como Inativa, com "Saiu em" e o dia de hoje)<br>manual Etapa 6.4, passo 2; Etapa 2.1 (`RNF-28.3-disponiveis-dto-reduzido.png`); manual aderência T6 (`RF29-inativar-matricula-confirmacao.png`, `-360.png`) e T8a a T8c (`CSU12-historico-matricula-inativa-professor-ok.png`, `-360.png`, `RNF-34.3-403-outra-turma.png`); manual G6 (`RNF-9.4-matricula-api.png`); manual conferência 08/11 T4 (`RF28-disponiveis-sem-pessoa-inativa.png`) | Aprovado | Fluxo principal: listagem, matrícula com sucesso pela API (xUnit) e pela tela (manual 6.4, passo 2), regras 27.2 e 28.3. A data de entrada é a do registro ou a informada pela gestão, com a data gravada conferida no xUnit. FA1 (inativar): confirmação na tela, data de saída gravada (E2E-M3) e histórico preservado e consultável pelo Professor da turma (xUnit e manual aderência T6 e T8, RNF 34.3). FA2 (pessoa inativa): fora das disponíveis e recusada pela API, com xUnit e teste manual. FA3 e FA4 (corrigir a data de entrada e recusar a data inválida): xUnit, Vitest e manual de 11/12/2026, T1 a T5 (`RF27-data-entrada-matricular.png`, `RF27-em-aberto-inclui-aluno.png`, `RF27-correcao-recusada.png`, `RF27-entrada-anterior-a-saida-recusada.png`). O aviso com o número de aulas Em aberto que passam a incluir o aluno (RNF 27.7, Usabilidade) está no `dataEntrada.spec` e no `PaginaMatriculasTurma.spec`. |
| CSU13 | Gerir Parentescos | `RF12_ParentescoDerivadoTests` (13)<br>`TabelaParentescos.spec` (7), `PaginaPessoasLista.spec` (2 dos 15 casos: parente obrigatório e 400 da API no diálogo, e título com o nome e o sentido do vínculo)<br>`RF7_RF12_RF41_EscritaSoDaGestaoTests.Parentescos_AdicionarERemover_SemPerfilDeGestao_Retorna403ENadaMuda` (2)<br>manual Etapa 6.6, passos 1 a 9 (`RF12-parentesco-origem-explicito.png` e 5 prints `RNF-12.3-*`); manual G4 (`UI-g4-parentesco-campos.png`, `UI-g4-parentesco-erro.png`) | Aprovado | Vínculos explícitos e derivados (grau inverso), inclusão pela tela e FA1 (remoção pelo lado derivado recusada). O caminho negativo da validação está no `PaginaPessoasLista.spec` (parente obrigatório junto ao campo; vínculo repetido com a API simulada, aviso no topo do diálogo) e em teste manual (parente obrigatório; a tela não oferece quem já tem vínculo registrado a partir da pessoa). |
| CSU14 | Consultar Presenças do Aluno | `RF34_PresencasPessoaTests` (5)<br>`PaginaMatriculasTurma.spec` (Histórico de presenças abre o diálogo, carrega pela pessoa do aluno e mostra só a turma); `indicadoresPresenca.spec` (5), `DialogHistoricoPresencas.spec` (7: carrega ao abrir, totais só de Consolidadas, cartões no celular, de dez em dez, tabela no desktop, recorte da turma pela aba Alunos com aviso, todas as turmas pela tela Pessoas)<br>manual Etapa 2.1 (`RNF-34.3-403-fora-da-turma.png`, `RNF-34.3-200-presencas-filtradas.png`); Etapa 6.1, passo 4 (`RF34-historico-pessoas-consolidadas.png`); Etapa 7.3, D9 ✔ (`CSU14-historico-aluno-professor-desktop.png`, `CSU14-historico-menu-360.png`, `CSU14-historico-aluno-professor-360.png`); Lote B, T4 a T8 (`CSU14-historico-recorte-turma.png`, `CSU14-historico-recorte-turma-360.png`, `CSU14-historico-pessoas-todas-turmas.png`) | Aprovado | Passo 1 pela aba Alunos da Página da Turma (o Professor consulta pelo mesmo diálogo de Pessoas, que na aba Alunos mostra só as aulas daquela turma e avisa o recorte); passo 2 na API (403 fora das turmas do Professor); passo 3 com data, turma, matéria e situação na tela e turma e situação conferidas no xUnit. |
| CSU15 | Consultar Relatórios da Turma | `RF35_RelatorioTests.FrequenciaTurma_IgnoraAulasNaoRealizadasEEmAberto`, `FrequenciaTurma_ListaPendentesDeFechamento`, `Acompanhamento_SoConsolidadas_EListaPendentes`, `RankingFaltas_SoConsolidadas_EListaPendentes`, `FrequenciaTurma_MatriculaCriadaDepoisDaAulaConsolidada_NaoAlteraPercentualDaAula`, `FrequenciaTurma_AulaConsolidadaSemRegistro_PercentualZero` (percentual por aula sobre os registros efetivos), `RankingFaltas_SoAlunosComFalta_MesmoComPosicoesSobrando`, `RankingFaltas_NinguemFaltou_ListaVazia`, `Relatorios_PeriodoInvertido_Retorna400` (4)<br>`RF35_RF37_AlunoQueSaiuTests` (5: quem saiu entra na frequência e no ranking com a data de saída e só com as aulas dele, e o Acompanhamento fica só com matrícula ativa), `RF33_RF35_AulaConsolidadaTests` (2), `RF32_RematriculaNoMesmoDiaTests.DuasMatriculasComRegistro_RelatoriosEChamadaContamAPessoaUmaVez`<br>`RF27_RF37_ProfessorSemAtribuicaoTests.RelatoriosDaTurma_TurmaSemAtribuicao_Retorna403` (3)<br>`PaginaRelatoriosEbd.spec` (21: limiares e faltas seguidas ajustáveis na tela e enviados na consulta, RF36, motivos numa frase, período padrão de 90 dias, quem saiu com a data de saída, traço sem aula na tela e no CSV, turma, período e aba no endereço, Imprimir só para a gestão e cartões no celular), `usarFiltrosNaUrl.spec` (6: filtros lidos do endereço, valor inválido ignorado e cada mudança gravada), `saidaMatricula.spec` (4)<br>`RF35_FusoHorarioTests.FrequenciaTurma_MatriculaAs23hLocaisDoDiaD_EntraComFimD`, `AulaDeHoje_As21hLocais_NaoEhPendente`, `AulaDeOntem_EhPendente`<br>`BotoesExportacao.spec` (7)<br>E2E-04 (Frequência após consolidar, desktop e celular), E2E-05 (as três abas do Professor, sem exportação), E2E-M3 (tabelas das quatro abas a 1366 px, com a linha Crítico)<br>manual Etapas 4.1 e 4.2; Etapa 7.2, T1 a T3 (`RF35-relatorio-matricula-noite.png`, `CSU15-frequencia-apos-consolidar.png`, `RNF-35.4-professor-sem-exportacao.png`); manual aderência T1 (`RF36-limiar-critico-*.png`, 3), T9 e T10 (`RF35-percentual-aula-*.png`, 9) | Aprovado | Frequência, Acompanhamento e Ranking só com Consolidadas; período no dia civil da igreja; exportação só para a gestão. O percentual de cada aula divide presentes pelos registros efetivos da aula, como o geral e o por aluno. Frequência e ranking incluem quem saiu da turma, com a data de saída, e cada aluno conta só nas aulas dele (manual de 08/12/2026, T5 a T8, `RF35-frequencia-quem-saiu.png`, `RF37-ranking-quem-saiu.png`). Os limiares do Acompanhamento são ajustáveis na tela (RF36), e o Professor sem atribuição na turma recebe 403 nos três relatórios. |
| CSU16 | Gerir Pessoas | `RF11_PessoaAcessoTests` (5 dos 6 casos: os `ObterPessoa_*`), `RF41_ImportacaoTests` (9), `RF7_RF8_EmailPessoaTests` (4: e-mail único entre pessoas e contas da igreja no cadastro e na edição; pessoa com conta exibe e mantém o e-mail da conta), `RF9_SituacaoPessoaTests` (6: cadastro gravado com a situação informada ou Ativo, e situação fora de Ativo e Inativo recusada sem mudar nada)<br>`RF7_RF12_RF41_EscritaSoDaGestaoTests` (4 dos 6 casos: pessoas e importação), `RF7_RF17_IsolamentoIgrejaTests.Pessoa_DeOutraIgreja_NaoApareceNaoAbreENaoEAlterada`<br>`RF9_InativarPessoaContaTests` (5 dos 7 casos: `InativarPessoaComConta_InativaAContaRecusaOLoginEDescartaOConvite`, `ReativarPessoa_ContaContinuaInativa`, `InativarPessoaDoUnicoAdmin_Retorna400ENadaMuda`, `InativarOProprioCadastro_Retorna400ENadaMuda`, `InativarPessoa_EncerraAsMatriculasComDataDeSaidaEPreservaAsPresencas`)<br>`pessoasServico.spec` (4), `PaginaPessoasLista.spec` (13 dos 15 casos: cadastro e edição com o erro junto ao campo ou no topo do diálogo, filtro de situação no endereço e busca, colunas e cartões, e a confirmação da inativação com as consequências), `DialogImportarPessoas.spec` (3: erro da API, relatório da importação e os três passos), `MenuLateral.spec`<br>E2E-07 (importação), E2E-09 (guardas da inativação), E2E-05<br>manual Etapa 6.1, passo 2 (`RNF-41.3-importacao-conferir.png`); Etapa 7.2, T5 (`RNF-41.3-importacao-conferencia.png`); Etapa 1.3; manual G5 (`RF9-*.png`, 9) | Aprovado | FA1 (importação CSV com duplicidades, RNF 41.3) e a consulta cobertos; cadastro com sucesso provado pela API (`RF9_SituacaoPessoaTests`), e cadastro e edição nas regras do e-mail (RNFs 7.6 e 8.4, manual G2 T3). FA2 pela API (matrículas encerradas com a data de saída e presenças preservadas; conta inativada, convite descartado e login recusado; reativar a pessoa não reativa a conta; guardas do próprio cadastro e do único Admin), pela tela no E2E-09 (guardas) e em teste manual (inativação e reativação). |
| CSU17 | Gerir Turmas | `RF17_RF18_TurmaTests` (3: cadastrar grava a turma ativa e recusa o nome repetido, editar altera o nome e inativar mantém a turma na listagem como inativa, e cadastrar e editar como Professor → 403 e nada muda)<br>`RF19_ListarTurmasTests` (1: o Professor recebe só as turmas com atribuição ativa, e a gestão recebe todas), `RF21_AcessoTurmaEAtribuicoesTests` (2 dos 6 casos: a turma abre só para a gestão e para o Professor dela, e a conta Usuario com atribuição recebe a lista vazia)<br>`PaginaDepartamentosLista.spec` (13: abre só as ativas, e Inativas, Todas e a busca filtram a lista, Nova turma e Editar com o diálogo, Inativar pede confirmação, nome vazio junto ao campo, 400 no topo do diálogo, filtros no endereço e cartões no celular, com a API simulada), `PaginaTurma.spec` (6, com o link de voltar pela tela de origem), `origemNavegacao.spec` (8 dos 10 casos), `rotas.spec` (16: quem abre cada tela pelo endereço e para onde os outros perfis voltam), `MenuLateral.spec` (10)<br>E2E-M1 (o Professor abre a turma por Minhas Turmas), E2E-05 (menu do Professor sem Turmas EBD e, aberta por Turmas EBD, a turma volta para Turmas EBD depois da troca de aba e da página da aula, e para Minhas Turmas depois de recarregada)<br>manual Etapa 6.4, passo 1 (`RF20-pagina-turma-desktop.png`)<br>manual G4 (`UI-g4-turma-campo.png`, `UI-g4-turma-erro-no-dialogo.png`)<br>Lote B, T1 a T3 e T6 (`CSU17-menu-professor-sem-turmas-ebd.png`)<br>Lote D, T1 a T6 (`UI-turma-voltar-minhas-turmas.png`) | Aprovado | FA1 (consultar turma, Página da Turma, RF20) coberto. Desde 07/12/2026, a gravação, a edição e a inativação (RF17 a RF19) têm xUnit pela API, com o 403 do Professor, e a tela tem o Vitest do filtro, da edição e da inativação com a confirmação. O recorte da listagem por atribuição também está na API. |
| CSU18 | Gerir Atribuições | `RF21_PerfilOperacionalTests.ListarAtribuicoes_PerfilConta_NuloSemContaEIgualAoPerfilComConta` e os 4 casos da RNF 21.4 (seção 3)<br>`RF21_AcessoTurmaEAtribuicoesTests` (4 dos 6 casos: lista da igreja só para a gestão, lista da turma para a gestão e o Professor dela, perfil da conta só para a gestão, e 404 para outra igreja)<br>`RF21_FuncaoAtribuicaoTests` (4: `POST /api/atribuicoes` com Professor e Auxiliar → 200 e função gravada; função fora da lista → 400 em `errors.Funcao` sem gravar, em criar e em editar)<br>`RF22_ReativarAtribuicaoTests` (1), `RF22_EncerrarAtribuicaoTests` (2: encerrar grava a data de fim, mantém a atribuição no histórico e tira o acesso do Professor, e criar, editar e encerrar como Professor → 403 e nada muda); `RF9_PessoaInativaSemAcessoTests.CriarAtribuicao_PessoaInativa_Retorna400ENaoCria`, `ReativarAtribuicao_PessoaInativa_Retorna400EContinuaEncerrada`<br>`PaginaAtribuicoesDepartamento.spec` (6 dos 12 casos: Dropdown de função fechado em Professor e Auxiliar nos diálogos de criar e editar, tags de conta, Encerrar pede confirmação, encerra e recarrega, Salvar com o encerramento pede confirmação e Cancelar não grava), `atribuicoes.spec` (4), `guardas.spec`, `PaginaTurma.spec`<br>E2E-05<br>manual Etapa 7.1, passos 1 a 3 (`RNF-21.5-*.png`, 3); manual aderência T7a a T7d (`RF21-funcao-lista-fechada-*.png`, 3; `RF21-funcao-antiga-*.png`, 2; `RNF-21.2-400-funcao-invalida.png`); manual G6 (`RNF-9.4-criar-atribuicao.png`, `RNF-9.4-reativar-atribuicao.png`, `RF22-reativar-atribuicao-duplicada.png`) | Aprovado | Fluxo principal coberto: inclusão pela API (xUnit) e pela tela (manual 7.1 e T7), função em lista fechada Professor/Auxiliar (RF21), efeito perfil × atribuição (21.4). A edição da função tem xUnit e manual (T7b). FA2 (pessoa inativa) com xUnit e teste manual. O FA1 tem xUnit pela API: encerrar grava a data de fim, a atribuição fica no histórico e o Professor perde o acesso à turma (`RF22_EncerrarAtribuicaoTests`, desde 07/12/2026), e reativar volta a contar como ativa (`RF22_ReativarAtribuicaoTests`). Na tela, o Vitest confere a confirmação antes de encerrar. |
| CSU19 | Gerir Usuários | `RF13_UsuarioTests` (12: senha só como hash; 403 de Professor em GET, POST e PATCH; 403 de Pastor e Superintendente; criação grava o e-mail da conta no cadastro da pessoa e recusa e-mail de outra; PATCH do e-mail de acesso troca o login, iguala o cadastro e invalida o convite, recusa e-mail em uso e 403 de Professor)<br>`RF14_UltimoAdminTests` (6), `RF14_PerfilAlteradoTests` (3), `RF1_RF13_RF40_SenhaSemEspacoTests` (3 dos 7 casos: senha manual com espaço nas pontas recusada, e com espaço no meio gravada como foi digitada)<br>`RF9_InativarPessoaContaTests.ContaInativadaComTokenValido_Recebe401EmRotaAutenticada`; `RF9_PessoaInativaSemAcessoTests.CriarConta_PessoaInativa_Retorna400ENaoCria`, `ReativarConta_PessoaInativa_Retorna400EContaContinuaInativa`<br>`RF39_RF40_ConviteTests.GerarConvite_GuardaSoHash`, `GerarConvite_ComoProfessor_Retorna403`, `GerarNovoConvite_InvalidaAnterior`, `GerarConvite_SenhaAtualContinuaValidaAteOUso`, `ListarEObter_AposGerarConvite_NaoDevolvemToken`, `Inativar_DescartaConvitePendente_EReativarNaoORecria`<br>`RF42_TermoTests.MeusDados_EUsuarios_IncluemAceite`<br>`PaginaUsuariosLista.spec` (18: coluna Acesso com a versão e a data e hora do aceite, pendente sem data; Novo usuário com o e-mail da pessoa preenchido; Editar usuário com o e-mail enviado só quando muda, erros junto ao campo ou no topo do diálogo, confirmações de gerar link e de inativar a conta, filtros no endereço e cartões no celular), `termoUsuario.spec` (10), `perfis.spec` (3)<br>`MenuLateral.spec`<br>E2E-08, E2E-03, E2E-05<br>manual Etapa 2.3 (`RNF-14.3-400-ultimo-admin.png`); Etapa 5.2, passo 6 (`RF43-usuarios-coluna-termo.png`); manual aderência T2 (`RNF-43.1-usuarios-data-aceite.png`, `-360.png`); Etapa 7.2, T6 (`RNF-14.3-perfil-ultimo-admin.png`); Etapa 7.3, D1 ✔ (`RNF-39.2-token-exibido-uma-vez.png`, `RNF-39.2-listagem-sem-token.png`) e D4 ✔ (`RNF-13.4-login-senha-manual-termo-pendente.png`); manual G2 T1, T2 e T6 (`RF13-conta-preenche-pessoa.png`, `RF13-pessoa-sem-email-recebe-conta.png`, `RF14-email-alterado.png`, `RF14-convite-invalidado.png`); Etapa 7.3, D3 ✔ (`RNF-40.2-conta-reativada-sem-convite.png`); manual G4 (`UI-g4-usuario-campos.png`); manual G5 (`RNF-14.4-sessao-encerrada.png`); manual G6 (`RNF-14.5-401-perfil-alterado.png`, `RNF-9.4-criar-conta.png`, `RNF-9.4-reativar-conta.png`) | Aprovado | Listagem com o aceite (versão, data e hora, RNF 43.1), edição (perfil, situação e e-mail de acesso), último Admin e convite (FA1) cobertos; criação com senha e com convite provada pela API, e o token fora das leituras. O diálogo Novo usuário, por convite, com o link exibido uma vez, e com senha definida pelo Admin, foi exercitado pela tela nos manuais D1 e D4 (22/10). FA2 (editar conta, com a sessão encerrada na inativação e na troca de perfil, RNFs 14.4 e 14.5) e FA3 (pessoa inativa, RNF 9.4) com xUnit e teste manual. |
| CSU20 | Resetar Senha de Usuário | `RF39_RF40_ConviteTests` (6 dos 11 casos: `GerarConvite_GuardaSoHash`, `GerarNovoConvite_InvalidaAnterior`, `GerarConvite_SenhaAtualContinuaValidaAteOUso`, `Ativar_SegundaVez_Retorna400`, `GerarConvite_ComoProfessor_Retorna403`, `ResetarSenha_RotaRemovida_Retorna404`)<br>`RF42_TermoTests.PrimeiroAcesso_ContaComAceiteVigente_ValidacaoInformaEAtivaSemAceiteSemDuplicar`, `PrimeiroAcesso_ContaComAceiteVigente_VersaoEnviadaNaoDuplica` (passo 5)<br>`PaginaUsuariosLista.spec` (4 dos 18 casos: confirmação antes de gerar o link, link de redefinição para quem já tem senha, aviso de que o link anterior deixa de valer e aviso ao fechar sem copiar)<br>manual Etapa 2.4, passos 1 e 2; evidência da 2.4 por curl (`RNF-15.3-404-resetar-senha.png`); Etapa 7.3, D2 ✔ (`RNF-39.4-convite-anterior-invalidado.png`); manual Entrega G (`RF40-redefinicao-sem-novo-aceite.png`, `RF40-redefinicao-aceite-mantido.png`) | Aprovado | Redefinir acesso gera um convite de uso único, que invalida o anterior; a senha nunca é digitada pelo Admin (RNF 15.3); no passo 5, a conta com aceite da versão vigente define a nova senha sem novo aceite (RNF 40.5). |
| CSU21 | Consultar Resumo do Dia | `RF35_RelatorioTests.ResumoDia_SomaSoConsolidadas`, `ResumoDia_EmAbertoDeHoje_NaoEhPendente`, `ResumoDia_ComoProfessor_Retorna403`, `ResumoDia_TurmaInativadaDepoisDaData_EntraNoDetalhamentoENosTotais`, `ResumoDia_TurmaInativadaSoComAulaNaoRealizada_ApareceComAAulaContada`<br>`RF33_RF35_AulaConsolidadaTests.FrequenciaTurma_RegistroDeMatriculaPosteriorAoPeriodo_EntraEBateComResumoEMinhaFrequencia`<br>`RF35_FusoHorarioTests.AulaDeHoje_As21hLocais_NaoEhPendente`, `AulaDeOntem_EhPendente`<br>`PaginaRelatoriosEbd.spec` (1 dos 21 casos: linha das aulas do dia, traço sem aula Consolidada, total geral e contagens no CSV)<br>E2E-05 (aba ausente para o Professor)<br>manual Etapa 4.2, passo 3 (`RNF-38.4-resumo-dia-situacoes.png`) | Aprovado | Totais só de Consolidadas, listas separadas de Não realizadas e pendentes, situação por turma e 403 do Professor. A turma inativada depois da data continua no resumo daquele dia (manual de 07 e 08/12/2026, T14, `RF38-resumo-turma-inativada.png`), e os totais são os mesmos da Frequência da turma (manual de 09/12/2026, T3, `RF38-resumo-igual-frequencia.png`). |
| CSU22 | Ativar Primeiro Acesso | E2E-03<br>`RF39_RF40_ConviteTests.Ativar_ConviteExpirado_Retorna400`, `Ativar_SegundaVez_Retorna400`, `Inativar_DescartaConvitePendente_EReativarNaoORecria`, `Ativar_ContaInativadaForaDaApi_Retorna400`, `GerarNovoConvite_InvalidaAnterior`<br>`RF42_TermoTests.PrimeiroAcesso_ComAceite_GravaMeioPrimeiroAcesso`, `PrimeiroAcesso_SemAceite_Retorna400ENaoConsomeConvite`, `PrimeiroAcesso_ContaComAceiteVigente_ValidacaoInformaEAtivaSemAceiteSemDuplicar`, `PrimeiroAcesso_ContaComAceiteVigente_VersaoEnviadaNaoDuplica`, `Vigente_ComTokenDeConvite_RetornaIgrejaDoConvite`<br>`RF1_RF13_RF40_SenhaSemEspacoTests` (3 dos 7 casos: senha com espaço nas pontas recusada, e o convite continua valendo)<br>`PaginaPrimeiroAcesso.spec` (10: link sem token; e-mail do convite exibido e aviso de aceite obrigatório até marcar; confirmação de senha diferente recusada e ativação com token, senha e versão do termo; conta com aceite vigente sem a caixa e sem a versão do termo, senha com espaço nas pontas recusada, convite aberto com outra sessão, com Sair e ativar o convite ou Voltar ao sistema, e link recusado pela API com a frase para o membro), `senha.spec` (2)<br>`TermoUsoSigilo.spec` (5 dos 11 casos, os do uso embutido: versão, igreja e contato fora do texto; caixa de aceite sem botão próprio; erro de carregamento; aviso de aceite com a prop e sem ela)<br>manual Etapa 5.1, passo 4; Etapa 5.2, passo 5 (`RF42-primeiro-acesso-termo.png`); manual aderência T3 (`RNF-42.1-aviso-aceite-primeiro-acesso.png`, `-360.png`); Etapa 7.3, D3 ✔ (`RNF-40.2-convite-ja-utilizado.png`, `RNF-40.2-convite-conta-inativa.png`, `RNF-40.2-convite-apos-reativar-recusado.png`); manual Entrega G (`RF40-redefinicao-sem-novo-aceite.png`, `RF40-redefinicao-aceite-mantido.png`) | Aprovado | Tela pública com o termo da igreja, senha em BCrypt, uso único; FA1 (convite inválido, expirado, já usado ou de conta inativa), FA2 (aceite obrigatório, com o aviso na tela) e FA3 (conta com aceite vigente: termo sem a caixa e nenhum aceite novo) cobertos. |
| CSU23 | Aceitar Termo de Uso e Sigilo | E2E-01, E2E-02, E2E-03<br>`RF42_TermoTests` (15 dos 19 casos: `Vigente_*` (3), `Login_SemAceiteVigente_RetornaTermoPendente`, `Aceitar_*` (4), `RegistrarAdmin_*` (2), `PrimeiroAcesso_*` (4), `Servico_RegistrarGuardaIpSoParaAuditoria`)<br>`Etapa1_AceiteTermoTests.AceiteTermo_Gravado_PersisteTodosOsCampos`; `RF2_GateTermoTests.AposAceite_RotasLiberadas`<br>`TermoUsoSigilo.spec` (11), `textoTermo.spec` (4: o texto exibido é o texto do termo, sem mudar nenhum caractere), `guardas.spec` (11), `autenticacaoStore.spec` (5)<br>E2E-M3 (a consulta mostra o texto inteiro, igual ao da API)<br>manual Etapa 5.1 (`RF42-registro-aceite-hash-meio-ip.png`); Etapa 5.2 (`RF42-tela-termo.png`, `RNF-42.1-concluir-desabilitado.png`) | Aprovado | Os três caminhos de aceite (cadastro inicial, primeiro acesso, login) de ponta a ponta; registro com versão, hash SHA-256, data, IP e meio. |
| CSU24 | Editar Dados da Igreja | `RF44_IgrejaTests` (8, com `Atualizar_CampoOmitido_ViraNulo` e o 403 de Pastor e Superintendente)<br>`guardas.spec` (Professor em `/igreja` volta ao Painel com o aviso "Este recurso é restrito a administradores."; Admin abre sem aviso)<br>`MenuLateral.spec`, `TermoUsoSigilo.spec`, `PaginaIgreja.spec` (3: nome vazio junto ao campo sem chamar a API; 400 da API no topo do formulário, e barra com Descartar e Salvar)<br>manual Etapa 6.2, passos 1 a 5 (`RF44-tela-igreja.png`, `RF44-termo-contato-atualizado.png`, `RNF-44.1-*`, `RNF-44.2-*`, `RNF-44.3-*`); Etapa 7.3, D10 ✔ (`CSU24-FA2-aviso-restrito-admin.png`) | Aprovado | Fluxo principal e FA1 (dados inválidos) cobertos; o contato novo aparece no termo sem novo aceite (RNF 44.5); o PUT substitui os cinco campos. FA2: a recusa está provada na API (só o Admin, só a própria igreja) e a tela informa que o recurso é restrito a administradores. |

**Componentes comuns da interface.** Seis specs provam peças usadas em muitas telas, e por isso não pertencem a um caso de
uso: `MenuAcoes.spec` (11, o menu ⋮), `LayoutPrincipal.spec` (4, o menu em gaveta no celular), `BarraAcoesFixa.spec` (2, Descartar e Salvar),
`InlineMessage.spec` (3), `usarTelaCompacta.spec` (3, o corte de 768 px) e `localePrimeVue.spec` (2, textos em português).

**Resumo:** 24 Aprovados, nenhum Parcial, nenhum Não coberto. Na 7.3 (22/10/2026) eram 15 e 9. O CSU19
passou a Aprovado com os manuais D1 e D4 (22/10) e, com as entregas de aderência (seção 7), o CSU05 (edição de Meus
Dados validada e testada) e o CSU12 (FA1 com data de saída e histórico preservado) passaram a Aprovado em 31/10/2026.
Em 08/11/2026, com os testes manuais das Corretivas G5 e G6 e o E2E-09, passaram a Aprovado o CSU04 (painéis do
Professor e da gestão) e o CSU16 (FA2, inativar e reativar) e, com a validação do Cadastro Inicial junto aos campos, o
CSU01 (FA1). Em 07/12/2026, com o E2E-10 e os testes da API e da tela de matérias, turmas e encerramento de
atribuições, passaram a Aprovado o CSU03, o CSU08, o CSU17 e o CSU18.

### 2.2 Lacunas por caso de uso

Partes dos fluxos sem teste, para a discussão dos resultados e para os trabalhos futuros. São
comportamentos implementados sem prova registrada; nenhuma é um defeito conhecido.

- **CSU01** — precondição "igreja ainda sem cadastro".
- **CSU02** — asserção automatizada da mensagem de credenciais inválidas na tela; validade de oito
  horas do token.
- **CSU05** — cenário Playwright da edição (xUnit do `PUT`, Vitest da tela e o manual T4 cobrem o
  fluxo); o 400 da API exibido no campo pela tela só no manual T4.
- **CSU06** — o professor responsável e o vínculo Auxiliar na resposta da API (na tela, o Vitest confere os
  dois com a API simulada).
- **CSU07** — a lista de aulas na tela da Minha frequência (os números estão no xUnit, no Vitest e no
  E2E-M1).
- **CSU09** — recusa direta do `DELETE` de aula Não realizada (a tela não oferece a operação).
- **CSU10** — gravação de visitantes diferente de zero pela tela da chamada, e totais da aula na API após o
  lote.
- **CSU11** — acionar a reabertura de aula Não realizada pela tela (o Vitest confere só a opção no ⋮, e o
  xUnit, a rota), e FA2 por cenário Playwright (Vitest da aba Aulas e manuais 3.2 e aderência T5).
- **CSU13** — recusa do vínculo repetido pela API real (a tela não oferece a pessoa já vinculada, e o
  Vitest simula o 400).
- **CSU14** — data e matéria de cada registro na API (o xUnit confere a turma e a situação da aula, e o
  Vitest, a tela), e cenário Playwright que confira o conteúdo do histórico (o E2E-M4 só abre o diálogo e mede a
  largura).
- **CSU15** — conteúdo da impressão e os gráficos.
- **CSU20** — cenário Playwright que confira Redefinir acesso (o E2E-M4 aciona o botão e abre o
  diálogo do convite só para medir a largura).
- **CSU21** — cenário Playwright que confira o conteúdo da aba Resumo do dia (o Vitest confere, com a API
  simulada, e o E2E-M5 e o E2E-M3 só abrem a aba e medem a largura).
- **CSU22** — senha curta na tela e convite expirado pela tela contra a API real (o Vitest simula o
  400 do link recusado).
- **CSU24** — cenário Playwright da edição e do aviso do FA2 (Vitest da guarda e o manual D10).

## 3. Segurança — RNF → teste → evidência

Prints em `docs/evidencias/`. Os marcados "D*n*" vieram dos roteiros da Etapa 7.3
(`docs/testes.md`), executados pelo autor em 22/10/2026; os marcados "manual G5" e "manual G6", dos
blocos das Corretivas G5 e G6 no mesmo arquivo.

| RNF | Requisito | Testes | Evidência | Situação |
| --- | --- | --- | --- | --- |
| 2.1, 3.1, 4.1, 5.1, 6.1, 9.2, 11.1, 19.1, 20.1, 23.1, 34.1 | Acesso só com sessão válida (JWT no cookie httpOnly) | `RF21_PerfilOperacionalTests.EndpointSemAtributo_SemSessaoRetorna401_ComSessaoRetorna200` (FallbackPolicy); `Etapa0_FumacaTests.RotaProtegida_SemCookie_Retorna401`; `RF42_TermoTests.Aceitar_SemSessao_Retorna401`; `RF2_TokenSomenteNoCookieTests` (2); `guardas.spec` | ✔ `RNF-2.1-401-sem-sessao.png` | Coberta |
| 1.2, 2.2, 13.2, 15.4, 40.3 | Senha só como hash BCrypt, custo ≥ 10 (seção 4.8) | `RF1_CadastroInicialTests` (1: 1.2/2.2) e `RF13_UsuarioTests.Criar_ComSenhaInformada_GravaSoHashBCrypt` (13.2), com formato, custo ≥ 10, ausência da senha e `Verify`; `RF39_RF40_ConviteTests.Ativar_SegundaVez_Retorna400` (15.4/40.3: formato `$2…`, ausência da senha e `Verify`; o custo é conferido no manual D4) | ✔ D4: `RNF-2.2-senhahash-bcrypt-no-banco.png` (consulta A: prefixo, custo 11 e tamanho 60), `RNF-2.2-senhahash-bcrypt-contagem.png` (consulta B: zero fora do formato, zero com a senha), `RNF-13.4-login-senha-manual-termo-pendente.png` (a conta criada com senha entra e cai no termo) | Coberta |
| 1.4, 2.3, 40.4, 42.4, 44.4 | Comunicação sobre HTTPS | `RF2_HttpsTests` (1: http → 307 com `Location` https); cookie `Secure` em `RF2_TokenSomenteNoCookieTests` (2); atrás do proxy, `RF2_ProxyReversoTests` (2: `X-Forwarded-Proto` mantém o https sem laço; `X-Forwarded-For` é o IP do aceite do termo, RNF 42.8) | ✔ D7: `RNF-2.3-redirecionamento-https.png` (307 com `Location` https), `RNF-2.3-cookie-secure-httponly.png` (cookie `kh_token` HttpOnly e Secure); ✔ VPS (02/11/2026): `RNF-2.3-saude-hsts-vps.png` (HTTP/2 200 com HSTS), `RNF-2.3-https-celular.png` (cadeado no celular), `RNF-42.8-ip-aceite-vps.png` (IP do navegador no aceite) | Coberta (nota 3.1) |
| 2.6 | Escrita só da origem autorizada | `RF2_OrigemTests` (8) | ✔ `RNF-2.6-403-origem-nao-autorizada.png`, `RNF-2.6-passa-origem-autorizada.png` | Coberta |
| 3.7, 4.2, 5.2, 6.2, 34.3 | Acesso só aos próprios dados; Professor só às suas turmas | `RF34_PresencasPessoaTests` (5, com a matrícula inativada: 200 na turma do Professor, 403 fora dela); `RF11_PessoaAcessoTests.ObterPessoa_UsuarioOutraPessoa_Retorna403`; `RF35_RelatorioTests.MinhaFrequencia_SoConsolidadas_EListaPendentes`; `RF21_PerfilOperacionalTests.MinhasTurmas_UsuarioComAtribuicaoAtiva_SemVinculoDeAtribuicao`; `RF42_TermoTests.MeusDados_EUsuarios_IncluemAceite`<br>`PainelAluno.spec` (3.7: o Painel do usuário comum consulta só o histórico da própria pessoa e as turmas em que tem matrícula, e não mostra a classificação do Acompanhamento nem comparação) e `RF34_PresencasPessoaTests.Presencas_UsuarioComum_SoAsProprias` (3.7: o histórico de outra pessoa é recusado pela API) | ✔ `RNF-34.3-403-fora-da-turma.png`, `RNF-34.3-200-presencas-filtradas.png` | Coberta |
| 11.3 | Professor vê de Pessoa só o necessário, e só nas suas turmas | `RF11_PessoaAcessoTests` (6, com o DTO reduzido do ex-aluno da turma); `RF12_ParentescoDerivadoTests.ObterPessoaParaTurma_ProfessorVeADerivada`; E2E-05; `MenuLateral.spec` | ✔ `RNF-11.3-403-fora-da-turma.png`, `RNF-11.3-200-dto-reduzido.png`, `RNF-12.3-responsaveis-professor-derivado.png` | Coberta |
| 28.3 | Pessoas disponíveis em DTO reduzido para o Professor | `RF28_DisponiveisTests.PessoasDisponiveis_ComoProfessor_RetornaSoNomeESituacao`, `PessoasDisponiveis_ComoAdmin_MantemDtoCompleto` | ✔ `RNF-28.3-disponiveis-dto-reduzido.png` | Coberta |
| 21.4 | Perfil define a área; atribuição define as turmas | `RF21_PerfilOperacionalTests.ListarAulas_UsuarioComAtribuicaoAtiva_Retorna403`, `RegistrarPresenca_UsuarioComAtribuicaoAtiva_Retorna403ENadaGravado`, `ListarAulas_ProfessorComAtribuicaoAtiva_Retorna200`, `MinhasTurmas_UsuarioComAtribuicaoAtiva_SemVinculoDeAtribuicao`; E2E-05; `guardas.spec`<br>`RF21_AcessoTurmaEAtribuicoesTests` (6: turma, atribuições e lista de turmas, com a gestão, o Professor da turma, o Professor de fora e a conta Usuario com atribuição), `rotas.spec` (16: o endereço digitado por outro perfil volta com o aviso) | ✔ `RNF-21.4-403-post-presencas.png`, `RNF-21.4-minhas-turmas-usuario.png`, `RNF-21.4-usuario-com-atribuicao-minhas-turmas.png`, `RNF-21.4-403-atribuicoes.png` | Coberta |
| 21.3 | Professor e Auxiliar operam igual; só o Professor é responsável da aula | `RF21_PerfilOperacionalTests.OperarTurma_ContaProfessorComAtribuicaoDeAuxiliar_Permitido` (conta Professor de função Auxiliar lista e cadastra aula); `CriarAula_ResponsavelComAtribuicaoDeAuxiliar_Retorna400` (POST); `RF45_EditarAulaTests.Editar_ProfessorSemAtribuicaoDeProfessor_Retorna400` (PUT, responsável sem atribuição) | ✔ D6: `RNF-21.3-seletor-so-professores.png`, `RNF-21.3-400-auxiliar-responsavel.png` | Coberta |
| 21.5 (Usabilidade na monografia) | Sinalizar atribuição sem conta ou com perfil Usuário | `RF21_PerfilOperacionalTests.ListarAtribuicoes_PerfilConta_NuloSemContaEIgualAoPerfilComConta`; `atribuicoes.spec` (4); `PaginaAtribuicoesDepartamento.spec` (12)<br>`RF21_AcessoTurmaEAtribuicoesTests.AtribuicoesDaTurma_PerfilContaSoParaAGestao` | ✔ `RNF-21.5-tag-conta-usuario.png`, `RNF-21.5-tag-sem-conta.png`, `RNF-21.5-atribuicoes-360.png`, `RNF-21.5-equipe-sem-perfil-professor.png` | Coberta |
| 24.1, 25.1, 26.1, 27.1–33.1, 35.1–37.1, 45.1 | Gestão ou atribuição ativa na turma | Professor sem atribuição → 403: `RF26_ListarMateriasTests` (3: gestão lista, Professor com atribuição ativa lista, Professor sem atribuição e conta Usuário com atribuição → 403; 26.1), `RF28_DisponiveisTests.PessoasDisponiveis_ProfessorSemAtribuicaoNaTurma_Retorna403` (28.1), `RF33_ConsolidarAulaTests.Consolidar_ProfessorSemAtribuicaoNaTurma_Retorna403` e `RF33_NaoRealizadaTests.MarcarNaoRealizada_ProfessorSemAtribuicaoNaTurma_Retorna403` (33.1), `RF45_EditarAulaTests.Editar_ProfessorDeOutraTurma_Retorna403` (45.1); conta Usuario com atribuição → 403 pelo perfil: `RF21_PerfilOperacionalTests.ListarAulas_UsuarioComAtribuicaoAtiva_Retorna403` (31.1), `RegistrarPresenca_UsuarioComAtribuicaoAtiva_Retorna403ENadaGravado` (32.1); caminhos positivos no E2E-04<br>`RF24_RF25_MateriaTests.ProfessorComAtribuicao_CriaNaSuaTurma_EForaDelaOuComPerfilUsuarioRecebe403` (24.1, 25.1)<br>`RF27_RF37_ProfessorSemAtribuicaoTests` (6: matricular e inativar matrícula, 27.1 e 29.1, cadastrar e listar aulas, 30.1 e 31.1, abrir e salvar a chamada, 32.1, e frequência, acompanhamento e ranking de faltas, 35.1 a 37.1. O mesmo Professor recebe 200 na turma em que tem atribuição, e nada muda no banco nas escritas) | ✔ `RNF-21.4-403-post-presencas.png` (mesmo guarda da turma; exemplo da família) | Coberta |
| 3.4, 7.1, 8.1, 9.1, 10.1, 12.1, 17.1, 18.1, 21.1, 22.1, 27.4, 38.1, 41.1 | Operações só da gestão (Admin, Pastor, Superintendente) | `RF35_RelatorioTests.ResumoDia_ComoProfessor_Retorna403` (38.1); E2E-05 (`GET /api/pessoas` → 403, 10.1; sem Resumo do dia); `MenuLateral.spec`; `guardas.spec`; `PaginaTurma.spec`<br>`RF7_RF12_RF41_EscritaSoDaGestaoTests` (6: Professor e Usuario recebem 403 ao cadastrar, editar e inativar pessoa, 7.1, 8.1 e 9.1, ao adicionar e remover parentesco, 12.1, e ao importar o CSV, 41.1, e nada muda no banco)<br>`RF17_RF18_TurmaTests.CadastrarEEditar_ComoProfessor_Retorna403ENadaMuda` (17.1, 18.1)<br>`RF22_EncerrarAtribuicaoTests.CriarEditarEEncerrar_ComoProfessor_Retorna403ENadaMuda` (21.1, 22.1), `RF21_AcessoTurmaEAtribuicoesTests.AtribuicoesDaIgrejaEPorId_SoAGestao` (21.1)<br>`RF3_PainelGestaoTests` (3.4, 2 dos 6 casos: 403 ao Professor e ao Usuario, e a resposta não traz nome de aluno)<br>`RF27_DataEntradaTests` (27.4, 2 dos 6 casos: o Professor recebe 403 ao informar e ao corrigir a data de entrada, e nada é gravado) e `PaginaMatriculasTurma.spec` (27.4: o Professor não vê o campo nem a correção) | ✔ `RNF-35.4-professor-sem-exportacao.png`, `RNF-3.4-painel-gestao-403-professor.png`, `RNF-27.4-professor-sem-data.png` | Coberta |
| 7.2, 8.2, 11.2 | Dados pessoais por perfil e atribuição | `RF11_PessoaAcessoTests` (6, todos de leitura); E2E-05; `MenuLateral.spec`<br>`RF7_RF12_RF41_EscritaSoDaGestaoTests.Pessoas_CadastrarEditarEInativar_SemPerfilDeGestao_Retorna403ENadaMuda` (2: Professor e Usuario, cada um com uma pessoa que pode ler) | ✔ `RNF-11.3-403-fora-da-turma.png`, `RNF-11.3-200-dto-reduzido.png` | Coberta |
| 9.3 | Inativar a pessoa inativa a conta e descarta o convite; reativar a pessoa não reativa a conta; não se inativa o próprio cadastro nem a pessoa do único Admin ativo | `RF9_InativarPessoaContaTests` (4 dos 7 casos: `InativarPessoaComConta_InativaAContaRecusaOLoginEDescartaOConvite`, `ReativarPessoa_ContaContinuaInativa`, `InativarPessoaDoUnicoAdmin_Retorna400ENadaMuda`, `InativarOProprioCadastro_Retorna400ENadaMuda`); `PaginaPessoasLista.spec` (5 dos 15 casos: confirmação com as consequências, com e sem conta, Cancelar não grava, salvar sem mudar a situação não pergunta, e a guarda do único Admin no topo do diálogo); E2E-09 | ✔ manual G5: `RF9-*.png` (9) | Coberta |
| 9.4 | Pessoa inativa não recebe conta nem função: recusa criar ou reativar a conta, criar ou reativar uma atribuição e matricular, orientando a reativar o cadastro antes | `RF9_PessoaInativaSemAcessoTests` (5) | ✔ manual G6: `RNF-9.4-*.png` (6) | Coberta |
| 13.1, 14.1, 15.1, 16.1, 39.1 | Gestão de usuários só pelo Administrador | `RF13_UsuarioTests.RotasDeUsuarios_ComoProfessor_Retorna403` (GET, POST, PATCH) e `ListarUsuarios_ComoPastorOuSuperintendente_Retorna403` (2), ambos com o corpo `{ mensagem }` do 403; `RF39_RF40_ConviteTests.GerarConvite_ComoProfessor_Retorna403`; E2E-05; `MenuLateral.spec`; `guardas.spec` (aviso em `/igreja`; a mesma guarda `requerAdmin` protege `/usuarios`, conferido no manual D10, passo 2) | ✔ D5: `RNF-13.1-403-professor-api-usuarios.png` (Console: 403 com `{ mensagem }`), `RNF-13.1-403-professor-api-usuarios-network.png` (aba Network) | Coberta |
| 14.3 | Último Admin ativo não pode ser inativado nem rebaixado | `RF14_UltimoAdminTests` (6); E2E-08 | ✔ `RNF-14.3-400-ultimo-admin.png`, `RNF-14.3-perfil-ultimo-admin.png` | Coberta |
| 14.4 | Conta inativada perde o acesso na hora, mesmo com sessão aberta | `RF9_InativarPessoaContaTests.ContaInativadaComTokenValido_Recebe401EmRotaAutenticada`, `ContaInativada_RotaPublicaContinuaRespondendo` (401; o cookie apagado pelo mesmo middleware é conferido em `RF14_PerfilAlteradoTests`) | ✔ manual G5: `RNF-14.4-sessao-encerrada.png` | Coberta |
| 14.5 | Troca de perfil encerra as sessões abertas da conta; o novo perfil vale no próximo acesso | `RF14_PerfilAlteradoTests` (3) | ✔ manual G6: `RNF-14.5-*.png` (2) | Coberta |
| 15.2, 39.4 | Convite novo invalida o anterior; validade de 7 dias | `RF39_RF40_ConviteTests.GerarNovoConvite_InvalidaAnterior`, `GerarConvite_GuardaSoHash` | ✔ D2: `RNF-39.4-convite-anterior-invalidado.png` | Coberta |
| 15.3 | Nova senha só pelo próprio usuário | `RF39_RF40_ConviteTests.ResetarSenha_RotaRemovida_Retorna404`, `GerarConvite_SenhaAtualContinuaValidaAteOUso` | ✔ `RNF-15.3-404-resetar-senha.png` | Coberta |
| 39.2 | Token do convite aleatório, exibido em claro uma única vez | `RF39_RF40_ConviteTests.ListarEObter_AposGerarConvite_NaoDevolvemToken`; E2E-03 | ✔ D1: `RNF-39.2-token-exibido-uma-vez.png`, `RNF-39.2-listagem-sem-token.png` | Coberta |
| 39.3 | Só o hash SHA-256 do token no banco | `RF39_RF40_ConviteTests.GerarConvite_GuardaSoHash` | ✔ D1: `RNF-39.3-hash-convite-no-banco.png` | Coberta |
| 40.1 | Convite de uso único | `RF39_RF40_ConviteTests.Ativar_SegundaVez_Retorna400`; E2E-03 | ✔ `E2E-termo-3-fluxos-verdes.png` | Coberta |
| 40.2 | Recusar convite expirado, já usado ou de conta inativa, com mensagem clara | `RF39_RF40_ConviteTests.Ativar_ConviteExpirado_Retorna400`, `Ativar_SegundaVez_Retorna400`, `Inativar_DescartaConvitePendente_EReativarNaoORecria` (inativar pela API descarta o convite; o link antigo segue recusado após reativar), `Ativar_ContaInativadaForaDaApi_Retorna400` (conta inativada por outro caminho: "Este usuário está inativo"), `Reativar_ContaInativadaForaDaApi_DescartaConviteAntigo`; E2E-03 | ✔ D3: `RNF-40.2-convite-ja-utilizado.png`, `RNF-40.2-convite-conta-inativa.png` (link recusado após inativar), `RNF-40.2-conta-inativa-sem-convite-pendente.png` (tag "Convite pendente" some), `RNF-40.2-conta-reativada-sem-convite.png`, `RNF-40.2-convite-apos-reativar-recusado.png` (reativar não recria) | Coberta |
| 33.5 | Reabertura só pelo Administrador | `RF33_ReabrirAulaTests.Reabrir_ComoProfessor_Retorna403`, `Reabrir_ComoPastorOuSuperintendente_Retorna403` (2); E2E-06 | ✔ `RNF-33.5-403-reabrir-professor.png` | Coberta |
| 35.4, 36.4, 37.4 | CSV e impressão só para a gestão | `BotoesExportacao.spec` (7); E2E-05 | ✔ `RNF-35.4-professor-sem-exportacao.png` | Coberta |
| 42.3 | Aceite imutável, ligado ao usuário e à igreja | `Etapa1_AceiteTermoTests.AceiteTermo_Gravado_PersisteTodosOsCampos`, `Usuario_ComAceiteRegistrado_NaoPodeSerExcluido`; `RF42_TermoTests.Aceitar_GravaHashDaVersaoEMeio`, `Aceitar_SegundaVezDaMesmaVersao_NaoDuplicaRegistro` | ✔ `RF42-registro-aceite-hash-meio-ip.png` | Coberta |
| 43.2 | O usuário vê o próprio aceite; o Admin, os da igreja | `RF42_TermoTests.MeusDados_EUsuarios_IncluemAceite`; `RF13_UsuarioTests.RotasDeUsuarios_ComoProfessor_Retorna403` (GET) | ✔ `RF43-meus-dados-termo.png`, `RF43-usuarios-coluna-termo.png` | Coberta |
| 44.1, 44.2 | Editar a igreja: só o Admin, só a própria | `RF44_IgrejaTests.Atualizar_ComoProfessor_Retorna403`, `Atualizar_ComoPastorOuSuperintendente_Retorna403` (2), `Atualizar_OutraIgreja_Retorna403`; `guardas.spec` (aviso na rota `/igreja`) | ✔ `RNF-44.1-403-perfil-sem-permissao.png`, `RNF-44.2-403-outra-igreja.png`; ✔ D10: `CSU24-FA2-aviso-restrito-admin.png` | Coberta |
| 1.1, 7.4, 17.3 | Isolamento dos dados entre igrejas | `RF33_ReabrirAulaTests.Reabrir_AulaDeOutraIgreja_Retorna404` (aula); `RF44_IgrejaTests.Atualizar_OutraIgreja_Retorna403` (igreja); `RF21_PerfilOperacionalTests.CriarIgreja_RotaRemovida_Retorna404` (1.1: a igreja só nasce pelo cadastro inicial). Os 3 casos de 404 uniforme do RF21 usam id inexistente e não cruzam igrejas<br>`RF7_RF17_IsolamentoIgrejaTests` (2: pessoa e turma de outra igreja não aparecem, não abrem e não são alteradas), `RF21_AcessoTurmaEAtribuicoesTests.AtribuicoesDeOutraIgreja_Retorna404`, `RF3_PainelGestaoTests.VisaoRapida_ContaPessoasDistintas_SoTurmasAtivas_SemOutraIgreja` | ✔ `RNF-44.2-403-outra-igreja.png`, `RF1-404-post-igrejas-removido.png` | Coberta |
| 2.5, 42.1 (Conformidade Legal na monografia) | Termo aceito antes de qualquer operação | `RF2_GateTermoTests` (10); `RF42_TermoTests` (aceite no cadastro inicial e no primeiro acesso); E2E-01 a E2E-03 | ✔ `RNF-2.5-403-termo-pendente.png`, `RNF-2.5-redirecionamento-termo.png`, `RNF-42.1-*.png` | Coberta |

**Resumo:** 32 linhas, todas cobertas. As 4 linhas que eram parciais ganharam teste próprio em 07/12/2026
(isolamento entre igrejas, turmas, matérias e atribuições) e em 19/12/2026 (pessoas, parentescos, importação e Professor
sem atribuição), seção 5.

### 3.1 Notas de Segurança

- **HTTPS.** A API redireciona HTTP para HTTPS (307), e o cookie de sessão é `Secure`. Em
  desenvolvimento o navegador fala HTTP com o Vite (`localhost:5173`), e só o trecho Vite → API
  é HTTPS. Na implantação (02/11/2026: VPS Ubuntu 24.04 com Docker Compose e Caddy, domínio
  `koinoniahub.tech`), front e API são servidos em HTTPS na mesma origem pelo Caddy, com
  certificado automático e HSTS (`strict-transport-security: max-age=31536000; includeSubDomains`,
  conferido com `curl -I`: HTTP/2 200); `www` redireciona para o domínio principal e a API só é
  alcançável pelo proxy. A API aplica os cabeçalhos `X-Forwarded-Proto` e `X-Forwarded-For` do
  Caddy (`UseForwardedHeaders` antes do redirecionamento; `RF2_ProxyReversoTests`): o
  redirecionamento não entra em laço, o cookie `Secure` vale atrás do proxy e o IP gravado no
  aceite do termo é o do navegador, não o do contêiner (RNF 42.8, conferido no primeiro acesso de
  uma conta na VPS). Acesso pelo celular em rede móvel com o cadeado do navegador. Prints
  `RNF-2.3-saude-hsts-vps.png`, `RNF-2.3-https-celular.png`, `RNF-42.8-ip-aceite-vps.png`.
- **Hardening do servidor (05/11/2026).** Complementa a implantação das RNFs 1.4, 2.3, 40.4, 42.4 e
  44.4; nenhuma RNF da monografia o exige. SSH só por chave ed25519 (senha recusada; `root` só por
  chave), Fail2ban na jail do SSH (5 falhas, bloqueio de 1 h), atualizações de segurança automáticas
  (`unattended-upgrades`), UFW com só 22, 80 e 443 abertas (443 também em UDP, para o HTTP/3 do Caddy; `db` e `api` sem
  porta publicada) e cópia
  semanal do backup para fora do servidor por `scp`. Procedimento em `deploy/README.md`, seção
  Hardening. Prints `SEG-ssh-sem-senha.png`, `SEG-fail2ban-status.png`,
  `SEG-unattended-upgrades.png`, `SEG-portas-expostas.png`. Conferido de novo na publicação de 19/12/2026: o UFW libera
  OpenSSH, 80/tcp, 443/tcp e 443/udp, e só o Caddy publica porta (`SEG-portas-expostas-20261219.png`).
- **Caddy sem root (19/12/2026).** Desde a publicação de 19/12/2026, o contêiner do Caddy roda com o usuário `caddy`
  (UID 1000), não mais como root. As portas 80 e 443 abrem sem privilégio porque o Docker libera as portas baixas
  dentro do contêiner. Os volumes criados como root na publicação anterior tiveram o dono trocado uma vez, pelo passo
  do `deploy/README.md`, e o certificado existente foi reaproveitado. A verificação de configuração do Trivy deixou de
  apontar a imagem como root (seção 8.5). Print `SEG-caddy-sem-root-vps-healthy-uid-1000.png`.
- **403 por perfil (`[Authorize(Roles)]`).** Desde a corretiva de 20/10, sai com o corpo
  `{ "mensagem": "Você não tem permissão para esta operação." }` (`RespostaAutorizacaoHandler`),
  como os demais 403 da API (guarda da turma, acesso a pessoas, Resumo do dia, igreja de outro
  locatário). O 401 sem sessão não mudou. O front mostra a mensagem no toast "Sem permissão".
- **Mensagem do convite.** Token inexistente, substituído, já usado ou de conta inativada pela
  API recebem a mesma mensagem ("Convite inválido ou já utilizado…"). A validação (`GET`) responde
  404 e a ativação (`POST`), 400. Desde a corretiva de 20/10, inativar a conta descarta o convite
  pendente e reativá-la não o recria (`Inativar_DescartaConvitePendente_EReativarNaoORecria`); a
  mensagem "Este usuário está inativo…" fica para uma conta inativada por outro caminho
  (`Ativar_ContaInativadaForaDaApi_Retorna400`); reativar uma conta assim também descarta o hash
  antigo (`Reativar_ContaInativadaForaDaApi_DescartaConviteAntigo`), o que cobre as contas
  inativadas antes da corretiva.

## 4. Confiabilidade — RNF → teste → resultado

| RNF | Requisito | Testes | Evidência | Resultado |
| --- | --- | --- | --- | --- |
| 7.6, 8.4 | E-mail, quando informado, único entre as pessoas e as contas de acesso da igreja (cadastro, edição e importação) | `RF7_RF8_EmailPessoaTests.Criar_EmailDeOutraPessoaOuDaContaDeOutra_Retorna400ENaoCria`, `Atualizar_PessoaSemConta_EmailDaContaDeOutra_Retorna400`; `RF41_ImportacaoTests.Importar_EmailDeContaDeOutraPessoa_Ignora`, `Importar_EmailRepetido_Ignora`; E2E-07 | ✔ `RNF-13.5-email-em-uso-pessoas.png`, `RF41-email-de-conta-ignorado.png` | Aprovado |
| 13.5 | E-mail da conta é o da pessoa vinculada: a criação da conta grava o mesmo e-mail no cadastro; pessoa com conta mantém o e-mail da conta (só o Admin o altera, RF14); nenhum e-mail em duas pessoas da igreja | `RF13_UsuarioTests.Criar_PessoaSemEmail_CadastroRecebeOEmailDaConta`, `Criar_PessoaComOutroEmail_CadastroPassaAoEmailDaConta`, `Criar_EmailDeOutraPessoa_Retorna400ENaoCria`, `AtualizarEmail_AlteraOLoginSincronizaOCadastroEInvalidaOConvite`, `AtualizarEmail_EmUso_Retorna400ENadaMuda`; `RF7_RF8_EmailPessoaTests.Atualizar_PessoaComConta_EmailDiferenteDaConta_Retorna400`, `PessoaComConta_ExibeOEmailDaConta_EGravarComEleOuVazio_Retorna204EIguala`; `RF4_MeusDadosTests.Atualizar_EmailDiferenteDaConta_Retorna400ENaoGrava`, `Atualizar_EmailVazio_MantemOEmailDaConta_Retorna204`; `PaginaUsuariosLista.spec` (2 dos 18 casos), `PaginaMeusDados.spec` (8) | ✔ `RF13-conta-preenche-pessoa.png`, `RF13-pessoa-sem-email-recebe-conta.png`, `RNF-13.5-email-em-uso-usuarios.png`, `RF4-email-bloqueado.png`, `RF14-email-alterado.png`, `RF14-email-em-uso-editar.png`, `RF14-convite-invalidado.png` | Aprovado |
| 12.3 | Parentesco registrado uma vez; grau inverso derivado | `RF12_ParentescoDerivadoTests` (13); `TabelaParentescos.spec` (7) | ✔ `RNF-12.3-*.png` (5), `RF12-parentesco-origem-explicito.png` | Aprovado |
| 27.2, 27.5, 27.6 | Uma matrícula ativa por turma e pessoa (índice único). Data de entrada em dia civil, não futura, não anterior a 01/01/2000 nem à saída de outra matrícula da pessoa na turma (27.5). Correção só em matrícula ativa e sem deixar fora de uma aula um registro do aluno (27.6) | `RF27_MatriculaTests` (4, SQLite com índice único filtrado)<br>`RF27_DataEntradaTests.DataDeEntrada_Recusada_FuturaAnteriorA2000OuAntesDaSaidaAnterior_NoMesmoDiaDaSaidaAceita` e `Rematricula_ComEntradaNoDiaDaSaida_ChamadaUsaAMatriculaNova` (27.5), `Corrigir_SoGestao_SoMatriculaAtiva_NaoDeixaRegistroFora_E404ParaOutraTurma` (27.6) e `CorrigirDataDosAlunosDaTurma_PermiteLancarAsAulasDoMesAnterior` (27.6, a data corrigida substitui a anterior)<br>`dataEntrada.spec` (4), `PaginaMatriculasTurma.spec` (a data vai como dia civil, e a recusa da API fica no diálogo) | ✔ manual de 11/12/2026: `RF27-correcao-recusada.png`, `RF27-entrada-anterior-a-saida-recusada.png`, `RF27-data-futura-bloqueada.png` | Aprovado |
| 31.3 | Situação visível; pendência pelo dia civil da igreja | `situacaoAula.spec` (13); `TagSituacaoAula.spec` (6); `RF35_FusoHorarioTests.AulaDeHoje_As21hLocais_NaoEhPendente`, `AulaDeOntem_EhPendente`; E2E-06 | ✔ `RF31-CSU09-listagem-tres-tags.png`, `RNF-31.3-aula-hoje-nao-pendente.png` | Aprovado |
| 32.2 | Chamada só em aula Em aberto | `RF32_ChamadaTests.Registrar_EmAulaForaDeEmAberto_Retorna400` (2: Consolidada e Não realizada), `Registrar_EmAulaConsolidada_Retorna400`; `LinhaChamada.spec` | ✔ `RF33-chamada-consolidada-desktop.png` | Aprovado |
| 32.3, 32.7 | Uma presença por aula e matrícula (índice único; toque duplo grava uma vez). Só aluno da aula recebe registro, e o lote com quem não era é recusado por inteiro, sem gravar presenças nem visitantes (32.7) | `RF32_ChamadaTests.Registrar_MesmaMatriculaDuasVezes_ViolaIndiceUnico`, `Registrar_MesmaMatriculaDuasVezes_AtualizaEmVezDeDuplicar`; `PaginaChamadaAula.spec` (17); `usarAcaoUnica.spec` (3); E2E-M1<br>`RF32_AlunoDaAulaTests.Salvar_ComQuemNaoEraAlunoDaAula_Recusa400ENadaGrava` e `Salvar_MatriculaInativaQueSaiuAntes_Recusa` (32.7), `RF32_RematriculaNoMesmoDiaTests` (3: uma linha por pessoa, e a matrícula antiga recusada sem gravar nada), `AlunoDaAulaRegraTests` (14) e `AlunoDaAulaBordasNoBancoTests` (1: quem é aluno da aula nas bordas do dia da igreja) | ✔ `RF32-chamada-toque-duplo-360.png`, `RF32-chamada-aluno-da-aula.png`, `RF32-rematricula-uma-vez.png` | Aprovado |
| 32.6, 33.3 | Registro explícito de todos os alunos da aula antes de consolidar. A aula sem alunos e sem visitantes não consolida | `RF33_ConsolidarAulaTests.Consolidar_ComChamadaIncompleta_Retorna400ComAlunosSemRegistro`, `Consolidar_ComChamadaCompleta_MudaSituacaoParaConsolidada`; `RF32_ChamadaTests.ChamadaCompleta_InformaRegistrado_PorMatricula`; `chamada.spec` (9); `LinhaChamada.spec` (8); `PaginaChamadaAula.spec` (17); E2E-04, E2E-M1<br>`RF32_AlunoDaAulaTests.Consolidar_ExigeRegistroSoDosAlunosDaAula`, `Consolidar_AulaSemAlunosDaAulaESemVisitantes_Recusa_ComVisitantesAceita`, `RF33_RF35_AulaConsolidadaTests.MatriculaNoMesmoDiaDepoisDaConsolidacao_NaoEntraNaAulaNemNosRelatorios` | ✔ `RNF-32.6-*.png` (4), `CSU11-FA1-*.png` (2), `CSU11-confirmacao-sem-registro.png`, `RF33-aula-sem-alunos.png`, `RF33-consolidada-sem-matricula-posterior.png` | Aprovado |
| 33.2 | Consolidar ou marcar Não realizada só se Em aberto | `RF33_ConsolidarAulaTests.Consolidar_AulaNaoRealizada_Retorna400`, `Consolidar_AulaJaConsolidada_Retorna400`; `RF33_NaoRealizadaTests.MarcarNaoRealizada_AulaConsolidada_Retorna400` | — | Aprovado |
| 33.4 | Não realizada sem presenças e fora dos cálculos | `RF33_NaoRealizadaTests.MarcarNaoRealizada_SemPresencas_MudaSituacao`; `RF32_ChamadaTests.Registrar_EmAulaForaDeEmAberto_Retorna400` (caso Não realizada); `RF35_RelatorioTests.FrequenciaTurma_IgnoraAulasNaoRealizadasEEmAberto`, `ResumoDia_SomaSoConsolidadas` | ✔ `RNF-38.4-resumo-dia-situacoes.png` | Aprovado |
| 33.6 | Reabrir preserva as presenças | `RF33_ReabrirAulaTests.Reabrir_ComoAdmin_VoltaParaEmAbertoEPreservaPresencas`; E2E-06<br>`RF32_AlunoDaAulaTests.AulaAntigaReaberta_ComAlunoQueJaSaiu_ListaCorrigeEReconsolida` | ✔ `RNF-35.5-33.6-frequencia-depois-reabertura.png`, `CSU11-reabrir-preserva.png`, `CSU11-reconsolidada.png` | Aprovado |
| 33.7 | Não realizada só sem presenças | `RF33_NaoRealizadaTests.MarcarNaoRealizada_ComPresencas_Retorna400` | ✔ `RNF-33.7-nao-realizada-sem-presenca.png`, `RNF-33.7-sem-nao-realizada-com-presenca.png` | Aprovado |
| 3.5, 3.6, 35.5, 35.6 | Frequência só com Consolidadas; pendentes à parte; período no dia civil; percentual por aula sobre os registros efetivos. Os painéis seguem as regras dos relatórios, com o mesmo período e os mesmos limiares (3.5), e o da gestão vem de uma única leitura, sem números parciais na falha (3.6) | `RF35_RelatorioTests.FrequenciaTurma_IgnoraAulasNaoRealizadasEEmAberto`, `FrequenciaTurma_ListaPendentesDeFechamento`, `FrequenciaTurma_MatriculaCriadaDepoisDaAulaConsolidada_NaoAlteraPercentualDaAula`, `FrequenciaTurma_AulaConsolidadaSemRegistro_PercentualZero`, `Acompanhamento_SoConsolidadas_EListaPendentes`, `MinhaFrequencia_SoConsolidadas_EListaPendentes`; `RF35_FusoHorarioTests.FrequenciaTurma_MatriculaAs23hLocaisDoDiaD_EntraComFimD`, `AulaDeHoje_As21hLocais_NaoEhPendente`, `AulaDeOntem_EhPendente`; `indicadoresPresenca.spec` (5); E2E-04<br>`RF35_RF37_AlunoQueSaiuTests` (5) e `RF33_RF35_AulaConsolidadaTests` (2: cada aluno só nas aulas dele, com os mesmos números na Frequência, na Minha frequência e no Resumo do dia), `RF6_PendentesDoAlunoTests` (1)<br>`RF3_PainelGestaoTests.NumerosPorTurma_IguaisAosDosRelatorios_NoMesmoPeriodo` e `EmAtencao_ContaPessoasDistintas_CriticaSeCriticaEmAlgumaTurma` (3.5), `PainelGestao.spec` (11: o link leva o período do Painel ao Acompanhamento, 3.5, uma única consulta por carga e, na falha, a mensagem com Recarregar e nenhum número, 3.6), `PainelProfessor.spec` (17: relatórios de cada turma com os 90 dias, 3.5), E2E-M1 (percentual do Painel do aluno igual ao da Minha frequência, 3.5) | ✔ `RNF-35.5-*.png` (2), `RF35-relatorio-matricula-noite.png`, `RF3-painel-gestao-link-acompanhamento.png`, `RF3-painel-gestao-falha.png`, `RF38-resumo-igual-frequencia.png` | Aprovado |
| 37.5 | Ranking só com Consolidadas | `RF35_RelatorioTests.RankingFaltas_SoConsolidadas_EListaPendentes`, `RankingFaltas_SoAlunosComFalta_MesmoComPosicoesSobrando`, `RankingFaltas_NinguemFaltou_ListaVazia`, `RF35_RF37_AlunoQueSaiuTests.RankingFaltas_IncluiQuemSaiu_ComADataDeSaida` | ✔ manual de 08/12/2026: `RF37-ranking-quem-saiu.png` | Aprovado |
| 38.4 | Resumo do dia separa as situações | `RF35_RelatorioTests.ResumoDia_SomaSoConsolidadas`, `ResumoDia_EmAbertoDeHoje_NaoEhPendente`; `RF35_FusoHorarioTests.AulaDeHoje_As21hLocais_NaoEhPendente`, `AulaDeOntem_EhPendente`<br>`RF35_RelatorioTests.ResumoDia_TurmaInativadaDepoisDaData_EntraNoDetalhamentoENosTotais`, `ResumoDia_TurmaInativadaSoComAulaNaoRealizada_ApareceComAAulaContada`, `PaginaRelatoriosEbd.spec` (1 dos 21 casos) | ✔ `RNF-38.4-resumo-dia-situacoes.png`, `RF38-resumo-turma-inativada.png` | Aprovado |
| 41.3 | Duplicidade na importação CSV | `RF41_ImportacaoTests.Importar_EmailRepetido_Ignora`, `Importar_NomeRepetidoSemEmail_IgnoraESinaliza`; `pessoasServico.spec`; E2E-07 | ✔ `RNF-41.3-importacao-conferir.png`, `RNF-41.3-importacao-conferencia.png` | Aprovado |
| 45.2 | Editar e excluir só aula Em aberto | `RF45_EditarAulaTests.Editar_AulaConsolidada_Retorna400`, `Editar_AulaNaoRealizada_Retorna400`, `Excluir_AulaConsolidada_Retorna400`; `PaginaAulasTurma.spec` (19) | ✔ `RNF-45.2-put-consolidada-400.png`, `RNF-45.2-delete-consolidada-400.png` | Aprovado |
| 30.3, 45.4, 45.6 | Matéria da turma; responsável com atribuição de Professor. Aula nova só em matéria ativa, e a aula da matéria inativada continua acessível (30.3). A nova data é recusada quando deixaria fora um aluno com registro na aula (45.6) | `RF45_EditarAulaTests.Editar_MateriaDeOutraTurma_Retorna400`, `Editar_ProfessorSemAtribuicaoDeProfessor_Retorna400` (PUT); `RF21_PerfilOperacionalTests.CriarAula_ResponsavelComAtribuicaoDeAuxiliar_Retorna400` (POST)<br>`RF24_MateriaInativaNaAulaTests` (3: 30.3 e a troca de matéria só por uma ativa, 45.4), `PaginaAulasTurma.spec` (2 dos 19 casos: o seletor lista só as matérias ativas, e a aula antiga mantém a dela)<br>`RF32_AlunoDaAulaTests.EditarData_QueDeixariaForaQuemTemRegistro_Recusa400EMantemAData`, `EditarData_SemConflito_MudaOsAlunosDaAula` (45.6) | ✔ D6: `RNF-21.3-400-auxiliar-responsavel.png` (POST), `RF24-materia-inativa-seletor.png`, `RF45-editar-data-recusada.png` | Aprovado |
| 45.5 | Excluir só aula sem presença | `RF45_EditarAulaTests.Excluir_SemPresencas_Retorna204ESomeDaListagem`, `Excluir_ComPresencas_Retorna400`; `PaginaAulasTurma.spec` (2 dos 19 casos: Excluir só sem presenças; Excluir com a confirmação comum) | ✔ `RF45-confirmar-excluir-desktop.png`, `RF45-confirmar-excluir-360.png`; ✔ D8: `RNF-45.5-sem-excluir-com-presenca.png` | Aprovado |
| Seção 5.1 — persistência e integridade do modelo | Modelo conforme o DER; valores padrão; FKs obrigatórias, exceto a pessoa vinculada à conta, com exclusão restrita em Parentescos e AceitesTermo e em cascata nas demais (pessoas e turmas são inativadas, não excluídas) | `Etapa1_SituacaoAulaTests` (4), `Etapa1_PessoaEnxutaTests` (2), `Etapa1_AceiteTermoTests.AceiteTermo_Gravado_PersisteTodosOsCampos`, `Usuario_ComAceiteRegistrado_NaoPodeSerExcluido`; manual Etapa 1 (banco limpo) | — | Aprovado |
| Seção 5.1 — dados inválidos | Entrada inválida recusada sem gravar; PUT substitui os campos | `RF44_IgrejaTests.Atualizar_NomeVazio_Retorna400ComErroDoCampo`, `Atualizar_EmailInvalido_Retorna400ComErroDoCampo` (400 com o erro no campo), `Atualizar_CampoOmitido_ViraNulo`; `RF4_MeusDadosTests` (6 dos 8 casos: e-mail, UF e CEP inválidos → 400 por campo sem gravar; e-mail diferente do da conta → 400 sem gravar; e-mail vazio → 204 mantendo o da conta; RNF 4.3); `RF21_FuncaoAtribuicaoTests.Criar_FuncaoForaDaLista_Retorna400ENadaGravado`, `Atualizar_FuncaoForaDaLista_Retorna400EFuncaoNaoMuda` (função fora da lista → 400 sem gravar); `RF41_ImportacaoTests.Importar_MaisDe1000Linhas_Retorna400` (nada gravado), `Importar_ColunaForaDoModelo_Ignorada`; `RF42_TermoTests.RegistrarAdmin_SemAceite_Retorna400`, `Aceitar_VersaoDiferenteDaVigente_Retorna400` (nada gravado); `Etapa0_FumacaTests.Login_ComSenhaErrada_Retorna400`<br>`RF9_SituacaoPessoaTests` (6: situação fora de Ativo e Inativo → 400 no campo, e nada muda), `RF1_RF13_RF40_SenhaSemEspacoTests` (7: senha com espaço nas pontas → 400 no campo, sem gravar nada)<br>`apiError.spec` (4) e `usarFormularioDialogo.spec` (5: erro da API junto ao campo ou no topo do diálogo) | ✔ `RNF-44.3-400-email-invalido.png` | Aprovado |
| Seção 5.1 — cópia e restauração dos dados (registro do projeto, 6.17) | `pg_dump` (formato custom) → `pg_restore` num banco novo → API apontada para ele → login, listagem e escrita conferidos | Manual: roteiro C da Etapa 7.3 (`docs/testes.md`), executado em 22/10/2026 ✔ | ✔ `Confiabilidade-restauracao-1-contagens-origem.png`, `-2-pg-dump-custom.png`, `-3-pg-restore.png`, `-4-contagens-restaurado.png`, `-5-api-no-banco-restaurado.png` (API apontada para o banco restaurado), `-5-login-listagem.png`, `-6-escrita-no-restaurado.png` (a pessoa nova só no banco restaurado) | Aprovado |
| Implantação e backup | Sistema em produção com HTTPS e verificação de saúde nos três contêineres, e cópia diária automática do banco com retenção de 7 dias | `SaudeTests` (1: `GET /api/saude` 200 sem sessão, healthcheck do contêiner); manual na VPS (02/11/2026): `db` e `api` healthy, `/api/saude` = `{"situacao":"ok"}`, `deploy/backup.sh` gerou `koinoniahub-20261102-2227.dump` (60 KB), cron das 03:00 agendado, base de exemplo restaurada com `pg_restore` a partir do dump local (Entrega F em `docs/testes.md`). Na publicação de 19/12/2026 (`daabcb2`, `docs/testes.md`), db, api e caddy ficaram `healthy` pelos `HEALTHCHECK` das imagens, as contagens das onze tabelas ficaram iguais antes e depois, e, depois do reinício do servidor, os três serviços voltaram sozinhos como `healthy` (`restart: unless-stopped`) | ✔ `RNF-2.3-saude-hsts-vps.png`, `Confiabilidade-backup-cron-vps.png`, `SEG-caddy-sem-root-vps-healthy-uid-1000.png`, `Confiabilidade-reinicio-vps-20261219.png` | Aprovado |

**Resumo:** 23 linhas, 23 aprovadas.

## 5. Lacunas conhecidas de Segurança

Nenhuma desde 19/12/2026. Os requisitos listados aqui eram atendidos por um mecanismo comum (atributo de perfil, guarda
da turma ou filtro pela igreja do token), sem teste próprio. Todos ganharam teste da recusa pela API, e nenhum
comportamento divergente apareceu:

| RNFs | Teste próprio | Desde |
| --- | --- | --- |
| 7.4, 17.3 | `RF7_RF17_IsolamentoIgrejaTests` | 07/12/2026 |
| 17.1, 18.1 | `RF17_RF18_TurmaTests.CadastrarEEditar_ComoProfessor_Retorna403ENadaMuda` | 07/12/2026 |
| 21.1, 22.1 | `RF22_EncerrarAtribuicaoTests.CriarEditarEEncerrar_ComoProfessor_Retorna403ENadaMuda` | 07/12/2026 |
| 24.1, 25.1 | `RF24_RF25_MateriaTests.ProfessorComAtribuicao_CriaNaSuaTurma_EForaDelaOuComPerfilUsuarioRecebe403` | 07/12/2026 |
| 7.1, 7.2, 8.1, 8.2, 9.1, 12.1, 41.1 | `RF7_RF12_RF41_EscritaSoDaGestaoTests` (6) | 19/12/2026 |
| 27.1, 29.1, 30.1, 31.1, 32.1, 35.1, 36.1, 37.1 | `RF27_RF37_ProfessorSemAtribuicaoTests` (6) | 19/12/2026 |

Os testes de 19/12/2026 têm prova reversa: sem o `[Authorize(Roles = ...)]` nas rotas de pessoas, parentescos e
importação, ou sem a recusa por falta de atribuição no guarda da turma, os casos reprovam (`docs/testes.md`, bloco
"Testes de recusa da API por perfil").

## 6. Notas para o texto do TCC

- **Funcionalidade descrita e ausente, corrigida na 7.3 (20/10).** A tabela CSU → teste
  encontrou duas divergências entre código e monografia que os testes por RF não acusavam:
  (1) CSU14, passo 1: o Professor não tinha tela para o histórico de presenças do aluno (a API
  atendia); entrou "Histórico de presenças" na aba Alunos da Página da Turma, pelo mesmo diálogo
  de Pessoas. (2) CSU24, FA2: a rota `/igreja` digitada por outro perfil voltava ao Painel sem
  aviso; entrou o aviso "Este recurso é restrito a administradores.".
- **CSU11, FA1.** Desde a 6.4-C, a tela nomeia na confirmação quem será gravado como ausente e
  consolida; a recusa por chamada incompleta (400 com a lista) continua na API para quem chama a
  rota diretamente.
- **Rótulos de CSU.** O E2E-04 cria a aula (CSU09) e abre a Frequência da turma (CSU15); o E2E-05
  consulta relatórios (CSU15). As colunas CSU dos cenários E2E no registro do projeto (7.3), os
  comentários dos specs e o print `CSU15-frequencia-apos-consolidar.png` (gravado na 7.2 como `CSU12-…`) foram corrigidos na
  7.3.
- **Escala do resultado.** A estratégia de testes do registro do projeto (7.5)
  previa Aprovado/Reprovado; com todos os testes verdes, a distinção útil é entre cobertura completa e parcial do fluxo (seção 1).

## 7. Aderência especificação × sistema

Em 28/10/2026, antes da conversão do texto para TCC 2, o .docx foi confrontado com o sistema
implementado: RF1 a RF45 com as RNFs numeradas, CSU01 a CSU24 passo a passo (fluxo principal e
alternativos), o DER, a seção 4.8 e as versões das ferramentas. Nenhuma regra de negócio central
diverge (situações da aula, perfil × atribuição, termo, isolamento por igreja, LGPD). As
divergências encontradas foram classificadas em **texto** (a monografia descrevia algo diferente
do que o sistema faz e o sistema está certo: o autor corrige o .docx) ou **código** (o texto pede
algo razoável que o sistema não fazia: o código passa a seguir o texto, com teste). Os ajustes de
código saíram em três entregas (A, B e C, 28 a 30/10/2026), cada uma com suíte completa antes e
depois e testes manuais do autor (38 prints); a Entrega D (31/10) só acrescentou specs para a
cobertura do código novo no SonarCloud. As correções de texto foram aplicadas no .docx em
31/10/2026. A conferência RF por RF está no registro do projeto; os testes manuais estão em
`docs/testes.md`, blocos "Aderência à monografia — Entrega A" a "C".

| Divergência | Classificação | Tratamento (entrega e teste) |
| --- | --- | --- |
| CSU01, passo 5: "direciona o usuário para a tela de login"; o sistema inicia a sessão e exibe o Painel | Texto | .docx em 31/10/2026 ("O sistema inicia a sessão do Administrador e exibe o Painel"); E2E-01 afirma o comportamento |
| CSU09, passo 4: tema obrigatório; tema e conteúdo são opcionais (RF45) | Texto | .docx em 31/10 ("e, opcionalmente, o tema e o conteúdo"); `RF45_EditarAulaTests` |
| RF17: "nome, tipo e descrição"; a turma não tem descrição na tela nem na resposta da API | Texto | .docx em 31/10 ("nome e tipo") |
| CSU08, passo 4: "nome, descrição e ordem"; a matéria não tem descrição | Texto | .docx em 31/10 ("nome e ordem de exibição") |
| RF4: "atualizar os seus dados pessoais e de contato"; só contato e endereço são editáveis pelo próprio usuário | Texto | .docx em 31/10 ("consultar os seus dados e atualizar os dados de contato e endereço") |
| RF14: "alterar os dados de acesso e o perfil"; só perfil e situação mudam, e-mail fixo e senha só por convite | Texto | .docx em 31/10; `RF14_UltimoAdminTests`, `RF39_RF40_ConviteTests` |
| RF7 / CSU16, passo 4: "o endereço"; cinco campos (logradouro, bairro, cidade, UF e CEP) | Texto | .docx em 31/10; `RF41_ImportacaoTests` (modelo CSV com os cinco campos) |
| RF11: "vínculos e situação"; Pessoas exibe só os vínculos de parentesco | Texto | .docx em 31/10 ("situação e vínculos de parentesco") |
| CSU07, passo 1: "acessa a opção Minha Frequência"; não há item de menu, o acesso é por turma | Texto | .docx em 31/10 (acesso a partir de Minhas Turmas ou do Painel); E2E-M1 |
| CSU04, passo 3: "últimos três meses"; janela fixa de 90 dias | Texto | .docx em 31/10 ("últimos 90 dias"); `indicadoresPresenca.spec` |
| RNFs 10.2, 16.2, 19.2, 23.2 e 31.2: "paginada"; paginação em tela, a API devolve a lista da igreja | Texto | .docx em 31/10 ("paginada em tela") |
| RNF 34.3: Professor consulta alunos das turmas com atribuição ativa; o texto não dizia se a matrícula inativa continua consultável | Texto (decorrente da Entrega B) | .docx em 31/10 ("inclusive os de matrícula já inativada"); `RF34_PresencasPessoaTests` (5) |
| Tela de Presenças da Aula e `GET /api/aulas/{aulaId}/presencas` sem RF ou CSU que os citasse | Texto (acréscimo) | CSU09, Fluxo Alternativo 4 "Consultar presenças registradas", .docx em 31/10; a tela de Presenças está no manual Etapa 6.4, passo 4 (`RF34-presencas-desktop.png`), e no E2E-M1; a rota não tem xUnit próprio (seção 2.2, CSU10) |
| Campo Observação da matrícula (`AlunoDepartamento.Observacao`) ausente do DER | Texto (acréscimo) | Coluna Observação no DER, .docx em 31/10 |
| RF36: "limiares ajustáveis na tela"; o limiar crítico ficava fixo em 50 % | Código | Entrega A: campo "Crítico: freq. ≤ (%)" em Relatórios › Acompanhamento; `PaginaRelatoriosEbd.spec` (2 dos 7 casos); manual T1 |
| RNF 43.1: data e hora do aceite na lista de Usuários; só a versão aparecia, data em tooltip | Código | Entrega A: tag e "em dd/mm/aaaa hh:mm" na coluna Termo; `termoUsuario.spec` (4), `PaginaUsuariosLista.spec` (1 dos 6 casos); manual T2 |
| RNF 42.1 / CSU01 FA2 / CSU22 FA2: "informa que o aceite é obrigatório"; o botão só ficava desabilitado | Código | Entrega A: aviso sob a caixa no Cadastro Inicial e no Primeiro Acesso; `TermoUsoSigilo.spec` (+2), `PaginaCadastroInicial.spec` (+1), `PaginaPrimeiroAcesso.spec` (3 dos 4 casos), E2E-01; manual T3 |
| RNF 4.3: validação de Meus Dados; e-mail inválido era gravado e UF com três letras dava 500 | Código | Entrega A: 400 `ValidationProblemDetails` por campo, e-mail vazio como nulo (depois, com a regra do e-mail da pessoa, o vazio passou a manter o e-mail da conta), validação prévia na tela; `RF4_MeusDadosTests` (4 dos 8 casos), `PaginaMeusDados.spec` (5 dos 7 casos); manual T4 |
| CSU11 FA2 / RNF 33.7: "Marcar como Não realizada" oferecida com presenças; a API recusava depois da confirmação | Código | Entrega A: opção só em aula Em aberto sem presenças; `PaginaAulasTurma.spec`; manual T5 |
| RF29 / CSU12 FA1: a tela dizia "Remover matrícula"; o requisito é inativar com data de saída | Código | Entrega A: rótulos, confirmação e ícone "Inativar matrícula"; `PaginaMatriculasTurma.spec`; manual T6 |
| RF21: função "Professor, Auxiliar"; a API aceitava qualquer texto e os Dropdowns eram editáveis | Código | Entrega B: `Dominio/Regras/FuncoesAtribuicao`, `[FuncaoAtribuicao]` nos DTOs (400 em `errors.Funcao`), Dropdowns fechados; `RF21_FuncaoAtribuicaoTests` (4), `PaginaAtribuicoesDepartamento.spec` (+2); manual T7 |
| CSU12 FA1 / RNF 34.3: o Professor da turma recebia 403 ao abrir o histórico da matrícula recém-inativada (visto no manual T6) | Código | Entrega B: o guarda de pessoa aceita matrícula ativa ou inativa em turma com atribuição ativa (histórico, pessoa reduzida, parentescos); `RF34_PresencasPessoaTests` (+2), `RF11_PessoaAcessoTests` (+1); manual T8 |
| CSU15: "percentual sobre os registros efetivos"; o percentual por aula dividia pelo total de alunos ativos hoje, e uma matrícula nova rebaixava aulas já consolidadas e o gráfico | Código | Entrega C: denominador = registros da própria aula (`RelatorioEbdServico`), rota e DTO inalterados; `RF35_RelatorioTests` (+2); manual T9 e T10 |
| `Pessoa.Email` e `Usuario.Email` independentes: criar a conta não gravava o e-mail na pessoa, Pessoas e Meus Dados aceitavam o e-mail da conta de outra pessoa e a importação só comparava com pessoas; o texto não tinha a regra | Texto (acréscimo) e código | Corretiva G2 (03/11/2026): RNFs 7.6, 8.4 e 13.5 no .docx em 03/11; `Aplicacao/Regras/EmailDaPessoa`, criação da conta grava o cadastro no mesmo `SaveChanges`, campo bloqueado em Pessoas e Meus Dados; `RF7_RF8_EmailPessoaTests` (4), `RF13_UsuarioTests` (+3), `RF4_MeusDadosTests` (+1), `RF41_ImportacaoTests` (+1); manual G2 T1 a T5 |
| RF14: "o e-mail não é alterado após a criação"; o Administrador precisa corrigir o e-mail de acesso de uma conta | Texto e código (decisão do autor, 03/11/2026) | RF14 reescrito no .docx em 03/11 ("Permite alterar o perfil, a situação (ativo/inativo) e o e-mail de acesso de um usuário; a senha só é redefinida por convite (RF15)."); `PATCH /api/usuarios/{id}` aceita `Email` com a recusa cruzada e a global, iguala o cadastro e invalida o convite pendente; `RF13_UsuarioTests` (+3 de RF14); `PaginaUsuariosLista.spec` (+1); manual G2 T6 |
| CSU16 FA2 / RF9: inativar a pessoa encerrava matrículas e atribuições, mas a conta de acesso continuava ativa e a pessoa inativa ainda entrava no sistema | Texto (acréscimo) e código (decisão do autor, 04/11/2026) | Corretiva G5: RNF 9.3 e CSU16 FA2, passo 2, no .docx em 05/11/2026 (inativar a pessoa inativa também a conta de acesso, se houver, e descarta o convite pendente; reativar a pessoa não reativa a conta; não se inativa o próprio cadastro nem a pessoa do único administrador ativo); `PessoaServico.AtualizarAsync` inativa a conta e descarta o convite na mesma gravação, recusa o próprio cadastro e a pessoa do último Admin ativo (400); `RF9_InativarPessoaContaTests` (4 dos 7 casos), `PaginaPessoasLista.spec` (1 dos 5 casos), E2E-09; manual G5 (`RF9-*.png`, 9). **Atendida** |
| RF14: só as operações de turma conferiam se a conta continuava ativa; nas demais rotas uma sessão aberta seguia válida até o token expirar | Texto (acréscimo) e código (decisão do autor, 04/11/2026) | Corretiva G5: RNF 14.4 no .docx em 05/11/2026 ("A inativação da conta bloqueia o acesso imediatamente, mesmo com sessão aberta: toda requisição autenticada de uma conta inativa é recusada e a sessão é encerrada."); `Aplicacao/Seguranca/ContaAtivaMiddleware` confere a conta em toda requisição autenticada a endpoint não público (401 e cookie apagado), rotas públicas abertas; `RF9_InativarPessoaContaTests.ContaInativadaComTokenValido_Recebe401EmRotaAutenticada`, `ContaInativada_RotaPublicaContinuaRespondendo`; manual G5 (`RNF-14.4-sessao-encerrada.png`). **Atendida** |
| 4.8: o `SameSite=None` era justificado por cliente e API em origens distintas; na implantação os dois estão no mesmo domínio, atrás do proxy reverso | Texto (conferência final de 05/11/2026) | .docx em 07/11/2026 (o `None` permite publicar em origens distintas; na implantação adotada, mesmo domínio atrás de um proxy reverso, com as duas medidas contra CSRF valendo; Lax ou Strict em versão futura); `RF2_OrigemTests` (8), `RF2_ProxyReversoTests` (2) |
| RNF 40.5, CSU22 passo 5, CSU23 precondição e CSU20 passo 5: o texto exigia o aceite do termo em toda ativação; desde a Entrega G a redefinição de acesso de conta com aceite da versão vigente não pede nem grava novo aceite | Texto (conferência final de 05/11/2026) | .docx em 07/11/2026: RNF 40.5 com o caso da redefinição de acesso, CSU22 Fluxo Alternativo 3 "Conta com aceite vigente", precondição do CSU23 e passo 5 do CSU20; `RF42_TermoTests.PrimeiroAcesso_ContaComAceiteVigente_ValidacaoInformaEAtivaSemAceiteSemDuplicar`, `PrimeiroAcesso_ContaComAceiteVigente_VersaoEnviadaNaoDuplica`; `PaginaPrimeiroAcesso.spec` (conta com aceite vigente) |
| 4.10: a manutenibilidade era declarada "sem medição formal"; o código é acompanhado pela análise estática no SonarCloud (seção 8) | Texto (acréscimo) | .docx em 07/11/2026 ("acompanhada por análise estática do código no SonarCloud, sem avaliação na escala da norma"); a frase correspondente da 5.1 fica para o TCC II |
| Regras do sistema sem RNF: busca e filtro pela situação da matrícula na lista de alunos; formato do e-mail e do CEP na validação; CSV e impressão do Resumo do dia | Texto (acréscimo) | .docx em 07/11/2026: RNF 28.4 e CSU12 passo 2 (`PaginaMatriculasTurma.spec`, matrículas ativas por padrão, busca e situação); RNFs 4.3, 7.3 e 8.3 com o formato do e-mail e do CEP (`RF4_MeusDadosTests`, CEP com ou sem hífen; `cep.spec`); RNF 38.5 (botões de exportação comuns aos relatórios, `BotoesExportacao.spec`) |
| RF36: a descrição não dizia como o painel calcula a frequência e as faltas seguidas nem quais alunos lista | Texto (acréscimo) | .docx em 07/11/2026, lote 3 (percentual sobre as aulas Consolidadas com registro de chamada; faltas seguidas contadas da aula Consolidada mais recente até a última presença; só matrícula ativa; lista só atenção ou crítica), o mesmo que a tela explica desde a G5; `RF35_RelatorioTests.Acompanhamento_SoConsolidadas_EListaPendentes`; `PaginaRelatoriosEbd.spec` (regra com os padrões e com os valores digitados) |
| RF14: o perfil vai dentro do token, e a troca de perfil só valia no próximo login; um Administrador rebaixado mantinha as rotas de Administrador até o token vencer | Texto (acréscimo) e código (decisão do autor, 06/11/2026) | Corretiva G6: RNF 14.5 no .docx em 07/11/2026 ("A alteração do perfil de uma conta encerra as sessões abertas dessa conta; o novo perfil vale a partir do próximo acesso."); o `ContaAtivaMiddleware` compara o perfil do token com o da conta (401 e cookie apagado); `RF14_PerfilAlteradoTests` (3); manual G6 (`RNF-14.5-*.png`, 2). **Atendida** |
| RF9 / RNF 9.3: com a pessoa inativa, a conta podia ser criada ou reativada, uma atribuição criada ou reativada e a matrícula feita pela API | Texto (acréscimo) e código (decisão do autor, 06 e 07/11/2026) | Corretiva G6: RNF 9.4 no .docx em 07/11/2026 ("Enquanto a pessoa estiver inativa, ela não recebe conta de acesso nem função…"); 400 com "Esta pessoa está inativa. Reative o cadastro em Pessoas antes." nas cinco operações (`Aplicacao/Regras/PessoaInativa`); `RF9_PessoaInativaSemAcessoTests` (5); manual G6 (`RNF-9.4-*.png`, 6). **Atendida** |
| RF3: o Painel só considerava as turmas de tipo "EBD" (texto livre, RF17); uma turma de outro tipo ficava fora dos números da gestão e do painel do professor | Código (decisão do autor, 06/11/2026) | Corretiva G6: o Painel da gestão e o do professor consideram todas as turmas ativas, e o cartão "Minhas turmas" usa a mesma base da lista; texto do RF3 inalterado; manual G6 (`RF3-painel-gestao-turmas-ativas.png`, `RF3-painel-turma-tipo-jovens.png`, `RF3-painel-professor-tipo-jovens.png`, `RF3-painel-professor-turma-desativada.png`) |
| RNF 26.1: o texto dizia "restrito a usuários autenticados"; a listagem de matérias exige perfil administrativo ou atribuição ativa na turma | Texto (revisão final de 06/11/2026) | .docx em 08/11/2026 (lote 4), com a redação das RNFs 24.1 e 25.1; `RF26_ListarMateriasTests` (3, 08/11/2026: gestão lista as matérias de qualquer turma da igreja; Professor com atribuição ativa lista as da turma; Professor sem atribuição e conta de perfil Usuário com atribuição recebem 403). A rota usa `GarantirAcessoDepartamentoAsync`, a mesma verificação da listagem de aulas e das pessoas disponíveis |
| Fuso e dia civil: o texto não dizia em que dia as datas das aulas e os períodos dos relatórios são considerados ("cuja data já tenha ocorrido") | Texto (acréscimo; revisão final de 06/11/2026) | .docx em 08/11/2026 (lote 4): RNF 35.6 (dias civis no fuso configurado na instalação; período com o dia inicial e o final inteiros; aula Em aberto pendente a partir do dia seguinte) e RNF 31.3 com referência a ela; `RF35_FusoHorarioTests` (5: `RelogioIgreja_DiaLocalEmInstantesUtc_EHojeAs21hLocais`, `RelogioIgreja_DataCivil_DataSemFusoEInstanteComFuso`, `FrequenciaTurma_MatriculaAs23hLocaisDoDiaD_EntraComFimD`, `AulaDeHoje_As21hLocais_NaoEhPendente`, `AulaDeOntem_EhPendente`); `situacaoAula.spec` (dia local no navegador); o E2E-04 encontrou o defeito do dia civil às 21h locais (Etapa 7.2) |
| CSU01 FA1: "exibe as mensagens de validação junto aos campos"; no Cadastro Inicial, a validação da tela dava uma mensagem única abaixo do formulário (só os erros devolvidos pela API apareciam junto ao campo) | Código (decisão do autor, 08/11/2026) | A mensagem de cada campo obrigatório ausente ou inválido aparece junto ao campo, no padrão das demais telas (`usarFormularioDialogo`), com a linha "Corrija os campos destacados." acima do botão; texto da monografia e API inalterados; `PaginaCadastroInicial.spec` (+2); manual conferência 08/11 T1 a T3 |

Efeito na tabela da seção 2.1: CSU05 e CSU12 passaram de Parcial a Aprovado, e as lacunas de
CSU11, CSU18, CSU22 e CSU23 encolheram (seção 2.2). Efeito nas suítes: 170 → 191 xUnit (31
classes), 126 → 151 Vitest (31 arquivos), 18 Playwright inalterados; o SonarCloud manteve o
Quality Gate Passed nos dois projetos (run #9, 31/10/2026, cobertura do código novo do web 84,8 %).
Decisões do autor registradas para a banca (registro do projeto):
o percentual por aula continua filtrado por matrícula ativa (a saída de um aluno ainda altera as
aulas anteriores, como no geral e no por aluno); a lista fechada de funções não exigiu migration
(o valor antigo "Secretário" foi editado pela tela); nenhuma rota, DTO de resposta ou migration
mudou nas três entregas. A Corretiva G2 acrescentou as linhas do e-mail da pessoa e da conta e do e-mail de acesso no RF14, com os campos aditivos
`possuiConta` (Pessoas e Meus Dados) e `Email` (PATCH de usuário): 196 → 208 xUnit, 153 → 155 Vitest,
20 Playwright inalterados. A Corretiva G5 acrescentou as RNFs 9.3 e 14.4, sem mudar rota nem DTO:
211 → 217 xUnit (35 classes), 182 → 192 Vitest (38 arquivos), 20 → 25 Playwright (E2E-09, E2E-M4
e E2E-M5). As linhas da 4.8, da RNF 40.5, da 4.10, das regras sem RNF e do RF36 são textos da
conferência final de 05/11/2026, aplicados no .docx em 07/11/2026 (o RF36 no lote 3), sem mudança
de código. A Corretiva G6 (06 e 07/11/2026) acrescentou as RNFs 14.5 e 9.4, aplicadas no .docx
em 07/11/2026, e o Painel com todas as turmas ativas, sem mudar rota nem DTO: 221 → 230 xUnit
(38 classes), com 192 Vitest e 25 Playwright inalterados. As linhas da RNF 26.1 e do fuso e dia civil vêm do lote 4 de
texto (08/11/2026); a da RNF 26.1 ganhou teste próprio no mesmo dia (`RF26_ListarMateriasTests`, 230 → 233
xUnit), sem mudança de código de produção. A conferência de 08/11/2026 acrescentou a última linha
(CSU01 FA1, com a qual o CSU01 passou a Aprovado) e os testes da primeira frase do FA2 do CSU12
(pessoa inativa fora das pessoas disponíveis, `RF28_DisponiveisTests`) e do encerramento das
matrículas ao inativar a pessoa (CSU16 FA2, `RF9_InativarPessoaContaTests`), sem mudar rota nem
DTO: 233 → 235 xUnit e 194 → 196 Vitest, com 25 Playwright inalterados. Os ajustes de interface de
14/11/2026 (Lote A, sem mudar rota, DTO nem banco) somaram 235 → 237 xUnit e 196 → 202 Vitest (40
arquivos), com 25 Playwright inalterados. O Lote B (Turmas EBD fora do menu do Professor e histórico
da aba Alunos recortado na turma, também sem mudar rota, DTO nem banco) somou 237 → 238 xUnit (40
classes, com o teste da listagem de turmas do Professor) e 202 → 205 Vitest, com 25 Playwright
inalterados. O Lote C (altura fixa dos cartões da chamada, blocos da própria conta nos Painéis da gestão e do
Professor e filtro de situação em Minhas Turmas, também sem mudar rota, DTO nem banco) somou
205 → 218 Vitest (42 arquivos), com 238 xUnit e 25 Playwright inalterados; o E2E-04 passou a medir
a altura do cartão da chamada. O Lote D (link de voltar pela tela de origem, cabeçalho padrão em
Minhas Turmas, subtítulos e fontes, sem mudar API, rota, DTO nem banco) somou 218 → 231 Vitest
(44 arquivos), com 238 xUnit e 25 Playwright inalterados; o E2E-05, o E2E-M1 e o E2E-M5 passaram a
conferir o voltar, os subtítulos e as fontes.

## 8. Análise estática (SonarCloud)

Os testes provam o comportamento executando o sistema; a análise estática lê o código sem
executá-lo e aponta padrões de defeito, de vulnerabilidade e de manutenção difícil. Uma não
substitui a outra: a monografia avalia Segurança e Confiabilidade por testes técnicos (5.1) e
acompanha a Manutenibilidade pela análise estática, sem avaliação na escala da norma (4.10, texto de
07/11/2026); os números desta seção entram no texto como evidência complementar.

**Como a análise roda.** Desde 23/10/2026, o workflow `.github/workflows/sonarcloud.yml` repete
num `ubuntu-24.04`, a cada push e pull request para a main, o build, os testes com cobertura e o
`vue-tsc -b`, e envia dois projetos ao SonarCloud (`dannkes1_tcc-koinoniahub_api` e
`dannkes1_tcc-koinoniahub_web`, organização `dannkes1`). A cobertura da API vem do
`coverlet.collector` 10.1.0 em formato OpenCover, com a contagem dos testes pelo `.trx`; a do
front, do lcov do Vitest. As Migrations ficam fora da análise da API: são código gerado pelo
`dotnet ef` que os testes nunca executam (SQLite com `EnsureCreated`), e com elas a cobertura
seria 28,3 % em vez de 77,0 % das linhas, sem que nenhuma linha de autoria mudasse. O job do
front roda com o fuso da igreja (`TZ=America/Porto_Velho`) e a API no UTC do runner, o que prova
a cada push a convenção "instante em UTC, dia no fuso da igreja". Foi a primeira execução das
suítes fora do Windows do autor: nenhum teste dependia da cultura, do fuso ou do disco local.

**Como ler os números.** A cobertura do SonarCloud combina linhas e condições (por isso a API fica
em 74,5 % com 77,0 % das linhas). No front, o Sonar conta com 0 % os arquivos que nenhum spec
importa, enquanto o resumo do Vitest só considera os arquivos carregados pelos testes (71,7 % das
linhas na primeira análise): o número oficial para o texto é o do SonarCloud. A nota de A a E de
cada qualidade segue o apontamento mais grave, não a quantidade; na organização (Standard
Experience) só os do tipo VULNERABILITY contam para Security e só os do tipo BUG para
Reliability. O Quality Gate (Sonar way) avalia o código novo desde a análise de referência:
nota A em Security, Reliability e Maintainability, cobertura mínima de 80 %, duplicação de no
máximo 3 % e todos os hotspots revisados. Um apontamento novo de manutenção que não derruba a
nota A não reprova o gate.

### 8.1 Primeira análise (run #1, commit `c482d3d`, 23/10/2026)

Os dois jobs verdes (API em 1min42s, Web em 1min16s); 170 xUnit e 126 Vitest (24 arquivos)
aprovados no Linux. Nenhum arquivo de código mudou nesta entrega.

| Métrica | API | Web |
| --- | --- | --- |
| Linhas de código | 6.742 (sem Migrations) | 13.627 |
| Quality Gate | não computado (primeira análise) | não computado (primeira análise) |
| Security | 3 (2 Blocker, 1 Medium) · **E** | 0 · **A** |
| Reliability | 12 (1 High, 11 Medium) · **C** | 85 (todas Medium) · **C** |
| Maintainability | 45 · **A** | 128 · **A** |
| Security Hotspots | 0 · **A** | 0 · **A** |
| Cobertura | **74,5 %** (linhas 77,0 %; condições 60,5 %; 4.422 linhas a cobrir, 1.018 descobertas) | **48,0 %** (linhas 41,1 %; condições 63,3 %; 2.542 a cobrir, 1.498 descobertas) |
| Duplicação | 3,0 % | 0,9 % |
| Testes importados | 170 (0 erros, 0 falhas) | não importados (só o lcov) |

Dois dos três apontamentos de Security da API estavam no `appsettings.E2E.json` versionado (senha
do PostgreSQL local de teste e chave JWT do ambiente E2E, valores descartáveis); o terceiro, em
`TokenServico.cs`. Na API, só 2 dos 12 apontamentos de Reliability eram BUG (S8949 e S8733); no
front, 12 dos 85 (os 72 S6853 de rótulo sem campo associado e o S6845 são CODE_SMELL e não entram
na nota). A segunda análise (commit `1d380b4`, só documentação) computou o Quality Gate **OK** nos
dois projetos, com os demais números iguais. Os apontamentos de Security e Reliability foram
agrupados por regra em 23/10/2026 e triados pelo autor: corrigir, aceitar com justificativa ou
adiar.

### 8.2 Correção dos apontamentos (run #3, commit `1043a5d`, 24/10/2026)

**O que mudou.** API (Reliability): `Data` obrigatória no cadastro e na edição de aula (sem o
campo, a aula era gravada com 0001-01-01); ids de aula, matéria, matrícula e usuário com
`[Range(1, …)]` (id ausente passa a dizer qual campo falta); item da chamada sem `presente` → 400
sem gravar nada do lote (antes virava ausência, contra o registro explícito da RNF 32.6);
`await app.RunAsync()`; `AsSingleQuery()` na consulta de uma pessoa. Requisição malformada passa a
receber o 400 `ValidationProblemDetails` padrão (`errors[campo]`); para dados válidos nada muda.
Front (Reliability e acessibilidade): 72 rótulos ligados aos campos em 12 telas (17 campos não
tinham nome acessível nenhum); Cadastro Inicial com rótulos visíveis; `aria-label` no arquivo da
importação; logout em segundo plano com `void`; Meus Dados com o perfil administrativo da store.
Maintainability sem mudança de comportamento: 8 apontamentos na API e 20 no front, mais blocos de
CSS que não casavam com nada (seletores do PrimeVue 3). Nenhuma regra da monografia nem rota mudou.

| Métrica | API: antes → depois | Web: antes → depois |
| --- | --- | --- |
| Linhas de código | 6.742 → 6.750 | 13.627 → 13.774 |
| Apontamentos (total) | 60 → 41 (19 fechados); após a triagem: **7 abertos**, 19 aceitos, 15 falsos positivos | 212 → 106 (109 fechados); após a triagem: **90 abertos**, 16 aceitos |
| Security | 3 (E) → 0 abertos, 3 aceitos · **A** | 0 · **A** |
| Reliability | 12 (C) → 1 aceito (S8949) · **A** | 85 (C) → 1 aceito (S6845) · **A** |
| Maintainability | 45 → 37 · **A** (abertos: 7 × S3776) | 131 → 106 · **A** (abertos: S9423 ×88, S3776, S3358) |
| Security Hotspots | 0 | 0 |
| Cobertura | 74,5 % → **74,5 %** | 48,0 % → **46,3 %** (a cobrir 2.542 → 2.709) |
| Cobertura do código novo | 76,92 % em 18 linhas | 82,35 % em 27 linhas |
| Duplicação | 3,0 % | 0,9 % |
| Testes importados | 170 → 174 | — |
| Quality Gate | **FAILED** (cobertura do código novo < 80 %) | **PASSED** |

**Quality Gate da API.** Das 18 linhas novas, 5 ficaram sem cobertura (os quatro `BadRequest` do
período invertido em `RelatoriosController` e o `catch` interno de `RelogioIgreja.ResolverFuso`),
mais a condição da chave JWT ausente em `Program.cs`. Fechado no mesmo dia com
`RF35_RelatorioTests.Relatorios_PeriodoInvertido_Retorna400` (`[Theory]`, um caso por relatório de
período): `dotnet test` = 178 e o OpenCover local com as quatro linhas visitadas, código novo em
24 de 26 (92,3 %). Ficam sem cobertura, por decisão, o `catch` do `RelogioIgreja` (inalcançável
com ICU e tzdata) e a condição da chave JWT (exigiria subir um host sem a chave). A queda da
cobertura do web (48,0 % → 46,3 %) é efeito dos templates novos: os rótulos acrescentados em
páginas sem spec entram como linhas a cobrir sem teste; nenhuma linha antes coberta deixou de ser.

**Aceitos com justificativa (decisão do autor, 23/10/2026, marcados na interface em 24/10):**
S6418 e S2068 (`appsettings.E2E.json`: configuração do ambiente de teste com valores descartáveis;
os reais nunca são versionados); S6781 (`TokenServico`: chave lida do `IConfiguration`, sem
literal no código); S6845 (`TermoUsoSigilo.vue`: `tabindex="0"` na região rolável do termo, WCAG
2.1.1); S8949 (`RespostaAutorizacaoHandler`: `WriteAsJsonAsync` já usa o `RequestAborted`); S8733
(`AsSingleQuery` registrado no código); S9129 ×8 (SQL idêntico, conferido com `ToQueryString`);
ASP0025; S112; CA1861 ×3 (arrays de `Assert` em teste); S127 (leitor CSV da RFC 4180); S6960
(`PessoasController`, 133 linhas); S9423 ×10 (`@media print`: só `!important` vence o tamanho
inline do Chart.js); S7924 (`BarraTopo`: contraste real 9,69:1); S6564 ×2; S7750 (`findLast`
exige ES2023); S6819 (`LinhaChamada`: a linha inteira é o alvo de toque, `role=button` com
teclado e `aria-pressed`). CA1862 ×15 como **falso positivo**: a comparação está dentro de
consulta `IQueryable` traduzida para `lower(coluna) = @p`, e o `string.Equals` com
`StringComparison` sugerido não é traduzido pelo EF Core 10. Abertos como trabalho futuro:
S3776 (complexidade cognitiva: 7 métodos na API e 1 no front), S3358 (ternário aninhado) e os
S9423 de `style.css` e `LayoutPrincipal.vue`.

**Validação.** `dotnet build` com 0 avisos; `dotnet test` = 174 (depois 178); `vue-tsc -b` limpo;
`npm run test` = 131 (26 arquivos); `npm run build` ok; `npm run test:e2e` = 18, com o E2E-01
conferindo o rótulo do Cadastro Inicial e, no celular, a ausência de rolagem lateral. CSS
conferido no navegador: Painel, Aulas da turma, Pessoas e Usuários a 1366×768 e 360×640, antes e
depois, com **0 pixel diferente** nos 8 prints e os estilos calculados idênticos (salvo a transição
dos links do menu, declarada por propriedade). Testes manuais M1 a M8 ✔, executados pelo autor em
24/10/2026 (`RF1-cadastro-inicial-labels.png`, `RF1-cadastro-inicial-labels-360.png`,
`RNF-30.2-400-aula-sem-data.png`). `npm audit` em 24/10/2026: 15 vulnerabilidades (1 low, 5
moderate, 9 high) nas cadeias de vite, vitest e playwright e nos pacotes `axios` e `vue` (por
`@vue/server-renderer`, que a SPA não usa); tratadas em 05/11/2026 (seção 8.5).

### 8.3 Código novo das entregas de aderência (runs #8 e #9, 31/10/2026)

As Entregas A a C da aderência (seção 7) chegaram ao SonarCloud no run #8 (191 xUnit, 141 Vitest,
18 Playwright): API com Quality Gate Passed e cobertura geral 77,8 %; Web com Quality Gate
**Failed** por uma condição, cobertura do código novo 73,5 % sobre 80 linhas, e o aviso "There
are problems with file encoding in the source code". A conferência dos 136 arquivos de `web/`
rastreados mostrou nenhum fora de UTF-8, sem BOM e com LF; os únicos arquivos sob `sonar.sources`
que não são texto eram as duas imagens de `src/assets`, que o scanner tentava ler, e
`src/assets/**` entrou nas exclusões. As linhas novas descobertas estavam em páginas sem spec
(`PaginaMeusDados.vue`, `PaginaUsuariosLista.vue`, `PaginaPrimeiroAcesso.vue` e os `v-model` do
Cadastro Inicial); a Entrega D acrescentou só specs: `PaginaMeusDados.spec` (5),
`PaginaUsuariosLista.spec` (1), `PaginaPrimeiroAcesso.spec` (3) e `PaginaCadastroInicial.spec`
(+1), sem mudar comportamento (`npm run test` = 151 casos, 31 arquivos).

**Resultado (run #9, 31/10/2026).** Web: Quality Gate **Passed**, cobertura do código novo
84,8 % sobre 89 linhas, 0 issues novas e nenhum aviso de análise (o aviso de encoding desapareceu
com as imagens fora da análise, o que confirma o diagnóstico). API: Quality Gate **Passed**. A
medição local (62 de 62 linhas executáveis novas cobertas, pelo lcov cruzado com o `git diff`) e a
do Sonar (84,8 %) diferem porque o Sonar conta também linhas de template dos `.vue`, que o lcov
não lista. Lição registrada: uma página sem spec conta inteira como a cobrir, então toda página
alterada precisa de spec na mesma entrega.

### 8.4 Código novo das corretivas G2 a G5 (05/11/2026)

As corretivas G2 a G5 (03 a 05/11/2026) passaram por dois Quality Gates reprovados, um em cada
projeto, ambos resolvidos. Web: reprovado na análise da G4b (commit `8c81859`, 04/11/2026) pela
duplicação do código novo (detalhe abaixo); aprovado de novo na análise da G5 (commit `5244d89`).
API: reprovada nessa mesma análise por um único BUG no código novo: `ContaAtivaMiddleware`
escrevia a resposta 401 sem repassar o token de cancelamento da requisição. A correção (commit
`a169315`) passa `contexto.RequestAborted` à escrita da resposta e à consulta da conta, com
`dotnet test` = 217 e build com 0 avisos; na análise desse commit (05/11/2026) os dois projetos
passaram.

| Métrica | API | Web |
| --- | --- | --- |
| Quality Gate | **Passed** | **Passed** |
| Linhas de código | 7.013 | 14.563 |
| Security · Reliability · Maintainability | **A** · **A** · **A** (0 vulnerabilidades, 0 bugs) | **A** · **A** · **A** (0 vulnerabilidades, 0 bugs) |
| Security Hotspots | 0 | 0 |
| Cobertura total | **80,7 %** | **65,5 %** |
| Cobertura do código novo | 90,3 % sobre 212 linhas | 89,2 % sobre 376 linhas |
| Duplicação total | 2,4 % | 0,8 % |
| Duplicação do código novo | 2,4 % | 0,1 % |
| Testes importados | 217 | não importados (só o lcov) |

**Duplicação do Web.** Antes do composable, o gate do Web acusava 5,36 % de linhas duplicadas no
código novo (226 linhas em 25 blocos, todas em páginas: o mesmo bloco de erro de diálogo repetido
em sete telas). A consulta por arquivo mostrou que os specs já estavam declarados como testes e
fora da conta; o bloco passou a `aplicacao/composables/usarFormularioDialogo.ts`, sem mudar
comportamento (os specs das nove telas migradas passaram sem alteração), e a duplicação do código
novo caiu para 0,1 %, abaixo do limite de 3 %.

**Cobertura.** Desde a análise de 01/11/2026 (depois do run #9), a cobertura total subiu de
77,8 % para 80,7 % na API e de 54,9 % para 65,5 % no Web. No código novo das corretivas, a API tem 8 apontamentos de manutenção
(CODE_SMELL), sem efeito na nota A, e o Web nenhum.

### 8.5 Dependências do cliente (`npm audit`, 05/11/2026)

O `npm audit` do front, que em 24/10/2026 apontava 15 vulnerabilidades (seção 8.2), apontava 20 em
05/11/2026: 9 em dependências de produção e 11 só na cadeia de desenvolvimento. As de produção
estavam no axios e nas suas transitivas follow-redirects e form-data, no vue (por
`@vue/server-renderer`) e em postcss, nanoid, source-map-js e yaml, ferramentas de build que o vue e
a vue-router declaram como dependência. Cada advisory foi conferido no código instalado e no bundle
publicado (`web/dist`): nenhuma atingia a SPA no navegador. O adapter http do axios (proxy,
redirecionamentos, HTTP/2, multipart do Node) não entra no bundle; o adapter fetch não é
selecionado, porque o XHR vem antes; o sistema não usa a renderização no servidor do Vue; e as
ferramentas de build não chegam ao bundle. Restavam gadgets de prototype pollution do axios, que
exigiriam poluição prévia de `Object.prototype`, sem vetor no sistema.

**Atualização dentro da mesma versão maior.** `npm update`, sem alterar o `package.json`: axios
1.13.6 → 1.21.0, vue 3.5.29 → 3.5.45, follow-redirects 1.15.11 → 1.16.2, form-data 4.0.5 → 4.0.6,
vue-router 5.0.3 → 5.4.0, vite 7.3.1 → 7.3.7, vitest 5.0.2 → 5.1.0 e @playwright/test 1.63.0 →
1.65.0, com o navegador correspondente instalado. Resultado: `npm audit --omit=dev` = **0
vulnerabilidades**, ou seja, as dependências de produção do cliente ficaram sem vulnerabilidades
conhecidas. Suíte completa depois da atualização: 221 xUnit, 192 Vitest, `vue-tsc -b` limpo, build
ok e 25 Playwright. Nem o build nem o servidor de desenvolvimento emitiram aviso novo.

**Restantes, só de desenvolvimento.** São 5 moderadas, todas na cadeia do `@vue/test-utils` 2.5.1:
js-beautify 2.0.3, editorconfig 3.0.2, glob 13.0.6 (GHSA-3g3m-2fjr-6pw4) e minimatch 10.2.6
(GHSA-g3hv-75wg-m249). Não há correção publicada dentro da versão maior: a 2.5.1 é a versão mais
recente do `@vue/test-utils`, e glob e minimatch só foram corrigidos nas versões maiores 14 e 11,
que essa cadeia não aceita. O `npm audit fix --force` proporia rebaixar o `@vue/test-utils` para
2.4.11. Ficam aceitas sem `overrides`: rodam só nos testes do Vitest, local e no CI, e não entram
no bundle publicado.

**Ambiente.** No computador do autor (Node 22.17.0), o npm avisa que o jsdom 30.1.3 (testes) e o
plugin de rotas da vue-router 5.4 pedem Node mais novo (22.22.2 e 22.18). As suítes passaram mesmo
assim. O CI usa Node 24, e a imagem de build do front, `node:22` atual.

**Atualização do Vite (17/12/2026).** O aviso GHSA-p4f5-76q4-ffq7 (CVE-2026-140097), de 10/11/2026, trata do
servidor de desenvolvimento do Vite: quando exposto na rede, ele permite execução remota de código. A versão 7.3.8,
que corrige a falha, saiu em 09/11/2026. O aviso só entrou na base que o `npm audit` consulta em 16/12/2026. Depois
do registro de 05/11/2026, o `npm audit` do front passou a apontar 1 vulnerabilidade crítica, no Vite 7.3.7.

O projeto não expõe o servidor de desenvolvimento: o script `dev` roda `vite` sem `--host`, e o `vite.config.ts` não
define `server.host`. O site publicado não roda o Vite, só o resultado do build, servido pelo Caddy.

Mesmo assim, o Vite foi atualizado para a 7.3.8, com o piso do `package.json` em `^7.3.8`. Mudaram só o
`package.json` e o `package-lock.json`. Suíte completa depois da atualização: `vue-tsc -b` limpo, 481 Vitest em 60
arquivos, build ok e 31 Playwright (12 `chromium` + 19 `mobile`).

Resultado:
- `npm audit --omit=dev` = **0 vulnerabilidades**
- `npm audit` = 5 moderadas, as mesmas da cadeia do `@vue/test-utils` (glob e minimatch) descritas acima, agora com
  avisos novos para esses mesmos pacotes e ainda sem correção na versão maior aceita.

**Verificação com o Trivy (17/12/2026).** O Trivy 0.77.0 verificou as dependências, a configuração dos Dockerfiles e
a presença de segredos no repositório.
- **Dependências:** depois da atualização do Vite, nenhuma vulnerabilidade no `package-lock.json` do front. Na API, o
  Trivy apontou o `Microsoft.Bcl.Cryptography` 10.0.2 numa pasta de build antiga, de 11/12/2026. A restauração atual
  usa a 10.0.16, já corrigida, e o `dotnet list package --vulnerable --include-transitive` não aponta pacote
  vulnerável na API nem nos testes.
- **Configuração:** a imagem final do front (`caddy:2`) roda como root, e os dois Dockerfiles não têm `HEALTHCHECK`.
  Os dois pontos ficam para depois da banca.
- **Segredos:** nenhum em arquivo versionado. Os tokens de sessão das contas de teste do E2E ficam numa pasta excluída
  pelo `.gitignore`.
- **Limite:** as imagens base (`caddy:2` e `mcr.microsoft.com/dotnet/aspnet:10.0`) e o `docker-compose.prod.yml` não
  foram verificados.

**Imagens do Docker (18/12/2026).** Os dois pontos de configuração foram resolvidos, e as imagens construídas foram
verificadas com o `trivy image` (base de dados do Trivy de 18/12/2026).
- **`HEALTHCHECK`:** a imagem da API consulta `/api/saude`, e a do front consulta a administração local do Caddy, sem
  depender do domínio. No ensaio local com o `docker-compose.prod.yml`, os três serviços ficaram `healthy`.
- **Caddy sem root:** a imagem do front roda com o usuário `caddy` (UID 1000). As portas 80 e 443 abrem sem root
  porque o Docker libera as portas baixas dentro do contêiner. Num servidor que já subiu como root, os volumes do
  Caddy precisam de uma troca de dono, uma vez. O passo e a volta atrás estão em `deploy/README.md`, e os dois foram
  ensaiados no Docker local, com o site de volta em HTTPS e o mesmo certificado.
- **Configuração:** o `trivy config` não aponta falha nos dois Dockerfiles.
- **Sistema da imagem do front (Alpine 3.24.4):** a `caddy:2` publicada, de 05/11/2026, é a mais recente do Docker
  Hub, e o Trivy apontava 43 falhas (13 ALTA, 17 MÉDIA, 13 BAIXA), todas com versão corrigida no Alpine (busybox,
  OpenSSL e zlib). Com a atualização dos pacotes no build (`apk upgrade`), 0. O roteiro de publicação usa
  `build --pull`, para cada publicação partir da base do dia.
- **Binário do Caddy:** 19 (11 ALTA, 7 MÉDIA, 1 sem classificação), nenhuma CRÍTICA. Dezesseis têm correção na
  biblioteca padrão do Go e em bibliotecas usadas pelo Caddy, e três não têm. A correção depende de nova versão do
  Caddy.
- **Imagem da API (Ubuntu 24.04, `aspnet:10.0` de 17/12/2026):** 70 no sistema (63 MÉDIA, 7 BAIXA), nenhuma ALTA ou
  CRÍTICA, 12 com correção publicada e 58 sem. Nenhuma nas bibliotecas .NET da aplicação e do runtime 10.0.16.
- **Limite:** o `docker-compose.prod.yml` continua sem verificação do Trivy.

### 8.6 Análise de 07/11/2026 (Corretiva G6 e regra S9383)

Na análise do commit `3a1a599` (07/11/2026, Corretiva G6), o Quality Gate do Web reprovou por
Reliability C no código novo, com um único BUG: a regra `typescript:S9383` ("Promises should not
be left unhandled") no `router.push("/")` de `PaginaTermo.vue`, linha 83. A regra passou a ser
aplicada nessa análise: o histórico do projeto tem 0 bugs até 06/11/2026 e 27 em 07/11/2026,
todos da S9383, em linhas escritas de agosto a novembro. A causa não foi a atualização da
vue-router (seção 8.5): o `router.push` já devolvia `Promise` na 5.0.3, e as análises de 06/11,
já com a 5.4.0, não tinham nenhum bug. Só a linha 83, de 03/11/2026, estava no período do código
novo; as outras 26 estavam em código antigo, que não entra no gate.

As 27 foram corrigidas no mesmo dia (commit `916b2ce`): 21 `router.push` e 6 chamadas de carga
(sair do sistema, recarregar as atribuições e as quatro buscas dos relatórios), todas em funções
síncronas, receberam `void`, o mesmo padrão que o código já usava para promessas não aguardadas.
Nenhum comportamento mudou. Na análise seguinte (commit `bbcb85a`, 07/11/2026), os dois Quality
Gates passaram e nenhum apontamento da S9383 ficou aberto.

| Métrica | API | Web |
| --- | --- | --- |
| Quality Gate | **Passed** | **Passed** |
| Linhas de código | 7.064 | 14.567 |
| Security · Reliability · Maintainability | **A** · **A** · **A** (0 vulnerabilidades, 0 bugs) | **A** · **A** · **A** (0 vulnerabilidades, 0 bugs) |
| Security Hotspots | 0 | 0 |
| Cobertura total | **82,4 %** | 65,5 % |
| Cobertura do código novo | **91,6 %** sobre 249 linhas | **85,7 %** sobre 408 linhas |
| Duplicação total | 2,4 % | 0,8 % |
| Duplicação do código novo | **1,9 %** sobre 2.516 linhas | **0,13 %** sobre 4,5 mil linhas |
| Apontamentos novos | — | 0 |
| Testes importados | 230 | não importados (só o lcov) |

Suítes nessa data: 230 xUnit, 194 Vitest (39 arquivos), `vue-tsc -b` limpo, build ok e 25
Playwright. A cobertura total da API subiu de 80,7 % (seção 8.4) para 82,4 % com os testes da
G6. O código novo é contado desde a versão de referência de 23/10/2026. Prints: `SONAR-api-07-11.png`
(visão geral da API) e `SONAR-web-07-11.png` (código novo do Web).

### 8.7 Prints (`docs/evidencias/`, prefixo `SONAR-`)

- Primeira análise (17): `SONAR-actions-verde.png`, `SONAR-api-log.png`, `SONAR-api-log-testes.png`,
  `SONAR-api-overview.png`, `-reliability.png`, `-maintainability.png`, `-hotspots.png`,
  `SONAR-api-coverage.png`, `SONAR-api-testes.png`, `SONAR-api-sem-migrations.png`,
  `SONAR-web-log.png`, `SONAR-web-log-testes.png`, `SONAR-web-overview.png`, `-reliability.png`,
  `-maintainability.png`, `-hotspots.png`, `SONAR-web-coverage.png`.
- Correção (12): `SONAR-correcao-actions-verde.png`, `SONAR-correcao-api-overview.png`,
  `-summary.png`, `-reliability.png`, `-maintainability.png`, `-issues-abertas.png`,
  `SONAR-correcao-web-overview.png`, `-summary.png`, `-reliability.png`, `-maintainability.png`,
  `-issues-abertas.png`; `SONAR-correcao-api-quality-gate.png`.
- Aderência (2): `SONAR-aderencia-web-quality-gate.png`, `SONAR-aderencia-api-quality-gate.png`.
- Análise de 07/11/2026 (2): `SONAR-api-07-11.png`, `SONAR-web-07-11.png`.

### 8.8 Leitura para o texto do TCC

- Security, Reliability e Maintainability do SonarCloud conversam com Segurança, Confiabilidade e
  Manutenibilidade da ISO/IEC 25010 (seção 4.10), mas a nota vem do apontamento mais grave, não
  é uma medição na escala da norma.
- Excluir as Migrations não maquia o número: é código gerado que os testes não executam por
  desenho, e a decisão está registrada com os dois valores (28,3 % e 77,0 %).
- Um apontamento não é automaticamente um defeito. Há três destinos, todos registrados: corrigido
  (ex.: `Data` obrigatória), aceito com justificativa (ex.: S8949) ou falso positivo (CA1862, cuja
  sugestão quebraria a tradução para SQL); a dívida mantida aberta (S3776) está em Trabalhos
  futuros.
- O CI num Linux com fuso UTC e cultura invariante prova, a cada push, que a regra de datas
  ("instante em UTC, dia no fuso da igreja") e o CSV não dependem do ambiente do autor.
- O perfil de regras do SonarCloud muda com o tempo: em 07/11/2026 uma regra passou a apontar 27
  linhas sem que o código tivesse mudado. O gate só reprovou pela linha que estava no código
  novo, e as 27 foram corrigidas no mesmo dia (seção 8.6).

### 8.9 Análise de 19/12/2026 (versão publicada)

Na análise do commit `daabcb2` (19/12/2026), a versão publicada no servidor, os dois Quality Gates passaram.

| Métrica | API | Web |
| --- | --- | --- |
| Quality Gate | **Passed** | **Passed** |
| Linhas de código | 7.594 | 17.348 |
| Security · Reliability · Maintainability | **A** · **A** · **A** (0 vulnerabilidades, 0 bugs) | **A** · **A** · **A** (0 vulnerabilidades, 0 bugs) |
| Security Hotspots | 0 | 0 |
| Cobertura total | **91,8 %** | **72,7 %** |
| Cobertura do código novo | 95,6 % sobre 790 linhas | 87,8 % sobre 1.811 linhas |
| Duplicação total | 2,6 % | 0,7 % |
| Duplicação do código novo | 0,8 % | 0,16 % |
| Apontamentos abertos | 18 | 21 |
| Testes importados | 336 | não importados (só o lcov) |

O código novo é contado desde a versão de referência de 23/10/2026. Os 39 apontamentos abertos são todos do tipo code
smell, sem efeito nas notas A. Na classificação por impacto do SonarCloud, 38 são de manutenibilidade e 1, o S8786, de
confiabilidade. Dezenove apareceram depois da análise de 07/11/2026 (seção 8.6): 3 na API e 16 no Web.

- **API (18):** S3776 ×7 (complexidade cognitiva, os mesmos métodos de relatórios, importação e pessoas mantidos como
  trabalho futuro), S6968, S1192 ×2, CA1862 ×5, CA1861 ×2 e CA1822. Os 3 posteriores a 07/11 são CA1861 e CA1822 em
  classes de teste e um S1192 (o texto "Critico" repetido em `RelatorioEbdServico`).
- **Web (21):** S3776 ×2, S3358 ×4, S4666 ×3, S7721 ×2, S4624, S8786, S6582 ×3, S1874 ×2, S7776 e S1135 ×2. Os 16
  posteriores a 07/11 estão no código de dezembro: navegação de volta (`origemNavegacao.ts`), filtros na URL, painéis,
  diálogos e o visual de 17/12 (seletores CSS repetidos em `style.css` e `BarraTopo.vue`).
- **Falso positivo:** os dois S1135 ("TODO") estão na palavra "todos" de dois comentários (`PaginaLogin.vue` e
  `MenuLateral.vue`), sem tarefa pendente.
- **Justificado:** o S8786 aponta a expressão `/\/+$/`, que tira a barra do fim do caminho em `origemNavegacao.ts`. Ela
  só recebe o caminho da navegação do próprio usuário, roda no navegador dele e não recebe entrada de terceiros.
- Os demais ficam como manutenção, sem defeito associado, junto com os S3776 já registrados como trabalho futuro.

A cobertura total subiu de 82,4 % para 91,8 % na API e de 65,5 % para 72,7 % no Web desde a seção 8.6.

## 9. Desempenho e publicação final (19/12/2026)

As RNFs de desempenho (2.4, 3.3, 6.3, 10.3, 20.3, 32.4, 34.2, 35.2, 36.2, 37.2 e 38.2) pedem que a operação termine
em até 3 segundos em condições normais de uso. A medição foi feita no servidor implantado, na versão publicada em
19/12/2026, com os dois scripts de `deploy/desempenho/` (como rodar e o que cada um mede no `README.md` da pasta).
Procedimento e prints em `docs/testes.md`, bloco "Publicação final no servidor e medição de desempenho".

### 9.1 Publicação

Versão `daabcb2`, depois de 72 commits desde a publicação anterior (`3c2542f`, 15/11/2026), sem migration nova. As
imagens novas trazem `HEALTHCHECK` na API e no Caddy, e o Caddy roda como `uid=1000`. Depois da publicação, db, api e
caddy ficaram `healthy`, o site respondeu `HTTP/2 200` com HSTS e as contagens das onze tabelas ficaram iguais às de
antes. Um reinício do servidor, para as atualizações de segurança, trouxe os três serviços de volta sozinhos como
`healthy`.

### 9.2 Operações uma a uma (`medir-desempenho.sh`)

19/12/2026, 22:47:48, da máquina do autor em rede residencial, 10 medidas por rota depois de 1 de aquecimento. Turma
Adolescentes, período de 20/09 a 19/12/2026 (os 90 dias que a tela abre), chamada da aula mais recente, resumo do dia
06/12/2026. Contas de exemplo de Admin, Professor e aluno. O Painel do Professor carregou 1 turma, e o do aluno, 2.

| RF | Operação | n | Mediana (s) | Máximo (s) | Não 200 |
| --- | --- | --- | --- | --- | --- |
| RF2 | Login (sessão nova a cada medida) | 10 | 0,234 | 0,247 | 0 |
| RF3 | Painel da gestão (`painel-gestao`) | 10 | 0,165 | 0,192 | 0 |
| RF3 | Painel do Professor (carga da tela) | 10 | 0,296 | 0,307 | 0 |
| RF3 | Painel do aluno (carga da tela) | 10 | 0,275 | 0,293 | 0 |
| RF6 | Minha frequência (aluno) | 10 | 0,124 | 0,136 | 0 |
| RF10 | Lista de pessoas | 10 | 0,188 | 0,202 | 0 |
| RF20 | Lista de turmas | 10 | 0,123 | 0,135 | 0 |
| RF20 | Turma | 10 | 0,125 | 0,139 | 0 |
| RF20 | Aulas da turma | 10 | 0,166 | 0,178 | 0 |
| RF20 | Alunos da turma | 10 | 0,126 | 0,146 | 0 |
| RF20 | Matérias da turma | 10 | 0,125 | 0,139 | 0 |
| RF20 | Atribuições da turma | 10 | 0,125 | 0,137 | 0 |
| RF32 | Abrir a chamada | 10 | 0,127 | 0,240 | 0 |
| RF34 | Presenças do aluno | 10 | 0,158 | 0,168 | 0 |
| RF35 | Frequência da turma | 10 | 0,161 | 0,169 | 0 |
| RF36 | Acompanhamento | 10 | 0,128 | 0,141 | 0 |
| RF37 | Ranking de faltas | 10 | 0,131 | 0,146 | 0 |
| RF38 | Resumo do dia | 10 | 0,128 | 0,141 | 0 |

Limite das RNFs: 3 s por operação. O maior tempo medido foi 0,307 s, na carga do Painel do Professor.

### 9.3 Sessões simultâneas (`medir-simultaneo.mjs`)

19/12/2026, 23:04:47, da mesma máquina, Node v22.17.0, 3 ondas por rodada. Em cada onda, todas as sessões começam
juntas e cada uma abre a chamada da sua aula, salva a chamada com os 15 alunos da turma de teste e lê os três
relatórios da turma Adolescentes no mesmo período.

| Operação | 10 sessões: mediana (s) | p95 (s) | Máximo (s) | Erros | 30 sessões: mediana (s) | p95 (s) | Máximo (s) | Erros |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Abrir a chamada (RF32) | 0,080 | 0,269 | 0,271 | 0 | 0,132 | 0,221 | 0,234 | 0 |
| Salvar a chamada (RF32) | 0,158 | 0,184 | 0,260 | 0 | 0,422 | 0,728 | 0,734 | 0 |
| Frequência da turma (RF35) | 0,051 | 0,065 | 0,066 | 0 | 0,102 | 0,173 | 0,183 | 0 |
| Acompanhamento (RF36) | 0,051 | 0,065 | 0,067 | 0 | 0,101 | 0,141 | 0,153 | 0 |
| Ranking de faltas (RF37) | 0,054 | 0,091 | 0,091 | 0 | 0,089 | 0,128 | 0,144 | 0 |

Com 10 sessões são 30 medidas por operação, e com 30 sessões, 90. Duração das ondas, do início até a última resposta
de todas as sessões: 0,635 s, 0,403 s e 0,402 s com 10 sessões, e 1,162 s, 0,879 s e 0,872 s com 30. O maior tempo
foi 0,734 s, ao salvar a chamada com 30 sessões, cerca de um quarto do limite de 3 s.

A medição gravou uma turma de teste própria (1 matéria, 16 pessoas, 16 vínculos, 40 aulas Em aberto e cerca de 600
presenças), removida em seguida pelo SQL gerado pelo script, com backup antes. As contagens das onze tabelas depois da
limpeza ficaram iguais às de antes.

### 9.4 Como ler os tempos

- **Os tempos incluem a rede** entre a máquina do autor, em rede residencial, e o servidor. São o tempo que um usuário
  naquela rede espera pela resposta, não o tempo de processamento do servidor.
- **As leituras saem mais rápidas no cenário simultâneo por causa do método.** O `medir-desempenho.sh` chama o `curl`
  uma vez por medida, e cada medida abre uma conexão nova, com o aperto de mão TCP e TLS dentro do tempo. O
  `medir-simultaneo.mjs` mantém as conexões abertas entre as requisições da mesma execução, como o navegador faz, e a
  maior parte das medidas não paga essa abertura. Por isso a frequência da turma leva 0,161 s numa e 0,051 s na outra,
  com 10 sessões. A primeira onda de cada rodada é a mais longa (0,635 s e 1,162 s) porque é nela que as conexões são
  abertas.
- **Os painéis do Professor e do aluno** não têm rota própria: a tela carrega em duas etapas, e o tempo é a requisição
  mais lenta da primeira etapa mais a mais lenta da segunda.
- **Limites:** um único cliente, numa única rede e num único horário. As sessões simultâneas saem da mesma máquina e
  usam a mesma conta de gestão, então o caminho de autorização do Professor não entra no cenário simultâneo.

### 9.5 Comparação com a medição de 08/11/2026

A medição de 08/11/2026 (monografia, Tabela 3) usou o mesmo método do `medir-desempenho.sh`, com uma conexão nova por
medida, também de um computador em Ji-Paraná. Só três linhas têm equivalente direto:

| Operação | 08/11/2026: mediana / máximo (s) | 19/12/2026: mediana / máximo (s) |
| --- | --- | --- |
| Lista de turmas | 0,147 / 0,177 | 0,123 / 0,135 |
| Aulas da turma | 0,182 / 0,209 | 0,166 / 0,178 |
| Lista de pessoas | 0,227 / 0,569 | 0,188 / 0,202 |

- A frequência da turma não é comparada: em novembro o período era o mês corrente, e em dezembro, os 90 dias que a
  tela abre.
- O Painel da gestão também não: em novembro era a soma de 9 requisições disparadas em paralelo por processos
  separados, com 3 falhas de conexão em 10, e desde o Painel da gestão novo, de 12/12/2026, a tela faz uma requisição só, medida em
  0,165 s de mediana, sem falha. Os painéis do Professor e do aluno, medidos com as requisições de cada etapa num só
  processo e com as conexões reaproveitadas, também não tiveram falha.
