/**
 * Folha de criar/editar tarefa (artboard "Tarefas · criar/editar"): texto até 80, prazo
 * (Sem prazo, Hoje, Amanhã, Escolher data), prévia "No painel" e Apagar/Salvar.
 */
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LIMITE_TAREFAS_NA_TELA, type Tarefa } from "@shrink/contracts";
import { fonte, raio, texto, useCores } from "@/tema";
import { Botao, Campo, T } from "@/ui/base";
import { Icone } from "@/ui/Icone";
import { diaLocal, formatarPrazo, ordemDoPainel } from "./painel";

const LIMITE = 80;
const aData = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(a, m - 1, d);
};
const doDia = (d: Date) => diaLocal(0, d);

export interface DadosTarefa {
  texto: string;
  prazo: string | null;
}

export function FolhaTarefa({
  aberta,
  tarefa,
  outras,
  onFechar,
  onSalvar,
  onApagar,
}: {
  aberta: boolean;
  /** null = nova tarefa. */
  tarefa: Tarefa | null;
  /** As outras tarefas pendentes, para calcular a posição no painel. */
  outras: Tarefa[];
  onFechar: () => void;
  onSalvar: (d: DadosTarefa) => void;
  onApagar?: () => void;
}) {
  const c = useCores();
  const baixo = useSafeAreaInsets().bottom;
  const [textoT, setTextoT] = useState("");
  const [prazo, setPrazo] = useState<string | null>(null);

  useEffect(() => {
    if (aberta) {
      setTextoT(tarefa?.texto ?? "");
      setPrazo(tarefa?.prazo ?? null);
    }
  }, [aberta, tarefa]);

  const hoje = diaLocal();
  const amanha = diaLocal(1);
  const escolhida = prazo !== null && prazo !== hoje && prazo !== amanha;
  const limpo = textoT.trim();

  // Posição no painel com este prazo (mesma ordem do backend).
  const candidata: Tarefa = {
    id: tarefa?.id ?? "__nova__",
    texto: limpo,
    prazo,
    feita: false,
    ordem: tarefa?.ordem ?? outras.reduce((m, t) => Math.max(m, t.ordem), -1) + 1,
    criadaEm: "",
    atualizadaEm: "",
  };
  const pos = ordemDoPainel([...outras.filter((t) => t.id !== candidata.id), candidata], hoje).findIndex((t) => t.id === candidata.id) + 1;

  const escolherData = () => {
    if (Platform.OS !== "android") return;
    DateTimePickerAndroid.open({
      value: prazo ? aData(prazo) : aData(amanha),
      mode: "date",
      minimumDate: aData(hoje),
      onChange: (ev, d) => {
        if (ev.type === "set" && d) setPrazo(doDia(d));
      },
    });
  };

  return (
    <Modal visible={aberta} transparent animationType="slide" onRequestClose={onFechar} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <Pressable accessibilityLabel="Fechar" onPress={onFechar} style={{ flex: 1, backgroundColor: c.veu }} />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: c.papelElevado,
            borderTopLeftRadius: raio[3],
            borderTopRightRadius: raio[3],
            paddingTop: 12,
            paddingHorizontal: 16,
            paddingBottom: 24 + baixo,
            maxHeight: "90%",
          }}
        >
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16 }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.linhaForte, alignSelf: "center" }} />
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <T v="tituloSecao">{tarefa ? "Editar tarefa" : "Nova tarefa"}</T>
              <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={onFechar} style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}>
                <Icone nome="fechar" cor={c.tinta} />
              </Pressable>
            </View>

            <Campo
              rotulo="Tarefa"
              value={textoT}
              onChangeText={(t) => setTextoT(t.replace(/\n/g, " ").slice(0, LIMITE))}
              placeholder="Comprar filamento"
              multiline
              maxLength={LIMITE}
              autoFocus={!tarefa}
              submitBehavior="blurAndSubmit"
              returnKeyType="done"
              ajuda={'Textos longos terminam em "…" no painel.'}
              ajudaDireita={`${textoT.length}/${LIMITE}`}
            />

            <View style={{ gap: 8 }}>
              <T v="rotulo">Prazo</T>
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                <Botao pequeno variante="secundario" titulo="Sem prazo" ativo={prazo === null} onPress={() => setPrazo(null)} />
                <Botao pequeno variante="secundario" titulo="Hoje" ativo={prazo === hoje} onPress={() => setPrazo(hoje)} />
                <Botao pequeno variante="secundario" titulo="Amanhã" ativo={prazo === amanha} onPress={() => setPrazo(amanha)} />
                {Platform.OS === "android" ? (
                  <Botao
                    pequeno
                    variante="secundario"
                    icone="calendario"
                    titulo={escolhida ? prazo!.split("-").reverse().join("/") : "Escolher data"}
                    ativo={escolhida}
                    onPress={escolherData}
                  />
                ) : null}
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <T v="rotulo">No painel</T>
              <View
                style={{
                  backgroundColor: c.epaperPapel,
                  borderWidth: 2,
                  borderColor: c.tinta,
                  paddingVertical: 8,
                  paddingHorizontal: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <View style={{ width: 11, height: 11, borderWidth: 2, borderColor: c.epaperTinta }} />
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonte.sans400, fontSize: 15, lineHeight: 18, color: c.epaperTinta }}>
                  {limpo || " "}
                </Text>
                {prazo ? <Text style={{ fontFamily: fonte.sans400, fontSize: 12, lineHeight: 18, color: c.epaperTinta }}>{formatarPrazo(prazo, hoje)}</Text> : null}
              </View>
              <Text style={{ ...texto.legenda, color: c.tinta2 }}>
                {pos <= LIMITE_TAREFAS_NA_TELA
                  ? `Posição ${pos} de ${LIMITE_TAREFAS_NA_TELA}. Aparece no próximo sync, em até 5 min.`
                  : `Posição ${pos}: fica fora do painel, que mostra só as ${LIMITE_TAREFAS_NA_TELA} primeiras.`}
              </Text>
            </View>

            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              {tarefa && onApagar ? <Botao variante="perigoContorno" icone="lixeira" titulo="Apagar" onPress={onApagar} /> : null}
              <Botao titulo="Salvar" style={{ flex: 1, alignSelf: "auto" }} disabled={!limpo} onPress={() => onSalvar({ texto: limpo, prazo })} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
