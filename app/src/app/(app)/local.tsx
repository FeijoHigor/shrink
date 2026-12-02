/** Localização (APP-5, F5). Artboard "Localização · busca". */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { LocalConfig } from "@shrink/contracts";
import { buscarCidades, nomeCurto, type Lugar } from "@/api/geocoding";
import { useConfiguracoes } from "@/dados";
import { mensagemDeErro } from "@/erros";
import { comApi } from "@/sessao";
import { fonte, useCores } from "@/tema";
import { Aviso, Botao, Campo, Cartao, Divisor, Item, T, Topo } from "@/ui/base";
import { Icone } from "@/ui/Icone";
import { useQuery } from "@tanstack/react-query";

function useAtrasado<T>(valor: T, ms: number): T {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}

/** "Usar minha localização": GPS do celular, nome pelo geocoder do sistema, fuso do celular. */
async function lugarAtual(): Promise<Lugar> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) throw new Error("Sem permissão de localização. Busque a cidade pelo nome.");
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const [end] = await Location.reverseGeocodeAsync(pos.coords).catch(() => []);
  const cidade = end?.city || end?.subregion || end?.district || "Minha localização";
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const local: LocalConfig = {
    nome: nomeCurto(cidade, end?.region ?? undefined, end?.isoCountryCode ?? undefined, end?.country ?? undefined),
    lat: Math.round(pos.coords.latitude * 1e4) / 1e4,
    lon: Math.round(pos.coords.longitude * 1e4) / 1e4,
    tzNome: tz,
  };
  return { id: -1, cidade, regiao: [end?.region, end?.country].filter(Boolean).join(", "), local };
}

export default function Localizacao() {
  const c = useCores();
  const router = useRouter();
  const qc = useQueryClient();
  const [termo, setTermo] = useState("");
  const [escolhido, setEscolhido] = useState<Lugar | null>(null);
  const [erroGps, setErroGps] = useState<string | null>(null);
  const [buscandoGps, setBuscandoGps] = useState(false);
  const termoBusca = useAtrasado(termo.trim(), 400);

  const config = useConfiguracoes();
  const busca = useQuery({
    queryKey: ["geocoding", termoBusca],
    queryFn: ({ signal }) => buscarCidades(termoBusca, signal),
    enabled: termoBusca.length >= 2,
    staleTime: 5 * 60_000,
  });
  const salvar = useMutation({
    mutationFn: (l: Lugar) => comApi((api) => api.configuracoes.definirLocal(l.local)),
    onSuccess: (nova) => {
      qc.setQueryData(["configuracoes"], nova);
      router.back();
    },
  });

  const atual = config.data?.local;
  const resultados = termoBusca.length >= 2 ? (busca.data ?? []) : [];
  const nomePainel = escolhido?.local.nome.split(",")[0]?.trim();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.papel }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <Topo titulo="Localização" />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, gap: 16, paddingHorizontal: 16, paddingBottom: 24 }}>
          <T cor="tinta2">
            {atual ? (
              <>
                O clima do painel usa esta cidade. Atual: <Text style={{ fontFamily: fonte.texto600, color: c.tinta }}>{atual.nome}</Text>.
              </>
            ) : (
              "O clima do painel usa esta cidade. Ainda não há uma: o painel mostra \"Defina a localização no app\"."
            )}
          </T>

          <Campo
            rotulo="Buscar cidade"
            icone="busca"
            value={termo}
            onChangeText={(t) => {
              setTermo(t);
              setEscolhido(null);
            }}
            placeholder="Curitiba"
            autoCorrect={false}
            returnKeyType="search"
            acao={
              termo ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Limpar" hitSlop={10} onPress={() => { setTermo(""); setEscolhido(null); }}>
                  <Icone nome="fechar" tamanho={20} cor={c.tinta2} />
                </Pressable>
              ) : null
            }
          />

          {busca.isFetching ? <ActivityIndicator color={c.tinta} /> : null}
          {busca.error ? <Aviso tipo="erro" titulo="Busca indisponível">Sem conexão com a busca de cidades. Tente de novo.</Aviso> : null}
          {termoBusca.length >= 2 && busca.data && busca.data.length === 0 ? (
            <T v="legenda" cor="tinta2">Nenhuma cidade com esse nome. Confira a grafia ou tente sem acento.</T>
          ) : null}

          {resultados.length > 0 ? (
            <Cartao>
              {resultados.map((l, i) => (
                <View key={l.id}>
                  {i > 0 ? <Divisor /> : null}
                  <Item icone="local" titulo={l.cidade} sub={l.regiao || undefined} selecionado={escolhido?.id === l.id} onPress={() => setEscolhido(l)} />
                </View>
              ))}
            </Cartao>
          ) : null}

          {escolhido?.id === -1 ? (
            <Cartao>
              <Item icone="local" titulo={escolhido.cidade} sub={escolhido.regiao || undefined} selecionado />
            </Cartao>
          ) : null}

          {Platform.OS !== "web" ? (
            <Botao
              titulo="Usar minha localização"
              textoCarregando="Localizando…"
              variante="secundario"
              icone="mira"
              bloco
              carregando={buscandoGps}
              onPress={async () => {
                setErroGps(null);
                setBuscandoGps(true);
                try {
                  setTermo("");
                  setEscolhido(await lugarAtual());
                } catch (e) {
                  setErroGps(e instanceof Error ? e.message : "Não deu para achar sua localização.");
                } finally {
                  setBuscandoGps(false);
                }
              }}
            />
          ) : null}
          {erroGps ? <Aviso tipo="aviso" titulo="Localização indisponível">{erroGps}</Aviso> : null}

          <View style={{ flexGrow: 1 }} />
          {salvar.error ? <Aviso tipo="erro" titulo="Não deu para salvar">{mensagemDeErro(salvar.error)}</Aviso> : null}
          {escolhido ? (
            <Aviso elevado>
              {`O painel mostra "${nomePainel}" e a previsão nova no próximo sync, em até 5 min. Os horários seguem o fuso da cidade.`}
            </Aviso>
          ) : null}
          <Botao
            titulo={escolhido ? `Salvar ${escolhido.cidade}` : "Salvar"}
            textoCarregando="Salvando…"
            bloco
            disabled={!escolhido}
            carregando={salvar.isPending}
            onPress={() => escolhido && salvar.mutate(escolhido)}
          />
          {!escolhido ? (
            <T v="legenda" cor="tinta2" style={{ textAlign: "center" }}>
              Escolha uma cidade da lista para salvar.
            </T>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
