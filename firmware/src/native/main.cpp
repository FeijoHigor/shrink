// Ambiente native: desenha as telas com os dados de exemplo e grava out/<nome>.pbm.
// Use tools/telas.sh, que compila, roda e converte para PNG (1× e 3×).
#include <stdio.h>
#include <string>
#include "Fixtures.h"

static Canvas tela;

static void salvar(const std::string &dir, const char *nome) {
  std::string caminho = dir + "/" + nome + ".pbm";
  FILE *f = fopen(caminho.c_str(), "wb");
  if (!f) { perror(caminho.c_str()); return; }
  fprintf(f, "P4\n%d %d\n", Canvas::W, Canvas::H);  // PBM binário: 1 = preto, igual ao buffer
  fwrite(tela.buffer(), 1, Canvas::TAMANHO, f);
  fclose(f);
  printf("%-22s crc %08x\n", nome, (unsigned)tela.crc32());
}

int main(int argc, char **argv) {
  std::string dir = argc > 1 ? argv[1] : "out";
  DadosTelas d = FIX_TELAS;

  desenhaTela(tela, Aba::Clima, d);
  salvar(dir, "clima");
  desenhaTela(tela, Aba::Ia, d);
  salvar(dir, "ia");
  desenhaTela(tela, Aba::Tarefas, d);
  salvar(dir, "tarefas");
  desenhaTela(tela, Aba::Clima, d, Aba::Ia);
  salvar(dir, "clima-destaque-ia");

  d.tarefas = &FIX_TAREFAS_ATRASO;
  desenhaTela(tela, Aba::Tarefas, d);
  salvar(dir, "tarefas-atraso");
  d.tarefas = &FIX_TAREFAS_VAZIA;
  desenhaTela(tela, Aba::Tarefas, d);
  salvar(dir, "tarefas-vazia");
  return 0;
}
