import { describe, expect, it } from 'vitest';
import { checkTokenFromNext, purchaseFromNext, safeNext } from './safe-next';

describe('safeNext', () => {
  it('erlaubt interne Pfade mit Query', () => {
    expect(safeNext('/kaufen?tier=compact&check=abc')).toBe('/kaufen?tier=compact&check=abc');
    expect(safeNext('/w')).toBe('/w');
  });
  it('verbietet fremde Ziele', () => {
    for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'evil.com', '/%0d%0aLocation:x', '', null, undefined, '/\u0000x', 'javascript:alert(1)']) {
      const r = safeNext(bad as string);
      if (r !== null) expect(r.startsWith('/') && !r.startsWith('//')).toBe(true);
      else expect(r).toBeNull();
    }
    expect(safeNext('//evil.com')).toBeNull();
    // Punkt-Segmente normalisieren sich sonst zu //evil.com
    for (const dot of ['/.//evil.com', '/x/..//evil.com', '/%2e//evil.com', '/./\\evil.com']) expect(safeNext(dot)).toBeNull();
    expect(safeNext('https://evil.com')).toBeNull();
  });
});

describe('checkTokenFromNext', () => {
  const tok = 'AbCdEfGhIjKlMnOpQrStUv';
  it('liest den Token aus /kaufen und /check', () => {
    expect(checkTokenFromNext(`/kaufen?tier=compact&check=${tok}`)).toBe(tok);
    expect(checkTokenFromNext(`/check/${tok}`)).toBe(tok);
    expect(checkTokenFromNext('/kaufen?check=x')).toBeNull();
    expect(checkTokenFromNext(null)).toBeNull();
  });
});

describe('purchaseFromNext', () => {
  const token = 'NWvhSyuymK-D6JkjY5r6OHGL74hBFoibIPnxcyQ3ys8';
  it('erkennt die Kaufstrecke samt Stufe und Check', () => {
    expect(purchaseFromNext(`/kaufen?tier=compact&check=${token}`)).toEqual({ tier: 'compact', kind: 'initial', checkToken: token });
    expect(purchaseFromNext('/kaufen?tier=strategy&workspace=firma&kind=remeasure')).toEqual({ tier: 'strategy', kind: 'remeasure', checkToken: null });
  });
  it('alles andere ist kein Kauf', () => {
    for (const next of [null, '/w', `/check/${token}`, '/kaufen', '/kaufen?tier=gratis', '/kaufen/x?tier=compact']) expect(purchaseFromNext(next)).toBeNull();
  });
});
