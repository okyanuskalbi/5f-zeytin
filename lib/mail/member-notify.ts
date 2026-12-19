import "server-only";
import { cleanHeader, getMailConfig, runInBackground, sendMail } from "./send";
import { renderEmail } from "./template";

const panelUrl = "https://afinazeytin.com/panel/musteriler";
const intro = "AFİNA ZEYTİN sitesine yeni bir üye kaydoldu.";

export type NewMember = { name: string; email: string; marketing: boolean };

export function buildMemberNotification(member: NewMember): { subject: string; text: string; html: string } {
  const name = cleanHeader(member.name ?? "", 200) || "Belirtilmedi";
  const details: [string, string][] = [
    ["Ad", name], ["E-posta", cleanHeader(member.email, 254)],
    ["Kampanya izni", member.marketing ? "Evet" : "Hayır"],
  ];
  const text = [
    intro, "", ...details.map(([label, value]) => `${label}: ${value}`),
    "", `Üyeyi panelden görebilirsiniz: ${panelUrl}`,
  ].join("\n");
  const html = renderEmail({ title: "Yeni üye", lead: intro, details, action: { label: "Panelde gör", url: panelUrl } });
  return { subject: `Yeni üye: ${cleanHeader(name, 60)}`, text, html };
}

/** Yeni üyelik bildirimi. Alıcı yalnız LEAD_NOTIFY_TO'dur; ayar yoksa hiçbir şey yapılmaz. Kayıt akışını asla bekletmez. */
export function notifyNewMember(member: NewMember): void {
  const config = getMailConfig();
  if (!config?.leadNotifyTo) return;
  const to = config.leadNotifyTo;
  // İleti arka planda hazırlanır: hazırlama hatası da kayıt akışına sıçramaz.
  runInBackground("member_notify", async () => sendMail({ to, ...buildMemberNotification(member), replyTo: member.email }));
}
