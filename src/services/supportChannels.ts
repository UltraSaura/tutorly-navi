export type SupportChannelKind = 'chat' | 'email' | 'phone';

export interface SupportChannel {
  kind: SupportChannelKind;
  href: string;
  external: boolean;
}

export function buildConfiguredSupportChannels(config: {
  email?: string;
  phone?: string;
  chatUrl?: string;
}): SupportChannel[] {
  const channels: SupportChannel[] = [];
  const email = config.email?.trim();
  if (email && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) {
    channels.push({ kind: 'email', href: `mailto:${email}`, external: false });
  }

  const phone = config.phone?.trim();
  if (phone && /^[+0-9().\s-]+$/.test(phone)) {
    const dialable = phone.replace(/[^+\d]/g, '');
    const digits = dialable.replace(/\D/g, '');
    if (digits.length >= 7 && digits.length <= 15 && (!dialable.includes('+') || dialable.startsWith('+'))) {
      channels.push({ kind: 'phone', href: `tel:${dialable}`, external: false });
    }
  }

  const chatUrl = config.chatUrl?.trim();
  if (chatUrl) {
    try {
      const url = new URL(chatUrl);
      if (url.protocol === 'https:' && url.hostname) {
        channels.push({ kind: 'chat', href: url.toString(), external: true });
      }
    } catch { /* malformed support destinations are omitted */ }
  }

  return channels;
}
