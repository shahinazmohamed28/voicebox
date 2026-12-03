const config = require('../config');
const logger = require('../logger');

/**
 * Transactional email, provider-agnostic.
 *
 * Order of preference, first configured wins:
 *   1. RESEND_API_KEY  → https://api.resend.com/emails
 *   2. BREVO_API_KEY   → https://api.brevo.com/v3/smtp/email
 *   3. SMTP_*          → classic SMTP through nodemailer
 *   4. nothing set     → log the message (development fallback, link included)
 *
 * Swapping provider is one environment variable, never a code change.
 */

const FROM = process.env.EMAIL_FROM || config.smtp.from;

async function postJson(url, headers, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${url} responded ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json().catch(() => ({}));
}

async function sendWithResend({ to, subject, text, html }) {
  await postJson(
    'https://api.resend.com/emails',
    { authorization: `Bearer ${process.env.RESEND_API_KEY}` },
    { from: FROM, to: [to], subject, text, html }
  );
  return 'resend';
}

async function sendWithBrevo({ to, subject, text, html }) {
  const senderEmail = (FROM.match(/<([^>]+)>/) || [, FROM])[1];
  await postJson(
    'https://api.brevo.com/v3/smtp/email',
    { 'api-key': process.env.BREVO_API_KEY },
    {
      sender: { email: senderEmail, name: 'VoiceBox' },
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }
  );
  return 'brevo';
}

async function sendWithSmtp({ to, subject, text, html }) {
  const nodemailer = require('nodemailer'); // lazy: only loaded when used
  const transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
  await transport.sendMail({ from: FROM, to, subject, text, html });
  return 'smtp';
}

function activeProvider() {
  if (process.env.RESEND_API_KEY) return 'resend';
  if (process.env.BREVO_API_KEY) return 'brevo';
  if (config.smtp.host) return 'smtp';
  return 'console';
}

/**
 * Send one email. Never throws: a mail outage must not fail a signup.
 * @returns {Promise<{delivered: boolean, provider: string, error?: string}>}
 */
async function sendEmail(message) {
  const provider = activeProvider();
  if (provider === 'console') {
    logger.info({ to: message.to, subject: message.subject, text: message.text }, 'email (no provider configured)');
    return { delivered: false, provider };
  }
  try {
    const used =
      provider === 'resend' ? await sendWithResend(message)
        : provider === 'brevo' ? await sendWithBrevo(message)
          : await sendWithSmtp(message);
    logger.info({ to: message.to, provider: used, subject: message.subject }, 'email sent');
    return { delivered: true, provider: used };
  } catch (err) {
    logger.error({ err, to: message.to, provider }, 'email failed');
    return { delivered: false, provider, error: err.message };
  }
}

module.exports = { sendEmail, activeProvider };
