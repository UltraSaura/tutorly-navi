import { describe, expect, it } from 'vitest';
import { buildConfiguredSupportChannels } from './supportChannels';

describe('buildConfiguredSupportChannels', () => {
  it('creates only configured email, phone and HTTPS chat links', () => {
    expect(buildConfiguredSupportChannels({
      email: ' help@example.test ', phone: '+33 (0)1 23 45 67 89', chatUrl: 'https://support.example.test/chat',
    })).toEqual([
      { kind: 'email', href: 'mailto:help@example.test', external: false },
      { kind: 'phone', href: 'tel:+330123456789', external: false },
      { kind: 'chat', href: 'https://support.example.test/chat', external: true },
    ]);
  });

  it('omits empty and unsafe destinations', () => {
    expect(buildConfiguredSupportChannels({ email: 'support\r\nBcc:x@y.test', phone: '123', chatUrl: 'javascript:alert(1)' })).toEqual([]);
  });
});
