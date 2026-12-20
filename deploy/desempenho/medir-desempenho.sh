#!/usr/bin/env bash
# Medição do tempo de resposta da API em produção (RNFs de desempenho: "até 3 segundos em
# condições normais de uso", RNFs 2.4, 3.3, 6.3, 10.3, 20.3, 32.4, 34.2, 35.2, 36.2, 37.2 e
# 38.2). Roda de uma máquina cliente (Git Bash no Windows ou Linux) contra o sistema
# implantado. Não altera nada no servidor: só leituras, além do login e do logout, que não
# gravam no banco. Gravar a chamada (RF32) fica em medir-simultaneo.mjs, nesta pasta.
# Como rodar e o que cada linha mede: README.md, nesta pasta.
#
# Uso:
#   KH_EMAIL='conta.admin@teste' bash medir-desempenho.sh
#   (a senha é pedida sem eco; KH_SENHA no ambiente também é aceita)
#
# Opções por variável de ambiente:
#   KH_BASE    endereço do sistema          (padrão: https://koinoniahub.tech)
#   KH_N       requisições medidas por rota (padrão: 10)
#   KH_TURMA   nome da turma medida         (padrão: Adolescentes)
#   KH_INICIO / KH_FIM  período dos relatórios RF35 a RF37, AAAA-MM-DD (padrão: os últimos 90
#              dias até hoje, o mesmo período que a tela de Relatórios abre)
#   KH_DIA     dia do Resumo do dia (RF38), AAAA-MM-DD (padrão: o dia da aula mais recente da turma)
#   KH_ALUNO_EMAIL  conta de um aluno matriculado na turma, para a Minha frequência (RF6);
#              a senha é pedida sem eco (ou KH_ALUNO_SENHA). A mesma conta mede o Painel do aluno
#              (RF3). Sem ela, as duas linhas saem sem medida.
#   KH_PROF_EMAIL  conta de um professor, para o Painel do Professor (RF3); senha sem eco (ou
#              KH_PROF_SENHA). Sem ela, a linha sai sem medida.
#   KH_ORIGEM  Origin enviado no login e no logout (padrão: KH_BASE; só muda em teste local)
#   KH_INSEGURO=1  aceita certificado de desenvolvimento (só em teste local, nunca em produção)
#
# Para cada rota: uma requisição de aquecimento (fora da conta) e KH_N medidas com o
# time_total do curl (do início da conexão ao último byte). Sai a mediana e o máximo, em
# segundos, e quantas respostas não foram 200. A chamada medida (RF32) é a da aula mais recente
# da turma, e o histórico de presenças (RF34) é o do primeiro aluno da lista da turma. O login
# (RF2) abre uma sessão nova a cada medida, descartada em seguida. Os cookies das sessões ficam
# numa pasta temporária, apagada no fim. Nada deles é impresso, e a senha vai ao curl pela
# entrada padrão, sem aparecer na lista de processos.
#
# Até 18/12/2026 o "Painel de gestão" era medido como a soma das chamadas que a tela fazia
# (pessoas, turmas e as aulas de cada turma ativa). Desde o Painel da gestão novo, de 12/12/2026, a tela faz
# uma requisição só, GET /api/relatorios/ebd/painel-gestao, e é ela que este script mede.
#
# Os Painéis do Professor e do aluno não têm rota própria: a tela carrega em duas etapas, e
# cada etapa dispara as suas requisições juntas. Professor: turmas e minhas turmas, depois as
# aulas, a frequência e o acompanhamento de cada turma ativa, nos 90 dias até hoje. Aluno:
# minhas turmas, o próprio histórico de presenças e Meus Dados, depois a Minha frequência de
# cada turma ativa com matrícula. O tempo do painel é a requisição mais lenta da primeira etapa
# mais a mais lenta da segunda, pelo time_total de cada uma. As requisições de uma etapa saem
# de um só processo do curl (--parallel, com as conexões reaproveitadas, como no navegador), e
# não de vários processos abrindo conexões novas ao mesmo tempo.
#
# Falhas de conexão (servidor fora do ar, conexão recusada ou cortada, tempo esgotado) não
# interrompem a medição: entram na coluna "não 200" com código 000. Cada requisição tem no
# máximo 15 s para conectar e 30 s no total.

set -euo pipefail

BASE="${KH_BASE:-https://koinoniahub.tech}"
N="${KH_N:-10}"
TURMA="${KH_TURMA:-Adolescentes}"
# Janela padrão da tela: hoje menos 90 dias até hoje (PaginaRelatoriosEbd e Painel do Professor).
INICIO_90="$(date -d "-90 days" +%Y-%m-%d)"
HOJE="$(date +%Y-%m-%d)"
INICIO="${KH_INICIO:-$INICIO_90}"
FIM="${KH_FIM:-$HOJE}"
ORIGEM="${KH_ORIGEM:-$BASE}"
CURL=(curl -sS --connect-timeout 15 --max-time 30)
if [ "${KH_INSEGURO:-}" = "1" ]; then CURL+=(-k); fi

for cmd in curl grep sed awk sort date mktemp seq tr; do
  command -v "$cmd" >/dev/null || { echo "Falta o comando: $cmd" >&2; exit 1; }
done

EMAIL="${KH_EMAIL:-}"
if [ -z "$EMAIL" ]; then read -r -p "E-mail da conta admin de teste: " EMAIL; fi
SENHA="${KH_SENHA:-}"
if [ -z "$SENHA" ]; then read -r -s -p "Senha: " SENHA; echo; fi
ALUNO_EMAIL="${KH_ALUNO_EMAIL:-}"
ALUNO_SENHA="${KH_ALUNO_SENHA:-}"
if [ -n "$ALUNO_EMAIL" ] && [ -z "$ALUNO_SENHA" ]; then
  read -r -s -p "Senha da conta do aluno: " ALUNO_SENHA; echo
fi
PROF_EMAIL="${KH_PROF_EMAIL:-}"
PROF_SENHA="${KH_PROF_SENHA:-}"
if [ -n "$PROF_EMAIL" ] && [ -z "$PROF_SENHA" ]; then
  read -r -s -p "Senha da conta do professor: " PROF_SENHA; echo
fi

TMP="$(mktemp -d)"
COOKIES="$TMP/cookies"
COOKIES_ALUNO="$TMP/cookies-aluno"
COOKIES_PROF="$TMP/cookies-prof"
encerrar() {
  local jarra
  for jarra in "$COOKIES" "$COOKIES_ALUNO" "$COOKIES_PROF"; do
    [ -f "$jarra" ] || continue
    "${CURL[@]}" -o /dev/null -b "$jarra" -H "Origin: $ORIGEM" -X POST "$BASE/api/auth/logout" 2>/dev/null || true
  done
  rm -rf "$TMP"
}
trap encerrar EXIT

json_escape() { local s="$1"; s="${s//\\/\\\\}"; s="${s//\"/\\\"}"; printf '%s' "$s"; }
corpo_login() { printf '{"Email":"%s","Senha":"%s"}' "$(json_escape "$1")" "$(json_escape "$2")"; }

# A API pode devolver o JSON indentado: junta as linhas e tira os espaços entre os campos
# (sem mexer no conteúdo dos textos) antes de procurar.
normalizar() { tr -d '\r\n' | sed -E 's/"[[:space:]]*:[[:space:]]*/":/g; s/,[[:space:]]+"/,"/g; s/\{[[:space:]]+"/{"/g'; }

# Login: é uma escrita, então leva o Origin do próprio sistema (RNF 2.6). $1 e-mail, $2 senha,
# $3 arquivo de cookies, $4 rótulo da conta para as mensagens. Guarda em LOGIN_PESSOA o
# pessoaId da conta (o Painel do aluno pede o histórico da própria pessoa).
LOGIN_PESSOA=""
entrar() {
  local codigo
  codigo=$(corpo_login "$1" "$2" | "${CURL[@]}" -o "$TMP/login.json" -w "%{http_code}" -c "$3" \
    -H "Origin: $ORIGEM" -H "Content-Type: application/json" --data-binary @- \
    "$BASE/api/auth/login") || true
  if [ "$codigo" = "000" ] || [ -z "$codigo" ]; then
    echo "Não foi possível conectar ao servidor no login ($4). Tente de novo em instantes." >&2; exit 1
  fi
  if [ "$codigo" != "200" ]; then
    echo "Login recusado ($4, HTTP $codigo). Confira e-mail e senha." >&2; exit 1
  fi
  if normalizar < "$TMP/login.json" | grep -q '"termoPendente":true'; then
    echo "A conta ($4) ainda não aceitou o termo vigente: aceite pela tela antes de medir." >&2; exit 1
  fi
  LOGIN_PESSOA=$({ normalizar < "$TMP/login.json" | grep -o '"pessoaId":[0-9]*' || true; } | head -1 | sed 's/"pessoaId"://')
  rm -f "$TMP/login.json"
}

entrar "$EMAIL" "$SENHA" "$COOKIES" "conta de gestão"
ALUNO_PESSOA=""
if [ -n "$ALUNO_EMAIL" ]; then
  entrar "$ALUNO_EMAIL" "$ALUNO_SENHA" "$COOKIES_ALUNO" "conta do aluno"; ALUNO_PESSOA="$LOGIN_PESSOA"
fi
if [ -n "$PROF_EMAIL" ]; then entrar "$PROF_EMAIL" "$PROF_SENHA" "$COOKIES_PROF" "conta do professor"; fi

# Leitura de apoio: grava a resposta normalizada em $2. Falha de conexão encerra o script.
# $3: cookies (opcional; padrão, a conta de gestão).
buscar() {
  if ! "${CURL[@]}" -b "${3:-$COOKIES}" -o "$TMP/bruto.json" "$1"; then
    echo "Não foi possível buscar $1 (falha de conexão). Tente de novo em instantes." >&2; exit 1
  fi
  normalizar < "$TMP/bruto.json" > "$2"
}

# Turma medida: a API devolve cada turma na ordem id, nome.
buscar "$BASE/api/departamentos" "$TMP/turmas.json"
TURMA_ID=$({ grep -o "\"id\":[0-9]*,\"nome\":\"$TURMA\"" "$TMP/turmas.json" || true; } | head -1 | sed 's/"id":\([0-9]*\).*/\1/')
if [ -z "$TURMA_ID" ]; then
  echo "Turma \"$TURMA\" não encontrada para esta conta." >&2; exit 1
fi

# Aula mais recente da turma (a lista vem da mais nova para a mais antiga): id e dia local.
buscar "$BASE/api/aulas?departamentoId=$TURMA_ID" "$TMP/aulas.json"
AULA_ID=$({ grep -o '"id":[0-9]*,"data":"[^"]*"' "$TMP/aulas.json" || true; } | head -1 | sed 's/"id":\([0-9]*\).*/\1/')
AULA_DATA=$({ grep -o '"id":[0-9]*,"data":"[^"]*"' "$TMP/aulas.json" || true; } | head -1 | sed 's/.*"data":"\([^"]*\)"/\1/')
DIA="${KH_DIA:-}"
if [ -z "$DIA" ] && [ -n "$AULA_DATA" ]; then DIA=$(date -d "$AULA_DATA" +%Y-%m-%d); fi

# Primeiro aluno da lista da turma, para o histórico de presenças.
buscar "$BASE/api/departamentos/$TURMA_ID/alunos" "$TMP/alunos.json"
PESSOA_ID=$({ grep -o '"pessoaId":[0-9]*' "$TMP/alunos.json" || true; } | head -1 | sed 's/"pessoaId"://')

# Turmas ativas do professor, como o Painel do Professor as vê.
PROF_ATIVAS=""
if [ -n "$PROF_EMAIL" ]; then
  buscar "$BASE/api/departamentos" "$TMP/turmas-prof.json" "$COOKIES_PROF"
  PROF_ATIVAS=$({ grep -o '"id":[0-9]*,"nome":"[^"]*","tipo":"[^"]*","ativo":true' "$TMP/turmas-prof.json" || true; } | sed 's/"id":\([0-9]*\).*/\1/' | tr '\n' ' ')
fi

# Turmas do aluno com matrícula, como o Painel do aluno as vê: ativas e com "matriculado" ou
# vínculo "Aluno".
ALUNO_TURMAS=""
if [ -n "$ALUNO_EMAIL" ]; then
  buscar "$BASE/api/meus-dados/minhas-turmas" "$TMP/minhas-aluno.json" "$COOKIES_ALUNO"
  ALUNO_TURMAS=$(sed 's/},{/}\n{/g' "$TMP/minhas-aluno.json" | grep '"ativo":true' | grep -E '"matriculado":true|"vinculo":"Aluno"' \
    | grep -o '"departamentoId":[0-9]*' | sed 's/"departamentoId"://' | tr '\n' ' ' || true)
fi
rm -f "$TMP/bruto.json" "$TMP/turmas.json" "$TMP/aulas.json" "$TMP/alunos.json" "$TMP/turmas-prof.json" "$TMP/minhas-aluno.json"

# Uma medida: imprime "codigo tempo". Se a conexão falhar, o curl imprime código 000 e o
# tempo até a falha; o "|| true" impede que o set -e interrompa o script. $2: cookies (opcional).
medida() { "${CURL[@]}" -o /dev/null -b "${2:-$COOKIES}" -w "%{http_code} %{time_total}" "$1" || true; }

# Uma medida do login: sessão nova, guardada num arquivo próprio e descartada em seguida.
medida_login() {
  corpo_login "$EMAIL" "$SENHA" | "${CURL[@]}" -o /dev/null -c "$TMP/cookies-login" \
    -H "Origin: $ORIGEM" -H "Content-Type: application/json" --data-binary @- \
    -w "%{http_code} %{time_total}" "$BASE/api/auth/login" || true
  if [ -f "$TMP/cookies-login" ]; then
    "${CURL[@]}" -o /dev/null -b "$TMP/cookies-login" -H "Origin: $ORIGEM" -X POST "$BASE/api/auth/logout" 2>/dev/null || true
    rm -f "$TMP/cookies-login"
  fi
}

# Uma etapa de painel: as URLs juntas num só curl, com as conexões reaproveitadas. Imprime
# "codigo tempo" por requisição. $1: cookies; demais: URLs.
etapa() {
  local jarra="$1" u
  shift
  local args=()
  for u in "$@"; do args+=(-o /dev/null "$u"); done
  [ "${#args[@]}" -gt 0 ] || return 0
  "${CURL[@]}" -b "$jarra" --parallel --parallel-immediate --parallel-max 6 \
    -w "%{http_code} %{time_total}\n" "${args[@]}" || true
}

# Junta as etapas: lê "etapa codigo tempo" e imprime "codigo tempo" do painel (o primeiro
# código diferente de 200, se houver, e a soma da mais lenta de cada etapa).
somar_etapas() {
  # "+ 0" porque no Windows o curl termina a linha com \r, e sem ela a comparação seria de texto.
  awk '{ t = $3 + 0; if ($2 != "200" && c == "") c = $2; if (t > m[$1]) m[$1] = t }
       END { printf "%s %.6f", (c == "" ? "200" : c), m[1] + m[2] }'
}

painel_professor() {
  local id urls=()
  for id in $PROF_ATIVAS; do
    urls+=("$BASE/api/aulas?departamentoId=$id"
      "$BASE/api/relatorios/ebd/frequencia-turma?departamentoId=$id&dataInicio=$INICIO_90&dataFim=$HOJE"
      "$BASE/api/relatorios/ebd/acompanhamento?departamentoId=$id&dataInicio=$INICIO_90&dataFim=$HOJE")
  done
  {
    etapa "$COOKIES_PROF" "$BASE/api/departamentos" "$BASE/api/meus-dados/minhas-turmas" | sed 's/^/1 /'
    etapa "$COOKIES_PROF" "${urls[@]}" | sed 's/^/2 /'
  } | somar_etapas
}

painel_aluno() {
  local id urls=()
  for id in $ALUNO_TURMAS; do urls+=("$BASE/api/relatorios/ebd/minha-frequencia?departamentoId=$id"); done
  {
    etapa "$COOKIES_ALUNO" "$BASE/api/meus-dados/minhas-turmas" "$BASE/api/pessoas/$ALUNO_PESSOA/presencas" \
      "$BASE/api/meus-dados" | sed 's/^/1 /'
    etapa "$COOKIES_ALUNO" "${urls[@]}" | sed 's/^/2 /'
  } | somar_etapas
}

linha() { printf "| %-4s | %-52s | %2s | %11s | %10s | %7s |\n" "$@"; }

resumo() { # $1 RF, $2 rótulo; lê linhas "codigo tempo" do stdin
  sort -k2 -g | awk -v rf="$1" -v rotulo="$2" '
    { t[NR] = $2; if ($1 != "200") erros++ }
    END {
      n = NR
      med = (n % 2) ? t[(n + 1) / 2] : (t[n / 2] + t[n / 2 + 1]) / 2
      printf "| %-4s | %-52s | %2d | %11.3f | %10.3f | %7d |\n", rf, rotulo, n, med, t[n], erros + 0
    }'
}

sem_medida() { linha "$1" "$2" "-" "sem medida" "-" "-"; SEM_MEDIDA+=("$1: $3"); }
SEM_MEDIDA=()

# RF | rótulo | URL | cookies (vazio = conta de gestão). URL vazia = sem medida, com o motivo.
PERIODO="dataInicio=$INICIO&dataFim=$FIM"
rotas=(
  "RF3|GET painel-gestao (Painel da gestão)|$BASE/api/relatorios/ebd/painel-gestao|"
  "RF10|GET /api/pessoas|$BASE/api/pessoas|"
  "RF20|GET /api/departamentos (lista de turmas)|$BASE/api/departamentos|"
  "RF20|GET /api/departamentos/{id} (turma $TURMA)|$BASE/api/departamentos/$TURMA_ID|"
  "RF20|GET aulas da turma (aba Aulas)|$BASE/api/aulas?departamentoId=$TURMA_ID|"
  "RF20|GET alunos da turma (aba Alunos)|$BASE/api/departamentos/$TURMA_ID/alunos|"
  "RF20|GET matérias da turma (aba Matérias)|$BASE/api/materias?departamentoId=$TURMA_ID|"
  "RF20|GET atribuições da turma (aba Atribuições)|$BASE/api/atribuicoes/departamento/$TURMA_ID|"
)
if [ -n "$AULA_ID" ]; then
  rotas+=("RF32|GET chamada da aula mais recente (abrir)|$BASE/api/aulas/$AULA_ID/chamada|")
else
  rotas+=("RF32|GET chamada da aula mais recente (abrir)||a turma não tem aula")
fi
if [ -n "$PESSOA_ID" ]; then
  rotas+=("RF34|GET presenças do primeiro aluno da turma|$BASE/api/pessoas/$PESSOA_ID/presencas|")
else
  rotas+=("RF34|GET presenças do primeiro aluno da turma||a turma não tem aluno")
fi
rotas+=(
  "RF35|GET frequência da turma (período acima)|$BASE/api/relatorios/ebd/frequencia-turma?departamentoId=$TURMA_ID&$PERIODO|"
  "RF36|GET acompanhamento (período acima)|$BASE/api/relatorios/ebd/acompanhamento?departamentoId=$TURMA_ID&$PERIODO|"
  "RF37|GET ranking de faltas (período acima)|$BASE/api/relatorios/ebd/ranking-faltas?departamentoId=$TURMA_ID&$PERIODO|"
)
if [ -n "$DIA" ]; then
  rotas+=("RF38|GET resumo do dia ($DIA)|$BASE/api/relatorios/ebd/resumo-dia?data=$DIA|")
else
  rotas+=("RF38|GET resumo do dia||a turma não tem aula e KH_DIA não foi informado")
fi
if [ -n "$ALUNO_EMAIL" ]; then
  rotas+=("RF6|GET minha frequência (conta do aluno)|$BASE/api/relatorios/ebd/minha-frequencia?departamentoId=$TURMA_ID|$COOKIES_ALUNO")
else
  rotas+=("RF6|GET minha frequência (conta do aluno)||KH_ALUNO_EMAIL não informado")
fi

echo "Medição de desempenho: $BASE"
echo "Data e hora: $(date '+%d/%m/%Y %H:%M:%S %Z') | cliente: $(uname -s) | $N medidas por rota, após 1 de aquecimento"
echo "Turma: $TURMA (id $TURMA_ID) | período dos relatórios: $INICIO a $FIM | aula da chamada: ${AULA_ID:-nenhuma} | dia do resumo: ${DIA:-nenhum}"
echo "Painel do Professor: $(echo $PROF_ATIVAS | wc -w | tr -d ' ') turmas ativas | Painel do aluno: $(echo $ALUNO_TURMAS | wc -w | tr -d ' ') turmas com matrícula"
echo
linha "RF" "Rota" "n" "mediana (s)" "máximo (s)" "não 200"
linha "----" "----------------------------------------------------" "--" "-----------" "----------" "-------"

medida_login >/dev/null   # aquecimento
for _ in $(seq 1 "$N"); do medida_login; echo; done | resumo "RF2" "POST /api/auth/login (sessão nova a cada medida)"

for item in "${rotas[@]}"; do
  IFS='|' read -r rf rotulo url extra <<< "$item"
  if [ -z "$url" ]; then sem_medida "$rf" "$rotulo" "$extra"; continue; fi
  medida "$url" "$extra" >/dev/null   # aquecimento
  for _ in $(seq 1 "$N"); do medida "$url" "$extra"; echo; done | resumo "$rf" "$rotulo"
done

if [ -n "$PROF_EMAIL" ]; then
  painel_professor >/dev/null   # aquecimento
  for _ in $(seq 1 "$N"); do painel_professor; echo; done | resumo "RF3" "Painel do Professor (carga da tela)"
else
  sem_medida "RF3" "Painel do Professor (carga da tela)" "KH_PROF_EMAIL não informado"
fi
if [ -n "$ALUNO_EMAIL" ]; then
  painel_aluno >/dev/null   # aquecimento
  for _ in $(seq 1 "$N"); do painel_aluno; echo; done | resumo "RF3" "Painel do aluno (carga da tela)"
else
  sem_medida "RF3" "Painel do aluno (carga da tela)" "KH_ALUNO_EMAIL não informado"
fi
unset SENHA ALUNO_SENHA PROF_SENHA

echo
if [ "${#SEM_MEDIDA[@]}" -gt 0 ]; then
  echo "Sem medida:"
  for motivo in "${SEM_MEDIDA[@]}"; do echo "  $motivo"; done
  echo
fi
echo "Limite das RNFs de desempenho: 3 s por operação, em condições normais de uso."
