import type { Banco } from "./db/index.ts";
import type { Env } from "./env.ts";
import type { Mailer } from "./mail/mailer.ts";
import type { Relogio } from "./util/tempo.ts";
import type { ServicoClima } from "./weather/servico.ts";

export interface Deps {
  db: Banco;
  env: Env;
  agora: Relogio;
  mailer: Mailer;
  clima: ServicoClima;
}

export type Variaveis = { usuarioId: string; dispositivoId: string };
export type AppEnv = { Variables: Variaveis };
