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
- Teaser (Entscheidung 05.11.2026, minimal): groben Sichtbarkeitswert („Stichprobe“, Score-Ring) – **dieselbe Kennzahl wie der Score im Bericht** (Anteil der KI-Antworten mit Nennung): „Genannt in X von Y KI-Antworten“, Spanne (95-%-Wilson, nach außen auf 5er gerundet) und Hinweis, dass der Bericht breiter misst (Entscheidung 05.11.2026 nach synera.ai: Check ca. 25, Bericht 12); unter `CHECK_SCOPE.minResponsesForScore` Antworten kein Wert, simulierte Messungen (Mock) deutlich gekennzeichnet; Fragen mit dem eigenen Markennamen werden im Check nicht gemessen (`orderForCheck`), „n Verbesserungsmaßnahmen gefunden“, **genau 1 Maßnahme vollständig** (Titel, Warum, Schritte; Technik nur vorgezogen, wenn sie mindestens mittlere Wirkung hat oder belegt ist (`evidence.certainty = 'proven'`), sonst die wichtigste eigene Inhalte-Maßnahme, sonst Priorität), die übrigen n−1 gesperrt: **weder Titel noch Text** – nur die Zahl. Dazu die Kaufoptionen, **Strategiebericht als Empfehlung** (30-Tage-Plan), Standortbestimmung als kleinere Alternative. Keine Wettbewerber-Tabelle, keine Quellen. Keine erfundenen Zahlen.
- Teaser, Änderung vom 13.12.2026 (Conversion-Runden 1 und 2, ersetzt „keine Bereichs-Zahlen“ und ordnet die Seite neu): Reihenfolge **Kopf** → **Befunde** (höchstens 2) → **„Warum das zählt“** (zwei Bitkom-Zahlen mit Quelle, ab 60 nur eine Zeile; Zahlen, Sätze und Quelle ausschließlich in `lib/hosted/market-stats.ts`, keine weiteren Statistiken) → Maßnahmen (Zahl, 1 frei) → **gesperrte Berichtsvorschau** „Das steht in deinem Bericht“ mit drei Seiten des Beispielberichts → Kaufoptionen (ab Score 60 Standortbestimmung zuerst, „Empfohlen für deinen Stand“) → **„Ergebnis per Mail sichern“** → eingeklappt Fragen und Themen → Methode. Feste Kaufleiste, solange der Kopf aus dem Bild und die Kaufoptionen noch nicht erreicht sind.
  - **Kopf – ein Signal:** Überschrift je Score-Band (kein Wert / 0 Nennungen / unter 30 / 30–59 / ab 60; Schwellen aus `scoreLevel` in present.ts, Band und Überschrift in `hosted/estimate.ts`. **Regel:** Band und Urteilswort entscheiden sich nach dem Wert, den der Bericht aus denselben Antworten ausweisen würde (`reportScore` = Anteil × 100, gerundet) – nicht nach dem auf 5er gerundeten Anzeigewert des Checks („ca. 30“). 10 von 36 Antworten (27,8 %) sind also „unter 30“ / „Selten sichtbar“, obwohl der Ring „30“ zeigt; Check und Bericht nennen für dieselben Daten nie verschiedene Stufen. Auswahl der Sätze in `headCopy`, apps/web `lib/hosted/teaser.ts`). Im Band 30–59 mit Lücken steht neben dem Ring statt des Urteilsworts „In G von Y Antworten fehlst du“ und der Ring ist akzentblau (Grün erst ab 60); ohne Lücke und ohne genannten Wettbewerber heißt die Überschrift neutral „… wird in KI-Antworten genannt“. X („genannt“), G („fehlst du“) und Y zählen dieselben Antworten (ausgewertet, mit Text – Basis der Summary und des Berichts; „keine KI-Antwort“-Zeilen nur, wenn sie Text tragen), also gilt immer X + G ≤ Y (`pickFindings`, `headCounts`). Darunter höchstens drei Zeilen: „Genannt in X von Y Antworten“, „Meistgenannter Wettbewerber: {Name} (bei n von m Fragen)“, „Stichprobe · wahrscheinlich zwischen …“. Der Hinweis „der Bericht stellt mehr Fragen …“ steht im Methodentext. Nur die Check-Seite – Bericht und Arbeitsbereich behalten ihre Urteilswörter.
  - **Neu sichtbar:** die Anzahl der übrigen Maßnahmen **je Kategorie** sowie **Name und Fragenzahl des meistgenannten Wettbewerbers** (eine Zeile im Kopf: „bei n von m Fragen“; der Name steht ohnehin in den Befunden).
  - **Weiterhin nie im HTML:** Titel und Texte gesperrter Maßnahmen, die Rangliste (Werte aller übrigen Wettbewerber und der eigenen Marke je Wettbewerber/KI-Suche), Quellen. Einzige Ausnahme bei den Ranglistenwerten ist die genannte Fragenzahl des meistgenannten Wettbewerbers. Die Mini-Rangliste der Vorschau ist ein festes Schema (gleichmäßig abgestufte Balken, kein Messwert); die Vorschau bekommt nur Zahlen (`lockedPreview`: Maßnahmen je Kategorie aus dem Check, Wettbewerber und Antworten je Bericht als Obergrenzen aus `REPORT_SCOPE`).
  - **Beispielbericht:** `apps/web/public/beispiel/` (PDF + drei Seitenbilder: je der bedruckte obere Teil einer Seite, 600 px breit), erfundene Marke „Nordwerk“ mit erfundenen Zahlen (`packages/report/src/sample.ts`), jede PDF-Seite trägt „Beispiel · erfundene Marke und Zahlen“ (Renderer-Option `mark`). Neu erzeugen: `pnpm --filter @askmetry/report sample` (ohne Datenbank; Bilder per `scripts/pdf-pages.swift`, macOS). Links „Beispielbericht ansehen (PDF)“ (Vorschau, Kaufkarten, Preise der Startseite) führen über `/beispielbericht`, das den Klick zählt und zum PDF weiterleitet.
  - **Lesbarkeit (UX-Durchgang 13.12.2026; Regel: Erklärtext kürzen, Belege und Kennzeichnungen nie – Struktur vor Prosa, Details hinter `<details>`):** Befundkarten gegliedert statt ausformuliert (Frage als Zitat, „<KI-Suche> nennt“ + Marken als Chips + „dich nicht“); Kaufkarten mit drei beschrifteten Zeilen in gleicher Reihenfolge (30-Tage-Plan · Fragen · Wettbewerber, Zahlen aus `REPORT_SCOPE`), das Gemeinsame einmal darunter („In beiden Berichten“); die Methode („So ist diese Zahl entstanden“) steht eingeklappt in einem `<details>` am Seitenende, der Hinweis, dass der Berichtswert abweichen kann, offen als kleine Zeile unter den Kaufkarten; die Vorschauzeile zu den Wettbewerbern nennt keinen Umfang mehr (steht an den Kaufkarten), die Zeile zu den Antworten weiter „bis zu …“. Kaufseite am Handy: Preis und Bestellformular vor „Das ist enthalten“.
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
- Funnel der Ergebnisseite und Kaufstrecke (`funnel_event.name`, nur serverseitig; in `props` stehen nie Name, Adresse oder IP im Klartext – wohl aber bis zu 7 Tage lang Schlüssel-Hashes davon: `props.to` (Zieladresse der Bestätigungsmail) und `props.via` (IP) an `check_email_submitted` bzw. `sample_report_opened` für die 24-h-Grenzen; pseudonyme Daten, die `purgeExpiredData` nach 7 Tagen entfernt): `result_viewed` (einmal je Check, `props.band` = none|zero|low|mid|high), `result_email_submitted` (Adresse auf der fertigen Ergebnisseite; zusätzlich zu `check_email_submitted`), `buy_click` (einmal je Check und `props.source` = bar|preview|card, bei card mit `props.tier`), `signup_started` (einmal je Check), `signup_done` (einmal je Konto, aus dem Hook der Kontoanlage; **trägt `user_id`** und damit einen Personenbezug – wie `checkout_started` und `report_paid`), `sample_report_opened` (`props.source` = preview|card einmal je Check, home einmal je IP-Schlüssel und Tag), danach wie bisher `checkout_opened` → `checkout_started` → `report_paid`. Einmal-Ereignisse schreibt `trackEventOnce` (Prüfen und Einfügen unter Advisory-Sperre, Index `funnel_event_check_idx` auf `(check_id, name)`, Migration 0005; Schlüssel, die der PII-Filter entfernen würde, lehnt es in Entwicklung und Tests mit einem Fehler ab).

## Ablauf

1. **Startseite** (`/`, nur HOSTED; sonst wie bisher Weiterleitung): URL-Feld + Cloudflare Turnstile (unsichtbar, solange keine Interaktion nötig ist) → Server Action `startCheckAction` → `startCheck(url, { turnstileToken, ip })` → sofort `/check/<token>`. Schutz statt E-Mail-Gate: Turnstile (zuerst), Limit je IP (IPv6: /64-Präfix), Stundengrenze neuer Checks (Zählen + Einfügen unter `pg_advisory_xact_lock` je IP und global), Tages-Budgets inkl. Reserve für laufende Checks (offene Runs × Schätzkosten + 0,08 $ je Discovery), 30-Tage-Cache je Domain (Treffer → sofort `ready`, keine Mail). Eingereihte Checks, die 15 min keine Messung bekommen (Budget), → `blocked` (`disabled`) + Betriebsmeldung.
2. **Discovery** (Worker, Status `discovering`, bis zu 4 parallel): Website lesen (safe-fetch), Markenprofil (`inferBrandProfile`), dann **ein** Sonnet-Aufruf ohne Websuche: bis 5 Wettbewerber (Name + Domain) und 20 Kundenfragen (Sprache des Checks, ohne eigenen Markennamen, gemischt). Zwischenstände in `check_request.progress`. Legt Arbeitsbereich (`hosted_kind = check`) mit Marken, Thema und Prompts an. Kosten auf `check_request.cost_usd`. → `queued` und im selben Durchgang Messung anlegen.
3. **Messung** (Worker, bis zu 2 Check-Messungen gleichzeitig, vor Berichten): Collection mit Plan `{ promptIds: erste 8, engines: [gemini, perplexity, google_aio, google_ai_mode, chatgpt], repetitions: 1, engineMaxPrompts: { chatgpt: 4 }, concurrency: { total: 12, perProvider: 6 } }` → `measuring`; Maßnahmen wie gewohnt (`finalizeCollection`; im Check-Arbeitsbereich KI-Formulierung in Batches à 5, bis zu 3 gleichzeitig). → `ready`, `summary` berechnen.
4. **Warteansicht** (`/check/<token>`, aktualisiert alle 2 s): Checkliste des Agenten aus echtem Zustand – Website lesen → Marke & Angebot erkennen (Markenname) → Wettbewerber finden (Anzahl) → Kundenfragen formulieren (Anzahl) → ChatGPT / Gemini / Perplexity / AI Overviews / AI Mode (je „x/n Fragen“ aus den Runs) → Antworten auswerten → Maßnahmen ableiten. Optional „Benachrichtige mich per Mail“: E-Mail + Turnstile → Bestätigungsmail (`VERIFY_MAX_SENDS`, Limit je E-Mail) → Link `/check/<token>/bestaetigen?code=…` setzt nur `email_verified_at`. Fertig-Mail „Dein Schnell-Check ist fertig“ nur mit bestätigter Adresse (bei Bestätigung nach dem Fertigwerden sofort). Dasselbe Formular steht als **„Ergebnis per Mail sichern“** auf der fertigen Ergebnisseite (hinter den Kaufoptionen), solange keine Adresse bestätigt ist und der Check höchstens `CHECK_SAVE_DAYS` (7) Tage fertig ist – danach ist die Karte weg und `submitCheckEmail` lehnt ab (`checkEmailOpen`, `CheckView.emailOpen`). Gleiche Einwilligung und Turnstile; bei Cache-Treffern wird `ready_mail_sent_at` zurückgesetzt, damit die Fertig-Mail nach der Bestätigung kommt; daneben „Link kopieren“. **Versandgrenzen der Bestätigungsmail:** 60 s Sperrfrist und `VERIFY_MAX_SENDS` je Check, dazu je Zieladresse `ASKMETRY_CHECK_LIMIT_PER_EMAIL` und je IP `CHECK_VERIFY_MAILS_PER_IP` (10) Mails in 24 h über alle Checks – gezählt in `funnel_event` (`check_email_submitted`, `props.to`/`props.via` = Schlüssel-Hashes von Adresse und IP, nie Klartext; die Hashes werden nach 7 Tagen entfernt). Ein überschriebener Check setzt die Zählung also nicht zurück. **Bestätigung nie per GET:** Der Link `/check/<token>/bestaetigen?code=…` zeigt eine Seite mit dem Knopf „E-Mail bestätigen“; erst dessen POST (`confirmCheckEmail`) setzt `email_verified_at` (Mail-Scanner rufen Links ab) – und nur, wenn noch genau der geprüfte Code am Check hängt (wird inzwischen eine andere Adresse eingetragen, bestätigt der alte Link nichts). Unbestätigte Adressen werden 7 Tage nach dem Versand der Bestätigungsmail gelöscht (nicht nach dem Start des Checks), damit ein Link vom 7. Tag seine 24 h gilt. Abgelaufene oder ungültige Links erklärt die Check-Seite, auch im fertigen Zustand. Die Fertig-Mail wird nach einem Versandfehler einen Tag lang wiederholt – gerechnet ab dem späteren von Fertigwerden und Bestätigung. Die Erinnerung (nur mit Einwilligung) geht 24 h nach dem späteren von Fertigwerden und Bestätigung raus.
   **Inhalt der Mails:** Die Fertig-Mail nennt das Ergebnis (Betreff „{Marke}: in X von Y KI-Antworten genannt“, Überschrift des Score-Bands, Zahl der Lücken, Zahl der Maßnahmen – nie Titel gesperrter Maßnahmen – und einen Link „Alle Maßnahmen im Bericht – ab …“). Die Berichtsmail nennt Score, „in X von Y“ und den Titel der Maßnahme, die im PDF an erster Stelle steht (`firstTopRecommendation`, eine Stelle für PDF und Mail). Die Erinnerungsmail trägt den konkreten Befund als Überschrift. Simulierte Messungen (Mock) tragen „[Simuliert]“ im Betreff und in allen drei Mails denselben Hinweis im Text.
5. **Teaser** (`/check/<token>`): siehe „Produkt“; Kauf-Buttons für beide Berichte.
6. **Kauf**: angemeldet sein (sonst Registrierung; E-Mail aus dem Check vorbelegt). **Kein Wechsel ins Postfach** (seit 13.12.2026, nur HOSTED): Die Registrierung fragt nur E-Mail und Passwort (Name = Teil vor dem @), meldet sofort an und führt direkt zum Kaufformular; aus der Kaufstrecke zeigt sie „Schritt 1 von 3“, Produkt, Domain und Preis. Die Bestätigungsmail geht weiter raus (`sendOnSignUp`), sperrt aber nichts (`requireEmailVerification` ist aus); der Link bestätigt die Adresse auch später, **meldet aber niemanden an** (`autoSignInAfterVerification` aus – bei einer vertippten Adresse landet der Link bei einer fremden Person; wer in dem Browser schon angemeldet ist, bleibt es). Das Kaufformular zeigt die Lieferadresse deutlich („Der Bericht geht an …“) und, solange unbestätigt, den Hinweis auf die Bestätigungsmail; „Andere Adresse verwenden“ (abmelden und neu registrieren) gibt es nur beim Kauf aus einem Check, nicht bei Nachmessungen im eigenen Arbeitsbereich. Adresse schon vergeben: mit passendem Passwort wird einfach angemeldet, sonst erscheint ein Hinweis mit Links zu Anmeldung und Passwort-Reset (es wird keine Mail verschickt). **Bewusst in Kauf genommen:** Dieser Hinweis verrät, dass es zu der Adresse schon ein Konto gibt – das lässt sich nicht vermeiden, wenn eine neue Adresse sofort angemeldet wird (neutral antworten könnte nur die Pflicht-Bestätigung per Mail). Gebremst wird das Ausprobieren von Adressen nur durch die Ratenbegrenzung von better-auth. Berichte und die Nachmessungs-Erinnerung gehen an die Konto-Adresse, auch wenn sie unbestätigt ist; die Werbe-Einwilligung des Schnell-Checks bleibt davon getrennt (eigenes Double-Opt-in am Check). Selbst gehostet unverändert. Dann → Formular B2B + AGB → `createCheckout({ tier, checkId | workspaceSlug, kind })` → Stripe Checkout (`mode: payment`, Rechnung, USt-ID-Feld, Rechnungsadresse Pflicht) bzw. Fake-Checkout. Webhook `checkout.session.completed` → `markReportPaid(sessionId, …)` (idempotent).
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
