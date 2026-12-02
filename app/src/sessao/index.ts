import { useSyncExternalStore } from "react";
import type { ClienteShrink } from "@shrink/contracts";
import { API_URL } from "@/config";
import * as armazenamento from "./armazenamento";
import { criarSessao } from "./nucleo";

/** A sessão do app: uma só, no nível do módulo (não depende de montar componentes). */
export const sessao = criarSessao({ baseUrl: API_URL, armazenamento });

export function useSessao() {
  return useSyncExternalStore(sessao.assinar, sessao.obterEstado, sessao.obterEstado);
}

/** Para `queryFn`/`mutationFn`: garante o access token e chama o cliente tipado. */
export async function comApi<T>(fn: (api: ClienteShrink) => Promise<T>): Promise<T> {
  await sessao.garantirAcesso();
  return fn(sessao.api);
}
