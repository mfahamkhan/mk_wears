import { auth } from '../lib/firebase';

export interface EmailDispatchResult {
  sent: boolean;
  configured: boolean;
  notice?: string;
  error?: string;
}

export async function getEmailServiceStatus(): Promise<{ configured: boolean; provider: string; fromAddress: string }> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      return { configured: false, provider: 'Resend', fromAddress: '' };
    }
    const res = await fetch('/api/email/status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return { configured: false, provider: 'Resend', fromAddress: '' };
    }
    return (await res.json()) as { configured: boolean; provider: string; fromAddress: string };
  } catch {
    return { configured: false, provider: 'Resend', fromAddress: '' };
  }
}

export async function dispatchTransactionalEmail(params: {
  to: string;
  subject: string;
  eventType: string;
  headline: string;
  bodyLines: string[];
  brandName?: string;
}): Promise<EmailDispatchResult> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      return { sent: false, configured: false, notice: 'Sign in required for email dispatch' };
    }

    const res = await fetch('/api/email/dispatch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      console.info('[Email Hook - Static Client Fallback]', {
        eventType: params.eventType,
        to: params.to,
        subject: params.subject,
      });
      return {
        sent: false,
        configured: false,
        notice: 'Email payload logged cleanly (static hosting without server email endpoint).',
      };
    }

    const data = (await res.json()) as EmailDispatchResult;
    return data;
  } catch {
    console.info('[Email Hook - Logged Without Blocking]', {
      eventType: params.eventType,
      to: params.to,
      subject: params.subject,
    });
    return {
      sent: false,
      configured: false,
      notice: 'Email hook logged cleanly without blocking checkout.',
    };
  }
}
