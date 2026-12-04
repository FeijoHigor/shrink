#include "Canvas.h"
#include <math.h>
#include <string.h>

static inline int arred(float v) { return (int)floorf(v + 0.5f); }

void Canvas::limpar(bool preto) { memset(buf_, preto ? 0xFF : 0x00, TAMANHO); }

void Canvas::pixel(int x, int y, bool preto) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  uint8_t &b = buf_[y * BYTES_LINHA + (x >> 3)];
  uint8_t m = 0x80 >> (x & 7);
  if (preto) b |= m;
  else b &= ~m;
}

bool Canvas::ler(int x, int y) const {
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  return buf_[y * BYTES_LINHA + (x >> 3)] & (0x80 >> (x & 7));
}

uint32_t Canvas::crc32() const {
  uint32_t c = 0xFFFFFFFF;
  for (int i = 0; i < TAMANHO; i++) {
    c ^= buf_[i];
    for (int k = 0; k < 8; k++) c = (c >> 1) ^ (0xEDB88320 & (0 - (c & 1)));
  }
  return ~c;
}

// ---------------------------------------------------------------- formas
// Testa se o ponto (centro do pixel) está dentro de um retângulo de cantos arredondados.
static bool dentroRet(float px, float py, float x, float y, float w, float h, float r) {
  if (w <= 0 || h <= 0 || px < x || py < y || px > x + w || py > y + h) return false;
  if (r <= 0) return true;
  if (r > w / 2) r = w / 2;
  if (r > h / 2) r = h / 2;
  float cx = px < x + r ? x + r : (px > x + w - r ? x + w - r : px);
  float cy = py < y + r ? y + r : (py > y + h - r ? y + h - r : py);
  float dx = px - cx, dy = py - cy;
  return dx * dx + dy * dy <= r * r;
}

// Percorre os pixels de uma caixa limite chamando teste(centro).
template <typename F>
static void varre(Canvas &c, float x0, float y0, float x1, float y1, bool preto, F teste) {
  int ix0 = (int)floorf(x0), iy0 = (int)floorf(y0), ix1 = (int)ceilf(x1), iy1 = (int)ceilf(y1);
  if (ix0 < 0) ix0 = 0;
  if (iy0 < 0) iy0 = 0;
  if (ix1 > Canvas::W) ix1 = Canvas::W;
  if (iy1 > Canvas::H) iy1 = Canvas::H;
  for (int y = iy0; y < iy1; y++)
    for (int x = ix0; x < ix1; x++)
      if (teste(x + 0.5f, y + 0.5f)) c.pixel(x, y, preto);
}

void Canvas::retangulo(float x, float y, float w, float h, bool preto, float raio) {
  varre(*this, x, y, x + w, y + h, preto, [&](float px, float py) { return dentroRet(px, py, x, y, w, h, raio); });
}

void Canvas::contorno(float x, float y, float w, float h, float b, float raio, bool preto) {
  float ri = raio > b ? raio - b : 0;
  varre(*this, x, y, x + w, y + h, preto, [&](float px, float py) {
    return dentroRet(px, py, x, y, w, h, raio) && !dentroRet(px, py, x + b, y + b, w - 2 * b, h - 2 * b, ri);
  });
}

void Canvas::circulo(float cx, float cy, float r, bool preto) {
  varre(*this, cx - r, cy - r, cx + r, cy + r, preto, [&](float px, float py) {
    float dx = px - cx, dy = py - cy;
    return dx * dx + dy * dy <= r * r;
  });
}

void Canvas::anel(float cx, float cy, float r, float e, bool preto) {
  float ri = r - e;
  varre(*this, cx - r, cy - r, cx + r, cy + r, preto, [&](float px, float py) {
    float d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    return d2 <= r * r && d2 > ri * ri;
  });
}

void Canvas::poligono(const float *xy, int n, bool preto) {
  float x0 = xy[0], x1 = xy[0], y0 = xy[1], y1 = xy[1];
  for (int i = 1; i < n; i++) {
    x0 = fminf(x0, xy[2 * i]);
    x1 = fmaxf(x1, xy[2 * i]);
    y0 = fminf(y0, xy[2 * i + 1]);
    y1 = fmaxf(y1, xy[2 * i + 1]);
  }
  varre(*this, x0, y0, x1, y1, preto, [&](float px, float py) {
    bool dentro = false;  // par-ímpar
    for (int i = 0, j = n - 1; i < n; j = i++) {
      float xi = xy[2 * i], yi = xy[2 * i + 1], xj = xy[2 * j], yj = xy[2 * j + 1];
      if ((yi > py) != (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) dentro = !dentro;
    }
    return dentro;
  });
}

void Canvas::triangulo(float x0, float y0, float x1, float y1, float x2, float y2, bool preto) {
  float p[6] = {x0, y0, x1, y1, x2, y2};
  poligono(p, 3, preto);
}

void Canvas::linha(float x0, float y0, float x1, float y1, float lw, bool preto) {
  float m = lw / 2, dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
  varre(*this, fminf(x0, x1) - m, fminf(y0, y1) - m, fmaxf(x0, x1) + m, fmaxf(y0, y1) + m, preto,
        [&](float px, float py) {  // ponta reta (butt), como o padrão do SVG
          float t = l2 > 0 ? ((px - x0) * dx + (py - y0) * dy) / l2 : 0;
          if (t < 0 || t > 1) return false;
          float qx = x0 + t * dx - px, qy = y0 + t * dy - py;
          return qx * qx + qy * qy <= m * m;
        });
}

void Canvas::bitmap(int x, int y, const uint8_t *bits, int w, int h, bool preto) {
  int lb = (w + 7) / 8;
  for (int j = 0; j < h; j++)
    for (int i = 0; i < w; i++)
      if (bits[j * lb + (i >> 3)] & (0x80 >> (i & 7))) pixel(x + i, y + j, preto);
}

// ---------------------------------------------------------------- texto
uint32_t utf8Proximo(const char *&s) {
  uint8_t c = (uint8_t)*s++;
  if (c < 0x80) return c;
  int n = (c >= 0xF0) ? 3 : (c >= 0xE0) ? 2 : 1;
  uint32_t cp = c & (0x3F >> n);
  for (int i = 0; i < n && (*s & 0xC0) == 0x80; i++) cp = (cp << 6) | ((uint8_t)*s++ & 0x3F);
  return cp;
}

static const Glifo *achar(const Fonte &f, uint32_t cp) {
  int a = 0, b = f.n - 1;
  while (a <= b) {
    int m = (a + b) / 2;
    if (f.glifos[m].cp == cp) return &f.glifos[m];
    if (f.glifos[m].cp < cp) a = m + 1;
    else b = m - 1;
  }
  return nullptr;
}

static float passo(const Fonte &f, float extra) { return (f.avanco + f.espaco) / 256.0f + extra; }

float Canvas::largura(const char *s, const Fonte &f, float extra) {
  int n = 0;
  while (*s) { utf8Proximo(s); n++; }
  return n * passo(f, extra);
}

float Canvas::texto(float x, float y, const char *s, const Fonte &f, bool preto, float extra) {
  int base = arred(y + f.base / 256.0f);
  float caneta = 0, p = passo(f, extra);
  while (*s) {
    uint32_t cp = utf8Proximo(s);
    const Glifo *g = achar(f, cp);
    if (g && g->w) {
      const uint8_t *bits = f.bits + g->inicio;
      int gx = arred(x + caneta) + g->ox, gy = base + g->oy, lb = (g->w + 7) / 8;
      for (int j = 0; j < g->h; j++)
        for (int i = 0; i < g->w; i++)
          if (bits[j * lb + (i >> 3)] & (0x80 >> (i & 7))) pixel(gx + i, gy + j, preto);
    }
    caneta += p;
  }
  return caneta;
}

float Canvas::textoCortado(float x, float y, float maxW, const char *s, const Fonte &f, bool preto) {
  if (largura(s, f) <= maxW) return texto(x, y, s, f, preto);
  float p = passo(f, 0);
  if (maxW < p) return 0;  // não cabe nem o "…"
  int cabem = (int)((maxW - p) / p);  // reserva um caractere para "…"
  char buf[160];
  int o = 0;
  const char *q = s;
  for (int i = 0; i < cabem && *q && o < (int)sizeof buf - 8; i++) {
    const char *ini = q;
    utf8Proximo(q);
    while (ini < q) buf[o++] = *ini++;
  }
  while (o > 0 && buf[o - 1] == ' ') o--;  // não termina em espaço antes do "…"
  memcpy(buf + o, "\xE2\x80\xA6", 4);
  return texto(x, y, buf, f, preto);
}
