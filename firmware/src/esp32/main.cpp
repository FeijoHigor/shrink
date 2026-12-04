// shrink · firmware, Fase 1: as 3 telas com dados de exemplo no painel.
// Ainda sem navegação de verdade (Fase 2) nem rede (Fase 3):
//   botão ◀ / ▶ ........ tela anterior / próxima
//   serial 1, 2, 3 ...... Clima, Uso de IA, Tarefas
//   serial a / v ........ Tarefas com atraso / vazia
//   serial f ............ força um refresh completo agora
//   serial o ............ tempo ocioso da limpeza: 120 s ↔ 10 s (para testar)
//
// Refresh (lib/painel/PoliticaRefresh.h): toda troca é parcial (~0,85 s, não pisca).
// O completo, que pisca e limpa o fantasma, roda sozinho com a tela parada há 2 min,
// ou na próxima troca depois de 30 parciais seguidos.
//
// O desenho é todo feito no Canvas (lib/gfx), o mesmo código que gera os PNGs no PC.
// Aqui só se copia o buffer de 1 bit para o GxEPD2.

#include <Arduino.h>
#include <SPI.h>
#include <GxEPD2_BW.h>
#include "Fixtures.h"
#include "PoliticaRefresh.h"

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

static Canvas tela;
static DadosTelas dados = FIX_TELAS;
static Aba atual = Aba::Clima;
static uint32_t ultimoCrc = 0;
static PoliticaRefresh politica;

// Copia o canvas para o painel com o tipo de refresh pedido.
static void enviar(PoliticaRefresh::Tipo tipo, const char *motivo) {
  bool completo = tipo == PoliticaRefresh::Tipo::Completo;
  uint32_t t0 = millis();
  if (completo) display.setFullWindow();
  else display.setPartialWindow(0, 0, Canvas::W, Canvas::H);
  display.firstPage();
  do {
    display.fillScreen(GxEPD_WHITE);
    display.drawBitmap(0, 0, tela.buffer(), Canvas::W, Canvas::H, GxEPD_BLACK);
  } while (display.nextPage());
  // powerOff (e não hibernate): no USB não precisa do sono profundo do controlador,
  // e assim o próximo parcial não paga o reset + init (~2,5 s a mais).
  display.powerOff();
  politica.registrar(tipo, millis());
  Serial.printf("[tela] aba %d · %s (%s) · %lu ms · parciais acumulados: %d\n", (int)atual,
                completo ? "COMPLETO" : "parcial", motivo, (unsigned long)(millis() - t0), politica.parciais());
}

static void mostrar() {
  desenhaTela(tela, atual, dados);
  uint32_t crc = tela.crc32();
  auto tipo = politica.proximoRefresh();
  if (crc == ultimoCrc && tipo == PoliticaRefresh::Tipo::Parcial) {
    Serial.printf("[tela] sem mudança (crc %08x), sem refresh\n", (unsigned)crc);
    return;
  }
  ultimoCrc = crc;
  enviar(tipo, tipo == PoliticaRefresh::Tipo::Completo ? "boot, pedido ou limite" : "troca");
}

static void anda(int passo) {
  atual = (Aba)(((int)atual + passo + 3) % 3);
  mostrar();
}

// Leitura simples, só para trocar de tela. A leitura por timer com acordes fica para a Fase 2.
static bool apertou(uint8_t pino, bool &antes) {
  bool v = digitalRead(pino);
  bool borda = v && !antes;
  antes = v;
  return borda;
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_ESQ, INPUT_PULLDOWN);
  pinMode(PIN_DIR, INPUT_PULLDOWN);
  SPI.begin(PIN_SCK, -1, PIN_MOSI, PIN_CS);
  display.init(115200, true, 2, false);
  display.setRotation(0);
  Serial.println("\n=== shrink · Fase 1 (telas offline) ===");
  Serial.println("serial: 1 2 3 a v · f = completo agora · o = ocioso 120 s / 10 s");
  mostrar();
}

void loop() {
  static bool esq = false, dir = false;
  if (apertou(PIN_ESQ, esq)) anda(-1);
  if (apertou(PIN_DIR, dir)) anda(+1);
  while (Serial.available()) {
    char c = Serial.read();
    if (c >= '1' && c <= '3') { atual = (Aba)(c - '1'); mostrar(); }
    else if (c == 'a') { dados.tarefas = &FIX_TAREFAS_ATRASO; atual = Aba::Tarefas; mostrar(); }
    else if (c == 'v') { dados.tarefas = &FIX_TAREFAS_VAZIA; atual = Aba::Tarefas; mostrar(); }
    else if (c == 'f') { politica.forcarCompleto(); ultimoCrc = 0; mostrar(); }
    else if (c == 'o') {
      politica.ociosoMs = politica.ociosoMs == 120000 ? 10000 : 120000;
      Serial.printf("[refresh] limpeza depois de %lu s parado\n", (unsigned long)(politica.ociosoMs / 1000));
    }
  }
  // Limpeza com a tela parada: completo da mesma imagem, apaga o fantasma.
  if (politica.precisaLimpar(millis())) enviar(PoliticaRefresh::Tipo::Completo, "limpeza ociosa");
  delay(20);
}
