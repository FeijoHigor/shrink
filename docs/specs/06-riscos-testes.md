# 06 · Riscos e testes rápidos

## Riscos

| ID | Risco | Prob. | Impacto | Mitigação | Teste |
|---|---|---|---|---|---|
| R1 | O Cloudflare desafia o ESP32 (impressão digital TLS do mbedTLS ≠ navegador) | média | alto (plano A cai) | Plano B já no contrato (`fonte: "backend"`). Intervalo conservador. | **T1** |
| R2 | Falta de heap com Wi-Fi + TLS + NimBLE + framebuffer, sem PSRAM | média | alto (crash / TLS falha) | BLE nunca ativo durante TLS. Filtros ArduinoJson. Medir `heapMinimo`. | **T5** |
| R3 | O endpoint interno do claude.ai muda de formato ou some | média | médio | Parse defensivo (campo ausente = sem dado). `status = erro` com mensagem. Ajuste via OTA (Fase 8). | monitorar |
| R4 | O `sessionKey` fica legível na flash do ESP32 (NVS sem criptografia) | baixa (exige acesso físico) | alto | Reset de fábrica (app ou botões). Cookie revogável no claude.ai. Flash encryption decidida para o hardware v2 (ver [02 §2](02-arquitetura.md#2-onde-fica-cada-segredo)). | — |
| R5 | Fontes GFX sem acentos | alta se ignorado | médio | U8g2_for_Adafruit_GFX `_tf` | **T3** |
| R6 | Ghosting / refresh parcial ruim após hibernar | média | médio | Re-gravar a imagem anterior. Completo de manutenção. | **T4** |
| R7 | Antena sob a placa da tela: Wi-Fi/BLE fracos com a caixa fechada | média | médio | Medir. Na v2, reposicionar o ESP32 ou usar módulo com antena externa. | **T2** |
| R8 | A leitura do cookie HttpOnly da WebView falha no Android | baixa | alto (fluxo F3) | Plano: `CookieManager.get('https://claude.ai')` no Android lê HttpOnly via `android.webkit.CookieManager`. Fallback: colar o cookie à mão (tela avançada). | **T6** |
| R9 | O login do claude.ai na WebView é barrado (Turnstile, detecção de WebView) | média | alto | Login por e-mail com código. User-Agent padrão do Chrome Android. Fallback: colar o cookie. | **T6** |
| R10 | O Android não mostra o diálogo de passkey, ou o `ble-plx` não dispara o bonding | baixa | médio | Chamar a leitura de uma characteristic `READ_AUTHEN` logo após conectar (força o bonding). Testar em 1 aparelho real. | **T7** |
| R11 | Termos de uso: acesso automatizado a endpoint não oficial | — | médio | Só a sua conta, ≥ 5 min entre consultas, sem scraping de conversas | — |
| R12 | Flash de 4 MB não comporta 2 partições de OTA com BLE + TLS + fontes | baixa | médio | `partitions.csv` própria (1,875 MB por app). Medir o tamanho do binário a cada fase. NimBLE ajuda. | build |
| R13 | NVS pequena demais ou desgastada por blobs grandes reescritos com frequência | média | médio | NVS de 64 KB só para itens pequenos. Telas e snapshots no LittleFS. Gravar só quando o ETag muda. | Fase 0 |

## Testes rápidos (spikes), nesta ordem

Cada um é um sketch PlatformIO isolado em `firmware/spikes/<nome>/`, com segredos em `secrets.h` (no `.gitignore`). Resultado anotado em `docs/specs/resultados-spikes.md`.

### T1. ESP32 chamando o uso do Claude (decide plano A ou B)
**Objetivo:** confirmar que o claude.ai responde 200 para o ESP32 na rede de casa.
1. `secrets.h`: `WIFI_SSID`, `WIFI_PASS`, `CLAUDE_SESSION_KEY`.
2. Conecta no Wi-Fi, NTP, `WiFiClientSecure` com `setCACertBundle()`. Anotar como o bundle foi linkado no core 3.x (embutido ou padrão).
3. `GET /api/organizations` → imprime status, headers `server`/`cf-ray`, tamanho do corpo e o `uuid` escolhido (com filtro ArduinoJson).
4. `GET /api/organizations/{uuid}/usage` → imprime `five_hour` e `seven_day`.
5. Imprime `ESP.getFreeHeap()` e `ESP.getMinFreeHeap()` antes, durante e depois de cada requisição, e o tempo de handshake.
6. Repete o passo 4 a cada 5 min por **24 h** e conta 200/401/403/outros.

**Critério:** ≥ 95% de 200 em 24 h e nenhum 403 de desafio → **plano A**. Qualquer 403 com `cf-chl`/`challenge` recorrente → **plano B** (a Fase 6 muda para o app coletar, ver [07](07-roadmap.md)).
Variações se der 403: testar sem o `User-Agent` de navegador, com `Accept-Language: pt-BR`, e pela rede do celular (hotspot) para separar "IP" de "cliente".

### T2. RSSI e alcance BLE com a caixa fechada
Sketch que imprime o RSSI do Wi-Fi a cada 5 s e anuncia BLE. Medir no lugar real da mesa: Wi-Fi com caixa aberta × fechada, e o alcance BLE (app nRF Connect) a 1, 3 e 5 m. **Critério:** Wi-Fi ≥ −75 dBm fechado, BLE conecta a 3 m.

### T3. Acentos e fontes
Desenha "Sessão · Previsão · amanhã · ação · 24° · 61%" com U8g2_for_Adafruit_GFX nas fontes T1, T2, T3, e os números N1/N2 com `°`/`%` desenhados à parte. **Critério:** tudo legível a 50 cm. Anotar o tamanho em flash de cada fonte.

### T4. Refresh parcial, completo e hibernar
1. Medir o tempo de refresh completo e parcial (janela inteira e barra de 400×28).
2. Fazer 30 parciais seguidos com conteúdo variando e fotografar o ghosting a cada 10.
3. `hibernate()` → `init(0, false)` → parcial: verificar se a imagem fica correta. Repetir re-gravando a imagem anterior antes do parcial.
4. (Simulação de deep sleep) `esp_deep_sleep` de 10 s → wake → re-render → parcial.
5. Comparar os três modos de troca de tela (`completo`, `parcial`, `misto`, ver [05 §3](05-firmware.md#3-política-de-refresh)) navegando de verdade entre as 3 telas por alguns minutos.
**Critério:** define N (padrão 20), o modo de troca de tela e confirma a estratégia pós-hibernar da [05 §3](05-firmware.md#3-política-de-refresh).

### T5. Heap com BLE + Wi-Fi + TLS
Sequência: boot → NimBLE init + anúncio → app conecta e escreve 1 KB → `NimBLEDevice::deinit(true)` → TLS no claude.ai → TLS no backend (ou `https://api.open-meteo.com`) → NimBLE init de novo. Loga o heap livre e mínimo a cada passo, e o maior bloco livre (`heap_caps_get_largest_free_block`). **Critério:** maior bloco ≥ 40 KB antes de cada TLS, e o ciclo repetido 50× sem vazamento (> 2 KB de deriva).

### T6. Cookie e login do claude.ai no Android
App Expo mínimo (dev build) com WebView em `claude.ai/login` → login por e-mail → `CookieManager.get('https://claude.ai')` → mostra se `sessionKey` existe (só o prefixo e o tamanho). **Critério:** obtém o cookie e um `fetch` do app para `/api/organizations` com ele devolve 200 (isso também valida o plano B).

### T7. Pareamento BLE com passkey
NimBLE com `setSecurityAuth(true,true,true)`, `DisplayOnly`, passkey no e-paper, characteristic `READ_AUTHEN`. App com `react-native-ble-plx` conecta e lê. **Critério:** o Android mostra o diálogo, o passkey certo funciona, o errado falha, e a reconexão depois de reboot dos dois lados não pede passkey.

### T8. (Antes da Fase 9) Uso da OpenAI
Verificar quais dados a Usage API / Costs API entrega com uma Admin key e se faz sentido uma "janela" (gasto do mês × limite). Define o primeiro provedor `backend`.
