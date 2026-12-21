import { createServer, type Server } from 'node:net';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { profileFromScores } from '@brujula/core';
import type { AssessmentRecord, UserRecord } from '../../db';

const db = vi.hoisted(() => ({ findByUserId: vi.fn(), markEmailSent: vi.fn() }));
const auth = vi.hoisted(() => ({ requireCurrentUser: vi.fn() }));
vi.mock('../../db', () => ({ getAssessmentRepository: () => db }));
vi.mock('./auth.service', () => ({
  requireCurrentUser: auth.requireCurrentUser,
  toSessionUser: (u: UserRecord) => ({ name: u.fullName, email: u.email, academicStage: u.academicStage, province: u.province, canton: u.canton }),
}));
vi.mock('./questionnaire.service', () => ({ getActiveInstrument: vi.fn() }));

import { emailMyAssessment } from './assessment.service';
import { recommendCareersForProfile } from './career.service';
import { buildResultMail, parseMailFrom, sendAssessmentResultMail } from './mail.service';

const riasec = { R: 10, I: 95, A: 20, S: 85, E: 30, C: 40 };
const user = { id: 'u1', email: 'ana@colegio.ec', fullName: 'Ana <b>', academicStage: 'Bachillerato', province: '', canton: '' } as UserRecord;
const participant = { name: user.fullName, email: user.email, academicStage: user.academicStage, province: '', canton: '' };
const careers = recommendCareersForProfile({ signals: { riasec } });
const result = {
  assessmentId: 'a1',
  profile: profileFromScores(riasec),
  recommendedCareers: careers.map((c) => c.slug),
  careers,
  completedAt: '2026-12-12T10:00:00Z',
};
const record = (emailSentAt: string | null) =>
  ({ id: 'a1', scores: riasec, recommendedCareers: result.recommendedCareers, completedAt: result.completedAt, province: '', canton: '', emailSentAt }) as AssessmentRecord;

/** Servidor SMTP mínimo: acepta AUTH PLAIN y guarda destinatarios y mensaje. */
let server: Server;
let recipients: string[];
let message: string;
let rejectRecipient: boolean;

beforeEach(async () => {
  recipients = [];
  message = '';
  rejectRecipient = false;
  server = createServer((socket) => {
    let buffer = '';
    let inData = false;
    socket.on('error', () => {});
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk.toString('latin1');
      for (;;) {
        const end = buffer.indexOf(inData ? '\r\n.\r\n' : '\r\n');
        if (end < 0) return;
        const part = buffer.slice(0, end);
        buffer = buffer.slice(end + (inData ? 5 : 2));
        if (inData) {
          message = part;
          inData = false;
          socket.write('250 ok\r\n');
        } else if (/^EHLO/i.test(part)) socket.write('250-test\r\n250 AUTH PLAIN\r\n');
        else if (/^AUTH/i.test(part)) socket.write('235 ok\r\n');
        else if (/^RCPT/i.test(part)) {
          recipients.push(part);
          socket.write(rejectRecipient ? '550 no\r\n' : '250 ok\r\n');
        } else if (/^DATA/i.test(part)) {
          inData = true;
          socket.write('354 go\r\n');
        } else if (/^QUIT/i.test(part)) socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  vi.stubEnv('SMTP_HOST', '127.0.0.1');
  vi.stubEnv('SMTP_PORT', String((server.address() as AddressInfo).port));
  vi.stubEnv('SMTP_USER', 'user');
  vi.stubEnv('SMTP_PASS', 'pass');
  vi.stubEnv('MAIL_FROM', 'Brújula <no-reply@brujula.test>');
  vi.spyOn(process, 'cwd').mockReturnValue(fileURLToPath(new URL('../..', import.meta.url)));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  auth.requireCurrentUser.mockResolvedValue(user);
  db.findByUserId.mockResolvedValue(record(null));
  db.markEmailSent.mockReset().mockResolvedValue(undefined);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await new Promise((resolve) => server.close(resolve));
});

describe('mail.service', () => {
  it('envía el perfil con el PDF completo adjunto', async () => {
    expect(await sendAssessmentResultMail({ participant, result })).toEqual({ sent: true });
    expect(recipients).toEqual([expect.stringContaining('<ana@colegio.ec>')]);
    const attachment = message.split(/Content-Type: application\/pdf/i)[1];
    const base64 = attachment.slice(attachment.indexOf('\r\n\r\n')).split('\r\n--')[0];
    const pdf = await PDFDocument.load(Buffer.from(base64, 'base64'));
    expect(pdf.getPageCount()).toBe(1 + careers.length);
  });

  it('escapa el nombre en el HTML', () => {
    const { html } = buildResultMail({ participant, result });
    expect(html).not.toContain('Ana <b>');
    expect(html).toContain('Ana &#60;b&#62;');
  });

  it('no lanza si falta la configuración o el servidor rechaza el envío', async () => {
    rejectRecipient = true;
    expect(await sendAssessmentResultMail({ participant, result })).toEqual({ sent: false, reason: 'failed' });
    vi.stubEnv('SMTP_PASS', '');
    expect(await sendAssessmentResultMail({ participant, result })).toEqual({ sent: false, reason: 'not_configured' });
  });
});

describe('envío por la API de Brevo', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('con BREVO_API_KEY envía por HTTPS (no SMTP), con remitente y PDF adjunto', async () => {
    vi.stubEnv('BREVO_API_KEY', 'xkeysib-prueba');
    vi.stubEnv('MAIL_FROM', 'Brújula <orientacion@colegio.ec>');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ messageId: '<1@brevo>' }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await sendAssessmentResultMail({ participant, result })).toEqual({ sent: true });
    expect(recipients).toEqual([]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init.headers as Record<string, string>)['api-key']).toBe('xkeysib-prueba');
    const body = JSON.parse(String(init.body));
    expect(body.sender).toEqual({ name: 'Brújula', email: 'orientacion@colegio.ec' });
    expect(body.to).toEqual([{ email: 'ana@colegio.ec' }]);
    expect(body.htmlContent).toContain('Ana &#60;b&#62;');
    const pdf = await PDFDocument.load(Buffer.from(body.attachment[0].content, 'base64'));
    expect(pdf.getPageCount()).toBe(1 + careers.length);
  });

  it('si Brevo rechaza o no responde, no lanza y lo marca como fallido', async () => {
    vi.stubEnv('BREVO_API_KEY', 'xkeysib-prueba');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ code: 'unauthorized', message: 'Key not found' }), { status: 401 })));
    expect(await sendAssessmentResultMail({ participant, result })).toEqual({ sent: false, reason: 'failed' });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
    expect(await sendAssessmentResultMail({ participant, result })).toEqual({ sent: false, reason: 'failed' });
  });

  it('basta la clave de Brevo y el remitente, sin datos SMTP', async () => {
    vi.stubEnv('BREVO_API_KEY', 'xkeysib-prueba');
    vi.stubEnv('SMTP_HOST', '');
    vi.stubEnv('SMTP_PASS', '');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 201 })));
    expect(await sendAssessmentResultMail({ participant, result })).toEqual({ sent: true });
  });

  it('lee el remitente con o sin nombre', () => {
    expect(parseMailFrom('"Brújula" <a@b.ec>')).toEqual({ name: 'Brújula', email: 'a@b.ec' });
    expect(parseMailFrom('<a@b.ec>')).toEqual({ email: 'a@b.ec' });
    expect(parseMailFrom(' a@b.ec ')).toEqual({ email: 'a@b.ec' });
  });
});

describe('emailMyAssessment', () => {
  it('envía al correo de la cuenta y guarda la fecha', async () => {
    expect(await emailMyAssessment()).toEqual({ email: 'ana@colegio.ec' });
    expect(db.markEmailSent).toHaveBeenCalledWith('a1', expect.any(String));
  });

  it('un doble clic envía un solo correo', async () => {
    const results = await Promise.allSettled([emailMyAssessment(), emailMyAssessment()]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(recipients).toHaveLength(1);
  });

  it('exige esperar entre envíos y tener el test hecho', async () => {
    db.findByUserId.mockResolvedValue(record(new Date().toISOString()));
    await expect(emailMyAssessment()).rejects.toMatchObject({ name: 'TooManyRequestsError' });
    db.findByUserId.mockResolvedValue(null);
    await expect(emailMyAssessment()).rejects.toMatchObject({ code: 'not_completed' });
    expect(recipients).toEqual([]);
  });

  it('si el correo falla responde 503 y no marca el envío', async () => {
    rejectRecipient = true;
    await expect(emailMyAssessment()).rejects.toMatchObject({ name: 'MailUnavailableError' });
    expect(db.markEmailSent).not.toHaveBeenCalled();
  });
});

describe('fuente del PDF', () => {
  it('se encuentra tanto desde la raíz del repo (Railway) como desde apps/web (npm start)', async () => {
    const { readPdfFont } = await import('./mail.service');
    const before = process.cwd();
    const root = fileURLToPath(new URL('../../../../', import.meta.url));
    try {
      for (const dir of [root, fileURLToPath(new URL('../../', import.meta.url))]) {
        process.chdir(dir);
        expect((await readPdfFont()).length).toBeGreaterThan(1000);
      }
    } finally {
      process.chdir(before);
    }
  });
});
