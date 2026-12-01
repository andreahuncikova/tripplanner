// Sends the e-mails of the app: the link that confirms a new e-mail address and the "Forgot password?" link (routes/auth.ts).
// Render's free plan blocks the SMTP ports, so the e-mails go to Brevo (brevo.com) over HTTPS instead. Its free plan sends
// 300 e-mails a day, and the sender can be an address that was only verified in Brevo, here the Gmail address of the app,
// so no domain of our own is needed. (We first used Resend, which without a domain only delivers to its account's e-mail.)
// BREVO_API_KEY is set in server/.env locally and in Render's Environment, never in the code.
// MAIL_FROM is the sender, e.g. "TripPlanner <team.tripplanner@gmail.com>", and must be a sender verified in Brevo.
// Without a key (while developing) the e-mail is written to the server's log instead, so the link can still be opened.

const BREVO_API = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 10_000;

export interface Mail {
  to: string
  subject: string
  text: string
  // A button in the HTML version of the e-mail; the text version has the plain link instead
  button?: { label: string; url: string }
}

export const mailEnabled = () => !!process.env.BREVO_API_KEY;

// Names and addresses go into HTML, so <, > and & must not be read as markup
const escape = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

// The same text as the plain version, as paragraphs, and the button in the app's colours
export function mailHtml(mail: Mail): string {
  const paragraphs = mail.text.split('\n\n').map(p => `<p style="margin:0 0 16px">${escape(p).replace(/\n/g, '<br>')}</p>`).join('');
  const button = mail.button
    ? `<p style="margin:24px 0"><a href="${escape(mail.button.url)}" style="display:inline-block;background:#232830;color:#ffffff;`
      + `text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">${escape(mail.button.label)}</a></p>`
    : '';
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#232830;max-width:520px">`
    + `<p style="margin:0 0 24px;font-size:20px;font-weight:bold">TripPlanner</p>${paragraphs}${button}</div>`;
}

// "TripPlanner <tripplanner.app@gmail.com>" → the name and the address, as Brevo wants them
export function parseSender(from: string): { name?: string; email: string } {
  const m = /^\s*(.*?)\s*<([^<>\s]+@[^<>\s]+)>\s*$/.exec(from);
  if (m) return m[1] ? { name: m[1].replace(/^"|"$/g, ''), email: m[2] } : { email: m[2] };
  return { email: from.trim() };
}

// Throws when the e-mail could not be sent, so the caller can tell the user instead of waiting for nothing
export async function sendMail(mail: Mail): Promise<void> {
  const text = mail.button ? `${mail.text}\n\n${mail.button.label}: ${mail.button.url}` : mail.text;
  const key = process.env.BREVO_API_KEY;
  if (!key) {
    console.log(`[mail] no BREVO_API_KEY, so not sent. To ${mail.to}: ${mail.subject}\n${text}`);
    return;
  }
  const from = process.env.MAIL_FROM;
  // Brevo only sends from an address verified in the Brevo account, so there is no default to fall back to
  if (!from) throw new Error('Brevo needs MAIL_FROM, a sender verified in Brevo');
  const res = await fetch(BREVO_API, {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: parseSender(from), to: [{ email: mail.to }], subject: mail.subject, textContent: text, htmlContent: mailHtml(mail) }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Brevo explains the problem in the answer, e.g. that the sender is not verified
  if (!res.ok) throw new Error(`Brevo ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
}
