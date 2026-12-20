# Evidências de testes — KoinoniaHub

## Etapa 0 — Migração para .NET 10 (24/09/2026)

Ambiente: Windows, PowerShell, PostgreSQL local. Visual Studio 2022 mantido; validação feita pela CLI.

### Versões

```
PS> dotnet --version
10.0.401

PS> dotnet ef --version
Entity Framework Core .NET Command-line Tools
10.0.12
```

Runtime em execução nos testes: `.NET 10.0.12` (reportado pelo adaptador xUnit).

### Restauração e compilação (`api/`)

```
PS> dotnet restore
Restauração concluída (6,3s)

Construir êxito em 6,4s

PS> dotnet build --no-restore
  KoinoniaHub.API net10.0 êxito (5,9s) → KoinoniaHub.API\bin\Debug\net10.0\KoinoniaHub.API.dll
  KoinoniaHub.API.Tests net10.0 êxito (2,5s) → KoinoniaHub.API.Tests\bin\Debug\net10.0\KoinoniaHub.API.Tests.dll

Construir êxito em 8,8s
```

0 avisos, 0 erros. Nenhum pacote precisou de patch diferente do entregue (JwtBearer 10.0.12, EF Tools/Design 10.0.12, Npgsql EF 10.0.3, Swashbuckle 10.2.3).

### Teste de fumaça (`api/`)

```
PS> dotnet test --no-build
[xUnit.net 00:00:00.00] xUnit.net VSTest Adapter v3.1.5+1b188a7b0a (64-bit .NET 10.0.12)
[xUnit.net 00:00:00.35]   Discovering: KoinoniaHub.API.Tests
[xUnit.net 00:00:00.39]   Discovered:  KoinoniaHub.API.Tests
[xUnit.net 00:00:00.41]   Starting:    KoinoniaHub.API.Tests
[xUnit.net 00:00:03.46]   Finished:    KoinoniaHub.API.Tests
  KoinoniaHub.API.Tests teste net10.0 êxito (4,5s)

Resumo do teste: total: 3; falhou: 0; bem-sucedido: 3; ignorado: 0; duração: 4,5s
```

Casos: `RotaProtegida_SemCookie_Retorna401`, `CadastroInicial_Login_EListagem_Funcionam`, `Login_ComSenhaErrada_Retorna400`. O log confirmou a criação do esquema completo no SQLite em memória (tabelas, chaves estrangeiras e índices únicos, inclusive o filtro `"Ativo" = true`), fechando a decisão da seção 7.1 do registro do projeto por SQLite em memória.

### Banco real (`api/KoinoniaHub.API/`)

```
PS> dotnet ef database update
No migrations were applied. The database is already up to date.
Done.
```

Ocorrência registrada: a primeira execução falhou com `42701: coluna "ConviteExpiraEm" da relação "Usuarios" já existe`. Causa: a tabela `__EFMigrationsHistory` guardava a migration `ConvitePrimeiroAcessoUsuario` com o id antigo `20260809201703`, enquanto o arquivo do projeto é `20260811041229` (migration regenerada após já ter sido aplicada). Correção, sem alteração de dados:

```sql
UPDATE "__EFMigrationsHistory"
SET "MigrationId" = '20260811041229_ConvitePrimeiroAcessoUsuario'
WHERE "MigrationId" = '20260809201703_ConvitePrimeiroAcessoUsuario';
```

Não relacionada ao .NET 10; ocorreria igualmente no .NET 8.

### API no ar

- `dotnet run --launch-profile https` → `Now listening on: https://localhost:7054`.
- `https://localhost:7054/swagger/v1/swagger.json` gerado corretamente (`"openapi": "3.0.4"`, `securitySchemes.Bearer` presente).
- Swagger UI inicialmente exibiu "Unable to render this definition" por cache do navegador com a UI do Swashbuckle 6.6.2; resolvido com limpeza de cache. Sem alteração de código.
- Front (`web/`, `npm run dev`): login e listagem funcionando como antes.

### Definição de pronto da Etapa 0

| Critério                                        | Resultado                       |
| ----------------------------------------------- | ------------------------------- |
| Build da solution (API + testes) sem erros      | OK                              |
| 3 testes de fumaça verdes                       | OK                              |
| Migration existente aplica limpo no PostgreSQL  | OK (após correção do histórico) |
| API sobe, login e listagem funcionam pelo front | OK                              |

---

## Etapa 1.1 — Situação da aula: modelo + migration (25/09/2026)

Pré-condição atendida: Etapa 0 compilando e `Etapa0_FumacaTests` verde.

### Arquivos aplicados

9 arquivos copiados para os caminhos do repositório (entidade `Aula`, constantes `SituacaoAula`, `AulaRespostaDto`, `AulaServico`, `ChamadaServico`, `ContextoDeTeste`, `Etapa1_SituacaoAulaTests`, `dtos.ts`, `aulasServico.ts`). Nenhuma outra referência a `Consolidada` restava na API.

### Migration `20260925041839_SituacaoAula`

```
PS> dotnet ef migrations add SituacaoAula
An operation was scaffolded that may result in the loss of data. Please review the migration for accuracy.
Done.
```

Contagem antes do `database update`:

```sql
SELECT COUNT(*) FILTER (WHERE "Consolidada") AS consolidadas, COUNT(*) AS total FROM "Aulas";
-- consolidadas = 10 | total = 18
```

**Ocorrência registrada.** O `dotnet ef database update` foi executado antes de o corpo da migration ser substituído pelo entregue, de modo que rodou a versão gerada automaticamente:

```
ALTER TABLE "Aulas" DROP COLUMN "Consolidada";
ALTER TABLE "Aulas" ADD "Situacao" character varying(20) NOT NULL DEFAULT '';
```

Resultado: as 18 aulas ficaram com `Situacao = ''` e a informação de quais estavam consolidadas foi perdida — exatamente o risco que o corpo entregue (criar → converter → apagar) evita. Como a base é de teste, a correção foi feita por SQL:

```sql
UPDATE "Aulas" SET "Situacao" = 'EmAberto' WHERE "Situacao" = '';
ALTER TABLE "Aulas" ALTER COLUMN "Situacao" SET DEFAULT 'EmAberto';
UPDATE "Aulas" SET "Situacao" = 'Consolidada'
WHERE "Id" NOT IN (SELECT "Id" FROM "Aulas" ORDER BY "Data" DESC LIMIT 2);
```

Contagem depois: `Consolidada = 16`, `EmAberto = 2` (total 18). O arquivo `Migrations/20260925041839_SituacaoAula.cs` foi então substituído pelo corpo entregue (com o `UPDATE` de conversão), que é o versionado no repositório e o que rodará em qualquer outro banco. Lição para as próximas migrations editadas à mão: colar → salvar → só então `database update`.

### Build e testes (`api/`)

```
PS> dotnet build
  KoinoniaHub.API net10.0 êxito
  KoinoniaHub.API.Tests net10.0 êxito
Construir êxito em 3,9s   (0 avisos, 0 erros)

PS> dotnet test
Resumo do teste: total: 7; falhou: 0; bem-sucedido: 7; ignorado: 0; duração: 3,1s
```

Casos novos: `Etapa1_SituacaoAulaTests` (4). O esquema gerado pelo SQLite nos testes já traz `"Situacao" TEXT NOT NULL` em `Aulas`.

### Front (`web/`)

```
PS> npx vue-tsc -b
(sem saída — sem erros)
```

### Teste manual (RF31 / RNF 32.2)

1. Aulas da turma: consolidadas marcadas; as 2 em aberto exibidas como "Em aberto". Lançamento de chamada e consolidação de uma aula em aberto funcionaram.
2. Aula consolidada na tela de chamada: modo somente leitura ("Esta aula está consolidada. A chamada está em modo somente leitura.").
3. Pela API (Swagger, autenticado via Authorize): `POST /api/aulas/16/presencas` em aula consolidada → **400** `{"mensagem": "Somente aulas Em aberto permitem lançar ou alterar a chamada."}`.
4. `GET /api/aulas/16` → `"situacao": "Consolidada"`, `"pendenteFechamento": false`.

### Observação de ambiente

O Visual Studio 2022 17.13 recusa compilar `net10.0` (NETSDK1233 como erro; a partir do 17.14 é aviso). Build, testes e execução da API foram feitos pela CLI (`dotnet build/test/run`). Atualização do VS 2022 ou instalação do VS 2026 pendente.

---

## Etapa 1.2 — AceitesTermo: entidade + migration (26/09/2026)

Pré-condição atendida: Etapa 1.1 aplicada e os 7 testes verdes.

### Arquivos aplicados

5 arquivos copiados para os caminhos do repositório: entidade `AceiteTermo`,
constantes `MeioAceiteTermo`, `KoinoniaHubDbContext` (DbSet + FKs com
`DeleteBehavior.Restrict`), `ContextoDeTeste` (`Foreign Keys=True` na conexão
SQLite) e `Etapa1_AceiteTermoTests`. Sem alteração de API, serviço, controller
ou front nesta etapa (endpoints e telas do termo são a Etapa 5).

**Ocorrência registrada.** O primeiro `dotnet ef migrations add AceitesTermo`
foi executado antes de todos os arquivos estarem no lugar: com o DbContext
ainda na versão anterior, a migration saiu vazia (`Up()` sem operações). Na
sequência, o DbContext foi substituído sem que `AceiteTermo.cs` e
`MeioAceiteTermo.cs` tivessem sido copiados, e o build passou a falhar com
`CS0246` (tipo `AceiteTermo` não encontrado). Correção: criação dos dois
arquivos da entidade, `dotnet ef migrations remove` (removeu a migration vazia
e reverteu o snapshot) e novo `migrations add`. Nada chegou ao banco — o
`database update` só rodou após a conferência do arquivo regenerado. Lição,
complementando a da 1.1: `dotnet build` verde **antes** do `migrations add`.

### Migration `20260926193619_AceitesTermo`

Conferência antes do `database update`: o `Up()` contém apenas
`CreateTable("AceitesTermo")` com as 9 colunas, as duas FKs com
`onDelete: ReferentialAction.Restrict` e os dois `CreateIndex` — nenhuma
operação em outra tabela.

```
PS> dotnet ef database update
Applying migration '20260926193619_AceitesTermo'.
CREATE TABLE "AceitesTermo" (
    "Id" integer GENERATED BY DEFAULT AS IDENTITY,
    "UsuarioId" integer NOT NULL,
    "IgrejaId" integer NOT NULL,
    "TermoVersao" character varying(20) NOT NULL,
    "TermoHash" character varying(64) NOT NULL,
    "AceitoEm" timestamp with time zone NOT NULL,
    "Ip" character varying(45),
    "Meio" character varying(30) NOT NULL,
    "CriadoEm" timestamp with time zone NOT NULL,
    CONSTRAINT "PK_AceitesTermo" PRIMARY KEY ("Id"),
    CONSTRAINT "FK_AceitesTermo_Igrejas_IgrejaId" FOREIGN KEY ("IgrejaId")
        REFERENCES "Igrejas" ("Id") ON DELETE RESTRICT,
    CONSTRAINT "FK_AceitesTermo_Usuarios_UsuarioId" FOREIGN KEY ("UsuarioId")
        REFERENCES "Usuarios" ("Id") ON DELETE RESTRICT
);
CREATE INDEX "IX_AceitesTermo_IgrejaId" ON "AceitesTermo" ("IgrejaId");
CREATE INDEX "IX_AceitesTermo_UsuarioId" ON "AceitesTermo" ("UsuarioId");
Done.
```

Conferido no banco (pgAdmin): tabela `AceitesTermo` com as 9 colunas e as duas
FKs `ON DELETE RESTRICT`.

### Build e testes (`api/`)

```
PS> dotnet test
Resumo do teste: total: 10; falhou: 0; bem-sucedido: 10; ignorado: 0; duração: 4,1s
```

Casos novos: `Etapa1_AceiteTermoTests` (3) — `AceiteTermo_Gravado_PersisteTodosOsCampos`,
`Usuario_ComAceiteRegistrado_NaoPodeSerExcluido`,
`MeioAceiteTermo_ExpoeOsTresMeiosDaRnf42_5`. O log do SQLite em memória mostra
`AceitesTermo` criada com as duas FKs `RESTRICT`; com `Foreign Keys=True` na
conexão de teste, a exclusão do usuário com aceite falha de fato
(`DbUpdateException`), validando a RNF 42.3 no nível da entidade.

### Pendência

Evidência da Etapa 1 em banco limpo (migrations do zero + preservação das
aulas consolidadas pela `SituacaoAula`) será produzida ao fim da Etapa 1.3,
conforme seção 5 do LEIA-ME da 1.2.

---

## Etapa 1.3 — Pessoa enxuta · Bloco 1: API (26/09/2026)

Pré-condição atendida: Etapa 1.2 aplicada e os 10 testes verdes.

### Arquivos aplicados

13 arquivos copiados para os caminhos do repositório: entidade `Pessoa` (saem
`CPF`, `Telefone`, `Categoria`, `DataBatismo`, `DataMembresia`, `FotoUrl`,
`Observacoes`), DTOs de pessoa (criar/atualizar/resposta),
`MeusDadosAtualizarRequisicaoDto` (sai `Telefone`), `ParentescoRespostaDto`
(sai `ParenteTelefone`), `PessoaServico`, `PessoaImportacaoServico` (parser no
modelo do registro do projeto, 6.4; `EstadoCivil` passa a ser importado; mensagem da RNF 41.3;
`Situacao` deixa de ser lida — importados nascem Ativos), `MatriculaServico`,
`ParentescoServico`, `AuthServico`, e os testes novos `Etapa1_PessoaEnxutaTests`
e `RF41_ImportacaoTests`. Controllers, interfaces e rotas intactos.
Compilação verificada ANTES do `migrations add` (lição da 1.2): 0 erros, 0 avisos.

### Migration `20260926203116_PessoaEnxuta`

`Up()` conferido antes do `database update`: somente os sete `DropColumn` em
`Pessoas`; `Down()` com os sete `AddColumn`. O aviso "may result in the loss
of data" é esperado — a perda é intencional (RNF 7.5, princípio da necessidade).

```
PS> dotnet ef database update
Applying migration '20260926203116_PessoaEnxuta'.
ALTER TABLE "Pessoas" DROP COLUMN "CPF";
ALTER TABLE "Pessoas" DROP COLUMN "Categoria";
ALTER TABLE "Pessoas" DROP COLUMN "DataBatismo";
ALTER TABLE "Pessoas" DROP COLUMN "DataMembresia";
ALTER TABLE "Pessoas" DROP COLUMN "FotoUrl";
ALTER TABLE "Pessoas" DROP COLUMN "Observacoes";
ALTER TABLE "Pessoas" DROP COLUMN "Telefone";
Done.
```

A contagem prévia por `Categoria` (sugerida no guia como opcional) não foi
registrada. Base de desenvolvimento; sem impacto para as evidências.

### Build e testes (`api/`)

```
PS> dotnet test
Resumo do teste: total: 17; falhou: 0; bem-sucedido: 17; ignorado: 0; duração: 3,0s
```

Casos novos: `Etapa1_PessoaEnxutaTests` (2) — o modelo EF de `Pessoa` tem
exatamente as 17 colunas do DER; pessoa só com nome persiste (RNF 7.5) — e
`RF41_ImportacaoTests` (5) — colunas do modelo preenchem os campos; coluna fora
do modelo é ignorada (inclusive `Situacao`: importado nasce Ativo); e-mail
repetido ignora; nome repetido sem e-mail ignora e sinaliza (RNF 41.3, mensagem
exata do registro do projeto, 6.4); mais de 1.000 linhas lança erro (RNF 41.4). O esquema do
SQLite nos testes já cria `Pessoas` com as 17 colunas.

### Swagger (autenticado como Admin)

1. `GET /api/pessoas` → 200, itens **sem** `cpf`, `categoria`, `telefone`,
   `dataBatismo`, `dataMembresia`, `fotoUrl`, `observacoes`.
2. `POST /api/pessoas` ("Teste Etapa 1.3") → **201**, `Location` `/api/pessoas/70`.
3. `GET /api/pessoas/5/parentescos` → 200, itens com `parenteCelular`, sem
   `parenteTelefone`.

Front não testado nesta entrega: as telas de Pessoas, Meus Dados, Matrículas e
Parentescos quebram por design até o Bloco 2 (front da Etapa 1.3).

---

## Etapa 1.3 — Pessoa enxuta · Bloco 2: front (26/09/2026)

Pré-condição atendida: Bloco 1 aplicado (17 testes verdes, Swagger conferido).

### Arquivos aplicados

9 arquivos copiados para os caminhos do repositório: `dtos.ts` (`PessoaVM`,
`PessoaCriarDTO` e `ParentescoVM` sem os campos removidos), `pessoasServico.ts`,
`meusDadosServico.ts`, `parentescosServico.ts`, `matriculasServico.ts`, e as
telas `PaginaPessoasLista.vue` (sem filtro/coluna Categoria; formulário
reduzido), `PaginaMeusDados.vue` (bloco Nome/Situação; sem Telefone),
`PaginaMatriculasTurma.vue` (contato do parente só celular) e
`DialogImportarPessoas.vue` (arquivo-modelo com as 11 colunas do registro do projeto, 6.4).
Nenhuma rota, store ou componente compartilhado tocado.

### Typecheck (`web/`)

```
PS> npx vue-tsc -b
(sem saída — sem erros)
```

### Testes manuais (API + `npm run dev`)

| #   | Tela                                    | Resultado                                                                                |
| --- | --------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1   | Pessoas → lista                         | OK — sem coluna/filtro Categoria; busca por nome/e-mail/celular.                         |
| 2   | Nova pessoa só com nome                 | OK — "Pessoa cadastrada" (RNF 7.5).                                                      |
| 3   | Editar pessoa                           | OK — carrega e salva; validação de celular mantida.                                      |
| 4   | Parentescos                             | OK — adicionar e remover.                                                                |
| 5   | Meus Dados                              | OK — bloco Nome/Situação; sem campo Telefone; salvar contato.                            |
| 6   | Matrículas → disponíveis / responsáveis | OK — lista sem categoria; contato do parente só celular.                                 |
| 7   | Baixar e importar modelo CSV            | OK — cabeçalho com as 11 colunas; 1ª importação criou as 3; reimportação ignorou as 3.   |
| 8   | Importar nome repetido sem e-mail       | OK — linha "Ignorado" com a mensagem da RNF 41.3 ("linha ignorada para conferência..."). |

---

## Etapa 1 — Fechamento: evidência em banco limpo (26/09/2026)

Definição de pronto: "`database update` limpo em base nova e em base existente"

- prova de que `SituacaoAula` preserva as aulas consolidadas (pendência
  registrada na 1.1, quando a base de desenvolvimento perdeu essa contagem).

Roteiro executado no banco descartável `koinoniahub_evidencia` (psql 18.1):

1. `dotnet ef database update 20260811041229_ConvitePrimeiroAcessoUsuario`
   (com `--connection` para o banco de evidência) → aplicou as 6 migrations do
   modelo antigo, `Done.`.
2. Dados mínimos inseridos no modelo antigo (igreja, pessoa com `Categoria`,
   departamento, matéria, 3 aulas com `Consolidada` = true/true/false):

```
 consolidadas | total
--------------+-------
            2 |     3
```

3. `dotnet ef database update` (as três migrations da Etapa 1: `SituacaoAula`,
   `AceitesTermo`, `PessoaEnxuta`) → `Done.`.
4. Resultados após as migrations:

```
  Situacao   | count
-------------+-------
 Consolidada |     2
 EmAberto    |     1
```

`Pessoas`: 17 colunas (Id, Nome, DataNascimento, Sexo, EstadoCivil, Celular,
Email, Endereco, Bairro, Cidade, Estado, CEP, IgrejaId, CriadoEm, AtualizadoEm,
DataInativacao, Situacao) — nenhuma das 7 removidas.

`AceitesTermo`: 9 colunas (Id, UsuarioId, IgrejaId, TermoVersao, TermoHash,
AceitoEm, Ip, Meio, CriadoEm).

5. `DROP DATABASE koinoniahub_evidencia;`.

Conclusão: as três migrations aplicam do zero e sobre base existente, a
conversão da `SituacaoAula` preserva as consolidadas, e o esquema final confere
com o DER. **Etapa 1 (Migrations) concluída.**

---

## Etapa 2.1 — Restrições de leitura para o Professor: RF11/RF28/RF34 (27/09/2026)

Pré-condição atendida: Etapa 1 concluída (28 = 17 + 11 testes ao fim desta etapa).

### Arquivos aplicados

19 arquivos, sem migration e sem front: `Perfis` (constantes dos perfis),
`GarantirAcessoPessoaAsync` e `ListarDepartamentosComAtribuicaoAtivaAsync` no
`AutorizacaoEbdServico`, DTOs reduzidos `PessoaTurmaRespostaDto` e
`PessoaDisponivelRespostaDto`, `ObterParaTurmaAsync` no `PessoaServico`,
`ListarPessoasDisponiveisReduzidoAsync` no `MatriculaServico`, filtro por
turmas no `PresencaHistoricoServico`, guard nos controllers de Pessoas,
Presenças, Matrículas e Parentescos, e os testes de integração com a semente
`CenarioAcessoPessoa`.

**Ocorrência registrada.** Na primeira aplicação, 2 dos 19 arquivos ficaram de
fora (`IPresencaHistoricoServico.cs` e `PessoaTurmaRespostaDto.cs`), e o build
acusou exatamente os dois (`CS0535` e `CS0246`). Copiados, build limpo. Nada
chegou ao banco (etapa sem migration).

### Regra (registro do projeto, 6.5)

Gestão passa sem verificação; Usuario só o próprio registro; Professor só
alunos com matrícula ativa em turma onde tenha atribuição ativa — 403 fora,
verificado **antes** do 404 (não revela se a pessoa existe). O guard também
cobre `GET /api/pessoas/{id}/parentescos` (decisão 4.3 do LEIA-ME 2.1:
**opção (a)** — Professor mantido no endpoint, limitado às suas turmas;
RNF 12.1 lida como gestão dos vínculos; registrado no registro do projeto).

### Build e testes (`api/`)

```
PS> dotnet test
Resumo do teste: total: 28; falhou: 0; bem-sucedido: 28; ignorado: 0; duração: 6,8s
```

Casos novos: `RF11_PessoaAcessoTests` (5), `RF28_DisponiveisTests` (3),
`RF34_PresencasPessoaTests` (3) — incluem as contraprovas de que Admin segue
com DTO completo e Usuario acessa só o próprio registro.

### Evidências no Swagger (autenticado como Professor — registro do projeto, 7.5)

| RNF  | Resultado                                                                                                                                                                                                                    | Evidência                      |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| 11.3 | `GET /api/pessoas/3` (fora da turma) → **403** "Você só pode consultar alunos das turmas em que possui atribuição ativa."; `GET /api/pessoas/5` (aluna da turma) → 200 apenas com `id, nome, situacao, celular, parentescos` | `docs/evidencias/RNF-11.3.png` |
| 28.3 | `GET /api/departamentos/2/pessoas-disponiveis` → itens apenas com `id, nome, situacao`                                                                                                                                       | `docs/evidencias/RNF-28.3.png` |
| 34.3 | `GET /api/pessoas/3/presencas` → **403**; `GET /api/pessoas/5/presencas` → 200 somente com presenças da turma 4 (Adolescentes)                                                                                               | `docs/evidencias/RNF-34.3.png` |

### Teste manual pelo front

Professor: Matrículas (lista de disponíveis e diálogo Responsáveis) ok;
Usuario: painel próprio ok; Admin: Pessoas/Parentescos inalterados.

---

## Etapa 2.2 — Verificação de Origin nas escritas: RNF 2.6 (27/09/2026)

Pré-condição atendida: Etapa 2.1 aprovada (28 verdes).

### Arquivos aplicados

4 arquivos, sem migration e sem front: middleware no `Program.cs` (entre
`UseCors` e `UseAuthentication`: POST/PUT/PATCH/DELETE com `Origin` fora de
`Cors:OrigensPermitidas` → 403 "Origem não autorizada."; sem `Origin` também
403, conforme OWASP CSRF Prevention Cheat Sheet — fonte conferida em
27/09/2026); `appsettings.Development.json` com as três origens locais (Vite
e Swagger nos dois perfis); fábrica de testes enviando `Origin` autorizado em
todo `HttpClient`; `RF2_OrigemTests`.

### Build e testes (`api/`)

```
PS> dotnet test
Resumo do teste: total: 36; falhou: 0; bem-sucedido: 36; ignorado: 0; duração: 4,6s
```

8 execuções novas em `RF2_OrigemTests` (5 Facts + Theory com 3 métodos de
escrita): origem estranha → 403 com a mensagem; origem autorizada passa; GET
sem Origin passa; POST sem Origin → 403; PUT/PATCH/DELETE de origem estranha →
403 **antes** da autenticação; OPTIONS não é bloqueado. (O LEIA-ME estimou 35
contando o Theory como 1 caso; são 3 execuções.)

### Evidências por curl (API no ar; Swagger não serve — origem autorizada)

| #   | Requisição                                                         | Resultado                                                                                                                    |
| --- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| 1   | POST /api/auth/login com `Origin: https://sitio-malicioso.exemplo` | **403** `{"mensagem":"Origem não autorizada."}` → `RNF-2.6-403-origem-nao-autorizada.png`                                    |
| 2   | POST /api/auth/login sem `Origin`                                  | **403** (recomendação OWASP)                                                                                                 |
| 3   | POST /api/auth/login com `Origin: http://localhost:5173`           | **400** "Usuário ou senha inválidos." — atravessou o middleware e chegou à validação → `RNF-2.6-passa-origem-autorizada.png` |
| 4   | GET /api/meus-dados sem `Origin`                                   | **401** — leitura não é bloqueada                                                                                            |

Ocorrência registrada: na primeira execução dos curls, o escape de aspas do
PowerShell corrompeu o corpo JSON (o 403 do caso 1 independe do corpo, mas o
caso 3 devolveu 400 de model binding); refeitos com o operador `--%`, que
repassa a linha crua ao curl.

### Teste manual pelo front

Gerar convite de primeiro acesso (POST sem corpo), importar CSV (multipart) e
logout/login — os três fluxos de "requisição simples" que motivaram a RNF —
funcionando normalmente com a origem do Vite autorizada.

### Monografia

Seção 4.8 (trecho de CSRF reescrito com as duas medidas), RNF 2.6 na tabela do
RF2, referência OWASP [2026]a adicionada e a de senhas renomeada para [2026]b
— textos do LEIA-ME 2.2, seção 4, aplicados; passagens "texto atual"
conferidas contra o documento antes da substituição, e a fonte OWASP
verificada na URL citada.

---

## Etapa 2.3 — Guard do último administrador: RNF 14.3 (28/09/2026)

Pré-condição atendida: Etapa 2.2 aprovada (36 verdes).

### Arquivos aplicados

4 arquivos, sem migration e sem front: `ContarAdminsAtivosAsync` em
`IUsuarioRepositorio`/`UsuarioRepositorio` (registro do projeto, 6.7) e o guard em
`UsuarioServico.AtualizarAsync` — se o alvo é Admin ativo e o pedido o inativa
ou troca o perfil, e a contagem de Admins ativos da igreja é ≤ 1, a operação é
recusada com "Não é possível inativar ou alterar o perfil do único
administrador ativo da igreja." (400 pelo `catch` já existente no controller).
Ordem das verificações: autoinativação → RNF 14.3 → validação do perfil.
`<= 1` em vez de `== 1` bloqueia também contagem inconsistente (0).

### Build e testes (`api/`)

```
PS> dotnet test
Resumo do teste: total: 42; falhou: 0; bem-sucedido: 42; ignorado: 0; duração: 7,1s
```

Casos novos: `RF14_UltimoAdminTests` (6), com a semente `CenarioAdministradores`.
Observação registrada (LEIA-ME 2.3, seção 3): pela API, o ramo "inativar" da
14.3 para o próprio único Admin é precedido pela autoproteção ("Você não pode
desativar o seu próprio usuário"); o ramo efetivamente alcançável é o
rebaixamento de perfil — coberto pelos testes de integração — e o ramo
"inativar por outro ator" é provado por teste unitário do serviço.

### Evidência (Swagger, logado como o único Admin — registro do projeto, 7.5)

`PATCH /api/usuarios/1` com `{ "perfil": "Professor" }` → **400**
`{"mensagem":"Não é possível inativar ou alterar o perfil do único
administrador ativo da igreja."}` → `docs/evidencias/RNF-14.3-400-ultimo-admin.png`.

### Teste manual pelo front

Tela Usuários, como único Admin: alterar o próprio perfil → toast com a
mensagem da 14.3; perfil permanece Admin.

---

## Etapa 2.4 — Redefinição de acesso só por convite (RF15) e JWT só no cookie (28/09/2026) · fecha a Etapa 2

Pré-condição atendida: Etapa 2.3 aprovada (42 verdes).

### Arquivos aplicados

15 arquivos (7 API, 5 front, 3 docs) e 1 apagado
(`UsuarioResetarSenhaRequisicaoDto.cs`), sem migration: removidos a rota
`PATCH /api/usuarios/{id}/resetar-senha`, `ResetarSenhaAsync` e, no front, o
botão/diálogo "Resetar senha" — "Redefinir acesso" é o convite
(`POST /api/usuarios/{id}/convite`, RF15/CSU20); `[JsonIgnore]` em `Token` nos
DTOs de login e cadastro inicial (o controller segue gravando o cookie
`kh_token`; o corpo não traz o JWT — fecha a divergência registrada na Etapa 0);
tela de cadastro inicial passa a decidir por `UsuarioId`. Criado o
registro do projeto das Etapas 0 a 2 (definição de pronto do registro do projeto).
Ocorrências da aplicação: um "a " solto após o `</template>` do
`PaginaCadastroInicial.vue` recebido (inócuo; removido ao aplicar) e a lista de
campos removidos no registro da Etapa 1 citava 6 dos 7 (faltava `Observacoes`;
corrigido).

### Build e testes (`api/` e `web/`)

```
PS> dotnet test
Resumo do teste: total: 51; falhou: 0; bem-sucedido: 51; ignorado: 0; duração: 12,1s

PS> npx vue-tsc -b
(sem saída — sem erros)
```

Casos novos: `RF39_RF40_ConviteTests` (7) — hash SHA-256 no banco e validade de
7 dias (39.3/39.4); só Admin gera convite (39.1/15.1); expirado recusado sem
consumir (40.2); uso único com senha em BCrypt (40.1/40.3); convite novo
invalida o anterior (39.4/15.2); senha atual vale até o uso (CSU20); rota
resetar-senha → 404 (15.3) — e `RF2_TokenSomenteNoCookieTests` (2) — cadastro
inicial e login sem JWT no corpo, cookie httpOnly/secure sustenta a sessão.

### Teste manual pelo front

1. Redefinir acesso: convite gerado; senha antiga entrou **antes** do uso do
   link (CSU20); link usado em janela anônima definiu a nova; antiga passou a
   falhar e a nova entrou (15.3); reuso do link → "Convite inválido ou já
   utilizado." ✔
2. Coluna Ações só com Editar e convite — diálogo "Resetar senha" inexistente. ✔
3. DevTools no login: corpo com `pessoaId, expiraEm, usuarioId, emailUsuario,
perfil, igrejaId` e sem `token`; `Set-Cookie kh_token` httponly/secure. ✔
4. Cadastro inicial entra direto no painel autenticado. ✔

### Evidência (registro do projeto, 7.5)

`PATCH /api/usuarios/1/resetar-senha` (curl com `Origin` autorizado) → **404**
→ `docs/evidencias/RNF-15.3-404-resetar-senha.png`.

### Fechamento da Etapa 2

Definição de pronto atendida: RNFs 11.3/28.3/34.3, 2.6, 14.3 e 15.3
implementadas com testes e evidências; 51 execuções verdes;
registro do projeto das Etapas 0 a 2. Decisões da 2.4:
5.1 aceita (Vitest instala na abertura da Etapa 3, com os specs de menu por
perfil e `pendenteFechamento`); 5.2 aceita (linha na seção 9 do registro do projeto sobre a
Figura 14, a substituir na conversão para o TCC 2). **Etapa 2 (Segurança de
leitura e escrita) concluída.**

## Etapa 3.1 — Regras de aula na API: consolidação, Não realizada e reabertura (RF32/RF33) (29/09/2026)

**Escopo.** RF33 completo na API (RNFs 33.1 a 33.7, CSU11 com os três fluxos alternativos)
e RF32 testado (RNFs 32.2, 32.3 e 32.6). `ConsolidarAsync` passou a exigir aula Em aberto e
chamada completa — chamada incompleta devolve 400 com `mensagem` e `alunosSemRegistro[]`
(`ChamadaIncompletaException`, primeira exceção própria do projeto, em `Aplicacao/Excecoes/`).
Rotas novas: `PATCH /api/aulas/{id}/nao-realizada` (gestão ou atribuição ativa) e
`PATCH /api/aulas/{id}/reabrir` (somente Admin; presenças preservadas). Sem migration e sem front.

**Mudança de comportamento registrada.** Consolidar aula já Consolidada era idempotente
(devolvia sucesso); pela RNF 33.2 agora é 400. O front já desabilitava o botão.

**Correção durante a conferência.** O `CenarioAula.cs` recebido não adicionava a matéria ao
contexto do EF (nada a referenciava no grafo, pois as aulas são criadas por teste), o que
derrubaria os 19 testes com violação de chave estrangeira; corrigido com `db.Add(materia)`
antes da aplicação.

**Testes automatizados** — `dotnet test`: **70 aprovados, 0 falhas** (51 anteriores + 19 novos):
`RF33_ConsolidarAulaTests` (5), `RF33_NaoRealizadaTests` (4), `RF33_ReabrirAulaTests` (5),
`RF32_ChamadaTests` (5 execuções, Theory incluída). Cobrem chamada incompleta com lista
correta (matrícula inativa fora), 403 de professor sem atribuição (33.1/33.5), preservação
de presenças na reabertura (33.6), isolamento por igreja (404) e o índice único de presença
no banco (32.3).

**Testes manuais (Swagger, perfil https, usuária Professor "Paula" e Admin):**

1. Aula 20: chamada de 1 de 2 alunos → consolidar → **400** com "A chamada deve ser concluída
   antes da consolidação: 1 aluno..." e `alunosSemRegistro` apontando só o aluno sem registro;
   chamada completa → **204**; GET mostra `situacao: Consolidada`, `pendenteFechamento: false`. ✔
2. Aula 21 sem chamada → `nao-realizada` → **204**; tentativa de chamada → 400 (RNF 32.2);
   tentativa de consolidar → 400 (RNF 33.2). ✔
3. Professor → `reabrir` → **403** (RNF 33.5, evidência abaixo); Admin → **204** e a aula
   voltou a aceitar chamada (RNF 33.6). ✔
4. Reabertura de aula Não realizada pelo Admin → **204** (CSU11 FA3). ✔

**Evidência:** `docs/evidencias/RNF-33.5-403-reabrir-professor.png`.

**Pendência conhecida até a 3.2:** o front ainda deriva `consolidada` e não exibe a situação
"Não realizada"; nenhuma aula deve ficar nesse estado nos dados de demonstração.

## Etapa 3.2 — Front das regras de aula + Vitest (RF31/RF32/RF33) (30/09/2026) · fecha a Etapa 3

**Escopo.** Vitest instalado (registro do projeto, 7.2: vitest 5.0.2, @vue/test-utils, jsdom) com specs ao lado
do código; módulo puro `dominio/situacaoAula.ts` (pendente, rótulo, severidade, filtro);
componente `TagSituacaoAula` substituindo as três tags derivadas do booleano `consolidada`,
que foi removido de `AulaVM`; tela de aulas com coluna de situação, filtro (+ "Pendentes de
fechamento"), aviso de pendentes e botões por situação e perfil (Reabrir só Admin), com
confirmação nas três operações; chamada somente leitura para Consolidada e Não realizada e
destaque "Sem registro" nas linhas apontadas pelo 400 da consolidação; menu lateral por perfil
(Usuario vê só Painel, Minhas Turmas e Meus Dados). Sem alteração de API.

**Ocorrência.** O pacote veio com 17 dos 18 arquivos — `TagSituacaoAula.spec.ts` faltou e foi
entregue em seguida; com ele a contagem fechou nos 21 casos previstos.

**Validação automatizada** (ambiente reproduzido com `npm ci` a partir do package-lock.json):
`vue-tsc -b` limpo (specs incluídos) · `npm run test` = **3 arquivos, 21 casos verdes**
(situacaoAula 12, TagSituacaoAula 5, MenuLateral 4) · `vite build` ok.

**Testes manuais (front + API, Professor "Paula" e Admin):**

1. Listagem com tags por situação, "Pendente" + aviso com contagem, filtro "Pendentes de
   fechamento" funcionando (RF31/RNF 31.3). ✔
2. Consolidar com chamada incompleta: toast "Chamada incompleta" e linhas destacadas com a tag
   "Sem registro" na chamada; após completar e salvar, consolidação → somente leitura
   (CSU11 FA1). ✔ (print CSU11-FA1-chamada-sem-registro.png)
3. Não realizada: tag própria, botões de fechar somem, chamada somente leitura com mensagem
   específica (CSU11 FA2). ✔
4. Reabrir: Professor não vê o botão; Admin reabre com confirmação e os registros de presença
   permanecem marcados na chamada (RNFs 33.5/33.6, CSU11 FA3). ✔
5. Menu por perfil: Usuario só com Painel/Minhas Turmas/Meus Dados; Professor sem
   Pessoas/Usuários (registro do projeto, 7.2). ✔

**Prints (capítulo de Resultados):** `docs/evidencias/RF31-CSU09-listagem-tres-tags.png` e
`docs/evidencias/CSU11-FA1-chamada-sem-registro.png`.

## Etapa 4.1 — Relatórios só com aulas Consolidadas (RNFs 35.5/37.5/38.4, RF36, CSU07) (30/09/2026)

**Escopo.** Os cinco relatórios (frequência da turma, painel de acompanhamento, ranking de
faltas, resumo do dia e minha frequência) passam a calcular exclusivamente sobre aulas
Consolidadas — o serviço anterior não aplicava nenhum filtro de situação. Aulas Não
realizadas ficam fora de tudo; aulas Em aberto com data já ocorrida (mesma regra de
`CalcularPendenteFechamento`, UTC) são devolvidas à parte em `aulasPendentes[]`, respeitando
o período consultado. O resumo do dia ganhou `totalAulasConsolidadas/NaoRealizadas/Pendentes`,
as listas `aulasPendentes[]` e `aulasNaoRealizadas[]` e, por turma, as contagens por situação
com `pendenteFechamento`. `IRelatorioEbdServico` e o controller não mudaram de assinatura —
o front atual segue funcionando; as telas são a 4.2. Sem migration.

**Testes automatizados** — `dotnet test`: **81 aprovados, 0 falhas** (70 + 11):
`RF35_RelatorioTests` (8) — semente com 2 Consolidadas, 1 Não realizada, 1 Em aberto vencida
com chamada lançada e 1 futura prova que a presença em aula não consolidada não conta, que
só a vencida vira pendente, o caso "Em aberto de hoje não é pendente" e o 403 do resumo do
dia para Professor (RNF 38.1); `RF27_MatriculaTests` (3) — movido da proposta da 3.1: 400 do
serviço, violação do índice único filtrado no banco e rematrícula após inativação.

**Testes manuais (Swagger, Admin, turma 4, período 01/08–30/09):**

1. Frequência da turma: `totalAulas` contando só Consolidadas e `aulasPendentes` com matéria
   e professor preenchidos. ✔
2. Resumo do dia 29/09: a aula Não realizada (id 23) em `aulasNaoRealizadas`, fora dos
   totais; contagens por situação na turma. ✔
3. (coberto pelo teste automatizado `ResumoDia_EmAbertoDeHoje_NaoEhPendente`)
4. Antes/depois da reabertura da aula 22 (06/09): totalAulas 8→7, percentual geral
   56,25%→57,14%, Ana 75%→71,43% (estava presente), Pedro 37,5%→42,86% (estava ausente);
   a aula entrou em `aulasPendentes`; reconsolidada, os números voltaram. ✔
   (prints RNF-35.5-frequencia-antes-reabertura.png e
   RNF-35.5-33.6-frequencia-depois-reabertura.png)

## Etapa 4.2 — Relatórios no front: pendentes, situação no resumo e exportação só para gestão (01/10/2026) · fecha a Etapa 4

**Escopo.** Gate de exportação num componente único (`BotoesExportacao`: CSV e Imprimir só
para Admin, Pastor e Superintendente — RNFs 35.4/36.4/37.4); `ListaAulasPendentes`
reutilizado nas abas Frequência, Acompanhamento e Ranking, em Minha Frequência e no Resumo
do dia (variante "Não realizadas"); Resumo do dia com tags de situação por turma, colunas
por situação e rodapé "Totais (só aulas Consolidadas)" (RNF 38.4 / registro do projeto, 6.10); rótulos
"Aulas consolidadas" nos cards. Conferência do RF3 encontrou o painel do usuário comum
calculando frequência sobre todos os registros do histórico, inclusive de aulas Em aberto;
correção: o histórico (RF34) passou a informar `situacaoAula` (campo aditivo na API, com
asserção no teste existente) e o painel conta só Consolidadas, mantendo o histórico completo
com a tag da aula. Sem migration, sem rota nova.

**Testes automatizados** — `dotnet test`: **81** (o RF34 ganhou uma asserção) ·
`npm run test`: **28 casos, 4 arquivos** (21 + `BotoesExportacao.spec` com 7) ·
`vue-tsc -b` limpo · `vite build` ok.

**Testes manuais:**

1. Exportação por perfil: Admin vê Imprimir + CSV em todas as tabelas; Paula (Professor) vê
   as mesmas abas sem nenhum botão de exportação e sem a aba Resumo do dia (RNF 38.1). ✔
   (print RNF-35.4-professor-sem-exportacao.png)
2. Bloco âmbar "Pendentes de fechamento (2)" nas abas de turma, com data/matéria/professor;
   cards "Aulas consolidadas". ✔
3. Resumo do dia 29/09: tags "1 não realizada(s)" e "1 pendente(s) de fechamento" na turma,
   rodapé só de Consolidadas e as duas listas abaixo da tabela. ✔
   (print RNF-38.4-resumo-dia-situacoes.png)
4. Minha frequência do aluno: "Aulas consolidadas" e pendentes à parte (CSU07). ✔
5. Painel do aluno: 4 cards contando só registros de aulas Consolidadas (5 presenças em 12)
   e coluna "Aula" com a tag de situação; o registro da aula Em aberto de 29/09 aparece no
   histórico e não entra no percentual. ✔ (print RF3-painel-aluno-consolidadas.png)

**Observação registrada para a Etapa 6** (junto com o diálogo de Pessoas): o painel do aluno
usa o histórico completo (sem recorte de período) enquanto Minha Frequência usa 90 dias —
por isso percentuais podem diferir (42% × 30% nos dados de teste); o rótulo "3 Meses" da
tabela do painel não corresponde ao filtro real. Alinhar período ou rótulo.

## Etapa 5.1 — Termo de Uso e Sigilo na API (RF42/RF43) (01/10/2026)

**Escopo.** Texto do termo versionado em código (`Dominio/Termos`), v1.0 vigente desde
01/10/2026, hash SHA-256 normalizado (independente de CRLF):
`9833a0509a1ec51b421e9ddb53d0d05f0dd338bcf8533628ce1d025ddc61ab92`. O texto é de autoria do
autor, com quatro ajustes estruturais do desenvolvimento (metadados e checkbox fora do texto
hasheado; hash e IP citados no parágrafo do registro) e quatro adições incorporadas antes da
aplicação: menção nominal à Lei nº 13.709/2018 (LGPD), compromisso 8 sobre dados de crianças
e adolescentes, cláusula de descumprimento e direitos dos titulares via canal da igreja —
esta última redigida genérica para o texto fixo seguir sem nada dinâmico (RNF 42.7; a
identificação da igreja e os canais vêm do cadastro, exibidos à parte). Endpoints
`GET /api/termo/vigente` (público; com sessão ou ?token= do convite devolve a igreja) e
`POST /api/termo/aceitar` (Meio = Login, idempotente por versão); gates nas RNFs 1.5
(registrar-admin, em transação explícita) e 40.5 (primeiro-acesso, sem consumir o convite
no 400); `termoPendente` no login (2.5/13.4); `aceiteTermo` em meus-dados e usuários (RF43);
registro imutável com versão, hash, meio, IP e data (42.2/42.3/42.5/42.8). Sem migration
(a tabela AceitesTermo existe desde a Etapa 1).

**Testes automatizados** — `dotnet test`: **98 aprovados, 0 falhas** (81 + 17 de
`RF42_TermoTests`; `Etapa0_FumacaTests`, `RF2_TokenSomenteNoCookieTests` e
`RF39_RF40_ConviteTests` passaram a enviar `AceiteTermoVersao` — o gate em ação).

**Testes manuais (Swagger):**

1. `termo/vigente` sem sessão: v1.0, hash conferido, igreja null; logado: igreja com
   nome/e-mail/telefone (RNF 42.7). ✔
2. `registrar-admin` sem aceite → 400 e nada criado; com `"1.0"` → 200,
   `termoPendente: false` (RNF 1.5/42.1). ✔ (print RNF-42.1-400-cadastro-sem-aceite.png)
3. Login de usuária antiga → `termoPendente: true`; aceitar "0.9" → 400; "1.0" → 200
   `meio: Login`; novo login → false; meus-dados e usuários com `aceiteTermo` (2.5/13.4/RF43). ✔
4. `primeiro-acesso` sem aceite válido → 400 e o convite continuou utilizável; com "1.0" →
   200 e senha definida (RNF 40.5). ✔
5. Banco: registros em AceitesTermo com os três meios (CadastroInicial, Login,
   PrimeiroAcesso), hash da v1.0 e IP (42.2/42.5/42.8). ✔
   (print RF42-registro-aceite-hash-meio-ip.png)

**Decisão registrada:** aprovado o filtro global que bloqueia as demais rotas autenticadas
(403) enquanto não houver aceite vigente — entra na 5.2 com teste.

**Aviso até a 5.2:** cadastro inicial e primeiro acesso pelas telas atuais recebem o 400 do
gate (o front ainda não envia o aceite); não demonstrar esses fluxos pelo front.

## Etapa 5.2 — Tela do Termo de Uso e gate global de aceite (RF42, RF43, RNF 2.5, RNF 42.1) — 03/10/2026

**Escopo.** Exigência de aceite da versão vigente do Termo de Uso e Sigilo em todo o sistema:
filtro global na API (`ExigeAceiteTermoFiltro`) devolvendo 403 `{ mensagem, termoPendente: true }`
para contas autenticadas sem aceite, dispensando apenas endpoints públicos (`[AllowAnonymous]`)
e os marcados com `[PermitirSemAceiteTermo]` (termo e logout); no front, tela `/termo` com guarda
global de rotas (`?redirecionar=`), termo embutido no cadastro inicial e no primeiro acesso
(botão desabilitado até o aceite — RNF 42.1), situação do aceite em Meus Dados e coluna Termo
na lista de Usuários (RF43).

**Correção durante a conferência.** O teste `Login_ComCookieDeContaPendente_NaoEhBloqueado`
falhou na primeira execução (Expected: OK / Actual: Forbidden): os endpoints públicos do
`AuthController` eram públicos por omissão (sem `[Authorize]`) e não tinham `[AllowAnonymous]`,
metadado que o filtro usa para dispensá-los. Adicionado `[AllowAnonymous]` às quatro actions
públicas (registrar-admin, login e primeiro-acesso GET/POST); os 108 testes passaram.

**Testes automatizados.**

- API (xUnit): `dotnet test` → **108 aprovados** (98 anteriores + 10 do novo `RF2_GateTermoTests`:
  403 com termoPendente em rotas autenticadas; escrita bloqueada antes de executar; termo e logout
  liberados; liberação imediata após o aceite na mesma sessão; conta com aceite não afetada;
  rotas públicas não exigem aceite; re-login com cookie de conta pendente não é bloqueado).
- Front (Vitest): `npm run test` → **45 aprovados em 7 arquivos** (17 novos: `autenticacaoStore.spec`
  com termoPendente persistido, `guardas.spec` com redirecionamento para /termo, `TermoUsoSigilo.spec`
  com cabeçalho dinâmico e checkbox controlando o botão). `vue-tsc -b` sem erros; `npm run build` ok.

**Testes manuais.**

1. Login de conta sem aceite → levado a `/termo?redirecionar=...`, sem menu; tentativa de navegar
   para `/pessoas` pela barra de endereço volta para `/termo`; sair e entrar de novo mantém a
   pendência. Evidências: `RF42-tela-termo.png`, `RNF-2.5-redirecionamento-termo.png`.
2. Com conta pendente, chamada direta à API pelo console (`GET /api/meus-dados`) → 403 com
   `{ mensagem, termoPendente: true }`. Evidência: `RNF-2.5-403-termo-pendente.png`.
3. Aceite na tela `/termo` → painel liberado na mesma sessão; Meus Dados exibe
   "Versão 1.0, aceito em 03/10/2026 (após o login)". Evidência: `RF43-meus-dados-termo.png`.
4. Cadastro inicial com termo embutido: cabeçalho acompanha o nome da igreja digitado; botão
   "Concluir Cadastro" desabilitado até marcar o aceite; ao concluir, entra direto no painel
   (aceite registrado no cadastro). Evidência: `RNF-42.1-concluir-desabilitado.png`.
5. Convite de primeiro acesso em janela anônima: termo exibido com a igreja do convite (via token,
   sem login); aceite obrigatório para definir a senha; login seguinte entra direto no painel.
   Evidência: `RF42-primeiro-acesso-termo.png`.
6. Lista de Usuários com coluna Termo: "Aceito v1.0" (com data no tooltip) e "Pendente" por conta.
   Evidência: `RF43-usuarios-coluna-termo.png`.

## Etapa 5.3 — Fluxos E2E com Playwright (E2E-01 a E2E-03) — 06/10/2026

**Escopo.** Os três fluxos ponta a ponta do registro do projeto (7.3), num Chromium real
contra a API no ambiente E2E e o front servido pelo Vite: E2E-01 cadastro inicial com termo,
E2E-02 login com termo pendente e E2E-03 ativação por convite. Semente pela própria API
(igreja nova a cada execução — sem SQL e sem limpeza de banco), `storageState` de Admin e
Professor gravados para os fluxos das próximas etapas, seletores por `data-testid`.

**Ambiente.** Banco dedicado `koinoniahub_e2e` (PostgreSQL local; o repositório traz
`docker-compose.e2e.yml` como alternativa na porta 5433), ambiente `E2E` da API
(`appsettings.E2E.json`, perfil `e2e`). Divergências com o esboço do registro do projeto, registradas
no registro do projeto (Etapa 5): `baseURL` http (Vite sem certificado, proxy para a API https) e
ambiente `E2E` em vez de `Testing` (nome já usado pela fábrica dos testes xUnit).

**Execução (06/10/2026).**

- `npm run test:e2e` → **3 passed** (chromium, 1 worker): E2E-01 (1,4s), E2E-02 (1,5s),
  E2E-03 (2,6s). Repetido com `--headed`: 3 passed.
- Suítes existentes inalteradas: `dotnet test` 108; Vitest 45; `vue-tsc -b` e build limpos.
- O que cada fluxo provou: E2E-01 — botão de conclusão desabilitado até o aceite (RNF 42.1),
  cabeçalho do termo acompanhando a igreja digitada (RNF 42.7), entrada direta no painel e
  Meus Dados com "no cadastro inicial"; E2E-02 — conta pendente presa em /termo sem menu,
  403 `{termoPendente:true}` em chamada direta à API (RNF 2.5), aceite liberando a mesma
  sessão e "após o login" em Meus Dados; E2E-03 — termo com a igreja do convite antes de
  qualquer login (via token), aceite obrigatório para definir a senha (RNF 40.5), link de uso
  único (RNF 40.1) e login final sem pendência, com "no primeiro acesso" em Meus Dados.

**Evidência.** `E2E-termo-3-fluxos-verdes.png` (relatório HTML do Playwright).

## Etapa 6.1 — Acabamento de UI (RNF 32.5, RNF 41.3, RF3/RF6, RF34) — 07/10/2026

**Escopo.** Itens de acabamento já previstos no registro do projeto (seção 5, Etapa 6): dica da RNF 32.5 na
chamada; sinalização das linhas de importação ignoradas por nome repetido sem e-mail (RNF 41.3,
`paraConferencia` na API e tag "Conferir" na tela); painel do usuário comum com a mesma janela
(90 dias) e a mesma regra (só Consolidadas) de Minha Frequência, com rótulo "3 Meses" corrigido;
período visível em Minha Frequência; diálogo de histórico de Pessoas com totais só de aulas
Consolidadas e situação da aula por linha. Cálculo dos indicadores centralizado em
`dominio/indicadoresPresenca.ts`. Tela do termo (RNF 42.7) revisada sem alteração.

**Testes automatizados.**

- API (xUnit): `dotnet test` → **108 aprovados** (sem teste novo; `RF41_ImportacaoTests` ganhou
  asserções sobre `ParaConferencia`: nome repetido sem e-mail sinalizado, e-mail repetido não).
- Front (Vitest): `npm run test` → **54 aprovados em 9 arquivos** (45 + `pessoasServico.spec` com
  4 casos do parser do resultado de importação, registro do projeto, 7.2 + `indicadoresPresenca.spec` com 5 casos:
  só Consolidadas, percentual nulo sem aula, janela de 90 dias e limites). `vue-tsc -b` e build limpos.

**Testes manuais.**

1. Chamada de aula Em aberto: dica da RNF 32.5 exibida uma vez acima da tabela, com o texto da
   registro do projeto, 6.10, e placeholder "Justificativa administrativa (opcional)"; em aula Consolidada a dica
   não aparece. Evidência: `RNF-32.5-dica-observacao.png`.
2. Importação de CSV com três linhas (nome existente sem e-mail; e-mail já cadastrado; pessoa nova):
   resumo "Linhas lidas 3 · Criadas 1 · Ignoradas 2 · Erros 0 · Para conferência 1", toast "Linhas
   para conferência", linha sinalizada destacada no topo com "Ignorado" + "Conferir"; e-mail repetido
   só "Ignorado". Evidência: `RNF-41.3-importacao-conferir.png`.
3. Painel do usuário comum × Minha Frequência: cards rotulados "(últimos 90 dias)", mesmo período
   nas duas telas (08/07/2026 a 07/10/2026) e os mesmos números após a consolidação da aula
   (1 consolidada, 1 presença, 0 faltas, 100%); antes da consolidação a aula aparecia no histórico
   como "Em aberto" sem entrar nos totais. Evidência: `RF3-painel-aluno-90-dias.png`.
4. Pessoas → histórico: registro de aula Em aberto aparece com a tag "Em aberto", conta em
   "Registros no histórico" e não em Presenças/Faltas/Frequência. Evidência:
   `RF34-historico-pessoas-consolidadas.png`.

## Etapa 6.2 — Editar Dados da Igreja: RF44 / CSU24 (07/10/2026) · fecha a Etapa 6

**Escopo.** Requisito incluído pelo autor em 06/10/2026 (motivação: o canal de contato exibido
no cabeçalho do Termo de Uso e Sigilo, RNF 42.7). API: `PUT /api/igrejas/{id}` restrito ao
perfil Admin e à própria igreja do token, com validação pelo DTO (`[Required]` no nome,
`[EmailAddress]`, tamanhos); o serviço altera só os cinco campos do requisito (nome, cidade,
UF, e-mail, telefone), sem tocar Endereco/CEP/CNPJ/LogoUrl nem os registros de aceite;
`AtualizadoEm` preenchido pelo contexto. Front: rota `/igreja` (só Admin), item "Igreja" no
menu abaixo de Usuários e tela `PaginaIgreja.vue` no mesmo layout de Meus Dados (Descartar /
Salvar, validação local do nome e do telefone, erros por campo vindos do 400). Decisões no
registro do projeto (Etapa 6).

**Validação automatizada** (ambiente reproduzido a partir do package-lock.json):
`dotnet test` = **113 aprovados, 0 falhas** (108 anteriores + 5 de `RF44_IgrejaTests`:
200 com os campos alterados e `AtualizadoEm` preenchido; 403 para Professor; 403 para id de
outra igreja com a mensagem de isolamento; 400 com `errors.Nome` e `errors.Email`; termo
vigente refletindo o novo contato sem novo aceite) · `vue-tsc -b` limpo · `npm run test` =
**9 arquivos, 54 casos verdes** (MenuLateral cobre o item "Igreja" só para Admin) ·
`vite build` ok.

**Testes manuais (front em `http://localhost:5173`, API `https://localhost:7054`, Admin e
usuário sem perfil Admin):**

1. Admin → menu **Igreja**: campos carregados do banco; alterados e-mail
   (`secretaria@igreja.teste`), telefone e UF (`ro` → `RO` ao digitar) → **Salvar** → toast
   "Os dados da igreja foram atualizados. O Termo de Uso e Sigilo passa a exibir o novo
   contato." e "Última atualização" preenchida; após F5 os valores permanecem (CSU24 fluxo
   principal). ✔ (print RF44-tela-igreja.png)
2. `/termo` logado: cabeçalho "Canal para assuntos relacionados a dados pessoais" já mostra
   `secretaria@igreja.teste · 69999999999`; faixa "Você já aceitou a versão vigente" e botão
   Voltar — nenhum aceite ficou pendente e Meus Dados segue com o aceite original (RNF 44.5).
   A tela de primeiro acesso de um convite em aberto também exibe o novo contato. ✔
   (print RF44-termo-contato-atualizado.png)
3. Nome em branco → "Informe o nome da igreja." sem chamar a API; e-mail `secretariaigreja.teste`
   → **400** da API, mensagem geral "Alguns campos enviados são inválidos..." e
   "E-mail em formato inválido." abaixo do campo; Descartar restaura os valores (RNF 44.3,
   CSU24 FA1). ✔ (print RNF-44.3-400-email-invalido.png)
4. Usuário sem perfil Admin: item Igreja ausente do menu e `/igreja` digitado na barra
   redireciona ao painel; no Swagger, `PUT /api/igrejas/1` → **403** (RNF 44.1, CSU24 FA2).
   ✔ (print RNF-44.1-403-perfil-sem-permissao.png)
5. Admin no Swagger, `PUT /api/igrejas/999` → **403** `{"mensagem": "Acesso permitido apenas
aos dados da própria igreja."}` — recusa antes de consultar o banco (RNF 44.2). `GET
/api/igrejas/1` confirma os valores gravados e `atualizadoEm`. ✔
   (print RNF-44.2-403-outra-igreja.png)

**Observação.** O `PUT` substitui os cinco campos: um corpo parcial enviado pelo Swagger
(sem `cidade`/`estado`) grava `null` nesses campos. A tela envia sempre os cinco, então o
comportamento só aparece em chamada direta à API; registrado aqui para a 7.3 (tabela
CSU → teste) decidir se vale um teste ou um `[Required]` adicional.

**Prints (capítulo de Resultados):** `docs/evidencias/RF44-tela-igreja.png` e
`docs/evidencias/RF44-termo-contato-atualizado.png` (Figura 34 da monografia tem o protótipo;
este é o resultado real).

**Fechamento da Etapa 6.** 6.1 (acabamento: observação da chamada, "Conferir" na importação,
painel/minha frequência em 90 dias, histórico só de aulas consolidadas) e 6.2 (RF44) validadas:
113 xUnit + 54 Vitest + 3 Playwright, build limpo. Próxima: Etapa 7 (7.1 FallbackPolicy +
inventário de autorização + verificação de acesso à turma; 7.2 E2E-04..08; 7.3 tabela
CSU → teste).

## Etapa 6.3 — Responsividade: fluxo do professor a 360 px (08/10/2026)

**Escopo.** Leitura operacional dos RNFs "a interface deve ser responsiva" (RF3, RF5, RF6,
RF20, RF26, RF28, RF35, RF36), no recorte aprovado na avaliação pré-Etapa 7 (registro do projeto, seção 1):
ponto de corte 768 px; até ele a barra lateral sai do fluxo e o mesmo `MenuLateral` abre num
`Drawer` pelo botão da `BarraTopo`; telas do fluxo do professor e do aluno sem rolagem
horizontal da página a 360 × 640 (grades fluidas, colunas secundárias ocultas no celular,
alvo de toque de 40 px na caixa de presença); telas administrativas apenas utilizáveis com
rolagem. Só front e E2E; a API não muda. Decisões no registro do projeto (Etapa 6, 1.3).

**Validação automatizada** (ambiente reproduzido a partir do package-lock.json):
`vue-tsc -b` limpo · `npm run test` = **10 arquivos, 57 casos verdes** (54 + 3 de
`LayoutPrincipal.spec`: menu de desktop no DOM e Drawer fechado; o botão abre o Drawer com
os itens do perfil; navegar fecha) · `vite build` ok · `dotnet test` = **113** (inalterado) ·
`npm run test:e2e` = **8 aprovados** (3 no projeto `chromium` + 5 no projeto `mobile`:
E2E-01, E2E-02 com conta pendente própria e o novo **E2E-M1**, 3 casos — login a 360 px;
professor: painel → Drawer → Minhas Turmas → aulas → chamada → presenças → Meus Dados;
aluno: painel → Minha Frequência — com `semRolagemHorizontal` em cada tela e alvos de toque
verificados). O E2E rodou contra o PostgreSQL local no ambiente `E2E`.

**Testes manuais (DevTools a 360 × 640; Admin, Professor "Paula" e aluno):**

1. Desktop intacto acima de 768 px: barra lateral, sem botão ☰, proporções de Meus Dados e
   painéis iguais às anteriores. ✔
2. Drawer: barra lateral oculta, ☰ no cabeçalho, e-mail com reticências; o Drawer abre com os
   itens do perfil (itens altos) e fecha ao navegar; em 640 × 360 continua em Drawer. ✔
3. Chamada a 360 px (CSU10): Minhas Turmas só com Turma/Vínculo/Ações; aulas só com
   Data/Situação/Ações; diálogo de nova aula cabe; na chamada, Aluno e Presente visíveis sem
   rolar, Observação rolando dentro da tabela; salvar e consolidar com diálogos cabendo na
   tela. ✔
4. Aluno a 360 px (CSU07): painel com os indicadores em duas colunas; Minha Frequência com
   cartões em duas colunas e tabela rolando internamente. ✔
5. Administrativa (Pessoas) a 360 px: abre, tabela rola dentro do container, diálogo de nova
   pessoa a 96 vw — utilizável, sem polimento (fora do critério). ✔ Atendido na Corretiva G5
   (04/11/2026): campos em uma coluna a 360 px, conferido pelo E2E-M4 (diálogos) e pelo E2E-M5
   (páginas).

**Avaliação do autor (09/10/2026).** O critério foi atendido, mas o resultado é uma tela
web comprimida, não uma interface de celular: ação principal cortada na tabela "Aulas em
aberto" do painel do professor, três ou quatro botões só com ícone por aula, ações cortadas
em Matrículas e Matérias. Como é o fluxo que o professor e o PO avaliam na 5.1, a Etapa 6.4
passa a incluir o fluxo operacional no celular (cartões com botão nomeado, chamada tocável
com barra fixa, Página da Turma como centro), com critério estrito — ver
o recorte 6.4 (celular) no registro do projeto.

**Prints (gerados pelo projeto `mobile` e copiados para `docs/evidencias/`):**
`RNF-responsividade-{login, termo, painel-professor, menu-drawer, minhas-turmas, aulas-turma,
chamada, presencas-aula, meus-dados, painel-aluno, minha-frequencia}.png`. Serão regenerados
na 6.4-C.

## Etapa 6.4 — Página da Turma e fluxo operacional no celular (09 a 14/10/2026) · fecha a Etapa 6

**Escopo.** RF20 (Tela de Turma) e a leitura estrita dos RNFs "a interface deve ser responsiva"
para as telas operacionais, conforme o recorte 6.4 (celular) do registro do projeto (aprovado em
09/10/2026 após a avaliação do autor sobre a 6.3): cada item de lista é um cartão com uma ação
principal nomeada, a chamada é tocável com barra Salvar · Consolidar, e nenhuma tela operacional
tem rolagem horizontal, nem interna, a 360 × 640. Cinco entregas: **6.4-A** (09/10) peças
reutilizáveis, Página da Turma com abas como rotas filhas, aba Aulas, Minhas Turmas e painel do
professor em cartões; **6.4-B** (10/10) chamada enxuta nos dois layouts, Presenças, painel do
aluno e Minha Frequência em cartões, voltar hierárquico, "Minha frequência" só para o vínculo
Aluno, Consolidar salvando as pendentes; **corretiva** (12/10) Chamada e Presenças no desktop em
grade de cartões, barra `sticky` sem cobrir o rodapé, severidade `warn` do PrimeVue 4, clique
duplo ignorado; **ajuste** (13/10) bloqueio de 500 ms após a gravação, `overflow` do `<main>` só
retirado na rota da chamada; **6.4-C** (14/10) abas Alunos e Matérias em cartões, contadores do
cabeçalho recontados a partir das abas, "Sem registro" visível desde a carga (campo aditivo
`Registrado` na chamada completa), Consolidar nomeando quem será gravado como ausente (CSU11,
passo 2 com o texto novo), confirmação ao sair ou recarregar com alterações não salvas, diálogos
e avisos globais no tema e dentro da tela do celular, E2E-M1 em modo estrito. Decisões no
registro do projeto (Etapa 6, 1.4 a 1.8).

**Validação automatizada (14/10/2026, ambiente do autor):** `dotnet build` e `dotnet test` =
**114 aprovados** (113 + `ChamadaCompleta_InformaRegistrado_PorMatricula`) · `vue-tsc -b` limpo ·
`npm run test` = **19 arquivos, 102 casos** (66 → 79 na 6.4-B: `chamada.spec` 6, `LinhaChamada.spec`
7; → 82 na corretiva: `usarAcaoUnica.spec` 2, `TagSituacaoAula.spec` +1; → 86 no ajuste:
`usarAcaoUnica` +1, `LayoutPrincipal.spec` +1, `PaginaChamadaAula.spec` 2; → 102 na 6.4-C:
`PaginaChamadaAula.spec` 10, `chamada.spec` 9, `PaginaMatriculasTurma.spec` 2,
`PaginaMateriasTurma.spec` 3) · `npm run build` ok · `npm run test:e2e` = **10 aprovados**
(3 no projeto `chromium` + 7 no projeto `mobile`: E2E-01, E2E-02, os três casos do **E2E-M1**
reescrito — professor: painel → Drawer → Minhas Turmas → Página da Turma com abas Alunos,
Matérias e Aulas em cartões → chamada pelo cartão da aula → "Sem registro" desde a carga e baixa
ao tocar → toque no meio da linha → dois toques crus em Salvar geram um único POST e um único
aviso → confirmação do Consolidar com os nomes dentro da tela → aula consolidada, barra some →
confirmação ao sair → Presenças em cartões → Meus Dados; aluno: painel → Minha Frequência — tudo
com `semRolagemHorizontal` **estrito** (nenhum container interno rola; só a faixa de abas) — e os
dois casos do **E2E-M2**: largura do documento e do `body` = 360 em Pessoas, Usuários, Igreja,
Relatórios, Turmas EBD, Importação aberta, nas quatro abas da turma, na Chamada e nas Presenças).
O E2E rodou contra o PostgreSQL local no ambiente `E2E`.

**Testes manuais (Admin, Professor "Paula" e aluno; 1366 × 768, 1920 × 1080 e 360 × 640):**

1. Página da Turma (RF20): `/departamentos/{id}` abre na aba Aulas; cabeçalho com nome, tipo,
   situação, contadores e equipe; aba Atribuições só para a gestão; voltar leva a Turmas EBD
   (gestão) ou Minhas Turmas (professor); as URLs antigas das abas continuam válidas. ✔
2. Celular: Painel do professor, Minhas Turmas, abas Aulas, Alunos e Matérias em cartões com
   ação principal nomeada e ⋮; "Abrir turma" em todo lugar; aluno sem "Abrir turma" e com
   "Minha frequência" só no vínculo Aluno; contadores do cabeçalho mudam após matricular ou
   criar matéria sem recarregar. ✔
3. Chamada nos dois layouts: topo curto com voltar para a turma (nome da turma no rótulo),
   "Presentes N de M", ⋮ com Recarregar e Limpar, visitantes numa linha, aviso da RNF 32.5 só
   ao abrir "+ observação", uma mensagem por vez; desktop em grade de cartões (3 colunas a
   1366, 5 a 1920) com "Alterações não salvas" / "Tudo salvo" na barra; celular em uma coluna;
   toque em qualquer ponto da linha alterna a presença; barra Salvar · Consolidar visível ao
   rolar e parando acima do rodapé no fim, nas três larguras. ✔
4. Consolidar: com alteração pendente ou aluno sem registro, a confirmação nomeia quem será
   gravado como ausente (lista com rolagem própria, cabendo a 360 px) e "Salvar e consolidar"
   grava e consolida; sem pendência, confirmação simples sem gravação antes; aula consolidada
   fica somente leitura e a barra some; Presenças mostra os listados como Ausente. ✔
5. CSU11 FA1 (recusa da API): aula com aluno matriculado depois da chamada salva → uma única
   mensagem âmbar, linha destacada "Sem registro", nenhuma mensagem vermelha junto. ✔
6. Alterações não salvas: voltar → "Sair da chamada" / "Continuar na chamada"; F5 → aviso do
   navegador; ⋮ → Recarregar → confirmação; sem alteração, nada pergunta. ✔
7. Clique duplo em Salvar (desktop e celular): um único aviso "Chamada salva com sucesso". ✔
8. Etiquetas âmbar (Pendente, Sem registro, Pastor, Convite pendente) e botão Reabrir em âmbar;
   Auxiliar em etiqueta escura. ✔
9. Diálogos e avisos (Consolidar, Marcar não realizada, Reabrir, Remover matrícula, Recarregar
   chamada): título em Merriweather verde escuro, ícone em círculo, botão de confirmação verde,
   recusa contornada; a 360 px dentro da tela com botões empilhados. ✔
10. Telas administrativas a 360 px (Pessoas, Usuários, Igreja, Relatórios, Turmas EBD, Importação,
    abas da turma): `document.documentElement.scrollWidth` = 360; o que for mais largo rola
    dentro do conteúdo; a barra do topo não se move. ✔
11. Painel do professor sem aulas em aberto: "Nenhuma aula em aberto no momento.", sem paginador. ✔

**Prints em `docs/evidencias/`:** `RF20-pagina-turma-desktop.png`; `RF32-chamada-desktop-1920.png`,
`RF32-chamada-alteracoes-nao-salvas.png`, `RF32-chamada-toque-duplo-360.png`,
`RF32-recarregar-com-alteracoes-360.png`; `RF33-chamada-consolidada-desktop.png`;
`RF34-presencas-desktop.png`; `RNF-32.5-dica-observacao.png`; `RNF-32.6-sem-registro-desde-a-carga.png`,
`RNF-32.6-sem-registro-baixa-ao-marcar.png`; `CSU11-FA1-sem-registro-desktop.png`,
`CSU11-passo2-consolidar-nomes-360.png`; `RNF-dialogos-tema-360.png`, `RNF-dialogos-tema-1366.png`;
`RNF-responsividade-usuarios-360.png`, `RNF-responsividade-pessoas-360.png`; e os 15 gerados pelo
projeto `mobile`: `RNF-responsividade-{login, termo, painel-professor, menu-drawer, minhas-turmas,
aulas-turma, turma-alunos, turma-materias, chamada, chamada-consolidar-sem-registro,
chamada-consolidada, presencas-aula, meus-dados, painel-aluno, minha-frequencia}.png`.

**Anotado no registro do projeto:** aplicado em 14/10/2026.

---

## Etapa 6.5 — RF45: editar e excluir aula Em aberto (15/10/2026)

**Escopo.** Seção 6.14 do registro do projeto: `PUT /api/aulas/{id}` e `DELETE /api/aulas/{id}` com a
autorização do cadastro (RNF 45.1: gestão ou atribuição ativa na turma); edição só de aula Em
aberto (45.2), com matéria da mesma turma e professor com atribuição ativa de Professor (45.4);
exclusão só de aula Em aberto e sem nenhum registro de presença (45.5, a mesma condição da 33.7).
Campos aditivos `Conteudo` e `PossuiPresencas` em `AulaRespostaDto` (decisão do autor em
15/10/2026): o primeiro para o diálogo de edição vir preenchido, o segundo para a tela não
oferecer Excluir quando já há chamada (CSU09 FA3). Na aba Aulas, "Editar aula" e "Excluir aula"
entram no ⋮ dos dois layouts, com `visible` pela situação e pelas presenças; o diálogo de nova
aula é reaproveitado em modo edição e ganha o campo "Conteúdo (opcional)" nos dois modos
(RF45 e CSU09 FA1 declaram o conteúdo editável); a exclusão passa pela confirmação comum do
App.vue, sem `acceptClass`. Nenhuma tabela nova.
Decisões no registro do projeto (Etapa 6, 1.9).

**Validação automatizada (15/10/2026, ambiente do autor):** `dotnet build` e `dotnet test` =
**123 aprovados** (114 + `RF45_EditarAulaTests`, 9 casos: editar Em aberto → 200 e GET reflete;
Consolidada → 400; Não realizada → 400; matéria de outra turma → 400; professor sem atribuição
de Professor → 400; Professor de outra turma → 403; excluir sem presenças → 204 e some da
listagem; excluir com presenças → 400 e `possuiPresencas` verdadeiro na listagem; excluir
Consolidada → 400) · `vue-tsc -b` limpo · `npm run test` = **20 arquivos, 105 casos** (102 +
`PaginaAulasTurma.spec` 3: visibilidade de Editar/Excluir nos três estados, edição pelo diálogo
com `atualizarAula` e recontagem do cabeçalho, exclusão pela confirmação comum) · `npm run build`
ok · `npm run test:e2e` = **10 aprovados** (3 no projeto `chromium` + 7 no projeto `mobile`),
E2E-M1 em modo estrito sem alteração. O E2E rodou contra o PostgreSQL local no ambiente `E2E`.

**Testes manuais (professora Paula e Admin; desktop e 360 × 640):**

1. Nova aula com Tema e Conteúdo: aviso "Aula criada com sucesso.", aula Em aberto na lista. ✔
2. ⋮ → Editar aula (CSU09 FA1): diálogo "Editar aula" preenchido com data, matéria, professor,
   tema e conteúdo; tema alterado e salvo → "Aula atualizada com sucesso.", lista atualizada. ✔
3. Validação (RNF 45.3): matéria limpa → aviso âmbar "Selecione a matéria.", diálogo aberto. ✔
4. ⋮ → Excluir aula sem chamada (CSU09 FA2, RNF 45.5): confirmação "Excluir aula" com data e
   matéria, botão "Excluir" verde e "Cancelar" contornado → "Aula excluída com sucesso.", aula
   some, contador "Aulas em aberto" do cabeçalho recontado. ✔
5. Aula Em aberto com chamada salva (CSU09 FA3): ⋮ oferece "Editar aula" e não oferece
   "Excluir aula". ✔
6. Aula Consolidada ou Não realizada (RNF 45.2): ⋮ sem Editar e sem Excluir. ✔
7. Recusa direta pela API (CSU09 FA3 passo 2, Swagger como Admin): PUT em aula Consolidada →
   400 "Somente aulas Em aberto podem ser editadas."; DELETE em aula Em aberto com chamada →
   400 "Uma aula com registros de presença não pode ser excluída."; DELETE em aula Consolidada →
   400 "Somente aulas Em aberto podem ser excluídas.". ✔
8. Matéria de outra turma (RNF 45.4): PUT → 400 "A matéria informada não pertence à turma desta
   aula.". ✔
9. Professor sem atribuição na turma (RNF 45.1): PUT e DELETE → 403. ✔
10. Celular a 360 × 640: diálogo de edição com o campo Conteúdo cabendo na tela; confirmação de
    exclusão dentro da tela com botões empilhados e "Excluir" por cima; sem rolagem horizontal. ✔

**Prints em `docs/evidencias/`:** `RF45-dialogo-nova-aula-conteudo.png`, `RF45-editar-aula-desktop.png`,
`RF45-confirmar-excluir-desktop.png`, `RNF-45.5-sem-excluir-com-presenca.png`,
`RNF-45.2-put-consolidada-400.png`, `RNF-45.2-delete-consolidada-400.png`, `RF45-editar-aula-360.png`,
`RF45-confirmar-excluir-360.png`.

**Observação registrada:** para o Professor, `GET /api/aulas/{id}` de aula inexistente devolve
400 (o guarda de acesso lança antes do serviço); para a gestão, 404. Comportamento anterior à
6.5, não alterado; fica para a 7.1.

**Anotado no registro do projeto:** seção 4 (linha `api/aulas` e RF45 → Atende), seção 5 (linha
6.5 atendida em 15/10/2026), seção 6.14 (ATENDIDA; 9 casos; exclusão → 204), seção 7 (9 casos),
seção 9 (retirar a linha RF45; acrescentar o CSU09 passo 4 com "e, opcionalmente, o tema e o
conteúdo"). Texto completo no registro do projeto (Etapa 6, 1.9).

## Etapa 6.6 — RF12: parentesco derivado na leitura (16 e 17/10/2026)

**Escopo.** Seção 6.15 do registro do projeto, recorte mínimo: o vínculo é gravado uma única vez; na leitura do
cadastro do parente o sistema apresenta o grau inverso (Pai/Mãe → Filho(a); Filho(a) → Pai, Mãe ou
"Pai ou mãe" pelo sexo da pessoa de origem; Irmão(ã) e Cônjuge simétricos; Responsável →
Dependente; texto livre repetido com "(informado no cadastro de X)"), com `derivado: true`, sem
segundo registro, sem migration e sem mudar o DER (RNFs 12.3/12.4; CSU13 passo 2). A derivada é
omitida quando a pessoa já tem registro explícito com a origem. Pelo lado derivado o `DELETE`
devolve 400 "Este vínculo foi registrado no cadastro de X e só pode ser removido por lá." (CSU13
FA1); na tela a linha derivada tem a tag "derivado", não tem o botão de remover e traz um botão ⓘ
que mostra e esconde a explicação na própria linha (sem tooltip nem Popover: nada montado fora da
tabela; funciona no toque; área de toque de 40 px), além de uma nota abaixo da tabela. Vale para `GET /api/pessoas/{id}/parentescos`
(gestão e Professor) e para o DTO reduzido do `GET /api/pessoas/{id}` (11.3). A `DataTable` do
diálogo de Parentescos foi extraída para `TabelaParentescos.vue` (mesma tabela, sem mudança visual
além da tag e do botão oculto); o diálogo "Responsáveis" do Professor ganhou só a tag.
Decisões no registro do projeto (Etapa 6, 1.10).

**Validação automatizada (16/10/2026, ambiente do autor):** `dotnet build` e `dotnet test` =
**136 aprovados** (123 + `RF12_ParentescoDerivadoTests`, 13 casos: Pai e Mãe → Filho(a) com o
`Id` da origem e um só registro no banco; Filho(a) por sexo Masculino → Pai, Feminino → Mãe, sem
sexo → "Pai ou mãe"; Irmão(ã) e Cônjuge simétricos; Responsável → Dependente; texto livre
"Padrinho" → "Padrinho (informado no cadastro de Origem …)"; registro explícito inverso omite a
derivada nos dois cadastros; DELETE pelo lado derivado → 400 e registro preservado, pelo lado de
origem → 204 e a derivada some; DELETE de id inexistente → 404; Professor vê a derivada no DTO
reduzido) · `vue-tsc -b` limpo · `npm run test` = **21 arquivos, 111 casos** (105 +
`TabelaParentescos.spec` 6: explícita com botão; derivada com tag "derivado", sem botão, com o ⓘ
fechado e a nota; ⓘ abre a explicação na própria linha e fecha ao clicar de novo; recarga da
lista fecha a explicação; `remover` emite o item; lista vazia) · `npm run build` ok · `npm run test:e2e` =
**10 aprovados** (3 no projeto `chromium` + 7 no projeto `mobile`), E2E-M1 estrito e E2E-M2 sem
alteração. O E2E rodou contra o PostgreSQL local no ambiente `E2E`.

**Testes manuais (17/10/2026; Admin e professora; desktop e 360 × 640):**

1. Pessoas → Parentescos de Maria (Feminino) → João como "Filho(a)" → Adicionar: "Parentesco
   cadastrado com sucesso.", linha "João — Filho(a)" com botão de remover. ✔
2. Parentescos de João: linha "Maria — Mãe" com a tag "derivado", sem botão de remover, ⓘ no
   lugar e nota "Vínculos marcados como derivado foram registrados no cadastro do parente e só
   podem ser removidos por lá." abaixo da tabela. Clicar no ⓘ mostra, abaixo do relacionamento,
   "Vínculo registrado no cadastro de Maria. Para removê-lo, abra os parentescos dessa pessoa.";
   clicar de novo esconde. Fechar o diálogo e navegar: nenhum balão fica na tela. ✔
3. Origem Masculino (Carlos) → João "Filho(a)": em João, "Carlos — Pai" derivado. Origem sem sexo
   (Ana) → João "Filho(a)": em João, "Ana — Pai ou mãe" derivado. ✔
4. Em Maria: Carlos como "Cônjuge" → em Carlos "Maria — Cônjuge" derivado; Ana como
   "Responsável" → em Ana "Maria — Dependente" derivado; "Padrinho" digitado para João → em João
   "Padrinho (informado no cadastro de Maria)" derivado. ✔
5. Em João, o seletor "Parente" ainda oferece Maria; registrar Maria como "Mãe" faz a derivada
   desaparecer e fica só a linha explícita, com botão. ✔
6. Em Maria, remover o "Filho(a)" com João pela lixeira: some em Maria; em João a linha explícita
   "Mãe" permanece. ✔
7. Swagger como Admin: `GET /api/pessoas/{idJoao}/parentescos` → linhas `derivado: true` com `id`
   igual ao do registro de origem; `DELETE /api/pessoas/{idJoao}/parentescos/{esse id}` → 400
   `{"mensagem":"Este vínculo foi registrado no cadastro de Carlos e só pode ser removido por lá."}`. ✔
8. Professora, aba Alunos → Responsáveis de aluno registrado como parente em outro cadastro: tag
   do tipo derivado seguida da tag "derivado"; `GET /api/pessoas/{idAluno}` →
   `parentescos[].derivado` presente. ✔
9. Celular 360 × 640 (passos 2 e 8): diálogos dentro da tela, sem rolagem horizontal da página;
   tags visíveis; toque no ⓘ abre e fecha a explicação. ✔

**Prints em `docs/evidencias/`:** `RF12-parentesco-origem-explicito.png`,
`RNF-12.3-parentesco-derivado-tag.png`, `RNF-12.3-filho-sem-sexo-pai-ou-mae.png`,
`RNF-12.3-delete-derivado-400.png`, `RNF-12.3-responsaveis-professor-derivado.png`,
`RNF-12.3-parentescos-360.png`.

**Corretivas dos testes manuais (17/10/2026):** (1) o balão do `v-tooltip` do ⓘ ficava preso na
tela ao fechar o diálogo ou recarregar a lista com o mouse em cima (montado no `body`, sem
`mouseleave`); (2) a troca por `title` nativo resolvia o balão, mas não funciona no toque. Solução
final: ⓘ é um botão (`type="button"`, `aria-label`, `aria-expanded`, 40 px) que mostra e esconde a
explicação como texto na própria linha. `TabelaParentescos.spec`: 4 → 6 casos; Vitest 109 → 111.

**Anotado no registro do projeto:** seção 4 (linha `api/pessoas/{id}/parentescos` e RF12 → Atende),
seção 5 (linha 6.6 atendida em 17/10/2026), seção 6.15 (ATENDIDA; microdecisões), seção 7.1
(13 casos), seção 7.2 (`TabelaParentescos.spec`, 6). Texto completo no registro do projeto (Etapa 6, 1.10).

---

## Etapa 7.1 — Autorização: perfil × atribuição, FallbackPolicy, `perfilConta` e 404 uniforme (17 e 18/10/2026)

**Escopo.** Seção 6.16 do registro do projeto e decisões do autor: FallbackPolicy `RequireAuthenticatedUser()` em
`Program.cs` (rota sem atributo nasce protegida; públicos com `[AllowAnonymous]`); RNF 21.4 em
`AutorizacaoEbdServico` (ordem única nos três guardas: o recurso existe para a igreja → perfil
administrativo passa → perfil Professor → atribuição ativa; conta de perfil Usuário com atribuição
ativa → 403 "Esta operação exige perfil Professor ou administrativo."); `perfilConta` aditivo em
`AtribuicaoRespostaDto` (null = sem conta) e tags "Sem conta" / "Conta com perfil Usuário — não
acessa a turma" na coluna Pessoa da tela de Atribuições (RNF 21.5; texto curto "Perfil Usuário —
não acessa a turma" abaixo de 768 px); `POST /api/igrejas` removido (a igreja nasce só pelo RF1);
turma, matéria e aula inexistentes → 404 `{ mensagem }` para qualquer perfil
(`RecursoNaoEncontradoException` + `RecursoNaoEncontradoFiltro`, filtro global como o do termo).
Corretivas dos testes manuais (18/10): `GET /api/meus-dados/minhas-turmas` só devolve vínculos de
atribuição para conta Professor ou administrativa (o vínculo Aluno continua) e a rota
`/departamentos/:id` exige perfil gestor (`requerGestor`): perfil Usuário volta a Minhas Turmas com
um único aviso, em vez de carregar a página e receber cinco 403. Decisões no
registro do projeto (Etapa 7, 1.1).

**Validação automatizada (18/10/2026, ambiente do autor):** `dotnet build` e `dotnet test` =
**146 aprovados** (136 + `RF21_PerfilOperacionalTests`, 10 casos: Usuario com atribuição ativa →
403 com a mensagem da 21.4 em `GET /api/aulas?departamentoId` e em `POST /api/aulas/{id}/presencas`
sem gravar presença; Professor com atribuição → 200; minhas-turmas da conta Usuario só com o
vínculo "Aluno" e do Professor com "Professor"; rota sem atributo → 401 sem sessão e 200 com
sessão; `perfilConta` "Professor", "Usuario" e `null` na mesma listagem; `POST /api/igrejas` → 404
sem gravar; aula, matéria e turma inexistentes → 404 com `mensagem` para Professor e Admin;
`RF45_EditarAulaTests` passou a exigir 404 exato) · `vue-tsc -b` limpo · `npm run test` =
**23 arquivos, 118 casos** (111 + `atribuicoes.spec` 4: sem conta; perfil Usuário; texto curto na
tela compacta; Professor e administrativos sem aviso + `PaginaAtribuicoesDepartamento.spec` 1: tag
só nas linhas sem conta e com perfil Usuário + `guardas.spec` +2: perfil Usuário entrando por uma
aba vai para `/minhas-turmas` com um toast; Professor abre Aulas e continua barrado em Atribuições
sem toast) · `npm run build` ok · `npm run test:e2e` = **10 aprovados** (3 no projeto `chromium` +
7 no projeto `mobile`), E2E-M1 estrito e E2E-M2 sem alteração. O E2E rodou contra o PostgreSQL
local no ambiente `E2E`.

**Dados existentes (registro do projeto, 6.16, "antes de subir"):** consulta executada em 17/10/2026 no banco de
desenvolvimento — 3 atribuições ativas de pessoas sem conta e 2 de conta com perfil Usuario (ambas
da mesma pessoa); as duas foram encerradas na limpeza dos testes manuais.

```sql
SELECT i."Nome" AS igreja, d."Nome" AS turma, p."Id" AS pessoa_id, p."Nome" AS pessoa,
       a."Funcao", u."Id" AS usuario_id, u."Email", u."Perfil", u."Ativo" AS usuario_ativo,
       CASE WHEN u."Id" IS NULL THEN 'Sem conta' ELSE 'Conta com perfil Usuario' END AS situacao
FROM "Atribuicoes" a
JOIN "Pessoas"       p ON p."Id" = a."PessoaId"
JOIN "Departamentos" d ON d."Id" = a."DepartamentoId"
JOIN "Igrejas"       i ON i."Id" = d."IgrejaId"
LEFT JOIN "Usuarios" u ON u."PessoaId" = p."Id"
WHERE a."Ativo" = TRUE AND (u."Id" IS NULL OR u."Perfil" = 'Usuario')
ORDER BY i."Nome", d."Nome", p."Nome";
```

**Testes manuais (17 e 18/10/2026; Admin, professora e conta Usuario X; desktop e 360 × 640):**

1. Admin → turma → aba Atribuições → Nova Atribuição → pessoa X (conta de perfil Usuário),
   Auxiliar → Salvar: "Atribuição criada com sucesso." e a linha de X com a tag âmbar "Conta com
   perfil Usuário — não acessa a turma". ✔
2. Nova Atribuição → pessoa sem usuário → Auxiliar: tag "Sem conta"; a linha da professora (conta
   Professor) sem tag. ✔
3. Celular 360 × 640, aba Atribuições: tabela utilizável com rolagem dentro da aba, página sem
   deslizar; tag "Perfil Usuário — não acessa a turma" em no máximo duas linhas abaixo do nome
   (corretiva 2). ✔
4. Como X: painel do aluno abre; `GET /api/aulas?departamentoId=<turma>` → 403
   `{"mensagem":"Esta operação exige perfil Professor ou administrativo."}`. ✔
5. Como X: `POST /api/aulas/{aula Em aberto}/presencas` → 403 com a mesma mensagem; a chamada,
   aberta pelo Admin, continua sem registro. ✔
6. Professora → Minhas Turmas → Abrir turma → aba Aulas lista normalmente (200). ✔
7. Como professora: `GET /api/aulas/999999`, `GET /api/materias/999999`,
   `GET /api/aulas?departamentoId=999999` → 404 com "Aula não encontrada para esta igreja.",
   "Matéria não encontrada para esta igreja." e "Departamento não encontrado para esta igreja.";
   como Admin, também 404. ✔
8. Aba anônima (sem cookie): `GET /api/atribuicoes` → 401. ✔
9. Admin: `POST /api/igrejas` → 404; a rota não aparece mais no Swagger. ✔
10. Como X, após a corretiva 1: Minhas Turmas mostra a turma só como "Aluno" (sem "Abrir
    turma"); digitar `/departamentos/<id>/aulas` devolve a Minhas Turmas com um único aviso "Sem
    permissão". Limpeza: as duas atribuições de teste encerradas. ✔

**Prints em `docs/evidencias/`:** `RNF-21.5-tag-conta-usuario.png`, `RNF-21.5-tag-sem-conta.png`,
`RNF-21.5-atribuicoes-360.png`, `RNF-21.4-403-post-presencas.png`,
`RNF-21.4-minhas-turmas-usuario.png`, `RNF-21.4-404-aula-inexistente.png`,
`RNF-21.4-404-materia-inexistente.png`, `RNF-2.1-401-sem-sessao.png`,
`RF1-404-post-igrejas-removido.png`. O 403 do `GET /api/aulas?departamentoId` (passo 4) não tem
print próprio: a mesma mensagem está no print do passo 5 e no teste
`ListarAulas_UsuarioComAtribuicaoAtiva_Retorna403`.

**Corretivas dos testes manuais (18/10/2026):** (1) conta Usuário com atribuição abria a Página da
Turma por Minhas Turmas e recebia cinco toasts "Sem permissão" — `ListarMinhasTurmasAsync` filtra os
vínculos de atribuição pelo perfil e a guarda `requerGestor` da rota da turma devolve a Minhas
Turmas com um aviso só; xUnit +1, `guardas.spec` +2. (2) a tag a 360 px quebrava uma palavra por
linha — coluna Pessoa com `min-width: 240px`, tag com `white-space: normal` e texto curto abaixo de
768 px; `atribuicoes.spec` +1. Totais: xUnit 145 → 146; Vitest 115 → 118.

**Inventário das evidências de Segurança (capturadas × faltantes), para a tabela RNF → teste →
evidência do capítulo de Resultados (registro do projeto, 7.5):**

| RNF | Teste automatizado | Evidência |
| --- | --- | --- |
| 2.1 e x.1 "autenticado" (3.1, 4.1, 5.1, 6.1, 9.2, 19.1, 20.1, 23.1, 26.1, 34.1) | RF21 (401 da FallbackPolicy) | ✔ `RNF-2.1-401-sem-sessao.png` |
| 2.2 / 13.2 / 15.4 / 40.3 BCrypt | RF39_RF40 (hash no banco) | faltante: print da coluna `SenhaHash` (sem e-mail real) |
| 2.3 / 40.4 / 42.4 / 44.4 HTTPS | `UseHttpsRedirection` | faltante: print do redirecionamento de `http://localhost:5054` |
| 2.5 gate do termo | RF2_GateTermoTests | ✔ `RNF-2.5-403-termo-pendente.png`, `RNF-2.5-redirecionamento-termo.png` |
| 2.6 Origin | RF2_OrigemTests | ✔ `RNF-2.6-*.png` (2) |
| 4.2 / 5.2 / 6.2 / 34.3 próprios dados | RF34 | ✔ `RNF-34.3-*.png` (2) |
| 8.1, 9.1, 10.1, 12.1, 17.1, 18.1, 21.1, 22.1, 38.1, 41.1 gestão | `[Authorize(Roles)]`; RF44 (403) | ✔ `RNF-44.1-403-perfil-sem-permissao.png` (exemplo da família) |
| 8.2 perfil **e** atribuição; 21.4 | RF21 (403 em leitura e escrita; minhas-turmas) | ✔ `RNF-21.4-403-post-presencas.png`, `RNF-21.4-minhas-turmas-usuario.png` |
| 21.5 sinalização | RF21 (`perfilConta`); Vitest | ✔ `RNF-21.5-*.png` (3) |
| 11.3 | RF11 | ✔ `RNF-11.3-*.png` (2) |
| 13.1, 14.1, 15.1, 16.1, 39.1 só Admin | `[Authorize(Roles="Admin")]` | faltante: um 403 de Professor em `/api/usuarios` (um print para a família) |
| 14.3 | RF14 | ✔ `RNF-14.3-400-ultimo-admin.png` |
| 15.2 / 39.4 | RF39_RF40 | faltante: convite anterior → 404 após gerar o novo |
| 15.3 | RF39_RF40 (404 da rota) | ✔ `RNF-15.3-404-resetar-senha.png` |
| 17.3 / 44.2 isolamento | RF44 (403); RF33 (reabrir de outra igreja, 404) | ✔ `RNF-44.2-403-outra-igreja.png` |
| 21.3 só Professor como responsável | AulaServico; RF45 | faltante: 400 ao criar aula com auxiliar como professor |
| 24.1 a 33.1, 35.1, 37.1, 45.1 "gestão ou atribuição" | RF11/RF34 (Professor fora da turma); RF21 | ✔ `RNF-11.3-403-fora-da-turma.png`, `RNF-34.3-403-fora-da-turma.png` |
| 404 uniforme (turma, matéria, aula) | RF21 | ✔ `RNF-21.4-404-aula-inexistente.png`, `RNF-21.4-404-materia-inexistente.png` |
| 28.3 | RF28 | ✔ `RNF-28.3-disponiveis-dto-reduzido.png` |
| 33.5 | RF33 | ✔ `RNF-33.5-403-reabrir-professor.png` |
| 35.4 / 36.4 / 37.4 exportação | front | ✔ `RNF-35.4-professor-sem-exportacao.png` |
| 39.2 / 39.3 / 40.1 / 40.2 convite | RF39_RF40 | faltante: token exibido uma vez, hash no banco, mensagem de convite já usado |
| 42.1, 42.3, 43.2 | RF42 | ✔ `RNF-42.1-*.png` (2), `RF42-registro-aceite-hash-meio-ip.png`, `RF43-*.png` (2) |
| 44.1 / 44.2 / 44.3 | RF44 | ✔ `RNF-44.1-*`, `RNF-44.2-*`, `RNF-44.3-*.png` |
| 45.2 / 45.5 | RF45 | ✔ `RNF-45.2-*.png` (2) |
| RF1: `POST /api/igrejas` removido | RF21 (404) | ✔ `RF1-404-post-igrejas-removido.png` |

Faltantes (um print cada, opcionais para a banca, a capturar na 7.3 junto com a tabela CSU →
teste): BCrypt no banco; HTTPS; 403 de Professor em `/api/usuarios`; convite anterior invalidado;
21.3; token exibido uma vez e convite já usado (40.2).

**Anotado no registro do projeto:** seção 4 (linhas `api/igrejas`, `api/atribuicoes`,
`api/meus-dados/minhas-turmas` e nota do 404 uniforme; RF21 → Atende), seção 5 (linha 7.1 atendida
em 18/10/2026), seção 6.16 (ATENDIDA; decisões e microdecisões), seção 7.1 (10 casos), seção 7.2
(`atribuicoes.spec` 4, `PaginaAtribuicoesDepartamento.spec` 1, `guardas.spec` 7), seção 9 (POST
igrejas resolvido). Texto completo no registro do projeto (Etapa 7, 1.1).

---

## Etapa 7.2 — Fluxos E2E-04 a E2E-08 e corretiva do dia civil da igreja (18 e 19/10/2026)

**Escopo.** Seção 7.3 do registro do projeto: E2E-04 (chamada até relatório, desktop e projeto `mobile`), E2E-05
(restrições do Professor e conta Usuario com atribuição, RNF 21.4), E2E-06 (reabertura pelo Admin),
E2E-07 (importação CSV, RNF 41.3) e E2E-08 (último administrador, RNF 14.3). A semente cria uma
turma própria por cenário que grava aula; o front só ganhou `data-testid`. **Corretiva descoberta
pelo E2E-04** (18/10, 21h38 locais): a Frequência da turma contava a aula, mas 0 alunos — o período
era lido como dia UTC e a matrícula do próprio dia, depois das 20h, caía no dia seguinte. Correção
(opção A do autor): `RelogioIgreja` lê `Igreja:FusoHorario` (padrão America/Porto_Velho) e converte
dias civis em instantes UTC nos relatórios RF35–RF38 (e RF6) e no "hoje" da pendência de
fechamento; armazenamento continua em UTC. Decisões no registro do projeto (Etapa 7, 1.2).

**Validação automatizada (18/10/2026, 22h14 locais, ambiente do autor):** `dotnet build` limpo e
`dotnet test` = **151 aprovados** (146 + `RF35_FusoHorarioTests`, 5 casos: instantes UTC do dia
local e `HojeLocal` às 21h; `DataCivil` com id Windows; matrícula às 23h locais do dia D entra no
relatório com fim = D; aula de hoje às 21h locais não é pendente na aula, na Frequência e no
Resumo do dia; aula de ontem é — relógio fixo por `FabricaComRelogioFixo`) · `vue-tsc -b` limpo ·
`npm run test` = **23 arquivos, 119 casos** (`situacaoAula.spec` +1: aula de hoje às 21h locais não
é pendente, a de ontem é) · `npm run build` ok · `npm run test:e2e` = **18 aprovados** (10 no
projeto `chromium`: E2E-01 a E2E-03, E2E-04, E2E-05 ×3, E2E-06, E2E-07, E2E-08; 8 no `mobile`:
E2E-01, E2E-02, E2E-04, E2E-M1 ×3, E2E-M2 ×2), contra o PostgreSQL local no ambiente `E2E`.

**O que cada fluxo afirma.** E2E-04: a confirmação de Consolidar nomeia os alunos sem registro e
oferece "Salvar e consolidar" (CSU11 passos 2–4); depois de completar e salvar, consolida e a
Frequência mostra 1 aula consolidada e 2 presenças; no celular, critério estrito em Aulas e Chamada
e largura do documento em Relatórios. E2E-05: menu do Professor sem Pessoas/Usuários/Igreja;
`GET /api/pessoas/{id}` de pessoa fora das turmas → 403 (aluno da turma → 200); sem CSV/Imprimir em
Frequência, Acompanhamento e Ranking; conta Usuario com Auxiliar ativa → 403 em
`GET /api/aulas?departamentoId`, turma só como "Aluno" em Minhas Turmas, sem "Abrir turma", e a
Página da Turma digitada volta a Minhas Turmas com aviso. E2E-06: reabrir preserva as presenças;
corrigir uma e consolidar de novo grava as três como presentes. E2E-07: Criadas 2, Ignoradas 2,
Para conferência 1; reimportar o mesmo arquivo não cria nada. E2E-08: inativar a própria conta →
"Você não pode desativar o seu próprio usuário."; trocar o próprio perfil → mensagem da 14.3; a
conta segue Admin e Ativa (também conferido por PATCH direto → 400).

**Testes manuais (perfil `https`, banco de desenvolvimento):** T1 corretiva do dia civil, após 20h
locais de 18/10 ✔ · T2 chamada até relatório, desktop e 360 px ✔ · T3 restrições do Professor e
conta Usuario ✔ · T4 reabertura ✔ · T5 importação ✔ · T6 último Admin ✔ (a troca de perfil foi para
Pastor; a mensagem da 14.3 é a mesma para qualquer perfil diferente de Admin). As aulas de T2 a T6
têm data 19/10/2026 (testes concluídos na madrugada de 19/10).

**Prints (`docs/evidencias/`):** Playwright, projeto `mobile`: `RNF-responsividade-e2e04-aula-nova.png`,
`-aulas-turma.png`, `-chamada-incompleta-confirmacao.png`, `-chamada-completa.png`,
`-chamada-consolidada.png`, `-relatorio-frequencia.png`. Manuais: `RF35-relatorio-matricula-noite.png`,
`RNF-31.3-aula-hoje-nao-pendente.png`, `CSU11-confirmacao-sem-registro.png`,
`CSU15-frequencia-apos-consolidar.png` (gravado na 7.2 como `CSU12-…`; renomeado na 7.3, porque a Frequência da turma é o CSU15), `RNF-21.4-usuario-com-atribuicao-minhas-turmas.png`,
`RNF-35.4-professor-sem-exportacao.png`, `CSU11-reabrir-preserva.png`, `CSU11-reconsolidada.png`,
`RNF-41.3-importacao-conferencia.png`, `RNF-14.3-perfil-ultimo-admin.png`.

**Anotado no registro do projeto:** seção 7.3 (linha do E2E-04 reescrita para o comportamento atual do
CSU11; E2E-05 a E2E-08 ✔ 7.2), critério de data (linha 285: "hoje (UTC)" → dia civil da igreja,
fuso configurável, armazenamento em UTC), seção 5 (linha 7.2 atendida em 18/10/2026), seções 7.1 a
7.3 (`RF35_FusoHorarioTests` 5; `situacaoAula.spec` +1; projeto `mobile` com E2E-04) e totais
(151 · 119 · 18). Texto completo no registro do projeto (Etapa 7, 1.2).

---

## Etapa 7.3 — Resultados: tabela CSU → teste, testes de Segurança e roteiros de evidência (19 a 22/10/2026)

**Escopo.** Registro do projeto, seção 5 (linha 7.3), 6.17 e 7.5: (a) `docs/resultados.md` com a tabela
CSU → teste → resultado (CSU01–CSU24) e as tabelas RNF → teste → evidência de Segurança e de
Confiabilidade; (b) `RF44_IgrejaTests.Atualizar_CampoOmitido_ViraNulo` e os xUnit que as evidências
faltantes do inventário da 7.1 exigiam (a regra existia, o teste não); (c) roteiro de cópia e
restauração (seção 6.17); (d) roteiros das evidências de Segurança faltantes. Nenhuma regra de
negócio, rota ou tela mudou. Levantamento: inventário dos 151 xUnit, 119 Vitest e 18 Playwright,
dos testes manuais e dos 104 prints; cada citação da tabela foi conferida no arquivo real.

**Validação automatizada (19/10/2026, ambiente do autor):** `dotnet build` limpo e `dotnet test` =
**168 aprovados** (151 + 17: `RF44_IgrejaTests.Atualizar_CampoOmitido_ViraNulo` — PUT só com o Nome
deixa Cidade, Estado, Email e Telefone nulos; `RF1_CadastroInicialTests.RegistrarAdmin_GravaSenhaSoComoHashBCrypt`
— 1.2/2.2; `RF13_UsuarioTests.Criar_ComSenhaInformada_GravaSoHashBCrypt` — 13.2, hash `$2x$`, 60
caracteres, custo ≥ 10, sem a senha, `Verify` e login; `RF13_UsuarioTests.RotasDeUsuarios_ComoProfessor_Retorna403`
— GET, POST e PATCH de `/api/usuarios` como Professor → 403 sem gravar (13.1/14.1/16.1);
`RF2_HttpsTests.RequisicaoHttp_RedirecionaParaHttps_Retorna307` — http → 307 com `Location`
https (1.4/2.3/40.4/42.4/44.4); `RF21_PerfilOperacionalTests.CriarAula_ResponsavelComAtribuicaoDeAuxiliar_Retorna400`
— Auxiliar como responsável → 400 sem gravar, Professor → 201 (21.3);
`RF39_RF40_ConviteTests.ListarEObter_AposGerarConvite_NaoDevolvemToken` — 39.2;
`RF39_RF40_ConviteTests.Ativar_ContaInativa_Retorna400` — 40.2, nada consumido nem gravado; e,
apontados pela verificação do `resultados.md`: `RF13_UsuarioTests.ListarUsuarios_ComoPastorOuSuperintendente_Retorna403`,
`RF33_ReabrirAulaTests.Reabrir_ComoPastorOuSuperintendente_Retorna403` e
`RF44_IgrejaTests.Atualizar_ComoPastorOuSuperintendente_Retorna403` (2 casos cada: "restrita ao
Administrador" vale também contra os outros perfis administrativos — 13.1/16.1, 33.5, 44.1) e
`RF21_PerfilOperacionalTests.OperarTurma_ContaProfessorComAtribuicaoDeAuxiliar_Permitido` — conta
Professor de função Auxiliar lista e cadastra aula, primeira parte da 21.3). Todos verdes na
primeira execução: nenhum revelou defeito.

**Corretiva de 20/10/2026 (decisões do autor sobre as divergências da tabela CSU → teste):**
Histórico de presenças do aluno na aba Alunos da Página da Turma (CSU14), aviso "Este recurso é
restrito a administradores." na guarda `requerAdmin` (CSU24 FA2), convite pendente descartado ao
inativar a conta (RNF 40.2) e 403 por perfil com corpo `{ mensagem }` ("Você não tem permissão para
esta operação."). Validação: `dotnet build` limpo e `dotnet test` = **169 aprovados** (170 após a revisão, abaixo; 168 + 1:
`Ativar_ContaInativa_Retorna400` deu lugar a `Inativar_DescartaConvitePendente_EReativarNaoORecria`
— gera convite → inativa → hash e validade nulos, tag some → reativa → link antigo recusado como
inválido → convite novo funciona — e a `Ativar_ContaInativadaForaDaApi_Retorna400`, conta inativada
direto no banco, defesa em profundidade; `RF13_UsuarioTests` passou a conferir a mensagem do 403)
· `vue-tsc -b` limpo · `npm run test` = **24 arquivos, 126 casos** (119 + `DialogHistoricoPresencas.spec`
4: carrega ao abrir e conta só Consolidadas; cartões no celular do mais recente ao mais antigo;
tabela no desktop; fechado não carrega + `PaginaMatriculasTurma.spec` +1: Histórico pelo ⋮ abre o
diálogo e carrega pela pessoa do aluno, inclusive matrícula inativa + `guardas.spec` +2: Professor
em `/igreja` volta ao Painel com um único aviso; Admin abre sem aviso) · `npm run build` ok ·
`npm run test:e2e` = **18 aprovados** (10 `chromium` + 8 `mobile`). Revisão independente do diff da
corretiva apontou dois defeitos, corrigidos antes do fechamento: reativar uma conta
inativada por outro caminho (ou antes da corretiva) revivia o convite antigo — agora o convite só
sobrevive quando a conta estava ativa e continua ativa (`Reativar_ContaInativadaForaDaApi_DescartaConviteAntigo`,
xUnit **170**); e Esc fechava o diálogo do histórico durante o carregamento, deixando a resposta em
voo preencher o histórico da próxima pessoa — agora `closeOnEscape` acompanha o carregamento e uma
resposta atrasada é descartada.

### Roteiro C — Cópia e restauração dos dados (registro do projeto, 6.17; monografia 5.1, Confiabilidade)

Faz uma cópia do banco de desenvolvimento `koinoniahub` no formato custom do `pg_dump`, restaura
num banco novo `koinoniahub_restaurado`, sobe a API apontada para ele e confere login, listagem e
escrita. **Nenhuma senha vai para arquivo**: ela é digitada uma vez por terminal e fica só na
variável de ambiente da sessão. **O arquivo da cópia fica fora do repositório e fora do OneDrive**
(`%LOCALAPPDATA%`), porque contém dados pessoais e os hashes das senhas.

**Preparação.** Feche a API e o front se estiverem rodando (a API restaurada usa a mesma porta).
Se o banco de desenvolvimento tiver nomes reais de membros, borre-os nos prints 5 e 6 (o registro do projeto
pede evidência só com dados fictícios).

**C1 — Terminal A (PowerShell): variáveis, senha e contagens na origem.**

```powershell
$pg    = "C:\Program Files\PostgreSQL\18\bin"
$pasta = Join-Path $env:LOCALAPPDATA "koinoniahub-copia"
New-Item -ItemType Directory -Force $pasta | Out-Null
$dump  = Join-Path $pasta ("koinoniahub-" + (Get-Date -Format "yyyyMMdd-HHmm") + ".dump")
$sql   = Join-Path $pasta "contagens.sql"
$seg   = Read-Host "Senha do usuario postgres" -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($seg))
@'
SELECT current_database() AS banco,
       (SELECT count(*) FROM "Igrejas")       AS igrejas,
       (SELECT count(*) FROM "Pessoas")       AS pessoas,
       (SELECT count(*) FROM "Usuarios")      AS usuarios,
       (SELECT count(*) FROM "Departamentos") AS turmas,
       (SELECT count(*) FROM "Aulas")         AS aulas,
       (SELECT count(*) FROM "Presencas")     AS presencas,
       (SELECT count(*) FROM "AceitesTermo")  AS aceites;
SELECT max("MigrationId") AS ultima_migration FROM "__EFMigrationsHistory";
SELECT count(*) AS pessoa_restauracao_73 FROM "Pessoas" WHERE "Nome" = 'Restauracao 7.3';
'@ | Set-Content -Encoding ascii $sql
& "$pg\psql.exe" -h localhost -p 5432 -U postgres -d koinoniahub -f $sql
```

Esperado: `banco = koinoniahub`, as sete contagens, a última migration aplicada e
`pessoa_restauracao_73 = 0`. **Print 1:** `Confiabilidade-restauracao-1-contagens-origem.png`.

**C2 — Cópia (`pg_dump`, formato custom).**

```powershell
& "$pg\pg_dump.exe" -h localhost -p 5432 -U postgres -d koinoniahub -F c -f $dump
"pg_dump terminou com codigo $LASTEXITCODE"
Get-Item $dump | Select-Object Name, Length, LastWriteTime
& "$pg\pg_restore.exe" --list $dump | Select-Object -First 12
```

Esperado: código `0`; o arquivo `.dump` com tamanho maior que zero; no cabeçalho da listagem,
`Format: CUSTOM` e `dbname: koinoniahub`. **Print 2:** `Confiabilidade-restauracao-2-pg-dump-custom.png`.

**C3 — Banco novo e restauração (`pg_restore`).**

```powershell
& "$pg\dropdb.exe"   -h localhost -p 5432 -U postgres --if-exists koinoniahub_restaurado
& "$pg\createdb.exe" -h localhost -p 5432 -U postgres koinoniahub_restaurado
& "$pg\pg_restore.exe" -h localhost -p 5432 -U postgres -d koinoniahub_restaurado --no-owner --exit-on-error $dump
"pg_restore terminou com codigo $LASTEXITCODE"
```

Esperado: nenhuma mensagem de erro e código `0`. **Print 3:** `Confiabilidade-restauracao-3-pg-restore.png`.

**C4 — Contagens no banco restaurado.**

```powershell
& "$pg\psql.exe" -h localhost -p 5432 -U postgres -d koinoniahub_restaurado -f $sql
```

Esperado: `banco = koinoniahub_restaurado` e **os mesmos números do C1**, a mesma última migration
e `pessoa_restauracao_73 = 0`. **Print 4:** `Confiabilidade-restauracao-4-contagens-restaurado.png`
(de preferência ao lado do print 1).

**C5 — Terminal B: API apontada para o banco restaurado.** A variável de ambiente
`ConnectionStrings__Postgres` vale só neste terminal e tem precedência sobre os *user-secrets* do
ambiente Development; nenhum `appsettings` é tocado.

```powershell
cd C:\Users\burst\OneDrive\Desktop\TCC-KOINONIAHUB\api\KoinoniaHub.API
$seg = Read-Host "Senha do usuario postgres" -AsSecureString
$s   = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($seg))
$env:ConnectionStrings__Postgres = "Host=localhost;Port=5432;Database=koinoniahub_restaurado;Username=postgres;Password=$s"
Remove-Variable s, seg
dotnet run --launch-profile https
```

Esperado: `Now listening on: https://localhost:7054`.

**C6 — Terminal C: front, login e listagem.** `cd web; npm run dev`. No navegador,
http://localhost:5173 → entrar com o Admin de desenvolvimento (o mesmo de sempre). Esperado: o
Painel abre. Menu **Pessoas**. Esperado: a mesma lista do sistema antes da cópia. **Print 5:**
`Confiabilidade-restauracao-5-login-listagem.png` (Pessoas com o usuário logado no topo); e o
console do Terminal B com a API no ar apontada para o banco restaurado:
`Confiabilidade-restauracao-5-api-no-banco-restaurado.png`.

**C7 — Escrita vai para o banco restaurado.** Pessoas → **Nova Pessoa** → Nome
`Restauracao 7.3` (sem acento) → **Salvar**. Esperado: aviso de sucesso e a linha na lista. No
Terminal A:

```powershell
& "$pg\psql.exe" -h localhost -p 5432 -U postgres -d koinoniahub_restaurado -f $sql
& "$pg\psql.exe" -h localhost -p 5432 -U postgres -d koinoniahub -f $sql
```

Esperado: no restaurado, `pessoas` = C4 + 1 e `pessoa_restauracao_73 = 1`; no original, os números
do C1 e `pessoa_restauracao_73 = 0`. Prova que a API lê e grava no banco restaurado. **Print 6:**
`Confiabilidade-restauracao-6-escrita-no-restaurado.png` (as duas saídas).

**C8 — Limpeza.** Terminal B: Ctrl+C e `Remove-Item Env:ConnectionStrings__Postgres`. Terminal A:
`Remove-Item Env:PGPASSWORD`; opcional `& "$pg\dropdb.exe" -h localhost -U postgres koinoniahub_restaurado`.
Apague o `.dump` quando os prints estiverem salvos (`Remove-Item $dump`), ou guarde-o fora de
pastas sincronizadas. Nunca coloque o `.dump` no repositório.

### Roteiros D1 a D10 — Evidências faltantes (Segurança, D1–D8, do inventário da 7.1; corretiva de 20/10, D9–D10)

**Preparação comum.** API: `cd api/KoinoniaHub.API; dotnet run --launch-profile https` (banco de
desenvolvimento). Front: `cd web; npm run dev`. Contas: o Admin de desenvolvimento e um Professor
com o termo já aceito. pgAdmin → Query Tool no banco `koinoniahub` (ou `psql`). Os links de
convite são abertos numa **janela anônima** (Ctrl+Shift+N), porque `/primeiro-acesso` não abre
com sessão. Os links levam o token em claro: **borre o trecho depois de `token=`** em todo print.
Os roteiros reaproveitam contas uns dos outros; execute na ordem.

**D1 — Conta por convite e token exibido uma vez (CSU19; RNFs 39.2 e 39.3).**
1. Admin → **Pessoas** → **Nova Pessoa** → Nome `Teste 7.3 Convite`, E-mail
   `teste73.convite@exemplo.test` → **Salvar**. Esperado: a pessoa na lista.
2. **Usuários** → **Novo Usuário** → Pessoa `Teste 7.3 Convite`; E-mail em branco (usa o da
   pessoa); Perfil `Usuario`; **sem** marcar "Definir a senha manualmente" → **Salvar**. Esperado:
   aviso "Usuário criado. Envie o link de convite para a pessoa definir a senha." e o diálogo
   **Convite de primeiro acesso** com o link, o botão de copiar, **Enviar pelo WhatsApp** e o aviso
   "…Por segurança, ele é exibido apenas agora…". Copie o link (ícone de copiar) para o Bloco de
   Notas como **Link 1**. **Print:** `RNF-39.2-token-exibido-uma-vez.png`.
3. **Fechar** → **Recarregar**. Esperado: a linha com as tags "Ativo" e "Convite pendente"; o link
   não aparece em lugar nenhum da tela.
4. F12 → **Console**:
   `console.table((await (await fetch('/api/usuarios')).json()).map(u => ({ id: u.id, perfil: u.perfil, convitePendente: u.convitePendente, conviteToken: u.conviteToken })))`
   Esperado: `conviteToken` = `null` em todas as linhas; `convitePendente` = `true` na conta nova.
   **Print:** `RNF-39.2-listagem-sem-token.png`.
5. pgAdmin:
   `SELECT "Id", left("ConviteTokenHash", 8) AS inicio_hash, length("ConviteTokenHash") AS tamanho, "ConviteTokenHash" ~ '^[0-9a-f]{64}$' AS sha256_hex, "ConviteExpiraEm" - now() AS validade FROM "Usuarios" WHERE "ConviteTokenHash" IS NOT NULL ORDER BY "Id";`
   Esperado: `tamanho = 64`, `sha256_hex = true`, validade de cerca de 7 dias; o início do hash não
   aparece no link. **Print:** `RNF-39.3-hash-convite-no-banco.png`.

**D2 — Convite novo invalida o anterior (CSU20; RNFs 15.2 e 39.4).**
1. Usuários → linha `Teste 7.3 Convite` → botão de convite (ícone de envio). Esperado: diálogo com
   um link **diferente** do Link 1. Copie como **Link 2** → Fechar.
2. Janela anônima → cole o **Link 1**. Esperado: "Convite inválido ou já utilizado. Solicite um
   novo link ao administrador." e o botão **Ir para o login**. **Print:**
   `RNF-39.4-convite-anterior-invalidado.png`.
3. Na mesma janela, cole o **Link 2**. Esperado: "Olá, Teste 7.3 Convite!" com os campos de senha
   e o termo. Não conclua (é o D3).

**D3 — Convite já utilizado e convite de conta inativa (RNFs 40.1 e 40.2).**
1. Na janela anônima, com o Link 2: Nova senha `Teste@2026`, confirmação `Teste@2026`, marque o
   aceite do termo → **Definir senha e concluir**. Esperado: "Senha definida com sucesso!".
2. Cole o **Link 2** de novo. Esperado: "Convite inválido ou já utilizado. Solicite um novo link
   ao administrador.". **Print:** `RNF-40.2-convite-ja-utilizado.png`.
3. Admin → Usuários → botão de convite da conta `Teste 7.3 Convite` → copie como **Link 3** →
   Fechar.
4. Lápis (Editar) da mesma conta → Status **Inativo** → **Salvar**. Esperado: "Usuário atualizado
   com sucesso." e a tag "Inativo".
5. Janela anônima → cole o **Link 3**. Esperado (corretiva de 20/10: inativar descarta o convite):
   "Convite inválido ou já utilizado. Solicite um novo link ao administrador.". **Print:**
   `RNF-40.2-convite-conta-inativa.png`. Em Usuários, a linha da conta ficou sem a tag "Convite
   pendente" e com o botão de convite desabilitado (`RNF-40.2-conta-inativa-sem-convite-pendente.png`).
6. Editar → Status **Ativo** → Salvar. Esperado: a conta volta a Ativo **sem** a tag "Convite
   pendente" (`RNF-40.2-conta-reativada-sem-convite.png`); o Link 3 continua recusado (cole-o de
   novo na janela anônima: `RNF-40.2-convite-apos-reativar-recusado.png`). Para a pessoa definir a
   senha, o Admin gera um convite novo pelo botão de convite.

**D4 — Senha só como hash BCrypt (RNFs 1.2, 2.2, 13.2, 15.4, 40.3; seção 4.8).**
1. Pessoas → Nova Pessoa → `Teste 7.3 Senha`, E-mail `teste73.senha@exemplo.test` → Salvar.
2. Usuários → Novo Usuário → Pessoa `Teste 7.3 Senha`; Perfil `Usuario`; **marque** "Definir a
   senha manualmente (em vez de gerar link de convite)"; Senha inicial `Teste@2026` → **Salvar**.
   Esperado: "Usuário criado com sucesso.".
3. pgAdmin, consulta A (sem e-mail e sem o hash inteiro):
   `SELECT "Id", "Perfil", left("SenhaHash", 7) AS prefixo, split_part("SenhaHash", '$', 3) AS custo, length("SenhaHash") AS tamanho FROM "Usuarios" ORDER BY "Id";`
   Esperado em todas as linhas — inclusive o Admin do cadastro inicial (1.2/2.2), a conta do passo
   2 (13.2) e a conta do D3, que definiu a senha pelo convite (15.4/40.3): prefixo `$2a$11$` (ou
   `$2b$11$`), custo `11` (≥ 10) e tamanho `60`.
   Consulta B:
   `SELECT count(*) FILTER (WHERE "SenhaHash" !~ '^\$2[aby]\$[0-9]{2}\$.{53}$') AS fora_do_formato_bcrypt, count(*) FILTER (WHERE position('Teste@2026' in "SenhaHash") > 0) AS contem_a_senha FROM "Usuarios";`
   Esperado: `0` e `0`. **Prints:** `RNF-2.2-senhahash-bcrypt-no-banco.png` (consulta A) e
   `RNF-2.2-senhahash-bcrypt-contagem.png` (consulta B).
4. Sair → entrar com `teste73.senha@exemplo.test` / `Teste@2026`. Esperado: abre a tela do termo
   (aceite pendente, RNF 13.4) — o hash confere a senha. **Print:**
   `RNF-13.4-login-senha-manual-termo-pendente.png`. Sair.

**D5 — 403 de Professor em `/api/usuarios` (RNFs 13.1, 14.1, 16.1).**
1. Entrar como Professor. Esperado: menu sem "Usuários".
2. F12 → **Network** (limpar) → **Console**:
   `const r = await fetch('/api/usuarios'); console.log(r.status, await r.json())`
   Esperado: `403 {mensagem: 'Você não tem permissão para esta operação.'}` (corretiva de 20/10:
   o 403 por perfil traz `{ mensagem }`) e a linha `usuarios` com Status 403 na aba Network.
   **Prints:** `RNF-13.1-403-professor-api-usuarios.png` (Console) e
   `RNF-13.1-403-professor-api-usuarios-network.png` (aba Network).
3. Opcional (14.1):
   `const p = await fetch('/api/usuarios/1', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ Perfil: 'Admin' }) }); console.log(p.status, await p.json())`
   Esperado: `403` com a mesma mensagem. Sair.

**D6 — Auxiliar não pode ser o professor responsável (RNF 21.3).**
1. Admin → Pessoas → Nova Pessoa `Teste 7.3 Auxiliar` (sem e-mail) → Salvar.
2. **Turmas EBD** → abrir uma turma de teste que tenha Professor e matéria ativa → aba
   **Atribuições** → **Nova Atribuição** → Pessoa `Teste 7.3 Auxiliar`, Função `Auxiliar` →
   **Salvar**. Esperado: a linha com a função Auxiliar (e a tag "Sem conta", RNF 21.5). Anote o id
   da turma na URL (`/departamentos/<id>/atribuicoes`).
3. Aba **Aulas** → **Nova Aula** → abra o seletor **Professor**. Esperado: só pessoas com
   atribuição de Professor; o Auxiliar não aparece. **Print:** `RNF-21.3-seletor-so-professores.png`
   (seletor aberto). Cancelar.
4. Console (troque `<id>` pelo id da turma):
   `const t = <id>; console.table((await (await fetch('/api/materias?departamentoId=' + t)).json()).map(m => ({ id: m.id, nome: m.nome }))); console.table((await (await fetch('/api/atribuicoes/departamento/' + t)).json()).map(a => ({ pessoaId: a.pessoaId, nome: a.pessoaNome, funcao: a.funcao })))`
   Anote o id da matéria e o `pessoaId` do Auxiliar.
5. Console:
   `const r = await fetch('/api/aulas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ Data: new Date().toISOString(), MateriaId: <id da matéria>, ProfessorId: <pessoaId do Auxiliar>, Tema: 'Teste RNF 21.3' }) }); console.log(r.status, await r.json())`
   Esperado: `400 {mensagem: 'Professor não encontrado ou sem atribuição ativa de Professor neste departamento.'}`.
   **Print:** `RNF-21.3-400-auxiliar-responsavel.png` (Console e Network).
6. Aba Aulas → **Recarregar**. Esperado: nenhuma aula "Teste RNF 21.3". Limpeza: aba Atribuições
   → encerrar a atribuição de Auxiliar.

**D7 — Redirecionamento para HTTPS (RNFs 1.4, 2.3, 40.4, 42.4, 44.4).**
1. Com a API no perfil `https` (escuta em `https://localhost:7054` e `http://localhost:5202`), num
   PowerShell: `curl.exe -i http://localhost:5202/api/termo/vigente` (use `curl.exe`, não o alias
   `curl`, e sem `-L`). Esperado: primeira linha `HTTP/1.1 307 Temporary Redirect` e o cabeçalho
   `Location: https://localhost:7054/api/termo/vigente`. **Print:** `RNF-2.3-redirecionamento-https.png`.
2. Opcional: logado no front, F12 → **Application** → Cookies → `http://localhost:5173` →
   `kh_token`: HttpOnly e Secure marcados (borre a coluna Value, que é o JWT). **Print:**
   `RNF-2.3-cookie-secure-httponly.png`.

**D8 — Sem "Excluir aula" quando há presença (RNF 45.5; print citado na 6.5 e ausente da pasta).**
1. Professor ou Admin → turma de teste → aba Aulas → **Nova Aula** (data de hoje, matéria,
   professor) → Salvar → **Fazer chamada** → marque um aluno → **Salvar chamada**.
2. Voltar à aba Aulas → ⋮ da aula. Esperado: "Ver presenças registradas", "Editar aula",
   "Consolidar chamada" e "Marcar como Não realizada", **sem** "Excluir aula". **Print:**
   `RNF-45.5-sem-excluir-com-presenca.png` (menu aberto).

**D9 — Histórico de presenças do aluno pelo Professor, na aba Alunos (CSU14; corretiva de 20/10).**
1. Entrar como Professor → Minhas Turmas → **Abrir turma** → aba **Alunos**. Na linha de um aluno
   que tenha presenças em aula Consolidada, clique no botão de calendário ("Histórico de
   presenças"). Esperado: diálogo "Histórico de Presenças - <nome>" com os cinco indicadores
   (Aulas consolidadas, Presenças, Faltas, Frequência, Registros no histórico), a nota do CSU07 e
   a tabela com Data, Turma, Matéria, Presença, Aula e Observação; só aulas das turmas do
   Professor aparecem (RNF 34.3). **Print:** `CSU14-historico-aluno-professor-desktop.png`.
2. Fechar. F12 → Ctrl+Shift+M → Responsive 360×640 → recarregue a aba Alunos. No cartão do mesmo
   aluno, ⋮ → **Histórico de presenças** (menu aberto: `CSU14-historico-menu-360.png`). Esperado:
   o mesmo diálogo com os registros em cartões (data · turma no título; tags Presente/Ausente e
   situação da aula; matéria e observação), "Mostrar mais" quando houver mais de dez, e nada
   rolando para o lado. **Print:** `CSU14-historico-aluno-professor-360.png`.
3. Opcional: num cartão de matrícula inativa, o ⋮ oferece só o histórico, sem "Remover matrícula".

**D10 — Rota só do Admin digitada por outro perfil (CSU24 FA2; corretiva de 20/10).**
1. Logado como Professor (desktop), digite `http://localhost:5173/igreja` na barra de endereço e
   dê Enter. Esperado: volta ao Painel e aparece um único aviso "Sem permissão — Este recurso é
   restrito a administradores.". **Print:** `CSU24-FA2-aviso-restrito-admin.png` (com o aviso
   visível).
2. Repita com `/usuarios`. Esperado: o mesmo aviso. Entre como Admin e abra Igreja pelo menu.
   Esperado: abre sem aviso.

### Resultado dos roteiros (22/10/2026)

C ✔ · D1 ✔ · D2 ✔ · D3 ✔ · D4 ✔ · D5 ✔ · D6 ✔ · D7 ✔ (com o opcional do cookie) · D8 ✔ · D9 ✔ ·
D10 ✔ — executados pelo autor em 22/10/2026, todos com o resultado esperado. Prints em
`docs/evidencias/`: os nomes dos roteiros (30 arquivos no total) mais os extras
`RNF-2.2-senhahash-bcrypt-contagem.png` (D4, consulta B), `RNF-13.4-login-senha-manual-termo-pendente.png`
(D4, passo 4), `RNF-13.1-403-professor-api-usuarios-network.png` (D5),
`RNF-40.2-conta-inativa-sem-convite-pendente.png`, `RNF-40.2-conta-reativada-sem-convite.png` e
`RNF-40.2-convite-apos-reativar-recusado.png` (D3, passos 5 e 6), `CSU14-historico-menu-360.png`
(D9), `RNF-2.3-cookie-secure-httponly.png` (D7, opcional) e
`Confiabilidade-restauracao-5-api-no-banco-restaurado.png` (C5). Em `docs/resultados.md`, a coluna
Evidência passou a ✔, o CSU19 passou a Aprovado (15 Aprovados e 9 Parciais) e a cópia e restauração,
a Aprovado (Confiabilidade 20 de 20).

---

## SonarCloud — primeira análise (22 e 23/10/2026)

**Escopo.** Próximo passo fora das etapas (registro do projeto, seção 5): análise estática da API e do front
no SonarCloud, por GitHub Actions. Nenhuma regra de negócio, rota, contrato ou tela mudou, e nenhum
arquivo de código foi alterado. Monorepo com dois projetos na organização `dannkes1`
(`dannkes1_tcc-koinoniahub_api` e `dannkes1_tcc-koinoniahub_web`, públicos, análise automática
desligada). Arquivos: `.github/workflows/sonarcloud.yml` (jobs `api` e `web`, em push e pull request
para a main), `web/sonar-project.properties`, `coverlet.collector` 10.1.0 no projeto de testes e
`TestResults/` e `.sonarqube/` no `.gitignore` (commits `d5d556b` e `c482d3d`). Migrations fora da
análise da API (decisão do autor): **a cobertura reportada é a do código de autoria**. Decisões no
registro do projeto (SonarCloud); resultado consolidado em `docs/resultados.md`, seção 8. A correção do que o Sonar apontou é a entrega seguinte, com plano antes.

**Validação local antes do push (22 e 23/10/2026, comandos exatos do workflow, em bash):**
`dotnet build KoinoniaHub.API.sln --no-incremental` limpo (0 avisos, 0 erros) · `dotnet test --no-build
--logger trx --collect:"XPlat Code Coverage" --results-directory TestResults -- …Format=opencover` =
**170 aprovados**, com `TestResults/<guid>/coverage.opencover.xml` e `TestResults/*.trx` (contadores
170/170) nos caminhos que o `begin` lê · `npm run test:cov -- --coverage.reporter=lcov
--coverage.reporter=text-summary` = **24 arquivos, 126 casos**, com `TZ=UTC` (fuso do runner) e com
`TZ=America/Porto_Velho` (o do job), e `coverage/lcov.info` com caminhos `SF:src/...` · `npx vue-tsc -b`
limpo · `npm run build` ok · YAML lido por parser estrito e `actionlint` 1.7.12 sem erros. Medida
local do OpenCover que motivou a exclusão: 28,3% dos pontos de sequência com as Migrations (7.603 dos
12.025 pontos são delas, todos a 0%) e 77,0% sem elas (3.404 de 4.422). A verificação do código
antes do push (cultura, fuso, maiúsculas nos imports, arquivos ignorados, certificado, user-secrets)
mostrou que nenhum teste dependia do Windows do autor.

**Primeira análise (run #1 do workflow SonarCloud, commit `c482d3d`, 23/10/2026, 00h44 locais):** os
dois jobs verdes no `ubuntu-24.04` — API (.NET) em 1min42s e Web (Vue) em 1min16s (1min46s de ponta a
ponta). Foi a primeira execução das suítes fora do Windows: **170 xUnit** e **24 arquivos / 126
Vitest** aprovados no Linux, com cultura invariante e fuso UTC na API.

| Métrica | API (`dannkes1_tcc-koinoniahub_api`) | Web (`dannkes1_tcc-koinoniahub_web`) |
| --- | --- | --- |
| Linhas de código | 6.742 (sem Migrations) | 13.627 |
| Quality Gate | não computado (primeira análise) | não computado (primeira análise) |
| Security | 3 — 2 Blocker, 1 Medium · nota **E** | 0 · **A** |
| Reliability | 12 — 1 High, 11 Medium · **C** | 85 — todas Medium · **C** |
| Maintainability | 45 · **A** | 128 · **A** |
| Security Hotspots | 0 · **A** | 0 · **A** |
| Coverage | **74,5%** (linhas 77,0%; condições 60,5%; 4.422 linhas a cobrir, 1.018 descobertas) | **48,0%** (linhas 41,1%; condições 63,3%; 2.542 a cobrir, 1.498 descobertas) |
| Duplications | 3,0% | 0,9% |
| Testes | 170 · 0 erros · 0 falhas · 100% de sucesso (pelo `.trx`) | não importados (só o lcov) |
| Avisos da análise | nenhum | 1: o lcov cita `src/assets/LOGOIPB2.png` |

**Como ler os números.**
- *Cobertura.* A do SonarCloud combina linhas e condições; por isso a API fica em 74,5% com 77,0% das
  linhas. As 4.422 linhas a cobrir são o mesmo universo medido localmente sem as Migrations. No web,
  o Sonar conta com 0% os arquivos que nenhum spec importa (38 dos 74 `.ts`/`.vue` de `src`, fora os
  specs), enquanto o resumo do Vitest no log do job (71,7% das linhas) só considera os 36 carregados
  pelos testes. **O número oficial para o texto é o do SonarCloud.**
- *Notas.* A organização está no modo clássico (Standard Experience): a nota de cada qualidade segue
  o apontamento mais grave do tipo clássico (VULNERABILITY para Security, BUG para Reliability), não
  a quantidade. Security E na API pelos dois Blocker; Reliability C nos dois projetos porque o pior
  BUG é Major (o S8949, "High" na visão por qualidade, é Major como BUG). Na API, só 2 dos 12
  apontamentos de Reliability são BUG (S8949 e S8733); no web, 12 dos 85 (os 72 S6853 e o S6845 são
  CODE_SMELL e não entram na nota).
- *Security da API.* Dois dos três apontamentos estão no `appsettings.E2E.json` versionado (senha do
  PostgreSQL local de teste e chave JWT do ambiente E2E, valores descartáveis): o scanner .NET indexa
  também os JSON versionados de `api/`. O terceiro está em `Aplicacao` (`TokenServico.cs`). O
  workflow não cita esse arquivo.
- *Annotations do run.* Os 10 avisos do job API em "Annotations" são avisos dos analisadores do Sonar
  na compilação (o GitHub mostra no máximo 10 por passo); não são falhas.
- *Quality Gate.* As condições do Sonar way valem para o código novo, e na primeira análise da main
  ainda não há código novo de referência; os checks "SonarCloud Code Analysis" saíram como neutros.

**Triagem dos apontamentos.** Security (3) e Reliability (API 12, Web 85) foram agrupados por regra
em 23/10/2026, com uma proposta por grupo (corrigir, aceitar com justificativa ou adiar) levada ao
autor. Nada foi corrigido nesta entrega.

**Prints (`docs/evidencias/`, 17 arquivos):** `SONAR-actions-verde.png`, `SONAR-api-log.png`,
`SONAR-api-log-testes.png`, `SONAR-api-overview.png`, `SONAR-api-overview-reliability.png`,
`SONAR-api-overview-maintainability.png`, `SONAR-api-overview-hotspots.png`, `SONAR-api-coverage.png`,
`SONAR-api-testes.png`, `SONAR-api-sem-migrations.png`, `SONAR-web-log.png`, `SONAR-web-log-testes.png`,
`SONAR-web-overview.png`, `SONAR-web-overview-reliability.png`, `SONAR-web-overview-maintainability.png`,
`SONAR-web-overview-hotspots.png` e `SONAR-web-coverage.png`. Prefixo `SONAR-` porque a análise não
corresponde a um RF ou RNF.

**Anotado no registro do projeto:** seção 5 (linha nova "SonarCloud" na tabela de estado, fora das
etapas), 7.4 (o CI e a reprodução local da cobertura) e 7.5 (a análise estática como evidência
complementar), mais a pendência de texto da monografia na seção 9 (4.10 e 5.1 não preveem análise
estática). Texto completo no registro do projeto (SonarCloud, seção 4).

**Segunda análise (23/10/2026, commit `1d380b4`, só documentação):** Quality Gate **OK** nos dois
projetos (as condições do código novo passaram a ser avaliadas); demais números iguais aos da
primeira, salvo Maintainability do web, de 128 para 131, sem mudança de código (atualização do lado
do SonarCloud).

---

## SonarCloud — correção dos apontamentos (23/10/2026)

**Escopo.** Correção da primeira análise com as decisões do autor de 23/10/2026
(registro do projeto, SonarCloud, seções 5 e 6; resumo em `docs/resultados.md`, seção 8.2). Nenhuma regra da monografia nem rota mudou; o
contrato da API só muda para requisição malformada, que passa a receber o 400 `ValidationProblemDetails`
(decisão do autor). Blocos de commit: api · front · maintainability-api · maintainability-web · docs.

**O que mudou.**
- *API (Reliability).* `Data` obrigatória no cadastro e na edição de aula (sem o campo, a aula era
  gravada com 0001-01-01); ids de aula, matéria, matrícula e usuário com `[Range(1, …)]` (id ausente
  deixa de responder "não encontrado" e passa a dizer qual campo falta); item da chamada sem
  `presente` → 400, sem gravar nada do lote (antes virava ausência; RNF 32.6); `await app.RunAsync()`
  (S6966); `AsSingleQuery()` na consulta de uma pessoa (S8733, aceito e registrado no código).
- *Front (Reliability e acessibilidade).* 72 rótulos ligados aos campos em 12 telas (17 desses campos
  não tinham nome acessível nenhum); Cadastro Inicial com rótulos visíveis acima dos campos, com os
  placeholders mantidos; rótulo do Conteúdo da aula ligado ao campo; `aria-label` no arquivo da
  importação; `void` no logout em segundo plano (S9383); Minha Frequência sem avaliação dupla (S6523);
  Meus Dados com o perfil administrativo da store (o Superintendente via a orientação errada).
- *Maintainability, sem mudança de comportamento.* API: 8 apontamentos (S112 em `Program.cs`, S1118,
  ASP0027, S108, S1125, CA1822, S1192, S9022). Front: 20 (S7924, S4666 ×2, S9449 ×3, S3863 ×5, S6644
  ×3, S7770, S7762 ×2, S4624, S6551, S5976), mais os `!important` que estavam dentro dos blocos de CSS
  removidos. Aceitos com justificativa: 18 regras (lista em `docs/resultados.md`, seção 8.2).

**Validação automatizada (23/10/2026, ambiente do autor):** `dotnet build` com 0 avisos e 0 erros ·
`dotnet test` = **174 aprovados** (170 + `RF30_CadastrarAulaTests` 2: aula sem data → 400 com
`errors.Data` e nada gravado; sem matéria → 400 com `errors.MateriaId`, antes 404 · `RF45_EditarAulaTests`
+1: editar sem data → 400 e a data não muda · `RF32_ChamadaTests` +1: item sem `presente` → 400 com
`errors["Itens[1].Presente"]`, sem gravar o item válido nem os visitantes) · `vue-tsc -b` limpo ·
`npm run test` = **26 arquivos, 131 casos** (126 + `meusDadosServico.spec` 3 + `PaginaCadastroInicial.spec`
1 + `PaginaAulasTurma.spec` +1: cada rótulo do diálogo aponta para o seu campo e os Dropdowns são
nomeados pelo rótulo) · `npm run build` ok · `npm run test:e2e` = **18 aprovados** (10 `chromium` +
8 `mobile`), com o E2E-01 conferindo o rótulo "Nome da igreja *" e, no celular, `semRolagemHorizontal`
estrito no Cadastro Inicial (verificação nova nessa tela) e o print; o E2E-02, o rótulo "Senha". Cada
bloco de commit foi validado no seu estado.

**CSS conferido no navegador.** Painel, Aulas da turma, Pessoas e Usuários, a 1366×768 e 360×640,
antes e depois das mudanças de CSS: **0 pixel diferente** nos 8 prints; estilos calculados de
BarraTopo (cabeçalho, marca, botão do menu, logo, textos, usuário) e das 21 tags idênticos. A única
diferença é a declarada pelo S9449: a transição dos links do menu passou de `all` para
`background-color, color, font-weight, box-shadow`, e a do Sair para `border-color, color`.

**Testes manuais (perfil `https`):** M1 ✔ · M2 ✔ · M3 ✔ · M4 ✔ · M5 ✔ · M6 ✔ · M7 ✔ · M8 ✔,
executados pelo autor em 24/10/2026 (commit `1043a5d`): `RF1-cadastro-inicial-labels.png`,
`RF1-cadastro-inicial-labels-360.png` e `RNF-30.2-400-aula-sem-data.png`.

**Análise depois da correção (run #3 do workflow, commit `1043a5d`, 24/10/2026):** os dois jobs
verdes. Números antes → depois, com a triagem aplicada na interface em 24/10 (CA1862 como False
positive; as demais regras aceitas com justificativa como Accept):

| Métrica | API: antes → depois | Web: antes → depois |
| --- | --- | --- |
| Linhas de código | 6.742 → 6.750 | 13.627 → 13.774 |
| Apontamentos (total) | 60 → 41 (19 fechados); após a triagem: **7 abertos**, 19 aceitos, 15 falsos positivos | 212 → 106 (109 fechados); após a triagem: **90 abertos**, 16 aceitos |
| Security | 3 (E) → 0 abertos, 3 aceitos · **A** | 0 · A |
| Reliability | 12 (C) → 1 (S8949, aceito) · **A**; 11 fechados | 85 (C) → 1 (S6845, aceito) · **A**; 84 fechados |
| Maintainability | 45 → 37 (8 fechados) · A; abertos: 7 × S3776 | 131 → 106 (25 fechados) · A; abertos: S9423 ×88, S3776, S3358 |
| Security Hotspots | 0 | 0 |
| Coverage | 74,5% → **74,5%** (linhas 77,0%; condições 60,5%) | 48,0% → **46,3%** (linhas 41,1% → 42,3%; condições 63,3% → 53,0%; a cobrir 2.542 → 2.709; descobertas 1.498 → 1.563) |
| Cobertura do código novo | 76,92% em 18 linhas | 82,35% em 27 linhas |
| Duplications | 3,0% | 0,9% |
| Testes importados | 170 → 174 | — |
| Quality Gate | não computado → **FAILED** (cobertura do código novo 76,92% < 80%) | não computado → **PASSED** |

- *Quality Gate da API.* Das 18 linhas novas, 5 ficaram sem cobertura (os quatro `return BadRequest`
  da constante `MensagemPeriodoInvalido` em `RelatoriosController` e o `catch` interno de
  `RelogioIgreja.ResolverFuso`), mais uma condição (o `?? throw` da chave JWT em `Program.cs`).
  Nenhum teste exercitava o período invertido dos relatórios. **Fechado em 24/10/2026:**
  `RF35_RelatorioTests.Relatorios_PeriodoInvertido_Retorna400` (`[Theory]`, 4 casos, um por
  relatório de período: frequência da turma, acompanhamento, ranking de faltas e minha frequência;
  `dataFim` anterior a `dataInicio` → 400 com "dataFim não pode ser menor que dataInicio."). `dotnet
  build` limpo e `dotnet test` = **178 aprovados**; o OpenCover local confirma as quatro linhas
  visitadas. Cobertura esperada do código novo na próxima análise: 24 de 26 = 92,3%. Ficam sem
  cobertura, por decisão: o `catch` do `RelogioIgreja` (inalcançável com ICU e tzdata) e a condição
  da chave JWT ausente (exigiria subir um host sem a chave).
- *Cobertura do web.* A queda de 48,0% para 46,3% é efeito dos templates novos: os rótulos e
  atributos acrescentados em páginas que não têm spec entram como linhas a cobrir sem teste
  (a cobrir +167; descobertas +65). O código novo medido pelo Sonar ficou em 82,35%.
- *`npm audit` (24/10/2026):* 15 vulnerabilidades (1 low, 5 moderate, 9 high), em cadeias de
  dependências de desenvolvimento (vite, vitest, playwright) e nos pacotes `axios` e `vue`
  (este último por `@vue/server-renderer`, que a SPA não usa). Fica como item para entrega
  própria, com plano antes: atualização de versões e conferência de cada aviso contra o uso real.

**Prints (`docs/evidencias/`, 11 arquivos):** `SONAR-correcao-actions-verde.png`,
`SONAR-correcao-api-overview.png`, `-api-summary.png`, `-api-reliability.png`,
`-api-maintainability.png`, `-api-issues-abertas.png`, `SONAR-correcao-web-overview.png`,
`-web-summary.png`, `-web-reliability.png`, `-web-maintainability.png`, `-web-issues-abertas.png`;
mais `RNF-responsividade-cadastro-inicial.png` (E2E-01, projeto `mobile`) e os três dos testes manuais.

**Anotado no registro do projeto:** seções 2.3, 2.4, 6.1, 7.1 a 7.5 e 9 (texto completo no registro do
projeto, SonarCloud, seção 4, itens 11 a 21).

## Aderência à monografia — Entrega A: seis correções de interface e validação (28 e 29/10/2026)

**Escopo.** Auditoria da monografia contra o sistema (28/10/2026) e primeira das três entregas em
que o código passou a seguir o texto: RF36 (limiar crítico ajustável na tela), RF43 / RNF 43.1
(data e hora do aceite na lista de Usuários), RNF 42.1 / CSU01 FA2 / CSU22 FA2 (aviso de aceite
obrigatório), RNF 4.3 (validação de Meus Dados, 400 por campo), CSU11 FA2 / RNF 33.7 ("Marcar
como Não realizada" só sem presenças) e RF29 / CSU12 FA1 (verbo "inativar"). Decisões, critério
e lista do que existe no código sem RF no registro do projeto (aderência à monografia, seções 1,
2 e 5; resumo em `docs/resultados.md`, seção 7). Nenhuma rota, DTO de resposta ou migration alterados; o contrato de `PUT /api/meus-dados`
passa a responder 400 `ValidationProblemDetails` por campo a e-mail inválido e UF fora de 2 letras,
com e-mail vazio aceito como nulo. Blocos de commit: api · front · e2e · docs · prints.

**Validação automatizada (29/10/2026, ambiente do autor):** `dotnet build` com 0 avisos e 0 erros ·
`dotnet test` = **182 aprovados** (178 + `RF4_MeusDadosTests` 4: e-mail inválido → 400 com
`errors.Email` e nada gravado; UF "ROO" → 400 com `errors.Estado`; e-mail vazio → 204 e nulo
gravado, com a prova de que `[EmailAddress]` sozinho recusa a string vazia; PUT válido → 204 e o
GET reflete) · `vue-tsc -b` limpo · `npm run test` = **28 arquivos, 139 casos** (131 +
`termoUsuario.spec` 4 + `PaginaRelatoriosEbd.spec` 2: a aba Acompanhamento expõe os três campos
com 75/50/3 e envia 80/40/3 depois de alterados + `TermoUsoSigilo.spec` +2: aviso com a caixa
desmarcada e ausente depois de marcar; sem a prop, sem aviso; `PaginaAulasTurma.spec` e
`PaginaMatriculasTurma.spec` com os casos existentes ajustados) · `npm run build` ok ·
`npm run test:e2e` = **18 aprovados** (10 `chromium` + 8 `mobile`; o E2E-01 confere o aviso
"O aceite do termo é obrigatório para concluir." antes do aceite e a ausência dele depois; a API
sobe pelo config com `E2E_INICIAR_API=1`). Suíte completa executada antes (178 / 131 / 18) e
depois da entrega.

**Testes manuais (perfil `https` + `npm run dev`, desktop e 360 × 640), executados pelo autor em
29/10/2026:** T1 ✔ Relatórios › Acompanhamento com os três limiares (Atenção, Crítico e faltas
seguidas), o campo Crítico enviado na consulta e a classificação mudando com ele · T2 ✔ Usuários
com a data e hora do aceite abaixo da tag "Termo", também nos cartões do celular · T3 ✔ aviso de
aceite obrigatório no Cadastro Inicial e no Primeiro Acesso, sumindo ao marcar a caixa · T4 ✔
Meus Dados: e-mail inválido e UF com três letras barrados no campo; UF minúscula gravada em
maiúsculas; e-mail vazio salvo como vazio; o 400 por campo da API visto no console do navegador ·
T5 ✔ aba Aulas: aula Em aberto com presença não oferece "Marcar como Não realizada" no ⋮; sem
presença, oferece e a situação muda · T6 ✔ aba Alunos: "Inativar matrícula" no ⋮, no botão e na
confirmação, com o texto de preservação das presenças; depois de inativar, o histórico da aluna
continua acessível à gestão. Observação do T6, registrada para a Entrega B: a Professora da turma
recebe 403 ao abrir o histórico da matrícula recém-inativada (CSU12 FA1 diz que o histórico fica
preservado; o guarda exige matrícula ativa).

**Prints (`docs/evidencias/`, 19 arquivos):** `RF36-limiar-critico-tela.png`,
`RF36-limiar-critico-360.png`, `RF36-limiar-critico-rede.png`, `RNF-43.1-usuarios-data-aceite.png`,
`RNF-43.1-usuarios-data-aceite-360.png`, `RNF-42.1-aviso-aceite-cadastro.png`,
`RNF-42.1-aviso-aceite-primeiro-acesso.png`, `RNF-42.1-aviso-aceite-primeiro-acesso-360.png`,
`RNF-4.3-meus-dados-email-invalido.png`, `RNF-4.3-meus-dados-email-invalido-360.png`,
`RNF-4.3-meus-dados-uf-invalida.png`, `RNF-4.3-meus-dados-uf-normalizada.png`,
`RNF-4.3-meus-dados-email-vazio.png`, `RNF-4.3-400-uf-api.png` (400 por campo visto no console do
front), `RNF-33.7-sem-nao-realizada-com-presenca.png`, `RNF-33.7-nao-realizada-sem-presenca.png`,
`RF29-inativar-matricula-confirmacao.png`, `RF29-inativar-matricula-confirmacao-360.png`,
`CSU12-historico-matricula-inativa-professor.png` (o 403 da observação do T6).

**Anotado no registro do projeto:** texto no registro do projeto (aderência à monografia, seção 8).

## Aderência à monografia — Entrega B: RF21 função em lista fechada e CSU12 FA1 histórico da matrícula inativa (29 e 30/10/2026)

**Escopo.** Item 7 da revisão (RF21: a função da atribuição é Professor ou Auxiliar, lista fechada
na API e na tela) e item 9, surgido no teste manual T6 da Entrega A (CSU12 FA1 / RNF 34.3: o
Professor da turma continua consultando o histórico, a pessoa em DTO reduzido e os responsáveis
do aluno cuja matrícula foi inativada). Decisões no registro do projeto (aderência à monografia,
seção 3). Contrato: `POST` e `PUT /api/atribuicoes` recusam função fora da lista com 400
`ValidationProblemDetails` em `errors.Funcao` ("Função inválida: use Professor ou Auxiliar.");
o guarda de pessoa aceita matrícula ativa ou inativa em turma com atribuição ativa do professor.
Nenhuma rota, DTO de resposta ou migration alterados. Acabamento encontrado no T7: na tela de
Atribuições, filtros e linhas dos diálogos empilhados abaixo de 576 px. Blocos de commit: api ·
front · docs · prints.

**Validação automatizada (29 e 30/10/2026, ambiente do autor):** `dotnet build` com 0 avisos e 0
erros · `dotnet test` = **189 aprovados** (182 + `RF21_FuncaoAtribuicaoTests` 4: POST "Coordenador"
→ 400 com a mensagem em `errors.Funcao` e nada gravado; PUT "Lider" → 400 e a função gravada não
muda; Theory Professor/Auxiliar → 200 com a função gravada · `RF34_PresencasPessoaTests` +2:
Professor da turma vê o histórico da matrícula inativada, só com a presença daquela turma;
Professor de outra turma continua 403 · `RF11_PessoaAcessoTests` +1: DTO reduzido do ex-aluno da
turma) · `vue-tsc -b` limpo · `npm run test` = **28 arquivos, 141 casos** (139 +
`PaginaAtribuicoesDepartamento.spec` 2: o Dropdown de função dos diálogos "Nova atribuição" e
"Editar atribuição" não é editável, lista só Professor e Auxiliar e o rótulo é um span; subtítulo
sem "líderes"; a edição mostra o valor gravado) · `npm run build` ok · `npm run test:e2e` = **18
aprovados** (10 `chromium` + 8 `mobile`), repetido o projeto `mobile` (8) depois da correção de
responsividade, com o E2E-M2 das abas da turma sem rolagem horizontal. Suíte completa executada
antes (182 / 139 / 18, estado da Entrega A) e depois da entrega.

**Testes manuais (perfil `https` + `npm run dev`, desktop e 360 × 640), executados pelo autor em
30/10/2026:** T7a ✔ subtítulo "Gestão de professores e auxiliares da turma" · T7b ✔ a atribuição
antiga "Secretário" apareceu com a tag cinza e foi editada para Auxiliar pela tela (a lista
fechada não exigiu migration) · T7c ✔ Dropdown de função sem digitação nos diálogos de criar e
editar, só Professor e Auxiliar · T7d ✔ a 360 px, filtros e campos dos diálogos empilhados, sem
corte nem rolagem horizontal; 400 com `errors.Funcao` para "Coordenador" visto no console do
front como Admin · T8a ✔ Admin inativa a matrícula de um aluno com presenças · T8b ✔ a Professora
da turma abre Histórico de presenças e Responsáveis do cartão inativo, desktop e 360 px · T8c ✔
professor de outra turma (perfil Professor) recebe 403 em `GET /api/pessoas/{id}/presencas`.

**Prints (`docs/evidencias/`, 10 arquivos):** `RF21-funcao-lista-fechada-nova.png`,
`RF21-funcao-lista-fechada-editar.png`, `RF21-funcao-lista-fechada-360.png`,
`RF21-funcao-antiga-tag-cinza.png`, `RF21-funcao-antiga-editada.png`,
`RNF-21.2-400-funcao-invalida.png` (400 visto no console do front como Admin),
`RNF-responsividade-atribuicoes-filtros-360.png`, `CSU12-historico-matricula-inativa-professor-ok.png`,
`CSU12-historico-matricula-inativa-professor-ok-360.png`, `RNF-34.3-403-outra-turma.png`.

**Anotado no registro do projeto:** texto no registro do projeto (aderência à monografia, seção 8).

## Aderência à monografia — Entrega C: RF35 / CSU15, percentual por aula sobre os registros efetivos (30/10/2026)

**Escopo.** Item 8 da revisão: o CSU15 descreve o percentual de presença "sobre os registros
efetivos"; o percentual por aula dividia pelo total de alunos com matrícula ativa hoje, e uma
matrícula criada depois da consolidação rebaixava a aula e movia o gráfico de evolução. Decisão
no registro do projeto (aderência à monografia, seção 4): o denominador passou a ser os registros da
própria aula; `naoRegistrado` continua `totalAlunos − registros` e os registros seguem filtrados
por matrícula ativa, então a saída de um aluno ainda altera as aulas anteriores (o relatório
retrata o quadro atual, coerente com o geral e o por aluno). Só a API mudou; rota, DTO e front
inalterados. Blocos de commit: api · docs · prints.

**Validação automatizada (30/10/2026, ambiente do autor):** `dotnet build` com 0 avisos e 0 erros ·
`dotnet test` = **191 aprovados** (189 + `RF35_RelatorioTests` 2:
`FrequenciaTurma_MatriculaCriadaDepoisDaAulaConsolidada_NaoAlteraPercentualDaAula` — total de
alunos 2 → 3, as duas Consolidadas mantêm 50 % com 1 presente, 1 ausente e `naoRegistrado` 1, a
lista `aulas` é idêntica em ids, ordem e percentuais, o aluno novo tem 0 registros e
`naoRegistrado` 2, geral 50 %; `FrequenciaTurma_AulaConsolidadaSemRegistro_PercentualZero` — 0 %
sem divisão por zero). Nenhum caso existente mudou de valor esperado (a semente dá 50 % nos dois
cálculos e nenhum caso afirmava o percentual por aula) · `vue-tsc -b` limpo · `npm run test` =
**28 arquivos, 141 casos** · `npm run build` ok · `npm run test:e2e` = **18 aprovados** (10
`chromium` + 8 `mobile`). Suíte completa executada antes (189 / 141 / 18, estado da Entrega B) e
depois.

**Testes manuais (perfil `https` + `npm run dev`, Admin, desktop e 360 × 640), executados pelo
autor em 30/10/2026, turma Adolescentes, aula de 22/10:** T9 ✔ antes da matrícula a aula tinha
8 presentes, 5 ausentes, 0 não registrados e 61,5 % com 13 alunos; depois de matricular um aluno,
8 / 5 / 1 e **61,5 %** com 14 alunos, geral 63,3 % nos dois momentos, gráfico de evolução igual,
aluno novo com 0 registros e 16 não registrados; JSON de `frequencia-turma` com `presentes`,
`ausentesMarcados` e `percentualPresenca` iguais e `totalAlunos` e `naoRegistrado` maiores em 1 ·
T10 ✔ ao inativar a matrícula de um aluno presente, a aula passou a 7 / 5 / 1 e 58,3 % e o geral
a 64,4 %, como registrado na seção 4 (os registros do aluno que saiu deixam de contar).

**Prints (`docs/evidencias/`, 9 arquivos):** `RF35-percentual-aula-antes.png`,
`RF35-percentual-aula-antes-tabela-360.png`, `RF35-percentual-aula-depois.png`,
`RF35-percentual-aula-depois-resumo.png`, `RF35-percentual-aula-depois-360.png`,
`RF35-percentual-aula-depois-aluno-novo-360.png`, `RF35-percentual-aula-json.png`,
`RF35-percentual-aula-saida.png`, `RF35-percentual-aula-saida-resumo.png`.

**Anotado no registro do projeto:** texto no registro do projeto (aderência à monografia, seção 8).

## Entrega F — implantação em VPS: Docker Compose, Caddy com HTTPS e HSTS (02/11/2026)

**Escopo.** Implantação em Ubuntu 24.04 com Docker Compose e Caddy (HTTPS automático), fechando a
pendência "Implantação com HSTS e front em HTTPS" do texto do TCC 2. Arquivos novos:
`api/KoinoniaHub.API/Dockerfile` (SDK → runtime aspnet, usuário não root, porta 8080),
`web/Dockerfile` (`npm ci && npm run build` → `caddy:2` com o estático), `docker-compose.prod.yml`
(`db` postgres:18, `api`, `caddy`; só o Caddy publica porta), `deploy/Caddyfile` (domínio do `.env`,
`www` com 301, HSTS e cabeçalhos de segurança, `/api` → `api:8080`), `deploy/backup.sh` (`pg_dump -Fc`
diário, 7 dias), `deploy/README.md`, `.env.example`. Na API: `UseForwardedHeaders` antes do
`UseHttpsRedirection`, ligado pela chave `ProxyReverso:ConfiarNaRedeInterna` só no compose (IP real
no aceite do termo, RNF 42.8; cookie Secure atrás do proxy); migrations aplicadas na subida em
Production; `GET /api/saude` (200, público, sem banco) para o healthcheck. O front já chamava a API
por `/api` relativo; sem `VITE_API_BASE_URL` em produção. Nomes das variáveis mantidos como no
`appsettings.json`. Nenhum segredo em arquivo rastreado; `appsettings.E2E.json` fora da imagem.
Blocos de commit: api · testes · implantação · docs.

**Validação automatizada (02/11/2026, ambiente do autor):** `dotnet build` com 0 avisos e 0 erros ·
`dotnet test` = **194 aprovados** (191 + `RF2_ProxyReversoTests` 2:
`Http_ComForwardedProtoHttps_NaoRedireciona`, `AceitarTermo_GravaIpDoForwardedFor`; `SaudeTests` 1:
`Saude_SemSessao_Retorna200`); `RF2_HttpsTests` e `RF2_OrigemTests` inalterados e aprovados ·
`vue-tsc -b` limpo · `npm run test` = **31 arquivos, 151 casos** · `npm run build` ok ·
`npm run test:e2e` = **18 aprovados** (10 `chromium` + 8 `mobile`). Suíte completa executada antes
(191 / 151 / 18) e depois. O caso "cabeçalho de proxy não confiável é ignorado" não é demonstrável
no TestServer (a conexão de teste conta como loopback) e não entrou.

**Compose não executado localmente:** Docker Desktop não está instalado na máquina do autor.
`deploy/backup.sh` conferido com `bash -n`; os comandos de verificação na VPS (`config --quiet`,
`ps`, `curl -I https://DOMINIO`, `curl /api/saude`, `curl -I http://www.DOMINIO`) estão no
`deploy/README.md`.

**Implantação (02/11/2026):** VPS Hostinger KVM 1 (Ubuntu 24.04, datacenter no Brasil), domínio
`koinoniahub.tech`, Docker Compose com `db`, `api` e `caddy`. Base de exemplo restaurada com
`pg_restore` a partir do dump local.

**Testes manuais na VPS, executados pelo autor em 02/11/2026:** T1 ✔ `GET /api/saude` sem sessão
= `{"situacao":"ok"}` · T2 ✔ `curl -I https://koinoniahub.tech` = HTTP/2 200 com
`strict-transport-security: max-age=31536000; includeSubDomains` · T3 ✔ `http://www.koinoniahub.tech`
→ 308 para `https://www.koinoniahub.tech` (HTTP → HTTPS do Caddy) e 301 para
`https://koinoniahub.tech/` · T4 ✔ aceite do termo por primeiro acesso gravou o IP público do
navegador, não o do contêiner (RNF 42.8) · T5 ✔ `backup.sh` gerou `koinoniahub-20261102-2227.dump`
(60 KB) e o cron das 03:00 está agendado. Acesso pelo celular em 5G com o cadeado conferido.

**Prints (`docs/evidencias/`, 4 arquivos):** `RNF-2.3-saude-hsts-vps.png`,
`RNF-42.8-ip-aceite-vps.png`, `RNF-2.3-https-celular.png`, `Confiabilidade-backup-cron-vps.png`.

**Anotado no registro do projeto:** decisões da Entrega F (variáveis, proxy reverso, migrations
em Production, `/api/saude`, imagens, Caddyfile, segredos, o que não foi testado).

## Entrega G — acabamento pré-avaliação de usabilidade (03/11/2026)

**Escopo.** Última entrega de código antes da avaliação com os participantes. (1) `/termo` com a
sarça verde e Voltar pelo histórico (Painel só na abertura direta); (2) sem rolagem horizontal em
`/termo`, Painel de gestão, Usuários e Atribuições — a tabela rola dentro do próprio cartão; E2E-M3
novo (2 casos: 360 px nas quatro telas; 1024 e 1200 px nos filtros de Usuários e Atribuições);
(3) textos de tela sem código de requisito (saíram "(CSU07)" e "(RNF 38.4)"); (4) aba Alunos com
busca por nome e situação da matrícula (padrão Ativas), só no cliente; (5) tela pública de convite
com o título "Definir senha de acesso" e a frase sobre primeiro acesso e redefinição; (6) filtros
com padrão Ativos em Pessoas, Usuários, Atribuições e Alunos (nenhum E2E dependia de "Todos").
Rota e contrato inalterados, além do campo aditivo `aceiteVigente` na validação do convite.
Blocos de commit: api · testes · front · e2e · docs.

**Defeito corrigido (7): aceite duplicado na redefinição de acesso (CSU20).** A ativação do
convite sempre exigia `AceiteTermoVersao` e sempre gravava um novo `AceiteTermo`, mesmo para
conta que já tinha o aceite da versão vigente; a tela sempre exigia a caixa. Agora
`GET /api/auth/primeiro-acesso/{token}` informa `aceiteVigente`; com ele a tela mostra o termo
sem a caixa, com o aviso "Você já aceitou a versão vigente deste termo.", e a ativação não exige
nem grava aceite. Conta sem aceite: fluxo da RNF 42.1 inalterado (400 sem a versão, convite não
consumido). Provado em `RF42_TermoTests`:
`PrimeiroAcesso_ContaComAceiteVigente_ValidacaoInformaEAtivaSemAceiteSemDuplicar` (contagem de
aceites continua 1, Meio = Login, login sem pendência) e
`PrimeiroAcesso_ContaComAceiteVigente_VersaoEnviadaNaoDuplica`; o caso sem aceite ganhou a
afirmação `aceiteVigente = false`.

**Validação automatizada (03/11/2026, ambiente do autor):** `dotnet build` 0 avisos e 0 erros ·
`dotnet test` = **196 aprovados** (194 + 2) · `vue-tsc -b` limpo · `npm run test` = **31 arquivos,
153 casos** (151 + `PaginaPrimeiroAcesso.spec` 1: conta com aceite vigente; `PaginaMatriculasTurma.spec`
1: filtro da aba Alunos) · `npm run build` ok · `npm run test:e2e` = **20 aprovados** (10 `chromium`
+ 10 `mobile`; E2E-M3 com 2). Suíte completa executada antes (194 / 151 / 18) e depois.
Provas do E2E-M3: com o CSS anterior de Usuários o caso a 360 px reprova (`main.conteudo` com
436 px para 360); com o de Atribuições a 1024 px o campo Buscar media 26 px (o teste exige ≥ 200).
A conferência final apontou dois ajustes no próprio E2E-M3 e no CSS de Atribuições, aplicados: a
espera `.p-progress-spinner` era vazia (o seletor não existe no DOM; passou a
`.pi-spin.pi-spinner` mais a primeira linha da tabela) e o ponto de quebra de 1100 px deixava o
Buscar com ~90 px logo acima dele (subiu para 1280 px, com medição a 1200 px no teste).

**Testes manuais (perfil `https` + `npm run dev`, Admin; celular a 360 × 640 e Responsive a
1024 px), executados pelo autor em 03/11/2026:** T1 ✔ `/termo` com a sarça verde; Voltar devolve à
tela anterior e, na abertura direta, ao Painel · T2 ✔ Painel, Usuários, Atribuições e `/termo` sem
rolagem lateral a 360 px (a tabela rola dentro do cartão); a 1024 px o Buscar largo e os dois botões
dos filtros inteiros numa linha própria · T3 ✔ avisos do Resumo do dia e do histórico de presenças
sem código de requisito · T4 ✔ aba Alunos abre em "Matrículas ativas"; "Todas as matrículas" mostra
a inativa e a busca por nome filtra · T5 ✔ Pessoas, Usuários e Atribuições abrem em Ativo · T6 ✔
redefinição de acesso em conta com aceite vigente: termo sem a caixa, aviso "Você já aceitou…",
senha definida e a coluna Termo de Usuários com a mesma data de aceite (nenhum registro novo) ·
T7 ✔ primeiro acesso de conta nova: caixa obrigatória, botão desabilitado até marcar; conta criada
com senha manual continua caindo no gate do termo (RNF 2.5).

**Prints (`docs/evidencias/`, 13 arquivos):** `UI-termo-sarca-verde.png`,
`RNF-responsividade-painel-gestao-360.png`, `RNF-responsividade-usuarios-360-g.png`,
`RNF-responsividade-atribuicoes-360.png`,
`RNF-responsividade-termo-360.png`, `RNF-responsividade-atribuicoes-1024.png`,
`UI-avisos-sem-codigo.png`, `RF27-alunos-filtro.png`, `UI-filtros-padrao-ativos.png`,
`RF40-redefinicao-sem-novo-aceite.png`, `RF40-redefinicao-aceite-mantido.png`,
`RF40-primeiro-acesso-caixa.png`, `RNF-2.5-gate-termo-conta-com-senha.png`.

**Anotado no registro do projeto:** decisões da Entrega G e trabalhos futuros (exclusão de pessoa
por anonimização, exclusão da igreja como procedimento, menu lateral retrátil no desktop).

## Corretiva G2 — um e-mail por pessoa, /termo e ícone (03/11/2026)

**Escopo.** Corretiva antes de subir a versão da avaliação no servidor. (1) Um e-mail por
pessoa, compartilhado entre o cadastro e a conta de acesso; (2) `/termo` sem a caixa "Li e
aceito" para quem já aceitou a versão vigente; (3) ícone da sarça com fundo transparente;
(4) o Administrador altera o e-mail de acesso na edição do usuário (RF14). Rotas inalteradas;
campos aditivos `possuiConta` nas respostas de Pessoas e Meus Dados e `Email` no PATCH de
usuário. Texto da monografia decidido pelo autor em 03/11/2026: RNF 13.5, RNF 7.6 e RNF 8.4
(unicidade do e-mail na igreja) e a redação nova do RF14 (o texto anterior dizia que o e-mail
não era alterado após a criação). Blocos de commit: api · testes · front · e2e · docs.

**Defeito corrigido (1): `Pessoa.Email` e `Usuario.Email` independentes.** Criar a conta com um
e-mail digitado não gravava nada no cadastro da pessoa; Pessoas e Meus Dados aceitavam qualquer
e-mail (a duplicidade era conferida só entre pessoas); a importação só comparava com os e-mails
das pessoas. Agora: ao criar a conta, o cadastro recebe o e-mail da conta (o diálogo Novo usuário
vem preenchido com o e-mail da pessoa, editável); dentro da igreja um e-mail não pode estar no
cadastro de uma pessoa e na conta de outra (400 "Este e-mail já está em uso por outra pessoa."
em Pessoas, Meus Dados, Usuários e, na importação, linha ignorada com a mesma mensagem); pessoa
com conta tem o e-mail da conta, bloqueado em Pessoas e em Meus Dados com a dica "E-mail de
acesso; definido na criação da conta." (a API recusa outro valor com 400 "O e-mail de uma pessoa
com conta de acesso não pode ser alterado."); a regra global de e-mail único entre igrejas não
mudou. Cadastros anteriores à regra (pessoa sem e-mail, conta com e-mail) mostram o e-mail da
conta na leitura e se igualam na primeira gravação. **RF14 (4):** o PATCH aceita `Email`; o novo
e-mail passa pela recusa cruzada e pela regra global, o cadastro da pessoa recebe o mesmo e um
convite pendente é invalidado; a senha não muda.

**Validação automatizada (03/11/2026, ambiente do autor):** `dotnet build` 0 avisos e 0 erros ·
`dotnet test` = **208 aprovados** (196 + 12: `RF13_UsuarioTests` 6 — conta preenche o cadastro,
conta substitui e-mail diferente, e-mail de outra pessoa ou de conta de outra → 400, RF14 troca o
login e iguala o cadastro e invalida o convite, e-mail em uso → 400 cruzado e global, Professor
→ 403; `RF7_RF8_EmailPessoaTests` 4; `RF4_MeusDadosTests` 1 e dois casos ajustados;
`RF41_ImportacaoTests` 1) · `vue-tsc -b` limpo · `npm run test` = **31 arquivos, 155 casos**
(153 + `PaginaUsuariosLista.spec` 2; `PaginaMeusDados.spec` reescrito para o campo bloqueado) ·
`npm run build` ok · `npm run test:e2e` = **20 aprovados** (10 `chromium` + 10 `mobile`; E2E-07
com o texto novo da linha ignorada). Suíte completa executada antes (196 / 153 / 20) e depois.

**Ícone (3).** Os quatro PNGs da sarça em `web/public` tinham o fundo preto opaco (38 % dos
pixels; só os cantos eram transparentes), por isso o quadrado escuro em `/termo`. Regenerados
com a folhagem verde (0, 81, 49) sobre transparência, mesmos nomes e tamanhos; a aba passa a
mostrar só a sarça.

**Testes manuais (perfil `https` + `npm run dev`, Admin), executados pelo autor em 03/11/2026:**
T1 ✔ Novo usuário com pessoa que tem e-mail: campo "E-mail de acesso" preenchido e editável; ao
salvar, o cadastro da pessoa passa ao e-mail da conta e o campo fica bloqueado com a dica · T2 ✔
pessoa sem e-mail: campo vazio, "Informe um e-mail de acesso válido." ao salvar sem preencher;
com o e-mail, o cadastro recebe o da conta · T3 ✔ recusa cruzada "Este e-mail já está em uso por
outra pessoa." em Nova Pessoa (e-mail da conta do Admin) e em Novo Usuário (e-mail do cadastro de
outra pessoa) · T4 ✔ Meus Dados com o e-mail bloqueado e a dica; os demais campos gravam · T5 ✔
importação com o e-mail da conta do Admin: linha ignorada com a mensagem única · T6 ✔ Editar
usuário troca o e-mail: lista e cadastro da pessoa com o novo, login com o novo e-mail entra e com
o antigo não; e-mail de outra conta recusado na edição; em conta com convite pendente a tag some ·
T7 ✔ `/termo` para quem já aceitou: aviso verde, sem a caixa "Li e aceito", botão Voltar · T8 ✔
sarça sem fundo em `/termo` e na aba. Na execução do T3 o autor registrou que a mensagem de erro
da API aparece no topo da página, atrás do diálogo, e fica até recarregar
(`UI-aviso-erro-fora-do-dialogo.png`): defeito de interface a corrigir na corretiva G3.

**Prints (`docs/evidencias/`, 12 arquivos):** `RF13-conta-preenche-pessoa.png`,
`RF13-pessoa-sem-email-recebe-conta.png`, `RNF-13.5-email-em-uso-pessoas.png`,
`RNF-13.5-email-em-uso-usuarios.png`, `RF4-email-bloqueado.png`,
`RF41-email-de-conta-ignorado.png`, `RF14-email-alterado.png`, `RF14-email-em-uso-editar.png`,
`RF14-convite-invalidado.png`, `RNF-2.5-termo-sem-caixa.png`, `UI-termo-sarca-transparente.png`,
`UI-aviso-erro-fora-do-dialogo.png`.

**Anotado no registro do projeto:** regra do e-mail único, decisões e o que explicar na banca;
os quatro textos da monografia na lista de correções do .docx.

## Corretiva G4 — padrão único de validação em todo o sistema (04/11/2026)

**Escopo.** Última corretiva antes do congelamento do código para a avaliação de usabilidade.
(1) Toda mensagem de validação dos 22 DTOs de requisição da API em português (97 atributos
`Required`, `StringLength`, `EmailAddress` e `Range` sem `ErrorMessage` recebiam a mensagem
padrão do .NET em inglês), no padrão "O campo {nome} é obrigatório." / "…deve ter no máximo {N}
caracteres." / "Informe um e-mail válido." / "…deve estar entre {min} e {max}.", com o nome como
o usuário vê; (2) `maxlength` igual ao DTO em todos os campos de texto dos formulários (Pessoas,
Usuários, Meus Dados, Turmas, Matérias, Aulas, Matrículas, Parentescos e Cadastro Inicial;
Igreja já tinha); (3) os nove diálogos restantes (Turmas, Matérias, Atribuições ×2, Aulas,
Matrículas, Parentescos, Importar CSV) e os formulários de Igreja e Meus Dados no padrão da G3:
instância própria de `useAsync` para o salvar, aviso de regra no topo do diálogo, `FieldError` em
todos os campos, validação local junto ao campo (nenhum `toastWarn` de validação; toast só para
sucesso), limpeza ao fechar ou alterar; Pessoas e Usuários receberam a mesma migração das
validações locais. Nenhuma rota, DTO de resposta, regra de negócio ou texto da monografia mudou.
Fora do escopo, por decisão do autor: o aviso "Complete a chamada antes de consolidar…"
(confirmação, continua em toast), a linha "Corrija os campos destacados." de Meus Dados
(mantida, no topo do formulário) e as mensagens de model binding (JSON malformado), que não vêm
de atributo. Blocos de commit: api · testes · front · specs · docs.

**Validação automatizada (04/11/2026, ambiente do autor):** `dotnet build` 0 avisos e 0 erros ·
`dotnet test` = **209 aprovados** (208 + 1: `RF4_MeusDadosTests`, CEP com 60 caracteres →
`errors.CEP[0]` = "O campo CEP deve ter no máximo 10 caracteres.") · grep nos DTOs por atributo
sem `ErrorMessage` = 0 · saída detalhada do `dotnet test` sem "The field" nem "field is
required" = 0 · `vue-tsc -b` limpo · `npm run test` = **36 arquivos, 179 casos** (163 + 16:
specs novos de Turmas (2), Importar CSV (2) e Igreja (2); +2 Matérias, +2 Atribuições, +1 Aulas,
+1 Matrículas, +2 Pessoas, +1 Meus Dados, +1 Usuários; cada diálogo com um caso de erro de
regra dentro do diálogo e nada no topo da página) · `npm run build` ok · `npm run test:e2e` =
**20 aprovados** (10 `chromium` + 10 `mobile`; E2E-04 e E2E-07 inalterados). Suíte completa
executada antes (208 / 163 / 20) e depois.

**Testes manuais (perfil `https` + `npm run dev`, Admin; celular a 360 × 640), executados pelo
autor em 04/11/2026:** T1 ✔ PUT de Meus Dados com CEP de 60 caracteres devolve em `errors.CEP` "O
campo CEP deve ter no máximo 10 caracteres."; o campo da tela limita o tamanho · T2 ✔ Nova Turma
sem nome: erro junto ao campo, sem toast; nome repetido: aviso no topo do diálogo, nada atrás,
some ao digitar · T3 ✔ Nova Matéria sem nome: erro junto ao campo; Nova aula vazia: erros em
Data, Matéria e Professor · T4 ✔ Nova Atribuição sem pessoa: erro junto ao campo; pessoa já
atribuída: aviso no topo do diálogo; Matricular sem pessoa: erro junto ao campo · T5 ✔
Parentescos: Parente e Relacionamento obrigatórios junto aos campos; vínculo repetido: a pessoa já
vinculada não aparece na busca do seletor Parente ("No results found") · T6 ✔ Importar CSV com erro da API: aviso no topo do
diálogo, acima das instruções; importação só com linhas ignoradas: só o relatório, sem toast ·
T7 ✔ Igreja sem nome: erro junto ao campo; Meus Dados com UF "ROO": erro junto ao campo e
"Corrija os campos destacados." no topo do formulário · T8 ✔ Novo usuário vazio: erros em
Pessoa e E-mail; a própria conta como Inativo: "Você não pode desativar o seu próprio usuário."
junto ao Status; a 360 px o aviso de erro cabe no diálogo. Na execução do T1 o autor registrou
que o CEP é aceito sem formato (`UI-cep-sem-formato.png`), tratado no complemento G4b.

**Prints (`docs/evidencias/`, 16 arquivos):** `RNF-14.2-mensagem-portugues.png`,
`UI-g4-turma-campo.png`, `UI-g4-turma-erro-no-dialogo.png`, `UI-g4-materia-campo.png`,
`UI-g4-aula-campos.png`, `UI-g4-atribuicao-erro.png`, `UI-g4-matricula-campo.png`,
`UI-g4-parentesco-campos.png`, `UI-g4-parentesco-erro.png`, `UI-g4-importacao-erro-topo.png`,
`UI-g4-igreja-nome.png`, `UI-g4-meus-dados-uf.png`, `UI-g4-usuario-campos.png`,
`UI-g4-usuario-proprio-inativo.png`, `UI-g4-dialogo-erro-360.png`, `UI-cep-sem-formato.png`.

**Anotado no registro do projeto:** decisões por página e o que explicar na banca. O código
congela depois do complemento G4b.

## Corretiva G4b — CEP com formato e textos em linguagem de usuário (04/11/2026)

**Escopo.** Complemento da G4, no mesmo lote. (1) CEP no formato 00000-000: o campo de CEP de
Pessoas e Meus Dados passou a ter a máscara `99999-999` (`InputMask` do PrimeVue, sem
dependência nova; Igreja e Cadastro Inicial não têm o campo); CEP incompleto é barrado junto ao
campo com "Informe o CEP no formato 00000-000."; na API, `[RegularExpression]` nos DTOs com CEP
aceita 8 dígitos com ou sem hífen, com a mesma mensagem, vazio aceito onde o campo é opcional, e
a gravação é sempre 00000-000 (cadastro, edição, Meus Dados, cadastro inicial e importação). (2)
Textos visíveis sem termos técnicos: "API" e "backend" trocados por linguagem de usuário
(conexão, erro do servidor, tipo da turma, data fim da atribuição). (3) Travessões retirados de
todos os textos visíveis do front (títulos, rodapé, relatório impresso, aviso de conta em
Atribuições, valores vazios). Mantido o do texto do Termo de Uso e Sigilo, coberto pelo hash dos
aceites já registrados (RNF 42.7).

**Defeito corrigido no teste manual.** A primeira versão formatava o CEP com um `watch`; em Meus
Dados o autor digitou "7690AAAAA" e as letras ficaram na tela (`UI-g4b-cep-incompleto.png`),
porque o valor formatado coincidia com o anterior e o campo não redesenhava. Com o `InputMask`
nas duas telas, letras não entram; o spec de Meus Dados repete o caso "7690AAAAA".

**Validação automatizada (04/11/2026, ambiente do autor):** `dotnet build` 0 avisos e 0 erros ·
`dotnet test` = **211 aprovados** (209 + 2: `RF4_MeusDadosTests`, CEP "7777777777" → 400 com
"Informe o CEP no formato 00000-000." em `errors.CEP`; "76900000" → 204 e gravado "76900-000") ·
saída detalhada sem "The field" nem "field is required" = 0 · `vue-tsc -b` limpo · `npm run
test` = **37 arquivos, 182 casos** (179 + `cep.spec` 2, novo; `PaginaMeusDados.spec` 1) · `npm
run build` ok · `npm run test:e2e` = **20 aprovados** (10 `chromium` + 10 `mobile`). Suíte
completa executada antes (209 / 179 / 20) e depois.

**Testes manuais (perfil `https` + `npm run dev`, Admin), executados pelo autor em
04/11/2026:** T1 ✔ CEP com a máscara 00000-000 em Pessoas e em Meus Dados · T2 ✔ CEP incompleto
barrado junto ao campo, sem toast; em Meus Dados as letras entravam no campo na primeira versão,
corrigido com o `InputMask` · T3 ✔ PUT de Meus Dados com CEP "7777777777" devolve "Informe o CEP
no formato 00000-000." em `errors.CEP` · T4 ✔ dica de Nova Turma "Se deixar vazio, o tipo será
EBD.", aviso da data fim em Editar atribuição e tag "Conta com perfil Usuário: não acessa a
turma" na lista de Atribuições · T5 ✔ títulos de Aulas, Matérias, Matrículas, Chamada e
Presenças, rodapé e histórico do painel sem travessão.

**Prints (`docs/evidencias/`, 8 arquivos):** `UI-g4b-cep-mascara.png`,
`UI-g4b-cep-mascara-meus-dados.png`, `UI-g4b-cep-incompleto.png`, `RNF-g4b-cep-api.png`,
`UI-g4b-textos.png`, `UI-g4b-atribuicoes-lista.png`, `UI-g4b-atribuicao-data-fim.png`,
`UI-g4b-titulos.png`.

**Anotado no registro do projeto:** a regra do CEP, a troca do `watch` pelo `InputMask` e o
motivo de manter o texto do termo. Código congelado a partir deste lote até o fim da avaliação.

## Corretiva G5 — pessoa inativa sem acesso, sessão encerrada, Acompanhamento explicado e telas no celular (04/11/2026)

**Escopo.** Última corretiva antes do congelamento do código. (1) Inativar a pessoa (CSU16 FA2)
inativa a conta de acesso e descarta o convite pendente, na mesma gravação; reativar a pessoa
não reativa a conta; não se inativa o próprio cadastro nem a pessoa do último Admin ativo (400
com a mensagem no topo do diálogo). (2) Conta inativa perde o acesso na hora: toda requisição
autenticada a um endpoint não público confere a conta (`ContaAtivaMiddleware`; 401 e cookie da
sessão apagado); login, cadastro inicial, primeiro acesso e termo vigente continuam abertos. (3)
Relatórios, aba Acompanhamento (RF36): parágrafo que diz o que o relatório calcula, rótulos
"Atenção se frequência ≤ (%)", "Crítico se frequência ≤ (%)" e "Crítico se faltas seguidas ≥" e
a regra aplicada escrita abaixo dos filtros, com os valores digitados e os ajustes da API (as 2
faltas seguidas da atenção são número fixo, como no RF36); limiares, regra e parágrafo só nessa
aba; tudo cabe a 360 px e sai na impressão. (4) Duplicação do código novo do front no SonarCloud
(5,36 %, 226 linhas em 25 blocos, todas em páginas; os specs já estavam declarados como testes):
o bloco de erro dos diálogos, repetido em sete páginas, passou ao composable
`usarFormularioDialogo`, também usado por Parentescos, Igreja e Meus Dados, sem mudar
comportamento. (5) Telas no celular: diálogos de Pessoas, Parentescos e Convite e filtros de
Pessoas dentro da tela a 360 px (detalhe abaixo). Rotas e DTOs inalterados. Texto da monografia
registrado como pendência: RNF 9.3, CSU16 FA2 passo 2 e RNF 14.4. Blocos de commit: api ·
testes · front · specs · e2e · docs.

**Defeitos corrigidos no teste manual.** (a) Como Superintendente, inativar a pessoa do único
Admin mostrava "Informe o CEP no formato 00000-000." e a guarda não aparecia. A API respondia
certo; o CEP gravado era `7777777777`, de antes da máscara da G4b. O `InputMask` mostrava só os 8
primeiros dígitos, mas o formulário guardava o valor antigo até o campo receber foco, e a
validação local o recusava. O formulário de Pessoas e o de Meus Dados passam a receber o valor
que a máscara mostra (`cepParaFormulario`). (b) A 360 px, o diálogo Editar pessoa tinha
conteúdo de 794 px que rolava para o lado dentro do diálogo (CEP, E-mail e Bairro cortados);
Parentescos tinha o botão Adicionar e a coluna Ações fora do diálogo; o Convite, o e-mail longo
4 px além da borda. Não era regressão: as grades de Pessoas vêm de 05/08/2026 e, na Etapa 6.4,
o diálogo ficou registrado como fora do critério. Campos em uma coluna abaixo de 576 px e em duas
abaixo de 768 px; tabela de Parentescos mais estreita; e-mail com quebra. O documento nunca
passava da janela (o diálogo é camada fixa), por isso o E2E-M4 confere também o interior do
diálogo. (c) Em Pessoas, a 360 px, o filtro Situação ia até 426 px e, com a lista aberta, a
página ficava deslocada para o lado; os filtros empilham em largura total, como em Usuários.

**Validação automatizada (04/11/2026, ambiente do autor):** `dotnet build` 0 avisos e 0 erros ·
`dotnet test` = **217 aprovados** (211 + 6: `RF9_InativarPessoaContaTests`, pessoa com conta
inativada com login recusado e convite descartado, reativar sem reativar a conta, pessoa do único
Admin → 400, próprio cadastro → 400, conta inativada com token válido → 401 em `/api/meus-dados`,
rota pública continua 200) · `vue-tsc -b` limpo · `npm run test` = **38 arquivos, 192 casos**
(182 + `usarFormularioDialogo.spec` 3, novo; `PaginaRelatoriosEbd.spec` 3: regra com os padrões,
regra com os valores digitados e limiares, regra e descrição só na aba Acompanhamento;
`PaginaPessoasLista.spec` 1: CEP antigo e guarda do único Admin no topo do diálogo; `cep.spec`
3; os specs das nove telas migradas para o composable passaram sem alteração) · `npm run build`
ok · `npm run test:e2e` = **25 aprovados** (11 `chromium` + 14 `mobile`; novos: E2E-09, guardas
do único Admin, como Superintendente, e do próprio cadastro, como Admin, pela tela; E2E-M4, 14
diálogos em 17 aberturas a 360, 430 e 1024 px sem nada passando da janela nem rolando para o lado dentro do
diálogo; E2E-M5, Painel do Admin, do Professor e do aluno, Pessoas, Turmas, Matérias, Aulas,
Matrículas, Atribuições, Usuários, Relatórios nas quatro abas, Igreja, Meus Dados e Chamada a 360
× 640, cada página parada e com a lista de cada Select aberta). Suíte completa executada antes
(211 / 182 / 20) e depois. Nas páginas migradas para o composable: 193 linhas a mais e 411 a
menos.

**Testes manuais (perfil `https` + `npm run dev`, desktop e 360 × 640), executados pelo autor em
04/11/2026:** inativação da pessoa ✔: pessoa com conta inativada em Pessoas, conta Inativo em
Usuários, login com "Usuário ou senha inválidos." e o link do convite pendente recusado ·
reativação ✔: a pessoa volta a Ativo e a conta continua Inativo · guardas ✔: o Admin não inativa
o próprio cadastro; como Superintendente, a pessoa do único Admin mostrou primeiro o erro do CEP
(defeito a), e depois da correção a guarda aparece no topo do diálogo, inclusive para o Admin sem
tocar no CEP · sessão aberta ✔: conta inativada em Usuários com a sessão aberta em outra janela;
a ação seguinte leva ao login · Acompanhamento ✔: regra com os padrões, com valores digitados e a
360 px; rótulos novos; parágrafo do relatório a 360 px e na impressão; limiares, regra e parágrafo
fora das outras abas · diálogos ✔: erros junto ao campo e avisos no topo nos diálogos migrados;
Editar pessoa a 360 e 430 px, Parentescos e Convite a 360 px dentro da tela · filtros de Pessoas
✔: Buscar e Situação empilhados a 360 px, lista de Situação aberta sem deslocar a página.

**Prints (`docs/evidencias/`, 22 arquivos):** `RF9-pessoa-inativa-conta-inativa.png`,
`RF9-conta-inativa-login-recusado.png`, `RF9-convite-descartado.png`,
`RF9-convite-descartado-link-invalido.png`, `RF9-reativar-conta-continua-inativa-pessoas.png`,
`RF9-reativar-conta-continua-inativa-usuarios.png`, `RF9-recusa-proprio-cadastro.png`,
`RF9-guarda-proprio-cadastro.png`, `RF9-guarda-unico-admin-superintendente.png`,
`RNF-14.4-sessao-encerrada.png`, `RF36-regra-acompanhamento.png`,
`RF36-regra-acompanhamento-ajustada.png`, `RF36-regra-acompanhamento-360.png`,
`RF36-rotulos-limiares.png`, `RF36-descricao-acompanhamento-360.png`,
`RF36-descricao-impressao.png`, `UI-g5-dialogos-regressao.png`, `RNF-dialogo-pessoa-360.png`,
`RNF-dialogo-pessoa-430.png`, `RNF-dialogo-parentescos-360.png`, `RNF-dialogo-convite-360.png`,
`RNF-pessoas-filtros-360.png`.

**Anotado no registro do projeto:** decisões, a consulta da duplicação por arquivo, o cálculo do
Acompanhamento conferido com o código e o que explicar na banca; três pendências de texto na
seção 9 do Plano. Código congelado a partir deste lote até o fim da avaliação.

## Corretiva G6 — perfil alterado encerra a sessão, pessoa inativa sem acesso nem função e Painel com todas as turmas ativas (06 e 07/11/2026)

**Escopo.** Última corretiva, a partir da revisão final da monografia de 06/11/2026. (1) RF14, RNF
14.5: o perfil vai dentro do token; o `ContaAtivaMiddleware`, na mesma consulta que confere a conta
ativa, compara o perfil do token com o da conta e responde 401 com o cookie da sessão apagado
quando são diferentes ("Seu perfil de acesso foi alterado. Entre novamente."); a pessoa entra de
novo e recebe o perfil atual. Salvar a conta sem mudar o perfil não derruba a sessão. (2) RF9, RNF
9.4: pessoa inativa não recebe acesso nem função; 400 com "Esta pessoa está inativa. Reative o
cadastro em Pessoas antes." ao criar ou reativar a conta, criar ou reativar uma atribuição e
matricular (a matrícula era aceita pela API, embora a lista de disponíveis escondesse a pessoa).
A mensagem aparece no topo dos diálogos, sem mudança nas telas. (3) RF3: o Painel da gestão e o do
professor consideram todas as turmas ativas, sem o filtro pelo tipo "EBD"; a revisão independente
do diff apontou que o cartão "Minhas turmas" do professor contava também as turmas inativas, e ele
passou à mesma base da lista. (4) RF22: reativar uma atribuição encerrada quando outra igual já
está ativa é recusado com a mensagem da criação (antes ficavam duas atribuições ativas iguais).
Rotas e DTOs inalterados; nenhuma migration. RNFs 14.5 e 9.4 aplicadas no .docx em 07/11/2026.

**Validação automatizada (07/11/2026, ambiente do autor):** `dotnet build` 0 erros · `dotnet test`
= **230 aprovados** (221 + 9: `RF14_PerfilAlteradoTests` 3, Admin rebaixado com 401 e cookie
apagado em `/api/usuarios` e em `/api/meus-dados` e com o perfil novo ao entrar de novo, nenhum
perfil alterado com o token antigo, sessão mantida ao salvar sem mudar o perfil;
`RF9_PessoaInativaSemAcessoTests` 5, uma por recusa, com o banco conferido;
`RF22_ReativarAtribuicaoTests` 1, recusa com a outra ativa e reativação depois de encerrá-la). Com
as regras desligadas, 7 dos 8 testes de perfil e de pessoa inativa falham (o oitavo protege contra
o falso positivo), e o de duplicidade também · `vue-tsc -b` limpo · `npm run test` = 38 arquivos,
192 casos · `npm run build` ok · `npm run test:e2e` = **25 aprovados** (11 `chromium` + 14
`mobile`). Suíte completa executada antes (221 / 192 / 25) e depois.

**Ajustes do mesmo dia (07/11/2026).** (a) SonarCloud: a regra `typescript:S9383` passou a ser
aplicada e apontou 27 promessas não aguardadas (`docs/resultados.md`, seção 8.6); as 27, todas em
funções síncronas, receberam `void`, sem mudar comportamento. (b) Perfil "Usuário" com acento no
seletor de Perfil (Novo usuário, Editar usuário e filtro), na coluna Perfil da lista e no
"Perfil:" da barra do topo; o valor enviado à API continua "Usuario" (`perfis.ts`; `perfis.spec`,
2 casos). Suíte depois dos ajustes: 230 xUnit, 194 Vitest (39 arquivos), `vue-tsc -b` limpo,
build ok e 25 Playwright.

**Testes manuais (perfil `https` + `npm run dev`, desktop e 360 × 640), executados pelo autor em
07/11/2026:** perfil alterado ✔: Admin de teste rebaixado a Professor com a sessão aberta em outra
janela; a ação seguinte responde 401 com "Seu perfil de acesso foi alterado. Entre novamente."
(aba Rede) e leva ao login; ao entrar de novo, Meu Painel de Professor e "Este recurso é restrito
a administradores." em `/usuarios`; salvar a conta sem mudar o perfil (Professor sobre Professor)
manteve a sessão aberta na outra janela, que continuou no Painel depois de recarregada (sem print)
· pessoa inativa ✔: criar conta, reativar conta, criar
atribuição e reativar atribuição com a mensagem no topo do diálogo, também a 360 px; matrícula
pedida pela API (Console do navegador) com 400 e a mesma mensagem; reativar o cadastro em Pessoas
e depois a conta funciona, como mostraram os testes seguintes, que criaram atribuição para a pessoa
reativada e entraram com a conta dela (sem print) · Painel ✔: a turma "G6
Jovens", de tipo Jovens, no Resumo por turma da gestão e no Meu Painel do professor; depois de
desativada, o cartão "Minhas turmas" e a lista mostram só as turmas ativas · duplicidade ✔:
reativar uma atribuição de Auxiliar com outra igual ativa mostra "Esta pessoa já possui uma
atribuição ativa com esta função neste departamento." Os prints do diálogo Novo usuário são
anteriores ao ajuste (b) e mostram "Usuario" no seletor.

**Prints (`docs/evidencias/`, 13 arquivos):** `RNF-14.5-401-perfil-alterado.png`,
`RNF-14.5-novo-perfil-professor.png`, `RNF-9.4-criar-conta.png`, `RNF-9.4-reativar-conta.png`,
`RNF-9.4-criar-atribuicao.png`, `RNF-9.4-reativar-atribuicao.png`, `RNF-9.4-matricula-api.png`,
`RNF-9.4-mensagem-360.png`, `RF3-painel-turma-tipo-jovens.png`,
`RF3-painel-gestao-turmas-ativas.png`, `RF3-painel-professor-tipo-jovens.png`,
`RF3-painel-professor-turma-desativada.png`, `RF22-reativar-atribuicao-duplicada.png`.

**Anotado no registro do projeto:** decisões e o que explicar na banca; RNFs 14.5 e 9.4 marcadas
como aplicadas na seção 9 do Plano.

## Conferência de 08/11/2026: pessoa inativa fora das disponíveis, matrículas encerradas ao inativar e Cadastro Inicial com o erro junto ao campo

**Escopo.** Conferência do `docs/resultados.md` para o TCC 2. (1) CSU12 FA2: teste da pessoa inativa
fora das pessoas disponíveis para matrícula (`RF28_DisponiveisTests`). (2) CSU16 FA2, passo 2: teste
das matrículas encerradas com a data de saída ao inativar a pessoa, com as presenças preservadas
(`RF9_InativarPessoaContaTests`). Os dois sem mudança de código de produção: o filtro e o
encerramento já existiam. (3) CSU01 FA1: no Cadastro Inicial, a validação da tela mostra a mensagem
junto a cada campo (antes, uma mensagem única abaixo do formulário), no padrão das demais telas
(`usarFormularioDialogo`), com "Corrija os campos destacados." acima do botão; com erro da API por
campo, a linha acima do botão mantém a mensagem geral da API, porque o formulário é mais alto que a
janela. API, rotas, DTOs e texto da monografia inalterados. (4) `docs/resultados.md`: 20 Aprovados e
4 Parciais; RNFs 9.3, 9.4, 14.4 e 14.5 na seção 3 (32 linhas; 28 cobertas e 4 parciais); contagens
pelas listas das suítes; citações conferidas contra os testes, os prints e a monografia.

**Validação automatizada (08/11/2026, ambiente do autor):** `dotnet build` 0 erros · `dotnet test` =
**235 aprovados** (233 + 2: `RF28_DisponiveisTests.PessoasDisponiveis_PessoaInativa_NaoApareceEntreAsDisponiveis`
e `RF9_InativarPessoaContaTests.InativarPessoa_EncerraAsMatriculasComDataDeSaidaEPreservaAsPresencas`;
com o filtro de situação ou o encerramento das matrículas retirado do serviço, o caso correspondente
falha) · `vue-tsc -b` limpo · `npm run test` = 39 arquivos, **196 casos** (194 + 2 em
`PaginaCadastroInicial.spec`; com a página anterior, os dois falham) · `npm run build` ok ·
`npm run test:e2e` = **25 aprovados** (11 `chromium` + 14 `mobile`; o E2E-01 passa pela tela
alterada).

**Testes manuais (perfil `https` + `npm run dev`, desktop e 360 × 640), executados pelo autor em
08/11/2026:** T1 ✔ Cadastro Inicial com Nome da igreja, Nome e E-mail do administrador vazios e senha
`abc`: "Informe o nome da igreja.", "Informe o nome do administrador.", "Informe o e-mail do
administrador." e "A senha deve ter pelo menos 6 caracteres." junto aos campos, "Corrija os campos
destacados." acima do botão e nenhuma chamada a `registrar-admin`; as mensagens somem ao digitar ·
T2 ✔ o mesmo a 360 × 640, sem rolagem lateral · T3 ✔ e-mail da igreja `contato@`: 400 da API,
"Informe um e-mail válido." junto ao campo e "Alguns campos enviados são inválidos. Verifique os
dados e tente novamente." acima do botão; somem ao corrigir · T4 ✔ pessoa de teste entre as
disponíveis em Matricular; inativada em Pessoas, não aparece mais na busca da lista.

**Prints (`docs/evidencias/`, 4 arquivos):** `RF1-cadastro-erros-junto-aos-campos.png`,
`RF1-cadastro-erros-360.png`, `RF1-cadastro-email-invalido-api.png`,
`RF28-disponiveis-sem-pessoa-inativa.png`.

**Registro corrigido no mesmo dia:** o T5 da Corretiva G4 dizia "vínculo repetido: aviso no topo do
diálogo"; o print `UI-g4-parentesco-erro.png` mostra o que foi feito, e o texto passou a descrever
isso: a pessoa já vinculada não aparece na busca do seletor Parente ("No results found").

## Menu em gaveta no celular: tentativa de correção e defeito conhecido (09/11/2026)

**Defeito.** No Chrome do iPhone (no iOS, o mesmo motor WebKit do Safari), com a página rolada,
o menu em gaveta e a máscara cinza param antes do fim da tela, e a página aparece numa faixa embaixo, por cima da borda do menu. Antes de
abrir o menu, a página inteira já rolou cerca de 70 px no Chrome do iPhone (o cabeçalho verde sai
parcialmente da tela), e a faixa que sobra embaixo da máscara tem a mesma altura. No Chrome do
computador a 360 px o corpo da página não rola e o defeito não aparece.

**Tentativa de correção.** A máscara do Drawer (PrimeVue 4) tinha `height: 100%`; passou a ficar
presa no topo e no fim da área visível (`top: 0; bottom: 0; height: auto`, em `web/src/style.css`,
commit `bf8e99b`), publicada no servidor em 09/11/2026 às 22:05. Só CSS; nenhuma tela, rota ou API
mudou.

**Validação automatizada (09/11/2026):** `vue-tsc -b` limpo · `npm run test` = 39 arquivos,
**196 casos** · `npm run test:e2e` = **25 aprovados** (11 `chromium` + 14 `mobile`; o E2E-M1 abre o
menu a 360 px). No Chromium a 360 × 640, a máscara e o menu vão do topo ao fim da janela (640 px) e
acompanham a janela aumentada para 720 px com o menu aberto (conferência com o Playwright). Nada
piorou.

**Teste no Chrome do iPhone, depois da publicação (09/11/2026, 22:21):** o defeito persiste, igual ao de
antes da alteração.

**Situação: defeito conhecido de apresentação, sem efeito funcional.** O menu continua utilizável:
todos os itens e o Sair aparecem e funcionam, e a faixa embaixo é só visual. Hipóteses para a
correção futura: (1) a altura de `100vh` no layout deixa o corpo da página rolar no iOS, cuja
altura de `100vh` inclui a área da barra de endereço do Chrome; os cerca de 70 px que a página rola batem
com a faixa que sobra embaixo da máscara; (2) um `transform` em algum ancestral faz o elemento
fixo se comportar como absoluto, preso ao documento e não à tela.

**Prints (`docs/evidencias/`, 2 arquivos):** `RF3-menu-celular-antes-da-correcao.jpeg` (Chrome do
iPhone, 09/11/2026, 18:22, antes da alteração) e `RF3-menu-celular-apos-tentativa.jpeg` (Chrome do
iPhone, 09/11/2026, 22:21, depois da publicação).

## Menu em gaveta no celular: segunda tentativa, sem correção (10/11/2026)

**Mudança.** O layout das telas internas passou de `min-height: 100vh` para `min-height: 100%`
(`web/src/components/layout/LayoutPrincipal.vue`, commit `54d56de`), publicado em 10/11/2026 às
00:11. Hipótese testada: no iPhone, `100vh` é maior que a área visível com as barras do Chrome
abertas, e o corpo da página rolava por isso. Antes da mudança, a busca por `transform`, `filter`,
`perspective`, `will-change`, `contain` e `backdrop-filter` nos ancestrais do cabeçalho e do menu
(`html`, `body`, `#app`, `.layout`) não encontrou nenhuma dessas propriedades, o que descartou a
outra hipótese da primeira tentativa. Só CSS; nenhuma tela, rota ou API mudou.

**Validação automatizada (10/11/2026):** `vue-tsc -b` limpo · `npm run test` = 39 arquivos,
**196 casos** · `npm run build` ok · `npm run test:e2e` = **25 aprovados** (11 `chromium` + 14
`mobile`; o E2E-M1 abre o menu e o E2E-M5 confere as páginas a 360 px).

**Teste no Chrome do iPhone (no iOS, o mesmo motor WebKit do Safari), depois da publicação
(10/11/2026, 00:29 a 00:30):** com as barras do Chrome visíveis, a máscara e o menu vão até o fim da área visível, encostados na barra inferior do Chrome; nesse
estado, o botão Sair fica parcialmente atrás da barra inferior (print das barras visíveis) · com as
barras recolhidas pela rolagem, a faixa embaixo da máscara aparece, no Painel e na lista de
alunos, e o Sair aparece inteiro (print da segunda tentativa, no Painel).

**Conclusão.** A hipótese do `100vh` não explica o defeito: o Painel também é página longa (tem as
tabelas de aulas e de turmas) e rola como a lista de alunos. A máscara parece manter a altura da
área visível com as barras abertas e não acompanhar o recolhimento delas.

**Situação: defeito conhecido de apresentação, sem efeito funcional.** O menu continua utilizável.
As duas alterações (máscara com `top: 0; bottom: 0` e layout com `min-height: 100%`) ficam no
código; os testes automatizados, inclusive os de ponta a ponta, confirmam que nada piorou. Sem
novas tentativas antes da banca. Candidatos para depois, um de cada vez e com teste no Chrome do
iPhone: (1)
dimensionar a máscara pela área grande da tela (`100lvh`); (2) desligar o bloqueio de rolagem do
Drawer ao abrir (`blockScroll`).

**Prints (`docs/evidencias/`, 2 arquivos):** `RF3-menu-celular-barras-visiveis.jpeg` (Chrome do
iPhone, 10/11/2026, 00:29, barras visíveis) e `RF3-menu-celular-segunda-tentativa.jpeg` (Chrome do
iPhone, 10/11/2026, 00:30, barras recolhidas, Painel).

## Menu em gaveta no celular: defeito restrito ao Chrome do iOS (10/11/2026)

**Navegador dos testes anteriores.** Os testes das duas tentativas (blocos de 09/11 e de 10/11,
acima) e o vídeo abaixo foram feitos no Chrome do iPhone (no iOS, o mesmo motor WebKit do Safari);
as barras citadas nesses blocos são as do Chrome.

**Vídeo no Chrome do iPhone (10/11/2026, 00:55), com o código no ar (commit `54d56de`) e o menu
aberto.** Três sintomas, um por quadro: (1) faixa: com as barras recolhidas, a máscara e o menu
param antes do fim da tela; (2) fundo rola: arrastar faz a página de fundo rolar, porque o
bloqueio de rolagem do Drawer não segura no iOS; (3) esticado: ao rolar dentro do menu, a lista
estica e volta como elástico. Com as barras visíveis, a lista do menu rola até o Sair: o Sair é
alcançável.

**Teste no Safari do iPhone, com o mesmo código (10/11/2026, 01:13 a 01:16):** S1 ✔ com a barra
recolhida, o menu vai até o fim da área da página, sem a faixa e com o Sair inteiro · S3 ✔ o Sair
leva à tela de login.

**Situação: defeito conhecido de apresentação restrito ao Chrome do iOS, sem efeito funcional.** O
menu continua utilizável nos dois navegadores, e no Safari o defeito não aparece. Sem novas
tentativas antes da banca: uma correção para o Chrome arrisca quebrar o Safari, que funciona com o
código atual. Candidatos para depois da banca, um de cada vez e sempre testando no Chrome e no
Safari do iPhone: `overscroll-behavior: contain` no conteúdo do menu, `touch-action: none` na
máscara e o bloqueio de rolagem do Drawer ao abrir (`blockScroll`).

**Prints (`docs/evidencias/`, 4 arquivos):** `RF3-menu-celular-video-faixa.jpeg`,
`RF3-menu-celular-video-fundo-rola.jpeg` e `RF3-menu-celular-video-esticado.jpeg` (quadros do vídeo
no Chrome do iPhone, 10/11/2026, 00:55) e `RF3-menu-safari-barras-recolhidas.jpeg` (Safari do
iPhone, 10/11/2026, 01:13 a 01:16).

## Alinhamento dos botões da coluna Ações da lista de aulas (10/11/2026)

**Escopo.** Ajuste cosmético na aba Aulas da Página da Turma. No desktop, o botão "Fazer chamada"
(134 px) era mais largo que "Ver chamada" (121 px), e o ⋮ das linhas mudava de posição em 13 px.
Os dois botões passaram a ter a mesma largura mínima (140 px), e o ⋮ fica na mesma posição em todas
as linhas (`web/src/paginas/privado/aulas/PaginaAulasTurma.vue`, só CSS, commit `055d149`),
publicado no servidor em 10/11/2026 por volta das 21h20. Abaixo de 768 px, nos cartões, o botão já
ocupava o espaço que sobra (246 px a 360 px) e nada mudou. Nenhum texto, comportamento, rota ou
API mudou.

**Validação automatizada (10/11/2026):** `vue-tsc -b` limpo · `npm run test` = 39 arquivos,
**196 casos** · `npm run build` ok · `npm run test:e2e` = **25 aprovados** (11 `chromium` + 14
`mobile`). Medição no navegador, com uma aula de cada situação na mesma turma: no desktop, os dois
botões com 140 px e o ⋮ na mesma posição nas duas linhas; a 360 px, botões de 246 px, ⋮ na mesma
posição e largura do documento igual à da janela.

**Testes manuais, executados pelo autor em 10/11/2026:** T1 ✔ desktop: "Fazer chamada" e "Ver
chamada" com a mesma largura e o ⋮ alinhado em todas as linhas · T2 ✔ 360 × 640: cartões com o
botão na largura disponível, o ⋮ alinhado e sem rolagem lateral.

**Prints (`docs/evidencias/`, 2 arquivos):** `RF31-acoes-alinhadas-desktop.png`,
`RF31-acoes-alinhadas-360.png`.

## Ajustes antes da banca, Lote A: diálogos, link de voltar, visitantes, ação da aula Consolidada e textos (14/11/2026)

**Escopo.** Cinco ajustes de interface, sem mudar rota, DTO, banco nem monografia:

- **(A1) Diálogos e confirmações.** Saíram a borda fina e o anel de foco. O espaçamento ficou
  maior (28 px nas laterais no desktop, 20 px abaixo de 768 px). Pelo teclado, o botão em foco,
  inclusive o X, muda só o fundo: o preenchido escuro fica um tom mais claro, o preenchido claro
  um tom mais escuro, e o contornado, o de texto e o X ganham um fundo leve
  (`web/src/style.css`).
- **(A2) Link de voltar do cabeçalho.** Ficou maior, em verde e negrito, com seta, e tem 44 px de
  área de toque abaixo de 768 px (`PageHeader.vue`).
- **(A3) Presenças da aula (CSU09 FA4).** Ganhou o indicador Visitantes, com o total gravado na
  chamada. Ele fica fora de Registros, que conta só matrículas.
- **(A4) Aula Consolidada na aba Aulas.** O botão principal é "Ver presenças" e abre as presenças
  registradas. O item "Ver presenças registradas" sai do ⋮ só nessa situação; Em aberto e Não
  realizada não mudaram. O rótulo longo "Ver presenças registradas" foi medido e descartado: a
  1366 px, a linha da tabela passava de 69 para 91 px, e a Matéria quebrava em 3 linhas em vez
  de 2. Com o rótulo curto, as medidas são as de antes.
- **(A5) Textos sem ponto e vírgula.** Dezoito textos da interface e as mensagens da importação
  passaram a frases com ponto final (RNF 41.3; `PessoaImportacaoServico`). Os Motivos do
  Acompanhamento ficam numa frase só, separados por vírgula e com inicial minúscula a partir do
  segundo. O CSV continua com o campo da API. O Termo de Uso não mudou.

**Validação automatizada (14/11/2026):**

- `dotnet build`: 0 erros.
- `dotnet test`: **237 aprovados**. São 235 + 2:
  `RF32_ChamadaTests.Registrar_ComVisitantes_GravaNaAulaEDevolveNoGet` e
  `RF41_ImportacaoTests.Importar_LinhaComVariosAvisos_MostraCadaAvisoComoFrase`.
- `vue-tsc -b`: limpo.
- `npm run test`: 40 arquivos, **202 casos**. São 196 + 6: `PaginaPresencasAula.spec` 2, arquivo
  novo; `PaginaAulasTurma.spec` 3; `PaginaRelatoriosEbd.spec` 1. Com as páginas anteriores,
  falham os casos de visitantes, da aula Consolidada e dos Motivos.
- `npm run build`: ok.
- `npm run test:e2e`: **25 aprovados** (11 `chromium` + 14 `mobile`).
  - **E2E-M4:** confere o foco pelo fundo nos 14 diálogos, em 17 aberturas por largura. No botão
    em foco pelo teclado não há contorno nem anel, e o fundo difere do mesmo botão sem foco. Com o
    contorno da primeira versão, o teste reprova.
  - **E2E-M1:** mede o link de voltar e o botão da aula Consolidada a 360 px.
  - **E2E-06:** abre as presenças pelo botão.
  - **E2E-06 e E2E-M5:** conferem o botão e o ⋮ com diferença de centros de no máximo 1 px. A
    diferença medida foi de 0 px antes e depois do ajuste, a 1366, 1280 e 360 px.

**Testes manuais (perfil `https` + `npm run dev`, desktop e 360 × 640), executados pelo autor em
14/11/2026:**

- **T1 ✔** Nova pessoa, sem a borda fina e com mais margem.
- **T2 ✔** Confirmação de Excluir aula sem borda e inteira a 360 px.
- **T3 ✔** "← Turmas EBD" em verde e negrito. A 360 px, fácil de tocar.
- **T4 ✔** Chamada com Visitantes = 3, consolidada. Em Ver presenças: Registros 2, Presentes 1,
  Ausentes 1, Visitantes 3.
- **T5 ✔** 1366 px:
  - aula Consolidada com "Ver presenças" em uma linha e ⋮ sem o item repetido;
  - Em aberto com "Fazer chamada" e o item no ⋮;
  - linhas com a altura de antes.
- **T6 ✔** O mesmo nos cartões a 360 px, sem rolagem lateral.
- **T7 ✔** Avisos e confirmação da chamada em frases.
- **T8 ✔** Importar CSV: descrição em frases. O nome foi trocado só na segunda linha do arquivo:
  - a primeira linha saiu como Criado, com dois avisos em frases (data e CEP);
  - a segunda linha foi Ignorada e destacada, com "Já existe uma pessoa com este nome. Linha
    ignorada para conferência. Se for outra pessoa, cadastre manualmente."

  O caso com três avisos é coberto pelo xUnit.
- **T9 ✔** Acompanhamento com os Motivos separados por vírgula e a descrição em frases.
- **T10 ✔** Meus Dados, Editar pessoa com conta, informação de Usuários e nota do Painel em frases.

**Acertos depois dos testes manuais, conferidos pelo autor em 14/11/2026:**

1. **Foco nos diálogos.** A primeira versão punha um contorno verde de 2 px no botão em foco. O
   contorno aparecia também sem Tab: no Excluir da confirmação a 360 px e no Importar depois da
   importação. Saiu de todos os botões dos diálogos e das confirmações, inclusive do X. Ficou só a
   mudança de fundo, conferida em Nova pessoa (X, Cancelar e Salvar), na confirmação de Excluir a
   360 px e no Importar.
2. **Motivos.** Passaram a ter inicial minúscula a partir do segundo: "2 faltas consecutivas,
   frequência abaixo do mínimo (60%)".

**Prints (`docs/evidencias/`, 7 arquivos):**

- `RNF-dialogo-foco-fundo.png`
- `UI-voltar-360.png`
- `CSU09-FA4-presencas-visitantes.png`
- `RF31-acao-consolidada-desktop.png`
- `RF31-acao-consolidada-360.png`
- `RF41-importacao-avisos-frases.png`
- `RF36-motivos-virgula.png`

## Ajustes antes da banca, Lote B: Turmas EBD fora do menu do Professor e histórico da aba Alunos recortado na turma (14/11/2026)

**Escopo.** Dois ajustes sem mudar rota, DTO, banco nem monografia.

- **(B1) Turmas EBD fora do menu do Professor (CSU17).** O item "Turmas EBD" e o título "EBD"
  saíram do menu lateral do Professor (`MenuLateral.vue`). Ele abre as turmas dele por Minhas
  Turmas ou pelo Painel. Os perfis administrativos mantêm a seção e o item; para o perfil Usuario
  nada muda. A rota `/departamentos` continua aberta por endereço, e a API devolve ao Professor
  só as turmas em que ele tem atribuição ativa.
- **(B2) Histórico de presenças recortado na turma (CSU14).** Aberto pela aba Alunos, o histórico
  mostra só as aulas daquela turma, com os totais dela e o aviso "Mostrando somente as presenças
  nesta turma." (`DialogHistoricoPresencas.vue`, prop `departamentoId`, que
  `PaginaMatriculasTurma.vue` preenche com a turma da rota). Aberto pela tela Pessoas, mostra as
  aulas de todas as turmas, sem aviso. A coluna Turma continua. O filtro usa o `departamentoId`
  que cada registro da API já traz.

**Validação automatizada (14/11/2026):**

- `dotnet build`: 0 erros.
- `dotnet test`: **238 aprovados** (237 + 1, em classe nova):
  `RF19_ListarTurmasTests.ListarTurmas_Professor_RecebeSoAsTurmasComAtribuicaoAtiva`. O
  `GET /api/departamentos` devolve ao Professor só a turma com atribuição ativa e à gestão as
  duas; com o filtro da API retirado, o caso falha.
- `vue-tsc -b`: limpo.
- `npm run test`: 40 arquivos, **205 casos** (202 + 3):
  - `MenuLateral.spec` 1: os perfis administrativos mantêm a seção EBD e Turmas EBD; o caso do
    Professor passou a exigir o menu sem os dois;
  - `DialogHistoricoPresencas.spec` 2: com a turma, só os registros dela, os totais dela e o
    aviso; sem a turma, todas as turmas e sem aviso;
  - no `PaginaMatriculasTurma.spec`, o caso do histórico ganhou um registro de outra turma, que
    não aparece.

  Com o diálogo e a aba Alunos anteriores, os casos do recorte falham.
- `npm run build`: ok.
- `npm run test:e2e`: **25 aprovados** (11 `chromium` + 14 `mobile`). O E2E-05 confere o menu
  do Professor sem Turmas EBD.

**Testes manuais (perfil `https` + `npm run dev`, desktop e 360 × 640), executados pelo autor em
14/11/2026:**

- **T1 ✔** Menu do Professor só com Painel, Minhas Turmas, Meus Dados e Relatórios EBD, sem o
  título "EBD".
- **T2 ✔** Minhas Turmas › Abrir turma abre a turma, e o link de voltar leva a Minhas Turmas.
- **T3 ✔** `/departamentos` digitado na barra abre a lista só com as turmas do Professor.
- **T4 ✔** Aba Alunos › ⋮ › Histórico de presenças, como Professor: aviso do recorte, só as aulas
  da turma e os totais dela.
- **T5 ✔** O mesmo a 360 × 640, em cartões.
- **T6 ✔** Admin com a seção "EBD" e Turmas EBD no menu.
- **T7 ✔** Pessoas › Histórico de presenças do mesmo aluno: aulas das duas turmas, sem aviso.
- **T8 ✔** Admin pela aba Alunos da turma: o mesmo recorte do T4.

**Prints (`docs/evidencias/`, 4 arquivos):** `CSU17-menu-professor-sem-turmas-ebd.png`,
`CSU14-historico-recorte-turma.png`, `CSU14-historico-recorte-turma-360.png`,
`CSU14-historico-pessoas-todas-turmas.png`.

## Ajustes antes da banca, Lote C: altura dos cartões da chamada, blocos da própria conta no Painel e filtro em Minhas Turmas (14/11/2026)

**Escopo.** Quatro ajustes de interface, sem mudar rota, DTO, banco nem monografia:

- **(C1) Cartões da chamada com a mesma altura (CSU10, RNF 32.6).** A etiqueta "Sem registro"
  saiu da linha do nome e foi para a segunda linha, ao lado de "+ observação"
  (`LinhaChamada.vue`). Antes, ela descia para outra linha quando o nome não cabia, e o cartão
  mudava de altura ao marcar o aluno. Agora, com a observação fechada, a altura é a mesma com e
  sem a etiqueta.
- **(C2) Turmas em que sou aluno(a) (RF3, CSU04).** No fim dos Painéis administrativo e do
  Professor, a conta que também está matriculada numa turma **ativa** vê o bloco "Turmas em que
  sou aluno(a)", com "Minha frequência" para cada turma (componente novo
  `components/painel/TurmasComoAluno.vue`; cartões abaixo de 768 px, tabela no desktop). Com
  matrícula só em turma inativa, o bloco não aparece. O Painel do perfil Usuario não mudou. Se a
  lista da conta não carregar, o resto do painel continua.
  *Superado em 12/12/2026 no Painel da gestão (entrega 6a): o bloco saiu, porque repete Minhas
  Turmas. No Painel do Professor, o bloco saiu em 13/12/2026 (entrega 6b).*
- **(C2b) Aulas em aberto das minhas turmas (RF3, CSU04).** No Painel administrativo, a conta
  que também tem atribuição ativa vê, antes das tabelas, as aulas Em aberto das turmas ativas em
  que tem atribuição, com data, turma, matéria e "Fazer chamada". Os dados vêm das aulas que o
  painel já carrega, sem chamada nova à API. Sem atribuição, ou sem aula em aberto, nada aparece.
  *Superado em 12/12/2026 (entrega 6a): o bloco virou "Suas chamadas pendentes", no início do Painel
  da gestão, e as aulas vêm da rota própria do Painel (`GET /api/relatorios/ebd/painel-gestao`).*
- **(C3) Filtro de situação em Minhas Turmas (RF5, CSU06).** A tela ganhou "Mostrar:" com
  Ativas, Inativas e Todas, no padrão de Turmas EBD e começando em Ativas. O filtro é feito na
  tela, vale para os cartões e para a tabela, e a API não mudou. Clicar de novo na opção marcada
  não deixa o filtro vazio. A mensagem de lista vazia acompanha o filtro: "Você ainda não possui
  vínculo com turmas.", "Você não possui vínculo com turmas ativas." ou "Você não possui vínculo
  com turmas inativas.".

**Limitação conhecida (vínculo único por turma).** A lista de Minhas Turmas
(`PessoaServico.ListarMinhasTurmasAsync`) devolve um vínculo por turma. Se a conta de perfil
Professor ou administrativo for aluno(a) e tiver atribuição ativa na mesma turma, prevalece o
vínculo da atribuição (Professor ou Auxiliar). Na conta de perfil Usuario a atribuição não entra
na lista (RNF 21.4) e o vínculo Aluno continua. No primeiro caso, a turma aparece em Minhas
Turmas com "Abrir turma", sem "Minha frequência", e não entra no bloco "Turmas em que sou
aluno(a)" do Painel. Corrigir exige mudar a resposta da API para mais de um vínculo por turma,
fora do escopo dos ajustes; fica registrado para os trabalhos futuros.

**Validação automatizada (14/11/2026):**

- `dotnet build`: 0 erros.
- `dotnet test`: **238 aprovados**, sem mudança (a API não mudou).
- `vue-tsc -b`: limpo.
- `npm run test`: 42 arquivos, **218 casos** (205 + 13):
  - `PaginaPainel.spec` (9, arquivo novo): Admin e Professor matriculados veem o bloco no fim, só
    com as turmas ativas; sem matrícula em turma ativa (sem turmas, só atribuição ou só turma
    inativa), o bloco não aparece; Admin com atribuição vê as aulas Em aberto antes das tabelas,
    na tabela e nos cartões, e sem atribuição não vê; o Painel do usuário não ganha os blocos; a
    falha da carga não derruba o painel; a resposta antiga é descartada depois de um Recarregar;
  - `PaginaMinhasTurmas.spec` (4, arquivo novo): começa em Ativas e esconde a inativa, sem
    esvaziar ao clicar de novo; Inativas mostra só a inativa; Todas mostra as duas na tabela;
    mensagem de lista vazia por filtro, nos cartões e na tabela;
  - no `LinhaChamada.spec`, o caso "sem registro" passou a exigir a etiqueta na linha de
    "+ observação" e fora da linha do nome.

  Com as telas anteriores, falham os casos que exigem os blocos do Painel e o filtro; o da
  resposta antiga falha sem a guarda que a descarta.
- `npm run build`: ok.
- `npm run test:e2e`: **25 aprovados** (11 `chromium` + 14 `mobile`). O E2E-04 mede a altura do
  cartão de um aluno com a etiqueta, marcado e desmarcado, a 1366 px no `chromium` e a 360 px no
  `mobile`, com tolerância de 0,5 px. Com a etiqueta de volta na linha do nome, o E2E-04 reprova
  nos dois projetos com 31 px de diferença. Nenhum cenário E2E depende de turma inativa em Minhas
  Turmas: a semente cria todas as turmas ativas.

**Testes manuais (perfil `https` + `npm run dev`, desktop e 360 × 640), executados pelo autor em
14/11/2026:**

- **T1 ✔** Chamada de uma aula Em aberto sem registros, a 1366 px: "Sem registro" ao lado de
  "+ observação" e todos os cartões com a mesma altura.
- **T2 ✔** Marcar e desmarcar um aluno: a etiqueta some e volta, e a altura do cartão não muda.
- **T3 ✔** O mesmo a 360 × 640.
- **T4 ✔** "+ observação" aberto: o cartão cresce pelo campo, como previsto.
- **T5 ✔** Admin matriculado numa turma ativa e numa inativa: no fim do Painel, "Turmas em que
  sou aluno(a)" só com a turma ativa, sem a etiqueta "Inativa"; "Minha frequência" abre a
  frequência dela.
- **T6 ✔** O mesmo a 360 px, em cartões, sem rolagem lateral.
- **T7 ✔** Professor matriculado: o mesmo bloco no fim do painel dele, só com a turma ativa.
- **T8 ✔** Conta com matrícula só em turma inativa: o bloco não aparece.
- **T9 ✔** Perfil Usuario: o Painel de sempre, com a turma inativa marcada.
- **T10 ✔** Admin com atribuição de Professor e aula Em aberto: "Aulas em aberto das minhas
  turmas" antes das tabelas, com data, turma e matéria; "Fazer chamada" abre a chamada.
- **T11 ✔** O mesmo a 360 px, em cartões.
- **T12 ✔** Admin sem matrícula e sem atribuição: o Painel igual ao de antes.
- **T13 ✔** Minhas Turmas a 1366 px: começa em Ativas, sem a turma inativa; Inativas mostra só
  a inativa.
- **T14 ✔** Todas mostra as turmas ativas e a inativa; clicar de novo na opção marcada não a
  desmarca.
- **T15 ✔** O mesmo a 360 × 640: cartões, filtro sem rolagem lateral e mensagem de lista vazia
  de acordo com o filtro.

**Prints (`docs/evidencias/`, 7 arquivos):**

- `RNF-32.6-sem-registro-altura-igual-1366.png` (T1 e T2: dois alunos marcados e dois sem
  registro, todos os cartões com a mesma altura)
- `RNF-32.6-sem-registro-altura-igual-360.png` (T3)
- `RF3-painel-gestao-turmas-como-aluno.png` (T5)
- `RF3-painel-professor-turmas-como-aluno.png` (T7)
- `RF3-painel-gestao-minhas-aulas-abertas.png` (T10)
- `RF5-minhas-turmas-filtro-inativas-1366.png` (T13)
- `RF5-minhas-turmas-filtro-todas-360.png` (T15, com o filtro em Todas: as turmas ativas e a
  inativa, marcada "Inativa")

Os prints anteriores `RNF-32.6-sem-registro-desde-a-carga.png` e
`RNF-32.6-sem-registro-baixa-ao-marcar.png` mostram a etiqueta na linha do nome, como era antes do
C1; continuam valendo como prova da regra do registro explícito.

## Ajustes antes da banca, Lote D: link de voltar pela tela de origem, cabeçalhos e fontes (14/11/2026)

**Escopo.** Cinco ajustes de interface, sem mudar API, rota, DTO, banco nem monografia:

- **(D1) Voltar para a tela de origem.**
  - **Página da Turma:** aberta por Minhas Turmas, o link de voltar diz "Minhas Turmas" e
    volta para lá, em qualquer perfil; aberta por Turmas EBD, diz "Turmas EBD", também para o
    Professor. A origem continua depois de trocar de aba e de ir à chamada ou às presenças e
    voltar. Sem origem conhecida (endereço digitado, página recarregada ou turma aberta pelo
    Painel), vale a regra por perfil: gestão para Turmas EBD, Professor para Minhas Turmas.
  - **Minha frequência:** aberta pelo Painel, o link diz "Painel" e volta para lá; aberta por
    Minhas Turmas, continua "Minhas Turmas".
  - A origem fica só na memória da aplicação aberta no navegador
    (`aplicacao/rotas/origemNavegacao.ts`, registrado no roteador), por isso a recarga da
    página volta à regra por perfil.
  - Comportamento conhecido: voltar pelo navegador a partir de uma tela de fora da turma conta
    como nova entrada. Se essa tela é Minhas Turmas ou Turmas EBD, o link passa a apontar para
    ela; se é outra, como o Painel, vale a regra por perfil. Exemplo: Minhas Turmas → turma →
    Turmas EBD (menu) → Voltar do navegador: o link passa a dizer "Turmas EBD".
- **(D2) Minhas Turmas com o cabeçalho padrão** das outras telas, com o Recarregar nas ações.
- **(D3) Minha frequência:** subtítulo "Turma <nome>"; a linha do período passou de 13 para
  14 px, na cor do texto comum.
- **(D4) Relatórios EBD:** o subtítulo do Professor é "Frequência da turma, acompanhamento e
  ranking de faltas", sem o resumo do dia, cuja aba ele não tem. O da gestão não mudou.
- **(D5) Fontes:** subtítulo dos cabeçalhos e linha da equipe da Página da Turma com 15 px; o
  "Mostrar:" de Turmas EBD e de Minhas Turmas com o tamanho e a cor do rótulo "Buscar" de
  Usuários, sem transparência.

**Validação automatizada (14/11/2026):**

- `dotnet test`: **238 aprovados**, sem mudança (a API não mudou).
- `vue-tsc -b`: limpo.
- `npm run test`: 44 arquivos, **231 casos** (218 + 13):
  - `origemNavegacao.spec` (7, arquivo novo, com o roteador real): regra por perfil sem
    origem; Minhas Turmas mantida na troca de aba, na chamada e nas presenças; Turmas EBD
    também para o Professor; entrada por outra tela ou por outra turma esquece a origem;
    navegação recusada não muda a origem; endereço com barra no fim ou maiúsculas; Minha
    frequência pelo Painel e pelas outras telas;
  - `PaginaTurma.spec` +2: a gestão que abre por Minhas Turmas volta para lá depois de trocar de
    aba e de ir à chamada; o Professor que abre por Turmas EBD volta para Turmas EBD;
  - `PaginaMinhaFrequencia.spec` (2, arquivo novo): subtítulo "Turma <nome>"; voltar pelo
    Painel, por Minhas Turmas e sem origem;
  - `PaginaRelatoriosEbd.spec` +1 (subtítulo por perfil) e `PaginaMinhasTurmas.spec` +1
    (cabeçalho padrão com o Recarregar nas ações).

  Com as páginas anteriores, os casos novos das páginas falham; os do módulo falham quando a
  origem não sobrevive à troca de aba e à chamada.
- `npm run build`: ok.
- `npm run test:e2e`: **25 aprovados** (11 `chromium` + 14 `mobile`), sem cenário novo:
  - **E2E-05:** o Professor abre a turma por Turmas EBD (endereço digitado) e o link diz "Turmas
    EBD" depois da troca de aba e da ida e volta da página da aula; com a página recarregada,
    "Minhas Turmas". Confere também o subtítulo de Relatórios do Professor.
  - **E2E-M1:** o aluno abre Minha frequência pelo Painel e o link diz "Painel"; subtítulo
    "Turma <nome>" com 15 px; período com 14 px, na cor do texto.
  - **E2E-M5:** Minhas Turmas a 360 px sem nada passar da borda; equipe da turma com 15 px; o
    "Mostrar:" de Turmas EBD e de Minhas Turmas com o mesmo tamanho, cor e opacidade do
    "Buscar" de Usuários, medidos no navegador.

**Testes manuais (perfil `https` + `npm run dev`, desktop e 360 × 640), executados pelo autor em
14/11/2026:**

- **T1 ✔** Admin abre uma turma por Minhas Turmas: o link diz "← Minhas Turmas".
- **T2 ✔** Troca para Alunos e volta para Aulas: o link continua "Minhas Turmas".
- **T3 ✔** Abre "Fazer chamada" e volta pelo link com o nome da turma: continua "Minhas
  Turmas"; o clique abre Minhas Turmas.
- **T4 ✔** Admin abre a turma por Turmas EBD (⋮ › Abrir turma): o link diz "Turmas EBD".
- **T5 ✔** F5 numa turma aberta por Minhas Turmas: o link volta a "Turmas EBD", pela regra do
  perfil.
- **T6 ✔** Professor abre a turma por Minhas Turmas: "Minhas Turmas", como antes.
- **T7 ✔** Minha frequência aberta pelo Painel: "← Painel", subtítulo "Turma <nome>" e período
  maior e mais escuro; o clique volta ao Painel.
- **T8 ✔** A mesma frequência aberta por Minhas Turmas: "Minhas Turmas".
- **T9 ✔** Minhas Turmas a 1366 px: cabeçalho padrão, Recarregar à direita e "Mostrar:" como o
  "Buscar" de Usuários.
- **T10 ✔** O mesmo a 360 px: Recarregar abaixo do título, nada rolando para o lado.
- **T11 ✔** Relatórios EBD: subtítulo do Professor sem "resumo do dia"; o do Admin como antes.
- **T12 ✔** Turmas EBD com "Mostrar:" sem transparência e Página da Turma com a linha da equipe
  maior, também a 360 px, sem rolagem lateral.

**Prints (`docs/evidencias/`, 4 arquivos):**

- `UI-turma-voltar-minhas-turmas.png` (T3: turma do Admin com "← Minhas Turmas" na aba Aulas)
- `UI-minha-frequencia-cabecalho.png` (T7: aberta pelo Painel, com "← Painel", "Turma Jovem" e o
  período)
- `UI-minhas-turmas-cabecalho-1366.png` (T9)
- `UI-minhas-turmas-cabecalho-360.png` (T10)

## Ajustes antes da banca, primeiro grupo de dezembro: casos de uso parciais, isolamento entre igrejas, permissões da RNF 21.4, resumo do dia e convite com sessão aberta (07 e 08/12/2026)

**Escopo.** Ajustes pedidos pelo autor, sem migração de banco e sem mudar o texto do Termo de Uso
e Sigilo:

- **(1) Testes dos casos de uso que estavam Parciais.** Sair pelo menu (CSU03), matéria pela
  API (CSU08), edição e inativação de turma (CSU17) e encerramento de atribuição pela interface
  (CSU18). Só testes; dois botões ganharam `data-testid` (`turma-alternar-ativo` e
  `atribuicao-encerrar`).
- **(2) Isolamento entre igrejas para pessoa e turma.** O Admin de outra igreja não vê a pessoa
  nem a turma na lista, recebe 404 ao abrir e ao alterar, e o banco não muda. Só testes.
- **(3) Permissões da RNF 21.4 nas consultas de turma e de atribuição.**

  | Rota | Antes | Agora |
  |---|---|---|
  | `GET /api/atribuicoes` e `GET /api/atribuicoes/{id}` | 200 para qualquer perfil | só a gestão; Professor e Usuario recebem 403 |
  | `GET /api/atribuicoes/departamento/{id}` | 200 para qualquer perfil | gestão ou Professor com atribuição ativa na turma; os demais recebem 403; turma inexistente ou de outra igreja, 404 |
  | `GET /api/atribuicoes/departamento/{id}`, campo `perfilConta` | perfil da conta de cada pessoa para todos | só para a gestão; para o Professor vem `null` |
  | `GET /api/departamentos/{id}` | 200 para qualquer perfil | gestão ou Professor com atribuição ativa na turma; os demais recebem 403 |
  | `GET /api/departamentos` com perfil Usuario | as turmas da atribuição | lista vazia |

  No front, o perfil Usuario que chega por endereço a `/departamentos`, `/aulas/:aulaId/chamada`,
  `/aulas/:aulaId/presencas` ou `/relatorios/ebd` volta a Minhas Turmas com o aviso "Sua conta
  não tem perfil para operar turmas…". A Minha frequência continua aberta ao perfil Usuario.
  Nenhuma tela do Professor ou da gestão perdeu acesso: as telas do Professor que usam a lista da
  equipe leem só o nome, o id e a função de cada pessoa. A regra de perfil da listagem de turmas
  passou a usar a mesma definição de perfil administrativo do restante da API, sem mudança de
  comportamento.
- **(4) Resumo do dia (RF38).** A turma inativada que teve aula na data entra no detalhamento e
  nos totais. A turma inativa sem aula na data continua fora.
- **(5) Link do convite com sessão aberta (CSU22).** Quem abre o link com uma conta conectada no
  navegador vê "Você está conectado(a) como <e-mail>. Para ativar este convite, saia da sua conta
  antes.", com os botões **Sair e ativar o convite** e **Voltar ao sistema**. Enquanto a sessão
  está aberta, o convite não é validado nem consumido. A tela abre mesmo com o termo pendente na
  sessão. Antes, quem abria o link logado caía no Painel sem aviso.
- **(6) Aviso da tela Usuários.** A frase sobre a senha ficou restrita à redefinição: "Na
  redefinição de acesso, a senha nunca é digitada pelo administrador."

**Mudança de contrato da API.** `GET /api/atribuicoes/departamento/{id}` com uma turma que não
existe na igreja passou de **200 com lista vazia** para **404** com `{ mensagem }`, para
qualquer perfil, inclusive a gestão. É a mesma resposta que Matérias e Aulas já davam para
turma inexistente (corretiva da 7.1), e vem da verificação de acesso à turma que a rota passou a
fazer (RNF 21.4). Nenhuma tela dependia da lista vazia: o front só chama a rota a partir de uma
turma aberta. Provas: `RF21_AcessoTurmaEAtribuicoesTests`, casos
`AtribuicoesDaTurma_GestaoEProfessorDaTurma_DemaisRecebem403` (turma 999999 → 404) e
`AtribuicoesDeOutraIgreja_Retorna404` (turma de outra igreja → 404). As demais mudanças de
resposta estão na tabela do item (3).

**Validação automatizada (08/12/2026):**

- `dotnet build`: 0 avisos, 0 erros.
- `dotnet test`: **257 aprovados** (238 + 19):
  - `RF2_LogoutTests` (1, novo): o encerramento de sessão devolve o cookie `kh_token` vazio,
    expirado, `HttpOnly`, `Secure` e com `Path=/`; a requisição seguinte recebe 401;
  - `RF24_RF25_MateriaTests` (3, novo): criar com nome e ordem, nome repetido na turma recusado
    (também em maiúsculas), o mesmo nome aceito em outra turma, edição, e 403 para o Professor
    fora da turma e para o perfil Usuario;
  - `RF17_RF18_TurmaTests` (3, novo): cadastrar, nome repetido recusado, editar, inativar e
    reativar (a turma inativa continua na listagem), e 403 para o Professor;
  - `RF22_EncerrarAtribuicaoTests` (2, novo): data de fim gravada, atribuição no histórico como
    inativa e o Professor sem acesso à turma depois; 403 para o Professor;
  - `RF7_RF17_IsolamentoIgrejaTests` (2, novo): pessoa e turma de outra igreja fora da lista,
    404 ao abrir e ao alterar, banco sem mudança;
  - `RF21_AcessoTurmaEAtribuicoesTests` (6, novo): as rotas da tabela do item (3), com 403 por
    perfil, 404 para turma inexistente e de outra igreja, `perfilConta` só para a gestão e lista
    de turmas vazia para o perfil Usuario com atribuição;
  - `RF35_RelatorioTests` +2: turma inativada com aula Consolidada no detalhamento e nos totais;
    turma inativada só com aula Não realizada, com a aula contada.
- `vue-tsc -b`: limpo.
- `npm run test`: 45 arquivos, **251 casos** (231 + 20):
  - `rotas.spec` (11, arquivo novo, com as rotas e as guardas reais): o perfil Usuario volta a
    Minhas Turmas com um único aviso nas quatro rotas de operação; Professor e Superintendente
    abrem as quatro; a Minha frequência abre para o perfil Usuario; o link do convite abre com
    sessão e termo pendente; o login com sessão volta ao Painel;
  - `PaginaPrimeiroAcesso.spec` +3: aviso de sessão aberta sem validar o convite (e sem a frase
    "continua valendo"); Sair encerra a sessão, valida o convite e mostra o formulário; Voltar ao
    sistema mantém a sessão;
  - `PaginaDepartamentosLista.spec` +3: filtro Ativas, Inativas e Todas com busca; Editar;
    Inativar com confirmação;
  - `MenuLateral.spec` +1: Sair limpa a sessão, chama o encerramento na API e vai ao login;
  - `PaginaAtribuicoesDepartamento.spec` +1: Encerrar com confirmação, botão desabilitado na
    atribuição já encerrada;
  - `PaginaUsuariosLista.spec` +1: aviso com a frase nova e sem a frase anterior.
- `npm run build`: ok.
- `npm run test:e2e`: **26 aprovados** (12 `chromium` + 14 `mobile`):
  - **E2E-10 (novo, `chromium`):** o Professor clica em Sair no menu lateral; a API responde 204,
    a tela vai ao login, o cookie da sessão some do navegador, a API passa a responder 401 e
    `/minhas-turmas` digitado volta ao login.

Com a correção retirada, os casos novos de permissão (item 3), do resumo do dia (item 4) e das
rotas do front reprovam.

**Testes manuais (perfil `https` + `npm run dev`, desktop e 393 × 852), executados pelo autor em
08/12/2026:**

- **T1 ✔** Admin abre Usuários: o aviso traz "Na redefinição de acesso, a senha nunca é digitada
  pelo administrador."
- **T2 ✔** Admin copia o link de convite de uma conta e o abre numa aba nova do mesmo navegador:
  "Definir senha de acesso" com "Você está conectado(a) como admin@…" e os dois botões.
- **T3 ✔** Voltar ao sistema: o Painel abre e a sessão continua.
- **T4 ✔** O link de novo e Sair e ativar o convite: aparece o formulário com o nome da pessoa do
  convite; na outra aba, ao recarregar, a sessão está encerrada.
- **T5 ✔** O aviso do convite termina em "…saia da sua conta antes.", sem "O convite continua
  valendo", no desktop e a 393 × 852, com os dois botões dentro da tela e sem rolagem lateral.
- **T6 ✔** Perfil Usuario, `/departamentos`: volta a Minhas Turmas com o aviso "Sem permissão".
- **T7 ✔** Perfil Usuario, `/relatorios/ebd`: o mesmo retorno, com o aviso.
- **T8 ✔** Perfil Usuario, `/aulas/1/chamada` e `/aulas/1/presencas`: volta a Minhas Turmas.
- **T9 ✔** Perfil Usuario abre a Minha frequência pelo Painel: abre normalmente, sem aviso.
- **T10 ✔** Perfil Usuario, `https://localhost:7054/api/atribuicoes` no navegador: 403 com
  `{"mensagem":"Você não tem permissão para esta operação."}`.
- **T11 ✔** Professor abre Relatórios EBD pelo menu, uma turma sua, a aba Aulas, Nova aula (o
  campo Professor lista os professores da turma) e Ver presenças numa aula Consolidada: tudo
  abre como antes.
- **T12 ✔** Professor, aba Rede do navegador na abertura da turma: a lista da equipe vem com
  `perfilConta: null` em todas as linhas; o cabeçalho da turma mostra a equipe com os nomes.
- **T13 ✔** Admin, aba Atribuições da mesma turma, aba Rede do navegador: a resposta traz
  `perfilConta` preenchido em todas as linhas.
- **T14 ✔** Admin inativa a turma Adolescentes, que teve aula Consolidada em 06/09/2026, e abre o
  Resumo do dia dessa data: a turma aparece com 1 consolidada, 1 presente e 1 ausente, e os cards
  batem com a linha de totais. A turma foi reativada em seguida.
- **T15 ✔** Sair pelo menu: tela de login; `/minhas-turmas` digitado volta ao login.

**Observação sobre T6 e T7.** As navegações foram feitas pelo Console do navegador
(`location.href = "/departamentos"` e `location.href = "/relatorios/ebd"`). Digitando o endereço
na barra do Chrome, o redirecionamento para Minhas Turmas acontece, mas o aviso não chega a ser
visto. A barreira de acesso não depende do aviso: a guarda leva a Minhas Turmas e a API recusa as
consultas com 403.

**Prints (`docs/evidencias/`, 8 arquivos):**

- `UI-usuarios-aviso-redefinicao.png` (T1: aviso de Usuários com a frase nova)
- `CSU22-convite-com-sessao-aberta.png` (T2 e T5: desktop, conectado como Admin, sem "continua
  valendo")
- `CSU22-convite-com-sessao-aberta-393.png` (T5: 393 × 852)
- `RNF-21.4-turmas-ebd-usuario.png` (T6: Minhas Turmas com o aviso "Sem permissão", 393 × 852)
- `RNF-21.4-relatorios-usuario.png` (T7: o mesmo retorno a partir de `/relatorios/ebd`)
- `RNF-21.4-403-atribuicoes.png` (T10: 403 com a mensagem, e a aba Rede)
- `RNF-21.5-equipe-sem-perfil-professor.png` (T12: resposta da lista da equipe aberta pelo
  Professor, com `perfilConta: null`)
- `RF38-resumo-turma-inativada.png` (T14: Resumo do dia de 06/09/2026 com a turma inativada e os
  totais)

## Ajustes antes da banca, segundo grupo de dezembro: aluno da aula pela data da matrícula, relatórios com quem saiu, professor que também é aluno e matéria inativa (08/12/2026)

**Escopo.** Ajustes pedidos pelo autor, sem migração de banco e sem mudar o texto do Termo de Uso
e Sigilo:

- **(1) Regra única de "aluno da aula" (RF32, RF33, RF45).** É aluno da aula quem estava
  matriculado na turma na data da aula: matrícula registrada até esse dia e sem saída anterior a
  ele. A saída no próprio dia da aula ainda conta. O dia é o do calendário da igreja. A regra vale
  na lista da chamada, no salvar, na consolidação e na edição da data da aula. Antes, as três
  primeiras usavam a matrícula ativa no momento da consulta: quem entrava depois da aula aparecia
  nela e tinha o registro exigido, e quem saía sumia das aulas anteriores, inclusive de uma aula
  antiga reaberta.
  - Quem já tem registro na aula também conta como aluno dela, mesmo fora da regra de datas
    (registro gravado antes desta mudança, numa aula com data anterior à matrícula): aparece na
    chamada, pode ser corrigido e entra na consolidação. Sem isso, a aula reaberta ficaria presa
    em Em aberto.
  - A edição da data é recusada quando, na nova data, alguém que já tem registro na aula não
    estaria matriculado.
  - A consolidação de uma aula sem nenhum aluno da aula e sem visitantes é recusada, com a
    orientação "Marque a aula como Não realizada ou corrija a data.". A aula só com visitantes
    continua podendo ser consolidada.
- **(2) Salvar da chamada.** O salvar confere todos os itens antes de gravar. Com um item de quem
  não era aluno da aula, responde 400 com o nome da pessoa e "Nada foi gravado."; nem as presenças
  nem o total de visitantes mudam. Antes, aceitava qualquer matrícula da turma, inclusive
  encerrada, e gravava os visitantes antes de conferir os itens. Depois dessa recusa, a tela
  recarrega a lista: quem não é aluno da aula sai dela e as marcações dos demais continuam.
- **(3) Relatórios com quem saiu (RF35, RF37, RF6).** A frequência da turma e o ranking de faltas
  incluem quem estava matriculado no período e saiu, com a etiqueta "Saiu em dd/mm/aaaa" na tela e
  a coluna "Saída" no CSV (a coluna só existe na exportação). Cada aluno conta só as aulas em que
  era aluno da aula, mais as aulas em que tem registro; presenças, faltas e não registrados fecham
  com o total, por aluno e por aula. O acompanhamento (RF36) continua só com matrícula ativa. A
  Minha frequência (RF6) segue a mesma regra: aula anterior à entrada do aluno não conta como
  "não registrado".
- **(4) Aluno e professor na mesma turma (RF5, RF6).** Quem tem atribuição e matrícula na mesma
  turma vê em Minhas Turmas a etiqueta da função e a etiqueta "Aluno", com os botões Abrir turma e
  Minha frequência, e vê a turma no Painel em "Turmas em que sou aluno(a)". Antes, a atribuição
  escondia a matrícula.
  *Superado em parte em 12/12/2026 (entrega 6a): no Painel da gestão, o bloco "Turmas em que sou
  aluno(a)" saiu; a turma continua em Minhas Turmas, com Minha frequência. No Painel do Professor,
  o bloco saiu em 13/12/2026 (entrega 6b).*
- **(5) Matéria inativa (RF24, RF45).** Aula nova com matéria inativa é recusada e o seletor da
  aula nova lista só as matérias ativas. Na edição, a aula pode manter a matéria que já tem, mesmo
  inativa, que aparece no seletor com "(inativa)"; a troca só aceita matéria ativa. A aula antiga
  de uma matéria inativa continua abrindo.

**Mudança de contrato da API.**

- Campos aditivos: `matriculaAtiva` e `dataSaida` em cada aluno de
  `GET /api/relatorios/ebd/frequencia-turma` e em cada item de
  `GET /api/relatorios/ebd/ranking-faltas`; `matriculado` em cada turma de
  `GET /api/meus-dados/minhas-turmas`.
- Respostas 400 novas, com `{ mensagem }`:
  - `POST /api/aulas` com matéria inativa;
  - `PUT /api/aulas/{id}` com troca para matéria inativa ou com data que deixa fora quem tem
    registro;
  - `POST /api/aulas/{id}/presencas` com item de quem não era aluno da aula;
  - `PATCH /api/aulas/{id}/consolidar` de aula sem alunos da aula e sem visitantes.
- `GET /api/aulas/{id}/chamada` e a lista de alunos sem registro do 400 de consolidação passam a
  seguir a regra do item (1).
- Na frequência da turma, o `totalAlunos` de cada aula passa a ser o número de alunos daquela
  aula, e não o de matrículas ativas hoje.

**Decisão de 30/10/2026 revertida.** Na Entrega C (RF35 / CSU15), os registros de quem saiu
deixavam de contar e a saída de um aluno alterava as aulas anteriores (teste manual T10 daquele
bloco). Agora a saída não altera mais as aulas anteriores: os registros de quem saiu continuam
contando nas aulas em que era aluno. Os prints `RF35-percentual-aula-*.png` da Entrega C ficam
como registro histórico do comportamento anterior.

**Validação automatizada (08/12/2026):**

- `dotnet build`: 0 avisos, 0 erros.
- `dotnet test`: **284 aprovados** (257 + 27):
  - `AlunoDaAulaRegraTests` (7, novo): o filtro da consulta e a regra em memória dão o mesmo
    resultado nas bordas do dia local (entrada às 23h do dia e à meia-noite do dia seguinte,
    saída às 21h da véspera e no próprio dia, matrícula inativa sem data de saída);
  - `RF32_AlunoDaAulaTests` (10, novo): a chamada lista quem estava matriculado no dia da aula; a
    consolidação exige registro só dos alunos da aula; aula antiga reaberta com aluno que já saiu
    é listada, corrigida e consolidada de novo; o salvar com quem não era aluno da aula responde
    400 e não grava nada, nem os visitantes; matrícula encerrada antes da aula é recusada; a nova
    data que deixaria fora quem tem registro é recusada, e a que não deixa é aceita; aula sem
    alunos e sem visitantes não consolida, e com visitantes consolida; aula antiga com registro
    de matrícula posterior à data da aula é reaberta, listada, salva e consolidada; aula só com
    registros fora da regra de datas e sem visitantes é reaberta e consolidada;
  - `RF35_RF37_AlunoQueSaiuTests` (5, novo): a frequência inclui quem saiu, com a data e só com
    as aulas dele; frequência e Minha frequência fecham as somas com registro antigo; aulas
    anteriores à entrada não viram "não registrado" na Minha frequência; o ranking inclui quem
    saiu, com a data; o acompanhamento continua só com matrícula ativa;
  - `RF5_AlunoEProfessorNaMesmaTurmaTests` (2, novo): o Professor matriculado na própria turma
    recebe `matriculado` verdadeiro; só professor ou só aluno recebem o valor correspondente;
  - `RF24_MateriaInativaNaAulaTests` (3, novo): aula nova com matéria inativa responde 400 e não
    grava; aula antiga de matéria inativada abre e é editada com a própria matéria; a troca para
    outra matéria inativa responde 400 e para uma ativa é aceita;
  - `RF35_RelatorioTests`: o caso do CSU15 da Entrega C passou a esperar os números da regra
    nova (o aluno matriculado depois da aula não conta nela); os percentuais não mudaram.
- `vue-tsc -b`: limpo.
- `npm run test`: 47 arquivos, **267 casos** (251 + 16):
  - `saidaMatricula.spec` (4, novo) e `vinculoTurma.spec` (3, novo);
  - `PaginaRelatoriosEbd.spec` +2: a etiqueta "Saiu em" só para quem saiu, na frequência e no
    ranking, e a coluna "Saída" no CSV sem aparecer na tabela;
  - `PaginaChamadaAula.spec` +2: depois do 400 do salvar, a lista é recarregada, quem não é aluno
    da aula sai e as marcações dos demais continuam; outro erro (500) não recarrega;
  - `PaginaAulasTurma.spec` +2: o seletor da aula nova lista só matérias ativas; a edição de aula
    de matéria inativa mostra a matéria marcada e salva com ela;
  - `PaginaMinhasTurmas.spec` +2 (desktop e celular) e `PaginaPainel.spec` +1: as duas
    etiquetas, os dois botões e a turma em "Turmas em que sou aluno(a)".
- `npm run build`: ok.
- `npm run test:e2e`: **26 aprovados** (12 `chromium` + 14 `mobile`). A aula da reabertura
  (E2E-06) e a do E2E-M2 passaram a ser do dia, porque os alunos da semente são matriculados no
  momento da rodada e não seriam alunos de uma aula anterior. O E2E-06 deixou de conferir a
  etiqueta "pendente", que continua provada no xUnit (`RF35_FusoHorarioTests`) e no Vitest
  (`TagSituacaoAula.spec`).

Com cada correção retirada, algum caso novo reprova.

**Testes manuais (perfil `https` + `npm run dev`, desktop e 393 × 852), executados pelo autor em
08/12/2026, turma Adolescentes:**

- **T1 ✔** Aula de 07/12/2026. Sergio Ramos Dias teve a matrícula inativada em 08/12 e Simone
  Oliveira foi matriculada em 08/12. A chamada listou 13 alunos, com o Sergio e sem a Simone, e a
  aula foi consolidada com 12 presentes e 1 ausente.
- **T2 ✔** Segunda aula de 07/12, com chamada salva: a troca da data para 09/12 foi recusada com
  a mensagem que cita o Sergio ("Na nova data, … não estava matriculado(a) na turma, mas já tem
  registro nesta aula. Mantenha a data ou escolha outra.").
- **T3 ✔** Aula de 01/01/2025: chamada vazia, com "Nenhum aluno matriculado nesta turma na data da
  aula."; consolidação recusada com a mensagem de aula sem alunos; a aula foi marcada como Não
  realizada.
- **T4 ✔** Aula Consolidada de 06/09/2026, reaberta: a chamada listou os dois alunos com registro
  e a aula foi consolidada de novo.
- **T5 ✔** Relatórios EBD, período de 07/11 a 08/12/2026, Frequência da turma: Sergio com "Saiu em
  08/12/2026"; Simone na lista, sem aulas.
- **T6 ✔** CSV da frequência: coluna "Saída" com "Saiu em 08/12/2026" na linha do Sergio.
- **T7 ✔** Ranking de faltas do mesmo período: Sergio com "Saiu em 08/12/2026".
- **T8 ✔** Acompanhamento do mesmo período: Sergio fora da lista.
- **T9 ✔** Paula Regina Lima, Professora da turma, matriculada como aluna: Minhas Turmas mostra
  as etiquetas Professor e Aluno, com Abrir turma e Minha frequência, no desktop e a 393 × 852; o
  Painel mostra a turma em "Turmas em que sou aluno(a)".
  *Superado em parte em 12/12/2026 (entrega 6a): o bloco saiu do Painel da gestão; no do Professor,
  o bloco saiu em 13/12/2026 (entrega 6b).*
- **T10 ✔** Matéria inativada: fora do seletor da Nova aula; na edição da aula antiga dessa
  matéria, aparece com "(inativa)".

**Observação.** A recarga da lista da chamada depois do salvamento recusado (item 2) não teve
teste manual: a recusa só acontece se a matrícula mudar entre a abertura da chamada e o
salvamento. A prova é o caso automatizado do `PaginaChamadaAula.spec`, junto com o 400 do
`RF32_AlunoDaAulaTests`.

**Prints (`docs/evidencias/`, 10 arquivos):**

- `RF32-chamada-aluno-da-aula.png` (T1: chamada de 07/12 com o Sergio e sem a Simone)
- `RF45-editar-data-recusada.png` (T2: mensagem da troca de data recusada)
- `RF33-aula-sem-alunos.png` (T3: aula de 01/01/2025, chamada vazia e consolidação recusada)
- `RF33-reabrir-aula-registro-antigo.png` (T4: aula de 06/09/2026 reaberta com os dois alunos com
  registro)
- `RF35-frequencia-quem-saiu.png` (T5: frequência com "Saiu em 08/12/2026")
- `RF35-csv-coluna-saida.png` (T6: CSV com a coluna "Saída")
- `RF37-ranking-quem-saiu.png` (T7: ranking com "Saiu em 08/12/2026")
- `RF5-professor-e-aluno.png` (T9: Minhas Turmas com Professor e Aluno, desktop)
- `RF5-professor-e-aluno-393.png` (T9: o mesmo a 393 × 852)
- `RF24-materia-inativa-seletor.png` (T10: matéria inativa no seletor da edição)

## Ajustes antes da banca, terceiro grupo de dezembro: aula Consolidada só com quem tem registro, relatórios com os mesmos números, rematrícula no mesmo dia e consolidação com a lista desatualizada (09/12/2026)

**Escopo.** Ajustes pedidos pelo autor, sem migração de banco, sem mudar o texto do Termo de Uso e
Sigilo e sem o campo de data de entrada da matrícula (decisão em aberto):

- **(1) Aula Consolidada (RF33, RNF 33.3).** Numa aula Consolidada, é aluno da aula só quem tem
  registro nela. A matrícula feita no mesmo dia, depois da consolidação, não entra na aula, nem na
  chamada em modo leitura, nem nos relatórios. Antes, a regra comparava só o dia, e essa matrícula
  passava a contar como "não registrado" na aula já consolidada. Reaberta, a aula volta a Em
  aberto e segue a regra da data: quem foi matriculado no dia passa a constar e a nova
  consolidação exige o registro dele.
- **(2) Frequência da turma (RF35).** Entra também quem tem registro em alguma aula do período,
  mesmo com matrícula posterior ao fim do período. A Frequência, a Minha frequência (RF6) e o
  Resumo do dia (RF38) contam os registros da mesma forma, um por pessoa em cada aula, e dão os
  mesmos números para o mesmo dia.
- **(3) Rematrícula no mesmo dia da saída (RF32).** A pessoa aparece uma vez só na chamada: pela
  matrícula que já tem registro na aula ou, sem registro em nenhuma, pela mais recente. Salvar a
  chamada com a outra matrícula (lista desatualizada) é recusado com "… está nesta aula por outra
  matrícula (foi matriculado(a) de novo na turma). Nada foi gravado.". Nos relatórios e no Resumo
  do dia, a pessoa conta uma vez em cada aula; na Frequência, continua com uma linha por matrícula.
- **(4) Consolidar com a lista desatualizada (CSU11).** A consolidação recusada recarrega a lista
  da chamada, como o salvar já fazia: quem foi matriculado depois de a tela abrir aparece destacado,
  com a mensagem de aluno sem registro. Se a aula já não está Em aberto quando a lista volta (outra
  pessoa a consolidou), a tela mostra o que está gravado, em modo leitura, sem repor as marcações
  locais.
- **(5) Aluno sem aulas no período (RF35).** Na tabela de alunos da Frequência, um traço "—" no
  lugar de 0%, na tela e no CSV. O ranking de faltas não muda, porque só lista quem tem falta.
- **(6) Comentários.** A regra de aluno da aula deixou de ter a condição de datas escrita em dois
  lugares (a forma da aula Em aberto é montada a partir da regra do dia), e o comentário do E2E-06
  passou a citar a prova correta da etiqueta "pendente" (`RF35_FusoHorarioTests.AulaDeOntem_EhPendente`).

**Consequência registrada.** Como os relatórios contam só aulas Consolidadas e, nelas, é aluno da
aula quem tem registro, "Não registrado" fica sempre 0 na Frequência da turma (por aluno, por aula
e no CSV) e na Minha frequência. As colunas continuam na tela e na resposta da API.

**Mudança de contrato da API.** Nenhum campo novo nem rota nova. Mudam valores e uma mensagem:

- `GET /api/aulas/{id}/chamada` de aula Consolidada lista só quem tem registro; em qualquer
  situação, uma linha por pessoa;
- `POST /api/aulas/{id}/presencas` responde 400 com a mensagem nova de "outra matrícula";
- `GET /api/relatorios/ebd/frequencia-turma`, `minha-frequencia` e `resumo-dia` contam um registro
  por pessoa em cada aula; na frequência, `naoRegistrado` vem 0 e o `totalAlunos` de cada aula é o
  número de registros dela.

**Validação automatizada (09/12/2026):**

- `dotnet build`: 0 avisos, 0 erros.
- `dotnet test`: **296 aprovados** (284 + 12):
  - `RF33_RF35_AulaConsolidadaTests` (2, novo):
    - a matrícula no mesmo dia, depois da consolidação, fica fora da chamada em modo leitura, da
      frequência da aula e da Minha frequência; reaberta a aula, ela aparece e a consolidação
      pede o registro dela;
    - o registro de matrícula posterior ao período entra na Frequência, com os mesmos números do
      Resumo do dia e da Minha frequência de cada aluno;
  - `RF32_RematriculaNoMesmoDiaTests` (3, novo):
    - sem registro, a chamada lista a pessoa uma vez, pela matrícula mais recente; o salvar com a
      antiga é recusado sem gravar presenças nem visitantes, e a consolidação não exige a antiga;
    - com registro na matrícula antiga, a chamada mostra a antiga, marcada, e a aula consolida
      sem a nova;
    - com registro nas duas, a chamada, a Frequência, o Resumo do dia e a Minha frequência contam
      a pessoa uma vez;
  - `AlunoDaAulaRegraTests` +7: na aula Em aberto, a regra aceita a matrícula pela data ou pelo
    registro, e na Consolidada só pelo registro (6 casos); um registro por pessoa em cada aula, o
    da matrícula mais recente;
  - `RF35_RF37_AlunoQueSaiuTests` e `RF35_RelatorioTests`: um caso de cada passou a esperar 0
    "não registrado" pela regra do item (1).
- `vue-tsc -b`: limpo.
- `npm run test`: 47 arquivos, **270 casos** (267 + 3):
  - `PaginaChamadaAula.spec` +2: a consolidação recusada recarrega a lista e destaca quem entrou
    depois de a tela abrir; a aula consolidada por outra pessoa volta como gravada, em modo
    leitura, com a mensagem;
  - `PaginaRelatoriosEbd.spec` +1: o aluno sem aulas tem o traço na tela e no CSV, e quem teve
    aula sem presença continua com 0%.
- `npm run build`: ok.
- `npm run test:e2e`: **26 aprovados** (12 `chromium` + 14 `mobile`).

Com cada correção retirada, 7 na API e 4 na tela, algum caso novo reprova.

**Testes manuais (perfil `https` + `npm run dev`, Admin, desktop), executados pelo autor em
09/12/2026, turma Adolescentes:**

- **T1 ✔** Aula de 09/12 consolidada com 14 presentes. Sergio Ramos Dias foi matriculado de novo
  depois da consolidação. A chamada em modo leitura continuou com 14, sem ele.
- **T2 ✔** Frequência de 09/12 a 09/12: a aula com 14 presentes, 0 ausentes e 0 não registrado.
  Sergio com o traço em % Presença, na tela e no CSV.
- **T3 ✔** Resumo do dia de 09/12: 14 presentes e 0 ausentes, igual à Frequência.
- **T4 ✔** Segunda aula, com chamada salva: "Teste Cruzado G2" foi matriculada em outra aba. A
  consolidação foi recusada e a lista recarregou com ela destacada (15 de 16, "1 aluno sem
  registro").
- **T5 ✔** Rematrícula no mesmo dia ("teste pessoa sem email" e Sergio): cada um aparece uma vez
  na chamada. A terceira aula foi consolidada com 17 registros.
- **T6 ✔** Frequência: Sergio com uma linha por matrícula (saiu em 08/12, saiu em 09/12 e a
  ativa, com o traço).
- **T7 ✔** Primeira aula reaberta: Sergio, "Teste Cruzado G2" e "teste pessoa sem email" aparecem
  destacados sem registro (14 de 17).

**Observação.** O item (2) não teve teste manual: depende de um registro gravado antes da regra de
aluno da aula, numa aula com data anterior à matrícula. A prova é o caso automatizado de
`RF33_RF35_AulaConsolidadaTests`.

**Prints (`docs/evidencias/`, 7 arquivos):**

- `RF33-consolidada-sem-matricula-posterior.png` (T1: chamada em modo leitura com 14, sem o Sergio)
- `RF35-aluno-sem-aulas-traco.png` (T2: Frequência com o traço na linha do Sergio)
- `RF35-csv-traco.png` (T2: CSV com o traço na coluna "% Presença")
- `RF38-resumo-igual-frequencia.png` (T3: Resumo do dia com 14 presentes e 0 ausentes)
- `RF33-consolidar-lista-recarregada.png` (T4: lista recarregada com "Teste Cruzado G2" destacada)
- `RF32-rematricula-uma-vez.png` (T5: chamada com cada pessoa uma vez)
- `RF35-frequencia-linha-por-matricula.png` (T6: Sergio com uma linha por matrícula)

## Ajustes antes da banca, quarto grupo de dezembro: pessoas disponíveis na aba Alunos, textos do PrimeVue em português, frequência sem "Não registrado" e estado das telas na URL (09 e 10/12/2026)

**Escopo.** Ajustes só no front, sem mudança na API, sem migração de banco e sem mudar o texto do
Termo de Uso e Sigilo:

- **(1) Aba Alunos da turma (RF27, RF29).** Depois de matricular e depois de inativar uma
  matrícula, a tela recarrega juntas a lista de alunos e a de pessoas disponíveis. Antes, só a lista
  de alunos era recarregada: quem saía da turma só aparecia em Matricular depois de recarregar a
  página.
- **(2) Textos do PrimeVue em português.** O locale passou a ter todas as chaves do PrimeVue 4 em
  português, inclusive as mensagens de lista vazia ("Nenhuma opção disponível", "Nenhum resultado
  encontrado") e os rótulos lidos por leitor de tela ("Fechar", "Próxima página", "Linhas por
  página"). Antes, só o calendário estava traduzido.
- **(3) "Não registrado" fora da tela (RF35, RF6).** Pela regra de aluno da aula, numa aula
  Consolidada é aluno quem tem registro, e o valor é sempre zero. Saiu das tabelas de alunos e de
  aulas da Frequência da turma, do CSV e da Minha frequência (o cartão e a frase "Outras N aula(s)
  ainda não tiveram a chamada registrada"). O campo continua na resposta da API.
- **(4) Estado das telas na URL.** Filtros, aba, turma e período ficam no endereço da página e
  são restaurados ao voltar (link de voltar ou botão do navegador) ou ao recarregar:

  | Tela | Parâmetros |
  |---|---|
  | Minhas Turmas, Turmas EBD, aba Alunos, Pessoas | `situacao` (ativas, inativas, todas) |
  | Usuários | `perfil` (admin, pastor, superintendente, professor, usuario) e `situacao` (ativos, inativos, todos) |
  | aba Atribuições | `funcao` (professor, auxiliar) e `situacao` (ativas, inativas, todas) |
  | aba Aulas | `situacao` (em-aberto, pendentes, consolidadas, nao-realizadas) |
  | Relatórios EBD | `turma`, `inicio`, `fim`, `aba`, `data` (resumo do dia), `atencao`, `critico`, `faltas` (acompanhamento) e `top` (ranking) |

  - O valor padrão da tela não vai para o endereço; o texto dos campos de busca nunca vai, porque
    pode conter nome de pessoa.
  - Valor inválido no endereço é ignorado e a tela usa o padrão. Nos Relatórios, a turma que não
    está na lista vale a primeira ativa, a aba Resumo do dia só vale para a gestão e o período com
    fim antes do início vale o período padrão.
  - O link de voltar da turma e da Minha frequência leva ao endereço de origem com os filtros; a
    chamada e as presenças abertas pela aba Aulas voltam para ela com o filtro de situação.
  - Pelo menu, ou pelas abas da turma, a tela abre com os filtros padrão.
  - Aba Aulas, Atribuições, limiares do Acompanhamento e tamanho do ranking não estavam no pedido
    inicial e foram incluídos por terem filtro.

**Validação automatizada (10/12/2026):**

- `dotnet build`: 0 avisos, 0 erros. `dotnet test`: **296 aprovados** (sem mudança na API).
- `vue-tsc -b`: limpo.
- `npm run test`: 49 arquivos, **294 casos** (270 + 24):
  - `usarFiltrosNaUrl.spec` (6, novo): leitura do endereço ao abrir; valor inválido ignorado e
    retirado do endereço, sem perder os outros parâmetros; gravação com `replace` sem o valor
    padrão; endereço sem parâmetros com a tela aberta volta ao padrão; nada gravado no endereço de
    outra tela; limites de número, decimal, data e opção;
  - `localePrimeVue.spec` (2, novo): todas as chaves do locale padrão do PrimeVue presentes; seletor
    sem opções com "Nenhuma opção disponível";
  - um caso por tela com filtro na URL: `PaginaMinhasTurmas.spec` +2, `PaginaDepartamentosLista.spec`
    +1, `PaginaMatriculasTurma.spec` +1, `PaginaPessoasLista.spec` +1, `PaginaUsuariosLista.spec` +1,
    `PaginaAtribuicoesDepartamento.spec` +1 (a lista abre com os filtros do endereço),
    `PaginaAulasTurma.spec` +1, `PaginaRelatoriosEbd.spec` +3 (relatório gerado com turma, período,
    aba e top do endereço; valores inválidos; limiares com decimais);
  - `origemNavegacao.spec` +3: voltar da turma, da Minha frequência e da chamada com os filtros;
  - `PaginaMatriculasTurma.spec` +1 e um caso ampliado: matricular e inativar recarregam as pessoas
    disponíveis;
  - `PaginaMinhaFrequencia.spec` +1: sem o cartão e sem a frase de "Não registrado"; o caso do
    traço de `PaginaRelatoriosEbd.spec` confere as duas tabelas e o CSV sem a coluna.
- `npm run build`: ok.
- `npm run test:e2e`: **26 aprovados** (12 `chromium` + 14 `mobile`). O E2E-07 passou a fechar o
  diálogo de importação pelo `data-testid` do botão do rodapé: com o locale em português, o "X" do
  cabeçalho também se chama "Fechar".

Com cada correção retirada, 18 no total, algum caso novo reprova.

**Testes manuais (perfil `https` + `npm run dev`, Admin, desktop), executados pelo autor em
10/12/2026:**

- **T1 ✔** Aba Alunos da Adolescentes: a matrícula foi inativada e a pessoa apareceu em Matricular sem
  recarregar a página. Depois de matriculada, a busca pelo nome no seletor mostrou "Nenhum resultado
  encontrado".
- **T2 ✔** Frequência da turma e CSV sem a coluna "Não registrado".
- **T3 ✔** Relatórios EBD: a URL ficou com `turma=4`, `aba=acompanhamento` e `inicio=2026-10-08`; a
  data fim padrão não vai para a URL.
- **T4 ✔** Turmas EBD com o filtro Todas: URL com `situacao=todas`, mantida no F5, no link de voltar
  da turma e no botão voltar do navegador. Pelo menu, a tela abre em Ativas.
- **T5 ✔** Aba Alunos com Matrículas inativas e "ana" na busca: a URL tem `situacao=inativas` e não
  tem o texto da busca.
- **T6 ✔** Aba Aulas com o filtro Consolidadas: mantido ao voltar das presenças.
- **T7 ✔** Valor inválido em `/relatorios/ebd?aba=xyz&turma=99999`: abre a Frequência da primeira
  turma ativa.
- **T8 ✔** Atribuições com Função Auxiliar: mantida no F5.
- **T9 ✔** Pessoas sem filtro de situação: URL com `situacao=todas`, mantida no F5.
- **T10 ✔** Usuários com Perfil Professor e Status Inativo: mantidos no F5.
- **T11 ✔** Minha frequência de um aluno: quatro cartões, sem "Não registrado".

**Prints (`docs/evidencias/`, 6 arquivos):**

- `RF35-sem-nao-registrado.png` (T2: Frequência da turma sem a coluna)
- `UI-relatorios-url.png` (T3: Relatórios com turma, aba e início na URL)
- `UI-filtro-url-turmas-ebd.png` (T4: Turmas EBD com `situacao=todas`)
- `UI-filtro-url-busca-fora.png` (T5: aba Alunos com o filtro na URL e a busca fora dela)
- `UI-filtro-url-aulas-chamada.png` (T6: aba Aulas com Consolidadas depois de voltar)
- `RF6-sem-nao-registrado.png` (T11: Minha frequência com quatro cartões)


## Ajustes antes da banca, quinto grupo de dezembro: data de entrada da matrícula, aviso quando a lista não recarrega e nota do histórico do aluno (11/12/2026)

**Escopo.** Sem migração de banco e sem mudar o texto do Termo de Uso e Sigilo. O texto do RF27, das
RNFs 27.4 a 27.7 (novas) e do CSU12 (passos 4 e 6, FA3 e FA4) foi aprovado pelo autor antes do código
e entra na monografia no fechamento.

- **(1) Data de entrada da matrícula (RF27, RNFs 27.4 a 27.7, CSU12).**
  - Ao matricular, Admin, Pastor e Superintendente podem informar a "Data de entrada". Sem ela,
    vale o dia do registro, como antes.
  - Na aba Alunos, a ação "Corrigir data de entrada" fica no botão de calendário da linha
    (desktop) e no ⋮ do cartão (celular). Só para a gestão e só em matrícula ativa.
  - A data é um dia civil da igreja, gravada no início desse dia.
  - Recusas, com o motivo na mensagem:
    - data futura;
    - data anterior a 01/01/2000;
    - data anterior à saída de outra matrícula da mesma pessoa na turma (no mesmo dia da saída
      é aceita);
    - correção que deixaria fora de uma aula o registro que o aluno já tem nela.
  - O perfil Professor não vê o campo nem a correção. Se enviar a data direto à API, recebe 403
    e nada é gravado.
  - Os dois diálogos informam quantas aulas Em aberto passam a incluir o aluno. As aulas
    Consolidadas não mudam; para registrar o aluno nelas, o Administrador reabre a aula.
  - A lista de alunos ganhou a coluna "Entrada" e, no cartão do celular, a linha "Entrada em
    dd/mm/aaaa".
  - Contrato da API (aditivo): campo opcional `DataEntrada` em `POST
    /api/departamentos/{id}/matriculas` e a rota nova `PATCH
    /api/departamentos/{id}/matriculas/{matriculaId}/data-entrada`, só para a gestão.
  - Entre duas matrículas da mesma pessoa na turma, a "mais recente" passou a ser a criada por
    último. A data de entrada corrigível deixou de indicar a ordem de criação.
- **(2) Aviso quando a lista não recarrega (RF27, RF29).** Se a matrícula, a correção ou a
  inativação foram gravadas e a recarga das listas falha, a página mostra "A operação foi gravada,
  mas não foi possível atualizar a lista. Use Recarregar.". Antes, o erro ia para o diálogo, que
  já estava fechado.
- **(3) Nota do histórico no Painel do aluno (RF3).** A frase diz que o histórico soma os
  registros de todas as turmas e matrículas da pessoa, inclusive as de turmas de que ela já saiu,
  e que a Minha frequência de cada turma considera só a matrícula atual.
  *Superado em 13/12/2026 (entrega 6c): o bloco "Meu histórico de presenças" e a nota saíram do
  Painel do aluno. Os números do Painel do aluno passaram a vir da Minha frequência de cada turma.*
- **(4) E2E-06.** A semente volta a criar a aula de uma semana atrás, com os alunos matriculados
  com data de entrada de duas semanas atrás, e o cenário volta a conferir a etiqueta "pendente".

**Validação automatizada (11/12/2026):**

- `dotnet build`: 0 avisos, 0 erros. `dotnet test`: **303 aprovados** (296 + 7):
  - `RF27_DataEntradaTests` (6, novo):
    - matrícula com data no passado: a aula Consolidada não muda e a aula Em aberto passa a
      listar o aluno;
    - correção da data dos alunos de uma turma para lançar e consolidar as aulas do mês anterior;
    - recusas (futura, anterior a 2000, anterior à saída da matrícula anterior) e entrada no dia
      da saída aceita;
    - Professor com data recebe 403 e nada é gravado; sem data, matricula;
    - correção só pela gestão, só em matrícula ativa, sem deixar registro fora, e 404 para
      matrícula de outra turma;
    - rematrícula com entrada no dia da saída: a chamada usa a matrícula nova.
  - `AlunoDaAulaBordasNoBancoTests` (1, novo): a borda do dia da igreja conferida pela chamada da
    API, com a consulta no banco (matrícula às 23h e à 0h, saída às 21h da véspera, à 0h30 e às
    23h do dia).
- `vue-tsc -b`: limpo.
- `npm run test`: 50 arquivos, **303 casos** (294 + 9):
  - `dataEntrada.spec` (4, novo): contagem das aulas Em aberto incluídas e texto do aviso;
  - `PaginaMatriculasTurma.spec` +4:
    - a gestão informa a data e vê o aviso;
    - o Professor fica sem o campo e sem a correção;
    - correção recusada mostra o motivo no diálogo e depois é aceita;
    - falha na recarga mostra o aviso na página;
  - `PaginaPainel.spec` +1: a nota do histórico;
  - `usarFiltrosNaUrl.spec`: o caso de "outra tela" passou a manter o componente montado depois
    da troca de rota, e reprova sem a proteção por caminho.
- `npm run build`: ok.
- `npm run test:e2e`: **26 aprovados** (12 `chromium` + 14 `mobile`), com o E2E-06 conferindo
  "pendente".

Com cada correção retirada, 17 no total (9 na API e 8 no front), algum caso novo reprova.

**Testes manuais (perfil `https` + `npm run dev`, turma Adolescentes), executados pelo autor em
11/12/2026:**

- **T1 ✔** Admin. Aula de 06/12/2026 criada Em aberto. Renata Martins Castro matriculada com data
  de entrada 01/12/2026:
  - o aviso mostrou 3 aulas Em aberto, e a coluna Entrada ficou em 01/12/2026;
  - a chamada de 06/12 passou a listá-la (14 alunos);
  - a chamada de uma aula Consolidada de dezembro não mudou.
- **T2 ✔** Jessica da Silva matriculada sem data: entrada em 11/12/2026 e fora da chamada da aula
  de 15/11/2026. Com a data corrigida para 01/11/2026, passou a constar na chamada de 15/11, e a
  aula foi consolidada.
- **T3 ✔** Recusas e limite:
  - correção da Jessica para 20/11/2026 recusada, porque deixaria de fora o registro na aula de
    15/11/2026;
  - correção de "teste pessoa sem email" para 06/12/2026 recusada, por ser anterior à saída da
    matrícula anterior (09/12/2026);
  - no calendário, os dias depois de 11/12/2026 não podem ser escolhidos.
- **T4 ✔** Perfil Professor: sem o campo de data no Matricular e sem o botão de correção na
  linha.
- **T5 ✔** Celular (393 × 852): os cartões mostram "Entrada em", e o ⋮ abre a correção.
- **T6 ✔** Painel do aluno: a nota do histórico cita todas as turmas e matrículas. Sem print.
  *Superado em 13/12/2026 (entrega 6c): o bloco "Meu histórico de presenças" e a nota saíram do
  Painel do aluno. Os números do Painel do aluno passaram a vir da Minha frequência de cada turma.*

O limite de 01/01/2000, a entrada no mesmo dia da saída e o 403 da API para o Professor estão
provados pelo `RF27_DataEntradaTests`. O aviso da recarga com falha depende de uma falha de rede
no meio da operação e está provado pelo `PaginaMatriculasTurma.spec`.

**Prints (`docs/evidencias/`, 7 arquivos):**

- `RF27-data-entrada-matricular.png` (T1: Matricular com a data de entrada e o aviso de 3 aulas)
- `RF27-em-aberto-inclui-aluno.png` (T1: chamada de 06/12 com a aluna)
- `RF27-correcao-recusada.png` (T3: correção que deixaria o registro de 15/11 fora)
- `RF27-entrada-anterior-a-saida-recusada.png` (T3: data anterior à saída da matrícula anterior)
- `RF27-data-futura-bloqueada.png` (T3: calendário sem os dias depois de hoje)
- `RNF-27.4-professor-sem-data.png` (T4: Matricular do Professor sem o campo)
- `RF27-cartao-entrada-393.png` (T5: cartões com "Entrada em" a 393 × 852)

## Ajustes antes da banca, sexto grupo de dezembro, entrega 6a: Painel da gestão com visão rápida, rota própria e resumo por turma (12/12/2026)

**Escopo.** O texto do RF3, do CSU04 (descrição, passo 3, FA1 e FE1) e das RNFs 3.4 a 3.6 foi
aprovado pelo autor antes do código e entra na monografia no fechamento. Sem migração de banco e sem
mudar o texto do Termo de Uso e Sigilo. O Painel do Professor e o do aluno não mudaram nesta entrega.

- **Rota própria, só de leitura (RF3, RNFs 3.4 a 3.6).** `GET /api/relatorios/ebd/painel-gestao`,
  só para Admin, Pastor e Superintendente (os demais perfis recebem 403 com mensagem). Os números
  por turma vêm dos mesmos cálculos dos relatórios (Frequência da turma, RF35; Acompanhamento, RF36;
  Resumo do dia, RF38), nos últimos 90 dias e com os limiares padrão (75%, 50% e 3 faltas
  seguidas). A resposta não traz nome de aluno. O Painel da gestão passou de uma carga com a lista
  inteira de pessoas e as aulas de cada turma para uma requisição só.
- **Painel da gestão, de cima para baixo (CSU04 passo 3 e FA1):**
  - "Suas chamadas pendentes", só para quem também tem atribuição: as aulas Em aberto das turmas em
    que a pessoa dá aula, com "Fazer chamada";
  - Visão rápida: turmas ativas, alunos matriculados (cada pessoa conta uma vez), alunos em atenção
    (pessoas, com os críticos) e aulas em aberto;
  - faixa "N pendentes de fechamento", com "Ver quais" (turma, data e professor de cada aula, e o
    link para a aba Aulas da turma com o filtro de pendentes);
  - último dia com aulas Consolidadas, com os mesmos totais do Resumo do dia e o link para ele;
  - Resumo por turma (últimos 90 dias): matrículas, frequência, em atenção e em aberto. O número de
    "Em atenção" abre o Acompanhamento da turma com o mesmo período.
- **No celular:** os cartões de turma mostram "Em atenção" como etiqueta ao lado do nome (vermelha
  com críticos, âmbar sem críticos, neutra com "0 em atenção"); "Em aberto" só aparece quando há aula
  em aberto; nas chamadas aparece só a etiqueta "Pendente"; a legenda é curta.
- **Falha na carga (CSU04 FE1):** "Não foi possível carregar o painel. Use Recarregar." e nenhum
  número parcial.
- **Saíram do Painel da gestão:** "Pessoas cadastradas", "Total de aulas", os botões "Ir para",
  "Últimas aulas" e "Turmas em que sou aluno(a)" (repete Minhas Turmas, que continua levando à
  Minha frequência).
- **Correções antes do commit.** A primeira rodada de testes manuais encontrou os botões de tipo
  link como blocos verdes sem texto, a legenda por cima da última linha da tabela, textos com ponto
  e vírgula e plural errado ("1 presentes"). A regra global do `style.css` que pinta os botões de
  verde passou a excluir o botão de tipo link; a legenda ganhou margem própria; os textos e o
  singular foram corrigidos. O E2E passou a conferir que os botões de tipo link têm texto e fundo
  transparente; com a correção do CSS desfeita, o E2E-01 reprova.

**Validação automatizada (12/12/2026):**

- `dotnet build`: 0 avisos, 0 erros. `dotnet test`: **309 aprovados** (303 + 6):
  `RF3_PainelGestaoTests` (6, novo): perfis de gestão com 200, Professor e Usuário com 403 e sem
  login com 401; pessoas distintas, só turmas ativas e sem dados de outra igreja; em atenção contando
  pessoas; números por turma iguais aos da Frequência, do Acompanhamento e do Resumo do dia no mesmo
  período; aulas em aberto de todas as datas, pendentes e chamadas de quem dá aula; frequência e
  último dia nulos sem aula Consolidada e resposta sem nomes de alunos.
- `vue-tsc -b`: limpo.
- `npm run test`: 51 arquivos, **311 casos** (303 + 8): `PainelGestao.spec` (11, novo); os casos da
  gestão saíram do `PaginaPainel.spec` (11 para 8).
- `npm run build`: ok.
- `npm run test:e2e`: **26 aprovados** (12 `chromium` + 14 `mobile`). O E2E-01 e o E2E-M3 conferem os
  botões de tipo link do Painel da gestão; o E2E-M3 espera os cartões do resumo por turma a 360 px.

Com cada regra nova retirada, 26 no total (11 na API e 15 na tela), algum caso reprova.

**Testes manuais (perfil `https` + `npm run dev`, Admin), executados pelo autor em 12/12/2026:**

- **T1 ✔** Suas chamadas pendentes: as três aulas Em aberto da Adolescentes (06/12, 07/12 e 09/12),
  porque o Admin é professor da turma.
- **T2 ✔** Visão rápida: 8 turmas ativas, 26 alunos matriculados, 7 em atenção com 1 crítico e 4 aulas
  em aberto.
- **T3 ✔** Faixa "4 pendentes de fechamento": a lista mostra a Jovem em 15/11 e a Adolescentes em 06/12,
  07/12 e 09/12; "Ver aulas da turma" abre a aba Aulas com o filtro de pendentes.
- **T4 ✔** Último dia com aulas Consolidadas em 12/12/2026: 1 presente, 0 ausentes e 0 visitantes,
  igual ao Resumo do dia.
- **T5 ✔** Resumo por turma: Adolescentes com 20 matrículas, 70,4% e 6 em atenção; Jovem com 4
  matrículas, 60% e 1 crítico. O número de "Em atenção" abriu o Acompanhamento da Adolescentes com
  início em 13/09/2026 e o mesmo total de 6.
- **T6 ✔** Contagem por pessoa: uma pessoa de outra turma foi matriculada numa segunda turma; "Alunos
  matriculados" não mudou e as matrículas da turma subiram 1.
- **T7 ✔** Celular (393 × 852): chamadas só com "Pendente"; etiqueta âmbar na Adolescentes, vermelha
  na Jovem e neutra nas turmas sem alerta; legenda abaixo do último cartão.
- **T8 ✔** Falha: com a API parada, "Não foi possível carregar o painel. Use Recarregar." e nenhum
  número.
- **T9 ✔** Perfil Professor: 403 na rota `painel-gestao`.

**Prints (`docs/evidencias/`, 9 arquivos):**

- `RF3-painel-gestao-visao-rapida.png` (T2)
- `RF3-painel-gestao-pendentes.png` (T3: faixa e lista das pendentes)
- `RF3-painel-gestao-resumo-turmas.png` (T5)
- `RF3-painel-gestao-link-acompanhamento.png` (T5: Acompanhamento aberto com o mesmo período)
- `RF3-painel-gestao-chamadas-pendentes-393.png` (T1 e T7: chamadas no celular)
- `RF3-painel-gestao-celular-393.png` (T7: tela inteira no celular)
- `RF3-painel-gestao-etiqueta-atencao-393.png` (T7: etiquetas de atenção)
- `RF3-painel-gestao-falha.png` (T8)
- `RNF-3.4-painel-gestao-403-professor.png` (T9)

## Ajustes antes da banca, sexto grupo de dezembro, entrega 6b: Painel do Professor com visão rápida, chamadas pendentes, alunos para procurar e turmas (13/12/2026)

**Escopo.** O texto do RF3 e do CSU04 para o Painel do Professor foi aprovado pelo autor antes do
código e entra na monografia no fechamento. Sem migração de banco, sem rota nova e sem mudar o texto
do Termo de Uso e Sigilo. O Painel do aluno não mudou nesta entrega.

- **De onde vêm os números (RF3, RF35, RF36).** O Painel do Professor usa as rotas que já existiam,
  turma a turma, só nas turmas ativas em que a pessoa tem atribuição ativa: as aulas da turma, a
  Frequência da turma e o Acompanhamento, com o período dos últimos 90 dias explícito. Assim os
  números batem com os Relatórios EBD.
- **Painel do Professor, de cima para baixo (CSU04 passo 3):**
  - Visão rápida em três cartões, no mesmo estilo da gestão: "Turmas", "Aulas em aberto" (com as
    pendentes de fechamento ao lado, em âmbar) e "Alunos para procurar". Não há "Total de aulas".
  - "Chamadas pendentes": as aulas Em aberto das turmas, da mais antiga para a mais nova, com a
    etiqueta "sem tema" quando a aula não tem tema e "Fazer chamada".
  - "Para procurar esta semana": nome, turma, o motivo em palavras ("Veio a 16 de 26 aulas" ou
    "Faltou as N últimas aulas") e a última presença, críticos primeiro, cinco por vez, e um link
    "Ver o Acompanhamento da turma" por turma, com o mesmo período do Painel.
  - "Minhas turmas (últimos 90 dias)": função na turma, matrículas, frequência, última aula
    Consolidada e os presentes das últimas aulas Consolidadas, da mais antiga para a mais recente.
- **Textos de apoio dos cartões (só no computador).** Em "Aulas em aberto": "Pendente: a data já
  passou e a aula segue Em aberto." Em "Alunos para procurar": "Últimos 90 dias. Quem está em duas
  turmas aparece em cada uma."
- **"Alunos para procurar" conta por linha (decisão do autor).** O cartão conta as linhas da lista,
  uma por aluno em cada turma. Quem está em duas turmas do mesmo professor aparece nas duas, com o
  motivo de cada uma, e conta duas vezes. O texto de apoio diz isso na tela. No Painel da gestão,
  "Alunos em atenção" continua contando pessoas.
- **No celular:** os cartões da visão rápida ficam baixos (rótulo em letra normal, sem os textos de
  apoio), dois na primeira linha e o terceiro na linha toda. Nas chamadas aparecem só as etiquetas
  "Pendente" e "sem tema". As turmas vêm em cartões.
- **Falha na carga (CSU04 FE1):** "Não foi possível carregar o painel. Use Recarregar." e nenhum
  número parcial. Conta sem pessoa vinculada (FE2): "Seu usuário não está vinculado a uma pessoa.
  Procure o administrador."
- **Saiu do Painel do Professor:** o bloco "Turmas em que sou aluno(a)". A turma continua em Minhas
  Turmas, com Minha Frequência.
- **Aviso da observação (RNF 32.5).** Na chamada, o texto de apoio da observação passou a dizer
  também "O aluno vê esta observação no Painel dele."
- **Junto com a 6b:**
  - Campo Situação da pessoa: a API aceita só "Ativo" ou "Inativo" e recusa o resto com 400 e a
    mensagem "Informe a situação: Ativo ou Inativo.", na criação e na edição, sem gravar nada.
  - Os botões de tipo link dos Painéis ficaram com a mesma aparência, sublinhados. Antes só "Ver
    quais" tinha sublinhado.
- **Correção depois dos testes manuais.** O botão "Mostrar mais" dizia "1 restantes". O texto agora
  fica no singular com 1 ("Mostrar mais (1 restante)") nas seis telas que têm o botão: Painel do
  Professor, Painel do aluno, histórico de presenças, aulas, matérias e alunos da turma. O rótulo
  passou a vir de um só lugar (`usarMostrarMais`). A correção foi provada pelos testes automáticos e
  não foi refeita à mão.

**Validação automatizada (13/12/2026):**

- `dotnet build`: 0 avisos, 0 erros. O aviso NU1903 do `Microsoft.Bcl.Cryptography`, que vinha pelo
  pacote do JWT, saiu com a versão corrigida fixada no projeto, em entrega separada.
  `dotnet test`: **315 aprovados** (309 + 6). `RF9_SituacaoPessoaTests` (6, novo): edição com
  "Afastado", "inativo", "Inativo " e vazio recusada com 400 sem mudar nada, criação com "Visitante"
  recusada sem criar a pessoa, e criação com "Ativo", "Inativo" ou sem o campo aceita.
- `vue-tsc -b`: limpo.
- `npm run test`: 53 arquivos, **328 casos**. Na entrega da 6b eram 52 arquivos e 323 casos:
  `PainelProfessor.spec` (16, novo), `PaginaPainel.spec` com os casos do Professor movidos para o
  componente, e `LinhaChamada.spec` com o texto novo da observação. A correção do singular
  acrescentou `usarMostrarMais.spec` (3, novo), um caso no `PainelProfessor.spec` e um no
  `DialogHistoricoPresencas.spec`.
- `npm run build`: ok.
- `npm run test:e2e`: **26 aprovados** (12 `chromium` + 14 `mobile`). O E2E-M1 espera o Painel do
  Professor carregado a 360 px e confere os três cartões da visão rápida (nenhum acima de 100 px de
  altura, dois na primeira linha e o terceiro na linha toda), sem rolagem lateral. O E2E-01 e o
  E2E-M3 conferem que os botões de tipo link dos Painéis têm texto, fundo transparente e sublinhado.

Com cada regra nova retirada, 22 no total (5 na API, 16 na tela e 1 no CSS), algum caso reprova.

**Testes manuais (perfil `https` + `npm run dev`, professora Paula Regina Lima, turma Adolescentes),
executados pelo autor em 13/12/2026:**

- **T1 ✔** Visão rápida no computador: 1 turma, 3 aulas em aberto com "3 pendentes" e 6 alunos para
  procurar, com os dois textos de apoio.
- **T2 ✔** Chamadas pendentes: as aulas de 06/12, 07/12 e 09/12/2026 da Adolescentes, as três com
  "Pendente" e "sem tema" e com "Fazer chamada".
- **T3 ✔** Para procurar esta semana: cada aluno com o motivo e a última presença. O link "Ver o
  Acompanhamento da turma Adolescentes" abriu o Acompanhamento com o mesmo período do Painel.
- **T4 ✔** Minhas turmas: Adolescentes com a etiqueta Professor, 20 matrículas, 70,4% de frequência,
  última aula Consolidada em 09/12/2026 com 17 presentes e 0 ausentes, e presentes nas últimas aulas
  14 · 12 · 15 · 17.
- **T5 ✔** Relatórios EBD, Frequência da turma Adolescentes de 14/09 a 13/12/2026: 70,4%, igual ao
  Painel.
- **T6 ✔** O Painel do Professor não tem mais "Turmas em que sou aluno(a)". Minhas Turmas mostra a
  Adolescentes com as etiquetas Professor e Aluno e a Jovem com Aluno, as duas com Minha Frequência.
- **T7 ✔** Chamada de 09/12/2026: o texto de apoio da observação termina com "O aluno vê esta
  observação no Painel dele."
- **T8 ✔** Celular a 393 px: os cartões Turmas e Aulas em aberto lado a lado, Alunos para procurar
  na linha toda, as chamadas só com "Pendente" e "sem tema", e as turmas em cartões.
- **T9 ✔** Falha: com a API parada, "Não foi possível carregar o painel. Use Recarregar." e nenhum
  número.
- **T10 ✔** Comparação com o Painel da gestão: os cartões da visão rápida têm o mesmo estilo.
- **T11 ✔** Ao fechar uma chamada pendente, o número de aulas em aberto do Painel caiu.
- **T12 ✔** Painel da gestão: todos os botões de tipo link aparecem sublinhados.
- **T13 ✔** O campo Situação só oferece Ativo e Inativo, e a pessoa foi salva sem erro.

**Prints (`docs/evidencias/`, 9 arquivos, os de celular a 393 px):**

- `RF3-painel-professor-visao-rapida.png` (T1 e T2: três cartões e chamadas pendentes, computador)
- `RF3-painel-professor-para-procurar.png` (T3)
- `RF3-painel-professor-turmas.png` (T4)
- `RF3-painel-professor-frequencia-relatorio.png` (T5: 70,4% igual ao Painel)
- `RF3-painel-professor-minhas-turmas-minha-frequencia.png` (T6)
- `RNF-32.5-aviso-observacao-painel.png` (T7)
- `RF3-painel-professor-celular-393.png` (T8: cartões e chamadas)
- `RF3-painel-professor-celular-turmas-393.png` (T8: turmas em cartões. O print é anterior à correção
  do singular e ainda mostra "Mostrar mais (1 restantes)")
- `RF3-painel-professor-falha-393.png` (T9)

## Ajustes antes da banca, sexto grupo de dezembro, entrega 6c: Painel do aluno com a última aula, a frequência por turma e as aulas perdidas (13/12/2026)

**Escopo.** O texto do RF3 e do CSU04 para o usuário comum e a RNF 3.7 (nova) foram aprovados pelo
autor antes do código e entram na monografia no fechamento. Sem migração de banco e sem rota nova. Na
API, uma correção na Minha frequência (RF6). Sem mudar o texto do Termo de Uso e Sigilo.

- **De onde vêm os números (RF3, RF6, RNF 3.7).** O Painel do aluno usa as rotas que o aluno já
  usava: Meus Dados (o nome da saudação), Minhas Turmas (o professor responsável), a Minha frequência
  de cada turma ativa com matrícula ativa (os mesmos números e o mesmo período de 90 dias da tela
  Minha frequência) e o histórico da pessoa, só para a observação das faltas. O aluno vê só os
  próprios registros, sem comparação com colegas e sem a classificação do Acompanhamento. Na tela do
  aluno se diz "chamada fechada", não "Consolidada".
- **Painel do aluno, de cima para baixo:**
  - "Meu Painel", com a saudação pelo primeiro nome ("Olá, Pedro. Esta é a sua frequência na EBD.").
  - "Sua última aula", uma linha por turma: a data, a turma e se o aluno esteve presente, com o tema
    da aula. Com duas ou mais aulas no mesmo dia, a linha diz quantas houve e em quantas ele esteve
    presente. Se uma aula mais nova, com a data já passada, ainda está com a chamada aberta, a linha
    avisa "A chamada de … ainda não foi fechada. Sua presença aparece aqui quando for.", sem o nome
    do professor.
  - "Minhas turmas (últimos 90 dias)", com a nota "Só contam as aulas dos últimos 90 dias em que
    o(a) professor(a) já fechou a chamada." Em cada turma: o percentual em destaque, "Você veio a X
    de Y aulas", o professor responsável ("Professores: A e B" quando há mais de um), a trilha das
    últimas aulas (até 13, com o período em datas e a legenda "✓ veio · ✕ faltou"), a sequência a
    partir de duas presenças seguidas ("Você veio às últimas N aulas seguidas.") e o botão "Minha
    frequência". Sem aula com a chamada fechada, o percentual é o traço.
  - "Aulas que você perdeu (últimos 90 dias)": data, turma, tema da aula e observação do professor,
    cinco por vez, com "uma das N aulas do dia" quando houve mais de uma aula naquele dia.
  - Rodapé: "Algo errado na sua presença? Fale com o(a) professor(a) da turma."
- **No computador, a partir de 1024 px:** duas colunas, a última aula e as turmas à esquerda e as
  aulas perdidas à direita, com o rodapé embaixo na largura toda. Abaixo de 1024 px, uma coluna.
- **Saíram do Painel do aluno:** os quatro cartões que somavam todas as turmas e matrículas, o bloco
  "Meu histórico de presenças" com a nota, as turmas inativas (continuam no filtro de Minhas Turmas)
  e as colunas Tipo, Vínculo e Status.
- **Minha frequência (RF6):** o percentual mostra o traço quando o aluno ainda não tem aula com a
  chamada fechada (antes aparecia 0.00%) e vem com vírgula, igual ao Painel. A lista de aulas
  pendentes de fechamento traz só as aulas em que o aluno está pela regra de aluno da aula: a
  matrícula ativa era da turma no dia da aula, ou já tem registro nela. A Frequência da turma (RF35)
  continua com todas as pendentes da turma.
- **Dica da observação na chamada (RNF 32.5):** passou a dizer "O aluno pode ver esta observação no
  Painel dele.", porque o Painel do aluno mostra a observação só das aulas em que ele esteve ausente.
- **Correções antes do commit.** Os testes manuais encontraram três defeitos:
  - Com duas aulas da turma no mesmo dia, a última aula, a trilha e a sequência usavam ordens
    diferentes e discordavam. Agora as três seguem uma ordem só: a data e, no mesmo dia, o id da
    aula.
  - Uma chamada aberta anterior à matrícula aparecia para o aluno. A correção é a da Minha
    frequência descrita acima, com teste na API.
  - No computador, a tela era a do celular esticada. Vieram as duas colunas e, em seguida, um
    ajuste visual: o percentual em destaque, o botão do tamanho do texto, a nota logo abaixo do
    título e a lista de aulas perdidas sem a linha "sem tema registrado".

**Validação automatizada (13/12/2026):**

- `dotnet build`: 0 avisos, 0 erros. `dotnet test`: **316 aprovados** (315 + 1).
  `RF6_PendentesDoAlunoTests` (1, novo): aluno matriculado há cinco dias não recebe a aula Em aberto
  de antes da matrícula, recebe a de antes da matrícula com registro gravado, a do dia da matrícula e
  a de depois, e o aluno antigo e a Frequência da turma continuam com as quatro.
- `vue-tsc -b`: limpo.
- `npm run test`: 55 arquivos, **364 casos** (328 + 36): `painelAluno.spec` (14, novo) e
  `PainelAluno.spec` (21, novo), dois casos a mais no `PaginaMinhaFrequencia.spec` (traço e
  vírgula), e o `PaginaPainel.spec` com um caso a menos, porque o Painel do aluno saiu dele. O
  `LinhaChamada.spec` passou a conferir a dica inteira.
- `npm run build`: ok.
- `npm run test:e2e`: **26 aprovados** (12 `chromium` + 14 `mobile`). O E2E-M1 confere o Painel do
  aluno a 360 px sem rolagem lateral, o percentual igual ao da Minha frequência, a dica da
  observação, as duas colunas a 1024 e a 1600 px com o cartão na largura da coluna e o rodapé
  embaixo, e uma coluna a 1023 px.

Com cada regra nova retirada, 36 no total (3 na API, 31 na tela e 2 no CSS), algum caso reprova.

**Testes manuais (perfil `https` + `npm run dev`, aluno Pedro Henrique Santos, perfil Usuário,
turmas Adolescentes e Jovem, celular iPhone 16 a 393 px), executados pelo autor em 13/12/2026:**

- **T1 ✔** Painel no computador em duas colunas, com os cartões das duas turmas.
- **T2 ✔** Os números batem: antes de fechar chamadas, 16 de 26, o mesmo do Painel do Professor, e o
  mesmo percentual da Minha frequência (61,54%). Depois de duas chamadas fechadas, 16 de 28 e 57,14%
  nas duas telas.
- **T3 ✔** Aulas no mesmo dia: "09/12/2026, turma Adolescentes: houve 3 aulas. Você esteve presente
  em 2." concorda com a trilha e com a sequência.
- **T4 ✔** Aulas perdidas: 12 no total, com Mostrar mais.
- **T5 ✔** Observação: a chamada de 07/12 foi fechada pela professora com o aluno ausente e a
  observação "TESTE DO 6C.". A aula aparece para o aluno com a observação. A dica da chamada diz "O
  aluno pode ver esta observação no Painel dele."
- **T6 ✔** Traço: Pedro matriculado no dia na Jovem. O cartão da turma e a Minha frequência mostram o
  traço.
- **T7 ✔** Chamada anterior à matrícula: a de 15/11 da Jovem não aparece para o aluno e continua na
  Frequência da turma para o Admin.
- **T8 ✔** Celular: uma coluna, sem rolagem lateral.
- **T9 ✔** Falha: com a API parada, a mensagem e nenhum número.

**Prints (`docs/evidencias/`, 9 arquivos, os de celular a 393 px):**

- `RF3-painel-aluno-desktop.png` (T1)
- `RF3-painel-aluno-frequencia-igual.png` (T2)
- `RF3-painel-aluno-aula-perdida.png` (T5)
- `RNF-32.5-aviso-observacao-pode-ver.png` (T5: a dica da chamada)
- `RF3-minha-frequencia-traco.png` (T6)
- `RF35-pendente-anterior-matricula-gestao.png` (T7: a aula de 15/11 na Frequência da turma)
- `RF3-painel-aluno-celular-393.png` (T8)
- `RF3-painel-aluno-celular-turmas-393.png` (T8: cartões das turmas)
- `RF3-painel-aluno-falha-393.png` (T9)

O print `RNF-32.5-aviso-observacao-painel.png`, com o texto anterior da dica, continua como prova da
entrega 6b.

## Revisão das telas antes da banca: maquetes aprovadas, testes manuais e correções (13 a 17/12/2026)

**Escopo.** As maquetes das telas aprovadas pelo autor em 13/12/2026 foram aplicadas em todas as áreas do sistema:
- Relatórios EBD
- Turmas EBD e Página da Turma, com as abas Alunos, Matérias, Aulas e Atribuições
- Pessoas e Usuários, com os diálogos
- Chamada e Presenças da aula
- menu lateral e cabeçalho
- Minha frequência, Minhas Turmas, Meus Dados e Igreja
- telas públicas.

Peças comuns:
- botão de ações que só abre o menu com duas ou mais ações (a ação de perigo fica sempre no menu)
- campo obrigatório com asterisco e a legenda "Campos com * são obrigatórios."
- confirmação antes de inativar ou encerrar, também pelo Editar onde ele é o único caminho
- nenhuma tabela rola para o lado a partir de 1366 px.

Na API houve duas mudanças, sem migração de banco:
- a senha com espaço no começo ou no fim é recusada com 400 e mensagem (RF1, RF13, RF40)
- a lista de alunos da turma traz a data de saída da matrícula inativa (campo novo, RF29).

O texto do Termo de Uso e Sigilo não mudou, só a apresentação. Os prints anteriores a 13/12/2026 mostram a interface
antiga.

- **Turmas EBD e Página da Turma (RF17 a RF20, CSU17).**
  - A situação da turma e da matéria muda só pela ação da linha, com confirmação. Os diálogos de Nova e Editar não
    têm a caixa "Ativa", e a turma e a matéria novas nascem ativas.
  - Pelo endereço, o Professor que abre Turmas EBD vai para Minhas Turmas, sem aviso. O perfil Usuário continua indo
    para Minhas Turmas com o aviso de sem permissão.
  - O cabeçalho da turma mostra alunos ativos, aulas em aberto e matérias. A equipe fica na linha de baixo.
- **Aba Alunos (RF27 a RF29).** A matrícula inativa mostra a etiqueta "Inativa" e, abaixo, "Saiu em dd/mm/aaaa", na
  tabela e no cartão.
- **Aba Aulas (RF33, RF45).** "Reabrir aula" fica no menu e "Excluir aula" aparece em vermelho. "Ver presenças
  registradas" aparece só na aula Em aberto. Ela não aparece na aula Não realizada, que nunca tem presenças: a API só
  marca Não realizada sem registro e só grava chamada em aula Em aberto.
- **Pessoas e Usuários (RF9, RF14, RF43).**
  - Inativar pelo Editar pede confirmação. A mensagem da pessoa diz que as matrículas e as atribuições ativas são
    encerradas com a data de hoje e, se ela tiver conta, que a conta também é inativada.
  - Na coluna Acesso, "Ainda não criou a senha" fica só para a conta sem aceite do Termo. A conta que já tem senha e
    tem um link pendente mostra "Link de acesso pendente".
- **Consulta do Termo (RF42, RF43).** Quem já aceitou consulta o Termo em Meus Dados, numa página do sistema com o
  aceite (versão, data, hora e meio), a igreja e o canal para dúvidas. O texto aparece inteiro, em parágrafos e com a
  lista numerada alinhada. O aceite pendente continua na tela de entrada.
- **Defeitos achados nos testes manuais e corrigidos antes do commit:**
  - o botão "Alterar" dos critérios do Acompanhamento empurrava os filtros (os critérios ficam sempre à vista, numa
    grade alinhada)
  - a impressão do Acompanhamento cortava a coluna Motivos (impressão em uma coluna só)
  - o cartão do aluno no Acompanhamento espremia o nome (a etiqueta "Saiu em" desceu para a linha de baixo)
  - o menu das turmas repetia atalhos para a Página da Turma (saíram Alunos, Matérias, Aulas e Atribuições)
  - as abas Aulas e Alunos rolavam para o lado a 1366 px (ação principal e menu, com "Histórico" em rótulo curto)
  - o Editar inativava sem confirmação (confirmação igual à da ação do menu)
  - a caixa "Ativa" se repetia nos diálogos de turma e de matéria (saiu)
  - a rota /departamentos ficava aberta ao Professor (vai para Minhas Turmas)
  - a aba Alunos não tinha a data de saída (campo novo na API)
  - a etiqueta "Ainda não criou a senha" aparecia em conta que já tinha senha (regra pelo aceite do Termo)
  - a Chamada abria um bloco branco na célula vizinha ao abrir a observação (a célula acompanha a altura da linha)
  - a consulta do Termo ficava na moldura das telas públicas (página do sistema, dentro de Meus Dados)
  - o link inválido do primeiro acesso deixava a marca alta e o cartão solto no celular (marca compacta e cartão logo
    abaixo, como no login)

**Validação automatizada (17/12/2026), partindo de xUnit 316, Vitest 364 em 55 arquivos e Playwright 26 (13/12):**

- `dotnet build --no-incremental`: 0 avisos, 0 erros. `dotnet test`: **324 aprovados**. Testes novos:
  - `RF1_RF13_RF40_SenhaSemEspacoTests` (7 casos)
  - `RF27_MatriculaTests.ListarAlunos_MatriculaInativa_TrazDataSaida_AtivaSemData` (data de saída na lista de alunos).
- `vue-tsc -b`: limpo.
- `npm run test`: 60 arquivos, **481 casos**. Arquivos novos:
  - `senha.spec`
  - `textoTermo.spec`
  - `PaginaTermoConsulta.spec`
  - `InlineMessage.spec`
  - `BarraAcoesFixa.spec`

  Também há casos novos nos specs das telas citadas abaixo.
- `npm run build`: ok.
- `npm run test:e2e`: **31 aprovados** (12 `chromium` + 19 `mobile`). Casos novos:
  - E2E-M3: tabelas a 1366 px sem rolagem lateral, com matrícula, atribuição, matéria, pessoa e conta inativas de
    nomes longos
  - E2E-M3: página com até 1600 px a 1920 e 2560 px, e a consulta do Termo igual ao texto da API
  - E2E-M3: login com a marca na metade da janela e o slogan em uma linha
  - E2E-04: altura da célula vizinha na Chamada com a observação aberta
  - E2E-03: link inválido no celular
  - E2E-05: Professor em /departamentos
  - E2E-09: confirmação ao inativar pessoa.

Nestas correções, o teste foi conferido retirando a correção, e o caso reprovou:
- rolagem lateral das abas Aulas e Alunos a 1366 px
- Editar que inativava sem confirmação, em atribuição, pessoa e conta
- rota /departamentos aberta ao Professor
- data de saída na lista de alunos
- etiqueta "Ainda não criou a senha"
- bloco branco na Chamada
- proporção da marca nas telas públicas.

**Testes manuais (ambiente local, perfil `https` + `npm run dev`, contas de exemplo, celular iPhone 16 a 393 px),
executados pelo autor entre 14 e 17/12/2026:**

- Com print, uma verificação por arquivo, na lista abaixo ✔
- Sem print:
  - confirmação ao encerrar atribuição pelo Editar ✔
  - Professor redirecionado de /departamentos para Minhas Turmas ✔
  - senha com espaço no fim recusada no Novo usuário ✔
  - critério alterado mudando a lista do Acompanhamento ✔
  - Ranking e CSV do Resumo do dia ✔
  - prévia de impressão ✔
  - busca de turma só pelo nome ✔
  - senhas diferentes no primeiro acesso ✔
  - link já usado ✔
  - link incompleto ✔

**Prints (`docs/evidencias/`, 62 arquivos, os de celular a 393 px), cada um com o teste automatizado que prova o que
ele mostra:**

Relatórios EBD (RF35 a RF38, CSU15, CSU21)
- `RF35-relatorios-abas-filtros.png`: abas e filtros no computador. `PaginaRelatoriosEbd.spec`, E2E-M5
- `RF35-relatorios-professor-tres-abas-393.png`: o Professor vê três abas. `PaginaRelatoriosEbd.spec`, E2E-05
- `RF36-acompanhamento-criterios.png`: critérios de alerta sempre à vista, em grade. `PaginaRelatoriosEbd.spec`
- `RF36-acompanhamento-sem-aulas.png`: sem aula Consolidada no período, sem o botão Imprimir.
  `PaginaRelatoriosEbd.spec`
- `RF38-resumo-dia-novo.png`: Resumo do dia. `PaginaRelatoriosEbd.spec`
- `RNF-responsividade-relatorios-abas-393.png` e `RNF-responsividade-relatorios-cartoes-393.png`: abas e cartões no
  celular, sem rolagem lateral. E2E-M5

Turmas EBD e Página da Turma (RF17 a RF29, RF33, RF45, CSU08, CSU09, CSU17, CSU18)
- `RF17-turmas-ebd-computador.png`: Abrir turma e o menu com Editar e Inativar. `PaginaDepartamentosLista.spec`,
  E2E-M3 (1366 px)
- `RF17-nova-turma-dialogo.png` e `RF17-editar-turma-dialogo.png`: "Nome *", legenda e sem a caixa "Ativa".
  `PaginaDepartamentosLista.spec`, E2E-M4
- `RF20-turmas-ebd-celular-393.png`: cartões das turmas. `PaginaDepartamentosLista.spec`, E2E-M4
- `RNF-21.4-departamentos-usuario-aviso-393.png`: perfil Usuário em Turmas EBD volta a Minhas Turmas com o aviso.
  `rotas.spec`, `guardas.spec`
- `RF20-pagina-turma-computador.png`: cabeçalho da turma e abas. `PaginaTurma.spec`, E2E-M5
- `RF20-pagina-turma-professor-393.png`: o Professor sem a aba Atribuições. `PaginaTurma.spec`, E2E-05
- `RF20-turma-alunos-computador.png`: aba Alunos sem rolagem lateral. `PaginaMatriculasTurma.spec`, E2E-M3 (1366 px)
- `RF20-turma-alunos-celular-393.png`: cartões dos alunos. `PaginaMatriculasTurma.spec`, E2E-M1
- `RF20-turma-alunos-saida.png`: "Inativa" e "Saiu em". `RF27_MatriculaTests`, `PaginaMatriculasTurma.spec`, E2E-M3
- `RF20-turma-sem-aulas-393.png`: turma sem aula. `PaginaAulasTurma.spec`
- `RF21-atribuicoes-computador.png` e `RF21-atribuicoes-celular-393.png`: atribuições, Encerrar no menu.
  `PaginaAtribuicoesDepartamento.spec`, E2E-M3
- `RF22-turma-materias-computador.png` e `RF22-turma-materias-celular-393.png`: matérias, Inativar no menu e Ativar
  como botão. `PaginaMateriasTurma.spec`, E2E-M1
- `UI-aulas-menu-acoes.png`: "Reabrir aula" no menu e "Excluir aula" em vermelho. `PaginaAulasTurma.spec`,
  `MenuAcoes.spec`
- `UI-aulas-tabela-sem-rolagem-lateral.png`: aba Aulas a 1366 px. E2E-M3
- `CSU08-nova-materia.png`: diálogo Nova matéria. `PaginaMateriasTurma.spec`, E2E-M4
- `CSU09-nova-aula.png`: diálogo Nova aula preenchido. `PaginaAulasTurma.spec`, E2E-04

Pessoas (RF7 a RF12, RF34, RF41, CSU13, CSU14, CSU16)
- `RF7-pessoas-computador.png` e `RF7-pessoas-celular-393.png`: lista e cartões. `PaginaPessoasLista.spec`, E2E-M2
- `RF7-nova-pessoa-dialogo.png`: diálogo Nova pessoa. `PaginaPessoasLista.spec`, E2E-M4
- `RF9-inativar-pessoa-confirmacao.png`: confirmação com as consequências. `PaginaPessoasLista.spec`, E2E-09
- `RF12-parentescos-computador.png`: parentescos. `TabelaParentescos.spec`
- `RF34-historico-presencas-computador.png`: histórico de presenças da pessoa. `DialogHistoricoPresencas.spec`,
  E2E-M4
- `RF41-importar-passos.png`: importação em passos. `DialogImportarPessoas.spec`, E2E-07

Usuários (RF13, RF14, RF43, CSU19, CSU20)
- `RF13-novo-usuario.png`: diálogo Novo usuário. `PaginaUsuariosLista.spec`, `RF1_RF13_RF40_SenhaSemEspacoTests`
- `RF14-inativar-conta-confirmacao.png`: confirmação ao inativar a conta. `PaginaUsuariosLista.spec`
- `RF43-usuarios-acesso-computador.png`: coluna Acesso com uma etiqueta e o aceite. `termoUsuario.spec`,
  `PaginaUsuariosLista.spec`
- `RF43-usuarios-celular-393.png`: cartões das contas. `PaginaUsuariosLista.spec`, E2E-M3
- `CSU20-aviso-link-nao-enviado.png`: aviso do link não enviado, "gere outro em Gerar link de acesso".
  `PaginaUsuariosLista.spec`

Chamada e Presenças (RF32 a RF34, CSU10, CSU11)
- `RF32-chamada-computador.png`: chamada em duas colunas. `PaginaChamadaAula.spec`, E2E-04
- `RF32-chamada-celular-393.png`: chamada no celular. E2E-04 (`mobile`), E2E-M1
- `RF32-chamada-observacao-computador.png`: observação aberta sem bloco branco na vizinha. E2E-04, `LinhaChamada.spec`
- `RF33-chamada-consolidada-393.png`: chamada Consolidada. `PaginaChamadaAula.spec`, E2E-04
- `RF34-presencas-computador.png`: presenças da aula. `PaginaPresencasAula.spec`, E2E-06

Menu e cabeçalho
- `UI-menu-gestao-computador.png`: menu da gestão. `MenuLateral.spec`
- `UI-menu-aluno-393.png`: menu do aluno. `MenuLateral.spec`, E2E-M1
- `UI-cabecalho-menu-celular-393.png`: cabeçalho e menu no celular. `MenuLateral.spec`, E2E-M1

Minhas Turmas, Minha frequência, Meus Dados e Igreja (RF4 a RF6, RF44, CSU06, CSU07, CSU24)
- `RF5-minhas-turmas-computador.png`: Minhas Turmas. `PaginaMinhasTurmas.spec`
- `RF6-minha-frequencia-aluno-computador.png` e `RF6-minha-frequencia-aluno-393.png`: Minha frequência.
  `PaginaMinhaFrequencia.spec`, E2E-M1
- `RF4-meus-dados-aluno-computador.png` e `RF4-meus-dados-celular-393.png`: Meus Dados. `PaginaMeusDados.spec`,
  E2E-M3
- `RF44-igreja-computador.png`: Igreja com até 920 px. `PaginaIgreja.spec`, E2E-M3

Telas públicas e Termo (RF2, RF40, RF42, RF43, CSU22)
- `RF2-login-computador.png` e `RF2-login-marca-computador.png`: login e marca com metade da janela. E2E-M3
- `RF2-login-celular-393.png`: login no celular. E2E-03 (a mesma moldura a 360 px)
- `CSU22-primeiro-acesso.png`: primeiro acesso. `PaginaPrimeiroAcesso.spec`, E2E-03
- `CSU22-link-nao-vale-393.png`: link que não vale mais, marca compacta e cartão logo abaixo. E2E-03
- `RF40-senha-espaco-nas-pontas.png`: senha com espaço nas pontas recusada. `senha.spec`,
  `RF1_RF13_RF40_SenhaSemEspacoTests`, `PaginaPrimeiroAcesso.spec`
- `RF42-termo-pendente-computador.png`: aceite pendente na tela de entrada. `TermoUsoSigilo.spec`, E2E-02
- `RF42-termo-consulta-computador.png`, `RF42-termo-consulta-lista.png` e `RF42-termo-consulta-393.png`: consulta do
  Termo dentro de Meus Dados. `PaginaTermoConsulta.spec`, `textoTermo.spec`, E2E-M3

## Atualização do Vite, menu em Minha frequência e visual dos diálogos (17/12/2026)

**Escopo.**
- **Vite (dependência do cliente).** Atualizado de 7.3.7 para 7.3.8, por causa do aviso GHSA-p4f5-76q4-ffq7 sobre o
  servidor de desenvolvimento, com o piso do `package.json` em `^7.3.8`. Mudaram só o `package.json` e o
  `package-lock.json`. O registro com as datas e a verificação com o Trivy está em `docs/resultados.md`, seção 8.5.
- **Menu lateral.** Minha frequência marca "Minhas Turmas" em qualquer perfil. Antes, para a gestão, marcava "Turmas
  EBD". A página da turma continua marcando "Turmas EBD" para a gestão.
- **Visual dos diálogos e das confirmações.** Aplicado o visual do protótipo aprovado em 13/12/2026, só no
  `style.css`:
  - cabeçalho branco com o título na fonte da marca
  - borda fina e cantos arredondados
  - rótulos em seminegrito e campos mais altos
  - linha acima dos botões
  - botão secundário branco com borda
  - no celular, os botões do formulário lado a lado, com a mesma largura.

  O ícone do Salvar continua. As confirmações seguem o mesmo cabeçalho, título, linha e botões, e no celular mantêm os
  botões um embaixo do outro. Textos, comportamento e o que os testes procuram não mudaram.

**Validação automatizada (17/12/2026):**

- `vue-tsc -b`: limpo.
- `npm run test`: 60 arquivos, **481 casos**. O `MenuLateral.spec` confere a marcação de Minha frequência para a gestão e
  para o Professor, e a da página da turma. Com a regra antiga, o caso reprova.
- `npm run build`: ok, com o Vite 7.3.8.
- `npm run test:e2e`: **31 aprovados** (12 `chromium` + 19 `mobile`), depois da atualização do Vite e de novo depois do
  visual dos diálogos. O E2E-M4 abre todos os diálogos a 360, 430 e 1024 px e confere que cabem na tela, com o foco e o
  fechamento.
- `npm audit --omit=dev`: 0 vulnerabilidades. `npm audit`: 5 moderadas, só na cadeia de testes.

**Testes manuais (ambiente local, perfil `https` + `npm run dev`, conta Admin de exemplo, celular iPhone 16 a 393 px),
executados pelo autor em 17/12/2026:**

- **T1 ✔** `npm audit` depois da atualização: o Vite em 7.3.8, sem o aviso crítico.
- **T2 ✔** Minha frequência aberta pela gestão marca "Minhas Turmas" no menu. O Admin abriu uma turma em que não é
  aluno, por isso a tela mostra o aviso de não matriculado. O teste é da marcação do menu.
- **T3 ✔** Novo usuário, Editar usuário e Nova aula a 1366 px, com o visual novo.
- **T4 ✔** Confirmação "Inativar turma" a 1366 px, com o mesmo cabeçalho, a linha acima dos botões e Cancelar.
- **T5 ✔** Celular: Nova pessoa com Cancelar e Salvar lado a lado, com a mesma largura. A confirmação mantém os
  botões um embaixo do outro.
- **T6 ✔** Erro no diálogo: Salvar com o nome vazio em Nova pessoa mostra a mensagem em vermelho junto ao campo e leva
  o foco para o Nome. O campo não ganha borda vermelha, nem antes nem depois desta mudança.

**Prints (`docs/evidencias/`, 9 arquivos, os de celular a 393 px):**

- `SEG-npm-audit-vite-7.3.8.png` (T1)
- `UI-menu-minha-frequencia-gestao.png` (T2)
- `UI-dialogos-visual-novo-usuario.png`, `UI-dialogos-visual-editar-usuario.png` e `UI-dialogos-visual-nova-aula.png`
  (T3)
- `UI-dialogos-visual-confirmacao.png` (T4)
- `UI-dialogos-visual-nova-pessoa-393.png` e `UI-dialogos-visual-confirmacao-393.png` (T5)
- `UI-dialogos-visual-erro-campo.png` (T6)

Os prints de diálogo anteriores a 17/12/2026 mostram o visual antigo e continuam como evidência das datas deles.

## Borda vermelha do campo com erro nos diálogos (17/12/2026)

**Escopo.** Desde a revisão das telas, o `style.css` tinha uma regra para deixar vermelha a borda do campo com erro
nos diálogos (R2-DG3). A regra não fazia efeito: a regra geral dos campos e a do foco usam `!important` e venciam
sempre. No teste de 17/12/2026 o campo com erro mostrava só a mensagem em vermelho e recebia o foco, sem a borda.

A regra foi corrigida, sem mudar texto nem comportamento:
- passou a usar `!important`, e como é mais específica vence as duas
- vale também com o campo em foco, que é o primeiro campo com erro, com a sombra do foco em vermelho
- passou a incluir o campo numérico.

**Validação automatizada (17/12/2026):**

- `vue-tsc -b`: limpo.
- `npm run test`: 60 arquivos, **481 casos**.
- `npm run build`: ok.
- `npm run test:e2e`: **32 aprovados** (12 `chromium` + 20 `mobile`). Caso novo no E2E-M4, "campo com erro com a borda
  vermelha: texto, lista, data e senha", a 1024 px:
  - Nome da Nova pessoa, em foco
  - Pessoa e Senha inicial do Novo usuário
  - Data da Nova aula.

  Sem a correção, o caso reprova: o campo em foco fica com a borda verde do foco.

A verificação nos diálogos com mensagem de erro (Nova pessoa, Novo usuário, Nova turma, Nova aula, Matricular, Nova
atribuição e Nova matéria) mostrou a borda vermelha em todos os tipos de campo: texto, lista, data e senha.

**Testes manuais (ambiente local, perfil `https` + `npm run dev`, conta Admin de exemplo), executados pelo autor em
17/12/2026:**

- **T1 ✔** Nova pessoa, Salvar sem nome: o Nome fica com a borda vermelha, em foco, com a mensagem.
- **T2 ✔** Nova aula com a data apagada: a Data fica com a borda vermelha, com a mensagem.

**Prints (`docs/evidencias/`, 2 arquivos):**

- `UI-dialogos-visual-erro-borda-vermelha.png` (T1)
- `UI-dialogos-visual-erro-data.png` (T2)

O registro de 17/12/2026 sobre o visual dos diálogos (T6, mensagem e foco, sem a borda) continua valendo para o
estado daquele teste.

## Acompanhamento a 1366 px e tabelas cheias no E2E-M3 (18/12/2026)

**Escopo.** A 1366 px, a aba Acompanhamento dos Relatórios rolava para o lado. Com o gráfico ao lado da lista, a
tabela tinha 619 px para 688 px de conteúdo, e a coluna Motivos ficava escondida na rolagem. O E2E-M3 não via o
problema, porque abria os Relatórios com `departamentoId` em vez de `turma` e `aba`. A tela ignora esse parâmetro, e o
teste só media a aba padrão.

Correção em `PaginaRelatoriosEbd.vue`: a lista e o gráfico ficam lado a lado só a partir de 1600 px. Abaixo disso, o
gráfico fica embaixo da tabela. Nenhuma coluna saiu.

Entre 769 e 1365 px as tabelas podem rolar dentro do próprio quadro. O sistema é voltado para celular e para computador
a partir de 1366 px.

**Validação automatizada (18/12/2026):**

- `vue-tsc -b`: limpo.
- `npm run test`: 60 arquivos, **481 casos**.
- `npm run build`: ok.
- `npm run test:e2e`: **32 aprovados** (12 `chromium` + 20 `mobile`). O caso do E2E-M3 passou a ser "tabelas a 1366 px
  sem rolagem lateral, com linhas":
  - abre os Relatórios com `turma` e `aba` (Frequência, Acompanhamento, Ranking e Resumo do dia com a data da aula)
  - cria pela API dados com nomes longos (`e2e/apoio/dadosLargos.ts`): matrícula, atribuição, matéria, pessoa e conta
    inativas, e uma turma com duas aulas Consolidadas, alunos críticos com motivos e uma aula pendente
  - inclui o Painel e as Minhas Turmas do Professor e a Minha frequência do aluno
  - exige linha em toda tabela medida, porque tabela vazia não prova nada
  - confere a linha "Crítico" no Acompanhamento.

**Teste manual (ambiente local, perfil `https` + `npm run dev`, conta Admin de exemplo), executado pelo autor em
18/12/2026:**

- **T1 ✔** Relatórios, aba Acompanhamento a 1366 × 768, turma Adolescentes: a tabela mostra as seis colunas, de Aluno
  até Motivos, sem barra de rolagem, e o gráfico fica embaixo.

**Print (`docs/evidencias/`, 1 arquivo):**

- `RF36-acompanhamento-1366.png` (T1)

## HEALTHCHECK nas imagens e Caddy sem root (18 e 19/12/2026)

**Escopo.** A verificação de configuração do Trivy de 17/12/2026 apontou que a imagem do front rodava como root e que
os dois Dockerfiles não tinham `HEALTHCHECK`.
- **`HEALTHCHECK`:** a imagem da API consulta `/api/saude`, com os tempos do compose. A do front consulta a
  administração local do Caddy (`http://127.0.0.1:2019/config/`), sem depender do domínio, do DNS nem do certificado.
- **Caddy sem root:** a imagem do front cria o usuário `caddy` (UID e GID 1000) e roda com ele. As portas 80 e 443
  abrem sem root porque o Docker libera as portas baixas dentro do contêiner.
- **Pacotes do Alpine:** a imagem do front atualiza os pacotes no build (`apk upgrade`).
- **Servidor que já subiu como root:** os volumes do Caddy precisam de uma troca de dono, uma vez. O passo e a volta
  atrás estão em `deploy/README.md`, seção "Uma vez: Caddy sem root". O roteiro de atualização passou a usar
  `build --pull`.

**Validação automatizada (18/12/2026):**

- `trivy config` nos dois Dockerfiles: 0 falhas (antes, DS-0002 e DS-0026 no do front e DS-0026 no da API).
- `trivy image` (Trivy 0.77.0, base de dados de 18/12/2026), só registrado. Front: 0 no sistema com a atualização dos
  pacotes (43 sem ela) e 19 no binário do Caddy, nenhuma crítica. API: 70 no sistema (63 MÉDIA, 7 BAIXA) e 0 nas
  bibliotecas .NET. O detalhe está em `docs/resultados.md`, seção 8.5.
- Ensaio no Docker local com o `docker-compose.prod.yml`: db, api e caddy `healthy`, `https://localhost/` com 200 e
  `/api/saude` com `{"situacao":"ok"}`.

**Testes manuais (Docker 29.10.2, Docker Desktop 4.103.0, `docker-compose.prod.yml` com `DOMINIO=localhost`),
executados pelo autor em 19/12/2026:**

- **T1 ✔** Imagem atual, sem `USER`: db e api `healthy`, caddy `Up`, e o Caddy roda como root.
- **T2 ✔** Imagem nova sobre os volumes criados como root, sem a troca de dono: o Caddy não sobe.
- **T3 ✔** Depois da troca de dono dos volumes: o Caddy fica `healthy`, roda como `caddy` e o site responde por HTTPS.
- **T4 ✔** Volta atrás com a imagem anterior: o Caddy sobe de novo como root.

Ao fim, os contêineres, os volumes e as imagens do ensaio foram removidos.

**Evidência (saída do terminal, sem print):**

```text
T1  dc ps                -> db e api (healthy), caddy Up
    dc exec caddy id     -> uid=0(root) gid=0(root)
T2  dc ps                -> caddy Restarting (1)
    dc logs caddy        -> open /data/caddy/pki/authorities/local/root.crt: permission denied
T3  dc run --rm --no-deps --user root --entrypoint chown caddy -R 1000:1000 /data /config
    dc ps                -> caddy (healthy)
    dc exec caddy id     -> uid=1000(caddy) gid=1000(caddy) groups=1000(caddy)
    curl.exe -k https://localhost/api/saude -> {"situacao": "ok"}
T4  dc exec caddy id     -> uid=0(root) gid=0(root)
```

## Testes de recusa da API por perfil (19/12/2026)

**Escopo.** A recontagem das lacunas de Segurança de `docs/resultados.md` (seção 5) mostrou requisitos cuja
restrição vinha de um mecanismo comum, sem teste próprio. Dois arquivos novos de xUnit, sem mudança no código do
sistema:
- `RF7_RF12_RF41_EscritaSoDaGestaoTests` (6 casos, RNFs 7.1, 7.2, 8.1, 8.2, 9.1, 12.1 e 41.1): Professor e Usuario
  recebem 403 ao cadastrar, editar e inativar pessoa, ao adicionar e remover parentesco e ao importar o CSV, e nada
  muda no banco. Antes de tentar, a conta lê a pessoa alvo (200), o que prova que o 403 vem do perfil.
- `RF27_RF37_ProfessorSemAtribuicaoTests` (6 casos, RNFs 27.1, 29.1, 30.1, 31.1, 32.1, 35.1, 36.1 e 37.1): o
  Professor sem atribuição na turma recebe 403 ao matricular, inativar matrícula, cadastrar e listar aulas, abrir e
  salvar a chamada e ler a frequência, o acompanhamento e o ranking de faltas. Na turma em que tem atribuição, a
  mesma conta recebe 200. Nas escritas, nada muda no banco.

**Validação automatizada (19/12/2026):**

- `dotnet build`: 0 avisos. `dotnet test`: **336 aprovados** (324 + 12).
- Prova reversa: sem o `[Authorize(Roles = ...)]` nas rotas de pessoas, parentescos e importação, os 6 casos do
  primeiro arquivo reprovam. Sem a recusa por falta de atribuição no guarda da turma, os 6 do segundo reprovam. Com o
  código restaurado, todos passam.

**Resultado.** A seção de Segurança de `docs/resultados.md` fica sem requisito sem teste próprio. Pelo critério da
seção 1, os casos de uso ficam com 24 Aprovados e 0 Parciais: os quatro Parciais (CSU03, CSU08, CSU17 e CSU18) já
tinham os testes que faltavam desde 07/12/2026. O `docs/resultados.md` será atualizado no fechamento.

## Ensaio local dos scripts de desempenho (19/12/2026)

**Escopo.** Ensaio do procedimento dos scripts de `deploy/desempenho/`, executado pelo autor contra a API local no
perfil `e2e` (banco `koinoniahub_e2e`). Não é medição: os tempos locais não valem como resultado. A medição que vale
é a do servidor, depois da publicação.

**Testes manuais, executados pelo autor em 19/12/2026:**

- **T1 ✔** Cenário simultâneo (`medir-simultaneo.mjs`): rodadas de 10 e 30 sessões, 3 ondas cada, 0 erros nas cinco
  operações.
- **T2 ✔** Limpeza com o `carga-limpeza-<marca>.sql` gerado: `DELETE 600`, `40`, `15`, `1`, `1`, `1` e `16`, e
  `COMMIT`.
- **T3 ✔** Segunda execução do mesmo SQL: recusada com "Turma de teste não encontrada", nada apagado.

**Prints (`docs/evidencias/`, 2 arquivos):**

- `Desempenho-carga-limpeza-1-apagou.png` (T2)
- `Desempenho-carga-limpeza-2-segunda-recusada.png` (T3)

## Publicação final no servidor e medição de desempenho (19/12/2026)

**Escopo.** Publicação, pelo autor, da versão `daabcb2` no servidor (VPS), com as imagens com `HEALTHCHECK` e o Caddy
sem root, seguida da medição do tempo de resposta com os dois scripts de `deploy/desempenho/`, da limpeza dos dados
gravados pela medição simultânea e de um reinício do servidor. Os horários são locais, da noite de 19/12. O servidor
registra em UTC, já em 20/12, e por isso o backup leva a data 20261220.

**Versão publicada.** `daabcb2`, com as suítes verdes em 19/12/2026: `dotnet test` 336, `npm run test` 481 (60
arquivos), `vue-tsc -b` limpo, `npm run build` ok e Playwright 32 (12 `chromium` + 20 `mobile`).

**Antes da publicação.** Commit `3c2542f` (15/11/2026), Docker 29.9.2, Caddy como `uid=0(root)`, 86 GB livres no
disco. Backup `koinoniahub-20261220-0058.dump` (64 KB).

**Testes manuais no servidor, executados pelo autor em 19/12/2026:**

- **T1 ✔** Volta atrás preparada: `docker tag` das imagens em uso antes do `git pull`.
- **T2 ✔** `git pull`: avanço direto de `3c2542f` para `daabcb2`, 72 commits, sem migration nova.
- **T3 ✔** `docker compose build --pull`: `app-api` e `app-caddy` construídas sobre as imagens base do dia.
- **T4 ✔** Troca de dono dos volumes do Caddy (seção "Uma vez: Caddy sem root" do `deploy/README.md`): `stop caddy`,
  `chown -R 1000:1000 /data /config` e `up -d`. A API ficou `healthy` em 6,6 s e o Caddy subiu.
- **T5 ✔** Conferência depois da publicação:
  - db, api e caddy `(healthy)`
  - `exec caddy id` → `uid=1000(caddy) gid=1000(caddy)`
  - `curl -sI https://koinoniahub.tech` → `HTTP/2 200` e `strict-transport-security: max-age=31536000; includeSubDomains`
  - `/api/saude` → `{"situacao": "ok"}`
  - log do Caddy sem `permission denied` e sem emissão de certificado novo: o certificado existente foi reaproveitado.
- **T6 ✔** Portas: o UFW libera OpenSSH, 80/tcp, 443/tcp e 443/udp, e só o Caddy publica porta.
- **T7 ✔** Dados preservados: as contagens das onze tabelas são iguais antes e depois da publicação (tabela abaixo), e
  nenhuma pessoa inativa tem matrícula ativa.
- **T8 ✔** Medição das operações uma a uma (`medir-desempenho.sh`), às 22:47:48, da máquina do autor em rede
  residencial: as 18 linhas com 10 medidas cada e nenhuma resposta diferente de 200 (resultado em
  `docs/resultados.md`, seção 9).
- **T9 ✔** Medição simultânea (`medir-simultaneo.mjs`), às 23:04:47: rodadas de 10 e 30 sessões, 3 ondas cada, 0
  erros nas cinco operações (resultado em `docs/resultados.md`, seção 9). Gravou a turma de teste "Teste de carga
  19/12/2026 23:04" (id 42), com 1 matéria, 16 pessoas, 16 vínculos, 40 aulas Em aberto e cerca de 600 presenças. Backup
  antes da medição.
- **T10 ✔** Limpeza no servidor com o `carga-limpeza-<marca>.sql` gerado: `BEGIN`, `DO`, `DELETE 600`, `40`, `15`,
  `1`, `1`, `1` e `16`, e `COMMIT`.
- **T11 ✔** Contagens depois da limpeza iguais às de antes da publicação.
- **T12 ✔** Reinício do servidor, para as atualizações de segurança pendentes: db, api e caddy voltaram sozinhos como
  `(healthy)` (`restart: unless-stopped` no `docker-compose.prod.yml`), o Caddy como `uid=1000` e o site com `HTTP/2 200`.

Contagens (T7 e T11), iguais nos três momentos: antes da publicação, depois dela e depois da limpeza.

| Tabela | Linhas |
| --- | --- |
| AceitesTermo | 58 |
| AlunosDepartamentos | 122 |
| Atribuicoes | 48 |
| Aulas | 69 |
| Departamentos | 41 |
| Igrejas | 19 |
| Materias | 41 |
| Parentescos | 8 |
| Pessoas | 230 |
| Presencas | 361 |
| Usuarios | 75 |

**Prints (`docs/evidencias/`, 7 arquivos):**

- `SEG-caddy-sem-root-vps-healthy-uid-1000.png` (T5: serviços `healthy` e Caddy como `uid=1000`)
- `SEG-portas-expostas-20261219.png` (T6: regras do UFW e portas publicadas)
- `Desempenho-leitura-vps-20261219.png` (T8)
- `Desempenho-simultaneo-vps-20261219.png` (T9)
- `Desempenho-carga-limpeza-vps-20261219.png` (T10)
- `Desempenho-contagens-depois-vps-20261219.png` (T11)
- `Confiabilidade-reinicio-vps-20261219.png` (T12)
