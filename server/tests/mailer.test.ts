import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mailHtml, parseSender, sendMail } from '../src/mailer';

const mail = {
  to: 'mia@example.com',
  subject: 'Confirm your new e-mail for TripPlanner',
  text: 'Hi Mia <3,\n\nopen the link.',
  button: { label: 'Confirm my new e-mail', url: 'https://tripplanner.app/confirm-email?token=abc' },
};

describe('sending e-mails with Brevo', () => {
  beforeEach(() => {
    vi.stubEnv('BREVO_API_KEY', 'xkeysib-test');
    vi.stubEnv('MAIL_FROM', 'TripPlanner <tripplanner.app@gmail.com>');
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('sends the e-mail with the key, the verified sender, the text with the link and the HTML version', async () => {
    const fetch = vi.fn(async () => new Response('{"messageId":"<1@smtp-relay>"}', { status: 201 }));
    vi.stubGlobal('fetch', fetch);
    await sendMail(mail);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init.headers as Record<string, string>)['api-key']).toBe('xkeysib-test');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ sender: { name: 'TripPlanner', email: 'tripplanner.app@gmail.com' }, to: [{ email: 'mia@example.com' }], subject: mail.subject });
    expect(body.textContent).toContain('Confirm my new e-mail: https://tripplanner.app/confirm-email?token=abc');
    expect(body.htmlContent).toContain('href="https://tripplanner.app/confirm-email?token=abc"');
  });

  it('throws when Brevo refuses the e-mail or no sender is set, so the user can be told', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"code":"unauthorized"}', { status: 401 })));
    await expect(sendMail(mail)).rejects.toThrow(/Brevo 401/);
    vi.stubEnv('MAIL_FROM', '');
    await expect(sendMail(mail)).rejects.toThrow(/MAIL_FROM/);
  });

  it('only writes the e-mail to the log without a key', async () => {
    vi.stubEnv('BREVO_API_KEY', '');
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await sendMail(mail);
    expect(fetch).not.toHaveBeenCalled();
    expect(log.mock.calls[0][0]).toContain('mia@example.com');
  });

  it('escapes names in the HTML, so they cannot add markup', () => {
    expect(mailHtml(mail)).toContain('Hi Mia &lt;3,');
    expect(mailHtml(mail)).not.toContain('<3');
  });

  it('reads the name and the address of the sender', () => {
    expect(parseSender('TripPlanner <tripplanner.app@gmail.com>')).toEqual({ name: 'TripPlanner', email: 'tripplanner.app@gmail.com' });
    expect(parseSender('tripplanner.app@gmail.com')).toEqual({ email: 'tripplanner.app@gmail.com' });
  });
});
