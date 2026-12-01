import { describe, expect, it } from "vitest";
import { lerEnv } from "../src/env.ts";

describe("env", () => {
  it("variáveis vazias do .env contam como ausentes", () => {
    const e = lerEnv({ NODE_ENV: "test", JWT_SECRET: "", RESEND_API_KEY: "", BACKUP_DIR: "", ALLOWED_EMAILS: "A@x.com, b@x.com ," });
    expect(e.resendApiKey).toBeUndefined();
    expect(e.pastaBackup).toBeUndefined();
    expect([...e.emailsPermitidos]).toEqual(["a@x.com", "b@x.com"]);
  });
  it("produção exige JWT_SECRET, mesmo vazio", () => {
    expect(() => lerEnv({ NODE_ENV: "production", JWT_SECRET: "" })).toThrow(/JWT_SECRET/);
    expect(() => lerEnv({ NODE_ENV: "production", JWT_SECRET: "curto" })).toThrow();
    expect(lerEnv({ NODE_ENV: "production", JWT_SECRET: "x".repeat(32) }).producao).toBe(true);
  });
});
