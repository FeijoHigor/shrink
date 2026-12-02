import { Tabs } from "expo-router/tabs";
import { estaOnline, painelPrincipal, useDispositivos } from "@/dados";
import { useCores } from "@/tema";
import { Nav } from "@/ui/Nav";

export default function LayoutAbas() {
  const c = useCores();
  const d = painelPrincipal(useDispositivos().data);
  // O ponto `erro` marca o destino que pede ação (README da Navegacao).
  const alerta = d?.status?.claude.status === "reconectar" ? "claude" : d && !estaOnline(d) ? "painel" : null;
  return (
    <Tabs
      tabBar={(props) => <Nav {...props} alerta={alerta} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.papel } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="tarefas" />
      <Tabs.Screen name="claude" />
      <Tabs.Screen name="painel" />
    </Tabs>
  );
}
