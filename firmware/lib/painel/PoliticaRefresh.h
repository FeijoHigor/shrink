#pragma once
// Decide entre refresh parcial e completo (05-firmware §3).
//
// O parcial é rápido (~0,85 s) e não pisca, mas deixa um fantasma que acumula.
// O completo limpa o fantasma, mas pisca (~2,4 s). Para o usuário quase nunca ver o completo:
//   - toda troca é parcial;
//   - depois de `ociosoMs` sem nenhuma troca, se houve parcial, faz um completo de limpeza;
//   - se acumular `limiteParciais` sem pausa, a próxima troca é completa (segurança);
//   - o primeiro desenho depois do boot é completo.
// Lógica pura (sem Arduino): o main chama proximoRefresh() a cada troca e precisaLimpar() no loop.

#include <stdint.h>

class PoliticaRefresh {
 public:
  enum class Tipo : uint8_t { Parcial, Completo };

  uint32_t ociosoMs = 120000;
  int limiteParciais = 30;

  // Tipo do refresh para a troca que vai acontecer agora.
  Tipo proximoRefresh() const {
    return (forcar_ || parciais_ >= limiteParciais) ? Tipo::Completo : Tipo::Parcial;
  }

  // Avisa que um refresh foi feito (em `agoraMs`).
  void registrar(Tipo t, uint32_t agoraMs) {
    if (t == Tipo::Completo) parciais_ = 0;
    else parciais_++;
    forcar_ = false;
    ultimoMs_ = agoraMs;
  }

  // true quando é hora do completo de limpeza (tela parada e com fantasma acumulado).
  bool precisaLimpar(uint32_t agoraMs) const { return parciais_ > 0 && agoraMs - ultimoMs_ >= ociosoMs; }

  void forcarCompleto() { forcar_ = true; }
  int parciais() const { return parciais_; }

 private:
  int parciais_ = 0;
  bool forcar_ = true;  // boot
  uint32_t ultimoMs_ = 0;
};
