import { useQuery } from "@tanstack/react-query";
import { Link } from "expo-router";
import { useState } from "react";
import { Alert, Platform, RefreshControl, ScrollView, Text, View } from "react-native";
import type { Dispositivo, StatusDispositivo } from "@shrink/contracts";
import { mensagemDeErro } from "@/erros";
import { comApi, sessao, useSessao } from "@/sessao";
import { Botao, Cartao, cores, Erro, estilos, Rotulo } from "@/ui";

/** APP-7: online se o painel foi visto há menos de 2 × o intervalo de sync. */
function estaOnline(d: Pick<Dispositivo, "vistoEm" | "intervaloSyncS">, agora = Date.now()): boolean {
  if (!d.vistoEm) return false;
  return agora - Date.parse(d.vistoEm) < 2 * d.intervaloSyncS * 1000;
}

function haQuanto(iso: string | null): string {
  if (!iso) return "nunca";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return "agora há pouco";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `há ${h} h`;
  return `há ${Math.round(h / 24)} dias`;
}

function sinal(rssi: number): string {
  if (rssi >= -60) return "ótimo";
  if (rssi >= -70) return "bom";
  if (rssi >= -80) return "fraco";
  return "muito fraco";
}

const TEXTO_CLAUDE: Record<StatusDispositivo["claude"]["status"], { texto: string; cor: string }> = {
  ok: { texto: "Conectado", cor: cores.ok },
  nao_configurado: { texto: "Não configurado", cor: cores.suave },
  reconectar: { texto: "Desconectado: reconecte no app", cor: cores.erro },
  bloqueado: { texto: "Bloqueado pelo claude.ai (tentando de novo)", cor: cores.aviso },
  erro: { texto: "Erro ao consultar", cor: cores.aviso },
};

function avisar(titulo: string, msg: string) {
  if (Platform.OS === "web") globalThis.alert?.(`${titulo}\n\n${msg}`);
  else Alert.alert(titulo, msg);
}

function CartaoPainel({ d }: { d: Dispositivo }) {
  const online = estaOnline(d);
  const st = d.status;
  const claude = st ? TEXTO_CLAUDE[st.claude.status] : null;
  return (
    <Cartao>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={[estilos.texto, { fontWeight: "700", fontSize: 18 }]}>{d.nome}</Text>
        <Text style={{ color: online ? cores.ok : cores.erro, fontWeight: "600" }}>{online ? "● online" : "○ offline"}</Text>
      </View>
      <Text style={estilos.suave}>Visto {haQuanto(d.vistoEm)} · firmware {st?.fw ?? d.fw ?? "?"}</Text>
      <Text style={estilos.texto}>
        Wi-Fi: {st?.wifi ? `${st.wifi.ssid} · ${st.wifi.rssi} dBm (${sinal(st.wifi.rssi)})` : "sem dados"}
      </Text>
      {claude ? (
        <View style={{ gap: 6 }}>
          <Text style={estilos.texto}>
            Claude: <Text style={{ color: claude.cor, fontWeight: "600" }}>{claude.texto}</Text>
          </Text>
          {st && (st.claude.status === "reconectar" || st.claude.status === "nao_configurado") ? (
            <Botao
              titulo={st.claude.status === "reconectar" ? "Reconectar" : "Conectar Claude"}
              variante="secundario"
              onPress={() =>
                avisar("Em breve", "Conectar o Claude usa Bluetooth e chega na próxima versão do app (Fase 6).")
              }
            />
          ) : null}
        </View>
      ) : (
        <Text style={estilos.suave}>O painel ainda não mandou status.</Text>
      )}
      {st?.ultimoErro ? <Text style={estilos.erro}>Último erro: {st.ultimoErro}</Text> : null}
      <Botao
        titulo="Sincronizar agora"
        variante="secundario"
        onPress={() =>
          avisar(
            "Sincronizar agora",
            "Segure os dois botões (◀ ▶) do painel por 2 segundos. O servidor não alcança o painel: é ele que busca as novidades, a cada 5 minutos ou quando você pede pelos botões.",
          )
        }
      />
    </Cartao>
  );
}

export default function Inicio() {
  const estado = useSessao();
  const [saindo, setSaindo] = useState(false);
  const dispositivos = useQuery({
    queryKey: ["dispositivos"],
    queryFn: () => comApi((api) => api.dispositivos.listar()),
    refetchInterval: 30_000,
  });
  const config = useQuery({ queryKey: ["configuracoes"], queryFn: () => comApi((api) => api.configuracoes.obter()) });
  const tarefas = useQuery({ queryKey: ["tarefas"], queryFn: () => comApi((api) => api.tarefas.listar({ incluirFeitas: true })) });

  const pendentes = tarefas.data?.filter((t) => !t.feita).length;
  const recarregar = () => void Promise.all([dispositivos.refetch(), config.refetch(), tarefas.refetch()]);

  return (
    <ScrollView
      style={estilos.tela}
      contentContainerStyle={estilos.conteudo}
      refreshControl={<RefreshControl refreshing={dispositivos.isRefetching} onRefresh={recarregar} />}
    >
      <Rotulo>Painel</Rotulo>
      {dispositivos.isPending ? <Text style={estilos.suave}>Carregando…</Text> : null}
      <Erro>{dispositivos.error ? mensagemDeErro(dispositivos.error) : null}</Erro>
      {dispositivos.data?.length === 0 ? (
        <Cartao>
          <Text style={estilos.texto}>Nenhum painel ligado a esta conta.</Text>
          <Text style={estilos.suave}>
            Adicionar painel pelo app (Bluetooth) chega na Fase 6. Por enquanto, pareie com o CLI do backend
            (`codigo-pareamento`) ou o `painel-simulado`.
          </Text>
        </Cartao>
      ) : null}
      {dispositivos.data?.map((d) => <CartaoPainel key={d.id} d={d} />)}

      <Rotulo>Atalhos</Rotulo>
      <Cartao>
        <Link href="/tarefas" style={estilos.texto}>
          Tarefas: {pendentes === undefined ? "…" : `${pendentes} pendente${pendentes === 1 ? "" : "s"}`} ›
        </Link>
        <Link href="/local" style={estilos.texto}>
          Localização: {config.isPending ? "…" : (config.data?.local?.nome ?? "não definida")} ›
        </Link>
      </Cartao>

      <Rotulo>Conta</Rotulo>
      <Cartao>
        <Text style={estilos.texto}>{estado.fase === "logado" ? estado.usuario.email : ""}</Text>
        <Botao
          titulo="Sair"
          variante="perigo"
          carregando={saindo}
          onPress={async () => {
            setSaindo(true);
            await sessao.sair();
          }}
        />
      </Cartao>
    </ScrollView>
  );
}
