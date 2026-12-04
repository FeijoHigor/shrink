// Ícones 1 bit: mesma geometria do componente Icon.dc.html do canvas
// (grade de 32 para o clima, de 16 para os glifos de status), escalada para o tamanho pedido.
#include <initializer_list>
#include "Telas.h"

namespace {
const bool P = true, B = false;  // preto, branco

struct Grade {
  Canvas &c;
  float ox, oy, k;
  void C(float cx, float cy, float r, bool cor = P) { c.circulo(ox + cx * k, oy + cy * k, r * k, cor); }
  void R(float x, float y, float w, float h, bool cor = P) { c.retangulo(ox + x * k, oy + y * k, w * k, h * k, cor); }
  void Pol(std::initializer_list<float> pts, bool cor = P) {
    float v[32];
    int n = 0;
    for (float p : pts) {  // pares x,y
      v[n] = (n % 2 ? oy : ox) + p * k;
      n++;
    }
    c.poligono(v, n / 2, cor);
  }
};

// Nuvem de chuva/neve/garoa (cx 9, 17, 24). vazada = contorno de 2 px.
void nuvemChuva(Grade &g, bool vazada) {
  g.C(9, 14, 5); g.C(17, 10, 7); g.C(24, 14, 5); g.R(9, 14, 15, 5);
  if (vazada) { g.C(9, 14, 3, B); g.C(17, 10, 5, B); g.C(24, 14, 3, B); g.R(9, 14, 15, 3, B); }
}
}  // namespace

void desenhaIcone(Canvas &c, Icone ic, float x, float y, int tamanho) {
  bool grade16 = ic == Icone::Alerta || ic == Icone::TrianguloEsq || ic == Icone::TrianguloDir;
  Grade g{c, x, y, tamanho / (grade16 ? 16.0f : 32.0f)};
  switch (ic) {
    case Icone::Sol:
      g.C(16, 16, 7); g.C(16, 16, 5, B);
      g.R(15, 2, 2, 4); g.R(15, 26, 2, 4); g.R(2, 15, 4, 2); g.R(26, 15, 4, 2);
      g.R(6, 6, 2, 2); g.R(8, 8, 2, 2); g.R(24, 6, 2, 2); g.R(22, 8, 2, 2);
      g.R(6, 24, 2, 2); g.R(8, 22, 2, 2); g.R(24, 24, 2, 2); g.R(22, 22, 2, 2);
      break;
    case Icone::Lua:
      g.C(15, 17, 11); g.C(21, 12, 9, B);
      g.R(26, 4, 2, 2); g.R(22, 24, 2, 2); g.R(28, 18, 2, 2);
      break;
    case Icone::NubladoParcial:
      g.C(11, 11, 5); g.C(11, 11, 3, B);
      g.R(10, 1, 2, 3); g.R(1, 10, 3, 2); g.R(3, 3, 2, 2); g.R(5, 5, 2, 2);
      g.R(17, 3, 2, 2); g.R(15, 5, 2, 2); g.R(3, 17, 2, 2); g.R(5, 15, 2, 2);
      g.C(12, 21, 7, B); g.C(20, 17, 9, B); g.C(26, 21, 7, B);
      g.C(12, 21, 5); g.C(20, 17, 7); g.C(26, 21, 5); g.R(12, 21, 14, 5);
      g.C(12, 21, 3, B); g.C(20, 17, 5, B); g.C(26, 21, 3, B); g.R(12, 21, 14, 3, B);
      break;
    case Icone::Nublado:
      g.C(21, 10, 6); g.C(27, 14, 4); g.R(21, 14, 6, 4);
      g.C(8, 21, 7, B); g.C(15, 17, 9, B); g.C(22, 21, 7, B);
      g.C(8, 21, 5); g.C(15, 17, 7); g.C(22, 21, 5); g.R(8, 21, 14, 5);
      g.C(8, 21, 3, B); g.C(15, 17, 5, B); g.C(22, 21, 3, B); g.R(8, 21, 14, 3, B);
      break;
    case Icone::Neblina:
      g.R(4, 6, 20, 2); g.R(8, 11, 20, 2); g.R(4, 16, 24, 2); g.R(8, 21, 18, 2); g.R(4, 26, 16, 2);
      break;
    case Icone::Garoa:
      nuvemChuva(g, true);
      g.R(9, 23, 2, 2); g.R(17, 23, 2, 2); g.R(13, 28, 2, 2); g.R(21, 28, 2, 2);
      break;
    case Icone::Chuva:
      nuvemChuva(g, true);
      for (int x : {11, 17, 23}) { g.R(x, 22, 2, 2); g.R(x - 1, 24, 2, 2); g.R(x - 2, 26, 2, 2); }
      break;
    case Icone::ChuvaForte:
      nuvemChuva(g, false);
      for (int x : {9, 15, 21, 27})
        for (int i = 0; i < 5; i++) g.R(x - i, 21 + 2 * i, 2, 2);
      break;
    case Icone::Neve:
      nuvemChuva(g, true);
      g.R(8, 22, 2, 6); g.R(6, 24, 6, 2); g.R(22, 22, 2, 6); g.R(20, 24, 6, 2); g.R(15, 25, 2, 6); g.R(13, 27, 6, 2);
      break;
    case Icone::Tempestade:
      nuvemChuva(g, false);
      g.Pol({17, 20, 10, 27, 15, 27, 12, 32, 22, 24, 17, 24, 20, 20});
      g.R(17, 19, 4, 1, B);
      break;
    case Icone::Desconhecido:
      g.R(4, 4, 24, 24); g.R(6, 6, 20, 20, B);
      g.R(12, 9, 8, 2); g.R(10, 11, 2, 3); g.R(20, 11, 2, 5); g.R(16, 16, 4, 2); g.R(15, 17, 2, 3); g.R(15, 22, 2, 2);
      break;
    case Icone::Logo:
      g.R(3, 9, 8, 2); g.R(9, 3, 2, 8); g.R(21, 9, 8, 2); g.R(21, 3, 2, 8);
      g.R(3, 21, 8, 2); g.R(9, 21, 2, 8); g.R(21, 21, 8, 2); g.R(21, 21, 2, 8);
      g.R(13, 13, 6, 6);
      break;
    case Icone::Alerta:
      g.Pol({8, 0.5f, 15.5f, 15, 0.5f, 15});
      g.R(7, 5, 2, 5, B); g.R(7, 11, 2, 2, B);
      break;
    case Icone::TrianguloEsq: g.Pol({12, 2, 12, 14, 4, 8}); break;
    case Icone::TrianguloDir: g.Pol({4, 2, 4, 14, 12, 8}); break;
  }
}
