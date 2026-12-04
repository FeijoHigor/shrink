#pragma once
// Canvas de 1 bit, 400 × 300, do mesmo jeito que o painel mostra.
// Sem Arduino: o mesmo código desenha no ESP32 e no PC (ambiente native → PNG).
//
// Buffer: linhas de 50 bytes, bit mais alto = pixel mais à esquerda, 1 = preto.
// É o formato de Adafruit_GFX::drawBitmap, e o CRC32 dele decide se a tela mudou.
//
// Geometria em float, nas mesmas coordenadas CSS do canvas de design. Um pixel é
// pintado quando o centro dele cai dentro da forma; isso imita o filtro 0/1 do canvas
// (o navegador desenha com anti-aliasing e o limiar corta em 50%).

#include <stddef.h>
#include <stdint.h>
#include "Fonte.h"

class Canvas {
 public:
  static const int W = 400, H = 300, BYTES_LINHA = W / 8, TAMANHO = BYTES_LINHA * H;

  void limpar(bool preto = false);
  void pixel(int x, int y, bool preto);
  bool ler(int x, int y) const;
  const uint8_t *buffer() const { return buf_; }
  uint32_t crc32() const;

  // Formas (cantos e bordas como no CSS: box-sizing border-box).
  void retangulo(float x, float y, float w, float h, bool preto = true, float raio = 0);
  void contorno(float x, float y, float w, float h, float borda, float raio = 0, bool preto = true);
  void circulo(float cx, float cy, float r, bool preto = true);
  void anel(float cx, float cy, float r, float espessura, bool preto = true);
  void triangulo(float x0, float y0, float x1, float y1, float x2, float y2, bool preto = true);
  void poligono(const float *xy, int n, bool preto = true);
  void linha(float x0, float y0, float x1, float y1, float largura, bool preto = true);

  // Texto em UTF-8. y = topo da caixa CSS (line-height = font-size), como nos .dc.html.
  // espacoExtra soma ao letter-spacing do estilo (em px). Devolve a largura CSS desenhada.
  float texto(float x, float y, const char *s, const Fonte &f, bool preto = true, float espacoExtra = 0);
  static float largura(const char *s, const Fonte &f, float espacoExtra = 0);
  // Desenha cortando com "…" para caber em maxW (como text-overflow: ellipsis).
  float textoCortado(float x, float y, float maxW, const char *s, const Fonte &f, bool preto = true);
  // Bitmap 1 bit (mesmo formato do buffer), 1 = tinta.
  void bitmap(int x, int y, const uint8_t *bits, int w, int h, bool preto = true);

 private:
  uint8_t buf_[TAMANHO];
};

// Ajudante de UTF-8: lê um code point e avança o ponteiro.
uint32_t utf8Proximo(const char *&s);
