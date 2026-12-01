# 07 · Roadmap em fases

Cada fase termina com algo que **você vê funcionando no shrink real** (ou no celular). As fases 0–7 compõem o MVP. A estimativa é em dias de trabalho focado [SUPOSIÇÃO].

| Fase | Entrega | Como testar no hardware | Pronto quando | Est. |
|---|---|---|---|---|
| **0. Spikes de risco** | Monorepo (`firmware/`, `backend/`, `app/`, `packages/contracts/`), PlatformIO configurado com `partitions.csv` própria (conferir o NVS do `min_spiffs` padrão), spikes **T1**, T3, T4, T2 | T1 rodando 24 h na mesa. Fotos do T3/T4. | `resultados-spikes.md` com a decisão **plano A ou B**, N de parciais e as fontes escolhidas | 2–3 |
| **1. Telas offline** | Firmware: renderer + 3 layouts com dados de fixture (`contracts/fixtures`), barra de status, abas, CRC anti-refresh. **Render no PC:** o ambiente `native` desenha as telas em PNG (`pio test -e native` → `firmware/out/*.png`) para ajustar o layout sem gravar na placa. | Ligar no USB e ver as 3 telas com acentos | FW-1 ok, teste `native` de layout passando | 2–3 |
| **2. Navegação** | `InputSource`/`ButtonInput`, destaque, confirmar, timeout, política de refresh, tela "Apagar tudo?" (sem apagar ainda) | Clicar, segurar, acorde, 50 cliques rápidos | FW-2 e FW-3 ok (contador de refresh na serial) | 2 |
| **3. Claude ao vivo** | Wi-Fi + NTP com `secrets.h`, `ClaudeProvider`, cache local, estados `reconectar`/`bloqueado` | A tela IA mostra o seu uso real. Trocar o cookie por um inválido para ver a tela de reconexão. Tirar o USB e religar para ver o cache. | FW-5, FW-7, FW-8 ok | 2 |
| **4. Backend + telas remotas** | Backend (Hono, SQLite, Docker) com auth via CLI, tarefas, localização, clima, `/device/screens` com ETag, `/device/status`. Token de dispositivo criado por CLI e posto no `secrets.h`. **Painel simulado:** `npm run painel-simulado` faz as chamadas do ESP32 (claim, telas com ETag, status) e salva o JSON, para desenvolver o backend sem a placa. | Criar tarefa via `curl` → aparece no painel em ≤ 5 min. Clima da sua cidade. Derrubar o backend para ver o painel seguir com o Claude. | BE-2, BE-4, BE-5, BE-6, FW-6 ok. Deploy no VPS. | 3–4 |
| **5. App: conta, tarefas, localização** | App Expo (dev build Android): login por e-mail (Resend), tarefas, localização, tela de status | Usar só o celular para mudar tarefas e cidade e ver no painel | APP-1, APP-5, APP-6, APP-7, BE-1 ok. F4 e F5 passam. | 3–4 |
| **6. Provisionamento BLE** | Firmware: `PROVISIONAMENTO`, GATT + framing, passkey, janela BLE pós-SYNC, claim. App: adicionar painel, Wi-Fi, Claude (WebView → BLE). Remover `secrets.h` do fluxo normal. Spikes T5, T6, T7 antes de começar. | Reset de fábrica → parear do zero só pelo app → Claude conectado | F1, F2, F3, F6, F7, F9, F10 passam. FW-4, FW-10, APP-2/3/4/8/9/10 ok. | 4–5 |
| **7. Robustez (fecha o MVP)** | Backoffs, tela "removido", `ERRO`, watchdog, idade do dado, manutenção às 03:00, logs mascarados, backup do backend | Teste de 72 h. Desligar o roteador. Tirar a internet por 1 h. Revogar o dispositivo pelo app. | F8 passa. FW-9 (72 h, heap > 40 KB). Checklist do [01](01-features-aceite.md) completo. | 2–3 |
| **8. OTA** | `GET /device/firmware` + `HTTPUpdate` com verificação de SHA-256 e rollback (`esp_ota_mark_app_valid_cancel_rollback`) | Publicar a 0.x+1 e ver o painel atualizar sozinho. Publicar uma versão que trava e ver o rollback. | — | 2 |
| **9. Segundo provedor de IA** | Primeiro provedor `backend` (OpenAI, após o T8). Tela IA com 2 provedores. | Ver Claude + OpenAI na tela IA | — | 2–3 |
| **v2 HW. Bateria + encoder** | **Pré-requisitos de hardware:** resistores de 10 kΩ de GPIO 32/33 para o GND, espaço para a bateria e o carregador, encoder nos GPIO 25/26/27. Firmware: `EncoderInput`, `ciclo()` + deep sleep (timer + EXT1 `ANY_HIGH`), intervalos de bateria, medição de tensão. | Uma semana na bateria, com o consumo medido | — | — |

### Se o T1 der plano B
A Fase 3 vira "Claude via fixture" (a tela IA com dados de fixture `fonte: "backend"`), e a Fase 6 ganha:
- **App:** coletor com WorkManager (≥ 15 min, via `expo-background-task` [SUPOSIÇÃO: confirmar o módulo atual do Expo para tarefas em segundo plano]) que reaproveita a lógica de `referencias/claude-usage-monitor/src/server.ts` (`descobrirOrg`, `normalizar`) e faz `POST /uso/claude`. `usage.push` por BLE quando estiver perto.
- **Backend:** `provedores_usuario.onde_roda = "app"` e o snapshot vai em `telas[ia].provedores[].snapshot`.
- **Firmware:** nada muda além de não registrar o `ClaudeProvider`. A tela IA mostra a idade do dado com mais frequência (o celular coleta de forma irregular).

### Ordem de dependências
```
0 ─► 1 ─► 2 ─► 3 ─────────────► 6 ─► 7 ─► 8 ─► 9
          └──► 4 ─► 5 ─────────┘
```
As Fases 3 e 4 podem andar em paralelo, porque o firmware e o backend se tocam só pelo contrato.

### Trilhas de desenvolvimento

O software se divide em duas trilhas que só conversam por `packages/contracts/` (JSON das telas, API, mensagens BLE). **Os contratos e as fixtures vêm primeiro**, no começo da Fase 1, e qualquer mudança neles é combinada entre as trilhas.

| Trilha | Fases | Precisa do painel? | Como testar sem ele |
|---|---|---|---|
| **A · Firmware** | 0 → 1 → 2 → 3 | Sim, para display, botões, Wi-Fi e Claude | Render das telas em PNG no PC (`native`), testes de parse com as fixtures |
| **B · Backend + app** | 4 → 5 | Não | `curl`, testes automáticos, `painel-simulado`, app no celular contra o backend |
| **Hardware v2** | paralelo, quando quiser | — | Só toca `InputSource` e `ciclo()` no firmware |

**Pontos de encontro** (onde as trilhas precisam estar prontas juntas):
1. **Fim da Fase 4:** o painel troca as fixtures pelo `GET /device/screens` real. Teste: criar uma tarefa por `curl` e vê-la no e-paper.
2. **Fase 6:** o app pareia e provisiona o painel por BLE. É a única fase que exige as duas trilhas completas. Dá para adiantar a interface do app com uma camada BLE falsa (`BleTransport` mock que responde como o firmware), mas o aceite é no painel real.

**Na prática, sozinho:** com o painel na mesa, avance a trilha A. Longe dele, ou numa sessão separada do Claude Code (em outro worktree), avance a trilha B. O kanban usa o filtro de área para separar as duas.
