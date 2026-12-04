#pragma once
#include <stdint.h>

// Fonte de 1 bit gerada por tools/gerar_fontes.py.
// Bitmap de cada glifo: linhas de (w+7)/8 bytes, bit mais alto = pixel mais à esquerda, 1 = tinta.
struct Glifo {
  uint32_t cp;      // code point Unicode
  uint32_t inicio;  // deslocamento em bits[]
  uint8_t w, h;
  int8_t ox, oy;  // canto superior esquerdo do bitmap em relação à origem (esquerda, linha de base)
};

struct Fonte {
  const uint8_t *bits;
  const Glifo *glifos;  // ordenados por cp
  uint16_t n;
  uint8_t px;         // font-size do CSS
  int16_t avanco;     // avanço em 1/256 px (monoespaçada)
  int16_t espaco;     // letter-spacing padrão do estilo, em 1/256 px
  int16_t base;       // em 1/256 px: linha de base a partir do topo da caixa CSS (line-height = font-size)
};
