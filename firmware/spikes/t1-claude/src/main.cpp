// shrink · spike T1: o ESP32 lê o uso do Claude direto do claude.ai?
// Roteiro em docs/specs/06-riscos-testes.md (T1).
//
//  1. Wi-Fi + NTP.
//  2. GET /api/organizations → escolhe a org com capability "chat".
//  3. GET /api/organizations/{uuid}/usage a cada INTERVALO_S, contando 200/401/403/outros.
//  Loga status, headers do Cloudflare, tamanho do corpo, handshake, heap.
//  O placar também vai para a tela, para conferir o teste de 24 h sem o PC.
//
// Serial: 'r' consulta agora · 's' imprime o placar.

#include <Arduino.h>
#include <WiFi.h>
#include <NetworkClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <SPI.h>
#include <GxEPD2_BW.h>
#include <U8g2_for_Adafruit_GFX.h>
#include <time.h>

#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "Crie src/secrets.h a partir de src/secrets.h.example"
#endif
#ifndef INTERVALO_S
#define INTERVALO_S 300
#endif

#define PIN_SCK 18
#define PIN_MOSI 23
#define PIN_CS 5
#define PIN_DC 17
#define PIN_RST 16
#define PIN_BUSY 4

GxEPD2_BW<GxEPD2_420_GDEY042T81, GxEPD2_420_GDEY042T81::HEIGHT>
    display(GxEPD2_420_GDEY042T81(PIN_CS, PIN_DC, PIN_RST, PIN_BUSY));
U8G2_FOR_ADAFRUIT_GFX u8;
static const uint16_t B = GxEPD_BLACK, W = GxEPD_WHITE;

static const char *HOST = "claude.ai";
static const char *UA =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

// ---------------------------------------------------------------- estado
static String orgId;
static uint32_t n200 = 0, n401 = 0, n403 = 0, n403desafio = 0, nOutros = 0, nFalhaRede = 0;
static int ultimoStatus = 0;
static float pct5h = -1, pct7d = -1;
static String reset5h, reset7d, ultimaHora, ultimoErro;
static uint32_t inicioMs = 0;

static void heap(const char *onde) {
  Serial.printf("[heap] %-18s livre %6lu · mínimo %6lu · maior bloco %6lu\n", onde, (unsigned long)ESP.getFreeHeap(),
                (unsigned long)ESP.getMinFreeHeap(), (unsigned long)ESP.getMaxAllocHeap());
}

static String agoraTxt() {
  time_t t = time(nullptr);
  struct tm tm;
  localtime_r(&t, &tm);
  char b[24];
  strftime(b, sizeof b, "%d/%m %H:%M:%S", &tm);
  return b;
}

static String mascara(const char *s) {
  String v(s);
  // Mantém o prefixo até o 3º hífen (ex.: "sk-ant-sid02-") e esconde o resto.
  int corte = 0;
  for (int i = 0, hifens = 0; i < (int)v.length() && hifens < 3; i++)
    if (v[i] == '-' && ++hifens == 3) corte = i + 1;
  if (corte == 0) corte = min(6, (int)v.length());
  return v.substring(0, corte) + "**** (" + v.length() + " chars)";
}

// ---------------------------------------------------------------- tela
static void txt(int x, int y, const char *s) { u8.setCursor(x, y); u8.print(s); }

static void desenha(bool completo) {
  if (completo) display.setFullWindow();
  else display.setPartialWindow(0, 0, 400, 300);
  display.firstPage();
  do {
    display.fillScreen(W);
    char b[96];
    u8.setFont(u8g2_font_helvB18_tf);
    txt(12, 30, "T1 · claude.ai pelo ESP32");
    u8.setFont(u8g2_font_helvR14_tf);
    if (pct5h >= 0) snprintf(b, sizeof b, "Sessão (5h): %.0f%%   Semana: %.0f%%", pct5h, pct7d);
    else snprintf(b, sizeof b, "Sessão (5h): —   Semana: —");
    txt(12, 64, b);
    u8.setFont(u8g2_font_helvR10_tf);
    snprintf(b, sizeof b, "reset 5h %s", reset5h.c_str());
    txt(12, 84, b);
    snprintf(b, sizeof b, "reset 7d %s", reset7d.c_str());
    txt(12, 100, b);
    display.drawFastHLine(12, 112, 376, B);
    u8.setFont(u8g2_font_helvR14_tf);
    uint32_t total = n200 + n401 + n403 + nOutros + nFalhaRede;
    snprintf(b, sizeof b, "Consultas: %lu   200: %lu (%.1f%%)", (unsigned long)total, (unsigned long)n200,
             total ? 100.0 * n200 / total : 0.0);
    txt(12, 140, b);
    snprintf(b, sizeof b, "401: %lu   403: %lu (desafio %lu)", (unsigned long)n401, (unsigned long)n403,
             (unsigned long)n403desafio);
    txt(12, 164, b);
    snprintf(b, sizeof b, "outros: %lu   falha de rede: %lu", (unsigned long)nOutros, (unsigned long)nFalhaRede);
    txt(12, 188, b);
    uint32_t h = (millis() - inicioMs) / 3600000UL, m = (millis() - inicioMs) / 60000UL % 60;
    snprintf(b, sizeof b, "Rodando há %luh%02lum · último %d às %s", (unsigned long)h, (unsigned long)m, ultimoStatus,
             ultimaHora.c_str());
    txt(12, 218, b);
    u8.setFont(u8g2_font_helvR10_tf);
    snprintf(b, sizeof b, "heap mín %lu · RSSI %d dBm", (unsigned long)ESP.getMinFreeHeap(), WiFi.RSSI());
    txt(12, 244, b);
    if (ultimoErro.length()) txt(12, 264, ultimoErro.substring(0, 60).c_str());
  } while (display.nextPage());
}

// ---------------------------------------------------------------- http
// Faz um GET em https://claude.ai<rota>. Devolve o status HTTP (ou <0 em falha de rede).
static int claudeGet(const String &rota, String &corpo) {
  heap("antes");
  NetworkClientSecure cli;
  cli.useBuiltinCACertBundle();
  cli.setTimeout(10);  // segundos

  uint32_t t0 = millis();
  if (!cli.connect(HOST, 443)) {
    char e[100] = "";
    cli.lastError(e, sizeof e);
    Serial.printf("[tls] falha ao conectar: %s\n", e);
    ultimoErro = String("TLS: ") + e;
    heap("falha tls");
    return -1;
  }
  uint32_t tHandshake = millis() - t0;
  heap("pós-handshake");

  HTTPClient http;
  http.setReuse(false);
  http.setTimeout(10000);
  http.setConnectTimeout(10000);
  if (!http.begin(cli, HOST, 443, rota, true)) {
    Serial.println("[http] begin falhou");
    return -2;
  }
  const char *coletar[] = {"server", "cf-ray", "cf-mitigated", "content-type", "content-length"};
  http.collectHeaders(coletar, 5);
  http.addHeader("Cookie", String("sessionKey=") + CLAUDE_SESSION_KEY);
  http.addHeader("Accept", "application/json");
  http.addHeader("Accept-Language", "pt-BR,pt;q=0.9,en;q=0.8");
  http.setUserAgent(UA);

  int st = http.GET();
  uint32_t tResp = millis() - t0;
  if (st > 0) corpo = http.getString();
  uint32_t tTotal = millis() - t0;
  heap("pós-resposta");

  Serial.printf("[http] GET %s -> %d · handshake %lu ms · resposta %lu ms · total %lu ms · corpo %u B\n", rota.c_str(),
                st, (unsigned long)tHandshake, (unsigned long)tResp, (unsigned long)tTotal, corpo.length());
  if (st > 0) {
    for (int i = 0; i < http.headers(); i++)
      if (http.header(i).length()) Serial.printf("[http]   %s: %s\n", http.headerName(i).c_str(), http.header(i).c_str());
  } else {
    Serial.printf("[http] erro: %s\n", HTTPClient::errorToString(st).c_str());
    ultimoErro = "HTTP: " + HTTPClient::errorToString(st);
  }
  http.end();
  cli.stop();
  heap("pós-fechar");
  return st;
}

static bool pareceDesafio(int st, const String &corpo) {
  return st == 403 && (corpo.indexOf("cf-chl") >= 0 || corpo.indexOf("challenge") >= 0 ||
                       corpo.indexOf("Just a moment") >= 0 || corpo.indexOf("cf_chl") >= 0);
}

static void contabiliza(int st, const String &corpo) {
  ultimoStatus = st;
  ultimaHora = agoraTxt();
  if (st == 200) { n200++; ultimoErro = ""; }
  else if (st == 401) { n401++; ultimoErro = "401: cookie inválido ou expirado"; }
  else if (st == 403) {
    n403++;
    if (pareceDesafio(st, corpo)) { n403desafio++; ultimoErro = "403 com desafio do Cloudflare"; }
    else ultimoErro = "403 sem desafio";
  } else if (st < 0) nFalhaRede++;
  else { nOutros++; ultimoErro = String("HTTP ") + st; }
  if (st != 200 && corpo.length()) Serial.printf("[http] início do corpo: %.300s\n", corpo.c_str());
}

static bool descobrirOrg() {
  String corpo;
  int st = claudeGet("/api/organizations", corpo);
  contabiliza(st, corpo);
  if (st != 200) return false;
  JsonDocument filtro;
  filtro[0]["uuid"] = true;
  filtro[0]["capabilities"] = true;
  JsonDocument doc;
  DeserializationError e = deserializeJson(doc, corpo, DeserializationOption::Filter(filtro));
  if (e) { Serial.printf("[json] orgs: %s\n", e.c_str()); return false; }
  JsonArray orgs = doc.as<JsonArray>();
  Serial.printf("[org] %u organizações\n", orgs.size());
  for (JsonObject o : orgs) {
    bool chat = false;
    for (JsonVariant c : o["capabilities"].as<JsonArray>()) if (c == "chat") chat = true;
    String uuid = o["uuid"] | "";
    Serial.printf("[org]   %.8s…  chat=%d\n", uuid.c_str(), chat);
    if (chat && orgId.isEmpty()) orgId = uuid;
  }
  if (orgId.isEmpty() && orgs.size()) orgId = orgs[0]["uuid"] | "";
  Serial.printf("[org] escolhida %.8s…\n", orgId.c_str());
  return orgId.length() > 0;
}

static void consultarUso() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[wifi] caiu, reconectando");
    WiFi.reconnect();
    nFalhaRede++;
    return;
  }
  if (orgId.isEmpty() && !descobrirOrg()) { desenha(false); return; }
  String corpo;
  int st = claudeGet("/api/organizations/" + orgId + "/usage", corpo);
  contabiliza(st, corpo);
  if (st == 200) {
    JsonDocument doc;
    DeserializationError e = deserializeJson(doc, corpo);
    if (e) Serial.printf("[json] uso: %s\n", e.c_str());
    else {
      pct5h = doc["five_hour"]["utilization"] | -1.0f;
      pct7d = doc["seven_day"]["utilization"] | -1.0f;
      reset5h = doc["five_hour"]["resets_at"] | "—";
      reset7d = doc["seven_day"]["resets_at"] | "—";
      Serial.printf("[uso] 5h %.0f%% (reset %s) · 7d %.0f%% (reset %s)\n", pct5h, reset5h.c_str(), pct7d,
                    reset7d.c_str());
      Serial.printf("[uso] corpo: %s\n", corpo.c_str());
    }
  }
  Serial.printf("[placar] 200=%lu 401=%lu 403=%lu (desafio %lu) outros=%lu rede=%lu\n", (unsigned long)n200,
                (unsigned long)n401, (unsigned long)n403, (unsigned long)n403desafio, (unsigned long)nOutros,
                (unsigned long)nFalhaRede);
  desenha(false);
}

// ---------------------------------------------------------------- main
void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\n=== shrink · spike T1 (claude.ai) ===");
  Serial.printf("[cfg] core %s · cookie %s · intervalo %d s\n", ESP.getSdkVersion(), mascara(CLAUDE_SESSION_KEY).c_str(),
                INTERVALO_S);
  heap("boot");

  SPI.begin(PIN_SCK, -1, PIN_MOSI, PIN_CS);
  display.init(115200, true, 2, false);
  u8.begin(display);
  u8.setFontMode(1);
  u8.setForegroundColor(B);
  u8.setBackgroundColor(W);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.printf("[wifi] conectando em '%s'", WIFI_SSID);
  uint32_t t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 20000) { delay(250); Serial.print('.'); }
  Serial.println();
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[wifi] não conectou em 20 s. Confira SSID/senha (rede 2,4 GHz).");
    ultimoErro = "Wi-Fi não conectou";
    desenha(true);
    return;
  }
  Serial.printf("[wifi] ok em %lu ms · IP %s · RSSI %d dBm · MAC %s\n", (unsigned long)(millis() - t0),
                WiFi.localIP().toString().c_str(), WiFi.RSSI(), WiFi.macAddress().c_str());
  heap("wifi ok");

  configTzTime("<-03>3", "pool.ntp.org", "time.google.com");
  t0 = millis();
  while (time(nullptr) < 1700000000 && millis() - t0 < 15000) delay(100);
  Serial.printf("[ntp] %s em %lu ms\n", time(nullptr) > 1700000000 ? agoraTxt().c_str() : "SEM HORA",
                (unsigned long)(millis() - t0));

  inicioMs = millis();
  desenha(true);
  consultarUso();
}

void loop() {
  static uint32_t ultima = millis();
  if (WiFi.getMode() == WIFI_STA && millis() - ultima >= (uint32_t)INTERVALO_S * 1000UL) {
    ultima = millis();
    consultarUso();
  }
  while (Serial.available()) {
    char c = Serial.read();
    if (c == 'r') { ultima = millis(); consultarUso(); }
    else if (c == 's')
      Serial.printf("[placar] 200=%lu 401=%lu 403=%lu (desafio %lu) outros=%lu rede=%lu\n", (unsigned long)n200,
                    (unsigned long)n401, (unsigned long)n403, (unsigned long)n403desafio, (unsigned long)nOutros,
                    (unsigned long)nFalhaRede);
  }
  delay(20);
}
