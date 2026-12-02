import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Campo, cores, estilos } from "@/ui";
import { diaLocal } from "./painel";

/** `dd/mm/aaaa` → `aaaa-mm-dd`, ou null se não for uma data válida. */
export function lerDataBr(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(a, mes - 1, d));
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== mes - 1 || dt.getUTCDate() !== d) return null;
  return `${a}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export const paraDataBr = (iso: string) => iso.split("-").reverse().join("/");

function Chip({ rotulo, ativo, onPress }: { rotulo: string; ativo: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      onPress={onPress}
      style={{
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: ativo ? cores.destaque : cores.borda,
        backgroundColor: ativo ? cores.destaque : cores.cartao,
      }}
    >
      <Text style={{ color: ativo ? cores.destaqueTexto : cores.texto, fontSize: 14 }}>{rotulo}</Text>
    </Pressable>
  );
}

/**
 * Prazo opcional (APP-6): atalhos Hoje/Amanhã/Sem prazo ou uma data digitada.
 * `onChange(undefined)` quando o texto digitado ainda não é uma data válida.
 */
export function EditorPrazo({ valor, onChange }: { valor: string | null; onChange: (v: string | null | undefined) => void }) {
  const hoje = diaLocal();
  const amanha = diaLocal(1);
  const [texto, setTexto] = useState(valor && valor !== hoje && valor !== amanha ? paraDataBr(valor) : "");

  useEffect(() => {
    if (valor === null || valor === hoje || valor === amanha) setTexto("");
  }, [valor, hoje, amanha]);

  const invalido = texto.trim() !== "" && lerDataBr(texto) === null;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <Chip rotulo="Sem prazo" ativo={valor === null} onPress={() => onChange(null)} />
        <Chip rotulo="Hoje" ativo={valor === hoje} onPress={() => onChange(hoje)} />
        <Chip rotulo="Amanhã" ativo={valor === amanha} onPress={() => onChange(amanha)} />
        <Campo
          value={texto}
          onChangeText={(t) => {
            setTexto(t);
            if (t.trim() === "") onChange(null);
            else onChange(lerDataBr(t) ?? undefined);
          }}
          placeholder="dd/mm/aaaa"
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          style={{ paddingVertical: 6, minWidth: 120, fontSize: 14 }}
        />
      </View>
      {invalido ? <Text style={[estilos.suave, { color: cores.erro }]}>Data inválida. Use dd/mm/aaaa.</Text> : null}
    </View>
  );
}
