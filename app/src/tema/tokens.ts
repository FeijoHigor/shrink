/**
 * Tokens do design system "shrink" (Claude Design, tokens.json v2), copiados com os mesmos
 * nomes. Fonte da verdade: https://claude.ai/artifact/XJs13QKKNXuYb4uNYww2t5
 * Mudou lá? Atualize aqui, valor por valor.
 */
import type { TextStyle } from "react-native";

const claro = {
  papel: "#F0F0EE",
  papelElevado: "#FFFFFF",
  papelAfundado: "#E4E4E2",
  tinta: "#0C0C0C",
  tinta2: "#5A5A5A",
  tinta3: "#6A6A6A",
  linha: "#E2E2E0",
  linhaForte: "#8A8A8A",
  primario: "#0C0C0C",
  sobrePrimario: "#FFFFFF",
  marca: "#0C0C0C",
  sobreMarca: "#FFFFFF",
  foco: "#0C0C0C",
  ok: "#0B6A94",
  okFundo: "#E1F0F7",
  aviso: "#7A5200",
  avisoFundo: "#FBEFD0",
  erro: "#B3261E",
  erroFundo: "#FBE4E1",
  perigo: "#B3261E",
  sobrePerigo: "#FFFFFF",
  noite: "#0B0B0B",
  noite2: "#1C1C1C",
  noiteLinha: "#2C2C2C",
  sobreNoite: "#F2F2F2",
  sobreNoite2: "#9C9C9C",
  veu: "rgba(20, 20, 20, 0.5)",
  epaperPapel: "#FFFFFF",
  epaperTinta: "#000000",
};

export type Cores = typeof claro;

const escuro: Cores = {
  papel: "#0A0A0A",
  papelElevado: "#161616",
  papelAfundado: "#000000",
  tinta: "#F2F2F2",
  tinta2: "#A3A3A3",
  tinta3: "#8C8C8C",
  linha: "#262626",
  linhaForte: "#6E6E6E",
  primario: "#F2F2F2",
  sobrePrimario: "#0A0A0A",
  marca: "#F2F2F2",
  sobreMarca: "#0A0A0A",
  foco: "#F2F2F2",
  ok: "#6FC3EC",
  okFundo: "#0F2532",
  aviso: "#F2C14E",
  avisoFundo: "#2E2410",
  erro: "#FF8A7A",
  erroFundo: "#34171A",
  perigo: "#FF8A7A",
  sobrePerigo: "#141414",
  noite: "#000000",
  noite2: "#141414",
  noiteLinha: "#262626",
  sobreNoite: "#F2F2F2",
  sobreNoite2: "#9C9C9C",
  veu: "rgba(0, 0, 0, 0.66)",
  epaperPapel: "#FFFFFF",
  epaperTinta: "#000000",
};

export const temas = { light: claro, dark: escuro };

export const espaco = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48 } as const;
export const alvoToque = 48;
export const raio = { 1: 8, 2: 16, 3: 24, 4: 32, pilula: 999 } as const;

/**
 * Famílias carregadas por `useFonts` (src/tema/fontes.ts). No Android, uma fonte própria com
 * `fontWeight` cai para a do sistema: cada peso é uma família, e nunca se usa `fontWeight`.
 */
export const fonte = {
  texto400: "IBMPlexMono_400Regular",
  texto500: "IBMPlexMono_500Medium",
  texto600: "IBMPlexMono_600SemiBold",
  sans400: "Arimo_400Regular",
  sans700: "Arimo_700Bold",
  num500: "Oswald_500Medium",
} as const;

/** Estilos de texto do tokens.json (grupo "Texto (app)", "Números" e "Técnico"). */
export const texto = {
  destaque: { fontFamily: fonte.texto500, fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
  tituloTela: { fontFamily: fonte.texto600, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  tituloSecao: { fontFamily: fonte.texto600, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  corpo: { fontFamily: fonte.texto400, fontSize: 15, lineHeight: 22 },
  corpoForte: { fontFamily: fonte.texto600, fontSize: 15, lineHeight: 22 },
  rotulo: { fontFamily: fonte.texto500, fontSize: 13, lineHeight: 18 },
  legenda: { fontFamily: fonte.texto400, fontSize: 13, lineHeight: 18 },
  sobrelinha: { fontFamily: fonte.texto500, fontSize: 12, lineHeight: 16, letterSpacing: 1, textTransform: "uppercase" },
  numeroGrande: { fontFamily: fonte.texto500, fontSize: 48, lineHeight: 52, letterSpacing: -1 },
  numeroMedio: { fontFamily: fonte.texto500, fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
  id: { fontFamily: fonte.texto500, fontSize: 13, lineHeight: 18 },
} satisfies Record<string, TextStyle>;
