# shrink · backend

Node 22 + TypeScript + Hono + Zod + SQLite (better-sqlite3) + Drizzle. Os contratos (tipos, Zod, JSON Schema e fixtures) ficam em [`packages/contracts`](../packages/contracts). A spec está em [`docs/specs/`](../docs/specs/README.md).

> O backend **nunca** recebe nem guarda o `sessionKey` do Claude. `POST /v1/uso/:provedor` e `POST /v1/device/status` são estritos (`.strict()` em todos os níveis), e um corpo com `sessionKey` recebe 400.

## Rodar em dev

```bash
npm install                      # na raiz do monorepo
cp backend/.env.example backend/.env   # ajuste ALLOWED_EMAILS
npm run dev                      # http://localhost:3000
npm test                         # contratos + backend (vitest)
```

Sem `RESEND_API_KEY`, o código de login sai no log do servidor (`[auth] código de login para …`).

## CLI

```bash
npm run cli -- login-code voce@exemplo.com         # gera um código de login sem mandar e-mail
npm run cli -- token voce@exemplo.com              # accessToken de 15 min, para usar com curl
npm run cli -- codigo-pareamento voce@exemplo.com  # código de 10 min para o claim do painel
npm run cli -- token-dispositivo voce@exemplo.com a4cf12abcdef  # pareia direto e imprime o deviceToken (secrets.h, Fase 4)
```

## Painel simulado

Faz o que o ESP32 faria: claim, `GET /v1/device/screens` com `If-None-Match` (duas vezes, e a segunda tem que dar 304) e `POST /v1/device/status`. Ele guarda o token, o ETag e o último JSON em `backend/out/`, que fica fora do git.

```bash
TOKEN=$(npm run -s cli -- token voce@exemplo.com)
curl -X POST localhost:3000/v1/tarefas -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' -d '{"texto":"Comprar filamento","prazo":"2026-12-02"}'
npm run painel-simulado -- --codigo "$(npm run -s cli -- codigo-pareamento voce@exemplo.com)"
npm run painel-simulado          # próximas vezes: usa o token salvo e recebe 304 se nada mudou
```

Opções: `--url`, `--hwid`, `--out`, `--fw`.

## Docker (local ou VPS)

```bash
cd backend
cp .env.example .env     # JWT_SECRET (openssl rand -hex 32) e ALLOWED_EMAILS são obrigatórios
docker compose up -d --build
curl -k https://localhost/health
docker compose exec backend node --import tsx scripts/cli.ts login-code voce@exemplo.com
```

- O SQLite fica no volume `dados` (`/data/shrink.db`). O backup diário vai para `/data/backups`, com os 7 últimos guardados.
- O Caddy usa `DOMINIO`. Sem ele, serve `localhost` com o certificado interno. No VPS, `DOMINIO=api.seu-dominio.com` no `.env`, e o certificado do Let's Encrypt sai automático.
- **Atrás de proxy TLS (Zscaler):** o container não confia no CA do proxy. Use o override só na máquina local:
  `docker compose -f docker-compose.yml -f docker-compose.ca-extra.yml up -d --build`

## Migrations

O schema está em `src/db/schema.ts`. Depois de mudar o schema, rode `npm run db:generate -w backend` para gerar o SQL em `drizzle/`. As migrations são aplicadas sozinhas quando o servidor abre o banco.

## Estrutura

```
src/
  app.ts            criarApp(deps): db, relógio, mailer e clima injetados (os testes usam :memory:)
  auth/             código por e-mail, JWT de 15 min, refresh rotativo com detecção de reuso
  tarefas/  configuracoes/  dispositivos/  usage/
  device/           /v1/device/claim | screens | status (token do dispositivo)
  screens/          monta o JSON das telas, ETag, prazos pt-BR, IANA → POSIX
  weather/          Open-Meteo + cache (30 min, vencido servível por 24 h), wmo.ts
  mail/             Mailer (log | Resend)
  manutencao.ts     backup diário + limpeza do soft delete (30 dias)
```
