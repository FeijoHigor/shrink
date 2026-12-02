import { useColorScheme } from "react-native";
import { IBMPlexMono_400Regular } from "@expo-google-fonts/ibm-plex-mono/400Regular";
import { IBMPlexMono_500Medium } from "@expo-google-fonts/ibm-plex-mono/500Medium";
import { IBMPlexMono_600SemiBold } from "@expo-google-fonts/ibm-plex-mono/600SemiBold";
import { Arimo_400Regular } from "@expo-google-fonts/arimo/400Regular";
import { Arimo_700Bold } from "@expo-google-fonts/arimo/700Bold";
import { Oswald_500Medium } from "@expo-google-fonts/oswald/500Medium";
import { temas, type Cores } from "./tokens";

export * from "./tokens";

/** Fontes do design system: IBM Plex Mono no app; Arimo e Oswald só na miniatura do e-paper. */
export const FONTES = {
  IBMPlexMono_400Regular,
  IBMPlexMono_500Medium,
  IBMPlexMono_600SemiBold,
  Arimo_400Regular,
  Arimo_700Bold,
  Oswald_500Medium,
};

/**
 * Tema forçado só no app, para testar: `EXPO_PUBLIC_TEMA=light|dark` ao subir o Metro.
 * Nunca mude o tema do celular por adb para isso.
 */
const TEMA_FORCADO = process.env.EXPO_PUBLIC_TEMA === "light" || process.env.EXPO_PUBLIC_TEMA === "dark" ? process.env.EXPO_PUBLIC_TEMA : null;

/** true no tema escuro: o do sistema, ou o forçado por `EXPO_PUBLIC_TEMA`. */
export function useEscuro(): boolean {
  const sistema = useColorScheme();
  return (TEMA_FORCADO ?? sistema) === "dark";
}

/** Cores do tema (claro/escuro), como o `data-theme` dos protótipos. */
export function useCores(): Cores {
  return useEscuro() ? temas.dark : temas.light;
}
