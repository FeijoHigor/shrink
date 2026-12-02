/**
 * Componentes básicos do design system "shrink" (classes `sk-` do bundle.css v2), em React
 * Native. Cada um diz de qual classe veio. Guia: README de cada componente no design system.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  Easing,
  Pressable,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useRouter } from "expo-router";
import { alvoToque, fonte, raio, texto, useCores, type Cores } from "@/tema";
import { Icone, Simbolo, type NomeIcone } from "./Icone";

// ---------- Texto ----------
export function T({
  v = "corpo",
  cor,
  style,
  children,
  ...resto
}: { v?: keyof typeof texto; cor?: keyof Cores; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number }) {
  const c = useCores();
  return (
    <Text {...resto} style={[texto[v], { color: c[cor ?? "tinta"] }, style]}>
      {children}
    </Text>
  );
}

// ---------- Marca (sk-marca) ----------
export function Marca({ grande }: { grande?: boolean }) {
  const c = useCores();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }} accessibilityRole="header" accessibilityLabel="shrink">
      <Simbolo tamanho={grande ? 48 : 28} cor={c.tinta} />
      <Text
        style={{
          fontFamily: fonte.texto600,
          color: c.tinta,
          fontSize: grande ? 40 : 24,
          lineHeight: grande ? 44 : 28,
          letterSpacing: grande ? -0.6 : -0.3,
        }}
      >
        shrink
      </Text>
    </View>
  );
}

// ---------- Giro (sk-btn__giro) ----------
export function Giro({ cor, fundo, tamanho = 18 }: { cor: string; fundo: string; tamanho?: number }) {
  const giro = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(giro, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [giro]);
  const rotate = giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <Animated.View
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho / 2,
        borderWidth: 2,
        borderColor: cor,
        borderRightColor: fundo,
        transform: [{ rotate }],
      }}
    />
  );
}

// ---------- Botão (sk-btn) ----------
export type VarianteBotao = "primario" | "secundario" | "fantasma" | "perigo" | "perigoContorno";

export function Botao({
  titulo,
  variante = "primario",
  bloco,
  pequeno,
  icone,
  carregando,
  textoCarregando,
  ativo,
  disabled,
  style,
  ...resto
}: Omit<PressableProps, "style"> & {
  titulo: string;
  variante?: VarianteBotao;
  bloco?: boolean;
  pequeno?: boolean;
  icone?: NomeIcone;
  carregando?: boolean;
  /** Gerúndio com reticências ("Verificando…"). */
  textoCarregando?: string;
  /** Chip de escolha marcado (aria-pressed): vira primário com check. */
  ativo?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useCores();
  const v = ativo ? "primario" : variante;
  const desativado = disabled || carregando;
  const cores: Record<VarianteBotao, { fundo: string; texto: string; borda: string }> = {
    primario: { fundo: c.primario, texto: c.sobrePrimario, borda: c.primario },
    secundario: { fundo: c.papelElevado, texto: c.tinta, borda: c.linhaForte },
    fantasma: { fundo: c.papel, texto: c.tinta, borda: c.papel },
    perigo: { fundo: c.perigo, texto: c.sobrePerigo, borda: c.perigo },
    perigoContorno: { fundo: c.papelElevado, texto: c.erro, borda: c.erro },
  };
  const k = desativado && !carregando
    ? { fundo: c.papelAfundado, texto: c.tinta3, borda: c.papelAfundado }
    : cores[v];
  const tamIcone = pequeno ? 16 : 20;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!desativado, busy: !!carregando, selected: ativo }}
      disabled={desativado}
      {...resto}
      style={({ pressed }) => [
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          minHeight: pequeno ? 38 : 50,
          paddingHorizontal: v === "fantasma" ? 14 : pequeno ? 14 : 22,
          borderRadius: raio.pilula,
          borderWidth: 2,
          backgroundColor: k.fundo,
          borderColor: k.borda,
          alignSelf: bloco ? "stretch" : "flex-start",
          opacity: pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {carregando ? <Giro cor={k.texto} fundo={k.fundo} /> : ativo ? <Icone nome="check" tamanho={16} cor={k.texto} /> : icone ? <Icone nome={icone} tamanho={tamIcone} cor={k.texto} /> : null}
      <Text
        style={{
          fontFamily: fonte.texto600,
          fontSize: pequeno ? 13 : 15,
          lineHeight: pequeno ? 20 : 24,
          color: k.texto,
          textAlign: "center",
          flexShrink: 1,
        }}
      >
        {carregando && textoCarregando ? textoCarregando : titulo}
        {v === "fantasma" ? " →" : ""}
      </Text>
    </Pressable>
  );
}

// ---------- Campo (sk-campo) ----------
export function Campo({
  rotulo,
  ajuda,
  ajudaDireita,
  erro,
  icone,
  acao,
  multiline,
  ...entrada
}: TextInputProps & {
  rotulo: string;
  ajuda?: string | null;
  ajudaDireita?: string;
  erro?: boolean;
  icone?: NomeIcone;
  acao?: ReactNode;
}) {
  const c = useCores();
  const [foco, setFoco] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontFamily: fonte.texto600, fontSize: 14, lineHeight: 20, color: c.tinta }}>{rotulo}</Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: multiline ? "flex-start" : "center",
          gap: 8,
          minHeight: multiline ? 76 : 54,
          paddingHorizontal: foco ? 13 : 14,
          paddingVertical: multiline ? 12 : 0,
          backgroundColor: c.papelElevado,
          borderWidth: foco ? 2 : 1,
          borderColor: erro ? c.erro : foco ? c.tinta : c.linhaForte,
          borderRadius: raio[2],
        }}
      >
        {icone ? <Icone nome={icone} tamanho={20} cor={c.tinta2} /> : null}
        <TextInput
          placeholderTextColor={c.tinta3}
          accessibilityLabel={rotulo}
          {...entrada}
          multiline={multiline}
          onFocus={(e) => {
            setFoco(true);
            entrada.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFoco(false);
            entrada.onBlur?.(e);
          }}
          style={[
            { flex: 1, minWidth: 0, fontFamily: fonte.texto400, fontSize: 16, lineHeight: 24, color: c.tinta, paddingVertical: multiline ? 0 : 12 },
            multiline && { textAlignVertical: "top" },
            entrada.style,
          ]}
        />
        {acao}
      </View>
      {ajuda || ajudaDireita ? (
        <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start", justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", gap: 6, flex: 1 }}>
            {erro && ajuda ? <Icone nome="erro" tamanho={16} cor={c.erro} /> : null}
            {ajuda ? (
              <Text style={{ fontFamily: erro ? fonte.texto600 : fonte.texto400, fontSize: 13, lineHeight: 18, color: erro ? c.erro : c.tinta2, flex: 1 }}>
                {ajuda}
              </Text>
            ) : null}
          </View>
          {ajudaDireita ? <Text style={{ ...texto.legenda, color: c.tinta2 }}>{ajudaDireita}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

// ---------- Aviso (sk-aviso) ----------
export function Aviso({
  tipo,
  titulo,
  children,
  acoes,
  elevado,
}: {
  tipo?: "erro" | "aviso" | "ok" | "dica";
  titulo?: string;
  children?: ReactNode;
  acoes?: ReactNode;
  /** Fundo `papel-elevado` (os avisos neutros dos protótipos). */
  elevado?: boolean;
}) {
  const c = useCores();
  const fundo = tipo === "erro" ? c.erroFundo : tipo === "aviso" ? c.avisoFundo : tipo === "ok" ? c.okFundo : tipo === "dica" || elevado ? c.papelElevado : c.papelAfundado;
  const destaque = tipo === "erro" ? c.erro : tipo === "aviso" ? c.aviso : tipo === "ok" ? c.ok : c.tinta;
  const icone: NomeIcone = tipo === "erro" ? "erro" : tipo === "aviso" ? "alerta" : tipo === "ok" ? "check" : "info";
  return (
    <View
      accessibilityRole={tipo === "erro" ? "alert" : undefined}
      style={{
        flexDirection: "row",
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: raio[2],
        backgroundColor: fundo,
        borderWidth: tipo === "dica" ? 2 : 1,
        borderColor: tipo === "dica" ? c.marca : tipo ? fundo : elevado ? c.papelElevado : c.linha,
      }}
    >
      <View style={{ paddingTop: 1 }}>
        <Icone nome={icone} cor={destaque} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        {titulo ? <Text style={{ fontFamily: fonte.texto600, fontSize: 16, lineHeight: 22, color: destaque }}>{titulo}</Text> : null}
        {children ? <Text style={{ fontFamily: fonte.texto400, fontSize: 14, lineHeight: 20, color: c.tinta }}>{children}</Text> : null}
        {acoes ? <View style={{ flexDirection: "row", gap: 8, marginTop: 8, flexWrap: "wrap" }}>{acoes}</View> : null}
      </View>
    </View>
  );
}

// ---------- Selo (sk-selo) ----------
export function Selo({ tipo, icone, children }: { tipo?: "ok" | "aviso" | "erro"; icone?: NomeIcone; children: string }) {
  const c = useCores();
  const fundo = tipo === "ok" ? c.okFundo : tipo === "aviso" ? c.avisoFundo : tipo === "erro" ? c.erroFundo : c.papelAfundado;
  const cor = tipo === "ok" ? c.ok : tipo === "aviso" ? c.aviso : tipo === "erro" ? c.erro : c.tinta;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 3, paddingLeft: 10, paddingRight: 12, borderRadius: raio.pilula, backgroundColor: fundo }}>
      {icone ? <Icone nome={icone} tamanho={16} cor={cor} /> : null}
      <Text style={{ fontFamily: fonte.texto500, fontSize: 12, lineHeight: 20, color: cor }}>{children}</Text>
    </View>
  );
}

// ---------- Cartão, item, grupo (sk-cartao, sk-item, sk-grupo) ----------
export function Cartao({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useCores();
  return (
    <View style={[{ backgroundColor: c.papelElevado, borderWidth: 1, borderColor: c.papelElevado, borderRadius: raio[2], overflow: "hidden" }, style]}>
      {children}
    </View>
  );
}

export function Divisor() {
  const c = useCores();
  return <View style={{ height: 1, backgroundColor: c.linha }} />;
}

export function Item({
  icone,
  titulo,
  sub,
  perigo,
  seta,
  selecionado,
  onPress,
  disabled,
  direita,
}: {
  icone?: NomeIcone;
  titulo: string;
  sub?: string;
  perigo?: boolean;
  seta?: boolean;
  selecionado?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  direita?: ReactNode;
}) {
  const c = useCores();
  const fundo = selecionado ? c.marca : c.papelElevado;
  // Desativado (ação de outra fase): tudo em `tinta-3`, o motivo vai num texto perto.
  const cor = selecionado ? c.sobreMarca : disabled ? c.tinta3 : perigo ? c.erro : c.tinta;
  const corSub = selecionado ? c.sobreMarca : disabled ? c.tinta3 : c.tinta2;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: selecionado, disabled }}
      onPress={onPress}
      disabled={disabled || !onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 56,
        paddingVertical: 8,
        paddingHorizontal: 16,
        backgroundColor: fundo,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {icone ? <Icone nome={icone} cor={selecionado || perigo || disabled ? cor : c.tinta2} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: selecionado || perigo ? fonte.texto600 : fonte.texto400, fontSize: 16, lineHeight: 22, color: cor }}>{titulo}</Text>
        {sub ? <Text style={{ ...texto.legenda, color: corSub }}>{sub}</Text> : null}
      </View>
      {direita}
      {selecionado ? <Icone nome="check" tamanho={20} cor={cor} /> : null}
      {seta ? <Icone nome="direita" tamanho={20} cor={c.tinta2} /> : null}
    </Pressable>
  );
}

export function GrupoTitulo({ children }: { children: string }) {
  const c = useCores();
  return <Text style={{ fontFamily: fonte.texto600, fontSize: 14, lineHeight: 20, color: c.tinta2, paddingHorizontal: 4, paddingBottom: 8 }}>{children}</Text>;
}

// ---------- Linha de status (sk-status) ----------
export function Status({
  icone,
  rotulo,
  valor,
  estado,
  mono,
}: {
  icone: NomeIcone;
  rotulo: string;
  valor: string;
  estado?: "ok" | "aviso" | "erro";
  mono?: boolean;
}) {
  const c = useCores();
  const cor = estado ? c[estado] : undefined;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8, paddingHorizontal: 16 }}>
      <Icone nome={icone} cor={cor ?? c.tinta2} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ ...texto.legenda, color: c.tinta2 }}>{rotulo}</Text>
        <Text numberOfLines={1} style={{ fontFamily: mono ? fonte.texto500 : fonte.texto600, fontSize: 16, lineHeight: 22, color: cor ?? c.tinta }}>
          {valor}
        </Text>
      </View>
    </View>
  );
}

// ---------- Topo de tela secundária (sk-topo) ----------
export function Topo({ titulo, icone = "voltar", rotuloVoltar = "Voltar", onVoltar }: { titulo?: string; icone?: "voltar" | "fechar"; rotuloVoltar?: string; onVoltar?: () => void }) {
  const c = useCores();
  const router = useRouter();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 64, paddingVertical: 8, paddingRight: 8, paddingLeft: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rotuloVoltar}
        onPress={onVoltar ?? (() => router.back())}
        style={({ pressed }) => ({ width: alvoToque, height: alvoToque, alignItems: "center", justifyContent: "center", borderRadius: raio[2], opacity: pressed ? 0.6 : 1 })}
      >
        <Icone nome={icone} cor={c.tinta} />
      </Pressable>
      {titulo ? <Text accessibilityRole="header" style={{ fontFamily: fonte.texto600, fontSize: 20, lineHeight: 26, color: c.tinta, flex: 1 }}>{titulo}</Text> : null}
    </View>
  );
}

// ---------- Seção (sk-secao) ----------
export function Secao({ titulo, link }: { titulo: string; link?: string }) {
  const c = useCores();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: 4 }}>
      <Text style={{ fontFamily: fonte.texto600, fontSize: 14, lineHeight: 20, color: c.tinta }}>{titulo}</Text>
      {link ? <Text style={{ ...texto.legenda, color: c.tinta2 }}>{link}</Text> : null}
    </View>
  );
}

// ---------- Cabeçalho de tela com aba (titulo-tela + ação) ----------
export function CabecalhoTela({ titulo, direita }: { titulo: string; direita?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 48 }}>
      <T v="tituloTela" style={{ flexShrink: 1 }}>
        {titulo}
      </T>
      {direita}
    </View>
  );
}
