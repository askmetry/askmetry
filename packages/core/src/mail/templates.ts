// Mail-Vorlagen (DE/EN): freundlich, sachlich, kurz, du-Form im Deutschen. Signaturen verbindlich (HOSTED.md).
import { publicUrl } from '../hosted/config.ts';
import { INTL_LOCALE, type Lang } from '../i18n.ts';
import { oneLine, renderLayout, safeLink, type LayoutInput } from './layout.ts';

export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
  /** zusätzliche Kopfzeilen (z. B. List-Unsubscribe bei der Erinnerung); beim Versand einfach mitgeben: sendMail({ to, ...mail }) */
  headers?: Record<string, string>;
}

const L = (lang: unknown): Lang => (lang === 'en' ? 'en' : 'de');
const impressum = () => `${publicUrl()}/impressum`;

function build(input: Omit<LayoutInput, 'impressumUrl'>, subject: string, headers?: Record<string, string>): RenderedMail {
  const { html, text } = renderLayout({ ...input, impressumUrl: impressum() });
  return { subject: oneLine(subject, 160), html, text, ...(headers ? { headers } : {}) };
}

/** „79 €“ / „€79“ – Cent nur, wenn der Betrag welche hat. */
function euro(cents: number, lang: Lang): string {
  return new Intl.NumberFormat(INTL_LOCALE[lang], { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(cents / 100).replace(/[\u00a0\u202f]/g, ' ');
}

/** Hinweis auf simulierte Messungen (Mock-Modus) – ein Wortlaut für alle Mails (Check fertig, Erinnerung, Bericht). */
const SIMULATED_NOTE: Record<Lang, string> = {
  de: 'Simuliert: Diese Messung lief im Testmodus. Die Antworten stammen nicht von echten KIs, die Zahlen sagen nichts über deine Sichtbarkeit.',
  en: 'Simulated: this measurement ran in test mode. The answers don’t come from real AI engines, and the numbers say nothing about your visibility.',
};
const simulatedNote = (lang: Lang, on?: boolean) => (on ? [{ text: SIMULATED_NOTE[lang], muted: true }] : []);

function dateText(d: Date, lang: Lang): string | null {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat(INTL_LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' }).format(d);
}

export const mailTemplates = {
  /**
   * Schnell-Check: E-Mail bestätigen (Link 24 h gültig). `ready`: Der Check ist schon fertig („Ergebnis per Mail sichern“) –
   * dann verspricht die Mail den Link zum Ergebnis, nicht eine Nachricht „sobald er fertig ist“.
   */
  checkVerify: (i: { lang: Lang; domain: string; verifyUrl: string; consent?: boolean; ready?: boolean }): RenderedMail => {
    const lang = L(i.lang);
    const domain = oneLine(i.domain, 100);
    if (lang === 'en') {
      return build({
        lang, preheader: i.ready ? `One click and we’ll email you the link to your result for ${domain}.` : `One click and we’ll email you the result for ${domain}.`,
        heading: 'Confirm your email address',
        intro: [
          { text: i.ready
            ? `Your free quick check for ${domain} on Askmetry is ready, and you asked us to email you the link to the result. Please confirm your email address – then we’ll send you the link right away.`
            : `You started a free quick check for ${domain} on Askmetry. You asked us to email you when it’s ready. Please confirm your email address – then we’ll send you the result as soon as it’s done.` },
          ...(i.consent ? [{ text: 'You also agreed that we may remind you of your results and send you tips. Confirming covers that too – you can unsubscribe from any of these emails.' }] : []),
        ],
        button: { label: 'Confirm email', url: i.verifyUrl },
        outro: [{ text: 'The link is valid for 24 hours. If you didn’t start this check, just ignore this email.', muted: true }],
      }, i.ready ? `Confirm your address – then we’ll send the result for ${domain}` : `Confirm your quick check for ${domain}`);
    }
    return build({
      lang, preheader: i.ready ? `Ein Klick, dann schicken wir dir den Link zum Ergebnis für ${domain}.` : `Ein Klick, dann schicken wir dir das Ergebnis für ${domain}.`,
      heading: 'Bestätige deine E-Mail-Adresse',
      intro: [
        { text: i.ready
          ? `Dein kostenloser Schnell-Check für ${domain} bei Askmetry ist fertig, und du möchtest den Link zum Ergebnis per Mail bekommen. Bestätige bitte kurz deine E-Mail-Adresse – dann schicken wir dir den Link sofort.`
          : `Du hast für ${domain} einen kostenlosen Schnell-Check bei Askmetry gestartet. Du möchtest per Mail Bescheid bekommen, wenn er fertig ist. Bestätige bitte kurz deine E-Mail-Adresse – dann schicken wir dir das Ergebnis, sobald es da ist.` },
        ...(i.consent ? [{ text: 'Außerdem hast du zugestimmt, dass wir dich an deine Ergebnisse erinnern und dir Tipps schicken. Mit der Bestätigung gilt auch das – abbestellen kannst du in jeder dieser Mails.' }] : []),
      ],
      button: { label: 'E-Mail bestätigen', url: i.verifyUrl },
      outro: [{ text: 'Der Link ist 24 Stunden gültig. Wenn du den Check nicht gestartet hast, ignoriere diese Mail einfach.', muted: true }],
    }, i.ready ? `Bestätige deine Adresse – dann kommt das Ergebnis für ${domain}` : `Bestätige deinen Schnell-Check für ${domain}`);
  },

  /**
   * Schnell-Check fertig. Mit `result` trägt die Mail den Kern des Ergebnisses (Überschrift des Score-Bands wie auf der
   * Ergebnisseite, „genannt in X von Y“, Zahl der Lücken); ohne (Stichprobe zu klein) bleibt sie allgemein. Von den Maßnahmen
   * nur die Anzahl – nie Titel oder Texte. `simulated` (Mock-Modus): Vermerk in Betreff und Text.
   */
  checkReady: (i: {
    lang: Lang; domain: string; checkUrl: string; recommendationsTotal: number;
    result?: { brandName: string; mentioned: number; responses: number; gapAnswers: number; headline: 'none' | 'zero' | 'low' | 'mid' | 'midNeutral' | 'high' };
    /** Nettopreis des kleinsten Berichts in Cent → Textlink „Alle Maßnahmen im Bericht – ab …“ */
    priceFromCents?: number;
    simulated?: boolean;
  }): RenderedMail => {
    const lang = L(i.lang);
    const domain = oneLine(i.domain, 100);
    const n = Number.isFinite(i.recommendationsTotal) ? Math.max(0, Math.round(i.recommendationsTotal)) : 0;
    const int = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.round(x)) : 0);
    const r = i.result && int(i.result.responses) > 0
      ? { brand: oneLine(i.result.brandName, 80) || domain, x: Math.min(int(i.result.mentioned), int(i.result.responses)), y: int(i.result.responses), g: int(i.result.gapAnswers), headline: i.result.headline }
      : null;
    const price = i.priceFromCents && Number.isFinite(i.priceFromCents) && i.priceFromCents > 0 ? euro(i.priceFromCents, lang) : null;
    const buyUrl = `${i.checkUrl}#kaufen`;
    if (lang === 'en') {
      const sim = i.simulated ? '[Simulated] ' : '';
      const recs = n === 0 ? null : n === 1 ? 'We also found 1 action – you can see it in full.' : `We also found ${n} actions – you can see one of them in full.`;
      const head = r ? ({
        none: `A first look at ${r.brand} in AI answers`, zero: `The AI engines don’t mention ${r.brand} yet.`, low: `${r.brand} barely shows up in AI answers.`,
        mid: `${r.brand} gets mentioned – but others are often ahead.`, midNeutral: `${r.brand} gets mentioned in AI answers.`, high: `${r.brand} is well represented in this sample.`,
      })[r.headline] : 'Your quick check is ready';
      const facts = r
        ? `Mentioned in ${r.x} of ${r.y} answers.${r.g > 0 ? ` In ${r.g === 1 ? '1 answer' : `${r.g} answers`} the AI engines name competitors but not you.` : ''}`
        : `We measured how AI search engines like ChatGPT, Gemini and Google answer questions your customers ask – and whether they mention ${domain}.`;
      return build({
        lang, preheader: r ? `Your quick check for ${domain}: ${r.x} of ${r.y} AI answers mention you.` : `How ChatGPT, Gemini and Google answer about ${domain}.`,
        heading: head,
        intro: [
          ...simulatedNote(lang, i.simulated),
          { text: facts },
          ...(recs ? [{ text: recs }] : []),
        ],
        button: { label: 'View result', url: i.checkUrl },
        ...(price && n > 0 ? { link: { label: `All actions in the report – from ${price} net`, url: buyUrl } } : {}),
        outro: [{ text: 'The quick check is a small sample. AI answers vary, so treat the numbers as a first indication.', muted: true }],
      }, r ? `${sim}${r.brand}: mentioned in ${r.x} of ${r.y} AI answers` : `${sim}Your quick check for ${domain} is ready`);
    }
    const sim = i.simulated ? '[Simuliert] ' : '';
    const recs = n === 0 ? null : n === 1 ? 'Dazu haben wir 1 Maßnahme gefunden – du siehst sie vollständig.' : `Dazu haben wir ${n} Maßnahmen gefunden – eine davon siehst du vollständig.`;
    const head = r ? ({
      none: `Erster Blick auf ${r.brand} in KI-Antworten`, zero: `Die KIs nennen ${r.brand} bisher nicht.`, low: `${r.brand} kommt in KI-Antworten kaum vor.`,
      mid: `${r.brand} wird genannt – aber oft sind andere vorn.`, midNeutral: `${r.brand} wird in KI-Antworten genannt.`, high: `${r.brand} ist in dieser Stichprobe gut vertreten.`,
    })[r.headline] : 'Dein Schnell-Check ist fertig';
    const facts = r
      ? `Genannt in ${r.x} von ${r.y} Antworten.${r.g > 0 ? ` In ${r.g === 1 ? '1 Antwort' : `${r.g} Antworten`} nennen die KIs Wettbewerber, aber nicht dich.` : ''}`
      : `Wir haben gemessen, wie KI-Suchen wie ChatGPT, Gemini und Google auf Fragen deiner Kunden antworten – und ob sie ${domain} nennen.`;
    return build({
      lang, preheader: r ? `Dein Schnell-Check für ${domain}: in ${r.x} von ${r.y} KI-Antworten genannt.` : `So antworten ChatGPT, Gemini und Google über ${domain}.`,
      heading: head,
      intro: [
        ...simulatedNote(lang, i.simulated),
        { text: facts },
        ...(recs ? [{ text: recs }] : []),
      ],
      button: { label: 'Ergebnis ansehen', url: i.checkUrl },
      ...(price && n > 0 ? { link: { label: `Alle Maßnahmen im Bericht – ab ${price} netto`, url: buyUrl } } : {}),
      outro: [{ text: 'Der Schnell-Check ist eine kleine Stichprobe. KI-Antworten schwanken, sieh die Zahlen als ersten Anhaltspunkt.', muted: true }],
    }, r ? `${sim}${r.brand}: in ${r.x} von ${r.y} KI-Antworten genannt` : `${sim}Dein Schnell-Check für ${domain} ist fertig`);
  },

  /**
   * Bericht fertig (PDF hängt an). `result`: Score und „in X von Y Antworten genannt“ direkt nach der Überschrift;
   * `firstAction`: Titel der wichtigsten Maßnahme (der Kunde hat sie gekauft). `simulated`: Vermerk in Betreff und Text.
   */
  reportReady: (i: {
    lang: Lang; brandName: string; tierLabel: string; reportUrl: string; remeasure: boolean;
    result?: { score: number; mentioned: number; responses: number } | null; firstAction?: string | null; simulated?: boolean;
  }): RenderedMail => {
    const lang = L(i.lang);
    const brand = oneLine(i.brandName, 80);
    const tier = oneLine(i.tierLabel, 60);
    const int = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.round(x)) : 0);
    const r = i.result && int(i.result.responses) > 0 ? { score: Math.min(100, int(i.result.score)), x: int(i.result.mentioned), y: int(i.result.responses) } : null;
    const first = oneLine(i.firstAction, 160).replace(/[.!?]+$/, '');
    if (lang === 'en') {
      const sim = i.simulated ? '[Simulated] ' : '';
      return build({
        lang, preheader: r ? `AI visibility ${r.score} out of 100 – PDF attached.` : `${tier} for ${brand} – PDF attached.`,
        heading: i.remeasure ? `Your follow-up measurement for ${brand} is ready` : `Your ${tier.toLowerCase()} for ${brand} is ready`,
        intro: [
          ...simulatedNote(lang, i.simulated),
          ...(r ? [{ text: `AI visibility: ${r.score} out of 100 – mentioned in ${r.x} of ${r.y} answers.` }] : []),
          ...(first ? [{ text: `Start here: ${first}.` }] : []),
          { text: i.remeasure
            ? `We asked the same questions again. The report shows what has changed since the last measurement – and which actions to take next.`
            : `The report shows how often AI search engines mention ${brand}, who is ahead of you, which sources they rely on – and what to do next.` },
          { text: 'The PDF is attached to this email, ready to forward or print. Online you’ll find every action with steps and a ready-made prompt for your AI assistant.' },
        ],
        button: { label: 'Open report', url: i.reportUrl },
      }, `${sim}${i.remeasure ? `Follow-up measurement for ${brand} is ready` : `${tier} for ${brand} is ready`}`);
    }
    const sim = i.simulated ? '[Simuliert] ' : '';
    return build({
      lang, preheader: r ? `KI-Sichtbarkeit ${r.score} von 100 – das PDF hängt an.` : `${tier} für ${brand} – das PDF hängt an.`,
      heading: i.remeasure ? `Deine Nachmessung für ${brand} ist fertig` : `${tier} für ${brand} ist fertig`,
      intro: [
        ...simulatedNote(lang, i.simulated),
        ...(r ? [{ text: `KI-Sichtbarkeit: ${r.score} von 100 – in ${r.x} von ${r.y} Antworten genannt.` }] : []),
        ...(first ? [{ text: `Fang hier an: ${first}.` }] : []),
        { text: i.remeasure
          ? 'Wir haben dieselben Fragen noch einmal gestellt. Im Bericht siehst du, was sich seit der letzten Messung verändert hat – und was als Nächstes dran ist.'
          : `Im Bericht siehst du, wie oft KI-Suchen ${brand} nennen, wer vor dir liegt, auf welche Quellen sie sich stützen – und was du als Nächstes tun kannst.` },
        { text: 'Das PDF hängt an dieser Mail – zum Weiterleiten und Ausdrucken. Online findest du alle Maßnahmen mit Schritten und einem fertigen Prompt für deine KI.' },
      ],
      button: { label: 'Bericht öffnen', url: i.reportUrl },
    }, `${sim}${i.remeasure ? `Nachmessung für ${brand} ist fertig` : `${tier} für ${brand} ist fertig`}`);
  },

  /** Einmalige Erinnerung an die Nachmessung (Werbung an Bestandskunden, § 7 Abs. 3 UWG – mit Widerspruchshinweis). */
  remeasureReminder: (i: { lang: Lang; brandName: string; buyUrl: string; optOutUrl: string; readyAt: Date }): RenderedMail => {
    const lang = L(i.lang);
    const brand = oneLine(i.brandName, 80);
    const when = dateText(i.readyAt, lang);
    const headers = { 'List-Unsubscribe': `<${safeLink(i.optOutUrl)}>` };
    if (lang === 'en') {
      return build({
        lang, preheader: `Has ${brand} become more visible in AI search?`,
        heading: 'Time for a follow-up measurement?',
        intro: [
          { text: `${when ? `Your report for ${brand} was ready on ${when}. ` : ''}If you’ve put actions into practice since then, a follow-up measurement shows whether AI search engines now mention ${brand} more often – with the same questions, directly comparable.` },
        ],
        button: { label: 'See follow-up measurement', url: i.buyUrl },
        footerNote: {
          text: 'We send this reminder once because you bought a report from us. You can object to such emails at any time without any costs other than the transmission costs at basic rates:',
          link: { label: 'Unsubscribe', url: i.optOutUrl },
        },
      }, `Time for a follow-up measurement of ${brand}?`, headers);
    }
    return build({
      lang, preheader: `Ist ${brand} in KI-Suchen sichtbarer geworden?`,
      heading: 'Zeit für die Nachmessung?',
      intro: [
        { text: `${when ? `Dein Bericht für ${brand} war am ${when} fertig. ` : ''}Wenn du seitdem Maßnahmen umgesetzt hast, zeigt eine Nachmessung, ob KI-Suchen ${brand} jetzt öfter nennen – mit denselben Fragen, direkt vergleichbar.` },
      ],
      button: { label: 'Nachmessung ansehen', url: i.buyUrl },
      footerNote: {
        text: 'Diese Erinnerung bekommst du einmalig, weil du bei uns einen Bericht gekauft hast. Du kannst solchen Mails jederzeit widersprechen, ohne dass andere als die Übermittlungskosten nach den Basistarifen entstehen:',
        link: { label: 'Abmelden', url: i.optOutUrl },
      },
    }, `Zeit für die Nachmessung von ${brand}?`, headers);
  },

  /**
   * Einmalige Erinnerung 24 h nach dem Schnell-Check – nur mit ausdrücklicher Einwilligung (§ 7 Abs. 2 UWG), mit
   * Abmeldelink und List-Unsubscribe. Inhalt: der stärkste konkrete Befund („Auf … nennt ChatGPT A und B – dich nicht.“).
   */
  checkReminder: (i: {
    lang: Lang; domain: string; brandName: string; checkUrl: string; optOutUrl: string; simulated?: boolean;
    finding: { question: string; engine: string; competitors: string[] } | null;
    mentioned: { n: number; of: number } | null;
  }): RenderedMail => {
    const lang = L(i.lang);
    const domain = oneLine(i.domain, 100);
    const brand = oneLine(i.brandName, 80) || domain;
    const headers = { 'List-Unsubscribe': `<${safeLink(i.optOutUrl)}>` };
    const f = i.finding;
    const q = f ? oneLine(f.question, 160) : '';
    const engine = f ? oneLine(f.engine, 40) : '';
    const comps = f ? f.competitors.map((c) => oneLine(c, 60)).filter(Boolean).slice(0, 3) : [];
    const n = i.mentioned && Number.isFinite(i.mentioned.n) && Number.isFinite(i.mentioned.of) && i.mentioned.of > 0 ? { n: Math.max(0, Math.round(i.mentioned.n)), of: Math.round(i.mentioned.of) } : null;
    const list = (xs: string[], and: string) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${and} ${xs[xs.length - 1]}`);
    if (lang === 'en') {
      const finding = f && comps.length
        ? `Asked “${q}”, ${engine} names ${list(comps, 'and')} – but not ${brand}.`
        : n ? `${brand} was named in ${n.n} of ${n.of} AI answers in your quick check.` : `Your quick check for ${domain} shows how AI search engines answer your customers’ questions.`;
      return build({
        lang, preheader: f && comps.length ? `${engine} names ${list(comps, 'and')} – not you.` : `Your quick check result for ${domain}.`,
        // der konkrete Befund ist die Überschrift; ohne Befund bleibt die allgemeine, der Satz steht dann im Text
        heading: f && comps.length ? finding : `Your quick check for ${domain}`,
        intro: [
          ...simulatedNote(lang, i.simulated),
          ...(f && comps.length ? [] : [{ text: finding }]),
          { text: 'In the result you’ll see the questions we asked, which providers the AI engines name instead, and the first action you can take.' },
        ],
        button: { label: 'Open result', url: i.checkUrl },
        footerNote: {
          text: 'You get this email once because you asked us to remind you of your results. You can unsubscribe at any time:',
          link: { label: 'Unsubscribe', url: i.optOutUrl },
        },
      }, `${i.simulated ? '[Simulated] ' : ''}${f && comps.length ? `${engine} names ${comps[0]} – not ${brand}` : `Your quick check for ${domain}`}`, headers);
    }
    const finding = f && comps.length
      ? `Auf „${q}“ nennt ${engine} ${list(comps, 'und')} – ${brand} nicht.`
      : n ? `${brand} wurde in deinem Schnell-Check in ${n.n} von ${n.of} KI-Antworten genannt.` : `Dein Schnell-Check für ${domain} zeigt, wie KI-Suchen auf Fragen deiner Kunden antworten.`;
    return build({
      lang, preheader: f && comps.length ? `${engine} nennt ${list(comps, 'und')} – dich nicht.` : `Dein Ergebnis für ${domain}.`,
      // der konkrete Befund ist die Überschrift; ohne Befund bleibt die allgemeine, der Satz steht dann im Text
      heading: f && comps.length ? finding : `Dein Schnell-Check für ${domain}`,
      intro: [
        ...simulatedNote(lang, i.simulated),
        ...(f && comps.length ? [] : [{ text: finding }]),
        { text: 'Im Ergebnis siehst du die gestellten Fragen, welche Anbieter die KIs stattdessen nennen, und die erste Maßnahme, mit der du anfangen kannst.' },
      ],
      button: { label: 'Ergebnis öffnen', url: i.checkUrl },
      footerNote: {
        text: 'Diese Mail bekommst du einmalig, weil du dir eine Erinnerung an deine Ergebnisse gewünscht hast. Du kannst dich jederzeit abmelden:',
        link: { label: 'Abmelden', url: i.optOutUrl },
      },
    }, `${i.simulated ? '[Simuliert] ' : ''}${f && comps.length ? `${engine} nennt ${comps[0]} – ${brand} nicht` : `Dein Schnell-Check für ${domain}`}`, headers);
  },

  /** Konto: E-Mail-Adresse bestätigen. */
  authVerify: (i: { lang: Lang; url: string }): RenderedMail => {
    const lang = L(i.lang);
    if (lang === 'en') {
      return build({
        lang, preheader: 'One click so your reports reliably reach you.',
        heading: 'Confirm your email address',
        intro: [{ text: 'Thanks for signing up for Askmetry. Please confirm your email address – that way we know your reports and your password reset link reach you.' }],
        button: { label: 'Confirm email', url: i.url },
        outro: [{ text: 'For security reasons the link is only valid for a limited time. If you didn’t sign up, just ignore this email.', muted: true }],
      }, 'Confirm your email address for Askmetry');
    }
    return build({
      lang, preheader: 'Ein Klick, damit deine Berichte sicher bei dir ankommen.',
      heading: 'Bestätige deine E-Mail-Adresse',
      intro: [{ text: 'Danke für deine Anmeldung bei Askmetry. Bestätige bitte deine E-Mail-Adresse – so wissen wir, dass Berichte und der Link zum Zurücksetzen des Passworts bei dir ankommen.' }],
      button: { label: 'E-Mail bestätigen', url: i.url },
      outro: [{ text: 'Der Link ist aus Sicherheitsgründen nur begrenzt gültig. Wenn du dich nicht angemeldet hast, ignoriere diese Mail einfach.', muted: true }],
    }, 'Bestätige deine E-Mail-Adresse für Askmetry');
  },

  /** Konto: Passwort zurücksetzen. */
  authReset: (i: { lang: Lang; url: string }): RenderedMail => {
    const lang = L(i.lang);
    if (lang === 'en') {
      return build({
        lang, preheader: 'Choose a new password for Askmetry.',
        heading: 'Reset your password',
        intro: [{ text: 'Someone (hopefully you) asked to reset the password for your Askmetry account. Click the button to choose a new one.' }],
        button: { label: 'Choose new password', url: i.url },
        outro: [{ text: 'For security reasons the link is only valid for a limited time. If you didn’t request this, ignore this email – your password stays the same.', muted: true }],
      }, 'Reset your Askmetry password');
    }
    return build({
      lang, preheader: 'Wähle ein neues Passwort für Askmetry.',
      heading: 'Passwort zurücksetzen',
      intro: [{ text: 'Für dein Askmetry-Konto wurde ein neues Passwort angefordert. Über den Button wählst du ein neues.' }],
      button: { label: 'Neues Passwort wählen', url: i.url },
      outro: [{ text: 'Der Link ist aus Sicherheitsgründen nur begrenzt gültig. Wenn du das nicht warst, ignoriere diese Mail – dein Passwort bleibt unverändert.', muted: true }],
    }, 'Askmetry-Passwort zurücksetzen');
  },
};
