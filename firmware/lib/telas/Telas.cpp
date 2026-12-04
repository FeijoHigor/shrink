// Layouts das 3 telas e da barra de abas, transcritos de Main/Ia/Tarefas/Tabs.dc.html.
// O conteúdo de cada tela fica num contêiner em top:16, então y absoluto = 16 + top do .dc.html.
#include <stdio.h>
#include <string.h>
#include "Telas.h"
#include "fontes.h"

static const bool P = true, B = false;
static const float TOPO = 16;  // deslocamento do contêiner de conteúdo

// Maiúsculas para a sobrelinha (.so): ASCII e Latin-1 em UTF-8 (ã → Ã).
static void maiusculas(const char *s, char *out, size_t tam) {
  size_t o = 0;
  while (*s && o + 2 < tam) {
    unsigned char ch = (unsigned char)*s;
    if (ch >= 'a' && ch <= 'z') { out[o++] = ch - 32; s++; }
    else if (ch == 0xC3 && (unsigned char)s[1] >= 0xA0 && (unsigned char)s[1] <= 0xBE && (unsigned char)s[1] != 0xB7) {
      out[o++] = 0xC3; out[o++] = s[1] - 0x20; s += 2;
    } else out[o++] = *s++;
  }
  out[o] = 0;
}

static void sobrelinha(Canvas &c, float x, float y, const char *s) {
  char buf[96];
  maiusculas(s, buf, sizeof buf);
  c.texto(x, y, buf, SO);
}

// ---------------------------------------------------------------- abas (Tabs.dc.html)
// Pílula preta 388 × 28 em (6, 2), padding 3, 3 partes com gap 3. Atual = pílula branca;
// destacada = contorno branco de 2 px. Rótulo 14 px, 600 na atual/destacada.
void desenhaAbas(Canvas &c, Aba atual, Aba destaque) {
  static const char *rotulos[3] = {"Clima", "Uso de IA", "Tarefas"};
  c.retangulo(0, 0, 400, 32, B);
  c.retangulo(6, 2, 388, 28, P, 14);
  const float x0 = 9, w = (382 - 6) / 3.0f;
  for (int i = 0; i < 3; i++) {
    float x = x0 + i * (w + 3);
    bool cur = (int)atual == i, hi = (int)destaque == i;
    if (cur) c.retangulo(x, 5, w, 22, B, 11);
    else if (hi) c.contorno(x, 5, w, 22, 2, 11, B);
    const Fonte &f = (cur || hi) ? T1F : T1;
    float tw = Canvas::largura(rotulos[i], f);
    c.texto(x + (w - tw) / 2, 9, rotulos[i], f, cur ? P : B);
  }
}

// ---------------------------------------------------------------- clima (Main.dc.html)
void desenhaClima(Canvas &c, const DadosClima &d) {
  char b[48];
  sobrelinha(c, 12, TOPO + 26, d.cidade);
  desenhaIcone(c, d.icone, 12, TOPO + 48, 64);

  // Temperatura em N2 + anel de 12 px (traço 3) no lugar do "°".
  snprintf(b, sizeof b, "%d", d.temp);
  float tw = c.texto(86, TOPO + 46, b, N2);
  c.anel(86 + tw + 2 + 6, TOPO + 46 + 12 + 6, 6, 3);

  c.texto(196, TOPO + 50, d.condicao, T1F);
  snprintf(b, sizeof b, "Sensação %d°", d.sensacao);
  c.texto(196, TOPO + 70, b, T1);
  snprintf(b, sizeof b, "Mín %d° · Máx %d°", d.min, d.max);
  c.texto(196, TOPO + 90, b, T1);
  snprintf(b, sizeof b, "Chuva %d%%", d.chuva);
  c.texto(196, TOPO + 110, b, T1);
  c.texto(12, TOPO + 132, d.resumo, T2);

  // Previsão: caixa 376 × 116 com borda 2 e raio 16, 4 colunas de 90 px.
  const float bx = 12, by = TOPO + 160;
  c.contorno(bx, by, 376, 116, 2, 16);
  const float cy = by + 2 + 10;
  for (int i = 0; i < 4; i++) {
    const HoraClima &h = d.horas[i];
    float cx = bx + 2 + 6 + 90 * i + 45;
    c.texto(cx - Canvas::largura(h.rotulo, T1) / 2, cy, h.rotulo, T1);
    desenhaIcone(c, h.icone, cx - 16, cy + 18, 32);
    snprintf(b, sizeof b, "%d°", h.temp);
    c.texto(cx - Canvas::largura(b, T3) / 2, cy + 18 + 32 + 6, b, T3);
    snprintf(b, sizeof b, "%d%%", h.chuva);
    c.texto(cx - Canvas::largura(b, T1) / 2, cy + 18 + 32 + 6 + 22 + 4, b, T1);
  }
}

// ---------------------------------------------------------------- uso de IA (Ia.dc.html)
// Percentual em N1 + "%" em T3 alinhados pela linha de base, encostados em x = 388.
static void percentual(Canvas &c, float topo, int pct) {
  char b[12];
  if (pct < 0) snprintf(b, sizeof b, "-");
  else snprintf(b, sizeof b, "%d", pct);
  float wn = Canvas::largura(b, N1), wp = Canvas::largura("%", T3);
  float x = 388 - wn - wp;
  c.texto(x, topo, b, N1);
  float base = topo + N1.base / 256.0f;
  c.texto(x + wn, base - T3.base / 256.0f, "%", T3);
}

// Barra em pílula: borda 2, raio 10, 2 px de respiro, preenchimento com raio 6 (mín. 12 px).
static void barra(Canvas &c, float y, int pct) {
  c.contorno(12, y, 376, 20, 2, 10);
  if (pct <= 0) return;
  if (pct > 100) pct = 100;
  float w = 368.0f * pct / 100;
  if (w < 12) w = 12;
  c.retangulo(16, y + 4, (int)(w + 0.5f), 12, P, 6);
}

void desenhaIa(Canvas &c, const DadosIa &d) {
  sobrelinha(c, 12, TOPO + 26, "Claude");
  c.texto(12, TOPO + 54, "Sessão (5h)", T2);
  percentual(c, TOPO + 42, d.sessao);
  barra(c, TOPO + 94, d.sessao);
  if (d.resetSessao) c.texto(12, TOPO + 120, d.resetSessao, T1);

  c.texto(12, TOPO + 154, "Semana", T2);
  percentual(c, TOPO + 142, d.semana);
  barra(c, TOPO + 194, d.semana);
  if (d.resetSemana) c.texto(12, TOPO + 220, d.resetSemana, T1);
}

// ---------------------------------------------------------------- tarefas (Tarefas.dc.html)
// Linhas de 31 px a partir de y = 38: caixa 16 × 16 (borda 2, raio 5), texto 18 px 400
// cortado com "…", prazo em pílula de 22 px com contorno 1 px (atrasada: cheia e em negrito).
void desenhaTarefas(Canvas &c, const DadosTarefas &d) {
  if (d.n == 0) {
    const char *s = "Nada pendente.";
    c.texto(200 - Canvas::largura(s, T3) / 2, 150, s, T3);
    return;
  }
  const int MAX = 7;
  int n = d.n < MAX ? d.n : MAX;
  for (int i = 0; i < n; i++) {
    const Tarefa &t = d.itens[i];
    float y = TOPO + 22 + 31 * i;
    c.contorno(12, y + 7.5f, 16, 16, 2, 5);
    float fimTexto = 388;
    if (t.prazo && *t.prazo) {
      const Fonte &f = t.atrasada ? T1F : T1;
      float pw = Canvas::largura(t.prazo, f) + 18 + 2;
      float px = 388 - pw, py = y + 4.5f;
      if (t.atrasada) c.retangulo(px, py, pw, 22, P, 11);
      else c.contorno(px, py, pw, 22, 1, 11);
      c.texto(px + 10, py + 4, t.prazo, f, !t.atrasada);
      fimTexto = px - 8;
    }
    c.textoCortado(38, y + 6.5f, fimTexto - 38, t.texto, T2R);
  }
  int resto = d.total - n;
  if (resto > 0) {
    char b[40];
    snprintf(b, sizeof b, resto == 1 ? "+ %d tarefa no app" : "+ %d tarefas no app", resto);
    c.texto(388 - Canvas::largura(b, T1), TOPO + 250, b, T1);
  }
}

// ---------------------------------------------------------------- tela inteira
void desenhaTela(Canvas &c, Aba atual, const DadosTelas &d, Aba destaque) {
  c.limpar();
  desenhaAbas(c, atual, destaque);
  switch (atual) {
    case Aba::Clima: if (d.clima) desenhaClima(c, *d.clima); break;
    case Aba::Ia: if (d.ia) desenhaIa(c, *d.ia); break;
    case Aba::Tarefas: if (d.tarefas) desenhaTarefas(c, *d.tarefas); break;
    default: break;
  }
}
