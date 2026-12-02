/** Componentes de Tarefas (sk-tarefa, sk-corte, sk-desfazer, miniatura vazia), do design system. */
import { useEffect, useRef, type ReactNode } from "react";
import { Animated, PanResponder, Pressable, Text, View, type GestureResponderHandlers } from "react-native";
import { fonte, raio, useCores } from "@/tema";
import { Icone } from "@/ui/Icone";

// ---------- Cartão de tarefa ----------
export function CartaoTarefa({
  texto,
  prazo,
  atrasada,
  pos,
  feita,
  arrastando,
  salvando,
  alca,
  onMarcar,
  onAbrir,
  onApagar,
}: {
  texto: string;
  prazo: string | null;
  atrasada: boolean;
  /** Posição no painel (1–7), ou null quando fica fora. */
  pos: number | null;
  /** Número mostrado no quadrado tracejado quando fora do painel. */
  feita: boolean;
  arrastando?: boolean;
  salvando?: boolean;
  /** Handlers do PanResponder da alça de arrastar. */
  alca?: GestureResponderHandlers;
  onMarcar: () => void;
  onAbrir: () => void;
  onApagar: () => void;
}) {
  const c = useCores();
  const dx = useRef(new Animated.Value(0)).current;
  const onApagarRef = useRef(onApagar);
  onApagarRef.current = onApagar;

  // Deslizar para a esquerda apaga (README da Tarefa).
  const deslize = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dx < -12 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderMove: (_e, g) => dx.setValue(Math.min(0, g.dx)),
      onPanResponderRelease: (_e, g) => {
        if (g.dx < -110) {
          Animated.timing(dx, { toValue: -500, duration: 160, useNativeDriver: true }).start(() => {
            onApagarRef.current();
            dx.setValue(0);
          });
        } else Animated.spring(dx, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(dx, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;

  return (
    <View style={{ borderRadius: raio[2], overflow: "hidden" }}>
      <View
        style={{ position: "absolute", inset: 0, backgroundColor: c.perigo, borderRadius: raio[2], alignItems: "flex-end", justifyContent: "center", paddingRight: 20 }}
        accessibilityElementsHidden
      >
        <Icone nome="lixeira" cor={c.sobrePerigo} />
      </View>
      <Animated.View
        {...deslize.panHandlers}
        style={{
          transform: [{ translateX: dx }],
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          minHeight: 60,
          paddingVertical: 8,
          paddingRight: 8,
          paddingLeft: 4,
          backgroundColor: c.papelElevado,
          borderWidth: 1,
          borderColor: arrastando ? c.tinta : c.papelElevado,
          borderRadius: raio[2],
        }}
      >
        <View {...alca} accessibilityRole="adjustable" accessibilityLabel="Arrastar para reordenar" style={{ width: 28, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Icone nome="alca" tamanho={20} cor={c.tinta3} />
        </View>
        <View
          accessibilityLabel={pos ? `Posição ${pos} no painel` : "Fora do painel"}
          style={{
            width: 24,
            height: 24,
            borderRadius: raio[1],
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pos ? c.marca : c.papelElevado,
            borderWidth: pos ? 0 : 1,
            borderStyle: "dashed",
            borderColor: c.linhaForte,
          }}
        >
          <Text style={{ fontFamily: fonte.texto500, fontSize: 11, lineHeight: 12, color: pos ? c.sobreMarca : c.tinta3 }}>{pos ?? ""}</Text>
        </View>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: feita, disabled: salvando }}
          accessibilityLabel="Marcar como feita"
          onPress={onMarcar}
          disabled={salvando}
          hitSlop={10}
          style={{
            width: 24,
            height: 24,
            borderRadius: raio[1],
            borderWidth: 1.5,
            borderColor: feita ? c.primario : c.linhaForte,
            backgroundColor: feita ? c.primario : c.papelElevado,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {feita ? <Icone nome="check" tamanho={16} cor={c.sobrePrimario} /> : null}
        </Pressable>
        <Pressable onPress={onAbrir} disabled={salvando} accessibilityHint="Abre a edição" style={{ flex: 1, minWidth: 0, minHeight: 44, justifyContent: "center" }}>
          <Text
            numberOfLines={2}
            style={{
              fontFamily: fonte.texto400,
              fontSize: 16,
              // No Android (nova arquitetura) o risco some quando há lineHeight.
              lineHeight: feita ? undefined : 22,
              color: feita ? c.tinta3 : c.tinta,
              textDecorationLine: feita ? "line-through" : "none",
            }}
          >
            {texto}
          </Text>
        </Pressable>
        {prazo ? <ChipPrazo prazo={prazo} atrasada={atrasada && !feita} /> : null}
      </Animated.View>
    </View>
  );
}

export function ChipPrazo({ prazo, atrasada, escuro }: { prazo: string; atrasada: boolean; escuro?: boolean }) {
  const c = useCores();
  const fundo = atrasada ? (escuro ? c.sobreNoite : c.primario) : "transparent";
  return (
    <View
      style={{
        paddingVertical: 2,
        paddingHorizontal: 10,
        borderRadius: raio.pilula,
        borderWidth: 1,
        borderColor: atrasada ? fundo : escuro ? c.noiteLinha : c.linhaForte,
        backgroundColor: fundo,
      }}
    >
      <Text
        style={{
          fontFamily: atrasada ? fonte.texto600 : fonte.texto400,
          fontSize: 12,
          lineHeight: 18,
          color: atrasada ? (escuro ? c.noite : c.sobrePrimario) : escuro ? c.sobreNoite2 : c.tinta2,
        }}
      >
        {prazo}
      </Text>
    </View>
  );
}

// ---------- Divisor do painel (sk-corte) ----------
export function Corte() {
  const c = useCores();
  const tracejado = <View style={{ flex: 1, borderTopWidth: 2, borderStyle: "dashed", borderColor: c.linhaForte, height: 0 }} />;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 }}>
      {tracejado}
      <Text style={{ fontFamily: fonte.texto600, fontSize: 13, lineHeight: 18, color: c.tinta2 }}>Daqui para baixo não aparece no painel</Text>
      {tracejado}
    </View>
  );
}

// ---------- Desfazer (sk-desfazer v2) ----------
export function Desfazer({ texto, duracaoMs, onDesfazer }: { texto: string; duracaoMs: number; onDesfazer: () => void }) {
  const c = useCores();
  const tempo = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    tempo.setValue(1);
    const a = Animated.timing(tempo, { toValue: 0, duration: duracaoMs, useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [texto, duracaoMs, tempo]);
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, paddingRight: 8, paddingLeft: 16, minHeight: 52, borderRadius: raio.pilula, backgroundColor: c.noite }}>
        <Text numberOfLines={2} style={{ flex: 1, fontFamily: fonte.texto400, fontSize: 15, lineHeight: 20, color: c.sobreNoite }}>
          {texto}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onDesfazer}
          style={({ pressed }) => ({ minHeight: 36, paddingVertical: 8, paddingHorizontal: 14, borderRadius: raio.pilula, backgroundColor: c.sobreNoite, opacity: pressed ? 0.7 : 1 })}
        >
          <Text style={{ fontFamily: fonte.texto600, fontSize: 15, lineHeight: 20, color: c.noite }}>Desfazer</Text>
        </Pressable>
      </View>
      <Animated.View
        style={{ height: 2, marginTop: -2, marginHorizontal: 24, backgroundColor: c.tinta, width: tempo.interpolate({ inputRange: [0, 1], outputRange: ["0%", "88%"] }) }}
      />
    </View>
  );
}

// ---------- Miniatura da tela Tarefas vazia (TarefasVazia) ----------
export function PainelSemTarefas() {
  const c = useCores();
  const p = c.epaperTinta;
  const aba = (rotulo: string, atual: boolean, primeira: boolean): ReactNode => (
    <Text
      key={rotulo}
      style={{
        flex: 1,
        textAlign: "center",
        fontFamily: atual ? fonte.sans700 : fonte.sans400,
        fontSize: 9,
        lineHeight: 13,
        color: atual ? c.epaperPapel : p,
        backgroundColor: atual ? p : c.epaperPapel,
        borderLeftWidth: primeira ? 0 : 1,
        borderColor: p,
      }}
    >
      {rotulo}
    </Text>
  );
  return (
    <View style={{ padding: 10, borderRadius: 12, backgroundColor: c.tinta }} accessibilityLabel="O painel mostra: Nenhuma tarefa">
      <View style={{ width: 160, height: 120, backgroundColor: c.epaperPapel, overflow: "hidden" }}>
        <View style={{ height: 13, borderBottomWidth: 1, borderColor: p, paddingLeft: 5 }}>
          <Text style={{ fontFamily: fonte.sans400, fontSize: 10, lineHeight: 12, color: p }}>Tarefas</Text>
        </View>
        <Text style={{ position: "absolute", left: 0, right: 0, top: 40, textAlign: "center", fontFamily: fonte.sans400, fontSize: 11, lineHeight: 14, color: p }}>Nenhuma tarefa</Text>
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 14, borderTopWidth: 1, borderColor: p, flexDirection: "row" }}>
          {[aba("Clima", false, true), aba("Uso de IA", false, false), aba("Tarefas", true, false)]}
        </View>
      </View>
    </View>
  );
}
