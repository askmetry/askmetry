import { describe, expect, it } from 'vitest';
import { messages } from '@/lib/i18n/messages';
import { MARKET_ONE_LINER, MARKET_SOURCE, MARKET_STATS, statLabel } from './market-stats';

// Die Aussagen sind gegen die Bitkom-Presseinformation vom 20.11.2025 geprüft – wer sie ändert, muss die Quelle neu lesen.
describe('Marktzahlen', () => {
  it('genau die geprüften Aussagen, nichts Stärkeres', () => {
    expect(statLabel(MARKET_STATS.aiChat, 'de')).toBe('50 %');
    expect(MARKET_STATS.aiChat.sentence.de).toBe('der Internetnutzerinnen und -nutzer in Deutschland nutzen zumindest manchmal einen KI-Chat statt der klassischen Internetsuche.');
    expect(statLabel(MARKET_STATS.aiSummary, 'de')).toBe('24 %');
    expect(MARKET_STATS.aiSummary.sentence.de).toBe('nutzen häufig die KI-Zusammenfassung der Suchmaschine, ohne die Suchergebnisse zu betrachten.');
    expect(MARKET_SOURCE.line.de).toBe('Quelle: Bitkom Research, repräsentative telefonische Befragung von 1.156 Personen ab 16 Jahren in Deutschland, darunter 1.030 Internetnutzerinnen und -nutzer, KW 39–43 2025.');
    expect(MARKET_SOURCE.url).toBe('https://www.bitkom.org/Presse/Presseinformation/Internet-Suche-Wandel-Haelfte-nutzt-KI-Chats');
  });
  it('Einschränkungen bleiben in jeder Fassung erhalten', () => {
    for (const l of ['de', 'en'] as const) {
      expect(MARKET_STATS.aiChat.sentence[l]).toMatch(l === 'de' ? /zumindest manchmal/ : /at least sometimes/);
      expect(MARKET_ONE_LINER[l]).toMatch(l === 'de' ? /zumindest manchmal/ : /at least sometimes/);
      expect(MARKET_STATS.aiSummary.sentence[l]).toMatch(l === 'de' ? /häufig/ : /often/);
      // die Bezugsgröße der 24 % nennt Bitkom nicht
      expect(MARKET_STATS.aiSummary.sentence[l]).not.toMatch(/Internetnutzer|internet users|Befragten|respondents/);
    }
  });
  it('die Zahlen stehen nur hier, nicht in den Textbausteinen der Check-Seite', () => {
    for (const l of ['de', 'en'] as const) {
      const why = JSON.stringify(messages[l].check.why);
      expect(why).not.toMatch(/\d/);
      expect(messages[l].check.why.closing).toBe(l === 'de' ? 'Wer in KI-Antworten nicht genannt wird, kommt bei diesen Suchen nicht vor.' : messages.en.check.why.closing);
    }
  });
});
