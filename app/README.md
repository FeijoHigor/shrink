# shrink · app

App Android em Expo (SDK 58, dev build) com Expo Router e TanStack Query. Cobre a **Fase 5** do [roadmap](../docs/specs/07-roadmap.md): login por e-mail + código, tarefas, localização e status do painel (APP-1, APP-5, APP-6, APP-7). Toda chamada ao backend passa pelo cliente tipado de [`@shrink/contracts`](../packages/contracts/src/cliente.ts).

O app **não** guarda nem manda o cookie do Claude para o backend. Bluetooth (adicionar painel, Wi-Fi) e a WebView do Claude são da Fase 6. Na tela Início, os botões "Conectar Claude" e "Reconectar" só mostram um aviso por enquanto.

## Rodar

Pré-requisitos: Node 22, `npm install` na raiz do monorepo e o backend rodando (`npm run dev` na raiz, veja [`backend/README.md`](../backend/README.md)). Use o `npm run dev`, não o `docker compose`: o compose não publica a porta 3000, e o celular não confia no certificado interno do Caddy.

### Android (dev build)

Precisa do Android SDK e de um JDK 17+ (o do Android Studio serve: `export JAVA_HOME=/opt/android-studio/jbr`).

```bash
cd app
npx expo run:android            # gera android/, compila o dev build e instala no emulador/celular
npm start                       # nas próximas vezes: só o Metro, o dev build já instalado conecta nele
```

A URL da API vem de `EXPO_PUBLIC_API_URL` (com o `/v1`) e é lida quando o Metro sobe. Sem ela:

| Onde | URL padrão | O que fazer |
|---|---|---|
| Emulador Android | `http://10.0.2.2:3000/v1` | Nada: `10.0.2.2` é o PC visto do emulador |
| Celular no USB | — | `adb reverse tcp:3000 tcp:3000` e `EXPO_PUBLIC_API_URL=http://localhost:3000/v1 npm start` |
| Celular no Wi-Fi | — | `EXPO_PUBLIC_API_URL=http://<ip-do-pc>:3000/v1 npm start` |
| VPS | — | `EXPO_PUBLIC_API_URL=https://api.seu-dominio.com/v1` |

O Android bloqueia HTTP sem TLS em builds de release. O dev build aceita, então `http://` só serve para desenvolvimento.

### Navegador (só para mexer na interface)

O backend não manda CORS, porque o app nativo não precisa. Para abrir o app no navegador, suba antes um proxy local que acrescenta os headers:

```bash
node app/scripts/proxy-cors.mjs                                   # :3001 → :3000
EXPO_PUBLIC_API_URL=http://localhost:3001/v1 npm run web -w @shrink/app   # http://localhost:8081
```

No navegador a sessão fica no `localStorage`, que não é seguro. Use só com o backend de dev.

## Entrar

1. Ponha o seu e-mail em `ALLOWED_EMAILS` no `backend/.env`.
2. No app, digite o e-mail. Sem `RESEND_API_KEY`, o código sai no log do backend (`[auth] código de login para …`), ou gere um com `npm run cli -- login-code voce@exemplo.com`.
3. Para ver um painel na tela Início sem a placa, pareie o painel simulado com a mesma conta:

```bash
npm run painel-simulado -- --codigo "$(npm run -s cli -- codigo-pareamento voce@exemplo.com)"
npm run painel-simulado        # depois de mudar algo no app: telas novas (ETag novo) ou 304
```

## Como funciona

- **Sessão** ([`src/sessao/nucleo.ts`](src/sessao/nucleo.ts)): o access token (15 min) fica só em memória. O refresh token e o usuário ficam no `expo-secure-store` ([`armazenamento.ts`](src/sessao/armazenamento.ts)). No boot, o app renova com o refresh guardado. Sem rede, entra com o usuário guardado e tenta de novo na próxima chamada.
  - Toda renovação passa por **uma única promessa em voo**: a do boot, a de `garantirAcesso()` e a que o cliente dispara num `401 TOKEN_INVALIDO`. O backend trata duas renovações com o mesmo refresh como reuso e derruba a sessão. Por isso o boot é idempotente: o StrictMode monta duas vezes e mesmo assim só sai uma renovação.
  - O refresh novo é gravado antes de a renovação terminar. `REFRESH_INVALIDO` limpa o celular e volta ao login com "Sua sessão expirou".
  - "Sair" chama `/auth/sair` e limpa o celular mesmo sem rede.
- **Erros** ([`src/erros.ts`](src/erros.ts)): `FalhaApi` vira texto. `429 LIMITE_REQUISICOES` vira "Muitas tentativas. Espere alguns minutos". `CODIGO_INVALIDO`, `REDE` e 5xx também têm mensagem própria.
- **Tarefas** ([`src/app/(app)/tarefas.tsx`](<src/app/(app)/tarefas.tsx>)):
  - Criar, editar (texto e prazo), marcar como feita e apagar, com atualização otimista. Em erro, a lista volta ao que era.
  - Apagar tira a tarefa da lista na hora e só manda o `DELETE` depois de 5 s, a não ser que você toque em "Desfazer".
  - O selo "no painel" marca as 7 que o painel mostra, com a mesma ordem do backend ([`src/tarefas/painel.ts`](src/tarefas/painel.ts)): atrasadas, depois por prazo, depois pela ordem manual.
  - **Reordenar é com ↑ ↓**, não arrastando: falta uma biblioteca de drag-and-drop (fica para depois).
- **Localização** ([`src/app/(app)/local.tsx`](<src/app/(app)/local.tsx>)): busca no Geocoding do Open-Meteo direto do app (`language=pt`). O resultado mostra cidade, estado e país. Ao salvar, o app manda `PUT /configuracoes/local` com `nome` no formato "Cidade, UF", e o painel mostra só a cidade.
- **Início** ([`src/app/(app)/index.tsx`](<src/app/(app)/index.tsx>)): `GET /dispositivos` a cada 30 s. O painel está online quando `vistoEm` tem menos de 2 × `intervaloSyncS`. A tela mostra Wi-Fi/RSSI, firmware e o status do Claude. "Sincronizar agora" explica que é preciso segurar ◀▶ por 2 s, porque o backend não alcança o painel.

## Testes

```bash
npm run typecheck -w @shrink/app                      # tsc
npx expo export --platform android                    # (em app/) o bundle do Metro fecha sem erro
npm run testar-sessao -w @shrink/app -- voce@exemplo.com
```

O `testar-sessao` roda o núcleo da sessão e o cliente contra o backend local, sem celular. Ele cobre:

- login, inclusive com código errado;
- boot com o refresh guardado (dois `iniciar()` geram uma única renovação);
- três chamadas com 401 ao mesmo tempo, que geram uma única renovação;
- CRUD de tarefas e troca de cidade;
- "Sair", depois do qual o refresh antigo leva ao login.

O código de login sai do CLI do backend. Rode o teste com um e-mail de teste que esteja em `ALLOWED_EMAILS`, porque ele troca a cidade da conta.

## Estrutura

```
src/
  app/                 rotas (Expo Router)
    _layout.tsx        QueryClient + Stack.Protected (login × abas)
    login.tsx
    (app)/             abas: index (Início), tarefas, local
  sessao/              nucleo.ts (sem React), armazenamento.ts (SecureStore), index.ts (instância + hook)
  tarefas/             consultas.ts (TanStack Query otimista), painel.ts (ordem do painel), EditorPrazo.tsx
  api/geocoding.ts     Open-Meteo
  config.ts  erros.ts  ui.tsx
scripts/testar-sessao.mts
```
