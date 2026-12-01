import { serve } from "@hono/node-server";
import { criarApp } from "./app.ts";
import { abrirBanco } from "./db/index.ts";
import type { Deps } from "./deps.ts";
import { lerEnv } from "./env.ts";
import { MailerLog, MailerResend } from "./mail/mailer.ts";
import { agendarManutencao } from "./manutencao.ts";
import { relogioReal } from "./util/tempo.ts";
import { ServicoOpenMeteo } from "./weather/servico.ts";

const env = lerEnv();
const deps: Deps = {
  env,
  db: abrirBanco(env.caminhoBanco),
  agora: relogioReal,
  mailer: env.resendApiKey ? new MailerResend(env.resendApiKey, env.emailFrom) : new MailerLog(!env.producao),
  clima: new ServicoOpenMeteo(env.openMeteoUrl, relogioReal),
};

if (env.emailsPermitidos.size === 0) console.warn("[env] ALLOWED_EMAILS vazio: ninguém consegue entrar pelo app");
console.log(`[mail] ${env.resendApiKey ? "Resend ligado" : "sem RESEND_API_KEY: código vai para o log/CLI"}`);
agendarManutencao(deps);

const servidor = serve({ fetch: criarApp(deps, { log: true }).fetch, port: env.porta, hostname: "0.0.0.0" }, (i) =>
  console.log(`[shrink] backend ouvindo em http://localhost:${i.port}`),
);

const encerrar = () => {
  servidor.close();
  deps.db.$client.close();
  process.exit(0);
};
process.on("SIGINT", encerrar);
process.on("SIGTERM", encerrar);
