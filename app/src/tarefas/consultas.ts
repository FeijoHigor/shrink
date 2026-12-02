/**
 * Consultas e mutações de tarefas com atualização otimista (F4: "aparece no app na hora").
 * Em erro, volta ao estado anterior; no fim, sempre recarrega do backend.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Tarefa } from "@shrink/contracts";
import { comApi } from "@/sessao";

export const CHAVE_TAREFAS = ["tarefas"] as const;

export function useTarefas() {
  return useQuery({
    queryKey: CHAVE_TAREFAS,
    queryFn: () => comApi((api) => api.tarefas.listar({ incluirFeitas: true })),
  });
}

async function otimista(qc: QueryClient, mudar: (lista: Tarefa[]) => Tarefa[]) {
  await qc.cancelQueries({ queryKey: CHAVE_TAREFAS });
  const antes = qc.getQueryData<Tarefa[]>(CHAVE_TAREFAS);
  qc.setQueryData<Tarefa[]>(CHAVE_TAREFAS, (l) => mudar(l ?? []));
  return { antes };
}

function opcoesOtimistas<V>(qc: QueryClient, mudar: (lista: Tarefa[], v: V) => Tarefa[]) {
  return {
    onMutate: (v: V) => otimista(qc, (l) => mudar(l, v)),
    onError: (_e: unknown, _v: V, ctx: { antes?: Tarefa[] } | undefined) => {
      if (ctx?.antes) qc.setQueryData(CHAVE_TAREFAS, ctx.antes);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE_TAREFAS }),
  };
}

export function useCriarTarefa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { texto: string; prazo: string | null }) => comApi((api) => api.tarefas.criar(v)),
    ...opcoesOtimistas(qc, (l, v: { texto: string; prazo: string | null }) => {
      const agora = new Date().toISOString();
      const ordem = l.reduce((m, t) => Math.max(m, t.ordem), -1) + 1;
      const temp: Tarefa = {
        id: `tmp_${Date.now()}`,
        texto: v.texto,
        prazo: v.prazo,
        feita: false,
        ordem,
        criadaEm: agora,
        atualizadaEm: agora,
      };
      return [...l, temp];
    }),
  });
}

type Edicao = { id: string; texto?: string; prazo?: string | null; feita?: boolean };

export function useEditarTarefa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...corpo }: Edicao) => comApi((api) => api.tarefas.editar(id, corpo)),
    ...opcoesOtimistas(qc, (l, { id, ...corpo }: Edicao) => l.map((t) => (t.id === id ? { ...t, ...corpo } : t))),
  });
}

export function useApagarTarefa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => comApi((api) => api.tarefas.apagar(id)),
    ...opcoesOtimistas(qc, (l, id: string) => l.filter((t) => t.id !== id)),
  });
}

/** `ids`: as pendentes na ordem manual nova. */
export function useOrdenarTarefas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => comApi((api) => api.tarefas.ordenar(ids)),
    ...opcoesOtimistas(qc, (l, ids: string[]) => {
      const pos = new Map(ids.map((id, i) => [id, i]));
      return l.map((t) => (pos.has(t.id) ? { ...t, ordem: pos.get(t.id)! } : t));
    }),
  });
}
