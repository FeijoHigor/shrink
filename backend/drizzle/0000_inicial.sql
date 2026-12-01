CREATE TABLE `codigos_login` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_email` text NOT NULL,
	`codigo_hash` text NOT NULL,
	`expira_em` text NOT NULL,
	`tentativas` integer DEFAULT 0 NOT NULL,
	`usado_em` text
);
--> statement-breakpoint
CREATE INDEX `codigos_login_email_idx` ON `codigos_login` (`usuario_email`);--> statement-breakpoint
CREATE TABLE `codigos_pareamento` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`codigo_hash` text NOT NULL,
	`expira_em` text NOT NULL,
	`usado_em` text,
	`dispositivo_id` text,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `codigos_pareamento_codigo_hash_unique` ON `codigos_pareamento` (`codigo_hash`);--> statement-breakpoint
CREATE TABLE `configuracoes` (
	`usuario_id` text PRIMARY KEY NOT NULL,
	`local_nome` text,
	`lat` real,
	`lon` real,
	`tz_nome` text,
	`unidades` text DEFAULT 'metrico' NOT NULL,
	`atualizado_em` text NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `dispositivo_status` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`dispositivo_id` text NOT NULL,
	`recebido_em` text NOT NULL,
	`json` text NOT NULL,
	FOREIGN KEY (`dispositivo_id`) REFERENCES `dispositivos`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `dispositivo_status_disp_idx` ON `dispositivo_status` (`dispositivo_id`,`id`);--> statement-breakpoint
CREATE TABLE `dispositivos` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`nome` text DEFAULT 'shrink' NOT NULL,
	`hw_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`fw` text,
	`ordem_telas` text DEFAULT '["clima","ia","tarefas"]' NOT NULL,
	`intervalo_sync_s` integer DEFAULT 300 NOT NULL,
	`intervalo_claude_s` integer DEFAULT 300 NOT NULL,
	`pareado_em` text NOT NULL,
	`visto_em` text,
	`revogado_em` text,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dispositivos_token_hash_unique` ON `dispositivos` (`token_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `dispositivos_usuario_hw_idx` ON `dispositivos` (`usuario_id`,`hw_id`);--> statement-breakpoint
CREATE TABLE `provedores_usuario` (
	`usuario_id` text NOT NULL,
	`provedor` text NOT NULL,
	`habilitado` integer DEFAULT true NOT NULL,
	`onde_roda` text DEFAULT 'dispositivo' NOT NULL,
	`credencial_cifrada` blob,
	`atualizado_em` text NOT NULL,
	PRIMARY KEY(`usuario_id`, `provedor`),
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sessoes_app` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`refresh_hash` text NOT NULL,
	`criada_em` text NOT NULL,
	`expira_em` text NOT NULL,
	`revogada_em` text,
	`substituida_por` text,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessoes_app_refresh_hash_unique` ON `sessoes_app` (`refresh_hash`);--> statement-breakpoint
CREATE INDEX `sessoes_app_usuario_idx` ON `sessoes_app` (`usuario_id`);--> statement-breakpoint
CREATE TABLE `tarefas` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`texto` text NOT NULL,
	`prazo` text,
	`feita` integer DEFAULT false NOT NULL,
	`feita_em` text,
	`ordem` integer NOT NULL,
	`criada_em` text NOT NULL,
	`atualizada_em` text NOT NULL,
	`apagada_em` text,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `tarefas_usuario_idx` ON `tarefas` (`usuario_id`);--> statement-breakpoint
CREATE TABLE `uso_snapshots` (
	`usuario_id` text NOT NULL,
	`provedor` text NOT NULL,
	`json` text NOT NULL,
	`recebido_em` text NOT NULL,
	PRIMARY KEY(`usuario_id`, `provedor`),
	FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `usuarios` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`criado_em` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usuarios_email_unique` ON `usuarios` (`email`);