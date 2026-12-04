# Resultados dos spikes

## Bancada (2026-12-04)

Spike `firmware/spikes/bancada/`. Hardware sem a caixa, montado na mesa.

- **Chip:** ESP32-D0WD-V3, flash de 4 MB. Arduino core 3.3 (ESP-IDF 5.5), pela plataforma `espressif32` 8.0.0 já instalada.
- **Botões:** os dois ficam em 0 no boot. ESQ = GPIO 32 e DIR = 33, sem troca. Cada clique deu exatamente 2 bordas, sem bounce visível em 5 ms.
- **Tela:** o refresh completo leva 4,8 s. O parcial de 400 × 130 leva ~0,68 s.
- **Achado:** durante um refresh o `loop()` fica bloqueado (~0,7 s), e o soltar do botão só é lido depois. **A leitura dos botões tem que ser por timer ou ISR**, como pede a 05 §2. Ler no `loop` não serve.
- **Wi-Fi (scan, caixa aberta):** a rede de casa aparece a −54 a −59 dBm. Falta medir com a caixa fechada (T2).

## T1 · claude.ai pelo ESP32 (em andamento)

Spike `firmware/spikes/t1-claude/`. Usa `NetworkClientSecure::useBuiltinCACertBundle()`: o pacote de certificados já vem embutido no core 3.3, sem passo extra de build.

Primeira rodada (2026-12-04 00:33, rede de casa, RSSI −50 dBm):

| | `/api/organizations` | `/usage` |
|---|---|---|
| Status | 200 | 200 |
| Handshake TLS | 2,6 s | 2,6 s |
| Total | 5,7 s | 5,8 s |
| Corpo | 3,5 KB | 2,6 KB |

- Headers: `server: cloudflare`, `cf-ray …-GRU`. Nenhum desafio do Cloudflare.
- Heap: ~205 KB livre com Wi-Fi. O TLS consome ~47 KB no pico. O mínimo ficou em 142 KB. O maior bloco ficou em 102–110 KB.
- O JSON do `/usage` tem `five_hour` e `seven_day` (`utilization`, `utilization_precise`, `resets_at` com microssegundos e `+00:00`), além de muitos campos `null`, `limits[]`, `spend` e `seven_day_breakdown`. Para não guardar 2,6 KB, vale parsear com filtro do ArduinoJson.

**Falta:** rodar 24 h, com uma consulta a cada 5 min. Critério: ≥ 95% de 200 e nenhum 403 de desafio → plano A.

## T4 · refresh (parcial, 2026-12-04)

Firmware da Fase 1 (`firmware/src/esp32/main.cpp`), com os três modos de troca de tela e a escolha pela serial (`m`).

| | Tempo no painel (BUSY) | Total por troca |
|---|---|---|
| Completo (driver em modo rápido, `0xD7`) | 2,2 s | ~2,4 s (4,8 s no boot, porque faz dois) |
| Parcial da tela inteira | 0,57 s | **~0,85 s**, sem piscar |
| Antes (completo + `hibernate()` a cada troca) | 2,2 s | 4,8 s |

- O `hibernate()` depois de cada refresh forçava um reset + init a cada troca. No USB, usamos `powerOff()`. O `hibernate` fica para a bateria.
- O parcial do SSD1683 leva praticamente o mesmo tempo de painel qualquer que seja a área. Atualizar só a barra de abas não fica muito mais rápido que a tela toda.
- Política adotada (`firmware/lib/painel/PoliticaRefresh.h`): **toda troca é parcial**. O completo de limpeza roda sozinho depois de 2 min com a tela parada, se houve parcial. Também roda na próxima troca depois de 30 parciais seguidos, e no boot. Testado: 3 trocas a ~0,85 s e uma limpeza ociosa de 2,4 s.
- **Falta:** ver o fantasma depois de 10, 20 e 30 parciais seguidos para confirmar o limite de 30. A limpeza das 03:00 entra com o NTP (Fase 3).
