# 00 · Visão e escopo do MVP

## Visão

O shrink é um painel de mesa com e-paper que mostra uma informação por vez, sem distrair: o clima, quanto sobrou da cota do Claude e as tarefas do dia. A tela fica quieta, só atualiza quando o dado muda, e se navega com dois botões. Tudo é configurado por um app no celular, e o painel continua útil (com o último dado e a hora em que foi obtido) quando a internet cai.

Princípios:
1. **Silencioso.** Nada de refresh sem mudança de conteúdo, e o refresh completo (que pisca) é raro e previsível.
2. **Honesto.** Todo dado mostra a idade quando está velho, e todo erro tem uma ação clara ("reconecte no app").
3. **Segredo no menor número de lugares.** O cookie do Claude nunca sai do celular e do ESP32.
4. **Pronto para bateria.** O firmware roda em ciclos curtos que viram deep sleep sem reescrita.

## Escopo do MVP

### Entra

| Área | Itens |
|---|---|
| Telas | **Clima** (atual + previsão do dia), **Uso de IA** (Claude: sessão 5h e semana, com reset), **Tarefas** (lista cadastrada no app) |
| Navegação | 2 botões: clique destaca, segurar confirma, os dois por 2 s sincronizam |
| Firmware | Provisionamento por BLE, Wi-Fi, NTP, polling do backend com ETag, consulta direta ao claude.ai, cache do último dado na flash, telas de erro |
| App (Android) | Login por e-mail+código, parear dispositivo (BLE), configurar Wi-Fi, conectar Claude (WebView), definir localização, CRUD de tarefas, ver status do dispositivo |
| Backend | Auth, tarefas, configurações, pareamento de dispositivo, montagem do JSON das telas, cache do Open-Meteo, recepção de status do dispositivo, recepção de números de uso (plano B) |
| Segurança | BLE com passkey + bonding, token de dispositivo revogável, TLS em tudo |

### Fica para depois (com a fase do [roadmap](07-roadmap.md))

| Item | Quando | Observação |
|---|---|---|
| Outros provedores de IA (OpenAI, opencode etc.) | Fase 9 | A interface de provedor já está no contrato ([03](03-contratos.md#4-interface-de-provedor-de-uso-de-ia)) |
| Encoder rotativo | v2 de hardware | A camada de entrada já emite eventos abstratos ([05](05-firmware.md#2-entrada)) |
| Bateria + deep sleep | v2 de hardware | Pré-requisito: resistores de 10 kΩ de GPIO 32/33 para o GND e espaço na caixa |
| OTA de firmware | Fase 8 | A tabela de partições já reserva duas partições de app desde a Fase 0 |
| Plano B do Claude (app coleta) | Só se o teste T1 falhar | Contrato e endpoint já especificados, implementação condicional |
| Marcar tarefa como feita pelo painel | Pós-MVP | Exige um modo de seleção de item. Fica melhor com o encoder |
| Notificação push ("cookie expirou") | Pós-MVP | No MVP, o app mostra um aviso quando é aberto |
| iOS | Pós-MVP | Expo permite. Validar a leitura do cookie no iOS (`CookieManager.get(url, true)`) |
| Mais telas (agenda, cotações, relógio etc.) | Pós-MVP | O JSON das telas é uma lista tipada, então uma tela nova é um tipo novo |
| Vários usuários/dispositivos | Pós-MVP | O modelo de dados já permite |
| Criptografia de flash/NVS do ESP32 | Hardware v2 (decidido) | Queima eFuse de forma irreversível e complica a gravação pelo USB. Fazer numa placa reserva, com OTA pronto. Ver risco R4. |

### Fora de escopo (não planejado)
- Usar o shrink sem o app (configuração pelo próprio painel).
- Backend consultando o claude.ai com o cookie do usuário.
