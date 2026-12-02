import { FalhaApi } from "@shrink/contracts";

/** Texto para mostrar ao usuário a partir de qualquer erro de chamada. */
export function mensagemDeErro(e: unknown): string {
  if (e instanceof FalhaApi) {
    switch (e.codigo) {
      case "LIMITE_REQUISICOES":
        return "Muitas tentativas. Espere alguns minutos e tente de novo.";
      case "CODIGO_INVALIDO":
        return "Código inválido ou expirado. Depois de 5 erros, peça um código novo.";
      case "REFRESH_INVALIDO":
        return "Sua sessão expirou. Entre de novo.";
      case "REDE":
        return "Sem conexão com o servidor.";
      case "ERRO_HTTP":
        return e.status >= 500 ? "Servidor indisponível. Tente de novo daqui a pouco." : `Erro inesperado (HTTP ${e.status}).`;
      case "VALIDACAO":
        return `Dados inválidos: ${e.mensagem}`;
      default:
        return e.mensagem || `Erro ${e.status}`;
    }
  }
  return e instanceof Error ? e.message : "Erro inesperado.";
}
