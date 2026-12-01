import { ulid } from "ulid";

export type PrefixoId = "usr" | "dev" | "t" | "ses" | "cl" | "cp";
/** IDs com prefixo + ULID (04 §1): usr_01J…, dev_01J…, t_01J… */
export const novoId = (prefixo: PrefixoId): string => `${prefixo}_${ulid()}`;
