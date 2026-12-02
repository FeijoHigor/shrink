/**
 * Espelho da ordenação e da formatação da tela Tarefas do backend
 * (`backend/src/screens/montar.ts` e `datas.ts`), para o app mostrar quais tarefas cabem no
 * painel (APP-6). Usa o dia local do celular, não UTC: `toISOString()` daria "amanhã" depois
 * das 21h no Brasil.
 */
import { LIMITE_TAREFAS_NA_TELA, type Tarefa } from "@shrink/contracts";

const doisDig = (n: number) => String(n).padStart(2, "0");

/** `AAAA-MM-DD` do dia local, deslocado em `dias`. */
export function diaLocal(dias = 0, base = new Date()): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + dias);
  return `${d.getFullYear()}-${doisDig(d.getMonth() + 1)}-${doisDig(d.getDate())}`;
}

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Como o painel escreve o prazo: hoje, amanhã, dia da semana até 6 dias, dd/mm depois. */
export function formatarPrazo(prazo: string, hoje = diaLocal()): string {
  const [a, m, d] = prazo.split("-").map(Number) as [number, number, number];
  const [ha, hm, hd] = hoje.split("-").map(Number) as [number, number, number];
  const dias = Math.round((Date.UTC(a, m - 1, d) - Date.UTC(ha, hm - 1, hd)) / 86_400_000);
  if (dias === 0) return "hoje";
  if (dias === 1) return "amanhã";
  if (dias > 1 && dias <= 6) return SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]!;
  return `${doisDig(d)}/${doisDig(m)}`;
}

export const atrasada = (t: Pick<Tarefa, "prazo">, hoje = diaLocal()) => t.prazo !== null && t.prazo < hoje;

/** Pendentes na ordem do painel: atrasadas, depois por prazo (sem prazo no fim), depois `ordem`. */
export function ordemDoPainel(tarefas: readonly Tarefa[], hoje = diaLocal()): Tarefa[] {
  return tarefas
    .filter((t) => !t.feita)
    .sort((a, b) => {
      const aa = atrasada(a, hoje) ? 0 : 1;
      const ab = atrasada(b, hoje) ? 0 : 1;
      if (aa !== ab) return aa - ab;
      const pa = a.prazo ?? "9999-12-31";
      const pb = b.prazo ?? "9999-12-31";
      if (pa !== pb) return pa < pb ? -1 : 1;
      return a.ordem - b.ordem;
    });
}

/** Ids das tarefas que aparecem no painel (as 7 primeiras na ordem dele). */
export function idsNoPainel(tarefas: readonly Tarefa[], hoje = diaLocal()): Set<string> {
  return new Set(ordemDoPainel(tarefas, hoje).slice(0, LIMITE_TAREFAS_NA_TELA).map((t) => t.id));
}
