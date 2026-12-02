/**
 * "Sincronizar agora" (APP-7): o backend não alcança o painel, então o app ensina o gesto.
 * Artboard "Segure ◀▶ 2 s"; o cartão "Procurando o shrink-…" é do Bluetooth (Fase 6) e fica de fora.
 */
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Polyline } from "react-native-svg";
import { useClima } from "@/api/clima";
import { NOME_TELA, painelPrincipal, useConfiguracoes, useDispositivos } from "@/dados";
import { fonte, raio, useCores } from "@/tema";
import { T, Topo } from "@/ui/base";
import { Icone } from "@/ui/Icone";

export default function Sincronizar() {
  const c = useCores();
  const d = painelPrincipal(useDispositivos().data);
  const local = useConfiguracoes().data?.local;
  const clima = useClima(local);
  const tela = d?.status?.telaAtual ?? "clima";
  const p = c.epaperTinta;
  const branco = c.epaperPapel;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.papel }}>
      <Topo titulo="Falar com o painel" icone="fechar" rotuloVoltar="Cancelar" />
      <ScrollView contentContainerStyle={{ flexGrow: 1, gap: 24, paddingTop: 8, paddingHorizontal: 16, paddingBottom: 24 }}>
        <View style={{ gap: 8 }}>
          <T v="tituloTela">Segure ◀▶ por 2 s no painel</T>
          <T cor="tinta2">
            O app não alcança o painel pela internet. Segurando os dois botões, ele sincroniza na hora e abre o Bluetooth por 2 min para o celular.
          </T>
        </View>

        <View style={{ alignItems: "center", gap: 12 }}>
          <View style={{ paddingTop: 14, paddingHorizontal: 14, borderRadius: 12, backgroundColor: c.tinta }} accessibilityLabel="Painel com os botões ◀ e ▶ embaixo">
            <View style={{ width: 280, height: 210, backgroundColor: branco, overflow: "hidden" }}>
              <View style={{ height: 18, borderBottomWidth: 1, borderColor: p, paddingLeft: 8, flexDirection: "row", alignItems: "center" }}>
                <Text style={{ flex: 1, fontFamily: fonte.sans400, fontSize: 13, lineHeight: 17, color: p }}>{NOME_TELA[tela] ?? "Clima"}</Text>
                <View style={{ flexDirection: "row", gap: 6, alignItems: "center", paddingRight: 8 }}>
                  <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={p} strokeWidth={3}>
                    <Path d="M20 12a8 8 0 1 1-2.3-5.7" />
                    <Path d="M20 3v5h-5" />
                  </Svg>
                  <Svg width={12} height={12} viewBox="0 0 16 16">
                    <Polyline points="4,4 12,11 8,15 8,1 12,5 4,12" fill="none" stroke={p} strokeWidth={2} />
                  </Svg>
                  <Text style={{ fontFamily: fonte.sans700, fontSize: 10, lineHeight: 12, color: p }}>BT</Text>
                </View>
              </View>
              {tela === "clima" && local ? (
                <>
                  <Text style={{ position: "absolute", left: 8, top: 28, fontFamily: fonte.sans400, fontSize: 13, lineHeight: 14, color: p }}>{local.nome.split(",")[0]}</Text>
                  <Text style={{ position: "absolute", left: 8, top: 46, fontFamily: fonte.num500, fontSize: 52, lineHeight: 58, color: p }}>{clima.data?.temp ?? ""}</Text>
                </>
              ) : null}
              <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 19, borderTopWidth: 1, borderColor: p, flexDirection: "row" }}>
                {(["clima", "ia", "tarefas"] as const).map((id, i) => (
                  <Text
                    key={id}
                    style={{
                      flex: 1,
                      textAlign: "center",
                      fontFamily: id === tela ? fonte.sans700 : fonte.sans400,
                      fontSize: 12,
                      lineHeight: 18,
                      color: id === tela ? branco : p,
                      backgroundColor: id === tela ? p : branco,
                      borderLeftWidth: i ? 1 : 0,
                      borderColor: p,
                    }}
                  >
                    {NOME_TELA[id]}
                  </Text>
                ))}
              </View>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: 10, paddingHorizontal: 40, paddingBottom: 12 }}>
              {(["esquerda", "direitaCheia"] as const).map((n) => (
                <View key={n} style={{ width: 44, height: 44, borderRadius: raio.pilula, backgroundColor: c.marca, alignItems: "center", justifyContent: "center" }}>
                  <Icone nome={n} tamanho={20} cor={c.sobreMarca} />
                </View>
              ))}
            </View>
          </View>
          <T v="legenda" cor="tinta2" style={{ textAlign: "center" }}>
            Quando aparecer ⟳ e BT no canto da tela, pode soltar.
          </T>
        </View>

        <View style={{ flexGrow: 1 }} />
        <T v="legenda" cor="tinta2" style={{ textAlign: "center" }}>
          Soltar antes de 2 s não faz nada. O Bluetooth fecha sozinho depois de 2 min.
        </T>
      </ScrollView>
    </SafeAreaView>
  );
}
