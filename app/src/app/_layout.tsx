import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { FalhaApi } from "@shrink/contracts";
import { sessao, useSessao } from "@/sessao";
import { FONTES, useCores } from "@/tema";

void SplashScreen.preventAutoHideAsync().catch(() => {});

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
  const c = useCores();
  const escuro = useColorScheme() === "dark";
  const [fontesProntas, erroFontes] = useFonts(FONTES);

  useEffect(() => {
    void sessao.iniciar();
  }, []);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(c.papel).catch(() => {});
  }, [c.papel]);

  // Ao sair (ou perder a sessão), nada do usuário anterior fica em cache.
  useEffect(() => {
    if (estado.fase === "deslogado") queryClient.clear();
  }, [estado.fase]);

  const pronto = estado.fase !== "carregando" && (fontesProntas || !!erroFontes);
  useEffect(() => {
    if (pronto) void SplashScreen.hideAsync().catch(() => {});
  }, [pronto]);

  if (!pronto) return null; // a splash continua na tela

  const logado = estado.fase === "logado";
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style={escuro ? "light" : "dark"} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.papel } }}>
          <Stack.Protected guard={logado}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
          <Stack.Protected guard={!logado}>
            <Stack.Screen name="login" />
          </Stack.Protected>
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
