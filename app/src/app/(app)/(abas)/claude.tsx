/**
 * Claude. Artboard "Claude · não conectado". Conectar (WebView + Bluetooth) é da Fase 6:
 * o botão aparece como no design, desativado, com o motivo logo abaixo.
 */
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { painelPrincipal, TEXTO_CLAUDE, useDispositivos } from "@/dados";
import { raio, useCores } from "@/tema";
import { Aviso, Botao, CabecalhoTela, Cartao, Selo, T } from "@/ui/base";
import { Icone } from "@/ui/Icone";

const PASSOS = [
  "Entre no claude.ai numa janela dentro do app.",
  "Fique perto do painel. Se o app pedir, segure ◀▶ por 2 s.",
  "Em até 2 min o painel mostra as barras de uso.",
];

export default function Claude() {
  const c = useCores();
  const topo = useSafeAreaInsets().top;
  const d = painelPrincipal(useDispositivos().data);
  const estado = d?.status?.claude.status ?? "nao_configurado";
  const s = TEXTO_CLAUDE[estado];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.papel }} contentContainerStyle={{ flexGrow: 1, gap: 20, paddingTop: 24 + topo, paddingHorizontal: 16, paddingBottom: 16 }}>
      <CabecalhoTela titulo="Claude" direita={<Selo tipo={s.tipo} icone={s.tipo === "ok" ? "check" : s.tipo === "erro" ? "erro" : undefined}>{s.selo}</Selo>} />

      {estado === "reconectar" ? (
        <Aviso tipo="erro" titulo="O login do Claude expirou">
          O painel parou de consultar o uso. Reconecte com o celular perto do painel.
        </Aviso>
      ) : null}
      {estado === "bloqueado" ? (
        <Aviso tipo="aviso" titulo="O claude.ai bloqueou o painel">
          Ele mostra o último valor e tenta de novo sozinho, cada vez mais espaçado.
        </Aviso>
      ) : null}

      <T cor="tinta2">
        {estado === "ok"
          ? "O painel mostra quanto sobrou da sessão de 5 h e da semana. Os números ficam só no painel."
          : "Conecte sua conta para o painel mostrar quanto sobrou da sessão de 5 h e da semana."}
      </T>

      {estado !== "ok" ? (
        <>
          <Cartao style={{ padding: 16, gap: 14 }}>
            {PASSOS.map((p, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ width: 24, height: 24, borderRadius: raio[1], backgroundColor: c.tinta, alignItems: "center", justifyContent: "center" }}>
                  <T v="legenda" style={{ fontSize: 11, lineHeight: 12, color: c.sobrePrimario }}>{String(i + 1)}</T>
                </View>
                <T style={{ flex: 1 }}>{p}</T>
              </View>
            ))}
          </Cartao>
          <Aviso tipo="dica" titulo={'Use "continuar com e-mail"'}>
            O login com Google não funciona aqui.
          </Aviso>
        </>
      ) : null}

      <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        <Icone nome="cadeado" tamanho={20} cor={c.tinta2} />
        <T v="legenda" cor="tinta2" style={{ flex: 1 }}>
          O login fica só neste celular e no painel. Ele nunca passa pelo servidor do shrink.
        </T>
      </View>

      <View style={{ flexGrow: 1 }} />
      <View style={{ gap: 8 }}>
        <Botao titulo={estado === "reconectar" ? "Reconectar o Claude" : estado === "ok" ? "Trocar a conta do Claude" : "Conectar o Claude"} bloco disabled />
        <T v="legenda" cor="tinta2" style={{ textAlign: "center" }}>
          Conectar pelo app usa o Bluetooth e chega na próxima versão.
        </T>
      </View>
    </ScrollView>
  );
}
