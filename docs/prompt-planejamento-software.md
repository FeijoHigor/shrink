Quero planejar e especificar o software do **shrink**, um painel de mesa com tela e-paper. O hardware v1 já está pronto e montado. Esta sessão é **só de planejamento e especificação**: não escreva código de produção ainda, e não mexa em nada de `hardware/`.

## Contexto (leia antes de começar)
- `hardware/README.md`: pinagem, botões e limitações da v1.
- `docs/integracao-uso-claude.md`: como obter o uso do Claude, com decisões já tomadas.
- `referencias/claude-usage-monitor/`: protótipo em Node/TypeScript que já funcionou localmente.

## O produto
O shrink mostra "telas", cada uma com uma informação. No MVP são três:
1. **Clima:** temperatura atual e previsão do dia, para a localização configurada no app (sugestão: Open-Meteo, que é gratuito e sem chave).
2. **Uso de IA:** no MVP, só o Claude: uso da sessão de 5h e da semana, com o horário em que cada um reseta. Depois quero adicionar OpenAI, opencode etc., então isso precisa ser um "provedor" plugável.
3. **Tarefas:** as tarefas que eu cadastro no app.

Tudo é configurado por um **app de celular**: conectar a conta do Claude, definir a localização e cadastrar tarefas.

## Hardware (restrições para o software)
- ESP32 DevKit 30 pinos (ESP32-WROOM, sem PSRAM) + e-paper WeAct 4.2" **preto e branco, 400×300, SSD1683** (GxEPD2: `GxEPD2_420_GDEY042T81`). Aceita refresh parcial; o refresh completo é lento e pisca.
- **2 botões** (esquerda/direita), ativos em nível alto, nos GPIO 32/33:
  - **um clique** só *destaca* a próxima ou a anterior tela, sem trocar, para economizar refresh e energia;
  - **segurar** um botão confirma a troca para a tela destacada;
  - **segurar os dois juntos por 2 s** força a sincronização com o app/backend.
- Alimentação por USB na v1. Bateria e deep sleep virão depois, então o firmware deve ser pensado para isso desde já (acordar pelos botões via EXT1 ANY_HIGH, atualizar por timer).
- No futuro os 2 botões viram um encoder rotativo. A camada de entrada do firmware deve ser abstrata o suficiente para essa troca.

## Conectividade (decidido em linhas gerais)
- O primeiro contato app ↔ ESP32 é por **Bluetooth (BLE)**. Por ele o app passa a rede Wi-Fi e um token de pareamento que liga o dispositivo à minha conta.
- Depois disso, o ESP32 fica no Wi-Fi e se mantém sincronizado.
- A ideia inicial é um **backend** que junta os dados e entrega ao ESP32 um único endpoint com as telas prontas para desenhar (JSON compacto). Supabase é uma opção, mas não está decidido.
- **Exceção já decidida:** o uso do Claude **não** passa pelo backend. O cookie `sessionKey` dá acesso total à conta e o Cloudflare bloqueia IP de datacenter. Desenho: o app pega o cookie via login em WebView, manda para o ESP32 por BLE, e o ESP32 consulta o claude.ai direto pelo Wi-Fi de casa. Se o Cloudflare barrar o ESP32, o plano B é o app consultar e repassar só os números. Detalhes em `docs/integracao-uso-claude.md`.

## O que quero que você produza
Comece me fazendo as perguntas que bloqueiam decisões (uma rodada, agrupadas), por exemplo:
- stack do app (React Native/Expo ou Flutter);
- se haverá backend próprio ou Supabase;
- conta de usuário: precisa ou o app é só local;
- multi-dispositivo;
- firmware: PlatformIO ou Arduino CLI.

Depois, escreva a especificação em `docs/specs/`, com estas partes:
1. **Visão e escopo do MVP:** o que entra e o que fica para depois (outros provedores de IA, encoder, bateria, mais telas).
2. **Features com critérios de aceite:** por componente (app, backend, firmware) e pelos fluxos ponta a ponta: primeiro pareamento, configurar Wi-Fi, conectar Claude, cadastrar tarefa, mudar localização, sincronizar pelos botões, cookie do Claude expirado, sem internet.
3. **Arquitetura:** componentes, quem fala com quem e por qual canal, onde cada segredo fica guardado, o que acontece quando cada parte está offline.
4. **Contratos:**
   - o JSON das telas que o ESP32 recebe;
   - a API do backend;
   - o **protocolo BLE** (serviço, characteristics, formato das mensagens, segurança do pareamento);
   - a interface de "provedor de uso de IA".
5. **Modelo de dados:** usuário, dispositivo, configurações, tarefas e provedores.
6. **Firmware:**
   - máquina de estados (boot, provisionamento, normal, sincronizando, erro);
   - lógica dos botões com tempos (clique, segurar, os dois juntos);
   - política de refresh parcial e completo;
   - frequência de atualização de cada tela;
   - layout de cada tela em 400×300 P&B.
7. **Riscos e testes rápidos:** comece pelo teste do ESP32 chamando o endpoint de uso do Claude.
8. **Roadmap em fases**, com entregas pequenas que eu consiga testar no hardware real a cada passo.

Escreva em português. Seja concreto e prefira decisões com recomendação a listas de opções. Quando algo for suposição, marque como tal.
