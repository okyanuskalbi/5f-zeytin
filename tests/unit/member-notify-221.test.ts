// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bindTestD1, createTestD1 } from "../helpers/d1-sqlite";
import { buildMemberNotification, notifyNewMember } from "@/lib/mail/member-notify";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ send: vi.fn(), close: vi.fn(), connect: vi.fn() }));
vi.mock("worker-mailer", () => ({ WorkerMailer: { connect: mocks.connect } }));

const origin = "https://afinazeytin.com";
const env = { APP_ENV: "test", BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: "local-member-test-secret-at-least-32-characters", AUTH_REQUIRE_EMAIL_VERIFICATION: "false", SMTP_HOST: "mail.example.test", SMTP_PORT: "465", SMTP_SECURE: "true", SMTP_USER: "afina@example.test", SMTP_PASSWORD: "secret-pass", MAIL_FROM: "AFİNA ZEYTİN <afina@example.test>", LEAD_NOTIFY_TO: "owner@example.test" };

beforeEach(() => {
  vi.clearAllMocks();
  bindTestD1(createTestD1(), {});
  (globalThis as Record<symbol, { ctx: { waitUntil: unknown } }>)[Symbol.for("__cloudflare-context__")].ctx.waitUntil = vi.fn();
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  mocks.connect.mockResolvedValue({ send: mocks.send, close: mocks.close });
  mocks.send.mockResolvedValue(undefined);
  mocks.close.mockResolvedValue(undefined);
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("yeni üye bildirimi", () => {
  it("builds subject, details and escapes visitor text in HTML", () => {
    const mail = buildMemberNotification({ name: "<b>Ali</b>\r\nBcc: x@example.test", email: "ali@example.test", marketing: true });
    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.text).toContain("Kampanya izni: Evet");
    expect(mail.html).not.toContain("<b>Ali</b>");
    expect(mail.html).toContain("/panel/musteriler");
  });

  it("never throws into the sign-up flow and names a nameless member", () => {
    expect(() => notifyNewMember({ name: undefined as unknown as string, email: undefined as unknown as string, marketing: false })).not.toThrow();
    expect(buildMemberNotification({ name: "", email: "a@example.test", marketing: false }).subject).toBe("Yeni üye: Belirtilmedi");
  });

  it("sends one notification to the owner when a visitor signs up", async () => {
    const auth = (await import("@/lib/auth/better-auth")).getAuth();
    const response = await auth.handler(new Request(`${origin}/api/auth/sign-up/email`, {
      method: "POST", headers: { origin, "content-type": "application/json", "cf-connecting-ip": "203.0.113.21" },
      body: JSON.stringify({ name: "Ali Veli", email: "ali@example.test", password: "UyeDeneme123!", marketing: false, privacy: true, consent: true }),
    }));
    expect(response.status, await response.clone().text()).toBe(200);
    await vi.waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1));
    const sent = mocks.send.mock.calls[0][0];
    expect(sent.to).toEqual({ email: "owner@example.test" });
    expect(sent.subject).toBe("Yeni üye: Ali Veli");
    expect(sent.text).toContain("Kampanya izni: Hayır");
  });
});
