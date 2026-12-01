# 02 · Arquitetura

## 1. Componentes e canais

```
                         Internet
   ┌───────────────────────────────────────────────────────────────┐
   │                                                               │
   │   ┌──────────────┐  HTTPS (JWT do app)   ┌─────────────────┐   │   HTTPS   ┌────────────┐
   │   │  App Android │──────────────────────►│ Backend shrink  │──────────►│ Open-Meteo │
   │   │ (Expo / RN)  │                       │ Hono + SQLite   │  (cache)  └────────────┘
   │   └──┬───────┬───┘                       └────────▲────────┘
   │      │       │ WebView (login e-mail)             │ HTTPS (token do dispositivo)
   │      │       ▼                                    │ GET /v1/device/screens (ETag)
   │      │  ┌──────────┐                              │ POST /v1/device/status
   │      │  │ claude.ai│◄──── plano B (opcional) ─┐   │
   │      │  └────▲─────┘                          │   │
   │      │       │ HTTPS + Cookie sessionKey      │   │
   │      │       │ (plano A, IP residencial)      │   │
   │      │       │                                │   │
   │      │  ┌────┴───────────────────────────────────┴────┐
   │      └─►│                 ESP32 (shrink)              │  Wi-Fi de casa
   │   BLE   │ GxEPD2 · NimBLE · WiFiClientSecure · NVS    │
   │ (perto) └─────────────────────────────────────────────┘
   └───────────────────────────────────────────────────────────────┘
```

| De → Para | Canal | Quando | O que trafega |
|---|---|---|---|
| App → Backend | HTTPS + `Authorization: Bearer <JWT>` | Sempre que o app está aberto | Login, tarefas, localização, pedido de código de pareamento, leitura do status do dispositivo, números de uso (plano B) |
| App → ESP32 | BLE GATT, criptografado após o bonding | Pareamento, troca de Wi-Fi, conectar ou reconectar o Claude, sincronização manual | Credenciais de Wi-Fi, código de pareamento, URL do backend, `sessionKey` |
| ESP32 → Backend | HTTPS + `Authorization: Bearer <device_token>` | A cada `intervaloSyncS` (padrão 300 s) e ao sincronizar | GET das telas (com `If-None-Match`), POST do status |
| ESP32 → claude.ai | HTTPS + `Cookie: sessionKey=…` | A cada `intervaloClaudeS` (padrão 300 s, mínimo 300 s) | GET de organizations (só uma vez) e GET de usage |
| ESP32 → NTP | UDP 123 (`pool.ntp.org`, `a.st1.ntp.br`) | Ao conectar no Wi-Fi e a cada 6 h | Hora |
| Backend → Open-Meteo | HTTPS | Quando o cache (30 min) da localização expira | lat/lon → previsão |
| App → Open-Meteo Geocoding | HTTPS (direto, sem chave) | Ao buscar cidade | Nome digitado → lista de lugares |

**Regras de comunicação:**
1. O ESP32 **só inicia** conexões. Não há servidor HTTP no ESP32 e o backend não empurra nada para ele (polling simples, compatível com deep sleep).
2. O BLE fica **desligado por padrão**. Ele liga em três situações: ① no estado `PROVISIONAMENTO`, ② por 120 s depois de uma sincronização pelos botões, ③ enquanto o Claude estiver em `reconectar`, depois de cada sync e até o próximo. Um sync por timer fecha a janela, a não ser que haja um app conectado (nesse caso espera a desconexão ou 60 s de inatividade). Motivos: heap (ver R2) e superfície de ataque.
3. Com BLE e TLS ao mesmo tempo, o firmware **não abre TLS enquanto há uma conexão BLE ativa**. Ele processa os comandos BLE, desconecta e só então sincroniza.

## 2. Onde fica cada segredo

| Segredo | Origem | Onde fica guardado | Quem lê | Trafega por | Validade / revogação |
|---|---|---|---|---|---|
| `sessionKey` do Claude | Login na WebView do app | App: `expo-secure-store` (Android Keystore). ESP32: NVS, namespace `claude`. | App e ESP32. **Nunca** o backend, e nunca em logs. | BLE criptografado (LESC) | Semanas. O app pode apagar, e `claude.clear` apaga no ESP32. |
| UUID da organização Claude | ESP32 descobre (ou o app manda) | NVS `claude` | ESP32, app | BLE | Enquanto valer o cookie |
| Senha do Wi-Fi | Você digita no app | ESP32: NVS (`wifi`). App: **não guarda** | ESP32 | BLE criptografado | Até trocar |
| Código de pareamento | Backend gera para o app logado | Backend: hash SHA-256 + expiração. App: memória. ESP32: RAM até o claim. | Backend | HTTPS (backend → app) e BLE (app → ESP32) | **10 min, uso único** |
| Token do dispositivo | Backend, no claim | ESP32: NVS `device`. Backend: só o hash SHA-256. | ESP32 | HTTPS | Sem expiração, revogável no app ("Remover dispositivo") |
| JWT de acesso do app | Backend | App: memória | App | HTTPS | 15 min |
| Refresh token do app | Backend | App: `expo-secure-store`. Backend: hash. | App | HTTPS | 60 dias, rotativo e revogável |
| Chaves de bonding BLE (LTK/IRK) | Pareamento BLE | ESP32: NVS do NimBLE. Android: sistema. | Pilhas BLE | — | Apagadas no reset de fábrica. No Android, "Esquecer dispositivo". |
| `RESEND_API_KEY`, `JWT_SECRET` | Você | Backend: variáveis de ambiente (`.env` fora do git) | Backend | — | Rotacionar manualmente |
| Chaves de API de provedores futuros (ex.: OpenAI Admin key) | App | Backend: criptografadas com AES-256-GCM e chave em `PROVIDER_SECRETS_KEY` | Backend | HTTPS | Fora do MVP |

**Risco aceito no MVP (R4):** a NVS do ESP32 não é criptografada. Quem pegar o aparelho e ler a flash por USB obtém o `sessionKey` e a senha do Wi-Fi. Mitigação no MVP: o reset de fábrica (os dois botões por 10 s) apaga tudo, e o cookie é revogável saindo da sessão no claude.ai. **[DECISÃO]** Flash encryption + NVS encryption ficam para o hardware v2, porque:
- são irreversíveis (eFuse). No ESP32 clássico, a criptografia pode ser desligada no máximo 3 vezes por chip;
- no modo de desenvolvimento o conteúdo ainda pode ser lido indiretamente, e no de produção a gravação pelo USB deixa de funcionar sem a chave, o que faz as atualizações dependerem do OTA;
- exigem bootloader compilado com o ESP-IDF (o do Arduino não traz isso) e uma partição `nvs_keys` a mais.
Quando for feito: placa reserva, OTA já funcionando, modo de produção.

## 3. O que acontece quando cada parte está offline

| Situação | ESP32 | App | Backend |
|---|---|---|---|
| **Sem internet em casa** (Wi-Fi ok, WAN caída) | Mostra o último dado do cache local. Depois de 2 × o intervalo da fonte, a barra de status mostra a idade (`há 20 min`, arredondada a 10 min), como em [05 §3](05-firmware.md#3-política-de-refresh). Tenta de novo com backoff (30 s, 1, 2, 5 min, depois a cada `intervaloSyncS`). | Funciona normalmente pela rede móvel. As mudanças chegam ao painel quando a internet voltar. | — |
| **Wi-Fi fora do ar / senha trocada** | Mesmo comportamento, com o ícone de Wi-Fi riscado. Depois de 3 falhas de associação, mostra "Wi-Fi indisponível. Segure ◀▶ 2 s e abra o app" e liga o BLE durante a próxima sincronização manual para receber outra rede. | "Trocar Wi-Fi" via BLE | — |
| **Backend fora do ar** | Clima e tarefas congelam com a idade mostrada. **O uso do Claude continua atualizando** (plano A não depende do backend). O status não é enviado (só o último fica guardado). | Mostra "servidor indisponível" e não deixa editar. [DECISÃO] Sem fila offline no MVP. | — |
| **claude.ai bloqueia (403 Cloudflare)** | Mantém o último valor com a idade. Backoff de 15 min, depois 30 e 60. Reporta `claude.status = "bloqueado"` no status. | Mostra o alerta. Se persistir por 24 h, sugere o plano B (se implementado). | Repassa o status ao app |
| **Cookie expirado (401)** | A tela de IA mostra "Reconecte o Claude no app", para de consultar e deixa o BLE ligado entre um sync e outro. | Aviso: "Claude desconectado". Leva ao login. | Repassa o status ao app |
| **Celular longe / app fechado** | Nada muda, porque o painel não depende do celular no dia a dia (exceto no plano B). | — | — |
| **Open-Meteo fora** | Recebe a tela de clima com o último dado do cache do backend e o `atualizadoEm` antigo | — | Serve o cache vencido por até 24 h, depois a tela vem com `erro` |
| **Sem hora (NTP falhou)** | Não mostra "reseta em X". Mostra só o horário do reset em UTC convertido pelo offset do backend, se houver, senão "—". Tenta NTP de novo a cada ciclo. | — | — |
| **Queda de energia (USB)** | No boot, desenha imediatamente o último conteúdo do cache local (sem rede) e então sincroniza | — | — |

## 4. Componentes internos

### Firmware (`firmware/`)
```
src/
  main.cpp            loop de ciclos e máquina de estados
  app/StateMachine    estados BOOT, PROVISIONAMENTO, NORMAL, SINCRONIZANDO, ERRO
  input/              InputSource (interface), ButtonInput (GPIO 32/33), [EncoderInput v2]
  display/            Renderer, layouts por tipo de tela, RefreshPolicy, fontes U8g2
  net/                WifiManager, Http (TLS + bundle de CAs), Ntp
  sync/               BackendClient (telas, status)
  providers/          UsageProvider (interface), ClaudeProvider
  ble/                BleProvisioning (NimBLE, GATT, framing)
  store/              Nvs (config, segredos, cache das telas)
```

### Backend (`backend/`)
Hono com módulos `auth`, `tasks`, `settings`, `devices`, `screens` (monta o JSON), `weather` (cliente e cache do Open-Meteo), `usage` (recebe snapshots do plano B, provedores de backend no futuro). SQLite num volume Docker, com backup diário via `sqlite3 .backup` para um arquivo rotacionado. [SUPOSIÇÃO] Backup externo fica para depois.

### App (`app/`)
Expo Router. Telas: Login, Início (status do painel + atalhos), Tarefas, Localização, Claude, Dispositivo (parear, Wi-Fi, remover). Libs: `react-native-ble-plx`, `react-native-webview`, `@react-native-cookies/cookies`, `expo-secure-store`, TanStack Query para a API.

### Contratos (`packages/contracts/`)
Tipos TS + Zod + JSON Schema gerado. Fixtures JSON (`fixtures/screens-*.json`) usadas pelos testes do backend e por um teste nativo do firmware (`pio test -e native`) que faz o parse e renderiza num framebuffer em memória.
