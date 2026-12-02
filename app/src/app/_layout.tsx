import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { FalhaApi } from "@shrink/contracts";
import { sessao, useSessao } from "@/sessao";
import { cores } from "@/ui";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // 4xx não melhora tentando de novo; rede/5xx tenta mais uma vez.
      retry: (n, e) => n < 1 && !(e instanceof FalhaApi && e.status >= 400 && e.status < 500),
      staleTime: 10_000,
    },
  },
});

export default function Raiz() {
  const estado = useSessao();

  useEffect(() => {
    void sessao.iniciar();
  }, []);

  // Ao sair (ou perder a sessão), nada do usuário anterior fica em cache.
  useEffect(() => {
    if (estado.fase === "deslogado") queryClient.clear();
  }, [estado.fase]);

  if (estado.fase === "carregando") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: cores.fundo }}>
        <ActivityIndicator color={cores.destaque} />
      </View>
    );
  }

  const logado = estado.fase === "logado";
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cores.fundo } }}>
        <Stack.Protected guard={logado}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={!logado}>
          <Stack.Screen name="login" />
        </Stack.Protected>
      </Stack>
    </QueryClientProvider>
  );
}
