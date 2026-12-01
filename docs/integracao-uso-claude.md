# Integração: uso do Claude (sessão 5h e semana)

Baseado no protótipo `claude-usage-monitor`, que foi testado e funcionou rodando no PC, em rede residencial.

## Como o dado é obtido

O claude.ai não tem API pública para o uso do plano de assinatura. O protótipo usa os mesmos endpoints **internos** que a página `claude.ai/settings/usage` chama:

1. `GET https://claude.ai/api/organizations` devolve a lista de organizações. Use a que tem a capability `"chat"` (a conta pessoal).
2. `GET https://claude.ai/api/organizations/{uuid}/usage` devolve:

```json
{
  "five_hour":        { "utilization": 23, "resets_at": "2026-11-25T08:00:00Z" },
  "seven_day":        { "utilization": 61, "resets_at": "2026-11-28T03:00:00Z" },
  "seven_day_opus":   null,
  "seven_day_sonnet": null,
  "extra_usage":      { "is_enabled": false, "monthly_limit": null, "used_credits": null, "utilization": null }
}
```

- `utilization` é o percentual (0–100) e `resets_at` é ISO-8601 em UTC.
- As janelas por modelo podem vir `null`.
- **Autenticação:** só o cookie `sessionKey=sk-ant-sid01-...`. O protótipo também manda um User-Agent de navegador.

### Erros já mapeados

| Resposta | Significado | O que o shrink faz |
|---|---|---|
| 401 | cookie expirado ou inválido (expira em semanas) | tela de uso mostra "reconecte no app"; o app pede login de novo |
| 403 com página do Cloudflare | IP ou cliente bloqueado | tenta de novo depois; se persistir, usa o plano B (abaixo) |
| outros | instabilidade | mantém o último valor e mostra a hora da última atualização |

## Restrições que definem a arquitetura

1. **O `sessionKey` dá acesso total à conta.** Ele não pode ir para um backend na nuvem nem para logs, e precisa ficar no menor número possível de lugares.
2. **O Cloudflare bloqueia IPs de datacenter.** Um backend na nuvem consultando o claude.ai provavelmente vai falhar. A consulta tem que sair de um **IP residencial ou móvel**.
3. **O endpoint não é oficial.** O formato pode mudar e o uso automatizado é zona cinzenta dos termos. É só para a própria conta, com intervalo de consulta conservador (5–10 min).

Por isso, o uso do Claude **é exceção** à regra "o backend junta tudo": o backend do shrink nunca vê o cookie.

## Desenho recomendado

```
[App celular]
   │ 1. login no claude.ai dentro de uma WebView do app
   │ 2. lê o cookie sessionKey da WebView (não precisa de DevTools)
   │ 3. guarda no Keychain/Keystore
   └──BLE (no pareamento ou no "sincronizar" segurando os 2 botões)──► [ESP32]
                                                                       │ guarda na NVS
                                                                       │ a cada 5–10 min, pelo Wi-Fi de casa (IP residencial):
                                                                       ├─► GET claude.ai/api/organizations/{uuid}/usage
                                                                       └─► desenha a tela "Claude"
```

- **Plano A, o ESP32 consulta direto.** Precisa de `WiFiClientSecure` (TLS) e de `ArduinoJson` para ler ~300 bytes. O UUID da organização é descoberto uma vez e salvo na NVS, junto com o cookie.
- **Plano B, se o Cloudflare barrar o ESP32.** O TLS do mbedTLS tem uma "impressão digital" diferente da de um navegador e pode ser desafiado. Nesse caso o **app** faz a consulta (rede do celular ou Wi-Fi de casa) e repassa os números, por BLE quando estiver perto ou pelo backend. O backend recebe só os números, nunca o cookie. A limitação é que o celular faz pouca coisa em segundo plano: no Android o WorkManager roda no mínimo a cada 15 min, e no iOS a execução em segundo plano não é garantida.

### Detalhes do login pela WebView
- O `sessionKey` é **HttpOnly**. No React Native, `@react-native-cookies/cookies` consegue lê-lo da WebView (`CookieManager.get('https://claude.ai', true)` no iOS).
- **"Entrar com Google" não funciona em WebView embutida**: o Google bloqueia com `disallowed_useragent`. Use o login por **e-mail com código**. Se a sua conta for só Google, dá para adicionar o login por e-mail na mesma conta.
- Quando a consulta der 401, o app pede para refazer esse login.

### Formato que o ESP32 desenha

Mantém o mesmo da normalização do protótipo, para o app e o firmware falarem a mesma língua:

```json
{
  "atualizadoEm": "2026-11-25T03:10:00Z",
  "janelas": [
    { "nome": "Sessão (5h)", "percentual": 23, "resetaEm": "2026-11-25T08:00:00Z" },
    { "nome": "Semana",      "percentual": 61, "resetaEm": "2026-11-28T03:00:00Z" }
  ]
}
```

Na tela e-paper: duas barras (sessão e semana), o percentual grande e "reseta em 4h 50min". Para converter `resetaEm` em "falta X", o ESP32 precisa da hora certa, que ele pega por NTP quando conecta no Wi-Fi.

## Primeiro passo de implementação (teste rápido)

Antes de construir o fluxo do app, validar o plano A:
1. Um sketch no ESP32 com Wi-Fi e cookie fixos num `secrets.h` fora do git, que chama os dois endpoints e imprime o JSON na serial.
2. Se responder 200, segue o plano A. Se responder 403 do Cloudflare, vai para o plano B, e o protótipo Node vira a base do coletor no app.

## Origem
Protótipo de referência, copiado em [`referencias/claude-usage-monitor`](../referencias/claude-usage-monitor): `claude-usage-monitor` (Express + TypeScript): `src/server.ts` com `claudeGet`, `descobrirOrg`, `normalizar` e cache de 60 s.
