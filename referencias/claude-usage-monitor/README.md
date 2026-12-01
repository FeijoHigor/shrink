# claude-usage-monitor

Painel que mostra o consumo da cota do Claude (sessão de 5h, semana e, se houver, os limites por modelo).
Ele usa o **endpoint interno** que a página `claude.ai/settings/usage` chama.

> ⚠️ Esse endpoint não é documentado nem suportado pela Anthropic. Pode mudar ou sumir sem aviso,
> e o acesso automatizado fica numa zona cinzenta dos termos de uso. Use só para a sua própria conta.

## Como funciona

1. `GET https://claude.ai/api/organizations` → descobre o UUID da sua organização
2. `GET https://claude.ai/api/organizations/{uuid}/usage` → devolve algo como:
   ```json
   {
     "five_hour": { "utilization": 23, "resets_at": "2026-11-25T08:00:00Z" },
     "seven_day": { "utilization": 61, "resets_at": "2026-11-28T03:00:00Z" },
     "seven_day_opus": null,
     "extra_usage": { "is_enabled": false, ... }
   }
   ```
   A autenticação é feita com o cookie `sessionKey`.

O servidor guarda a resposta em cache (padrão de 60 s) e expõe `/api/usage` já normalizado, com o
campo `bruto` contendo a resposta original, para você ver o que mais vem nela.

## Rodando

```bash
cp .env.example .env      # preencha CLAUDE_SESSION_KEY e APP_TOKEN
npm install
npm run dev               # http://localhost:3000/?token=SEU_APP_TOKEN
```

Para produção: `npm run build && npm start`.

### Como pegar o `sessionKey`

No navegador logado no claude.ai, abra o DevTools → **Application** → **Cookies** → `https://claude.ai`
e copie o valor de `sessionKey` (começa com `sk-ant-sid01-`). Trate esse valor como uma senha, porque
ele dá acesso total à sua conta. Coloque-o só em variável de ambiente ou num secret manager, nunca no repositório.

O cookie expira (normalmente em semanas). Quando o painel mostrar
"Cookie expirado", copie um novo.

## Atenção: Cloudflare

O claude.ai fica atrás do Cloudflare, que costuma desafiar ou bloquear requisições vindas de IPs de
datacenter (Vercel, Render, AWS etc.). Se aparecer "Bloqueado pelo Cloudflare":

- teste em outro provedor/região (alguns IPs passam, outros não);
- ou rode o coletor num lugar com IP residencial (um Raspberry Pi, o próprio ESP32 chamando o endpoint)
  e envie o resultado para a sua aplicação na nuvem, que só exibe.

Faça o primeiro teste rodando localmente: se funcionar no seu PC e falhar na nuvem, o problema é o IP.

## Endpoints da aplicação

| Rota | Descrição |
|---|---|
| `GET /` | Painel |
| `GET /api/usage` | JSON normalizado (`?refresh=1` ignora o cache) |
| `GET /health` | Health check |

Autenticação: `Authorization: Bearer <APP_TOKEN>` ou `?token=<APP_TOKEN>`.
