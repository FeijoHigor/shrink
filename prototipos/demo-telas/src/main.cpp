// shrink · demo das telas no e-paper (WeAct 4.2", SSD1683, 400x300).
// Desenha as telas do canvas de design com dados fixos, para ver no painel
// real como fica a tipografia U8g2 e os ícones de 1 bit.
//
// Sem botões ainda: usa o botão BOOT (GPIO 0) da placa e o monitor serial.
//   BOOT ........ próxima tela
//   serial 'n' .. próxima tela        '1'..'8' vai direto para a tela
//   serial 'h' .. anda o destaque da barra de abas (refresh parcial)
//   serial 'f' .. troca de tela com refresh completo (padrão)
//   serial 'p' .. troca de tela com refresh parcial
//   serial 'a' .. liga/desliga a troca automática a cada 30 s
// Não é o firmware do MVP.

#include <Arduino.h>
#include <SPI.h>
#include <GxEPD2_BW.h>
#include <U8g2_for_Adafruit_GFX.h>

// Pinos: hardware/README.md
#define PIN_SCK 18
#define PIN_MOSI 23
#define PIN_CS 5
#define PIN_DC 17
#define PIN_RST 16
#define PIN_BUSY 4
#define PIN_BOOT 0

GxEPD2_BW<GxEPD2_420_GDEY042T81, GxEPD2_420_GDEY042T81::HEIGHT>
    display(GxEPD2_420_GDEY042T81(PIN_CS, PIN_DC, PIN_RST, PIN_BUSY));
U8G2_FOR_ADAFRUIT_GFX u8;

static const uint16_t B = GxEPD_BLACK, W = GxEPD_WHITE;

// O conteúdo das telas foi desenhado para y 25..271 (moldura antiga). Com a barra
// de abas no topo (y 0..28), ele é desenhado por esta camada que desloca 16 px.
static const int DY = 16;
class Desloc : public Adafruit_GFX {
 public:
  Desloc() : Adafruit_GFX(400, 300) {}
  void drawPixel(int16_t x, int16_t y, uint16_t c) override {
    if (y + DY > 28) ::display.drawPixel(x, y + DY, c);
  }
};
static Desloc desloc;
static Adafruit_GFX *G = &display;
static void alvo(bool conteudo) {  // troca o destino do desenho (e das fontes)
  G = conteudo ? (Adafruit_GFX *)&desloc : (Adafruit_GFX *)&display;
  u8.begin(*G);
  u8.setFontMode(1);
  u8.setFontDirection(0);
}

// Fontes da spec (§5)
#define T1 u8g2_font_helvR10_tf
#define T1B u8g2_font_helvB10_tf
#define T2 u8g2_font_helvR14_tf
#define T3 u8g2_font_helvB18_tf
#define N1 u8g2_font_logisoso42_tn
#define N2 u8g2_font_logisoso58_tn

// ---------------------------------------------------------------- texto
static void font(const uint8_t *f) { u8.setFont(f); }
static int tw(const char *s) { return u8.getUTF8Width(s); }
static void txt(int x, int b, const char *s, uint16_t fg = B) {
  u8.setForegroundColor(fg);
  u8.setBackgroundColor(fg == B ? W : B);
  u8.setCursor(x, b);
  u8.print(s);
}
static void txtR(int xr, int b, const char *s, uint16_t fg = B) { txt(xr - tw(s), b, s, fg); }
static void txtC(int cx, int b, const char *s, uint16_t fg = B) { txt(cx - tw(s) / 2, b, s, fg); }

// Trunca por largura em pixels. "…" não existe no Latin-1: desenha 3 pontos 2x2.
static void txtFit(int x, int b, int maxW, const char *s) {
  if (tw(s) <= maxW) { txt(x, b, s); return; }
  const int dotsW = 12;
  char buf[96];
  size_t n = strlen(s);
  if (n >= sizeof(buf)) n = sizeof(buf) - 1;
  memcpy(buf, s, n);
  buf[n] = 0;
  while (n > 0) {
    do { n--; } while (n > 0 && (buf[n] & 0xC0) == 0x80);  // volta 1 caractere UTF-8
    buf[n] = 0;
    // sem espaço sobrando antes das reticências
    size_t m = n;
    while (m > 0 && buf[m - 1] == ' ') buf[--m] = 0;
    if (tw(buf) + dotsW <= maxW) break;
  }
  txt(x, b, buf);
  int px = x + tw(buf) + 1;
  for (int i = 0; i < 3; i++) G->fillRect(px + i * 4, b - 2, 2, 2, B);
}

// ---------------------------------------------------------------- ícones
// Desenhados numa grade de 32 (ou 16), escala K: mesma geometria do canvas.
static int OX, OY, K;
static void R(int x, int y, int w, int h, uint16_t c = B) { G->fillRect(OX + x * K, OY + y * K, w * K, h * K, c); }
static void C(int cx, int cy, int r, uint16_t c = B) { G->fillCircle(OX + cx * K, OY + cy * K, r * K, c); }
static void Tri(float x0, float y0, float x1, float y1, float x2, float y2, uint16_t c = B) {
  G->fillTriangle(OX + x0 * K, OY + y0 * K, OX + x1 * K, OY + y1 * K, OX + x2 * K, OY + y2 * K, c);
}
static void L(float x0, float y0, float x1, float y1, float w, uint16_t c = B) {
  float dx = x1 - x0, dy = y1 - y0, len = sqrtf(dx * dx + dy * dy);
  float nx = -dy / len * w / 2, ny = dx / len * w / 2;
  Tri(x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, c);
  Tri(x0 + nx, y0 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny, c);
}
// Arco de 45° a 135° (abertura para cima), centro (cx,cy), raio externo r, espessura t.
static void Arc(float cx, float cy, float r, float t) {
  int x0 = OX + (cx - r) * K, x1 = OX + (cx + r) * K, y0 = OY + (cy - r) * K, y1 = OY + cy * K;
  for (int y = y0; y <= y1; y++)
    for (int x = x0; x <= x1; x++) {
      float dx = (x + 0.5f - OX) / K - cx, dy = cy - (y + 0.5f - OY) / K;
      float d = sqrtf(dx * dx + dy * dy);
      if (d > r || d < r - t || dy <= 0) continue;
      if (fabsf(dx) > dy) continue;  // fora dos 45°..135°
      G->drawPixel(x, y, B);
    }
}

static void cloudHi(bool filled) {
  C(9, 14, 5); C(17, 10, 7); C(24, 14, 5); R(9, 14, 15, 5);
  if (filled) return;
  C(9, 14, 3, W); C(17, 10, 5, W); C(24, 14, 3, W); R(9, 14, 15, 3, W);
}
static void drops(int x, int y, int n) {  // gota inclinada de n degraus 2x2
  for (int i = 0; i < n; i++) R(x - i, y + i * 2, 2, 2);
}

enum Ico { SOL, LUA, NUBLADO_PARCIAL, NUBLADO, NEBLINA, GAROA, CHUVA, CHUVA_FORTE, NEVE, TEMPESTADE,
           CHECK, PIN, ALERTA, WIFI_OFF, BT, TRI_L, TRI_R };

static void icon(Ico ic, int x, int y, int size) {
  OX = x; OY = y;
  bool g16 = ic >= ALERTA;
  K = size / (g16 ? 16 : 32);
  if (K < 1) K = 1;
  switch (ic) {
    case SOL:
      C(16, 16, 7); C(16, 16, 5, W);
      R(15, 2, 2, 4); R(15, 26, 2, 4); R(2, 15, 4, 2); R(26, 15, 4, 2);
      R(6, 6, 2, 2); R(8, 8, 2, 2); R(24, 6, 2, 2); R(22, 8, 2, 2);
      R(6, 24, 2, 2); R(8, 22, 2, 2); R(24, 24, 2, 2); R(22, 22, 2, 2);
      break;
    case LUA:
      C(15, 17, 11); C(21, 12, 9, W);
      R(26, 4, 2, 2); R(22, 24, 2, 2); R(28, 18, 2, 2);
      break;
    case NUBLADO_PARCIAL:
      C(11, 11, 5); C(11, 11, 3, W);
      R(10, 1, 2, 3); R(1, 10, 3, 2);
      R(3, 3, 2, 2); R(5, 5, 2, 2); R(17, 3, 2, 2); R(15, 5, 2, 2); R(3, 17, 2, 2); R(5, 15, 2, 2);
      C(12, 21, 7, W); C(20, 17, 9, W); C(26, 21, 7, W);
      C(12, 21, 5); C(20, 17, 7); C(26, 21, 5); R(12, 21, 14, 5);
      C(12, 21, 3, W); C(20, 17, 5, W); C(26, 21, 3, W); R(12, 21, 14, 3, W);
      break;
    case NUBLADO:
      C(21, 10, 6); C(27, 14, 4); R(21, 14, 6, 4);
      C(8, 21, 7, W); C(15, 17, 9, W); C(22, 21, 7, W);
      C(8, 21, 5); C(15, 17, 7); C(22, 21, 5); R(8, 21, 14, 5);
      C(8, 21, 3, W); C(15, 17, 5, W); C(22, 21, 3, W); R(8, 21, 14, 3, W);
      break;
    case NEBLINA:
      R(4, 6, 20, 2); R(8, 11, 20, 2); R(4, 16, 24, 2); R(8, 21, 18, 2); R(4, 26, 16, 2);
      break;
    case GAROA:
      cloudHi(false);
      R(9, 23, 2, 2); R(17, 23, 2, 2); R(13, 28, 2, 2); R(21, 28, 2, 2);
      break;
    case CHUVA:
      cloudHi(false);
      drops(11, 22, 3); drops(17, 22, 3); drops(23, 22, 3);
      break;
    case CHUVA_FORTE:
      cloudHi(true);
      drops(9, 21, 5); drops(15, 21, 5); drops(21, 21, 5); drops(27, 21, 5);
      break;
    case NEVE:
      cloudHi(false);
      R(8, 22, 2, 6); R(6, 24, 6, 2);
      R(22, 22, 2, 6); R(20, 24, 6, 2);
      R(15, 25, 2, 6); R(13, 27, 6, 2);
      break;
    case TEMPESTADE:
      cloudHi(true);
      Tri(19, 21, 10, 27, 16, 27);
      Tri(16, 24, 22, 24, 12, 32);
      R(15, 24, 3, 3);
      break;
    case CHECK:
      C(16, 16, 14);
      L(9, 16, 14, 21, 3.5, W); L(14, 21, 23, 11, 3.5, W);
      break;
    case PIN:
      C(16, 13, 9); Tri(9, 18, 23, 18, 16, 30); C(16, 13, 4, W);
      break;
    case ALERTA:
      Tri(8, 0, 15, 15, 1, 15); R(7, 5, 2, 5, W); R(7, 11, 2, 2, W);
      break;
    case WIFI_OFF:
      R(7, 13, 2, 2);
      Arc(8, 14, 5, 2); Arc(8, 14, 9, 2);
      L(2, 1, 15, 14, 4, W); L(2, 1, 15, 14, 2);
      break;
    case BT:
      L(4, 4, 12, 11, 2); L(12, 11, 8, 15, 2); L(8, 15, 8, 1, 2); L(8, 1, 12, 5, 2); L(12, 5, 4, 12, 2);
      break;
    case TRI_L: Tri(12, 2, 12, 14, 4, 8); break;
    case TRI_R: Tri(4, 2, 4, 14, 12, 8); break;
  }
}

// ---------------------------------------------------------------- moldura
// Barra do topo (400 x 29): abas em 3 x 100 px à esquerda, status à direita, linha em y=28.
enum Aba { A_CLIMA, A_IA, A_TAREFAS, A_NENHUMA };
struct Status { bool alerta, semWifi, bt; const char *idade; };
static void topBar(Aba atual, Aba destaque, const Status &st) {
  static const char *nomes[3] = {"Clima", "Uso de IA", "Tarefas"};
  for (int i = 0; i < 3; i++) {
    bool cur = i == atual, hi = i == destaque;
    int cx = 50 + 100 * i;
    font(cur || hi ? T1B : T1);
    int w = tw(nomes[i]) + 20, x = cx - w / 2, y = 2;
    if (cur) {
      G->fillRoundRect(x, y, w, 24, 12, B);
      txtC(cx, 19, nomes[i], W);
    } else {
      if (hi) {
        G->drawRoundRect(x, y, w, 24, 12, B);
        G->drawRoundRect(x + 1, y + 1, w - 2, 22, 11, B);
      }
      txtC(cx, 19, nomes[i]);
    }
  }
  int x = 388;
  font(T1);
  if (st.idade) { x -= tw(st.idade); txt(x, 19, st.idade); x -= 6; }
  if (st.bt) { x -= 16; icon(BT, x, 6, 16); x -= 6; }
  if (st.semWifi) { x -= 16; icon(WIFI_OFF, x, 6, 16); x -= 6; }
  if (st.alerta) { x -= 16; icon(ALERTA, x, 6, 16); x -= 6; }
  G->drawFastHLine(0, 28, 400, B);
}

// ---------------------------------------------------------------- telas
static void degree(int x, int topY) {  // ° do N2: anel de 12 px, traço 3
  G->fillCircle(x + 6, topY + 6, 6, B);
  G->fillCircle(x + 6, topY + 6, 3, W);
}

static void telaClima() {
  font(T2);
  txt(12, 44, "São Paulo");
  icon(NUBLADO_PARCIAL, 12, 52, 64);
  font(N2);
  txt(90, 116, "24");
  degree(90 + tw("24") + 4, 116 - 58);
  font(T2);
  txt(190, 64, "Parcialmente nublado");
  txt(190, 86, "Sensação 25°");
  txt(190, 108, "Mín 18° · Máx 27°");
  txt(190, 130, "Chuva 40%");
  txt(12, 152, "Chuva fraca à tarde");
  G->drawFastHLine(12, 162, 376, B);
  struct H { const char *h, *t, *c; Ico i; } hs[4] = {
      {"15h", "26°", "10%", NUBLADO_PARCIAL}, {"18h", "23°", "60%", CHUVA},
      {"21h", "20°", "40%", CHUVA}, {"00h", "19°", "10%", LUA}};
  for (int i = 0; i < 4; i++) {
    int cx = 12 + 47 + 94 * i;
    font(T1); txtC(cx, 180, hs[i].h);
    icon(hs[i].i, cx - 16, 186, 32);
    font(T3); txtC(cx, 246, hs[i].t);
    font(T1); txtC(cx, 264, hs[i].c);
  }
}

static void telaClimaSemLocal() {
  icon(PIN, 168, 80, 64);
  font(T2);
  txtC(200, 176, "Defina a localização no app");
}

static void bloco(int labelB, const char *label, int pct, int barY, const char *reset) {
  font(T2); txt(12, labelB, label);
  char n[8]; snprintf(n, sizeof n, "%d", pct);
  font(T3); int pw = tw("%");
  txt(388 - pw, labelB, "%");
  font(N1); txtR(388 - pw - 1, labelB, n);
  G->fillRect(12, barY, 376, 20, B);
  G->fillRect(14, barY + 2, 372, 16, W);
  G->fillRect(16, barY + 4, 368 * pct / 100, 12, B);
  font(T1); txt(12, barY + 40, reset);
}

static void telaIa(int sessao, int semana, bool velho) {
  font(T3); txt(12, 50, "Claude");
  bloco(82, "Sessão (5h)", sessao, 92, velho ? "reseta às 16:00 · em 1 h 20 min" : "reseta às 16:00 · em 2 h");
  bloco(182, "Semana", semana, 192, "reseta seg 03:00 · em 3 dias");
}

// Anel de rosca: 0° no topo, sentido horário, até `sweep` graus.
// pontilhado = xadrez 1 px (50% de preto), que no e-paper lê como cinza.
static void anel(int cx, int cy, int rOut, int rIn, float sweep, bool pontilhado) {
  for (int y = cy - rOut; y <= cy + rOut; y++)
    for (int x = cx - rOut; x <= cx + rOut; x++) {
      float dx = x + 0.5f - cx, dy = y + 0.5f - cy;
      float d2 = dx * dx + dy * dy;
      if (d2 > (float)rOut * rOut || d2 < (float)rIn * rIn) continue;
      float a = atan2f(dx, -dy) * 57.29578f;
      if (a < 0) a += 360;
      if (a > sweep) continue;
      if (pontilhado && ((x + y) & 1)) continue;
      G->drawPixel(x, y, B);
    }
}

static void telaIaRosca(int sessao, int semana) {
  const int cx = 128, cy = 148;
  anel(cx, cy, 116, 94, 270, true);
  anel(cx, cy, 86, 64, 270, true);
  if (sessao > 0) anel(cx, cy, 116, 94, 270.0f * sessao / 100, false);
  if (semana > 0) anel(cx, cy, 86, 64, 270.0f * semana / 100, false);
  font(T1);
  txtR(120, 48, "Sessão");
  txtR(120, 78, "Semana");
  font(T3);
  txtC(cx, 157, "Claude");
  char n[8];
  font(T1); txt(252, 48, "Sessão · 5h");
  snprintf(n, sizeof n, "%d", sessao);
  font(N1); txt(252, 100, n); int w = tw(n);
  font(T3); txt(252 + w + 1, 100, "%");
  font(T1); txt(252, 118, "reseta 16:00"); txt(252, 134, "em 2 h");
  font(T1); txt(252, 164, "Semana");
  snprintf(n, sizeof n, "%d", semana);
  font(N1); txt(252, 216, n); w = tw(n);
  font(T3); txt(252 + w + 1, 216, "%");
  font(T1); txt(252, 234, "reseta seg 03:00"); txt(252, 250, "em 3 dias");
}

static void telaIaReconectar() {
  G->fillCircle(200, 72, 32, B);
  G->fillRect(197, 50, 6, 28, W);  // "!" (não existe no logisoso _tn)
  G->fillRect(197, 84, 6, 6, W);
  font(T3); txtC(200, 140, "Claude desconectado");
  font(T2); txtC(200, 177, "Abra o app e reconecte");
  const char *a = "Segure", *b = "2 s perto do celular";
  int w = tw(a) + 4 + 32 + 4 + tw(b), x = 200 - w / 2;
  txt(x, 207, a); x += tw(a) + 4;
  icon(TRI_L, x, 194, 16); icon(TRI_R, x + 16, 194, 16); x += 36;
  txt(x, 207, b);
}

struct Tarefa { const char *texto, *prazo; bool atrasada; };

static void telaTarefas(const Tarefa *ts, int n, int total) {
  for (int i = 0; i < n; i++) {
    int top = 30 + 30 * i;
    G->fillRect(12, top + 8, 14, 14, B);
    G->fillRect(14, top + 10, 10, 10, W);
    font(ts[i].atrasada ? T1B : T1);
    int pw = tw(ts[i].prazo);
    if (ts[i].atrasada) {
      G->fillRect(388 - pw - 10, top + 5, pw + 10, 20, B);
      txt(388 - pw - 5, top + 20, ts[i].prazo, W);
      pw += 10;
    } else {
      txt(388 - pw, top + 20, ts[i].prazo);
    }
    font(T2);
    txtFit(34, top + 21, 388 - pw - 10 - 34, ts[i].texto);
  }
  if (total > n) {
    char m[32]; snprintf(m, sizeof m, "+ %d %s no app", total - n, total - n == 1 ? "tarefa" : "tarefas");
    font(T1); txtR(388, 258, m);
  }
  if (n == 0) {
    icon(CHECK, 168, 84, 64);
    font(T3); txtC(200, 188, "Nada pendente.");
  }
}

static const Tarefa normais[] = {
    {"Revisar PR do backend", "hoje", false},
    {"Comprar M3 × 12 escareado", "amanhã", false},
    {"Ligar para o dentista e remarcar a limpeza", "ter", false},
    {"Trocar o filtro do ar-condicionado", "qui", false},
    {"Renovar a CNH", "12/12", false}};
static const Tarefa comAtraso[] = {
    {"Pagar boleto do condomínio", "23/11", true},
    {"Mandar o orçamento da reforma", "26/11", true},
    {"Revisar PR do backend", "hoje", false},
    {"Comprar M3 × 12 escareado", "amanhã", false},
    {"Ligar para o dentista e remarcar a limpeza", "ter", false},
    {"Trocar o filtro do ar-condicionado", "qui", false},
    {"Renovar a CNH", "12/12", false}};

static const int NTELAS = 9;
static const char *nomesTelas[NTELAS] = {"Clima", "Uso de IA", "Tarefas", "IA reconectar",
                                         "IA dado velho", "Tarefas vazia", "Tarefas com atraso",
                                         "Clima sem localização", "Uso de IA em rosca"};
static const Aba abaDaTela[NTELAS] = {A_CLIMA, A_IA, A_TAREFAS, A_IA, A_IA, A_TAREFAS, A_TAREFAS, A_CLIMA, A_IA};

static const Status statusDaTela[NTELAS] = {
    {false, false, false, nullptr}, {false, false, false, nullptr}, {false, false, false, nullptr},
    {true, false, false, nullptr},  {true, false, false, "há 40 min"}, {false, false, false, nullptr},
    {false, false, false, nullptr}, {true, false, false, nullptr},  {false, false, false, nullptr}};

static void desenha(int t, int destaque = -1) {
  display.fillScreen(W);
  alvo(false);
  topBar(abaDaTela[t], destaque < 0 ? A_NENHUMA : (Aba)destaque, statusDaTela[t]);
  alvo(true);
  switch (t) {
    case 0: telaClima(); break;
    case 1: telaIa(23, 61, false); break;
    case 2: telaTarefas(normais, 5, 5); break;
    case 3: telaIaReconectar(); break;
    case 4: telaIa(87, 64, true); break;
    case 5: telaTarefas(nullptr, 0, 0); break;
    case 6: telaTarefas(comAtraso, 7, 9); break;
    case 7: telaClimaSemLocal(); break;
    case 8: telaIaRosca(23, 61); break;
  }
  alvo(false);
}

// ---------------------------------------------------------------- controle
static int tela = 8, destaque = -1;  // começa na rosca
static bool trocaParcial = false, automatico = true;
static uint32_t ultimaTroca = 0;
static const uint32_t AUTO_MS = 30000;

static void mostra(bool parcial) {
  uint32_t t0 = millis();
  if (parcial) display.setPartialWindow(0, 0, 400, 300);
  else display.setFullWindow();
  display.firstPage();
  do { desenha(tela); } while (display.nextPage());
  display.powerOff();
  destaque = -1;
  ultimaTroca = millis();
  Serial.printf("[%d] %s · %s · %lu ms\n", tela + 1, nomesTelas[tela], parcial ? "parcial" : "completo",
                (unsigned long)(millis() - t0));
}

static void andaDestaque() {
  int atual = abaDaTela[tela];
  destaque = destaque < 0 ? (atual + 1) % 3 : (destaque + 1) % 3;
  uint32_t t0 = millis();
  display.setPartialWindow(0, 0, 400, 29);
  display.firstPage();
  do { desenha(tela, destaque == atual ? -1 : destaque); } while (display.nextPage());
  display.powerOff();
  Serial.printf("destaque -> %d · parcial 400x29 · %lu ms\n", destaque, (unsigned long)(millis() - t0));
}

static void proxima() { tela = (tela + 1) % NTELAS; mostra(trocaParcial); }

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BOOT, INPUT_PULLUP);
  SPI.begin(PIN_SCK, -1, PIN_MOSI, PIN_CS);
  display.init(115200, true, 2, false);
  display.setRotation(0);
  alvo(false);
  Serial.println("shrink demo: BOOT = próxima · serial: n, 1-9, h, f, p, a");
  mostra(false);
}

void loop() {
  static bool bootAntes = HIGH;
  bool boot = digitalRead(PIN_BOOT);
  if (bootAntes == HIGH && boot == LOW) { delay(30); if (digitalRead(PIN_BOOT) == LOW) proxima(); }
  bootAntes = boot;

  while (Serial.available()) {
    char c = Serial.read();
    if (c == 'n') proxima();
    else if (c >= '1' && c <= '0' + NTELAS) { tela = c - '1'; mostra(trocaParcial); }
    else if (c == 'h') andaDestaque();
    else if (c == 'f') { trocaParcial = false; Serial.println("troca: completo"); }
    else if (c == 'p') { trocaParcial = true; Serial.println("troca: parcial"); }
    else if (c == 'a') { automatico = !automatico; Serial.printf("automático: %s\n", automatico ? "sim" : "não"); }
  }

  if (automatico && millis() - ultimaTroca > AUTO_MS) proxima();
  delay(10);
}
