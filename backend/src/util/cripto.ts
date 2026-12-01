import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex");

export const iguaisSeguro = (a: string, b: string): boolean => {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
};

/** Token do dispositivo: 32 bytes em hex (64 caracteres, cabe na NVS). */
export const tokenDispositivo = (): string => randomBytes(32).toString("hex");
export const refreshToken = (): string => randomBytes(32).toString("base64url");
export const codigoLogin = (): string => String(randomInt(0, 1_000_000)).padStart(6, "0");

/** Base32 sem caracteres ambíguos (sem 0/O, 1/I/L, U). */
const ALFABETO_PAREAMENTO = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
export const codigoPareamento = (): string => {
  let s = "";
  for (let i = 0; i < 8; i++) s += ALFABETO_PAREAMENTO[randomInt(0, ALFABETO_PAREAMENTO.length)];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
};
/** Normaliza o que o usuário/firmware mandou: maiúsculas, sem hífen nem espaços. */
export const normalizarCodigoPareamento = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
