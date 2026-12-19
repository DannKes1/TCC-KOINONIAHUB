# Medição de desempenho

Dois scripts medem o tempo de resposta do sistema implantado, para as RNFs "até 3 segundos em condições normais de
uso" (2.4, 3.3, 6.3, 10.3, 20.3, 32.4, 34.2, 35.2, 36.2, 37.2 e 38.2). Rodam na máquina de quem mede, não no
servidor, e o tempo medido inclui a rede entre as duas.

| Script | O que mede | Grava dados? |
|---|---|---|
| `medir-desempenho.sh` | cada operação sozinha, uma requisição por vez | não |
| `medir-simultaneo.mjs` | 10 e 30 sessões ao mesmo tempo abrindo e salvando a chamada e lendo relatórios | **sim**, numa turma de teste própria |

As contas e as senhas entram por variável de ambiente ou são pedidas sem eco. Nada delas é impresso, e os cookies
das sessões não ficam gravados.

## `medir-desempenho.sh`: operações uma a uma

Git Bash no Windows ou Linux, com `curl`. Só leituras, além do login e do logout, que não gravam no banco.

```bash
cd deploy/desempenho
KH_EMAIL='conta.admin@...' KH_PROF_EMAIL='conta.professor@...' KH_ALUNO_EMAIL='conta.aluno@...' bash medir-desempenho.sh
```

As senhas são pedidas sem eco (ou `KH_SENHA`, `KH_PROF_SENHA` e `KH_ALUNO_SENHA` no ambiente). Sem a conta do
professor ou a do aluno, as linhas que dependem dela saem como "sem medida", com o motivo no fim.

| RF | Linha |
|---|---|
| RF2 | login, com uma sessão nova a cada medida, descartada em seguida |
| RF3 | Painel da gestão (`GET /api/relatorios/ebd/painel-gestao`) |
| RF3 | Painel do Professor e Painel do aluno, como a tela carrega (abaixo) |
| RF6 | Minha frequência, com a conta do aluno |
| RF10 | lista de pessoas |
| RF20 | lista de turmas, a turma, e as abas Aulas, Alunos, Matérias e Atribuições |
| RF32 | abrir a chamada da aula mais recente da turma |
| RF34 | presenças do primeiro aluno da turma |
| RF35, RF36, RF37 | frequência, acompanhamento e ranking de faltas da turma, no período |
| RF38 | resumo do dia da aula mais recente da turma |

Para cada linha, uma requisição de aquecimento (fora da conta) e `KH_N` medidas. Sai a mediana, o máximo e quantas
respostas não foram 200 (falha de conexão entra como código 000).

Os Painéis do Professor e do aluno não têm rota própria: a tela carrega em duas etapas, e cada etapa dispara as suas
requisições juntas. O tempo do painel é a requisição mais lenta da primeira etapa mais a mais lenta da segunda.
- Professor: turmas e minhas turmas, depois as aulas, a frequência e o acompanhamento de cada turma ativa, nos 90
  dias até hoje.
- Aluno: minhas turmas, o próprio histórico de presenças e Meus Dados, depois a Minha frequência de cada turma ativa
  com matrícula.

As requisições de uma etapa saem de um só processo do `curl` (`--parallel`), com as conexões reaproveitadas, como no
navegador.

| Variável | Padrão | Uso |
|---|---|---|
| `KH_BASE` | `https://koinoniahub.tech` | endereço do sistema |
| `KH_N` | `10` | medidas por linha |
| `KH_TURMA` | `Adolescentes` | turma medida |
| `KH_INICIO`, `KH_FIM` | os últimos 90 dias até hoje | período dos relatórios RF35 a RF37 (o mesmo que a tela abre) |
| `KH_DIA` | o dia da aula mais recente da turma | dia do resumo (RF38) |
| `KH_ORIGEM` | `KH_BASE` | Origin do login e do logout, só em teste local |
| `KH_INSEGURO` | (vazio) | `1` aceita certificado de desenvolvimento, só em teste local |

## `medir-simultaneo.mjs`: cenário simultâneo

Node 18 ou mais novo, sem instalar nada. **Grava dados no sistema em que roda**: ler "O que é gravado" e "Como
remover" antes de rodar no servidor, e rodar fora do horário de uso da igreja.

```bash
cd deploy/desempenho
KH_EMAIL='conta.admin@...' node medir-simultaneo.mjs
```

A senha é pedida sem eco (ou `KH_SENHA`). O arquivo de limpeza `carga-limpeza-<marca>.sql` sai na pasta de onde o
script roda (o `.gitignore` do repositório o deixa fora do git).

### O que é medido

Cada rodada tem S sessões (padrão: 10 e depois 30). Antes do tempo contar, cada sessão faz o próprio login com a
conta de gestão informada e recebe a sua aula. Numa onda, as S sessões começam juntas, e cada uma faz, em sequência:

| Operação | Requisição |
|---|---|
| Abrir a chamada (RF32) | `GET /api/aulas/{id}/chamada` |
| Salvar a chamada (RF32) | `POST /api/aulas/{id}/presencas`, com todos os alunos da turma de teste |
| Frequência da turma (RF35) | `GET /api/relatorios/ebd/frequencia-turma`, turma real, últimos 90 dias |
| Acompanhamento (RF36) | `GET /api/relatorios/ebd/acompanhamento`, turma real, últimos 90 dias |
| Ranking de faltas (RF37) | `GET /api/relatorios/ebd/ranking-faltas`, turma real, últimos 90 dias |

São 3 ondas por rodada (padrão). A primeira grava as presenças, e as seguintes alteram as mesmas, como um professor
que corrige a chamada. Com 10 sessões saem 30 medidas por operação, e com 30 sessões, 90. Sai, por operação, a
mediana, o p95, o máximo e os erros, e a duração de cada onda.

- **Tempo:** do envio da requisição ao último byte da resposta.
- **Erro:** resposta fora de 2xx ou falha de conexão. Cada requisição tem até 30 s.
- **p95:** pelo posto mais próximo, o valor na posição ceil(0,95 × n) da lista ordenada.
- **Duração de cada onda:** do início da onda até a última resposta de todas as sessões.

Limites da medida:
- Todas as sessões usam a mesma conta de gestão. O caminho de autorização do Professor (atribuição na turma) não
  entra.
- O login das sessões não entra na conta. O login tem linha própria em `medir-desempenho.sh`.
- Os relatórios lidos são os da turma real (`KH_TURMA`). As gravações vão só para a turma de teste.

| Variável | Padrão | Uso |
|---|---|---|
| `KH_BASE` | `https://koinoniahub.tech` | endereço do sistema |
| `KH_SESSOES` | `10,30` | rodadas, em sessões simultâneas |
| `KH_REPETICOES` | `3` | ondas por rodada |
| `KH_ALUNOS` | `15` | alunos da turma de teste |
| `KH_TURMA` | `Adolescentes` | turma real dos relatórios lidos |
| `KH_ORIGEM` | `KH_BASE` | Origin das escritas, só em teste local |
| `KH_INSEGURO` | (vazio) | `1` aceita certificado de desenvolvimento, só em teste local |

### O que é gravado

Tudo leva a marca da execução, no formato `AAAAMMDD-HHMM` (por exemplo, `20261219-0018`):

| Dado | Quantidade (padrão) | Nome |
|---|---|---|
| Turma | 1 | `Teste de carga DD/MM/AAAA HH:MM`, ativa, tipo EBD |
| Matéria | 1 | `Teste de carga` |
| Pessoas | 16 (1 professor e 15 alunos) | `Professor teste de carga <marca>` e `Aluno NN teste de carga <marca>` |
| Atribuição | 1 | o professor criado, como Professor da turma de teste |
| Matrículas | 15 | os alunos criados, na turma de teste |
| Aulas | 40 (10 + 30, uma por sessão) | Em aberto, com a data e a hora da execução |
| Presenças | 600 (40 aulas × 15 alunos) | alteradas nas ondas seguintes, sem criar novas |

Nada é gravado em turma real, e nenhuma conta de acesso é criada. Enquanto os dados existem, a turma de teste
aparece na lista de turmas, no Painel da gestão (com as aulas Em aberto, que a partir do dia seguinte contam como
pendentes de fechamento) e no Resumo do dia, e as pessoas aparecem em Pessoas. Os relatórios das turmas reais não
mudam.

Saída esperada: duas tabelas (10 e 30 sessões) com as cinco operações, a duração de cada onda, o limite de 3 s e a
linha "Gravado: ..." com as quantidades e o caminho do SQL de limpeza. Se a execução parar no meio, por erro ou
Ctrl+C, o SQL já tem o que foi gravado até ali.

### Como remover

A API não apaga presença nem aula com presença (regra das aulas, RF45), então a remoção completa é por SQL. O
arquivo `carga-limpeza-<marca>.sql` traz os ids exatos da execução e roda numa transação só:
- confere se a turma de teste existe com aquele id e aquele nome, e se não existir não apaga nada
- apaga, nesta ordem, as presenças das aulas da turma de teste, as aulas, as matrículas, a atribuição, a matéria,
  a turma e as pessoas criadas (pelo id e pelo nome com a marca).

No servidor:

```bash
cd /opt/koinoniahub/app
deploy/backup.sh                       # cópia do banco antes
# copiar o arquivo da máquina de quem mediu para o servidor (scp) e então:
docker compose -f docker-compose.prod.yml exec -T db \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1' < carga-limpeza-<marca>.sql
```

Esperado: `BEGIN`, `DO`, sete `DELETE` com as quantidades da tabela acima (600, 40, 15, 1, 1, 1, 16 no padrão) e
`COMMIT`. Rodar de novo o mesmo arquivo é recusado com "Turma de teste não encontrada", sem apagar nada.

Conferência pela tela: a turma "Teste de carga ..." some de Turmas (filtro Todas), e as pessoas com "teste de
carga" somem de Pessoas (filtro Todas).

## Ensaio local (19/12/2026)

Os dois scripts rodaram contra a API local no perfil `e2e` (banco `koinoniahub_e2e`):
- `medir-desempenho.sh`: as 18 linhas com 200, com as contas de gestão, de professor e de aluno.
- `medir-simultaneo.mjs`, com 2 ondas: as duas rodadas sem erro. A limpeza apagou 600 presenças, 40 aulas, 15
  matrículas, 1 atribuição, 1 matéria, 1 turma e 16 pessoas, e o total de pessoas do banco caiu exatamente 16. A
  segunda execução do mesmo arquivo foi recusada.

Os tempos do ensaio local não valem como medida do servidor.
