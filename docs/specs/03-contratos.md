# 03 · Contratos

Fonte da verdade: `packages/contracts/` (TS + Zod). Este documento descreve a versão 1. Toda mudança incompatível incrementa `v` no JSON das telas e `protoV` no BLE.

Convenções gerais:
- Datas em ISO-8601 UTC (`2026-11-25T08:00:00Z`). A conversão para a hora local é feita no firmware com o fuso de `config.tz`.
- Textos em UTF-8, já em pt-BR, prontos para exibir.
- Erros da API: `{"erro": {"codigo": "TAREFA_NAO_ENCONTRADA", "mensagem": "…"}}`, com status HTTP coerente.

---

## 1. JSON das telas (backend → ESP32)

`GET /v1/device/screens` devolve tudo que o ESP32 precisa para desenhar, com exceção do uso do Claude no plano A, que o próprio ESP32 preenche.

**Limites (o firmware rejeita acima disso):** corpo ≤ **6 KB**, ≤ 6 telas, ≤ 7 tarefas (o que cabe na tela; `total` informa o resto), textos ≤ 80 bytes. O alvo típico é ~1,5 KB.

### Exemplo completo
```json
{
  "v": 1,
  "geradoEm": "2026-11-25T14:05:00Z",
  "config": {
    "tz": "<-03>3",
    "tzNome": "America/Sao_Paulo",
    "intervaloSyncS": 300,
    "intervaloClaudeS": 300,
    "ordem": ["clima", "ia", "tarefas"],
    "telaInicial": "clima"
  },
  "telas": [
    {
      "id": "clima",
      "tipo": "clima",
      "titulo": "Clima",
      "atualizadoEm": "2026-11-25T13:45:00Z",
      "erro": null,
      "dados": {
        "local": "São Paulo",
        "agora": { "temp": "24°", "condicao": "Parcialmente nublado", "icone": "nublado_parcial", "sensacao": "25°" },
        "hoje":  { "min": "18°", "max": "27°", "chuva": "40%", "resumo": "Chuva fraca à tarde" },
        "horas": [
          { "h": "15h", "temp": "26°", "icone": "nublado_parcial", "chuva": "10%" },
          { "h": "18h", "temp": "23°", "icone": "chuva", "chuva": "60%" },
          { "h": "21h", "temp": "20°", "icone": "chuva", "chuva": "40%" },
          { "h": "00h", "temp": "19°", "icone": "nublado", "chuva": "10%" }
        ]
      }
    },
    {
      "id": "ia",
      "tipo": "ia",
      "titulo": "Uso de IA",
      "erro": null,
      "provedores": [
        { "id": "claude", "nome": "Claude", "fonte": "dispositivo" }
      ]
    },
    {
      "id": "tarefas",
      "tipo": "tarefas",
      "titulo": "Tarefas",
      "atualizadoEm": "2026-11-25T14:02:11Z",
      "erro": null,
      "dados": {
        "total": 9,
        "itens": [
          { "id": "t_8f2a", "texto": "Revisar PR do backend", "prazo": "hoje", "atrasada": false },
          { "id": "t_19bc", "texto": "Comprar M3 × 12 escareado", "prazo": "amanhã", "atrasada": false },
          { "id": "t_77de", "texto": "Pagar boleto do condomínio", "prazo": "23/11", "atrasada": true }
        ]
      }
    }
  ]
}
```

### Regras
- **ETag:** o backend calcula `ETag = sha256(JSON sem geradoEm)[:16]`, entre aspas. O ESP32 manda `If-None-Match` e recebe `304` sem corpo quando nada mudou, e aí nem decodifica nem redesenha.
- **`fonte` do provedor de IA:**
  - `"dispositivo"`: o firmware busca e preenche sozinho (Claude no plano A). O backend não manda números.
  - `"backend"`: o snapshot vem junto, em `"snapshot": UsageSnapshot` (seção 4). Serve para o plano B e para provedores futuros que rodam no backend.
  O firmware trata as duas fontes do mesmo jeito na hora de desenhar. Trocar de plano A para B é só mudar `fonte`, sem alterar o contrato.
- **`icone`** (clima), conjunto fechado: `sol`, `lua`, `nublado_parcial`, `nublado`, `neblina`, `garoa`, `chuva`, `chuva_forte`, `neve`, `tempestade`, `desconhecido`. O backend mapeia o código WMO do Open-Meteo (tabela em `backend/src/weather/wmo.ts`), usando `lua` no lugar de `sol` à noite (`is_day = 0`).
- **`prazo`** já vem formatado (`hoje`, `amanhã`, dia da semana abreviado até 6 dias, `dd/mm` depois). A ordenação é feita pelo backend: atrasadas primeiro, depois por prazo, depois pela ordem manual.
- **`erro`** de uma tela: `{"codigo": "SEM_LOCALIZACAO", "mensagem": "Defina a localização no app"}`. O firmware desenha a mensagem no lugar do conteúdo.
- **`tz`** é uma string POSIX (para `setenv("TZ")` + `tzset()`). O backend converte do IANA de `tzNome`. [SUPOSIÇÃO] Uma tabela das zonas brasileiras + UTC basta no MVP, porque o Brasil não tem horário de verão desde 2019.
- **Tipo de tela desconhecido:** o firmware ignora e não mostra na navegação. Assim telas novas podem ser adicionadas sem quebrar firmware antigo.

### Status (ESP32 → backend)
`POST /v1/device/status`, a cada sync e logo depois de um evento relevante (mudança de status do Claude, troca de Wi-Fi):
```json
{
  "fw": "0.3.0",
  "uptimeS": 86400,
  "heapLivre": 112000,
  "heapMinimo": 61000,
  "wifi": { "ssid": "Casa", "rssi": -67 },
  "telaAtual": "ia",
  "claude": { "status": "ok", "ultimoOkEm": "2026-11-25T14:00:00Z", "ultimoHttp": 200 },
  "ultimoErro": null
}
```
`claude.status`: `nao_configurado` | `ok` | `reconectar` (401) | `bloqueado` (403 Cloudflare) | `erro` (outros). **Nunca** inclui o cookie nem os números de uso. [DECISÃO] Os números também não vão para o backend: eles só importam no painel.

---

## 2. API do backend

Base: `https://<host>/v1`. JSON em tudo. Zod valida todas as entradas.

### Autenticação do app
| Método e rota | Corpo | Resposta |
|---|---|---|
| `POST /auth/codigo` | `{ "email" }` | `204`. Só envia se o e-mail estiver em `ALLOWED_EMAILS`, mas responde `204` sempre (não revela quais existem). Código de 6 dígitos, validade de 10 min, até 5 tentativas. |
| `POST /auth/verificar` | `{ "email", "codigo" }` | `{ "accessToken", "refreshToken", "usuario": {"id","email"} }` |
| `POST /auth/renovar` | `{ "refreshToken" }` | Novo par de tokens (rotação: o refresh token anterior deixa de valer) |
| `POST /auth/sair` | `{ "refreshToken" }` | `204` |

`accessToken` é um JWT HS256 com 15 min, `sub = usuario.id`. Todas as rotas abaixo exigem `Authorization: Bearer <accessToken>`.

### Configurações
| Rota | Descrição |
|---|---|
| `GET /configuracoes` | `{ "local": {"nome","lat","lon","tzNome"} \| null, "unidades": "metrico" }` |
| `PUT /configuracoes/local` | `{ "nome": "São Paulo, SP", "lat": -23.55, "lon": -46.63, "tzNome": "America/Sao_Paulo" }`. O app obtém esses campos no Geocoding do Open-Meteo. O backend invalida o cache do clima. |

### Tarefas
| Rota | Descrição |
|---|---|
| `GET /tarefas?incluirFeitas=false` | `[{ "id","texto","prazo": "2026-11-26" \| null,"feita","ordem","criadaEm","atualizadaEm" }]` |
| `POST /tarefas` | `{ "texto" (1–80), "prazo"? }` → tarefa criada (`201`) |
| `PATCH /tarefas/:id` | Qualquer subconjunto de `texto`, `prazo`, `feita` |
| `DELETE /tarefas/:id` | `204` (soft delete por 30 dias) |
| `PUT /tarefas/ordem` | `{ "ids": ["t_…", …] }` |

### Dispositivos
| Rota | Descrição |
|---|---|
| `POST /dispositivos/codigos` | Gera um código de pareamento: `{ "codigo": "K7Q2-9XMD", "expiraEm" }`. 8 caracteres base32 sem ambiguidade, 10 min, uso único. |
| `GET /dispositivos` | `[{ "id","nome","hwId","fw","pareadoEm","vistoEm","status": <último status> }]` |
| `GET /dispositivos/:id` | Igual, para um só. O app usa para acompanhar o claim e o status do Claude. |
| `PATCH /dispositivos/:id` | `{ "nome"?, "ordemTelas"?, "intervaloSyncS"? (120–3600), "intervaloClaudeS"? (300–3600) }` |
| `DELETE /dispositivos/:id` | Revoga o token. No próximo sync o ESP32 recebe `401` com `{"erro":{"codigo":"DISPOSITIVO_REVOGADO"}}` e volta ao provisionamento. |

### Uso de IA (plano B / provedores do backend)
| Rota | Descrição |
|---|---|
| `GET /provedores` | `[{ "id": "claude", "nome": "Claude", "ondeRoda": "dispositivo", "habilitado": true, "status": "ok" }]` |
| `PATCH /provedores/:id` | `{ "habilitado"?, "ondeRoda"?: "dispositivo" \| "app" }`. Mudar para `app` faz a tela vir com `fonte: "backend"`. |
| `POST /uso/:provedor` | Corpo: `UsageSnapshot` (seção 4). **Só números.** O backend rejeita (`400`) qualquer campo fora do schema (`.strict()`), justamente para nenhum cookie entrar por engano. Guarda o último snapshot. |

### Rotas do dispositivo (`Authorization: Bearer <device_token>`)
| Rota | Descrição |
|---|---|
| `POST /device/claim` | **Sem auth.** `{ "codigo", "hwId": "a4cf12…", "fw" }` → `{ "deviceId", "deviceToken" }`. `409` se o código for inválido, expirado ou já usado. Rate limit de 10 por hora por IP. |
| `GET /device/screens` | JSON das telas. Suporta `If-None-Match` → `304`. |
| `POST /device/status` | Corpo da seção 1. → `204`. Atualiza `vistoEm`. |
| `GET /device/firmware` | (Fase 8) `{ "versao", "url", "sha256" }` ou `204` |

**Revogação × erro transitório.** Nas rotas `/device/*`, o backend só responde `401` com `codigo: "DISPOSITIVO_REVOGADO"` quando o token existe e tem `revogado_em` preenchido, ou quando o dispositivo foi apagado de propósito (a linha fica em soft delete para que isso seja distinguível). Qualquer outro 401/5xx, ou um token desconhecido (por exemplo, depois de restaurar um backup antigo), responde `401` com `codigo: "TOKEN_DESCONHECIDO"`. O firmware trata esse caso como **erro transitório com backoff** e mostra `⚠`. Só `DISPOSITIVO_REVOGADO` leva ao provisionamento, e mesmo assim **apaga apenas `device/token`**: Wi-Fi, cookie do Claude e bonds BLE continuam. Re-parear é só pedir um código novo. O reset de fábrica continua sendo a única limpeza completa.

---

## 3. Protocolo BLE

### Identificação
- Nome anunciado: `shrink-XXXX` (os 4 últimos hex do MAC). O anúncio inclui o UUID do serviço.
- [DECISÃO] UUIDs (128 bits, aleatórios, base `7a3c….-5e1b-4c2a-9d4e-73687269ee6b`):

| Item | UUID | Propriedades | Segurança |
|---|---|---|---|
| Serviço shrink | `7a3c0000-5e1b-4c2a-9d4e-73687269ee6b` | — | — |
| `INFO` | `7a3c0001-…` | READ | `READ_ENC \| READ_AUTHEN` |
| `RX` (app → shrink) | `7a3c0002-…` | WRITE (com resposta) | `WRITE_ENC \| WRITE_AUTHEN` |
| `TX` (shrink → app) | `7a3c0003-…` | NOTIFY | o CCCD exige link autenticado |

O primeiro acesso a qualquer characteristic dispara o pareamento. Não existe characteristic acessível sem criptografia.

### Segurança do pareamento
1. **Modo:** LE Secure Connections + MITM + bonding (`NimBLEDevice::setSecurityAuth(true, true, true)`), IO capability **DisplayOnly** (`BLE_HS_IO_DISPLAY_ONLY`).
2. **Passkey:** 6 dígitos aleatórios (`esp_random() % 1000000`), gerados a cada tentativa e devolvidos em `onPassKeyDisplay()`. O e-paper mostra **em tela cheia**: "Digite no celular: 482 913". No Android, o sistema abre o diálogo de pareamento para você digitar. [SUPOSIÇÃO] O app não consegue injetar o passkey, é sempre o diálogo do sistema (validar no teste T6).
3. **Janela de pareamento:** **novos bonds** só são aceitos no estado `PROVISIONAMENTO` ou nos 120 s depois de uma sincronização pelos botões (exige presença física). Fora disso, só peers já pareados conectam. Até 3 bonds guardados, e o mais antigo sai quando chega um quarto.
4. **Falhas:** 3 pareamentos falhos seguidos fecham a janela até a próxima sincronização manual.
5. **Uma conexão por vez.** O anúncio para enquanto há alguém conectado. Inatividade de 60 s desconecta.

### Framing
Mensagens são JSON UTF-8 de até **2048 bytes**. O app pede MTU 247 (`requestMTU(247)`). [SUPOSIÇÃO] O Android negocia ≥ 185 na maioria dos aparelhos. Com MTU baixo o framing continua funcionando, só fica mais lento.

Cada write em `RX` (e cada notify em `TX`) é um **frame**:
```
byte 0   flags: bit0 = PRIMEIRO, bit1 = ÚLTIMO (mensagem de um frame só = 0x03)
byte 1   seq da mensagem (0–255, o app incrementa por mensagem)
byte 2.. payload (até MTU − 3 − 2 bytes)
```
O receptor concatena os frames do mesmo `seq` até o `ÚLTIMO`. Se passar de 5 s entre frames, um `seq` novo chegar sem `PRIMEIRO` ou o total passar de 2048, o buffer é descartado e o shrink responde `{"ok":false,"erro":{"codigo":"FRAME"}}`.

### Mensagens
Requisição (app → shrink): `{ "id": 7, "op": "wifi.set", "args": { … } }`
Resposta (shrink → app via `TX`): `{ "id": 7, "ok": true, "res": { … } }` ou `{ "id": 7, "ok": false, "erro": { "codigo": "WIFI_AUTH", "msg": "Senha incorreta" } }`
Evento espontâneo: `{ "evt": "estado", "dados": { … } }`

| `op` | `args` | `res` / comportamento |
|---|---|---|
| `hello` | `{ "protoV": 1 }` | `{ "protoV":1, "fw", "hwId", "estado", "wifi": {"configurado","ssid","conectado","rssi"}, "backend": {"pareado","url"}, "claude": {"status"} }`. O conteúdo também fica legível em `INFO`. |
| `wifi.scan` | — | `{ "redes": [{ "ssid", "rssi", "seguranca": "wpa2" }] }`, até 15 redes, ordenadas por RSSI. **Só 2,4 GHz** (limitação do ESP32). |
| `wifi.set` | `{ "ssid", "senha" }` | Tenta associar (timeout de 15 s, sem TLS). Em caso de sucesso grava na NVS e responde `{ "ip", "rssi" }`. Erros: `WIFI_AUTH`, `WIFI_NAO_ENCONTRADA`, `WIFI_TIMEOUT`. A rede anterior só é substituída quando a nova conecta. |
| `device.pair` | `{ "backendUrl": "https://…", "codigo": "K7Q2-9XMD" }` | Grava e responde `{ "agendado": true }`. **O claim acontece depois que o BLE desconecta** (regra de heap). O app confirma por `GET /dispositivos` até o dispositivo aparecer (timeout de 60 s). |
| `claude.set` | `{ "sessionKey": "sk-ant-sid01-…", "orgId"? }` | Valida o prefixo `sk-ant-sid` e o tamanho (< 300), grava e responde `{ "agendado": true }`. O teste real é feito depois da desconexão, e o resultado aparece em `GET /dispositivos/:id` → `status.claude.status`. |
| `claude.clear` | — | Apaga o cookie e o orgId. `claude.status = nao_configurado`. |
| `usage.push` | `{ "snapshot": UsageSnapshot }` | (Plano B, perto do painel) Atualiza a tela de IA na hora. |
| `sync.now` | — | Agenda uma sincronização completa logo depois da desconexão |
| `ble.fechar` | — | O shrink desconecta e desliga o BLE (fim de fluxo) |
| `device.reset` | `{ "confirmar": "APAGAR" }` | Reset de fábrica (o mesmo dos botões por 10 s) |

**Fluxo típico do app:** conectar → (pareamento com passkey, só na primeira vez) → `hello` → operações → `ble.fechar` → acompanhar o resultado pelo backend.

---

## 4. Interface de provedor de uso de IA

Um provedor é definido **pela saída normalizada**, não pelo lugar onde roda. Cada provedor declara onde pode rodar:

| `ondeRoda` | Quem busca | Credencial fica em | Exemplos |
|---|---|---|---|
| `dispositivo` | firmware | NVS do ESP32 | Claude (plano A) |
| `app` | app, que repassa ao backend (`POST /uso/:id`) ou ao ESP32 (`usage.push`) | Keystore do celular | Claude (plano B) |
| `backend` | backend | Banco, criptografada | Futuros: OpenAI (Admin API key / Usage API), opencode |

### Saída normalizada (TS, `packages/contracts/usage.ts`)
```ts
export type StatusUso = "ok" | "nao_configurado" | "reconectar" | "bloqueado" | "erro";

export interface JanelaUso {
  id: string;              // "sessao_5h", "semana", "semana_opus", "mes"...
  nome: string;            // "Sessão (5h)": texto de exibição
  percentual: number | null; // 0–100, inteiro
  resetaEm: string | null; // ISO-8601 UTC
  usado?: number;          // opcional, p/ provedores com valores absolutos
  limite?: number;
  unidade?: "%" | "USD" | "tokens" | "req";
}

export interface UsageSnapshot {
  provedor: string;        // "claude"
  atualizadoEm: string;    // ISO-8601 UTC
  status: StatusUso;
  mensagem?: string;       // "Reconecte o Claude no app"
  janelas: JanelaUso[];    // ordem = ordem de exibição; o painel mostra as 2 primeiras
}

export interface UsageProvider<Cred> {
  id: string;
  nome: string;
  ondeRoda: Array<"dispositivo" | "app" | "backend">;
  intervaloMinS: number;   // Claude: 300
  buscar(cred: Cred, agora: Date): Promise<UsageSnapshot>;
}
```
Isso é compatível com o formato do protótipo (`atualizadoEm`, `janelas[].nome/percentual/resetaEm`), com `id` e `status` a mais.

### Firmware (C++, `firmware/src/providers/UsageProvider.h`)
```cpp
enum class StatusUso : uint8_t { Ok, NaoConfigurado, Reconectar, Bloqueado, Erro };

struct JanelaUso { char id[16]; char nome[24]; int8_t pct; /* -1 = sem dado */ time_t resetaEm; /* 0 = sem dado */ };

struct UsageSnapshot {
  char provedor[12]; time_t atualizadoEm; StatusUso status;
  uint8_t n; JanelaUso janelas[4];
};

class UsageProvider {
public:
  virtual const char* id() const = 0;
  virtual bool configurado() const = 0;
  virtual uint32_t intervaloS() const = 0;
  // Bloqueante, chamado só no passo SINCRONIZANDO com BLE desligado.
  virtual StatusUso buscar(HttpClient& http, UsageSnapshot& out) = 0;
};
```
`ProviderRegistry` guarda os provedores `dispositivo` registrados no firmware (MVP: só `ClaudeProvider`). Para cada entrada de `telas[ia].provedores`: se `fonte == "dispositivo"`, procura no registry. Se `fonte == "backend"`, usa o `snapshot` recebido. O último snapshot de cada provedor fica no cache LittleFS (`/uso_<id>.bin`).

### `ClaudeProvider` (plano A)
1. Se não houver `orgId`: `GET https://claude.ai/api/organizations` com filtro ArduinoJson `[{"uuid":true,"capabilities":true}]`, escolhendo a org com `"chat"` e, se não houver, a primeira. Grava na NVS.
2. `GET /api/organizations/{orgId}/usage` com filtro `{"five_hour":true,"seven_day":true}` (as janelas por modelo ficam fora no MVP).
3. Headers: `Cookie: sessionKey=…`, `Accept: application/json`, `User-Agent` de navegador (o mesmo do protótipo).
4. Mapeamento: `five_hour` → `{id:"sessao_5h", nome:"Sessão (5h)"}`, `seven_day` → `{id:"semana", nome:"Semana"}`. `utilization` arredondado e limitado a 0–100.
5. Erros: 401 → `Reconectar` (para de consultar até `claude.set`), 403 com corpo contendo `cloudflare|cf-chl|challenge` → `Bloqueado` (backoff de 15/30/60 min), outros → `Erro` (tenta no próximo intervalo). Um 404 em usage limpa o `orgId` e redescobre uma vez.
6. TLS: `WiFiClientSecure::setCACertBundle()` com o bundle de CAs. [SUPOSIÇÃO] No core 3.x, pode ser preciso embutir o bundle explicitamente (`board_build.embed_files` / `x509_crt_bundle`). Confirmar no T1. **Sem pinning de certificado folha**, porque o Cloudflare rotaciona.
