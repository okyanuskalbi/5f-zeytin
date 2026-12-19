// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bindTestD1, createTestD1 } from "../helpers/d1-sqlite";
import { POST as postContact } from "@/app/api/contact/route";
import { buildLeadAck } from "@/lib/mail/lead-ack";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", async importOriginal => {
  const original = await importOriginal<typeof import("@/lib/auth/server")>();
  return { ...original, assertRequestOrigin: () => {} };
});
const mocks = vi.hoisted(() => ({ send: vi.fn(), close: vi.fn(), connect: vi.fn() }));
vi.mock("worker-mailer", () => ({ WorkerMailer: { connect: mocks.connect } }));

const env = { SMTP_HOST: "mail.example.test", SMTP_PORT: "465", SMTP_SECURE: "true", SMTP_USER: "afina@example.test", SMTP_PASSWORD: "secret-pass", MAIL_FROM: "AFİNA ZEYTİN <afina@example.test>", LEAD_NOTIFY_TO: "owner@example.test" };
const origin = "https://shop.example.test";
const lead = { name: "Kötü <b>Ad</b>", email: "ali@example.test", phone: "+90 555 000 00 00", message: "spam bağlantısı https://evil.test", source: "bayilik" };
const post = (body: unknown) => postContact(new Request(`${origin}/api/contact`, { method: "POST", headers: { origin, "content-type": "application/json", "cf-connecting-ip": "203.0.113.31" }, body: JSON.stringify(body) }));
const recipients = () => mocks.send.mock.calls.map(call => call[0].to.email).sort();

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

describe("formu dolduran kişiye onay e-postası", () => {
  it("carries no visitor text", () => {
    const mail = buildLeadAck();
    expect(`${mail.subject}${mail.text}${mail.html}`).not.toMatch(/evil\.test|Kötü/);
  });

  it("sends once per address per day, while the owner is always told", async () => {
    expect((await post(lead)).status).toBe(201);
    await vi.waitFor(() => expect(recipients()).toEqual(["ali@example.test", "owner@example.test"]));
    const ack = mocks.send.mock.calls.map(call => call[0]).find(sent => sent.to.email === "ali@example.test");
    expect(ack.text).not.toContain("evil.test");
    mocks.send.mockClear();
    expect((await post({ ...lead, email: "ALI@example.test" })).status).toBe(201);
    await vi.waitFor(() => expect(mocks.send).toHaveBeenCalled());
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(recipients()).toEqual(["owner@example.test"]);
  });

  it("sends nothing to the visitor without an e-mail", async () => {
    expect((await post({ ...lead, email: "" , source: "teklif" })).status).toBe(201);
    await vi.waitFor(() => expect(mocks.send).toHaveBeenCalled());
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(recipients()).toEqual(["owner@example.test"]);
  });
});
