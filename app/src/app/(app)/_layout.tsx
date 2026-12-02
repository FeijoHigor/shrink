import { Tabs } from "expo-router";
import { Text, type ColorValue } from "react-native";
import { cores } from "@/ui";

const icone = (glifo: string) =>
  function Icone({ color }: { color: ColorValue }) {
    return <Text style={{ color, fontSize: 20 }}>{glifo}</Text>;
  };

export default function LayoutApp() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: cores.destaque,
        headerStyle: { backgroundColor: cores.fundo },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: cores.fundo },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Início", tabBarIcon: icone("◫") }} />
      <Tabs.Screen name="tarefas" options={{ title: "Tarefas", tabBarIcon: icone("☑") }} />
      <Tabs.Screen name="local" options={{ title: "Localização", tabBarIcon: icone("⌖") }} />
    </Tabs>
  );
}
