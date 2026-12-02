/**
 * Código de 6 dígitos (sk-codigo): UM input numérico desenhado como seis células.
 * Colar o código inteiro preenche todas. A célula da vez fica em `marca`, com cursor.
 */
import { useRef, type ComponentRef } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { fonte, raio, useCores } from "@/tema";

export function Codigo({
  valor,
  onChange,
  erro,
  desativado,
}: {
  valor: string;
  onChange: (v: string) => void;
  erro?: boolean;
  desativado?: boolean;
}) {
  const c = useCores();
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const ativa = desativado || valor.length >= 6 ? -1 : valor.length;
  return (
    <Pressable onPress={() => ref.current?.focus()} accessibilityLabel="Código de 6 dígitos" style={{ flexDirection: "row", gap: 6 }}>
      {Array.from({ length: 6 }, (_, i) => {
        const marcada = i === ativa;
        return (
          <View
            key={i}
            style={{
              flex: 1,
              aspectRatio: 4 / 5,
              maxHeight: 64,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: raio[2],
              borderWidth: 1,
              backgroundColor: marcada ? c.marca : c.papelElevado,
              borderColor: erro ? c.erro : marcada ? c.tinta : c.linhaForte,
            }}
          >
            {marcada ? (
              <View style={{ width: 2, height: "50%", backgroundColor: c.sobreMarca }} />
            ) : (
              <Text style={{ fontFamily: fonte.texto500, fontSize: 28, lineHeight: 34, color: erro ? c.erro : c.tinta }}>{valor[i] ?? ""}</Text>
            )}
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={valor}
        onChangeText={(t) => onChange(t.replace(/\D/g, "").slice(0, 6))}
        editable={!desativado}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        autoFocus
        caretHidden
        accessibilityLabel="Código de 6 dígitos"
        style={{ position: "absolute", inset: 0, opacity: 0.011, color: "transparent" }}
      />
    </Pressable>
  );
}
