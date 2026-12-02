/**
 * Início (APP-7). Artboards "Início · tudo ok" e "Início · offline + reconectar".
 * Sem painel na conta, o herói usa o texto de "Painel · nenhum painel".
 */
import { useFocusEffect, useRouter } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { useCallback } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useClima } from "@/api/clima";
import { estaOnline, haQuanto, horaLocal, NOME_TELA, nomeBle, painelPrincipal, sinal, useConfiguracoes, useDispositivos } from "@/dados";
import { mensagemDeErro } from "@/erros";
import { atrasada } from "@/tarefas/painel";
import { useTarefas } from "@/tarefas/consultas";
import { LIMITE_TAREFAS_NA_TELA as LIMITE_NO_PAINEL } from "@shrink/contracts";
import { fonte, useCores, useEscuro } from "@/tema";
import { Aviso, Botao, Secao, Status, T } from "@/ui/base";
import { Chip, Circulo, Heroi, MiniPainel, PilulaPainel, Recolhivel, Tag, Widget, WidgetSub, WidgetValor } from "@/ui/inicio";

export default function Inicio() {
  const c = useCores();
  const router = useRouter();
  const topo = useSafeAreaInsets().top;
  const dispositivos = useDispositivos();
  const config = useConfiguracoes();
  const tarefas = useTarefas();
  const clima = useClima(config.data?.local);
  const escuro = useEscuro();

  // O herói é `noite` nos dois temas: ícones claros na barra de status enquanto o Início está na frente.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle("light");
      return () => setStatusBarStyle(escuro ? "light" : "dark");
    }, [escuro]),
  );

  const d = painelPrincipal(dispositivos.data);
  const st = d?.status ?? null;
  const online = d ? estaOnline(d) : false;
  const claude = st?.claude.status;
  const reconectar = claude === "reconectar";
  const offline = !!d && !online;

  const pendentes = (tarefas.data ?? []).filter((t) => !t.feita);
  const nAtrasadas = pendentes.filter((t) => atrasada(t)).length;
  const local = config.data?.local;
  const cidade = local?.nome.split(",")[0]?.trim();

  const sincronizar = () => router.push("/sincronizar");

  // ---- herói ----
  const sobrelinha = !d
    ? "nenhum painel na conta"
    : offline
      ? d.vistoEm
        ? `último contato às ${horaLocal(d.vistoEm)}`
        : "o painel ainda não apareceu"
      : `${nomeBle(d.hwId)} · ${st?.telaAtual ? `${(NOME_TELA[st.telaAtual] ?? st.telaAtual).toLowerCase()} na tela` : "sem tela"}`;
  const titulo = !d
    ? "Conecte seu\nshrink."
    : offline
      ? "Seu painel está\nsem internet."
      : reconectar
        ? "O Claude está\ndesconectado."
        : "Tudo certo\nna sua mesa.";
  const subPilula = !d ? "adicione em Painel" : offline ? `offline · ${haQuanto(d.vistoEm)}` : `online${st?.fw ?? d.fw ? ` · v${st?.fw ?? d.fw}` : ""}`;

  const recarregar = () => void Promise.all([dispositivos.refetch(), config.refetch(), tarefas.refetch(), clima.refetch()]);
  const pedeAtencao = (offline ? 1 : 0) + (reconectar ? 1 : 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.papel }}
      contentContainerStyle={{ gap: 16, paddingBottom: 12 }}
      refreshControl={<RefreshControl refreshing={dispositivos.isRefetching} onRefresh={recarregar} progressViewOffset={topo} />}
    >
      <Heroi
        topo={topo}
        matrizApagada={offline}
        barra={
          <>
            <Circulo icone="sincronizar" rotulo="Sincronizar agora" onPress={sincronizar} />
            <PilulaPainel nome={d?.nome ?? "Nenhum painel"} sub={subPilula} erro={offline} />
            <Circulo icone="painel" rotulo="Abrir o painel" onPress={() => router.navigate("/painel")} />
          </>
        }
        sobrelinha={sobrelinha}
        titulo={titulo}
        chips={
          <>
            {reconectar ? <Chip claro icone="claude" rotulo="Reconectar Claude" onPress={() => router.navigate("/claude")} /> : null}
            {d ? <Chip icone="sincronizar" rotulo="Sincronizar" onPress={sincronizar} /> : null}
            {!offline || !reconectar ? <Chip icone="mais" rotulo="Nova tarefa" onPress={() => router.navigate({ pathname: "/tarefas", params: { nova: "1" } })} /> : null}
            {!offline && !reconectar ? <Chip icone="local" rotulo="Local" onPress={() => router.push("/local")} /> : null}
          </>
        }
      />

      <View style={{ paddingHorizontal: 16, gap: 14 }}>
        {dispositivos.error ? <Aviso tipo="erro" titulo="Sem resposta do servidor">{mensagemDeErro(dispositivos.error)}</Aviso> : null}

        {d ? (
          <Recolhivel
            icone={offline ? "wifiOff" : "wifi"}
            rotulo="Conexão"
            estado={offline ? "erro" : "ok"}
            alerta={offline}
            resumo={offline ? `Painel offline · ${haQuanto(d.vistoEm)}` : st?.wifi ? `Tudo certo · Wi-Fi ${sinal(st.wifi.rssi)}` : "Tudo certo"}
          >
            <Status
              icone={offline ? "erro" : "check"}
              estado={offline ? "erro" : "ok"}
              rotulo="Painel"
              valor={`${offline ? "Offline" : "Online"} · visto ${haQuanto(d.vistoEm)}`}
            />
            <View style={{ height: 1, backgroundColor: c.linha }} />
            <Status
              icone="wifi"
              estado={st?.wifi && sinal(st.wifi.rssi) === "fraco" ? "aviso" : undefined}
              rotulo={offline ? "Wi-Fi (último visto)" : "Wi-Fi"}
              valor={st?.wifi ? `${st.wifi.ssid} · sinal ${sinal(st.wifi.rssi)} (${String(st.wifi.rssi).replace("-", "−")} dBm)` : "sem dados"}
            />
            {!offline ? (
              <>
                <View style={{ height: 1, backgroundColor: c.linha }} />
                <Status icone="firmware" rotulo="Firmware" valor={st?.fw ?? d.fw ?? "?"} mono />
              </>
            ) : null}
            <View style={{ paddingTop: 4, paddingHorizontal: 16, paddingBottom: 16, gap: offline ? 8 : 6 }}>
              {offline ? (
                <T v="legenda" cor="tinta2">
                  Ele segue mostrando o último dado. Veja se o roteador está ligado e se o painel está na tomada.
                </T>
              ) : null}
              <Botao titulo="Sincronizar agora" variante="secundario" bloco onPress={sincronizar} />
              {!offline ? (
                <T v="legenda" cor="tinta2" style={{ textAlign: "center" }}>
                  O painel sincroniza sozinho a cada {Math.round(d.intervaloSyncS / 60)} min.
                </T>
              ) : null}
            </View>
          </Recolhivel>
        ) : null}

        <Secao titulo="Atalhos" link={pedeAtencao ? `${pedeAtencao} pede${pedeAtencao > 1 ? "m" : ""} atenção` : "4 seções"} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          <Widget escuro icone="lista" titulo="Tarefas" onPress={() => router.navigate("/tarefas")}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <WidgetValor escuro>{tarefas.data ? String(pendentes.length) : "…"}</WidgetValor>
              {pendentes.length > 0 ? <Tag escuro>{`${Math.min(pendentes.length, LIMITE_NO_PAINEL)} no painel`}</Tag> : null}
            </View>
            <WidgetSub escuro>
              {pendentes.length === 0
                ? "Nada para fazer"
                : offline
                  ? "Vão ao painel quando ele voltar"
                  : nAtrasadas
                    ? `${nAtrasadas} atrasada${nAtrasadas > 1 ? "s" : ""}`
                    : "Nenhuma atrasada"}
            </WidgetSub>
          </Widget>

          <Widget icone={reconectar ? "erro" : "claude"} titulo="Claude" num="02" alerta={reconectar} onPress={() => router.navigate("/claude")}>
            {reconectar ? (
              <>
                <Text style={{ fontFamily: fonte.texto600, fontSize: 15, lineHeight: 22, color: c.erro }}>Desconectado</Text>
                <WidgetSub>O login expirou. Toque para reconectar.</WidgetSub>
              </>
            ) : (
              <>
                <Text style={{ fontFamily: fonte.texto600, fontSize: 15, lineHeight: 22, color: claude === "ok" ? c.ok : c.tinta }}>
                  {claude === "ok" ? "Conectado" : claude === "bloqueado" ? "Bloqueado" : claude === "erro" ? "Com erro" : "Não conectado"}
                </Text>
                <WidgetSub>{claude === "ok" ? "Os números ficam só no painel." : claude === "bloqueado" || claude === "erro" ? "O painel tenta de novo sozinho." : "Toque para conectar."}</WidgetSub>
              </>
            )}
          </Widget>

          <Widget icone="local" titulo="Clima" num="03" onPress={() => router.push("/local")}>
            <WidgetValor>{local ? (clima.data?.temp ?? "…") : "—"}</WidgetValor>
            <WidgetSub>{local ? `${cidade}${clima.data ? ` · ${clima.data.condicao}` : ""}` : "Defina a cidade"}</WidgetSub>
          </Widget>

          <Widget icone="painel" titulo="Painel" num="04" onPress={() => router.navigate("/painel")}>
            <MiniPainel
              tela={st?.telaAtual ?? null}
              idade={offline ? haQuanto(d?.vistoEm ?? null) : null}
              valor={st?.telaAtual === "clima" ? (clima.data?.temp ?? null) : null}
            />
            <WidgetSub>
              {!d ? "Nenhum painel" : offline ? "Último dado na tela" : st?.telaAtual ? `Mostrando ${NOME_TELA[st.telaAtual] ?? st.telaAtual}` : "Sem status ainda"}
            </WidgetSub>
          </Widget>
        </View>
      </View>
    </ScrollView>
  );
}
