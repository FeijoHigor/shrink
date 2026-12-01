# 04 · Modelo de dados

## 1. Backend (SQLite, via Drizzle)

IDs: strings com prefixo + ULID (`usr_…`, `dev_…`, `t_…`). Datas em ISO-8601 UTC (TEXT).

```
usuarios 1───N dispositivos 1───N dispositivo_status (só o último é lido)
    │  1───1 configuracoes
    │  1───N tarefas
    │  1───N provedores_usuario 1───1 uso_snapshots
    │  1───N sessoes_app (refresh tokens)
    │  1───N codigos_login
    └  1───N codigos_pareamento
```

### `usuarios`
| Coluna | Tipo | Notas |
|---|---|---|
| id | TEXT PK | `usr_…` |
| email | TEXT UNIQUE | minúsculo |
| criado_em | TEXT | |

### `codigos_login`
| id | usuario_email | codigo_hash (sha256) | expira_em | tentativas | usado_em |
|---|---|---|---|---|---|

### `sessoes_app`
| id | usuario_id FK | refresh_hash (sha256) | criada_em | expira_em (+60 d) | revogada_em | substituida_por |
|---|---|---|---|---|---|---|

Reuso de um refresh token já substituído revoga a família inteira (detecção de roubo).

### `configuracoes`
| Coluna | Tipo | Notas |
|---|---|---|
| usuario_id | TEXT PK FK | |
| local_nome | TEXT NULL | "São Paulo, SP" |
| lat, lon | REAL NULL | |
| tz_nome | TEXT NULL | IANA |
| unidades | TEXT | `metrico` (único no MVP) |
| atualizado_em | TEXT | |

[DECISÃO] A localização é por usuário, não por dispositivo, no MVP. Se aparecer um segundo painel em outra cidade, ela vira coluna de `dispositivos`.

### `tarefas`
| Coluna | Tipo | Notas |
|---|---|---|
| id | TEXT PK | `t_…` |
| usuario_id | TEXT FK | |
| texto | TEXT | 1–80 caracteres |
| prazo | TEXT NULL | data `YYYY-MM-DD`, sem hora |
| feita | INTEGER (0/1) | |
| feita_em | TEXT NULL | concluídas somem do painel na hora e do app após 7 dias (filtro) |
| ordem | INTEGER | ordem manual |
| criada_em, atualizada_em | TEXT | |
| apagada_em | TEXT NULL | soft delete, limpeza após 30 dias |

### `dispositivos`
| Coluna | Tipo | Notas |
|---|---|---|
| id | TEXT PK | `dev_…` |
| usuario_id | TEXT FK | |
| nome | TEXT | padrão "shrink" |
| hw_id | TEXT | MAC do ESP32 (eFuse) em hex |
| token_hash | TEXT UNIQUE | sha256 do token de 32 bytes |
| fw | TEXT | última versão reportada |
| ordem_telas | TEXT (JSON) | `["clima","ia","tarefas"]` |
| intervalo_sync_s | INTEGER | padrão 300 |
| intervalo_claude_s | INTEGER | padrão 300, mínimo 300 |
| pareado_em, visto_em | TEXT | |
| revogado_em | TEXT NULL | |

Fazer o claim de um `hw_id` que já existe para o mesmo usuário **reaproveita a linha** (gera um token novo e revoga o antigo). Assim o reset de fábrica seguido de novo pareamento não duplica o dispositivo.

### `codigos_pareamento`
| id | usuario_id | codigo_hash | expira_em (+10 min) | usado_em | dispositivo_id NULL |
|---|---|---|---|---|---|

### `dispositivo_status`
| dispositivo_id FK | recebido_em | json (corpo do POST /device/status) |
|---|---|---|
Guarda as últimas 100 linhas por dispositivo (diagnóstico). O app lê a mais recente.

### `provedores_usuario`
| Coluna | Tipo | Notas |
|---|---|---|
| usuario_id, provedor | PK composta | `claude` |
| habilitado | INTEGER | |
| onde_roda | TEXT | `dispositivo` \| `app` \| `backend` |
| credencial_cifrada | BLOB NULL | **sempre NULL para `claude`**. Para provedores de backend, AES-256-GCM. |
| atualizado_em | TEXT | |

### `uso_snapshots`
| usuario_id, provedor | PK | último `UsageSnapshot` em JSON | recebido_em |
|---|---|---|---|
Só é usado quando `onde_roda ∈ {app, backend}`.

### Cache (memória do processo, sem tabela)
- Clima: `Map<"lat,lon (2 casas)", {dados, buscadoEm}>`, TTL de 30 min, vencido servível até 24 h.
- ETag das telas, por dispositivo: calculado a cada request (barato).

## 2. ESP32 (NVS)

| Namespace | Chave | Tipo | Conteúdo |
|---|---|---|---|
| `wifi` | `ssid`, `senha` | str | rede atual |
| `device` | `url` | str | URL base do backend |
| | `token` | str | token do dispositivo (64 hex) |
| | `codigo` | str | código de pareamento pendente (apagado após o claim) |
| `claude` | `sk` | str | sessionKey |
| | `org` | str | UUID da organização |
| | `st` | u8 | último `StatusUso` (persistido para não insistir em 401 após o reboot) |
| `cache` | `etag` | str | ETag do último JSON das telas |
| `ui` | `tela` | u8 | índice da tela atual (restaurado no boot) |
| | `parciais` | u16 | contador de refresh parcial desde o último completo |
| `nimble_bond` | (gerido pelo NimBLE) | | chaves de bonding |

**Partição LittleFS `cache`** (128 KB, ver [05](05-firmware.md)): `/telas.json` (último JSON das telas, ≤ 6 KB) e `/uso_<provedor>.bin` (último `UsageSnapshot`). Gravação atômica: escreve `.tmp` e renomeia.

Reset de fábrica = `nvs_flash_erase()` + formatar `cache` + `NimBLEDevice::deleteAllBonds()` + reboot.

Escrita na NVS só quando o valor muda (o ETag diferente é que dispara a gravação de `/telas.json`), para poupar a flash. A memória RTC (`RTC_DATA_ATTR`) guarda o estado volátil entre deep sleeps no futuro: tela atual, destaque, timestamps do último fetch.

## 3. App (Android)

| Onde | O quê |
|---|---|
| `expo-secure-store` | `refreshToken`, `claudeSessionKey`, `claudeOrgId` |
| Memória | `accessToken`, cache do TanStack Query |
| AsyncStorage | `deviceId` pareado, `bleDeviceAddress` (MAC/identificador para reconectar), preferências de UI |

[DECISÃO] O app guarda o `sessionKey` para (a) reenviar ao painel depois de um reset de fábrica sem refazer o login e (b) o plano B. Tem a opção "Esquecer cookie neste celular".
