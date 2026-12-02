import { Stack } from "expo-router";
import { useCores } from "@/tema";

/** Abas (Início, Tarefas, Claude, Painel) e as telas que abrem por cima delas, sem navegação inferior. */
export default function LayoutApp() {
  const c = useCores();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.papel } }}>
      <Stack.Screen name="(abas)" />
      <Stack.Screen name="local" />
      <Stack.Screen name="sincronizar" options={{ presentation: "modal" }} />
    </Stack>
  );
}
