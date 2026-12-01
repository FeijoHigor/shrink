# shrink v1 — hardware

Carcaça impressa para **ESP32 DevKit 30 pinos** e **WeAct Studio e-paper 4.2" (preto e branco, SSD1683, 400×300)**, com 2 botões táteis 6×6.

```
hardware/
  cad/shrink_case.scad        modelo paramétrico (abra no OpenSCAD)
  cad/stl/                    peças prontas para fatiar
  cad/ref/                    modelo da placa da tela (gerado do STEP oficial)
  vendor/weact-epaper-4.2/    STEP, desenho da placa, datasheet do painel, exemplo da WeAct
```

Dimensões externas: **100,2 × 98,2 × 37,2 mm** (tela em paisagem, borda maior embaixo).

---

## 1. Ligações

### Tela → ESP32

O header 2×4 atrás da tela (silk "BUSY RES / D/C CS / SCL SDA / GND VCC"):

| Tela (pino) | ESP32   | Observação |
|-------------|---------|------------|
| 1 BUSY      | GPIO 4  | |
| 2 RES       | GPIO 16 | mesmo pino do exemplo da WeAct |
| 3 D/C       | GPIO 17 | |
| 4 CS        | GPIO 5  | SPI SS padrão |
| 5 SCL       | GPIO 18 | SPI SCK |
| 6 SDA       | GPIO 23 | SPI MOSI |
| 7 GND       | GND     | |
| 8 VCC       | **3V3** | não use o 5V/VIN |

### Botões

Cada botão tem uma perna no GPIO e a outra no **3V3** (ativo em nível alto):

| Botão     | ESP32   |
|-----------|---------|
| Esquerda  | GPIO 32 |
| Direita   | GPIO 33 |
| (outra perna de cada um) | 3V3 |

No firmware use `pinMode(32, INPUT_PULLDOWN)` / `pinMode(33, INPUT_PULLDOWN)`.

**Por que ligar no 3V3 e não no GND:** no ESP32 clássico, o "acordar do deep sleep com *qualquer* botão" (EXT1) só existe no modo `ESP_EXT1_WAKEUP_ANY_HIGH`. O modo `ANY_LOW` só existe nos S2/S3/C6. Os pinos 32 e 33 são RTC GPIO e funcionam para isso. Quando for implementar bateria, coloque um **resistor de 10 kΩ de cada GPIO para o GND**, porque os pulldowns internos desligam no deep sleep.

### Reservado para o encoder (v2)

GPIO 25 (CLK), 26 (DT) e 27 (SW) são todos RTC GPIO. Os 32/33 podem até ser reaproveitados para CLK/DT.

### Pinos a evitar

0, 2, 12 e 15 (strapping), 6–11 (flash) e 34–39 (só entrada, sem pull interno).
Os GPIO 16/17 só funcionam se o módulo for **ESP32-WROOM**. Se estiver escrito WROVER na lata metálica, me avise, porque nele esses pinos são da PSRAM.

```
  ESP32 DevKit                    WeAct 4.2" (header atrás, em cima)
 ┌───────────┐
 │ 3V3 ──────┼──────────────────── VCC
 │ GND ──────┼──────────────────── GND
 │ G23 ──────┼──────────────────── SDA
 │ G18 ──────┼──────────────────── SCL
 │ G5  ──────┼──────────────────── CS
 │ G17 ──────┼──────────────────── D/C
 │ G16 ──────┼──────────────────── RES
 │ G4  ──────┼──────────────────── BUSY
 │           │
 │ G32 ──────┼──[BOTÃO ESQ]──┐
 │ G33 ──────┼──[BOTÃO DIR]──┤
 │ 3V3 ──────┼───────────────┘   (10k de G32→GND e G33→GND quando tiver bateria)
 └───────────┘
```

Dois fios precisam sair do 3V3 (tela e botões). Junte-os num jumper em "Y" ou solde uma emenda.

---

## 2. Peças para imprimir

| Arquivo | Qtd | Orientação na mesa | Suporte |
|---------|-----|--------------------|---------|
| `shrink_teste_frente.stl` | 1 | já vem deitado | não, ~10 min (furos e janela) |
| `shrink_teste_esp32.stl` | 1 | já vem deitado | não, ~30 min: pedaço da caixa com o berço do ESP32 e o furo do USB-C, para testar sem paquímetro |
| `shrink_frente.stl`  | 1 | face da tela para baixo (já vem assim) | não, **imprima antes da caixa**: é o teste de encaixe do vidro |
| `shrink_caixa.stl`   | 1 | fundo na mesa (já vem assim) | não |
| `shrink_botao.stl`   | 2 | aba para baixo (já vem assim) | não, poucos minutos |
| `shrink_suporte.stl` | 1 | deitado de lado (já vem assim) | não |

Configuração sugerida (Bambu Studio): PLA ou PETG, camada 0,2 mm, 3 paredes, 15% de preenchimento. Para a frente, deixe o *seam* fora da face visível e use primeira camada lisa (placa texturizada dá um acabamento bonito).

Também vai precisar de:
- **4 parafusos M3 × 12 escareados** (cabeça chata, DIN 965/ISO 10642). Eles atravessam moldura → placa da tela → pilar e seguram tudo junto.
- 8 jumpers dupont fêmea-fêmea (tela) e 3 para os botões (as perninhas dos botões vão soldadas num fio dupont).
- Cola quente, para travar os botões no berço.

---

## 3. Montagem

1. **Teste rápido (10 min).** Imprima `shrink_teste_frente` e apoie a tela por cima. Os 4 furos devem coincidir com os furos M3 da placa, e a janela deve emoldurar a área de pixels com ~0,6 mm de sobra.
2. **Teste de verdade: a moldura.** Imprima `shrink_frente`, deite-a com a face da tela para baixo e encaixe a tela por cima, com o vidro para baixo e o flat do lado da borda maior. Prenda com os M3 e porcas, ou só segure com a mão. Confira três coisas:
   - o vidro **não encosta** na moldura (deve sobrar ~0,4 mm);
   - os 4 apoios redondos encostam **só na placa verde**, fora do vidro;
   - a janela cobre só a borda dos pixels.

   Se algo falhar, ajuste `gap_front`, `boss_d`, `aa` ou `win_m` e reimprima antes de fazer a caixa.
3. **Botões.** A tecla tem uma aba (o "flange") com um lado reto. Desça cada tecla pelo bolso do berço com a haste virada para a parede e o **lado reto da aba para o fundo da caixa**, cerca de 1 mm afastada da parede. Na altura do furo, deslize-a para a frente até a haste sair pela parede e a aba encostar nela por dentro. Depois, solde um fio dupont em cada perninha dos botões, desça cada botão no bolso atrás da tecla (haste virada para ela) e trave com um pingo de cola quente atrás, sem deixar a cola chegar na tecla.
4. **Ligue todos os jumpers no ESP32 antes de assentá-lo.** Os pinos dele ficam virados para baixo, entre as travessas, e depois que a placa está no lugar não dá mais para alcançá-los. Encaixe nele os 8 fios da tela, os 2 dos botões e o 3V3 em "Y".
5. **ESP32.** Deite a placa com o módulo para cima e os pinos (já com os jumpers) para baixo, apoiada nas duas travessas, com o **USB virado para a lateral direita**, alinhado ao recorte.
6. **Tela.** Encaixe as 8 pontas soltas no header atrás da tela e apoie a placa nos 4 pilares, com o vidro para cima e o lado do flat embaixo.
7. **Moldura.** Coloque a moldura por cima (a aba entra por dentro da caixa) e aperte os 4 M3 × 12 **sem forçar**.
8. Encaixe a caixa no suporte.

Com a caixa fechada, a placa da tela fica logo acima do ESP32 (1–3 mm), então ele não tem como sair do berço.

---

## 4. Meça antes de imprimir a caixa

O modelo usa valores típicos. Confira com paquímetro e troque no `.scad` se for diferente:

| Parâmetro | Padrão | O que é |
|-----------|--------|---------|
| `esp_l`, `esp_w` | 51,5 × 28,5 | placa do ESP32 (as de 30 pinos variam de 48 a 52 mm) |
| `esp_cy` | 46 | altura do ESP32 dentro da caixa |
| `usb_cut` | 10 × 4,6 | recorte oblongo do USB-C. Só o metal do plugue (8,25 × 2,4) atravessa a parede; a capa do cabo fica do lado de fora. Se o conector da sua placa for mais recuado que ~1 mm da ponta, confira se o plugue ainda encaixa até o fim |
| `sw`, `sw_h` | 6 / 5 | corpo do botão e altura total (corpo + haste) |
| `dupont_drop` | 21,5 | espaço abaixo do ESP32 para header + dupont + curva do fio |
| `lip_clr` | 0,25 | folga da aba da moldura (aumente se ficar apertado) |
| `panel_t` / `gap_front` | 1,35 / 1,75 | altura da superfície do vidro acima da placa verde. Meça e use `gap_front` = medida + 0,3 a 0,4 |
| `boss_d` | 5,5 | apoio da moldura. A borda fica a ~0,85 mm do vidro. Meça a distância do centro do furo M3 até o vidro (o modelo assume 3,6 mm) |

A placa da tela, os furos e os componentes vêm do STEP oficial da WeAct (`vendor/`). Só a posição e a altura do **vidro** vêm do desenho em PDF, porque o vidro não está no STEP. Por isso vale a medição acima.

---

## 5. Editar e regerar

```bash
cd hardware/cad && flatpak run --filesystem=$PWD org.openscad.OpenSCAD shrink_case.scad
```

Na interface, abra **Window → Customizer**, troque `part` e exporte com **F6** e depois **F7**. Pela linha de comando:

```bash
cd hardware/cad && for p in frente caixa botao suporte teste_frente; do flatpak run --filesystem=$PWD org.openscad.OpenSCAD -o stl/shrink_$p.stl -D "part=\"$p\"" shrink_case.scad; done
```

### Checagem de colisão

As partes `colisao_*` cruzam a carcaça com o modelo 3D oficial da placa, com o vidro modelado a partir do PDF, (e com os modelos simplificados do ESP32 e dos botões). O resultado tem que sair vazio ou com espessura zero, que é só superfície encostada. Use depois de mudar qualquer medida.

---

## 6. Pontos conhecidos da v1

- A caixa impressa ficou com o encaixe um pouco fora do justo, mas deu para montar. Na v2, anotar exatamente onde ficou folgado ou apertado (moldura × caixa, ESP32 no berço, teclas) e corrigir as folgas (`lip_clr`, guias do ESP32, `cap_d`).
- A caixa tem 37 mm de espessura por causa dos jumpers dupont embaixo do ESP32. Soldando os fios direto, dá para baixar `dupont_drop` para ~4 e a caixa cai para ~20 mm.
- Não há espaço para bateria. Fica para a v2, junto com o encoder.
- A antena do ESP32 fica embaixo da placa da tela, então o alcance de Wi-Fi/BLE pode cair. Com a caixa fechada, teste o RSSI do Wi-Fi e a distância de pareamento BLE.
- O suporte inclina a tela 15° para trás (`tilt`).
