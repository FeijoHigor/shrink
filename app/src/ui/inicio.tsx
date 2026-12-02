/** Componentes do Início: Herói com matriz de pontos, Recolhível, Widget e MiniPainel. */
import { useMemo, useState, type ReactNode } from "react";
import { LayoutAnimation, Platform, Pressable, Text, UIManager, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { fonte, raio, texto, useCores } from "@/tema";
import { Icone, RETANGULOS_MARCA, Simbolo, type NomeIcone } from "./Icone";

if (Platform.OS === "android") UIManager.setLayoutAnimationEnabledExperimental?.(true);

// ---------- Matriz de pontos (sk-matriz): o símbolo em pontos de e-paper ----------
function pontosDaMatriz() {
  const acesos = new Set<string>();
  for (const [x, y, w, h] of RETANGULOS_MARCA) for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) acesos.add(`${i},${j}`);
  const pontos: { x: number; y: number; r: number }[] = [];
  for (let j = 0; j < 32; j++)
    for (let i = 0; i < 32; i++) {
      const d = Math.hypot(i - 15.5, j - 15.5);
      const r = acesos.has(`${i},${j}`) ? 3.4 : 1.3 * Math.max(0, 1 - d / 17);
      if (r >= 0.35) pontos.push({ x: i * 8 + 4, y: j * 8 + 4, r });
    }
  return pontos;
}

export function Matriz({ apagada }: { apagada?: boolean }) {
  const c = useCores();
  const pontos = useMemo(pontosDaMatriz, []);
  return (
    <View style={{ alignItems: "center", opacity: apagada ? 0.55 : 1 }} accessibilityRole="image" accessibilityLabel={apagada ? "Símbolo do shrink em pontos, apagado" : "Símbolo do shrink em pontos"}>
      <Svg width={132} height={132} viewBox="0 0 256 256">
        {pontos.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill={c.sobreNoite} />
        ))}
      </Svg>
    </View>
  );
}

// ---------- Herói (sk-heroi) ----------
export function Circulo({ icone, rotulo, onPress }: { icone: NomeIcone; rotulo: string; onPress: () => void }) {
  const c = useCores();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: raio.pilula,
        backgroundColor: c.noite2,
        borderWidth: 1,
        borderColor: c.noiteLinha,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icone nome={icone} tamanho={20} cor={c.sobreNoite} />
    </Pressable>
  );
}

export function PilulaPainel({ nome, sub, erro }: { nome: string; sub: string; erro?: boolean }) {
  const c = useCores();
  return (
    <View style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 5, paddingLeft: 5, paddingRight: 16, borderRadius: raio.pilula, backgroundColor: c.noite2, borderWidth: 1, borderColor: c.noiteLinha, minWidth: 0 }}>
      <View style={{ width: 34, height: 34, borderRadius: raio.pilula, backgroundColor: c.sobreNoite, alignItems: "center", justifyContent: "center" }}>
        <Simbolo tamanho={18} cor={c.noite} />
      </View>
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonte.texto600, fontSize: 13, lineHeight: 16, color: c.sobreNoite }}>{nome}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: erro ? c.erro : c.sobreNoite }} />
          <Text numberOfLines={1} style={{ fontFamily: fonte.texto400, fontSize: 11, lineHeight: 14, color: c.sobreNoite2, flexShrink: 1 }}>{sub}</Text>
        </View>
      </View>
    </View>
  );
}

export function Chip({ icone, rotulo, onPress, claro }: { icone: NomeIcone; rotulo: string; onPress: () => void; claro?: boolean }) {
  const c = useCores();
  const cor = claro ? c.noite : c.sobreNoite;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 40,
        paddingHorizontal: 14,
        borderRadius: raio.pilula,
        backgroundColor: claro ? c.sobreNoite : c.noite2,
        borderWidth: 1,
        borderColor: claro ? c.sobreNoite : c.noiteLinha,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icone nome={icone} tamanho={16} cor={cor} />
      <Text style={{ fontFamily: fonte.texto400, fontSize: 13, lineHeight: 18, color: cor }}>{rotulo}</Text>
    </Pressable>
  );
}

export function Heroi({
  topo,
  barra,
  matrizApagada,
  sobrelinha,
  titulo,
  chips,
}: {
  topo: number;
  barra: ReactNode;
  matrizApagada?: boolean;
  sobrelinha: string;
  titulo: string;
  chips: ReactNode;
}) {
  const c = useCores();
  return (
    <View
      style={{
        backgroundColor: c.noite,
        borderBottomLeftRadius: raio[4],
        borderBottomRightRadius: raio[4],
        paddingTop: 20 + topo,
        paddingHorizontal: 16,
        paddingBottom: 20,
        gap: 14,
        borderWidth: matrizApagada ? 1 : 0,
        borderTopWidth: 0,
        borderColor: c.noiteLinha,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>{barra}</View>
      <Matriz apagada={matrizApagada} />
      <Text style={{ ...texto.sobrelinha, color: c.sobreNoite2 }}>{`> ${sobrelinha}_`}</Text>
      <Text accessibilityRole="header" style={{ ...texto.destaque, color: c.sobreNoite }}>{titulo}</Text>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>{chips}</View>
    </View>
  );
}

// ---------- Recolhível (sk-recolhe) ----------
export function Recolhivel({
  icone,
  rotulo,
  resumo,
  estado,
  alerta,
  children,
}: {
  icone: NomeIcone;
  rotulo: string;
  resumo: string;
  estado?: "ok" | "aviso" | "erro";
  alerta?: boolean;
  children: ReactNode;
}) {
  const c = useCores();
  const [aberto, setAberto] = useState(false);
  const cor = estado ? c[estado] : c.tinta;
  return (
    <View style={{ backgroundColor: c.papelElevado, borderRadius: raio[2], borderWidth: 1, borderColor: alerta ? c.erro : c.papelElevado, overflow: "hidden" }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: aberto }}
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.create(280, "easeInEaseOut", "opacity"));
          setAberto(!aberto);
        }}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 8, paddingHorizontal: 16 }}
      >
        <Icone nome={icone} cor={cor} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ ...texto.legenda, color: c.tinta2 }}>{rotulo}</Text>
          <Text numberOfLines={1} style={{ fontFamily: fonte.texto600, fontSize: 16, lineHeight: 22, color: cor }}>{resumo}</Text>
        </View>
        <View style={{ transform: [{ rotate: aberto ? "180deg" : "0deg" }] }}>
          <Icone nome="abaixo" cor={c.tinta2} />
        </View>
      </Pressable>
      {aberto ? <View style={{ borderTopWidth: 1, borderTopColor: c.linha }}>{children}</View> : null}
    </View>
  );
}

// ---------- Widget (sk-widget v2) ----------
export function Widget({
  icone,
  titulo,
  num,
  escuro,
  alerta,
  largo,
  onPress,
  children,
  style,
}: {
  icone: NomeIcone;
  titulo: string;
  num?: string;
  escuro?: boolean;
  alerta?: boolean;
  largo?: boolean;
  onPress: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useCores();
  const corTopo = alerta ? c.erro : escuro ? c.sobreNoite : c.tinta;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={titulo}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexBasis: largo ? "100%" : "47%",
          flexGrow: 1,
          minHeight: 116,
          padding: 14,
          gap: 8,
          borderRadius: raio[2],
          backgroundColor: escuro ? c.noite : c.papelElevado,
          borderWidth: alerta ? 2 : 1,
          borderColor: alerta ? c.erro : pressed ? c.tinta : escuro ? c.noite : c.papelElevado,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icone nome={icone} tamanho={20} cor={corTopo} />
        <Text style={{ fontFamily: fonte.texto600, fontSize: 13, lineHeight: 20, color: corTopo }}>{titulo}</Text>
      </View>
      {num ? (
        <Text style={{ position: "absolute", top: 14, right: 14, fontFamily: fonte.texto500, fontSize: 11, lineHeight: 16, letterSpacing: 1, color: escuro ? c.sobreNoite2 : c.tinta3 }}>{num}</Text>
      ) : null}
      {children}
    </Pressable>
  );
}

export function WidgetValor({ children, escuro }: { children: string; escuro?: boolean }) {
  const c = useCores();
  return <Text style={{ fontFamily: fonte.texto500, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, color: escuro ? c.sobreNoite : c.tinta }}>{children}</Text>;
}

export function WidgetSub({ children, escuro, cor }: { children: ReactNode; escuro?: boolean; cor?: string }) {
  const c = useCores();
  return <Text style={{ fontFamily: fonte.texto400, fontSize: 12, lineHeight: 16, color: cor ?? (escuro ? c.sobreNoite2 : c.tinta2) }}>{children}</Text>;
}

export function Tag({ children, escuro }: { children: string; escuro?: boolean }) {
  const c = useCores();
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 1, borderRadius: raio.pilula, backgroundColor: escuro ? c.sobreNoite : c.marca }}>
      <Text style={{ fontFamily: fonte.texto600, fontSize: 10, lineHeight: 16, letterSpacing: 1, textTransform: "uppercase", color: escuro ? c.noite : c.sobreMarca }}>{children}</Text>
    </View>
  );
}

// ---------- Miniatura do painel (sk-painel): sempre 1 bit ----------
const TELAS: Record<string, string> = { clima: "Clima", ia: "IA", tarefas: "Tarefas" };

/** Miniatura com a barra de abas do e-paper; `tela` é o id da tela que o painel mostra. */
export function MiniPainel({ tela, idade, valor, largura = 96, altura = 54 }: { tela: string | null; idade?: string | null; valor?: string | null; largura?: number; altura?: number }) {
  const c = useCores();
  const preto = c.epaperTinta;
  const titulo = (tela && TELAS[tela]) || "shrink";
  return (
    <View style={{ alignSelf: "flex-start", padding: 5, borderRadius: 8, backgroundColor: c.tinta }}>
      <View style={{ width: largura, height: altura, backgroundColor: c.epaperPapel, overflow: "hidden" }}>
        <View style={{ height: 9, borderBottomWidth: 1, borderColor: preto, paddingLeft: 3, flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ fontFamily: fonte.sans400, fontSize: 7, lineHeight: 8, color: preto }}>{titulo}</Text>
          {idade ? <Text style={{ fontFamily: fonte.sans400, fontSize: 6, lineHeight: 8, color: preto, paddingRight: 3 }}>{idade}</Text> : null}
        </View>
        {valor ? <Text style={{ position: "absolute", left: 3, top: 12, fontFamily: fonte.num500, fontSize: 22, lineHeight: 24, color: preto }}>{valor}</Text> : null}
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 9, borderTopWidth: 1, borderColor: preto, flexDirection: "row" }}>
          {(["clima", "ia", "tarefas"] as const).map((id, i) => {
            const atual = id === tela;
            return (
              <Text
                key={id}
                style={{
                  flex: 1,
                  textAlign: "center",
                  fontFamily: fonte.sans400,
                  fontSize: 6,
                  lineHeight: 8,
                  color: atual ? c.epaperPapel : preto,
                  backgroundColor: atual ? preto : c.epaperPapel,
                  borderLeftWidth: i > 0 ? 1 : 0,
                  borderColor: preto,
                }}
              >
                {TELAS[id]}
              </Text>
            );
          })}
        </View>
      </View>
    </View>
  );
}
