import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseProjectId = process.env.GOOGLE_CLOUD_PROJECT || '';
if (fs.existsSync(configPath)) {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: string };
    if (raw.projectId && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
  } catch {
    // Ignore malformed config during early bootstrap
  }
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : undefined);
const adminAuth = getAuth(adminApp);

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface EmailDispatchBody {
  to?: unknown;
  subject?: unknown;
  eventType?: unknown;
  headline?: unknown;
  bodyLines?: unknown;
  orderNumber?: unknown;
  brandName?: unknown;
}

const SERVER_ADMIN_EMAILS = [
  'maazkamilsangal@gmail.com',
  'muhammadfahammkhan321@gmail.com',
];

function stripControlChars(value: string): string {
  return value.replace(/[\r\n\t]+/g, ' ').trim();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      emailConfigured: Boolean(process.env.EMAIL_API_KEY),
      projectId: firebaseProjectId || null,
    });
  });

  app.get('/api/email/status', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    try {
      const token = authHeader.slice(7).trim();
      await adminAuth.verifyIdToken(token);
      res.json({
        configured: Boolean(process.env.EMAIL_API_KEY),
        provider: 'Resend',
        fromAddress: process.env.EMAIL_FROM || 'MK wears <onboarding@resend.dev>',
      });
    } catch {
      res.status(401).json({ error: 'Invalid authentication token' });
    }
  });

  app.post('/api/email/dispatch', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    let decodedEmail = '';
    let callerIsAdmin = false;
    try {
      const token = authHeader.slice(7).trim();
      const decoded = await adminAuth.verifyIdToken(token);
      decodedEmail = (decoded.email || '').toLowerCase();
      callerIsAdmin =
        Boolean(decoded.admin) || SERVER_ADMIN_EMAILS.includes(decodedEmail);
      if (!decoded.email_verified) {
        res.status(403).json({ error: 'Verified email required' });
        return;
      }
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }

    const payload = (req.body || {}) as EmailDispatchBody;
    const to = typeof payload.to === 'string' ? stripControlChars(payload.to).toLowerCase() : '';
    const subject = typeof payload.subject === 'string' ? stripControlChars(payload.subject) : '';
    const eventType = typeof payload.eventType === 'string' ? stripControlChars(payload.eventType) : 'notification';
    const headline = typeof payload.headline === 'string' ? stripControlChars(payload.headline) : subject;
    const brandName = typeof payload.brandName === 'string' ? stripControlChars(payload.brandName) || 'MK wears' : 'MK wears';
    const bodyLines = Array.isArray(payload.bodyLines)
      ? payload.bodyLines.filter((line): line is string => typeof line === 'string').slice(0, 20)
      : [];

    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.length > 200) {
      res.status(400).json({ error: 'Valid recipient email is required' });
      return;
    }
    if (!callerIsAdmin && to !== decodedEmail) {
      res.status(403).json({ error: 'Cannot dispatch email to another recipient' });
      return;
    }
    if (!subject || subject.length > 200) {
      res.status(400).json({ error: 'Valid email subject is required' });
      return;
    }

    const emailApiKey = process.env.EMAIL_API_KEY;
    const fromAddress = process.env.EMAIL_FROM || `${brandName} <onboarding@resend.dev>`;

    const safeBrand = escapeHtml(brandName);
    const safeHeadline = escapeHtml(headline);
    const safeLinesHtml = bodyLines
      .map((line) => `<p style="margin:0 0 10px;color:#27272A;font-size:15px;line-height:1.6;">${escapeHtml(line)}</p>`)
      .join('');

    const html = `
      <div style="font-family:'Plus Jakarta Sans',Arial,sans-serif;max-width:600px;margin:0 auto;padding:32px 24px;background:#FAF9F7;color:#111111;">
        <div style="border-bottom:1px solid #E4E4E7;padding-bottom:16px;margin-bottom:24px;">
          <span style="font-size:20px;font-weight:700;letter-spacing:-0.02em;">${safeBrand}</span>
        </div>
        <h1 style="font-size:22px;font-weight:600;margin:0 0 16px;color:#111111;">${safeHeadline}</h1>
        ${safeLinesHtml}
        <div style="margin-top:32px;padding-top:16px;border-top:1px solid #E4E4E7;font-size:12px;color:#71717A;">
          Sent by ${safeBrand} · Pakistan
        </div>
      </div>
    `;

    if (!emailApiKey) {
      console.info('[Email Hook - Pending EMAIL_API_KEY Configuration]', {
        eventType,
        to,
        subject,
        requestedBy: decodedEmail,
      });
      res.status(202).json({
        sent: false,
        configured: false,
        notice: 'EMAIL_API_KEY is not configured in server secrets. Email payload logged cleanly.',
        eventType,
        to,
        subject,
      });
      return;
    }

    try {
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${emailApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [to],
          subject,
          html,
        }),
      });

      const resendData = (await resendRes.json()) as { id?: string; message?: string };
      if (!resendRes.ok) {
        console.warn('[Email Hook - Non-Blocking Provider Notice]', {
          eventType,
          to,
          fromAddress,
          status: resendRes.status,
          message: resendData.message,
        });
        res.status(202).json({
          sent: false,
          configured: true,
          notice: resendData.message || 'Transactional email provider deferred delivery; payload logged.',
        });
        return;
      }

      res.json({
        sent: true,
        configured: true,
        messageId: resendData.id || null,
      });
    } catch {
      console.warn('[Email Hook - Network Deferred]', { eventType, to, subject });
      res.status(202).json({
        sent: false,
        configured: true,
        notice: 'Email provider unreachable; payload logged without blocking.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`MK wears server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
