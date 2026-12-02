/**
 * Navegação inferior (sk-nav v2): pílula escura flutuante com Início, Tarefas, Claude, Painel.
 * A aba atual fica clara sobre a pílula; `sk-nav__ponto` marca o destino que pede ação.
 */
import type { BottomTabBarProps } from "expo-router/tabs";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonte, raio, useCores } from "@/tema";
import { Icone, type NomeIcone } from "./Icone";

const ITENS: Record<string, { rotulo: string; icone: NomeIcone }> = {
  index: { rotulo: "Início", icone: "inicio" },
  tarefas: { rotulo: "Tarefas", icone: "lista" },
  claude: { rotulo: "Claude", icone: "claude" },
  painel: { rotulo: "Painel", icone: "painel" },
};

export function Nav({ state, navigateToTab, alerta }: BottomTabBarProps & { alerta?: string | null }) {
  const c = useCores();
  const baixo = useSafeAreaInsets().bottom;
  return (
    <View style={{ backgroundColor: c.papel, paddingBottom: 16 + baixo, paddingHorizontal: 16 }}>
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: "row", gap: 4, padding: 6, borderRadius: raio.pilula, backgroundColor: c.noite }}
      >
        {state.routes.map((rota, i) => {
          const item = ITENS[rota.name];
          if (!item) return null;
          const atual = state.index === i;
          const cor = atual ? c.noite : c.sobreNoite2;
          return (
            <Pressable
              key={rota.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: atual }}
              accessibilityLabel={alerta === rota.name ? `${item.rotulo}, pede atenção` : item.rotulo}
              onPress={() => {
                if (!atual) navigateToTab(rota.key);
              }}
              style={{
                flex: 1,
                minHeight: 52,
                borderRadius: raio.pilula,
                alignItems: "center",
                justifyContent: "center",
                gap: 2,
                backgroundColor: atual ? c.sobreNoite : "transparent",
              }}
            >
              <View>
                <Icone nome={item.icone} cor={cor} />
                {alerta === rota.name ? (
                  <View
                    style={{
                      position: "absolute",
                      top: -2,
                      right: -4,
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: c.erro,
                      borderWidth: 2,
                      borderColor: atual ? c.sobreNoite : c.noite,
                    }}
                  />
                ) : null}
              </View>
              <Text style={{ fontFamily: atual ? fonte.texto600 : fonte.texto400, fontSize: 11, lineHeight: 14, color: cor }}>{item.rotulo}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
