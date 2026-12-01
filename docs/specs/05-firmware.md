# 05 · Firmware

Plataforma: PlatformIO, `platform = pioarduino` (Arduino core 3.x / ESP-IDF 5.x), `board = esp32dev`, tabela de partições **própria** em `firmware/partitions.csv` (abaixo). Ambientes: `dev` (logs verbosos, segredos opcionais via `secrets.h` fora do git), `release` e `native` (testes de parse e layout no PC).

**Partições (flash de 4 MB)** [SUPOSIÇÃO: o `min_spiffs.csv` padrão do core traz só ~20 KB de NVS, o que é apertado para bonds + Wi-Fi + segredos. Conferir no pacote instalado na Fase 0]:

| Nome | Tipo | Offset | Tamanho | Uso |
|---|---|---|---|---|
| nvs | data/nvs | 0x9000 | 0x10000 (64 KB) | config, segredos, bonds NimBLE, driver Wi-Fi |
| otadata | data/ota | 0x19000 | 0x2000 | |
| app0 | app/ota_0 | 0x20000 | 0x1E0000 (1,875 MB) | |
| app1 | app/ota_1 | 0x200000 | 0x1E0000 | |
| cache | data/littlefs | 0x3E0000 | 0x20000 (128 KB) | `/telas.json`, `/uso_<provedor>.bin` (blobs grandes reescritos com frequência ficam fora da NVS) |

Pinos (de [`hardware/README.md`](../../hardware/README.md)): tela BUSY 4, RES 16, D/C 17, CS 5, SCK 18, MOSI 23. Botões em 32 (esq) e 33 (dir), ativos em nível alto, com `INPUT_PULLDOWN`.

## 1. Máquina de estados

```
            ┌──────────┐
  reset ───►│   BOOT   │ init display, NVS, desenha cache (se houver)
            └────┬─────┘
     sem wifi/token │            com wifi + token
          ┌─────────┴──────────┐
          ▼                    ▼
 ┌─────────────────┐   ┌───────────────┐  timer / SYNC / fim de BLE   ┌────────────────┐
 │ PROVISIONAMENTO │   │    NORMAL     │─────────────────────────────►│ SINCRONIZANDO  │
 │ BLE ligado      │   │ telas, botões │◄─────────────────────────────│ BLE desligado  │
 │ tela de boas-   │   │ (BLE opcional │      sucesso ou falha parcial│ Wi-Fi→NTP→claim│
 │ vindas/passkey  │   │  em janela)   │                              │ →telas→provedor│
 └───────┬─────────┘   └──────┬────────┘                              │ →status        │
         │ wifi.set ok +      │ DISPOSITIVO_REVOGADO                 └───────┬────────┘
         │ device.pair +      │ ou reset de fábrica                           │ falha grave
         │ BLE desconectou    ▼                                               ▼
         │          (volta a PROVISIONAMENTO)                       ┌──────────────────┐
         └──────────► SINCRONIZANDO (claim) ──ok──► NORMAL          │       ERRO       │
                                                                    │ tela de erro +   │
                                                                    │ reboot em 60 s   │
                                                                    └──────────────────┘
```

| Estado | Entra quando | Faz | Sai para |
|---|---|---|---|
| `BOOT` | Reset/power-on (no futuro, wake de deep sleep) | Init NVS e display. Se `cache/telas` existir, **desenha a última tela imediatamente** (refresh completo). Lê a causa do wake (EXT1/timer). | `PROVISIONAMENTO` se faltar `wifi/ssid` ou `device/token`. Senão `SINCRONIZANDO`. |
| `PROVISIONAMENTO` | Dispositivo novo, token revogado, reset de fábrica | Liga o BLE com janela de pareamento aberta e sem timeout. Mostra "Abra o app shrink → Adicionar painel · shrink-A1B2". Mostra o passkey quando pedido. Botões: SYNC reabre a janela, o resto é ignorado. | `SINCRONIZANDO` quando houver Wi-Fi + `device/codigo` e o BLE desconectar |
| `NORMAL` | Fim de uma sincronização | Navegação, timers, refresh por mudança de conteúdo. Pode ter uma **janela BLE** ativa (após SYNC por 120 s, ou com o Claude em `reconectar`, até o próximo sync). | `SINCRONIZANDO` (timer, SYNC, ou BLE desconectou depois de comandos) |
| `SINCRONIZANDO` | Ver acima | Com BLE **desligado**: ① Wi-Fi (timeout 15 s) ② NTP, se a hora não for válida ou tiver > 6 h ③ claim, se houver código pendente ④ `GET /device/screens` ⑤ provedores locais vencidos (Claude) ⑥ `POST /device/status` ⑦ redesenha se o conteúdo mudou. Cada passo falha de forma isolada e não impede os seguintes (exceto o ①). Mostra o ícone ⟳ na barra de status só quando foi um SYNC manual. | `NORMAL`. `PROVISIONAMENTO` se o backend responder `401 DISPOSITIVO_REVOGADO` (apaga só `device/token`) ou o claim falhar com 409. Outro 401 = erro transitório com backoff. `ERRO` em falha grave. |
| `ERRO` | Display não responde (BUSY > 10 s), heap mínimo < 25 KB, NVS corrompida, panic recorrente (3 boots em 5 min) | Desenha "Erro E0x · reiniciando em 60 s" (se o display funcionar) e loga na serial | Reboot. No 3º boot seguido em `ERRO`, fica parado mostrando o código até um SYNC manual. |

**Laço principal (USB):** a cada 20 ms ele processa a fila de entrada, o BLE e os timers. Fora de eventos, chama `delay()` com o modem em `WIFI_PS_MIN_MODEM`. Toda a lógica de rede fica numa função `ciclo()` que roda até o fim. **No modo bateria (futuro)**, o mesmo `ciclo()` é chamado após o wake e é seguido de `esp_deep_sleep_start()` com timer + EXT1, sem mudar a lógica.

**Watchdog:** task WDT de 30 s no laço principal e timeout em toda chamada HTTP (conexão 10 s, leitura 10 s).
**Logs:** pela serial, com segredos mascarados (`sk-ant-sid01-****`, a senha nunca aparece).

### Orçamento de memória [SUPOSIÇÃO: valores típicos, a medir no teste T5]
| Item | Heap |
|---|---|
| Wi-Fi ativo | ~50 KB |
| Handshake TLS (mbedTLS, pico) | ~40–50 KB |
| NimBLE inicializado | ~40–60 KB |
| Framebuffer GxEPD2 (400×300/8) | 15 KB (estático) |
| JSON das telas (6 KB de corpo + documento ArduinoJson) | ~12 KB |
Por isso, BLE e TLS nunca ficam ativos ao mesmo tempo: `NimBLEDevice::deinit(true)` antes de qualquer TLS. Meta: `heapMinimo` > 40 KB em 72 h.

## 2. Entrada

### Eventos abstratos
```cpp
enum class Evento : uint8_t { Proxima, Anterior, Confirmar, Sincronizar, PedirReset };
class InputSource { public: virtual void iniciar() = 0; virtual bool proximo(Evento& e) = 0; };
```
A UI só conhece `Evento`. Implementações:

| Ação física | `ButtonInput` (v1) | `EncoderInput` (v2) |
|---|---|---|
| Destacar próxima | clique ▶ (dir) | girar horário (1 detent) |
| Destacar anterior | clique ◀ (esq) | girar anti-horário |
| Confirmar troca | segurar ◀ **ou** ▶ por 700 ms | clique no eixo |
| Sincronizar | segurar ◀+▶ por 2 s | segurar o eixo 2 s |
| Pedir reset | segurar ◀+▶ por 10 s | segurar o eixo 10 s |

### Tempos dos botões
| Parâmetro | Valor | Observação |
|---|---|---|
| Amostragem | 5 ms (timer) | ou ISR + timer de debounce |
| Debounce | 25 ms estável | |
| Janela de acorde | **80 ms** | Depois do 1º aperto, espera 80 ms para ver se o outro botão entra. Se entrar, é acorde. |
| Clique | soltar antes de 500 ms | dispara **ao soltar** |
| Segurar (1 botão) | **700 ms** | dispara **ao atingir** o tempo, ainda pressionado (feedback imediato). Soltar depois disso não gera clique. |
| Acorde → Sincronizar | **2000 ms** com os dois pressionados | dispara ao atingir. Soltar antes não faz nada. |
| Acorde → Pedir reset | **10 s** | mostra a tela "Apagar tudo? Segure um botão para confirmar · clique para cancelar". Expira em 15 s e cancela. |
| Bloqueio pós-gesto | até os dois serem soltos | evita clique fantasma ao soltar um acorde |
| Timeout do destaque | **10 s** sem eventos | o destaque volta para a tela atual (refresh parcial da barra de abas) |
| Fila | 8 eventos | durante um refresh (bloqueante), os eventos acumulam e `Proxima`/`Anterior` seguidos são somados num deslocamento só |

**Semântica:**
- `Proxima`/`Anterior` só movem o **destaque** (circular). Nenhuma troca de conteúdo acontece.
- `Confirmar` com destaque ≠ atual troca de tela. Com destaque = atual, força um **refresh completo** da tela atual (limpa ghosting).
- Na tela "Apagar tudo?", `Confirmar` (segurar qualquer botão, ou clicar no eixo do encoder) executa, e `Proxima`/`Anterior` (qualquer clique ou giro) cancelam. A UI nunca depende de saber qual botão físico foi usado.

**Wake por botão (futuro):** no boot, `esp_sleep_get_ext1_wakeup_status()` diz qual pino acordou. O gesto começa em t = 0 (o tempo de boot conta como tempo pressionado) e segue lendo o nível real do GPIO, para que o aperto que acordou não se perca. Pré-requisito de hardware: 10 kΩ de GPIO 32/33 para o GND.

## 3. Política de refresh

[SUPOSIÇÃO] Tempos do GDEY042T81: completo ~3–4 s (pisca), parcial ~0,5–1 s. Medir no teste T4.

| Situação | Tipo | Região |
|---|---|---|
| Boot com cache | completo | tela toda |
| Troca de tela (confirmar) | **configurável** (`MODO_TROCA`), decidido vendo no hardware no T4 | tela toda |
| Destaque (clique) | parcial | barra de abas (400 × 28, y 272–299) |
| Dado novo na tela visível | parcial | tela toda (janela cheia, com `setPartialWindow(0,0,400,300)`) |
| Dado novo em tela não visível | **nenhum** | só atualiza a RAM e o cache |
| Banner de janela BLE / ícone de sync | parcial | barra de status (400 × 24) |
| Manutenção | completo | depois de **20 parciais**, ou às **03:00** se houve qualquer parcial desde o último completo |
| Confirmar na própria tela | completo | tela toda |

**Troca de tela: decidir no hardware.** O firmware implementa três modos, escolhidos por `build_flag` (e depois por config do backend) para comparar lado a lado no T4:
- `completo`: sempre refresh completo. Pisca ~3–4 s, sem ghosting.
- `parcial`: sempre parcial da tela toda. Rápido e sem piscar, com o completo de manutenção a cada N parciais.
- `misto`: parcial nas trocas, com um completo a cada K trocas ou quando o ghosting acumulado (contador de parciais) passar de N.

Critério de escolha: legibilidade depois de 20 trocas seguidas, tempo percebido e, pensando na bateria, energia por troca. Fica registrado em `resultados-spikes.md`.

**Sem mudança, sem refresh:** a tela é renderizada no framebuffer, calcula-se o CRC32 dos 15 KB e o refresh só acontece se o CRC for diferente do último desenhado. Isso cobre de uma vez o ETag igual, o snapshot do Claude igual e o texto relativo que não mudou.

**Textos que mudam com o tempo** (para não gerar refresh a cada minuto):
- Reset do Claude: `"reseta às 16:00 · em 2 h"`. Granularidade: ≥ 2 dias → `em N dias`, ≥ 2 h → `em N h`, ≥ 10 min → `em N h MM min` arredondado para 10 min, < 10 min → `em instantes`. Para o reset semanal, a parte absoluta mostra o dia: `"reseta sex 03:00"`.
- Idade do dado: **só aparece quando o dado está velho** (> 2 × o intervalo da fonte). Por exemplo, `"há 40 min"` arredondado para 10 min ou `"há 3 h"`. Um dado fresco não mostra hora nenhuma.
- Não há relógio na tela no MVP.

**Depois de cada refresh:** `display.hibernate()`. [SUPOSIÇÃO / teste T4] Depois da hibernação, e mais ainda depois de um deep sleep, a RAM "anterior" do controlador pode ter se perdido. Para fazer um parcial correto, o firmware re-renderiza o último conteúdo (a partir do cache ou da RTC) e o grava como imagem anterior antes do parcial. Se não funcionar, o primeiro desenho depois do wake é completo.

## 4. Frequência de atualização

| Dado | Origem | Intervalo (USB) | Intervalo (bateria, futuro) | Redesenha se |
|---|---|---|---|---|
| Telas (clima + tarefas + config) | backend | `intervaloSyncS` = **300 s** | 1800 s | ETag mudou **e** a tela está visível |
| Clima (no backend) | Open-Meteo | cache de 30 min | igual | — |
| Uso do Claude | claude.ai | `intervaloClaudeS` = **300 s** (mínimo) | 900 s | CRC mudou (só na tela IA) |
| Texto relativo do reset | local | avaliado a cada 60 s | a cada wake | string arredondada mudou e a tela IA está visível |
| NTP | pool.ntp.org | a cada 6 h e ao conectar | a cada 24 h | — |
| Status ao backend | — | a cada sync | a cada sync | — |
| Refresh completo de manutenção | — | 03:00 / 20 parciais | idem | — |

Pior caso esperado na tela IA: 1 parcial a cada 10 min (texto relativo) + 1 por mudança de percentual. Tarefas: uma edição no app aparece em até **5 min** (ou na hora, com SYNC manual).

Jitter: ±10% em todos os intervalos, para não bater sempre no mesmo segundo.

## 5. Layouts (400 × 300, P&B, paisagem)

**Fontes** (U8g2_for_Adafruit_GFX, variantes `_tf`, Latin-1 com acentos):
- `T1` `u8g2_font_helvR10_tf` (~10 px), legendas
- `T2` `u8g2_font_helvR14_tf` (~14 px), texto corrido
- `T3` `u8g2_font_helvB18_tf` (~18 px), títulos e percentuais
- `N1` `u8g2_font_logisoso42_tn` e `N2` `u8g2_font_logisoso58_tn`, números grandes. As variantes `_tn` **não têm `°` nem `%`**, então esses símbolos são desenhados à parte (círculo de 6 px e `%` em T3).

Ícones do clima: bitmaps 1-bit de 64×64 e 32×32 em `PROGMEM`, um por valor de `icone`.

### Moldura comum
```
y=0   ┌──────────────────────────────────────────────────────────────┐
      │ Clima                             ⚠  ⌁̸  BT   há 40 min        │  barra de status (24 px): título T2 à esquerda;
y=24  ├──────────────────────────────────────────────────────────────┤  à direita, só o que for relevante
      │                                                              │
      │                     área de conteúdo                         │  y 25–271 (247 px)
      │                                                              │
y=272 ├────────────────────┬────────────────────┬────────────────────┤
      │▓▓▓▓▓ Clima ▓▓▓▓▓▓▓▓│    Uso de IA       │ ┌──  Tarefas  ──┐  │  abas (28 px), 3 × 133 px
y=299 └────────────────────┴────────────────────┴─└───────────────┘──┘
         atual = invertida      normal              destacada = borda 2 px
```
Ícones da barra de status: `⚠` (algum erro de tela/provedor), Wi-Fi riscado (sem Wi-Fi), `BT` (janela BLE aberta, sem contagem regressiva, para não gerar refresh), idade do dado da tela atual quando velho.

### Tela Clima
```
  ┌──────────────────────────────────────────────────────────────┐
  │ São Paulo                                                    │ y≈44  T2
  │ ┌────────┐                       Parcialmente nublado        │ x=12 ícone 64×64 (y 52–116)
  │ │ ícone  │   24°                 Sensação 25°                │ temp N2 em x=90, baseline y=116
  │ │ 64×64  │                       Mín 18° · Máx 27°           │ coluna direita x=230, T2, linhas 22 px
  │ └────────┘                       Chuva 40%                   │
  │ Chuva fraca à tarde                                          │ y≈150 T2 (resumo)
  │ ───────────────────────────────────────────────────────────  │ y=162
  │    15h         18h         21h         00h                   │ 4 colunas de 94 px, T1
  │    [32]        [32]        [32]        [32]                  │ ícones 32×32 (y 186–218)
  │    26°         23°         20°         19°                   │ T3
  │    10%         60%         40%         10%                   │ T1 (chuva)
  └──────────────────────────────────────────────────────────────┘
```
Com `erro = SEM_LOCALIZACAO`, mostra no centro: "Defina a localização no app".

### Tela Uso de IA (Claude)
```
  ┌──────────────────────────────────────────────────────────────┐
  │ Claude                                                       │ y≈44 T3
  │ Sessão (5h)                                          23%     │ y≈80 rótulo T2 · % em N1 alinhado à direita (x=388)
  │ ┌██████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░┐         │ barra x 12–388, y 92–112, borda 2 px, preenchimento proporcional
  │ reseta às 16:00 · em 2 h                                     │ y≈134 T1
  │                                                              │
  │ Semana                                               61%     │ y≈180
  │ ┌██████████████████████████████░░░░░░░░░░░░░░░░░░░░┐        │ y 192–212
  │ reseta sex 03:00 · em 3 dias                                 │ y≈234 T1
  └──────────────────────────────────────────────────────────────┘
```
- Sem dado em uma janela (`pct = -1`): a barra fica tracejada e o texto mostra "—".
- `status = reconectar`: o conteúdo é substituído por um `!` grande (N1), "Claude desconectado" (T3), "Abra o app e reconecte" e "Segure ◀▶ 2 s perto do celular" (T2).
- `status = bloqueado` ou `erro`: mantém as barras com o último valor e mostra a idade na barra de status + `⚠`.
- Vários provedores (futuro): até 2 por tela, com bloco compacto (1 linha + barra) por janela. Mais de 2 viram mais telas do tipo `ia`.

### Tela Tarefas
```
  ┌──────────────────────────────────────────────────────────────┐
  │ ☐ Pagar boleto do condomínio                    ▓ 23/11 ▓    │ linhas de 30 px a partir de y=30, até 7 linhas
  │ ☐ Revisar PR do backend                            hoje      │ caixa 14×14 em x=12; texto T2 em x=34, truncado com "…"
  │ ☐ Comprar M3 × 12 escareado                       amanhã     │ prazo T1 alinhado à direita (x=388)
  │ ☐ Ligar para o dentista                             qui      │ atrasada = prazo invertido (fundo preto)
  │ ☐ …                                                          │
  │                                                              │
  │                                     + 2 tarefas no app       │ y≈258 T1, só quando total > exibidas
  └──────────────────────────────────────────────────────────────┘
```
Vazia: "Nada pendente." centralizado (T3). O texto é truncado por largura em pixels, com "…" no fim.

### Telas de sistema
| Tela | Conteúdo |
|---|---|
| Boas-vindas (provisionamento) | Logo "shrink" (T3), "Abra o app e toque em **Adicionar painel**", "Nome: shrink-A1B2" |
| Passkey | "Digite no celular" (T2) + código em N2 `482 913` + "expira em 30 s" |
| Conectando | "Conectando a 'Casa'…" (parcial) |
| Pareado | "Pronto! Carregando suas telas…" |
| Dispositivo removido | "Este painel foi removido da sua conta. Abra o app para parear de novo." → `PROVISIONAMENTO` |
| Apagar tudo? | "Apagar Wi-Fi, conta e Claude? Segure um botão para confirmar · clique para cancelar" |
| Erro | "Erro E03 · reiniciando em 60 s" |

Códigos de erro: `E01` display, `E02` NVS, `E03` heap baixo, `E04` boot em loop.
