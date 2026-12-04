#pragma once
// Telas do painel, no layout do canvas "shrink · telas e-paper" (Claude Design).
// Coordenadas copiadas dos .dc.html: x/y = posição CSS (topo da caixa de texto).

#include "Canvas.h"

enum class Aba : uint8_t { Clima, Ia, Tarefas, Nenhuma };

enum class Icone : uint8_t {
  Sol, Lua, NubladoParcial, Nublado, Neblina, Garoa, Chuva, ChuvaForte, Neve, Tempestade, Desconhecido,
  Logo,                                        // grade 32
  Alerta, TrianguloEsq, TrianguloDir,          // grade 16
};

struct HoraClima {
  const char *rotulo;  // "15h"
  Icone icone;
  int temp;   // °C
  int chuva;  // %
};

struct DadosClima {
  const char *cidade;
  Icone icone;
  int temp, sensacao, min, max, chuva;
  const char *condicao;  // "Parcialmente nublado"
  const char *resumo;    // "Chuva fraca à tarde"
  HoraClima horas[4];
};

struct DadosIa {
  int sessao, semana;  // %, -1 = sem dado
  const char *resetSessao, *resetSemana;  // "reseta às 16:00 · em 2 h"
};

struct Tarefa {
  const char *texto;
  const char *prazo;  // "hoje", "amanhã", "qui", "12/12" ou nullptr
  bool atrasada;
};

struct DadosTarefas {
  const Tarefa *itens;
  int n;      // quantas vieram
  int total;  // total pendente no app (mostra "+ N tarefas no app")
};

// Ícone 1 bit em (x, y) com lado `tamanho` (16, 32 ou 64).
void desenhaIcone(Canvas &c, Icone ic, float x, float y, int tamanho);

// Barra de abas do topo (400 × 32). destaque = aba com contorno (Aba::Nenhuma = sem destaque).
void desenhaAbas(Canvas &c, Aba atual, Aba destaque = Aba::Nenhuma);

// Conteúdo de cada tela (abaixo das abas). Não limpam o canvas.
void desenhaClima(Canvas &c, const DadosClima &d);
void desenhaIa(Canvas &c, const DadosIa &d);
void desenhaTarefas(Canvas &c, const DadosTarefas &d);

// Tela inteira: limpa, desenha abas e conteúdo da aba atual.
struct DadosTelas {
  const DadosClima *clima;
  const DadosIa *ia;
  const DadosTarefas *tarefas;
};
void desenhaTela(Canvas &c, Aba atual, const DadosTelas &d, Aba destaque = Aba::Nenhuma);
