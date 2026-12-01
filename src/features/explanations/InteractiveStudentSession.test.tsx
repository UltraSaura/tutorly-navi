import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/context/SimpleLanguageContext', () => ({
  useLanguage: () => ({ language: 'fr' }),
}));
vi.mock('@/i18n/useInterfaceTranslation', () => ({
  useInterfaceTranslation: () => (text: string) => text,
}));

import { InteractiveMathAnimation } from './InteractiveStudentSession';

describe('InteractiveMathAnimation', () => {
  it('renders the actual CompactMathStepper for the canonical similar example', () => {
    const html = renderToStaticMarkup(<InteractiveMathAnimation expression="33 × 4" />);
    expect(html).toContain('data-testid="compact-math-stepper"');
    expect(html).not.toContain('325 - 148');
  });
});
