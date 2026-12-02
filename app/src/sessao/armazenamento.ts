/**
 * Onde a sessão fica entre aberturas do app. Só o refresh token e o usuário (02 §2): o access
 * token vive em memória. No Android, `expo-secure-store` (Keystore). No navegador (só para
 * desenvolver a interface com `expo start --web`), `localStorage`, que não é seguro.
 */
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { Usuario } from "@shrink/contracts";

// SecureStore aceita só [A-Za-z0-9._-] nas chaves.
const CHAVE_REFRESH = "shrink.refreshToken";
const CHAVE_USUARIO = "shrink.usuario";

const web = Platform.OS === "web";

async function ler(chave: string): Promise<string | null> {
  if (web) return globalThis.localStorage?.getItem(chave) ?? null;
  return SecureStore.getItemAsync(chave);
}

async function gravar(chave: string, valor: string): Promise<void> {
  if (web) return void globalThis.localStorage?.setItem(chave, valor);
  await SecureStore.setItemAsync(chave, valor);
}

async function apagar(chave: string): Promise<void> {
  if (web) return void globalThis.localStorage?.removeItem(chave);
  await SecureStore.deleteItemAsync(chave);
}

export interface SessaoGuardada {
  refreshToken: string;
  usuario: Usuario;
}

export async function lerSessao(): Promise<SessaoGuardada | null> {
  const [refreshToken, u] = await Promise.all([ler(CHAVE_REFRESH), ler(CHAVE_USUARIO)]);
  if (!refreshToken || !u) return null;
  try {
    return { refreshToken, usuario: JSON.parse(u) as Usuario };
  } catch {
    return null;
  }
}

export async function gravarSessao(s: SessaoGuardada): Promise<void> {
  await gravar(CHAVE_REFRESH, s.refreshToken);
  await gravar(CHAVE_USUARIO, JSON.stringify(s.usuario));
}

export async function apagarSessao(): Promise<void> {
  await Promise.all([apagar(CHAVE_REFRESH), apagar(CHAVE_USUARIO)]);
}
