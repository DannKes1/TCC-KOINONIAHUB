# Front (implantação, Entrega F): npm ci + npm run build (vue-tsc e vite) no Node e o
# estático servido pelo Caddy, que também faz o proxy de /api (deploy/Caddyfile, montado
# pelo docker-compose.prod.yml). Sem VITE_API_BASE_URL no build, clienteHttp.ts fica sem
# baseURL e as chamadas a /api vão para a mesma origem do site.
FROM node:22-bookworm-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . ./
RUN npm run build

FROM caddy:2
COPY --from=build /src/dist /srv
# Sem root (18/12/2026): a imagem oficial roda como root e não traz outro usuário. O usuário
# caddy tem UID e GID fixos (1000) para a troca de dono dos volumes ser sempre o mesmo comando
# (deploy/README.md). As portas 80 e 443 abrem sem root porque o Docker libera as portas
# baixas dentro do contêiner (net.ipv4.ip_unprivileged_port_start=0, padrão desde o Docker 20.10).
# O chown abaixo vale para volume novo, que recebe o conteúdo e o dono da imagem; volume já
# criado como root precisa da troca de dono uma vez.
RUN addgroup -S -g 1000 caddy \
    && adduser -S -D -H -u 1000 -G caddy -s /sbin/nologin caddy \
    && chown -R caddy:caddy /data /config
# Pacotes do Alpine atualizados no build (18/12/2026): a caddy:2 publicada traz busybox, OpenSSL e
# zlib com correções já lançadas, e o Trivy apontava 43 falhas no sistema, todas com versão corrigida.
# Com a atualização, 0. Cada publicação com build --pull pega a base e os pacotes do dia.
RUN apk upgrade --no-cache
USER caddy
# Saúde (18/12/2026): a API de administração do Caddy responde dentro do contêiner
# (127.0.0.1:2019), sem depender do domínio, do DNS nem do certificado. O wget vem na imagem.
# Endereço IPv4 de propósito: "localhost" resolve primeiro para ::1, onde a administração não escuta.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:2019/config/ || exit 1
