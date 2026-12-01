// Tabelas do backend (docs/specs/04-modelo-dados.md §1). Datas em ISO-8601 UTC (TEXT).
import { sql } from "drizzle-orm";
import { blob, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const usuarios = sqliteTable("usuarios", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  criadoEm: text("criado_em").notNull(),
});

export const codigosLogin = sqliteTable(
  "codigos_login",
  {
    id: text("id").primaryKey(),
    usuarioEmail: text("usuario_email").notNull(),
    codigoHash: text("codigo_hash").notNull(),
    expiraEm: text("expira_em").notNull(),
    tentativas: integer("tentativas").notNull().default(0),
    usadoEm: text("usado_em"),
  },
  (t) => [index("codigos_login_email_idx").on(t.usuarioEmail)],
);

export const sessoesApp = sqliteTable(
  "sessoes_app",
  {
    id: text("id").primaryKey(),
    usuarioId: text("usuario_id").notNull().references(() => usuarios.id),
    refreshHash: text("refresh_hash").notNull().unique(),
    criadaEm: text("criada_em").notNull(),
    expiraEm: text("expira_em").notNull(),
    revogadaEm: text("revogada_em"),
    substituidaPor: text("substituida_por"),
  },
  (t) => [index("sessoes_app_usuario_idx").on(t.usuarioId)],
);

export const configuracoes = sqliteTable("configuracoes", {
  usuarioId: text("usuario_id").primaryKey().references(() => usuarios.id),
  localNome: text("local_nome"),
  lat: real("lat"),
  lon: real("lon"),
  tzNome: text("tz_nome"),
  unidades: text("unidades").notNull().default("metrico"),
  atualizadoEm: text("atualizado_em").notNull(),
});

export const tarefas = sqliteTable(
  "tarefas",
  {
    id: text("id").primaryKey(),
    usuarioId: text("usuario_id").notNull().references(() => usuarios.id),
    texto: text("texto").notNull(),
    prazo: text("prazo"),
    feita: integer("feita", { mode: "boolean" }).notNull().default(false),
    feitaEm: text("feita_em"),
    ordem: integer("ordem").notNull(),
    criadaEm: text("criada_em").notNull(),
    atualizadaEm: text("atualizada_em").notNull(),
    apagadaEm: text("apagada_em"),
  },
  (t) => [index("tarefas_usuario_idx").on(t.usuarioId)],
);

export const dispositivos = sqliteTable(
  "dispositivos",
  {
    id: text("id").primaryKey(),
    usuarioId: text("usuario_id").notNull().references(() => usuarios.id),
    nome: text("nome").notNull().default("shrink"),
    hwId: text("hw_id").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    fw: text("fw"),
    ordemTelas: text("ordem_telas").notNull().default(sql`'["clima","ia","tarefas"]'`),
    intervaloSyncS: integer("intervalo_sync_s").notNull().default(300),
    intervaloClaudeS: integer("intervalo_claude_s").notNull().default(300),
    pareadoEm: text("pareado_em").notNull(),
    vistoEm: text("visto_em"),
    revogadoEm: text("revogado_em"),
  },
  (t) => [uniqueIndex("dispositivos_usuario_hw_idx").on(t.usuarioId, t.hwId)],
);

export const codigosPareamento = sqliteTable("codigos_pareamento", {
  id: text("id").primaryKey(),
  usuarioId: text("usuario_id").notNull().references(() => usuarios.id),
  codigoHash: text("codigo_hash").notNull().unique(),
  expiraEm: text("expira_em").notNull(),
  usadoEm: text("usado_em"),
  dispositivoId: text("dispositivo_id"),
});

export const dispositivoStatus = sqliteTable(
  "dispositivo_status",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    dispositivoId: text("dispositivo_id").notNull().references(() => dispositivos.id),
    recebidoEm: text("recebido_em").notNull(),
    json: text("json").notNull(),
  },
  (t) => [index("dispositivo_status_disp_idx").on(t.dispositivoId, t.id)],
);

export const provedoresUsuario = sqliteTable(
  "provedores_usuario",
  {
    usuarioId: text("usuario_id").notNull().references(() => usuarios.id),
    provedor: text("provedor").notNull(),
    habilitado: integer("habilitado", { mode: "boolean" }).notNull().default(true),
    ondeRoda: text("onde_roda").notNull().default("dispositivo"),
    /** Sempre NULL para `claude`: o backend nunca guarda o cookie. */
    credencialCifrada: blob("credencial_cifrada"),
    atualizadoEm: text("atualizado_em").notNull(),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.provedor] })],
);

export const usoSnapshots = sqliteTable(
  "uso_snapshots",
  {
    usuarioId: text("usuario_id").notNull().references(() => usuarios.id),
    provedor: text("provedor").notNull(),
    json: text("json").notNull(),
    recebidoEm: text("recebido_em").notNull(),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.provedor] })],
);
