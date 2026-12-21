import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { RIASEC_LABELS } from '@brujula/core';
import type { AssessmentResult, SessionUser } from '../../contracts';
import { createProfilePdf } from '../../lib/export-pdf';
import { getEnvConfig, isMailConfigured } from '../config/env';

export interface ResultMailInput {
  participant: SessionUser;
  result: AssessmentResult;
}

/**
 * Fuente del PDF. El proceso puede arrancar en apps/web (`npm start`) o en la raíz
 * del repo (`next start apps/web`, como en Railway): se prueban las dos rutas.
 */
export async function readPdfFont(): Promise<Buffer> {
  const candidates = [
    path.join(process.cwd(), 'public', 'fonts', 'figtree.ttf'),
    path.join(process.cwd(), 'apps', 'web', 'public', 'fonts', 'figtree.ttf'),
  ];
  for (const file of candidates) {
    if (await access(file).then(() => true, () => false)) return readFile(file);
  }
  throw new Error(`No se encontró la fuente del PDF (figtree.ttf) desde ${process.cwd()}.`);
}

export type MailDeliveryResult = { sent: true } | { sent: false; reason: 'not_configured' | 'failed' };

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

const SUBJECT = 'Tu perfil vocacional de Brújula';
/** Mismos colores que el dashboard (dashboard.css) y el PDF (export-pdf.ts). */
const C = { bg: '#0a0c0e', panel: '#12161a', fg: '#e8edf2', muted: '#a7b2ba', line: '#293139', lime: '#d3e750' };
const FONT = 'Figtree,Arial,Helvetica,sans-serif';

/** Barra 0–100 con celdas de color: se ve igual aunque el cliente bloquee imágenes. */
function bar(value: number): string {
  const cell = (width: number, color: string) =>
    width > 0 ? `<td width="${width}%" height="5" bgcolor="${color}" style="width:${width}%;height:5px;line-height:5px;font-size:0;background-color:${color}">&nbsp;</td>` : '';
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="table-layout:fixed"><tr>${cell(value, C.lime)}${cell(100 - value, C.line)}</tr></table>`;
}

/** Fila con un panel (título, nota a la derecha y contenido) y separación inferior. */
const panel = (title: string, aside: string, content: string) =>
  `<tr><td bgcolor="${C.panel}" style="background-color:${C.panel};border:1px solid ${C.line};border-radius:14px;padding:20px 22px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
<td style="padding-bottom:6px;font-size:17px;line-height:24px;color:${C.fg}">${title}</td>
<td align="right" style="padding-bottom:6px;font-size:12px;color:${C.muted}">${aside}</td></tr></table>
${content}</td></tr><tr><td height="16" style="height:16px;line-height:16px;font-size:0">&nbsp;</td></tr>`;

/** Asunto, texto y HTML del correo. El nombre lo escribe el participante: se escapa. */
export function buildResultMail({ participant, result }: ResultMailInput) {
  const interests = result.profile.ranked.slice(0, 3).map(([k]) => RIASEC_LABELS[k]).join(' · ');
  const note = 'Es una orientación para explorar, no una decisión: conversa tus resultados con un orientador.';
  const text = [
    `Hola, ${participant.name}:`,
    '',
    'Este es el resultado de tu test en Brújula. Adjuntamos tu perfil completo en PDF.',
    '',
    `Tus intereses principales: ${interests} (${result.profile.code})`,
    '',
    'Tus mejores opciones:',
    ...result.careers.map((c, i) => `${i + 1}. ${c.name} (${c.matchScore} % de afinidad)`),
    '',
    note,
    '',
    'Recibes este correo porque se hizo el test de Brújula con esta dirección. Si no fuiste tú, ignóralo.',
  ].join('\n');

  // HTML para clientes de correo: tablas y estilos en línea (Outlook no admite flex ni hojas de estilo).
  const bars = result.profile.ranked
    .map(
      ([k, v], i) => `<tr><td style="padding:${i ? 14 : 0}px 0 6px;font-size:14px;color:${C.fg}">${RIASEC_LABELS[k]}</td>
<td align="right" style="padding:${i ? 14 : 0}px 0 6px;font-size:14px;color:${C.muted}">${v}</td></tr>
<tr><td colspan="2">${bar(v)}</td></tr>`
    )
    .join('');
  const careers = result.careers
    .map((c, i) => {
      const line = i ? `border-top:1px solid ${C.line};` : '';
      return `<tr><td width="36" valign="top" style="${line}padding:15px 0;font-size:13px;line-height:22px;color:${C.lime}">0${i + 1}</td>
<td valign="top" style="${line}padding:15px 12px 15px 0"><div style="font-size:16px;line-height:22px;color:${C.fg}">${escapeHtml(c.name)}</div>
<div style="font-size:12px;line-height:18px;color:${C.muted}">${escapeHtml(c.family.name)}</div></td>
<td width="64" align="right" valign="top" style="${line}padding:15px 0"><div style="font-size:18px;line-height:22px;font-weight:bold;white-space:nowrap;color:${C.lime}">${c.matchScore} %</div></td></tr>`;
    })
    .join('');
  const name = escapeHtml(participant.name);
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${SUBJECT}</title>
<!--[if mso]><style>table,td,div,h1{font-family:Arial,sans-serif}</style><![endif]--></head>
<body style="margin:0;padding:0;background-color:${C.bg};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;color:${C.bg}">Tus intereses principales: ${interests}. Tu perfil completo va adjunto en PDF.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${C.bg}" style="background-color:${C.bg};font-family:${FONT}">
<tr><td align="center" style="padding:28px 16px 36px">
<!--[if mso]><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;text-align:left">
<tr><td style="padding-bottom:18px;border-bottom:1px solid ${C.line}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
<td style="font-size:26px;line-height:32px;letter-spacing:-1px;color:${C.fg}">brújula<span style="color:${C.lime}">.</span></td>
<td align="right" style="font-size:12px;color:${C.muted}">Tu futuro, tu camino</td></tr></table></td></tr>
<tr><td style="padding:32px 0 26px">
<div style="font-size:11px;line-height:16px;letter-spacing:1.5px;color:${C.lime}">TU PUNTO DE PARTIDA</div>
<h1 style="margin:10px 0 12px;font-size:30px;line-height:36px;font-weight:normal;letter-spacing:-.8px;color:${C.fg};word-break:break-word">${name}, tu rumbo toma forma.</h1>
<div style="font-size:15px;line-height:24px;color:${C.muted}">Tus intereses abren caminos. Este es el resultado de tu test: explora las opciones que más llaman tu atención.</div></td></tr>
${panel(
  `Tus ${result.careers.length} mejores opciones`,
  'Afinidad',
  `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${careers}</table>`
)}
${panel(
  'Lo que te mueve',
  `RIASEC · <strong style="font-size:13px;color:${C.lime}">${result.profile.code}</strong>`,
  `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:12px">${bars}</table>`
)}
<tr><td bgcolor="${C.lime}" style="background-color:${C.lime};border-radius:14px;padding:18px 22px;color:${C.bg}">
<div style="font-size:16px;line-height:22px;font-weight:bold">Tu perfil completo va adjunto en PDF</div>
<div style="font-size:13px;line-height:20px">Incluye una página por carrera con ingresos de referencia, desempleo y universidades.</div></td></tr>
<tr><td style="padding:24px 0 0;font-size:13px;line-height:21px;color:${C.muted}">${note}</td></tr>
<tr><td style="padding:20px 0 0"><div style="border-top:1px solid ${C.line};padding-top:16px;font-size:11px;line-height:18px;color:${C.muted}">Recibes este correo porque se hizo el test de Brújula con esta dirección. Si no fuiste tú, ignóralo.</div></td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;

  return { subject: SUBJECT, text, html };
}

/**
 * Envía el perfil con el PDF adjunto al correo de la cuenta.
 * Nunca lanza: un fallo de correo no debe hacer fallar un test ya guardado.
 */
const PDF_NAME = 'brujula-mi-perfil-y-carreras.pdf';
const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

type OutgoingMail = ReturnType<typeof buildResultMail> & { to: string; pdf: Uint8Array };

/** «Brújula <orientacion@x.ec>» → { name: 'Brújula', email: 'orientacion@x.ec' }. */
export function parseMailFrom(from: string): { name?: string; email: string } {
  const match = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (!match) return { email: from.trim() };
  return match[1].trim() ? { name: match[1].trim(), email: match[2].trim() } : { email: match[2].trim() };
}

/** Error de envío con un código corto para el log (sin datos del participante). */
class MailSendError extends Error {
  constructor(readonly code: string, readonly responseCode?: number) {
    super(code);
    this.name = 'MailSendError';
  }
}

/** Envío por la API HTTPS de Brevo (puerto 443: funciona en cualquier plan de Railway). */
async function sendWithBrevo(apiKey: string, from: string, mail: OutgoingMail): Promise<void> {
  let response: Response;
  try {
    response = await fetch(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': apiKey, accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({
        sender: parseMailFrom(from),
        to: [{ email: mail.to }],
        subject: mail.subject,
        htmlContent: mail.html,
        textContent: mail.text,
        attachment: [{ name: PDF_NAME, content: Buffer.from(mail.pdf).toString('base64') }],
      }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new MailSendError(error instanceof Error && error.name === 'TimeoutError' ? 'BREVO_TIMEOUT' : 'BREVO_NETWORK');
  }
  if (!response.ok) {
    // Brevo responde { code, message }: el código basta para saber qué pasó (clave inválida, remitente sin verificar…).
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    console.error('Brevo rechazó el envío:', response.status, body?.code ?? '', body?.message ?? '');
    throw new MailSendError('BREVO_REJECTED', response.status);
  }
}

/** Envío por SMTP (desarrollo local o planes que permiten SMTP saliente). */
async function sendWithSmtp(env: ReturnType<typeof getEnvConfig>, mail: OutgoingMail): Promise<void> {
  const host = env.smtpHost!;
  const secure = env.smtpPort === 465;
  const transport = nodemailer.createTransport({
    host,
    port: env.smtpPort,
    secure,
    // Fuera de la propia máquina, nunca se envía la contraseña sin cifrar.
    requireTLS: !secure && !['localhost', '127.0.0.1'].includes(host),
    auth: { user: env.smtpUser!, pass: env.smtpPass! },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 15_000,
  });
  await transport.sendMail({
    from: env.mailFrom!,
    to: { name: '', address: mail.to },
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    attachments: [{ filename: PDF_NAME, content: Buffer.from(mail.pdf), contentType: 'application/pdf' }],
  });
}

/**
 * Envía el perfil con el PDF adjunto al correo de la cuenta. Usa la API de Brevo
 * si BREVO_API_KEY está configurada y, si no, SMTP.
 * Nunca lanza: un fallo de correo no debe hacer fallar un test ya guardado.
 */
export async function sendAssessmentResultMail(input: ResultMailInput): Promise<MailDeliveryResult> {
  if (!isMailConfigured()) return { sent: false, reason: 'not_configured' };
  const env = getEnvConfig();
  try {
    const font = await readPdfFont();
    const pdf = await createProfilePdf({ ...input.result, participant: input.participant }, input.result.careers, new Uint8Array(font));
    const mail: OutgoingMail = { ...buildResultMail(input), to: input.participant.email, pdf };
    if (env.brevoApiKey) await sendWithBrevo(env.brevoApiKey, env.mailFrom!, mail);
    else await sendWithSmtp(env, mail);
    return { sent: true };
  } catch (error) {
    // Sin el objeto completo: puede incluir la dirección del participante.
    const { code, responseCode } = error as { code?: string; responseCode?: number };
    console.error('Correo de resultados no enviado:', code ?? (error as Error).name, responseCode ?? '', code ? '' : (error as Error).message);
    return { sent: false, reason: 'failed' };
  }
}
