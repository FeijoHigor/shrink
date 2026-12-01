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

## Limites de requisição

Os contadores ficam em memória (janela deslizante, `src/util/limite.ts`) e zeram quando o processo reinicia. Quem passa do limite recebe `429 {"erro":{"codigo":"LIMITE_REQUISICOES"}}`.

| Rota | Limite |
|---|---|
| `POST /v1/auth/codigo` | 5 por e-mail a cada 15 min e 20 por IP por hora. O limite por e-mail conta antes de consultar `ALLOWED_EMAILS`, então e-mail permitido e e-mail desconhecido recebem a mesma resposta, inclusive o 429. |
| `POST /v1/auth/verificar` | 20 por IP a cada 15 min, com qualquer corpo. Cada código continua aceitando até 5 tentativas. |
| `POST /v1/device/claim` | 10 por IP por hora. |

O IP vem do socket. Só com `TRUST_PROXY=1` (atrás do Caddy) ele vem do primeiro valor de `X-Forwarded-For`. Sem essa variável, o header é ignorado. O `docker-compose.yml` já põe `TRUST_PROXY=1` e não publica a porta 3000. Se você rodar o backend atrás de outro proxy sem essa variável, todos os clientes caem no IP do proxy e passam a dividir os mesmos limites.

## Cliente da API (app)

`GET /v1/eu` devolve `{id, email}` do usuário logado. O app chama essa rota no boot para validar a sessão.

O cliente tipado fica em [`packages/contracts/src/cliente.ts`](../packages/contracts/src/cliente.ts) e é exportado por `@shrink/contracts`. Ele usa só `fetch` e não depende de Node, então roda no Expo. Os tipos de entrada e saída vêm dos schemas Zod. As respostas de sucesso não são validadas em runtime, para que um campo novo no backend não quebre um app antigo.

```ts
import { criarCliente, FalhaApi } from "@shrink/contracts";

const api = criarCliente({
  baseUrl: "https://api.seu-dominio.com/v1",   // com o /v1
  accessToken: () => sessao.accessToken,        // lido a cada requisição
  renovar: async () => {                        // roda sozinho num 401 TOKEN_INVALIDO
    if (!sessao.refreshToken) return null;      // null: o 401 original chega a quem chamou
    const t = await api.auth.renovar(sessao.refreshToken);
    await salvarSessao(t);                      // accessToken() precisa passar a devolver o novo
    return t.accessToken;
  },
  // fetch: opcional; o padrão é o fetch global
});

await api.auth.pedirCodigo("voce@exemplo.com");
const t = await api.auth.verificar({ email: "voce@exemplo.com", codigo: "123456" });
const eu = await api.eu();
const tarefas = await api.tarefas.listar({ incluirFeitas: true });

try {
  await api.tarefas.editar(id, { feita: true });
} catch (e) {
  if (e instanceof FalhaApi) console.warn(e.status, e.codigo, e.mensagem);
}
```

- **Métodos:** `auth.{pedirCodigo, verificar, renovar, sair}`, `eu()`, `configuracoes.{obter, definirLocal}`, `tarefas.{listar, criar, editar, apagar, ordenar}`, `dispositivos.{gerarCodigo, listar, obter, editar, remover}`, `provedores.{listar, editar}` e `uso.enviar(snapshot)`. As rotas `/device/*` são do firmware e ficam de fora.
- **Renovação:** só um 401 com `TOKEN_INVALIDO` numa rota autenticada dispara `renovar()`. Chamadas simultâneas esperam **uma única** renovação em voo, e isso importa: duas renovações com o mesmo refresh seriam vistas como reuso e derrubariam a sessão. Cada chamada tenta de novo no máximo uma vez. Se outra chamada já renovou, ela usa o token novo de `accessToken()` sem renovar de novo. `NAO_AUTENTICADO` e as rotas `/auth/*` nunca renovam.
- **Erros:** tudo chega como `FalhaApi {status, codigo, mensagem}`. O `codigo` vem de `{erro:{codigo,mensagem}}`, ou é `ERRO_HTTP` quando o corpo não está nesse formato (por exemplo, o 502 em HTML de um proxy), ou `REDE` com `status: 0` quando nem chegou resposta. Se `renovar()` lançar um erro (por exemplo, `REFRESH_INVALIDO` depois de "Sair" em outro aparelho), esse é o erro que chega. Nesse caso, mande o usuário para o login.
- **Testes:** `backend/test/cliente.test.ts` roda o cliente contra `criarApp()`, passando `(url, init) => app.request(url, init)` como `fetch`.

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
  auth/             código por e-mail, JWT de 15 min, refresh rotativo com detecção de reuso, limites por e-mail/IP
  tarefas/  configuracoes/  dispositivos/  usage/
  device/           /v1/device/claim | screens | status (token do dispositivo)
  screens/          monta o JSON das telas, ETag, prazos pt-BR, IANA → POSIX
  weather/          Open-Meteo + cache (30 min, vencido servível por 24 h), wmo.ts
  mail/             Mailer (log | Resend)
  util/limite.ts    LimiteTaxa (janela deslizante em memória) e ipDe (TRUST_PROXY)
  manutencao.ts     backup diário + limpeza do soft delete (30 dias)
```
