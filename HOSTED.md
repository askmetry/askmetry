# Askmetry – gehostete Version (Paket 2)

Bau-Vertrag für die gehostete Beta auf askmetry.ai (Betreiber: lindotech GmbH). Ergänzt [CONTRACT.md](CONTRACT.md) – dessen Regeln gelten weiter (keine echten API-Aufrufe in Tests, Mock-Engines, Port 3010, Schlüssel nie ausgeben, kein `git commit`, keine Services installieren).

**Grundsatz:** Alles Gehostete ist hinter `ASKMETRY_HOSTED=1`. Ohne diese Variable verhält sich Askmetry exakt wie bisher (Selbst-Hosting). Jede neue Funktion prüft `isHosted()` aus `@askmetry/core/hosted/config`.

## Produkt (Entscheidungen vom 05.11.2026)

| Angebot | Inhalt | Preis netto (Beta) |
|---|---|---|
| **Schnell-Check** (gratis, ohne E-Mail) | URL → Markenprofil, Wettbewerber, 20 Fragen (Discovery); gemessen: Gemini, Perplexity, Google AI Overviews, Google AI Mode für die ersten 8 Fragen, ChatGPT für die ersten 4, je 1× (36 Antworten), alle KIs parallel; Website-Technikcheck; Maßnahmen. Ziel: 2–3 Minuten | 0 € |
| **Standortbestimmung** (`compact`) | 20 Fragen × 2 Wiederholungen × 6 KIs (ChatGPT, Claude, Gemini, Perplexity, Google AI Overviews, Google AI Mode) = 240 Antworten, bis 3 Wettbewerber, alle Maßnahmen mit Schritten und fertigen Prompts, Quellen, **PDF + E-Mail-Versand** | 99 € (Beta 79 €) |
| **Strategiebericht** (`strategy`) | 60 Fragen in Themen, 2 Wiederholungen × 6 KIs = 720 Antworten, bis 5 Wettbewerber, Quellen je Thema, 30-Tage-Plan, **PDF + E-Mail-Versand** | 299 € (Beta 249 €) |
| **Nachmessung** (`kind = remeasure`) | gleiche Fragen, KI-Suchen (aus dem Messplan des Vorberichts – Berichte von vor der Aufnahme von Perplexity werden ohne Perplexity nachgemessen) und Einstellungen wie der vorige Bericht, Vorher/Nachher-Vergleich, PDF + E-Mail | 39 € / 119 € |

- Nachmessung ist **nicht** im Preis enthalten. 8 Wochen nach einem fertigen Bericht kommt eine einmalige Erinnerungsmail mit Abmeldelink.
- **Nur Unternehmen** (B2B): Häkchen „Ich kaufe als Unternehmer (§ 14 BGB)“ + AGB-Zustimmung vor dem Bezahlen, mit Zeitpunkt in `report`.
- Teaser (Entscheidung 05.11.2026, minimal): groben Sichtbarkeitswert („Stichprobe“, Score-Ring) – **dieselbe Kennzahl wie der Score im Bericht** (Anteil der KI-Antworten mit Nennung): „Genannt in X von Y KI-Antworten“, Spanne (95-%-Wilson, nach außen auf 5er gerundet) und Hinweis, dass der Bericht breiter misst (Entscheidung 05.11.2026 nach synera.ai: Check ca. 25, Bericht 12); unter `CHECK_SCOPE.minResponsesForScore` Antworten kein Wert, simulierte Messungen (Mock) deutlich gekennzeichnet; Fragen mit dem eigenen Markennamen werden im Check nicht gemessen (`orderForCheck`), „n Verbesserungsmaßnahmen gefunden“, **genau 1 Maßnahme vollständig** (Titel, Warum, Schritte; Technik nur vorgezogen, wenn sie mindestens mittlere Wirkung hat oder belegt ist (`evidence.certainty = 'proven'`), sonst die wichtigste eigene Inhalte-Maßnahme, sonst Priorität), die übrigen n−1 gesperrt: **weder Titel noch Text** – nur die Zahl. Dazu die Kaufoptionen, **Strategiebericht als Empfehlung** (30-Tage-Plan), Standortbestimmung als kleinere Alternative. Keine Wettbewerber-Tabelle, keine Quellen, keine Bereichs-Zahlen. Keine erfundenen Zahlen.
- Abo, Agentur-Pakete: später, nicht in Paket 2.
- Perplexity (seit 13.12.2026) ist Standard-KI im Schnell-Check und in beiden Berichten: Agent API mit Websuche (`engines/perplexity.ts`). Perplexity begrenzt Anfragen je Sekunde unabhängig von der Parallelität; der Adapter drosselt deshalb die Anfrage-Starts für den ganzen Prozess (`ASKMETRY_PERPLEXITY_QPS`, Standard 2, `0` = aus). Der Standard für selbst gehostete Workspaces (`workspace.engines`) bleibt ohne Perplexity.

## Umgebungsvariablen (alle optional, außer wo „Pflicht bei HOSTED“)

| Variable | Bedeutung | Standard |
|---|---|---|
| `ASKMETRY_HOSTED` | `1` = gehostete Version an | aus |
| `ASKMETRY_PUBLIC_URL` | öffentliche Basis-URL für Links in Mails/Stripe (Pflicht bei HOSTED) | `BETTER_AUTH_URL` bzw. `http://localhost:3010` |
| `ASKMETRY_CHECKS_ENABLED` | `0` = Notschalter für neue Schnell-Checks | an |
| `ASKMETRY_CHECK_DAILY_BUDGET_USD` | Summe aller Check-Kosten pro Kalendertag (Europe/Berlin); darüber keine neuen Checks | 10 |
| `ASKMETRY_CHECK_LIMIT_PER_IP` / `_PER_EMAIL` | neue Checks je 24 h | 3 / 3 |
| `ASKMETRY_CHECK_DISCOVERIES_PER_HOUR` | neue (nicht gecachte) Checks insgesamt pro Stunde (jeder kostet Discovery + Messung) | 30 |
| `ASKMETRY_CLIENT_IP_HEADER` | Header mit der Client-IP, den der eigene Proxy setzt (z. B. `cf-connecting-ip` hinter Cloudflare). Leer: letzter `x-forwarded-for`-Eintrag (Caddy) | leer |
| `ASKMETRY_CHECK_CACHE_DAYS` | Ergebnis je Domain wiederverwenden | 30 |
| `ASKMETRY_GLOBAL_DAILY_BUDGET_USD` | Notbremse für alle KI-Kosten pro Tag (Checks + Berichte); darüber starten keine neuen Messungen | 150 |
| `ASKMETRY_REPORT_BUDGET_USD_COMPACT` / `_STRATEGY` | Budget-Deckel je Bericht-Arbeitsbereich und Monat | 40 / 120 |
| `ASKMETRY_PAYMENTS` | `stripe` oder `fake` (nur Entwicklung/E2E; in Produktion verboten) | `stripe` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe (Testmodus in Paket 2) | – |
| `STRIPE_PRICE_COMPACT`, `STRIPE_PRICE_STRATEGY`, `STRIPE_PRICE_REMEASURE_COMPACT`, `STRIPE_PRICE_REMEASURE_STRATEGY` | Price-IDs (Einmalzahlung, netto, `tax_behavior: exclusive`) | – |
| `STRIPE_AUTOMATIC_TAX` | `1` = Stripe Tax; sonst fester Steuersatz `STRIPE_TAX_RATE_ID` | aus |
| `ASKMETRY_PRICE_*_CENTS` | Anzeigepreise (COMPACT, STRATEGY, REMEASURE_COMPACT, REMEASURE_STRATEGY) und Listenpreise (`..._LIST_CENTS`) | 7900/24900/3900/11900, Liste 9900/29900 |
| `SMTP_URL` | z. B. `smtps://user:pass@smtp-relay.brevo.com:465` | – (dann Outbox) |
| `MAIL_FROM` | Absender, z. B. `Askmetry <hallo@askmetry.ai>` | `Askmetry <noreply@localhost>` |
| `ASKMETRY_MAIL_OUTBOX` | Ordner: Mails als `.eml` + `.json` ablegen statt senden (Entwicklung, E2E) | ohne SMTP: `./.mail-outbox` |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile am URL-Feld (Start des Checks) und an der optionalen Mail-Benachrichtigung; ohne Schlüssel außerhalb der Produktion übersprungen (Warnung im Log), in Produktion fail-closed | – |
| `ASKMETRY_PERPLEXITY_QPS` | Perplexity-Anfragen, die der Worker je Sekunde startet (alle Messungen zusammen); `0` = keine Drossel. Engine-Einstellung, gilt auch selbst gehostet; gelesen in `engines/perplexity.ts` | 2 |
| `ASKMETRY_MOCK_DELAY_MS` | nur Entwicklung/E2E im Mock-Modus: künstliche Wartezeit je Mock-Abfrage/Discovery-Schritt (Checkliste sichtbar) | 0 |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Betriebs-Meldungen (Kauf, Fehler, Budget) | – |

Konfiguration lesen **nur** über `packages/core/src/hosted/config.ts` (eine Stelle, Standardwerte dort).

## Datenmodell (packages/db/src/schema.ts, Migration 0001)

- `workspace.hosted_kind`: `check` (Arbeitsbereich eines Schnell-Checks, **ohne Mitglieder**) | `customer` (Kunde, Messungen nur über Berichte) | null (selbst gehostet).
- `collection.plan` (jsonb, `CollectionPlan` in runner.ts): `promptIds`, `engines`, `repetitions`, `engineMaxPrompts`, `batch`. `createCollection(wsId, trigger, plan?)`.
- `check_request`: ein Schnell-Check (Token = Zugang zum Teaser). Status: `discovering` → `queued` → `measuring` → `ready` | `failed` | `blocked`; Cache-Treffer sofort `ready`. (`awaiting_email` nur Altbestand aus dem früheren E-Mail-Gate; Bestätigung reiht ihn wie früher ein.) `progress` (jsonb, Migration 0003): Discovery-Schritt `read`/`profile`/`plan` + vorläufiger Markenname für die Checkliste.
- `collection.plan.concurrency` `{ total, perProvider }`: parallele Abfragen (Check: 20 / 8; ohne Angabe 4 / 2).
- `report`: gekaufter Bericht. Status: `pending_payment` → `paid` → `measuring` → `ready` | `failed`; außerdem `canceled`, `refunded`.
- `report_file`: PDF (Base64). `funnel_event`: Kennzahlen. `mail_opt_out`: Abmeldungen.

## Ablauf

1. **Startseite** (`/`, nur HOSTED; sonst wie bisher Weiterleitung): URL-Feld + Cloudflare Turnstile (unsichtbar, solange keine Interaktion nötig ist) → Server Action `startCheckAction` → `startCheck(url, { turnstileToken, ip })` → sofort `/check/<token>`. Schutz statt E-Mail-Gate: Turnstile (zuerst), Limit je IP (IPv6: /64-Präfix), Stundengrenze neuer Checks (Zählen + Einfügen unter `pg_advisory_xact_lock` je IP und global), Tages-Budgets inkl. Reserve für laufende Checks (offene Runs × Schätzkosten + 0,08 $ je Discovery), 30-Tage-Cache je Domain (Treffer → sofort `ready`, keine Mail). Eingereihte Checks, die 15 min keine Messung bekommen (Budget), → `blocked` (`disabled`) + Betriebsmeldung.
2. **Discovery** (Worker, Status `discovering`, bis zu 4 parallel): Website lesen (safe-fetch), Markenprofil (`inferBrandProfile`), dann **ein** Sonnet-Aufruf ohne Websuche: bis 5 Wettbewerber (Name + Domain) und 20 Kundenfragen (Sprache des Checks, ohne eigenen Markennamen, gemischt). Zwischenstände in `check_request.progress`. Legt Arbeitsbereich (`hosted_kind = check`) mit Marken, Thema und Prompts an. Kosten auf `check_request.cost_usd`. → `queued` und im selben Durchgang Messung anlegen.
3. **Messung** (Worker, bis zu 2 Check-Messungen gleichzeitig, vor Berichten): Collection mit Plan `{ promptIds: erste 8, engines: [gemini, perplexity, google_aio, google_ai_mode, chatgpt], repetitions: 1, engineMaxPrompts: { chatgpt: 4 }, concurrency: { total: 12, perProvider: 6 } }` → `measuring`; Maßnahmen wie gewohnt (`finalizeCollection`; im Check-Arbeitsbereich KI-Formulierung in Batches à 5, bis zu 3 gleichzeitig). → `ready`, `summary` berechnen.
4. **Warteansicht** (`/check/<token>`, aktualisiert alle 2 s): Checkliste des Agenten aus echtem Zustand – Website lesen → Marke & Angebot erkennen (Markenname) → Wettbewerber finden (Anzahl) → Kundenfragen formulieren (Anzahl) → ChatGPT / Gemini / Perplexity / AI Overviews / AI Mode (je „x/n Fragen“ aus den Runs) → Antworten auswerten → Maßnahmen ableiten. Optional „Benachrichtige mich per Mail“: E-Mail + Turnstile → Bestätigungsmail (`VERIFY_MAX_SENDS`, Limit je E-Mail) → Link `/check/<token>/bestaetigen?code=…` setzt nur `email_verified_at`. Fertig-Mail „Dein Schnell-Check ist fertig“ nur mit bestätigter Adresse (bei Bestätigung nach dem Fertigwerden sofort).
5. **Teaser** (`/check/<token>`): siehe „Produkt“; Kauf-Buttons für beide Berichte.
6. **Kauf**: angemeldet sein (sonst Registrierung; E-Mail aus dem Check vorbelegt) → Formular B2B + AGB → `createCheckout({ tier, checkId | workspaceSlug, kind })` → Stripe Checkout (`mode: payment`, Rechnung, USt-ID-Feld, Rechnungsadresse Pflicht) bzw. Fake-Checkout. Webhook `checkout.session.completed` → `markReportPaid(sessionId, …)` (idempotent).
7. **Auto-Start** (`/w/<slug>/bericht/<id>`): Fragen und (beim Strategiebericht) Themen bearbeitet der Kunde vor dem Kauf auf der Check-Seite (`check_request.prompts/topics`, übernommen beim Kauf). Nach der Zahlung startet `markReportPaid` → `autoStartReport` die Messung sofort (Strategiebericht: nach den 40 Zusatzfragen im Worker) → Collection mit Plan (Prompts des Berichts, 6 KIs, 2 Wiederholungen, `batch: true`). Scheitert der Start (Budget, laufende Messung, < 5 Fragen), holt der Worker ihn nach bzw. die Seite zeigt den Startknopf. Nachmessung startet direkt mit denselben Prompt-IDs und KI-Suchen wie der Vorbericht.
8. **Fertig** (Worker, nach `finalizeCollection`): PDF erzeugen → `report_file`, Mail mit PDF-Anhang und Link → `ready`. Telegram: Kauf und Fehler.
9. **Erinnerung** (Worker, täglich): 8 Wochen nach `ready_at` einmalig Mail „Zeit für die Nachmessung?“ (nicht bei Abmeldung).

**Arbeitsbereich beim Kauf:** Gehört der Check-Arbeitsbereich noch niemandem, wird er zum Kunden-Arbeitsbereich (`hosted_kind = customer`, Käufer = owner). Sonst wird er kopiert (Marken, Themen, Prompts – keine Messdaten). Ein Kunde kann einen Arbeitsbereich pro Marke haben.

**In Kunden-Arbeitsbereichen (HOSTED) gesperrt:** „Jetzt messen“, Zeitplan, Monatsbudget, Engine-Auswahl, Wiederholungen, neuer Arbeitsbereich per Formular. Stattdessen „Nachmessung kaufen“ / „Bericht kaufen“. Fragen und Wettbewerber sind bearbeitbar, solange kein Bericht misst.

## Module und Zuständigkeiten (Dateien nur in eigenem Bereich ändern)

| Bereich | Dateien | Verantwortlich |
|---|---|---|
| Schema, Migrationen, Runner-Plan, dieser Vertrag | `packages/db/**`, `packages/core/src/runner.ts`, `HOSTED.md` | Lead |
| Hosted-Kern | `packages/core/src/hosted/**` (config, checks, discovery, reports, limits, funnel, notify, stats), Tests in `packages/core/test/**/hosted*` | Backend |
| Worker-Jobs | `apps/worker/src/**` | Backend |
| Mail | `packages/core/src/mail/**` (Mailer + Vorlagen DE/EN) | PDF & Mail |
| PDF | neues Paket `packages/report` (`@askmetry/report`, @react-pdf/renderer) | PDF & Mail |
| Bezahlung | `apps/web/lib/billing/**`, `apps/web/app/api/stripe/**`, `apps/web/app/kasse/**` (Fake-Checkout), `scripts/stripe-setup.ts` | Billing |
| Web-Oberfläche | übrige `apps/web/**` inkl. i18n | Web |
| Rechtstexte | `apps/web/content/legal/*.md` | Recht |
| E2E | `e2e/hosted-flow.mjs` | Lead |

## Schnittstellen (Signaturen sind verbindlich; Stubs liegen bereits an Ort und Stelle)

```ts
// @askmetry/core/hosted/config
isHosted(): boolean; publicUrl(): string; hostedConfig(): HostedConfig  // alle Werte aus der Tabelle oben
// @askmetry/core/hosted/checks
startCheck(input: { url: string; locale: 'de'|'en'; ipHash: string | null }): Promise<{ token: string } | { error: CheckError }>
submitCheckEmail(token: string, email: string): Promise<{ ok: true } | { error: CheckError }>   // schickt Bestätigungsmail
verifyCheckEmail(token: string, code: string): Promise<{ ok: true } | { error: CheckError }>
getCheckView(token: string): Promise<CheckView | null>        // alles, was der Teaser braucht (ohne gesperrte Texte!)
processChecks(opts?): Promise<void>                            // Worker: discovery + Messung anstoßen + fertigstellen + Mails
hashIp(ip: string): string
// @askmetry/core/hosted/reports
prepareReport(input: { userId; tier; kind; checkId?; workspaceId?; amountCents; b2bConfirmedAt; termsAcceptedAt; termsVersion; provider }): Promise<{ reportId; workspaceId; slug }>
attachCheckoutSession(reportId, sessionId): Promise<void>
markReportPaid(input: { sessionId; paymentIntentId?; invoiceId?; amountCents? }): Promise<{ reportId; already: boolean } | null>
markReportCanceled(sessionId): Promise<void>
startReport(reportId, userId): Promise<{ ok: true } | { error: string }>
processReports(opts?): Promise<void>                           // Worker: fertige Messungen → PDF → Mail → ready; Erinnerungen
reportsForWorkspace(workspaceId), getReport(reportId)
// @askmetry/core/hosted/funnel
trackEvent(name, fields?): Promise<void>
// @askmetry/core/hosted/notify
notifyOps(text): Promise<void>                                 // Telegram, still ohne Konfiguration, nie werfen
// @askmetry/core/mail
sendMail({ to, subject, html, text, attachments? }): Promise<void>
mailTemplates.checkVerify / checkReady / reportReady / remeasureReminder / authVerify / authReset  → { subject, html, text }
// @askmetry/report
renderReportPdf(reportId: string): Promise<Buffer>
```

## Qualität

- Jede Datei mit Logik bekommt Tests (vitest; Integrationstests gegen `askmetry_test`). Keine echten API-Aufrufe: Mock-Engines, Fake-Zahlung, Mail-Outbox, KI-Aufrufe über injizierbare Funktionen (wie `ProfileAsker`).
- Sicherheit: Check-Token und Bestätigungscodes mit `crypto.randomBytes`, Codes nur gehasht speichern, Vergleich zeitkonstant. Webhook-Signatur prüfen, Bezahlstatus nur aus dem Webhook (nie aus der Redirect-URL). Mandantenprüfung wie bisher über `requireWorkspace`. Keine personenbezogenen Daten in Logs/Telegram (E-Mail höchstens maskiert).
- Texte: Deutsch (Standard) und Englisch, Leitplanken aus DESIGN.md (answer first, schlicht) und GEO-PLAYBOOK.md (nur realistische Maßnahmen).
