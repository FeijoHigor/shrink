/**
 * Painel. Artboards "Painel · visão geral" e "Painel · nenhum painel". Wi-Fi, Remover,
 * Apagar tudo e Adicionar painel usam o Bluetooth (Fase 6): aparecem desativados, com o motivo.
 * "Sair da conta" fica no rodapé, como no design.
 */
import { useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { estaOnline, haQuanto, nomeBle, painelPrincipal, sinal, TEXTO_CLAUDE, useConfiguracoes, useDispositivos } from "@/dados";
import { mensagemDeErro } from "@/erros";
import { sessao, useSessao } from "@/sessao";
import { fonte, raio, useCores } from "@/tema";
import { Aviso, Botao, CabecalhoTela, Cartao, Divisor, GrupoTitulo, Item, Selo, T } from "@/ui/base";
import { Simbolo } from "@/ui/Icone";

const MOTIVO_BLE = "Wi-Fi, Remover e Apagar tudo usam o Bluetooth e chegam na próxima versão do app.";

export default function Painel() {
  const c = useCores();
  const router = useRouter();
  const topo = useSafeAreaInsets().top;
  const estadoSessao = useSessao();
  const dispositivos = useDispositivos();
  const local = useConfiguracoes().data?.local;
  const [saindo, setSaindo] = useState(false);

  const d = painelPrincipal(dispositivos.data);
  const st = d?.status ?? null;
  const online = d ? estaOnline(d) : false;
  const email = estadoSessao.fase === "logado" ? estadoSessao.usuario.email : "";

  const rodape = (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
      <T v="legenda" cor="tinta2" style={{ flexShrink: 1 }}>{email}</T>
      <Botao
        titulo="Sair da conta"
        textoCarregando="Saindo…"
        variante="fantasma"
        pequeno
        icone="sair"
        carregando={saindo}
        onPress={async () => {
          setSaindo(true);
          await sessao.sair();
        }}
      />
    </View>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.papel }}
      contentContainerStyle={{ flexGrow: 1, gap: 18, paddingTop: 24 + topo, paddingHorizontal: 16, paddingBottom: 16 }}
      refreshControl={<RefreshControl refreshing={dispositivos.isRefetching} onRefresh={() => void dispositivos.refetch()} progressViewOffset={topo} />}
    >
      <CabecalhoTela
        titulo="Painel"
        direita={
          !d ? (
            <Selo>Nenhum painel</Selo>
          ) : online ? (
            <Selo tipo="ok" icone="check">Online</Selo>
          ) : (
            <Selo tipo="erro" icone="erro">{`Offline · ${haQuanto(d.vistoEm)}`}</Selo>
          )
        }
      />
      {dispositivos.error ? <Aviso tipo="erro" titulo="Sem resposta do servidor">{mensagemDeErro(dispositivos.error)}</Aviso> : null}

      {!d ? (
        <>
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 20, paddingHorizontal: 16 }}>
            <View style={{ padding: 10, borderRadius: 12, backgroundColor: c.tinta }}>
              <View style={{ width: 200, height: 150, backgroundColor: c.epaperPapel, alignItems: "center", justifyContent: "center", gap: 8 }}>
                <Simbolo tamanho={40} cor={c.epaperTinta} />
                <Text style={{ fontFamily: fonte.sans700, fontSize: 16, lineHeight: 18, color: c.epaperTinta }}>shrink</Text>
              </View>
            </View>
            <View style={{ gap: 6 }}>
              <T v="tituloSecao" style={{ textAlign: "center" }}>Conecte seu shrink</T>
              <T cor="tinta2" style={{ textAlign: "center" }}>
                Ligue o painel no USB. Quando ele mostrar as boas-vindas, o app guia o pareamento, o Wi-Fi e o Claude. Leva uns 2 min.
              </T>
            </View>
            <View style={{ gap: 8, alignItems: "center" }}>
              <Botao titulo="Adicionar painel" icone="mais" disabled />
              <T v="legenda" cor="tinta2" style={{ textAlign: "center" }}>
                Adicionar pelo app usa o Bluetooth e chega na próxima versão.
              </T>
            </View>
          </View>
          {rodape}
        </>
      ) : (
        <>
          <Cartao style={{ padding: 16, flexDirection: "row", gap: 14, alignItems: "center" }}>
            <View style={{ backgroundColor: c.marca, padding: 8, borderRadius: raio[1] }}>
              <Simbolo tamanho={28} cor={c.sobreMarca} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="corpoForte">{d.nome}</T>
              <T v="id" cor="tinta2">{`${nomeBle(d.hwId)} · firmware ${st?.fw ?? d.fw ?? "?"}`}</T>
            </View>
          </Cartao>

          <View>
            <GrupoTitulo>Configurar</GrupoTitulo>
            <Cartao>
              <Item icone="wifi" titulo="Wi-Fi" sub={st?.wifi ? `${st.wifi.ssid} · sinal ${sinal(st.wifi.rssi)}` : "sem dados"} disabled />
              <Divisor />
              <Item icone="local" titulo="Localização" sub={local?.nome ?? "Não definida"} seta onPress={() => router.push("/local")} />
              <Divisor />
              <Item icone="claude" titulo="Claude" sub={TEXTO_CLAUDE[st?.claude.status ?? "nao_configurado"].selo} seta onPress={() => router.navigate("/claude")} />
            </Cartao>
          </View>

          <View>
            <GrupoTitulo>Tirar o painel da conta</GrupoTitulo>
            <Cartao>
              <Item icone="sair" perigo disabled titulo="Remover painel" sub="Tira da sua conta. O painel guarda o Wi-Fi e o Claude e volta para as boas-vindas." />
              <Divisor />
              <Item icone="lixeira" perigo disabled titulo="Apagar tudo do painel" sub="Reset de fábrica: apaga Wi-Fi, Claude e pareamentos. Use antes de dar ou vender." />
            </Cartao>
            <T v="legenda" cor="tinta2" style={{ paddingHorizontal: 4, paddingTop: 8 }}>{MOTIVO_BLE}</T>
          </View>

          <View style={{ flexGrow: 1 }} />
          {rodape}
        </>
      )}
    </ScrollView>
  );
}
