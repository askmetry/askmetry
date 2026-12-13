import { describe, expect, it } from 'vitest';
import { strippedMatchKeys, trackEventOnce } from '../../src/hosted/funnel.ts';

// Ohne Datenbank: die Prüfung der Schlüssel greift, bevor irgendetwas gelesen oder geschrieben wird.
describe('trackEventOnce: Schlüssel der Einmal-Prüfung', () => {
  it('erkennt Schlüssel, die der PII-Filter nicht speichern würde', () => {
    expect(strippedMatchKeys({ source: 'bar', via: 'x', to: 'y', band: 'mid' })).toEqual([]);
    expect(strippedMatchKeys({ ip: 'x', recipient: 'y', email: 'z', token: 't', nickname: 'n', source: 'card' })).toEqual(['ip', 'recipient', 'email', 'token', 'nickname']);
  });
  it('scheitert in Entwicklung und Tests laut, statt das Ereignis bei jedem Aufruf neu zu schreiben', async () => {
    await expect(trackEventOnce('buy_click', {}, { match: { recipient: 'abc' } })).rejects.toThrow(/recipient.*PII-Filter/);
    await expect(trackEventOnce('sample_report_opened', {}, { match: { source: 'home', ipHash: 'abc' } })).rejects.toThrow(/ipHash/);
  });
  it('in Produktion: nichts schreiben, nicht werfen', async () => {
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      await expect(trackEventOnce('buy_click', {}, { match: { recipient: 'abc' } })).resolves.toBe(false);
    } finally {
      process.env.NODE_ENV = before;
    }
  });
});
