# shrink: especificação do software (MVP)

Versão 0.1 · 2026-11-25 · status: **rascunho para revisão**

Esta pasta especifica o software do shrink: app de celular, backend e firmware do ESP32. O hardware v1 está em [`hardware/README.md`](../../hardware/README.md) e a integração com o Claude em [`docs/integracao-uso-claude.md`](../integracao-uso-claude.md). Esta spec parte desses dois documentos e não os altera.

| Arquivo | Conteúdo |
|---|---|
| [00-visao-escopo.md](00-visao-escopo.md) | Visão, escopo do MVP e o que fica para depois |
| [01-features-aceite.md](01-features-aceite.md) | Features por componente e fluxos ponta a ponta, com critérios de aceite |
| [02-arquitetura.md](02-arquitetura.md) | Componentes, canais, onde ficam os segredos, comportamento offline |
| [03-contratos.md](03-contratos.md) | JSON das telas, API do backend, protocolo BLE, interface de provedor de IA |
| [04-modelo-dados.md](04-modelo-dados.md) | Tabelas do backend, NVS do ESP32, armazenamento do app |
| [05-firmware.md](05-firmware.md) | Máquina de estados, botões, refresh, frequências, layouts 400×300 |
| [06-riscos-testes.md](06-riscos-testes.md) | Riscos e testes rápidos, em ordem |
| [07-roadmap.md](07-roadmap.md) | Fases com entregas testáveis no hardware real |

Convenções: **[SUPOSIÇÃO]** marca algo que não foi confirmado e precisa ser validado. **[DECISÃO]** marca uma escolha feita nesta spec que você pode trocar. Os nomes de campos dos contratos ficam em português, seguindo o formato normalizado do protótipo (`atualizadoEm`, `janelas`, `percentual`, `resetaEm`).

## Decisões

### Respondidas por você

| Tema | Decisão |
|---|---|
| Stack do app | **Expo (React Native + TypeScript) com dev build**. Não roda no Expo Go, porque BLE e leitura de cookie precisam de módulos nativos. |
| Backend | **Backend próprio** |
| Público | **Só você, 1 dispositivo.** O modelo de dados já suporta usuário → N dispositivos, mas só 1 é testado. |
| Celular | **Android** (o iOS fica fora do MVP) |

### Tomadas nesta spec (com recomendação)

| Tema | Decisão | Por quê |
|---|---|---|
| Firmware | **PlatformIO** + framework Arduino (core 3.x via plataforma `pioarduino`) | Ambientes separados (`dev`, `release`), tabela de partições versionada, segredos por `build_flags`, OTA depois. O Arduino CLI resolve, mas fica tudo em scripts soltos. |
| Libs do firmware | GxEPD2, U8g2_for_Adafruit_GFX, NimBLE-Arduino 2.x, ArduinoJson 7, `WiFiClientSecure` com bundle de CAs | NimBLE usa bem menos RAM que o Bluedroid. U8g2 resolve os acentos (ver [06](06-riscos-testes.md#t3-acentos-e-fontes)). |
| Backend: stack | **Node 22 + TypeScript + Hono + Zod + SQLite (better-sqlite3) + Drizzle (migrations)** | Mesma linguagem do protótipo e do app, e contratos compartilhados num pacote TS. SQLite basta para 1 usuário. |
| Backend: hospedagem | [SUPOSIÇÃO] **VPS pequeno (ex.: Hetzner CX22) com Docker + Caddy** (TLS automático) | Precisa ser público para você editar tarefas fora de casa. Fly.io com volume também serve. |
| Login no app | **E-mail + código de 6 dígitos**, enviado pelo Resend (plano grátis). Lista de e-mails permitidos em `ALLOWED_EMAILS`. Em dev, o código sai no log do servidor. | Você escolheu conta simples. Como fallback, `npm run cli -- login-code <email>` gera um código sem mandar e-mail. |
| Clima | Open-Meteo (forecast + geocoding), chamado **pelo backend**, com cache de 30 min | O backend já junta tudo, o ESP32 faz uma requisição só e a geocodificação fica fora do firmware. |
| Formato das telas | **Semântico com strings já formatadas**, não primitivas de desenho | JSON pequeno e layout no firmware (que conhece fontes e pixels). O backend formata textos em pt-BR, e o firmware só posiciona e trunca. |
| BLE | Passkey de 6 dígitos **mostrado no e-paper**, LE Secure Connections + MITM + bonding | O shrink tem tela e não tem teclado. É o modo mais forte disponível. |
| Uso do Claude | Plano A: **ESP32 consulta claude.ai direto**. Plano B: o app consulta e manda só os números ao backend. | Já decidido em `integracao-uso-claude.md`. O contrato das telas suporta os dois sem mudança. |
| Troca de tela | Três modos (`completo`, `parcial`, `misto`) comparados no hardware no T4 | Você quer ver no painel antes de escolher |
| Reset de fábrica | **Dois caminhos:** "Apagar tudo" no app (por BLE) e ◀▶ 10 s + confirmação no painel. "Remover painel" no app é outra operação (só tira da conta). | O app é o caminho normal. O botão cobre celular perdido, Wi-Fi trocado ao mesmo tempo e firmware travado. Trocar de celular **não** exige reset. |
| Criptografia da flash/NVS | **Fora do MVP.** Reavaliar no hardware v2, numa placa reserva e com OTA funcionando. | Irreversível (eFuse; no ESP32 clássico, dá para desligar no máx. 3 vezes), atrapalha a gravação pelo USB, exige bootloader do ESP-IDF e protege só contra quem pegar o painel. O cookie roubado é revogável no claude.ai. |
| Organização | **Duas trilhas** ligadas pelos contratos: A (firmware, no painel) e B (backend + app, sem painel), que se encontram na Fase 4 e na Fase 6 | Ver [07 · Trilhas](07-roadmap.md#trilhas-de-desenvolvimento) |
| Monorepo | `firmware/`, `backend/`, `app/`, `packages/contracts/` | Os tipos e o JSON Schema ficam em `contracts`. O firmware espelha à mão, com teste de fixture. |
