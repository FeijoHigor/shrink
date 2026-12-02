/** Componentes e cores compartilhados. Sem biblioteca de UI: o app é pequeno. */
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";

export const cores = {
  fundo: "#F4F2EE",
  cartao: "#FFFFFF",
  texto: "#1C1B19",
  suave: "#6B675F",
  borda: "#DDD8CF",
  destaque: "#2F5D50",
  destaqueTexto: "#FFFFFF",
  erro: "#B3261E",
  ok: "#2E7D32",
  aviso: "#9A6700",
};

export function Titulo({ children }: { children: ReactNode }) {
  return <Text style={estilos.titulo}>{children}</Text>;
}

export function Cartao({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[estilos.cartao, style]}>{children}</View>;
}

export function Botao({
  titulo,
  carregando,
  variante = "primario",
  ...resto
}: PressableProps & { titulo: string; carregando?: boolean; variante?: "primario" | "secundario" | "perigo" }) {
  const desabilitado = resto.disabled || carregando;
  return (
    <Pressable
      accessibilityRole="button"
      {...resto}
      disabled={desabilitado}
      style={({ pressed }) => [
        estilos.botao,
        variante === "secundario" && estilos.botaoSecundario,
        variante === "perigo" && estilos.botaoPerigo,
        (pressed || desabilitado) && { opacity: 0.6 },
      ]}
    >
      {carregando ? (
        <ActivityIndicator color={variante === "primario" ? cores.destaqueTexto : cores.destaque} />
      ) : (
        <Text
          style={[
            estilos.botaoTexto,
            variante === "secundario" && { color: cores.destaque },
            variante === "perigo" && { color: cores.erro },
          ]}
        >
          {titulo}
        </Text>
      )}
    </Pressable>
  );
}

export function Campo(props: TextInputProps) {
  return <TextInput placeholderTextColor={cores.suave} {...props} style={[estilos.campo, props.style]} />;
}

export function Erro({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <Text style={estilos.erro}>{children}</Text>;
}

export function Rotulo({ children }: { children: ReactNode }) {
  return <Text style={estilos.rotulo}>{children}</Text>;
}

export const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  conteudo: { padding: 16, gap: 12 },
  titulo: { fontSize: 24, fontWeight: "700", color: cores.texto },
  texto: { fontSize: 16, color: cores.texto },
  suave: { fontSize: 14, color: cores.suave },
  rotulo: { fontSize: 13, fontWeight: "600", color: cores.suave, textTransform: "uppercase", letterSpacing: 0.5 },
  cartao: {
    backgroundColor: cores.cartao,
    borderRadius: 12,
    padding: 16,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: cores.borda,
  },
  botao: {
    backgroundColor: cores.destaque,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 46,
  },
  botaoSecundario: { backgroundColor: "transparent", borderWidth: 1, borderColor: cores.destaque },
  botaoPerigo: { backgroundColor: "transparent", borderWidth: 1, borderColor: cores.erro },
  botaoTexto: { color: cores.destaqueTexto, fontSize: 16, fontWeight: "600" },
  campo: {
    backgroundColor: cores.cartao,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: cores.texto,
  },
  erro: { color: cores.erro, fontSize: 14 },
});
