import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { buscarCidades, type Lugar } from "@/api/geocoding";
import { mensagemDeErro } from "@/erros";
import { comApi } from "@/sessao";
import { Cartao, Campo, cores, Erro, estilos, Rotulo } from "@/ui";

/** Espera o usuário parar de digitar. */
function useAtrasado<T>(valor: T, ms: number): T {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}

/** APP-5 / F5: busca por nome no Geocoding do Open-Meteo e grava no backend. */
export default function Localizacao() {
  const qc = useQueryClient();
  const [termo, setTermo] = useState("");
  const termoBusca = useAtrasado(termo.trim(), 400);

  const config = useQuery({ queryKey: ["configuracoes"], queryFn: () => comApi((api) => api.configuracoes.obter()) });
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
      setTermo("");
    },
  });

  const atual = config.data?.local;

  return (
    <View style={[estilos.tela, estilos.conteudo]}>
      <Rotulo>Cidade do painel</Rotulo>
      <Cartao>
        {config.isPending ? (
          <ActivityIndicator color={cores.destaque} />
        ) : atual ? (
          <>
            <Text style={[estilos.texto, { fontWeight: "700", fontSize: 18 }]}>{atual.nome}</Text>
            <Text style={estilos.suave}>
              {atual.lat.toFixed(2)}, {atual.lon.toFixed(2)} · {atual.tzNome}
            </Text>
          </>
        ) : (
          <Text style={estilos.texto}>Ainda não definida. O painel mostra "Defina a localização no app".</Text>
        )}
        <Erro>{config.error ? mensagemDeErro(config.error) : null}</Erro>
      </Cartao>
      {salvar.isSuccess ? (
        <Text style={[estilos.suave, { color: cores.ok }]}>
          Salvo. O painel mostra a cidade nova no próximo sync (até 5 min, ou segure ◀ ▶ por 2 s).
        </Text>
      ) : null}
      <Erro>{salvar.error ? mensagemDeErro(salvar.error) : null}</Erro>

      <Rotulo>Trocar</Rotulo>
      <Campo value={termo} onChangeText={setTermo} placeholder="Buscar cidade (ex.: Curitiba)" autoCorrect={false} />
      {busca.isFetching ? <ActivityIndicator color={cores.destaque} /> : null}
      <Erro>{busca.error ? mensagemDeErro(busca.error) : null}</Erro>
      {busca.data && busca.data.length === 0 && termoBusca.length >= 2 ? (
        <Text style={estilos.suave}>Nenhuma cidade encontrada.</Text>
      ) : null}
      <FlatList
        data={termoBusca.length >= 2 ? (busca.data ?? []) : []}
        keyExtractor={(l) => String(l.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 8 }}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            disabled={salvar.isPending}
            onPress={() => salvar.mutate(item)}
            style={({ pressed }) => [estilos.cartao, { gap: 2 }, pressed && { opacity: 0.6 }]}
          >
            <Text style={[estilos.texto, { fontWeight: "600" }]}>{item.cidade}</Text>
            <Text style={estilos.suave}>{item.regiao || "—"}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}
