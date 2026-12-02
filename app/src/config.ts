import { Platform } from "react-native";

/**
 * Base da API, com o `/v1`. Vem de `EXPO_PUBLIC_API_URL` (lido no build do bundle).
 * Sem a variável: o emulador Android alcança o PC em 10.0.2.2, e o navegador em localhost.
 * Num celular de verdade, use `adb reverse tcp:3000 tcp:3000` e `http://localhost:3000/v1`.
 */
const padrao = Platform.OS === "android" ? "http://10.0.2.2:3000/v1" : "http://localhost:3000/v1";

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || padrao).replace(/\/+$/, "");

/** Geocoding do Open-Meteo, chamado direto pelo app (02 §1). */
export const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
