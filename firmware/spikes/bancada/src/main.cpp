// shrink · teste de bancada do hardware montado.
// Confere tela, os dois botões (GPIO 32/33, ativos em alto) e dá uma primeira
// leitura de RSSI do Wi-Fi (scan, sem senha). Tudo sai na serial a 115200.
//
// Serial:
//   [btn] borda crua (conta o bounce) e eventos com debounce + duração
//   [wifi] scan a cada 15 s: melhores redes e RSSI
//   [heap] livre / mínimo a cada scan
// Tela: diagnóstico com refresh completo no boot; o estado dos botões é
// atualizado por refresh parcial só quando há evento.

#include <Arduino.h>
#include <SPI.h>
#include <WiFi.h>
#include <GxEPD2_BW.h>
#include <U8g2_for_Adafruit_GFX.h>

#define PIN_SCK 18
#define PIN_MOSI 23
#define PIN_CS 5
#define PIN_DC 17
#define PIN_RST 16
#define PIN_BUSY 4
#define PIN_ESQ 32
#define PIN_DIR 33

GxEPD2_BW<GxEPD2_420_GDEY042T81, GxEPD2_420_GDEY042T81::HEIGHT>
    display(GxEPD2_420_GDEY042T81(PIN_CS, PIN_DC, PIN_RST, PIN_BUSY));
U8G2_FOR_ADAFRUIT_GFX u8;
static const uint16_t B = GxEPD_BLACK, W = GxEPD_WHITE;

// ---------------------------------------------------------------- botões
struct Botao {
  const char *nome;
  uint8_t pino;
  bool cru, estavel;
  uint32_t mudouEm, apertouEm;
  uint32_t bordas, cliques;
  uint32_t ultimaDuracao;
};
static Botao bts[2] = {{"ESQ", PIN_ESQ}, {"DIR", PIN_DIR}};
static const uint32_t DEBOUNCE_MS = 25;
static bool telaSuja = false;

static void lerBotoes() {
  uint32_t agora = millis();
  for (auto &b : bts) {
    bool v = digitalRead(b.pino);
    if (v != b.cru) {
      b.cru = v;
      b.mudouEm = agora;
      b.bordas++;
      Serial.printf("[btn] %s borda crua -> %d (t=%lu)\n", b.nome, v, (unsigned long)agora);
    }
    if (v != b.estavel && agora - b.mudouEm >= DEBOUNCE_MS) {
      b.estavel = v;
      if (v) {
        b.apertouEm = agora;
        Serial.printf("[btn] %s APERTOU\n", b.nome);
      } else {
        b.ultimaDuracao = agora - b.apertouEm;
        b.cliques++;
        Serial.printf("[btn] %s SOLTOU · %lu ms · cliques=%lu bordas=%lu\n", b.nome,
                      (unsigned long)b.ultimaDuracao, (unsigned long)b.cliques, (unsigned long)b.bordas);
      }
      telaSuja = true;
    }
  }
  if (bts[0].estavel && bts[1].estavel) {
    static uint32_t ultimoAcorde = 0;
    if (agora - ultimoAcorde > 1000) { Serial.println("[btn] ACORDE (os dois apertados)"); ultimoAcorde = agora; }
  }
}

// ---------------------------------------------------------------- tela
static void txt(int x, int y, const char *s) { u8.setCursor(x, y); u8.print(s); }

static void desenhaBotoes() {
  // Caixa de cada botão: preenchida quando apertado.
  for (int i = 0; i < 2; i++) {
    const Botao &b = bts[i];
    int x = 20 + i * 190, y = 150, w = 170, h = 110;
    display.fillRect(x, y, w, h, W);
    display.drawRect(x, y, w, h, B);
    display.drawRect(x + 1, y + 1, w - 2, h - 2, B);
    uint16_t fg = B;
    if (b.estavel) { display.fillRect(x, y, w, h, B); fg = W; }
    u8.setForegroundColor(fg);
    u8.setBackgroundColor(fg == B ? W : B);
    u8.setFont(u8g2_font_helvB18_tf);
    txt(x + 12, y + 32, i == 0 ? "< ESQ" : "DIR >");
    u8.setFont(u8g2_font_helvR14_tf);
    char buf[48];
    snprintf(buf, sizeof buf, "GPIO %d · %s", b.pino, b.estavel ? "apertado" : "solto");
    txt(x + 12, y + 60, buf);
    snprintf(buf, sizeof buf, "cliques %lu", (unsigned long)b.cliques);
    txt(x + 12, y + 82, buf);
    snprintf(buf, sizeof buf, "último %lu ms", (unsigned long)b.ultimaDuracao);
    txt(x + 12, y + 102, buf);
  }
  u8.setForegroundColor(B);
  u8.setBackgroundColor(W);
}

static void telaInicial() {
  display.setFullWindow();
  display.firstPage();
  do {
    display.fillScreen(W);
    u8.setFont(u8g2_font_helvB18_tf);
    txt(20, 36, "shrink · teste de bancada");
    u8.setFont(u8g2_font_helvR14_tf);
    char buf[80];
    uint8_t mac[6];
    WiFi.macAddress(mac);
    snprintf(buf, sizeof buf, "%s rev %d · %d MHz · flash %lu MB", ESP.getChipModel(), ESP.getChipRevision(),
             ESP.getCpuFreqMHz(), (unsigned long)(ESP.getFlashChipSize() / (1024 * 1024)));
    txt(20, 66, buf);
    snprintf(buf, sizeof buf, "MAC %02X:%02X:%02X:%02X:%02X:%02X · shrink-%02X%02X", mac[0], mac[1], mac[2], mac[3],
             mac[4], mac[5], mac[4], mac[5]);
    txt(20, 90, buf);
    txt(20, 120, "Acentos: Sessão · Previsão · ação · 24° · 61%");
    display.drawFastHLine(20, 134, 360, B);
    desenhaBotoes();
  } while (display.nextPage());
}

static void atualizaBotoes() {
  uint32_t t0 = millis();
  display.setPartialWindow(0, 140, 400, 130);
  display.firstPage();
  do {
    display.fillScreen(W);
    desenhaBotoes();
  } while (display.nextPage());
  Serial.printf("[tela] parcial dos botões · %lu ms\n", (unsigned long)(millis() - t0));
}

// ---------------------------------------------------------------- wifi
static void scanWifi() {
  int n = WiFi.scanNetworks();
  Serial.printf("[wifi] %d redes\n", n);
  for (int i = 0; i < n && i < 5; i++)
    Serial.printf("[wifi]   %4d dBm  ch%-2d  %s\n", WiFi.RSSI(i), WiFi.channel(i), WiFi.SSID(i).c_str());
  WiFi.scanDelete();
  Serial.printf("[heap] livre %lu · mínimo %lu · maior bloco %lu\n", (unsigned long)ESP.getFreeHeap(),
                (unsigned long)ESP.getMinFreeHeap(), (unsigned long)ESP.getMaxAllocHeap());
}

// ---------------------------------------------------------------- main
void setup() {
  Serial.begin(115200);
  delay(200);
  pinMode(PIN_ESQ, INPUT_PULLDOWN);
  pinMode(PIN_DIR, INPUT_PULLDOWN);
  delay(5);
  for (auto &b : bts) {
    b.cru = b.estavel = digitalRead(b.pino);
    b.mudouEm = millis();
  }
  Serial.println("\n=== shrink · teste de bancada ===");
  Serial.printf("[chip] %s rev %d · %d MHz · flash %lu B · heap %lu\n", ESP.getChipModel(), ESP.getChipRevision(),
                ESP.getCpuFreqMHz(), (unsigned long)ESP.getFlashChipSize(), (unsigned long)ESP.getFreeHeap());
  Serial.printf("[btn] nível no boot: ESQ(32)=%d DIR(33)=%d  (esperado 0 0; 1 = preso no 3V3)\n", bts[0].cru,
                bts[1].cru);

  WiFi.mode(WIFI_STA);
  Serial.printf("[chip] MAC %s\n", WiFi.macAddress().c_str());

  SPI.begin(PIN_SCK, -1, PIN_MOSI, PIN_CS);
  display.init(115200, true, 2, false);
  display.setRotation(0);
  u8.begin(display);
  u8.setFontMode(1);
  u8.setForegroundColor(B);
  u8.setBackgroundColor(W);
  uint32_t t0 = millis();
  telaInicial();
  Serial.printf("[tela] completo · %lu ms\n", (unsigned long)(millis() - t0));
  scanWifi();
}

void loop() {
  static uint32_t ultimaAmostra = 0, ultimoScan = millis();
  uint32_t agora = millis();
  if (agora - ultimaAmostra >= 5) { ultimaAmostra = agora; lerBotoes(); }
  // Redesenha só depois que os dois estão estáveis por um instante (o parcial bloqueia ~1 s).
  if (telaSuja && agora - bts[0].mudouEm > 150 && agora - bts[1].mudouEm > 150) {
    telaSuja = false;
    atualizaBotoes();
  }
  if (agora - ultimoScan > 15000 && !bts[0].estavel && !bts[1].estavel) {
    ultimoScan = agora;
    scanWifi();
  }
  delay(1);
}
