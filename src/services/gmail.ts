import type { GmailMessageItem } from '../types';

function decodeBase64Url(input: string): string {
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(normalized);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
}

function extractBodyText(payload?: GmailPayloadPart): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (payload.parts) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return decodeBase64Url(part.body.data);
      }
    }
    for (const part of payload.parts) {
      const nested = extractBodyText(part);
      if (nested) return nested;
    }
  }
  if (payload.body?.data) {
    // Strip tags safely if HTML-only email
    const raw = decodeBase64Url(payload.body.data);
    return raw.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return '';
}

function getHeader(headers: Array<{ name: string; value: string }> | undefined, name: string): string {
  const match = headers?.find((h) => h.name.toLowerCase() === name.toLowerCase());
  return match?.value ?? '';
}

export async function fetchGmailMessages(
  accessToken: string,
  searchQuery = '',
  maxResults = 15
): Promise<GmailMessageItem[]> {
  const params = new URLSearchParams({ maxResults: String(maxResults) });
  if (searchQuery.trim()) {
    params.set('q', searchQuery.trim());
  }

  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!listRes.ok) {
    const errText = await listRes.text();
    throw new Error(`Gmail API error (${listRes.status}): ${errText.slice(0, 200)}`);
  }

  const listData = (await listRes.json()) as { messages?: Array<{ id: string; threadId: string }> };
  const ids = (listData.messages ?? []).slice(0, maxResults);

  const detailed = await Promise.all(
    ids.map(async (item) => {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=full`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      if (!msgRes.ok) return null;
      const msg = await msgRes.json();
      const headers = msg.payload?.headers ?? [];
      const labels: string[] = Array.isArray(msg.labelIds) ? msg.labelIds : [];
      const bodyText = extractBodyText(msg.payload) || msg.snippet || '';

      const parsed: GmailMessageItem = {
        id: msg.id,
        threadId: msg.threadId,
        from: getHeader(headers, 'From') || 'Unknown sender',
        to: getHeader(headers, 'To') || '',
        subject: getHeader(headers, 'Subject') || '(No Subject)',
        date: getHeader(headers, 'Date') || '',
        snippet: msg.snippet ?? '',
        body: bodyText.slice(0, 6000),
        unread: labels.includes('UNREAD'),
        labels,
      };
      return parsed;
    })
  );

  return detailed.filter((m): m is GmailMessageItem => m !== null);
}

export async function sendGmailMessage(
  accessToken: string,
  params: { to: string; subject: string; body: string; threadId?: string }
): Promise<{ id: string }> {
  // Sanitize header values against CRLF injection
  const safeTo = params.to.replace(/[\r\n]/g, '').trim();
  const safeSubject = params.subject.replace(/[\r\n]/g, '').trim();
  const rawEmail = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'MIME-Version: 1.0',
    '',
    params.body,
  ].join('\r\n');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      raw: encodeBase64Url(rawEmail),
      ...(params.threadId ? { threadId: params.threadId } : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to send email (${res.status}): ${errText.slice(0, 200)}`);
  }

  return (await res.json()) as { id: string };
}

export async function archiveGmailMessage(accessToken: string, messageId: string): Promise<void> {
  const res = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/modify`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ removeLabelIds: ['INBOX'] }),
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to archive email (${res.status}).`);
  }
}

export async function trashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  const res = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}/trash`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to move email to Trash (${res.status}).`);
  }
}
