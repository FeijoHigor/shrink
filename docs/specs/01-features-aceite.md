# 01 · Features e critérios de aceite

Os critérios usam o formato **Dado / Quando / Então** quando há fluxo, e uma lista verificável nos outros casos. "No hardware" quer dizer o shrink real, montado na caixa e ligado no USB.

## A. App (Android, Expo dev build)

| ID | Feature | Critérios de aceite |
|---|---|---|
| APP-1 | Login por e-mail + código | E-mail permitido recebe o código em < 1 min. Código errado 5× invalida o código. A sessão sobrevive ao fechar o app (refresh token). "Sair" revoga no backend. |
| APP-2 | Adicionar painel (BLE) | Pede as permissões `BLUETOOTH_SCAN`/`CONNECT` (Android 12+) com explicação. Lista só os dispositivos `shrink-*`. Guia o pareamento com passkey. Leva aos passos Wi-Fi → conta → Claude (opcional). |
| APP-3 | Wi-Fi | Lista as redes vistas **pelo painel** (`wifi.scan`) com indicador de sinal e aviso "só redes 2,4 GHz". Senha errada aparece como erro claro em ≤ 20 s. Rede oculta: campo de SSID manual. |
| APP-4 | Conectar Claude | Abre uma WebView em `https://claude.ai/login` com a dica "Use *continuar com e-mail*. O login com Google não funciona aqui". Detecta o login quando o cookie `sessionKey` aparece. Guarda no SecureStore. Envia por BLE. Mostra "Verificando…" até `status.claude.status = ok` (≤ 2 min) ou o erro. |
| APP-5 | Localização | Busca por nome (Geocoding Open-Meteo, `language=pt`), com lista de resultados mostrando cidade/estado/país. Ao salvar, o painel mostra a cidade nova no próximo sync. [Opcional] "Usar minha localização" via `expo-location`. |
| APP-6 | Tarefas | Criar (texto obrigatório, prazo opcional), editar, marcar como feita, apagar com "desfazer" por 5 s, reordenar arrastando. O app mostra quais tarefas **cabem no painel** (as 7 primeiras na ordem do painel). |
| APP-7 | Status do painel | Tela Início: online/offline (`vistoEm` < 2 × intervalo), Wi-Fi e RSSI, versão de firmware, status do Claude com ação ("Reconectar"), botão "Sincronizar agora" (instrui segurar ◀▶ 2 s, já que o backend não alcança o painel). |
| APP-8 | Remover painel | Confirmação. Revoga o token. O painel volta para as boas-vindas no próximo sync (≤ 5 min). |
| APP-10 | Apagar tudo (reset de fábrica pelo app) | Em Dispositivo → "Apagar tudo do painel", com confirmação digitada ("APAGAR"). Exige o painel por perto: conecta por BLE (pedindo ◀▶ 2 s se a janela estiver fechada) e envia `device.reset`. Depois revoga o dispositivo no backend. Texto explica a diferença para "Remover painel". |
| APP-9 | Higiene de segredos | O cookie nunca aparece na tela, nos logs (`console.*` filtrado em release) nem em relatórios de erro. "Esquecer cookie neste celular" apaga do SecureStore. |

## B. Backend

| ID | Feature | Critérios de aceite |
|---|---|---|
| BE-1 | Auth | Fluxo da seção 2 de [03](03-contratos.md). E-mail fora de `ALLOWED_EMAILS` não recebe código, mas a resposta é idêntica. Rotação de refresh com detecção de reuso. |
| BE-2 | Tarefas e configurações | CRUD validado por Zod. Um usuário não acessa os dados de outro (teste automatizado com 2 usuários). |
| BE-3 | Pareamento | Código de 10 min e uso único. Claim de código expirado/usado → 409. Re-claim do mesmo `hwId` reaproveita o dispositivo. O token só existe em hash no banco. |
| BE-4 | JSON das telas | Valida contra o schema de `contracts` em teste. ≤ 6 KB com 7 tarefas de 80 caracteres. ETag estável quando nada muda (dois GETs seguidos → 304). Muda em ≤ 1 s após editar uma tarefa. |
| BE-5 | Clima | Cache de 30 min por localização. Open-Meteo fora → serve o cache por até 24 h. Mapeamento WMO → ícone coberto por teste em todos os códigos. |
| BE-6 | Status do dispositivo | Guarda as últimas 100 entradas. Rejeita corpo com campos desconhecidos. |
| BE-7 | Uso (plano B) | `POST /uso/:provedor` aceita só `UsageSnapshot` estrito. Um corpo contendo `sessionKey` → 400 (teste explícito). |
| BE-8 | Operação | `GET /health`. Deploy por `docker compose up -d`. Backup diário do SQLite. Logs sem corpo de requisição das rotas `/device/*` e `/auth/*`. |

## C. Firmware

| ID | Feature | Critérios de aceite (no hardware) |
|---|---|---|
| FW-1 | Display e layouts | As 3 telas renderizam com acentos corretos (`Sessão`, `Previsão`, `amanhã`, `ç`). Nenhum texto passa da área, porque o truncamento usa "…". |
| FW-2 | Botões | Clique move só o destaque (refresh parcial da barra de abas, < 1 s). Segurar 700 ms troca de tela. ◀▶ 2 s sincroniza. 50 cliques rápidos não geram troca indevida nem travam. Soltar um acorde não gera clique. O destaque volta sozinho após 10 s. |
| FW-3 | Refresh | Nenhum refresh quando o conteúdo não muda (verificado por contador na serial ao longo de 1 h). Completo de manutenção às 03:00 / 20 parciais. |
| FW-4 | Provisionamento BLE | Só aceita pareamento novo em `PROVISIONAMENTO` ou na janela pós-SYNC. Characteristics inacessíveis sem passkey. Com passkey errado, o pareamento falha e, depois de 3 falhas, a janela fecha. |
| FW-5 | Wi-Fi + NTP | Reconecta sozinho após queda do roteador (teste: desligar por 5 min). Hora correta em ≤ 30 s após conectar. |
| FW-6 | Backend | Usa ETag. Um 304 não redesenha. Só `401 DISPOSITIVO_REVOGADO` leva ao provisionamento, mantendo Wi-Fi, Claude e bonds. Outros 401/5xx → backoff e `⚠`, nunca desprovisiona. |
| FW-7 | Claude (plano A) | Atualiza a cada 5 min. 401 → tela "reconectar" e para de consultar. 403 Cloudflare → backoff. Nunca loga o cookie. |
| FW-8 | Persistência | Depois de tirar o USB e religar, a última tela aparece em ≤ 5 s, **sem rede**. |
| FW-9 | Estabilidade | 72 h ligado sem reboot inesperado. `heapMinimo` > 40 KB. |
| FW-10 | Reset de fábrica | ◀▶ 10 s + confirmação apaga NVS e bonds e volta às boas-vindas. |

---

## D. Fluxos ponta a ponta

### F1. Primeiro pareamento
**Dado** um shrink novo (ou resetado) ligado no USB, mostrando as boas-vindas, e o app logado,
**Quando** você toca em "Adicionar painel":
1. O app pede `POST /dispositivos/codigos` → recebe `K7Q2-9XMD` (guarda só em memória).
2. O app escaneia e mostra `shrink-A1B2`. Você toca nele.
3. O app conecta e lê `INFO`. O Android dispara o pareamento e o e-paper mostra `482 913`. Você digita no diálogo do sistema.
4. `hello` → o app vê `provisionado: false` e vai para F2 (Wi-Fi).
5. `device.pair {backendUrl, codigo}` → `agendado`. Opcionalmente F3 (Claude). `ble.fechar`.
6. O shrink desliga o BLE → `SINCRONIZANDO` → claim → recebe o token → baixa as telas → desenha.
7. O app consulta `GET /dispositivos` até aparecer o `hwId` → "Painel conectado!".

**Então:**
- [ ] Do passo 2 ao 7 leva ≤ 2 min, com o celular a 1 m e a caixa fechada.
- [ ] O painel termina na tela Clima com dados reais (se a localização estiver definida) ou com "Defina a localização no app".
- [ ] Reabrir o app não pede passkey de novo (bond guardado).
- [ ] Se o claim falhar (código expirou), o painel volta para as boas-vindas com "Código expirado, tente de novo" e o app oferece repetir.

### F2. Configurar ou trocar o Wi-Fi
**Dado** o painel em `PROVISIONAMENTO`, ou em `NORMAL` com a janela BLE aberta (◀▶ 2 s),
**Quando** você escolhe a rede e digita a senha no app,
**Então:**
- [ ] O painel só substitui a rede salva se a nova conectar (`wifi.set` → `ok` com IP).
- [ ] Senha errada → `WIFI_AUTH` em ≤ 20 s, e a rede anterior continua.
- [ ] Redes de 5 GHz não aparecem na lista. O app explica o motivo.
- [ ] Depois da troca, o painel sincroniza e `status.wifi.ssid` mostra a rede nova no app em ≤ 1 min.

### F3. Conectar o Claude
**Dado** o painel pareado e perto do celular,
**Quando** você abre "Claude" → "Conectar", faz login por e-mail na WebView e o app detecta o `sessionKey`,
**Então:**
- [ ] O app pede para segurar ◀▶ 2 s, se a janela BLE não estiver aberta, conecta e envia `claude.set` → `agendado`.
- [ ] O painel desconecta o BLE, busca a org e o uso, e mostra a tela IA com as duas barras.
- [ ] O app mostra "Conectado" quando `status.claude.status = ok`, em ≤ 2 min.
- [ ] Se o login for pelo Google, a WebView mostra o erro do Google e o app exibe a dica do login por e-mail.
- [ ] O cookie não aparece em nenhuma requisição ao backend (verificado com proxy de inspeção no app de dev).

### F4. Cadastrar tarefa
**Dado** o app logado e o painel online,
**Quando** você cria "Comprar filamento" com prazo amanhã,
**Então:**
- [ ] A tarefa aparece no app na hora (otimista) e no backend em ≤ 1 s.
- [ ] Se a tela Tarefas estiver visível, o painel mostra a tarefa em ≤ 5 min (ou ao segurar ◀▶ 2 s) com refresh **parcial**.
- [ ] Se outra tela estiver visível, nada pisca. Ao confirmar a tela Tarefas, a tarefa já está lá.
- [ ] Marcar como feita remove do painel no próximo sync.

### F5. Mudar a localização
**Quando** você busca "Curitiba" no app e salva,
**Então:**
- [ ] O backend grava lat/lon/tz e invalida o cache.
- [ ] O próximo `GET /device/screens` traz `local: "Curitiba"` e a previsão nova (ETag muda).
- [ ] Os horários das "horas" de previsão estão no fuso da localização.

### F6. Sincronizar pelos botões
**Dado** o painel em `NORMAL`,
**Quando** você segura ◀▶ por 2 s,
**Então:**
- [ ] Em ≤ 1 s aparece o ícone ⟳ na barra de status (parcial).
- [ ] Ele faz a sincronização completa (backend + Claude, **ignorando** o intervalo mínimo uma vez, mas não mais que 1 por minuto para o Claude).
- [ ] Depois abre a janela BLE de 120 s (`BT` na barra de status) e aceita a conexão do app.
- [ ] Ao fim da janela sem conexão, o BLE desliga e o ícone some.
- [ ] Soltar antes de 2 s não faz nada.

### F7. Cookie do Claude expirado
**Dado** o painel consultando o Claude,
**Quando** o claude.ai responde 401,
**Então:**
- [ ] A tela IA mostra "Claude desconectado · Abra o app e reconecte" e o `⚠` aparece na barra de status de qualquer tela.
- [ ] O painel para de consultar o claude.ai (sem novas tentativas até um `claude.set`, mesmo após reboot).
- [ ] O status ao backend leva `claude.status = reconectar`. O app, ao abrir, mostra o aviso com o botão "Reconectar".
- [ ] O painel deixa a janela BLE aberta entre os syncs enquanto estiver nesse estado (não precisa apertar botões se o app estiver aberto perto).
- [ ] Depois de reconectar (F3), a tela volta às barras em ≤ 2 min.

### F8. Sem internet
**Dado** o painel funcionando,
**Quando** a internet de casa cai (o roteador continua ligado) por 1 h,
**Então:**
- [ ] O painel continua mostrando os últimos dados. Os botões e a navegação funcionam.
- [ ] Depois de 2 × o intervalo, a barra de status mostra "há 10 min", "há 20 min"… (arredondado a 10 min).
- [ ] O backoff não passa de 1 tentativa a cada 5 min. Não há loop de refresh.
- [ ] Quando a internet volta, tudo se atualiza em ≤ 5 min e a idade some.
- [ ] Se o painel reiniciar sem internet, mostra o cache local em ≤ 5 s.

### F9. Trocar de celular (sem reset)
**Dado** o painel funcionando e um celular novo, sem o antigo,
**Quando** você instala o app e entra com o seu e-mail,
**Então:**
- [ ] O app mostra o painel já ligado à conta, com status, tarefas e localização. Nada precisa ser refeito.
- [ ] Para mandar o cookie do Claude (ou trocar o Wi-Fi), você segura ◀▶ 2 s, o painel abre a janela BLE e aceita o pareamento com passkey do celular novo.
- [ ] O bond do celular antigo continua guardado até ser empurrado para fora pelo limite de 3, sem atrapalhar.

### F10. Reset de fábrica
**Dois caminhos, mesmo resultado** (NVS, LittleFS e bonds apagados, painel nas boas-vindas):
- **Pelo app** (APP-10): o caminho normal, por exemplo antes de dar ou vender o painel.
- **Pelo painel** (FW-10): ◀▶ 10 s → "Apagar tudo?" → segurar um botão confirma. É a saída quando não há celular, quando o Wi-Fi mudou e o celular sumiu, ou quando o firmware está num estado que o app não alcança.

**Então:**
- [ ] Nos dois caminhos, o painel volta às boas-vindas em ≤ 10 s e um novo pareamento (F1) funciona.
- [ ] Pelo app, o dispositivo some da lista da conta. Pelo painel, ele aparece como offline até ser pareado de novo (o re-claim do mesmo `hwId` reaproveita a linha).
- [ ] Soltar os botões antes dos 10 s, clicar na tela de confirmação ou esperar 15 s não apaga nada.
