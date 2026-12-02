/**
 * Ícones do design system: traço de 2 px em grade de 24, pontas quadradas, cantos vivos,
 * na cor do texto. Os desenhos são os dos protótipos (canvas "shrink · telas do app").
 */
import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { ColorValue } from "react-native";

const D = {
  sincronizar: <><Path d="M20 12a8 8 0 1 1-2.3-5.7" /><Path d="M20 3v5h-5" /></>,
  painel: <><Rect x="3" y="4" width="18" height="13" /><Path d="M6 20h4M14 20h4" /></>,
  mais: <Path d="M12 5v14M5 12h14" />,
  local: <><Path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z" /><Circle cx="12" cy="9" r="2.5" /></>,
  wifi: <><Path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0" /><Path d="M12 19.5v.5" /></>,
  wifiOff: <><Path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0" /><Path d="M12 19.5v.5M3 3l18 18" /></>,
  check: <Path d="M5 12l5 5 9-10" />,
  firmware: <><Rect x="6" y="6" width="12" height="12" /><Path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /></>,
  abaixo: <Path d="M6 9l6 6 6-6" />,
  direita: <Path d="M9 5l7 7-7 7" />,
  voltar: <Path d="M15 5l-7 7 7 7" />,
  lista: <Path d="M4 6h2M4 12h2M4 18h2M9 6h11M9 12h11M9 18h11" />,
  claude: <><Path d="M3 18a9 9 0 1 1 18 0" /><Path d="M12 18l4-6" /></>,
  erro: <><Circle cx="12" cy="12" r="9" /><Path d="M12 7v6M12 16v1" /></>,
  info: <><Circle cx="12" cy="12" r="9" /><Path d="M12 11v6M12 7.5v.5" /></>,
  alerta: <><Path d="M12 3l10 18H2z" /><Path d="M12 10v5M12 18v1" /></>,
  email: <><Rect x="3" y="5" width="18" height="14" /><Path d="M3 6l9 7 9-7" /></>,
  busca: <><Circle cx="11" cy="11" r="7" /><Path d="M16.5 16.5L21 21" /></>,
  fechar: <Path d="M6 6l12 12M18 6L6 18" />,
  mira: <><Circle cx="12" cy="12" r="7" /><Path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></>,
  lixeira: <Path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14" />,
  calendario: <><Rect x="3" y="5" width="18" height="16" /><Path d="M3 10h18M8 3v4M16 3v4" /></>,
  sair: <Path d="M10 4H4v16h6M14 8l4 4-4 4M18 12H9" />,
  inicio: <><Path d="M3 11l9-7 9 7v10H3z" /><Path d="M10 21v-6h4v6" /></>,
  alca: <Path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth={3} />,
  cadeado: <><Rect x="5" y="11" width="14" height="10" /><Path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
} as const;

/** ◀ ▶ do painel: triângulos cheios. */
const CHEIOS = {
  esquerda: "M15 5v14L6 12z",
  direitaCheia: "M9 5v14l9-7z",
} as const;

export type NomeIcone = keyof typeof D | keyof typeof CHEIOS;

export function Icone({ nome, tamanho = 24, cor }: { nome: NomeIcone; tamanho?: 16 | 20 | 24; cor: ColorValue }) {
  if (nome in CHEIOS) {
    return (
      <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
        <Path d={CHEIOS[nome as keyof typeof CHEIOS]} fill={cor} />
      </Svg>
    );
  }
  return (
    <Svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke={cor}
      strokeWidth={2}
      strokeLinecap="square"
      strokeLinejoin="miter"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {D[nome as keyof typeof D]}
    </Svg>
  );
}

/** Símbolo do shrink: o bitmap 32×32 do painel, em retângulos (nunca traço). */
export const RETANGULOS_MARCA: readonly [number, number, number, number][] = [
  [3, 9, 8, 2], [9, 3, 2, 8], [21, 9, 8, 2], [21, 3, 2, 8],
  [3, 21, 8, 2], [9, 21, 2, 8], [21, 21, 8, 2], [21, 21, 2, 8], [13, 13, 6, 6],
];

export function Simbolo({ tamanho, cor }: { tamanho: number; cor: ColorValue }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 32 32" accessibilityElementsHidden importantForAccessibility="no">
      {RETANGULOS_MARCA.map(([x, y, w, h], i) => (
        <Rect key={i} x={x} y={y} width={w} height={h} fill={cor} />
      ))}
    </Svg>
  );
}
