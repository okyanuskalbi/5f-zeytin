import "server-only";
import { query } from "@/lib/db";
import { getMailConfig, runInBackground, sendMail } from "./send";
import { renderEmail } from "./template";
import type { LeadInput } from "@/lib/contracts/admin-panel";

const siteUrl = "https://afinazeytin.com";
const lead = "AFİNA ZEYTİN sitesindeki formunuz bize ulaştı. En kısa sürede size dönüş yapacağız.";
/** Kötüye kullanıma karşı günlük toplam üst sınır (gönderim itibarı ve kotası korunur). */
const dailyLimit = 100;
const note = "Bu formu siz doldurmadıysanız bu e-postayı dikkate almayın.";

/** Formu dolduran kişiye gider. Ziyaretçiden gelen hiçbir metin içermez: form, başkasına ileti yollamak için kullanılamaz. */
export function buildLeadAck(): { subject: string; text: string; html: string } {
  const text = `${lead}\n\n${note}\n\nAFİNA ZEYTİN\n${siteUrl}`;
  const html = renderEmail({ title: "Mesajınız ulaştı", lead, action: { label: "Siteye dön", url: siteUrl }, note });
  return { subject: "Mesajınız bize ulaştı", text, html };
}

/** Kayıt yazıldıktan sonra çağrılır. Aynı adrese 24 saatte yalnız bir kez gider; kayıt akışını asla bekletmez. */
export function notifyLeadSender(input: LeadInput): void {
  const to = input.email;
  if (!to || !getMailConfig()) return;
  runInBackground("lead_ack", async () => {
    const { rows } = await query<{ total: number; mine: number }>(
      `select count(email) as total, coalesce(sum(lower(email) = lower($1)), 0) as mine from leads where created_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day')`,
      [to],
    );
    if (Number(rows[0]?.mine ?? 0) > 1 || Number(rows[0]?.total ?? 0) > dailyLimit) return;
    await sendMail({ to, ...buildLeadAck() });
  });
}
