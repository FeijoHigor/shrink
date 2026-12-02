/**
 * Tarefas (APP-6, F4). Artboards "Tarefas · lista", "Tarefas · criar/editar" e "Tarefas · vazia".
 * A lista segue a ordem do painel (src/tarefas/painel.ts); arrastar pela alça grava a ordem
 * manual com PUT /tarefas/ordem.
 */
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, RefreshControl, ScrollView, View, type GestureResponderHandlers } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LIMITE_TAREFAS_NA_TELA, type Tarefa } from "@shrink/contracts";
import { mensagemDeErro } from "@/erros";
import { useApagarTarefa, useCriarTarefa, useEditarTarefa, useOrdenarTarefas, useTarefas } from "@/tarefas/consultas";
import { CartaoTarefa, Corte, Desfazer, PainelSemTarefas } from "@/tarefas/componentes";
import { FolhaTarefa } from "@/tarefas/FolhaTarefa";
import { atrasada, diaLocal, formatarPrazo, ordemDoPainel } from "@/tarefas/painel";
import { fonte, raio, useCores } from "@/tema";
import { Aviso, Botao, CabecalhoTela, T } from "@/ui/base";

const DESFAZER_MS = 5000;
const GAP = 8;
const temporaria = (t: Tarefa) => t.id.startsWith("tmp_");

export default function Tarefas() {
  const c = useCores();
  const topo = useSafeAreaInsets().top;
  const router = useRouter();
  const { nova } = useLocalSearchParams<{ nova?: string }>();

  const lista = useTarefas();
  const criar = useCriarTarefa();
  const editar = useEditarTarefa();
  const apagar = useApagarTarefa();
  const ordenar = useOrdenarTarefas();

  // ---- folha de criar/editar ----
  const [folha, setFolha] = useState<{ aberta: boolean; tarefa: Tarefa | null }>({ aberta: false, tarefa: null });
  useEffect(() => {
    if (nova) {
      setFolha({ aberta: true, tarefa: null });
      router.setParams({ nova: undefined });
    }
  }, [nova, router]);

  // ---- feitas nesta visita: ficam riscadas até sair da tela (README da Tarefa) ----
  const [feitasNaVisita, setFeitasNaVisita] = useState<Set<string>>(new Set());
  useFocusEffect(useCallback(() => () => setFeitasNaVisita(new Set()), []));

  // ---- apagar com "Desfazer" por 5 s: some na hora, o DELETE sai depois ----
  const [apagando, setApagando] = useState<Tarefa | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const apagandoRef = useRef<Tarefa | null>(null);
  apagandoRef.current = apagando;
  const efetivar = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const t = apagandoRef.current;
    if (t) apagar.mutate(t.id);
    apagandoRef.current = null;
    setApagando(null);
  };
  const pedirApagar = (t: Tarefa) => {
    efetivar(); // uma de cada vez: a anterior vai na hora
    setApagando(t);
    apagandoRef.current = t;
    timer.current = setTimeout(efetivar, DESFAZER_MS);
  };
  const desfazer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    apagandoRef.current = null;
    setApagando(null);
  };
  useEffect(() => () => efetivar(), []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- o que aparece e em que ordem ----
  const hoje = diaLocal();
  const visiveis = useMemo(() => (lista.data ?? []).filter((t) => t.id !== apagando?.id), [lista.data, apagando]);
  const pendentes = useMemo(() => visiveis.filter((t) => !t.feita), [visiveis]);
  const emOrdem = useMemo(
    () => ordemDoPainel(visiveis.map((t) => (t.feita && feitasNaVisita.has(t.id) ? { ...t, feita: false } : t)), hoje).map((t) => visiveis.find((v) => v.id === t.id)!),
    [visiveis, feitasNaVisita, hoje],
  );
  const posicao = useMemo(() => {
    const m = new Map<string, number>();
    ordemDoPainel(pendentes, hoje).forEach((t, i) => m.set(t.id, i + 1));
    return m;
  }, [pendentes, hoje]);

  // O divisor vai logo depois da 7ª tarefa do painel, se houver mais abaixo.
  const indiceCorte = emOrdem.findIndex((t) => posicao.get(t.id) === LIMITE_TAREFAS_NA_TELA);

  // ---- arrastar pela alça ----
  const [arrasto, setArrasto] = useState<{ id: string; de: number; para: number } | null>(null);
  const arrastoRef = useRef(arrasto);
  arrastoRef.current = arrasto;
  const emOrdemRef = useRef(emOrdem);
  emOrdemRef.current = emOrdem;
  // Posição de cada cartão na lista: o invólucro dá o y (já com o divisor "Daqui para baixo…"
  // quando há) e o cartão dá a altura; o cartão é sempre o último filho do invólucro.
  const involucros = useRef(new Map<string, { y: number; h: number }>());
  const alturas = useRef(new Map<string, number>());
  const layouts = {
    get: (id: string) => {
      const w = involucros.current.get(id);
      const h = alturas.current.get(id);
      return w && h !== undefined ? { y: w.y + w.h - h, h } : undefined;
    },
  };
  const dy = useRef(new Animated.Value(0)).current;
  const alcas = useRef(new Map<string, GestureResponderHandlers>());
  // Os handlers são criados uma vez por tarefa: leem o estado atual por refs.
  const pendentesRef = useRef(pendentes);
  pendentesRef.current = pendentes;
  const ordenarRef = useRef(ordenar.mutate);
  ordenarRef.current = ordenar.mutate;

  const alvoDe = (id: string, deslocamento: number) => {
    const l = layouts.get(id);
    if (!l) return null;
    const centro = l.y + l.h / 2 + deslocamento;
    return emOrdemRef.current.filter((t) => t.id !== id).filter((t) => {
      const o = layouts.get(t.id);
      return o ? o.y + o.h / 2 < centro : false;
    }).length;
  };

  const alcaDe = (id: string): GestureResponderHandlers => {
    let h = alcas.current.get(id);
    if (!h) {
      h = PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          const de = emOrdemRef.current.findIndex((t) => t.id === id);
          dy.setValue(0);
          setArrasto({ id, de, para: de });
        },
        onPanResponderMove: (_e, g) => {
          dy.setValue(g.dy);
          const para = alvoDe(id, g.dy);
          const a = arrastoRef.current;
          if (a && para !== null && para !== a.para) setArrasto({ ...a, para });
        },
        onPanResponderRelease: () => {
          const a = arrastoRef.current;
          dy.setValue(0);
          setArrasto(null);
          if (!a || a.para === a.de) return;
          const ids = emOrdemRef.current.map((t) => t.id);
          ids.splice(a.para, 0, ...ids.splice(a.de, 1));
          const soPendentes = ids.filter((x) => !x.startsWith("tmp_") && pendentesRef.current.some((p) => p.id === x));
          if (soPendentes.length) ordenarRef.current(soPendentes);
        },
        onPanResponderTerminate: () => {
          dy.setValue(0);
          setArrasto(null);
        },
      }).panHandlers;
      alcas.current.set(id, h);
    }
    return h;
  };

  const deslocamento = (id: string, i: number): number => {
    if (!arrasto || id === arrasto.id) return 0;
    const h = (layouts.get(arrasto.id)?.h ?? 60) + GAP;
    if (arrasto.de < arrasto.para && i > arrasto.de && i <= arrasto.para) return -h;
    if (arrasto.para < arrasto.de && i >= arrasto.para && i < arrasto.de) return h;
    return 0;
  };

  const erroMutacao = [criar.error, editar.error, apagar.error, ordenar.error].find(Boolean);
  const vazia = !lista.isPending && emOrdem.length === 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.papel }}>
      <ScrollView
        scrollEnabled={!arrasto}
        contentContainerStyle={{ flexGrow: 1, gap: 12, paddingTop: 24 + topo, paddingHorizontal: 16, paddingBottom: 96 }}
        refreshControl={<RefreshControl refreshing={lista.isRefetching} onRefresh={() => void lista.refetch()} progressViewOffset={topo} />}
      >
        <CabecalhoTela
          titulo="Tarefas"
          direita={vazia ? undefined : <Botao pequeno titulo="Nova" icone="mais" style={{ minHeight: 44 }} onPress={() => setFolha({ aberta: true, tarefa: null })} />}
        />

        {lista.error ? <Aviso tipo="erro" titulo="Sem resposta do servidor">{mensagemDeErro(lista.error)}</Aviso> : null}
        {erroMutacao ? <Aviso tipo="erro" titulo="Não deu para salvar">{mensagemDeErro(erroMutacao)}</Aviso> : null}

        {vazia ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 20, paddingHorizontal: 16 }}>
            <PainelSemTarefas />
            <View style={{ gap: 6 }}>
              <T v="tituloSecao" style={{ textAlign: "center" }}>Nada para fazer</T>
              <T cor="tinta2" style={{ textAlign: "center" }}>
                As {LIMITE_TAREFAS_NA_TELA} primeiras tarefas aparecem no painel, na ordem desta lista.
              </T>
            </View>
            <Botao titulo="Criar tarefa" icone="mais" style={{ alignSelf: "center" }} onPress={() => setFolha({ aberta: true, tarefa: null })} />
          </View>
        ) : (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View style={{ width: 24, height: 24, borderRadius: raio[1], backgroundColor: c.marca, alignItems: "center", justifyContent: "center" }}>
                <T v="legenda" style={{ fontFamily: fonte.texto500, fontSize: 11, lineHeight: 12, color: c.sobreMarca }}>1</T>
              </View>
              <T v="legenda" cor="tinta2" style={{ flex: 1 }}>
                O painel mostra as {LIMITE_TAREFAS_NA_TELA} primeiras. Arraste para mudar a ordem.
              </T>
            </View>
            {lista.isPending ? <T v="legenda" cor="tinta2">Carregando…</T> : null}

            <View style={{ gap: GAP }}>
              {emOrdem.map((t, i) => {
                const pos = posicao.get(t.id) ?? null;
                const noPainel = pos !== null && pos <= LIMITE_TAREFAS_NA_TELA;
                const arrastando = arrasto?.id === t.id;
                const corteAqui = indiceCorte >= 0 && i === indiceCorte + 1;
                return (
                  <View
                    key={t.id}
                    style={{ gap: GAP }}
                    onLayout={(e) => involucros.current.set(t.id, { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height })}
                  >
                    {corteAqui ? <Corte /> : null}
                    <Animated.View
                      onLayout={(e) => alturas.current.set(t.id, e.nativeEvent.layout.height)}
                      style={{
                        zIndex: arrastando ? 10 : 0,
                        elevation: arrastando ? 4 : 0,
                        transform: arrastando ? [{ translateY: dy }, { rotate: "-1deg" }] : [{ translateY: deslocamento(t.id, i) }],
                      }}
                    >
                      <CartaoTarefa
                        texto={t.texto}
                        prazo={t.prazo ? formatarPrazo(t.prazo, hoje) : null}
                        atrasada={atrasada(t, hoje)}
                        pos={noPainel ? pos : null}
                        feita={t.feita}
                        arrastando={arrastando}
                        salvando={temporaria(t)}
                        alca={t.feita || temporaria(t) ? undefined : alcaDe(t.id)}
                        onMarcar={() => {
                          const feita = !t.feita;
                          setFeitasNaVisita((s) => new Set(s).add(t.id));
                          editar.mutate({ id: t.id, feita });
                        }}
                        onAbrir={() => setFolha({ aberta: true, tarefa: t })}
                        onApagar={() => pedirApagar(t)}
                      />
                    </Animated.View>
                  </View>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>

      {apagando ? (
        <View style={{ position: "absolute", left: 16, right: 16, bottom: 12 }}>
          <Desfazer texto={`"${apagando.texto}" apagada`} duracaoMs={DESFAZER_MS} onDesfazer={desfazer} />
        </View>
      ) : null}

      <FolhaTarefa
        aberta={folha.aberta}
        tarefa={folha.tarefa}
        outras={pendentes}
        onFechar={() => setFolha((f) => ({ ...f, aberta: false }))}
        onSalvar={({ texto, prazo }) => {
          if (folha.tarefa) editar.mutate({ id: folha.tarefa.id, texto, prazo });
          else criar.mutate({ texto, prazo });
          setFolha((f) => ({ ...f, aberta: false }));
        }}
        onApagar={
          folha.tarefa
            ? () => {
                const t = folha.tarefa!;
                setFolha((f) => ({ ...f, aberta: false }));
                pedirApagar(t);
              }
            : undefined
        }
      />
    </View>
  );
}
