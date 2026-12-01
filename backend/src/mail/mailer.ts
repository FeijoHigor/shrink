/** Envio do código de login. O Resend só é ligado se RESEND_API_KEY existir. */
export interface Mailer {
  enviarCodigoLogin(email: string, codigo: string): Promise<void>;
}

/** Dev: o código sai no log. Em produção sem Resend, só avisa para usar o CLI. */
export class MailerLog implements Mailer {
  constructor(private readonly mostrarCodigo: boolean) {}
  async enviarCodigoLogin(email: string, codigo: string) {
    if (this.mostrarCodigo) console.log(`[auth] código de login para ${email}: ${codigo}`);
    else console.log(`[auth] código de login gerado para ${email} (sem RESEND_API_KEY: use \`npm run cli -- login-code\`)`);
  }
}

export class MailerResend implements Mailer {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}
  async enviarCodigoLogin(email: string, codigo: string) {
    const r = await this.fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: this.from,
        to: [email],
        subject: `Seu código do shrink: ${codigo}`,
        text: `Código de acesso ao shrink: ${codigo}\n\nVale por 10 minutos. Se não foi você, ignore este e-mail.`,
      }),
    });
    if (!r.ok) console.error(`[auth] Resend respondeu ${r.status}`);
  }
}

/** Para os testes: guarda o último código por e-mail. */
export class MailerMemoria implements Mailer {
  readonly enviados = new Map<string, string>();
  async enviarCodigoLogin(email: string, codigo: string) {
    this.enviados.set(email, codigo);
  }
}
