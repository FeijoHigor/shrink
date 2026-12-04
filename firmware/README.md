# firmware

Firmware do painel (ESP32 + e-paper WeAct 4.2"). Agora na **Fase 1**: as 3 telas com dados de exemplo, no layout do canvas de design [shrink · telas e-paper](https://claude.ai/artifact/Lwpq3abBkfyKeQLf6C6VYK).

```
lib/gfx/       Canvas de 1 bit 400×300 (formas + texto UTF-8), sem Arduino
               fontes.cpp/.h: IBM Plex Mono em 1 bit, GERADO (não edite)
lib/telas/     Abas, Clima, Uso de IA, Tarefas, ícones; Fixtures.h = dados de exemplo
src/esp32/     main do painel: desenha no Canvas e copia o buffer para o GxEPD2
src/native/    main do PC: grava cada tela em PBM
tools/         gerar_fontes.py, telas.sh, fontes/ (TTF + licença OFL)
spikes/        testes isolados (bancada, T1…)
```

## Ver as telas no PC (sem placa)

```bash
firmware/tools/telas.sh
```

Gera `firmware/out/<tela>.png` (1×, igual ao painel) e `<tela>@3x.png` (ampliado). Para mexer num layout, edite `lib/telas/Telas.cpp`, rode de novo e compare com o artboard.

## Gravar no painel

```bash
cd firmware && pio run -e esp32 -t upload
```

Botões ◀ / ▶ trocam de tela. Pela serial: `1` `2` `3` vão direto para cada tela, `a` mostra Tarefas com atraso e `v` mostra Tarefas vazia.

## Fontes

Cada estilo do canvas (`.t1`, `.t2`, `.so`, `.n1`…) vira uma fonte em `tools/gerar_fontes.py`, com o mesmo tamanho em px e o mesmo letter-spacing. Os glifos passam por limiar em 128, como o filtro 0/1 do canvas. Para mudar um estilo ou o conjunto de glifos:

```bash
python3 firmware/tools/gerar_fontes.py
```

Precisa de Pillow. Os arquivos gerados vão para o git, então o build não depende de Python.

## Coordenadas

As posições em `Telas.cpp` são as dos `.dc.html`: `x` é o `left` e `y` é o **topo da caixa** CSS, não a linha de base. O conteúdo das telas fica num contêiner em `top: 16`, então somamos `TOPO`. Um pixel fica preto quando o centro dele cai dentro da forma.
