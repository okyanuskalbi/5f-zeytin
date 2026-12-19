// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getMailConfig, sendMail } from "@/lib/mail/send";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ send: vi.fn(), env: {} as Record<string, unknown> }));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env: mocks.env, ctx: { waitUntil: () => {} } }) }));

beforeEach(() => {
  mocks.send.mockReset().mockResolvedValue({ messageId: "x" });
  mocks.env = { EMAIL: { send: mocks.send }, MAIL_FROM: "AFİNA ZEYTİN <info@afinazeytin.com>", MAIL_REPLY_TO: "owner@example.test" };
  vi.stubEnv("SMTP_PASSWORD", "");
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("Cloudflare gönderim bağlaması", () => {
  it("needs no SMTP password and sends from the brand address with the default reply address", async () => {
    expect(getMailConfig()).not.toBeNull();
    await sendMail({ to: "a@example.test", subject: "Konu\r\nBcc: e@example.test", text: "merhaba", html: "<p>merhaba</p>" });
    expect(mocks.send).toHaveBeenCalledExactlyOnceWith({
      from: { name: "AFİNA ZEYTİN", email: "info@afinazeytin.com" }, to: "a@example.test", replyTo: "owner@example.test",
      subject: "Konu Bcc: e@example.test", text: "merhaba", html: "<p>merhaba</p>",
    });
  });

  it("keeps the visitor's reply address and still rejects injected recipients", async () => {
    await sendMail({ to: "a@example.test", subject: "x", text: "y", replyTo: "ali@example.test" });
    expect(mocks.send.mock.calls[0][0].replyTo).toBe("ali@example.test");
    await expect(sendMail({ to: "a@example.test, b@example.test", subject: "x", text: "y" })).rejects.toThrow("mail_invalid_recipient");
    expect(mocks.send).toHaveBeenCalledOnce();
  });
});
