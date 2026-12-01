// CLI de administração. Usa o mesmo banco do servidor (DATABASE_PATH).
//   npm run cli -- login-code <email>          gera um código de login (sem e-mail)
//   npm run cli -- token <email>               imprime um accessToken de 15 min (para curl)
//   npm run cli -- codigo-pareamento <email>   gera um código de pareamento (10 min)
//   npm run cli -- token-dispositivo <email> [hwId]
//                                              pareia direto e imprime o deviceToken (para o secrets.h)
import { criarCodigoLogin, gerarAccessToken, obterOuCriarUsuario } from "../src/auth/servico.ts";
import { abrirBanco } from "../src/db/index.ts";
import type { Deps } from "../src/deps.ts";
import { claim, criarCodigoPareamento } from "../src/dispositivos/servico.ts";
import { lerEnv } from "../src/env.ts";
import { MailerLog } from "../src/mail/mailer.ts";
import { relogioReal } from "../src/util/tempo.ts";
import { ServicoOpenMeteo } from "../src/weather/servico.ts";

const [cmd, arg, arg2] = process.argv.slice(2);
const uso = () => {
  console.error("uso: npm run cli -- <login-code|token|codigo-pareamento|token-dispositivo> <email> [hwId]");
  process.exit(2);
};
if (!cmd || !arg) uso();

const env = lerEnv();
const deps: Deps = {
  env,
  db: abrirBanco(env.caminhoBanco),
  agora: relogioReal,
  mailer: new MailerLog(true),
  clima: new ServicoOpenMeteo(env.openMeteoUrl, relogioReal),
};
const email = arg!.trim().toLowerCase();
const avisarPermitido = () => {
  if (!env.emailsPermitidos.has(email)) console.error(`aviso: ${email} não está em ALLOWED_EMAILS; /auth/verificar vai recusar`);
};

switch (cmd) {
  case "login-code":
    avisarPermitido();
    console.log(criarCodigoLogin(deps, email));
    break;
  case "token":
    console.log(await gerarAccessToken(deps, obterOuCriarUsuario(deps, email).id));
    break;
  case "codigo-pareamento": {
    const { codigo, expiraEm } = criarCodigoPareamento(deps, obterOuCriarUsuario(deps, email).id);
    console.log(codigo);
    console.error(`expira em ${expiraEm}`);
    break;
  }
  case "token-dispositivo": {
    // Mesmo caminho do claim do ESP32. Re-rodar com o mesmo hwId reaproveita o dispositivo e invalida o token anterior.
    const hwId = arg2 ?? "a4cf12000001";
    const { codigo } = criarCodigoPareamento(deps, obterOuCriarUsuario(deps, email).id);
    const r = claim(deps, { codigo, hwId, fw: "cli" });
    console.log(r.deviceToken);
    console.error(`deviceId ${r.deviceId} · hwId ${hwId.toLowerCase()}`);
    break;
  }
  default:
    uso();
}
deps.db.$client.close();
