'use server';
// Schnell-Check: optionale Mail (mit freiwilliger Einwilligung in Erinnerung/Tipps), Fragen und Themen vor dem Kauf.
// Berechtigung ist das Check-Token (wer den Link hat). Validierung, Ratenbegrenzung und Speichern macht der Kern.
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { publicUrl } from '@askmetry/core/hosted/config';
import { getI18n } from '@/lib/i18n/server';
import { editCheckQuestions, editCheckTopics, submitCheckEmail, trackBuyClick, verifyCheckEmail, type ListOp } from '@/lib/hosted/data';
import { CHECK_VERIFIED_COOKIE, clientIp, isHosted } from '@/lib/hosted/server';

export type CheckEmailState = { error?: string; ok?: boolean; sentTo?: string } | null;
export type CheckListState = { error?: string; ok?: boolean; list?: string[]; seq?: number } | null;

const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;

export async function submitEmail(_prev: CheckEmailState, f: FormData): Promise<CheckEmailState> {
  const { t } = await getI18n();
  const e = t.check.states.errors;
  if (!isHosted()) return { error: e.not_found };
  const token = String(f.get('token') ?? '');
  const email = String(f.get('email') ?? '').trim().slice(0, 254);
  if (!TOKEN_RE.test(token)) return { error: e.not_found };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: e.invalid_email };
  const turnstileToken = String(f.get('cf-turnstile-response') ?? '') || null;
  // Einwilligung nur bei ausdrücklich gesetztem Häkchen (nie vorangekreuzt)
  const consent = f.get('consent') === 'on';
  let r: Awaited<ReturnType<typeof submitCheckEmail>>;
  try {
    r = await submitCheckEmail(token, email, { turnstileToken, ip: await clientIp(), consent });
  } catch {
    return { error: e.generic }; // z. B. Mailversand fehlgeschlagen – der Kern meldet es dem Betrieb
  }
  if ('error' in r) return { error: r.error === 'rate_limited' ? t.check.notify.rateLimited : e[r.error] ?? e.generic };
  revalidatePath(`/check/${token}`);
  return { ok: true };
}

/**
 * Knopf „E-Mail bestätigen“ auf /check/<token>/bestaetigen: erst dieser POST schließt das Double-Opt-in ab (nie ein GET).
 * Danach zurück zum Check – mit Hinweis bzw. Fehler, den die Check-Seite erklärt.
 */
export async function confirmCheckEmail(f: FormData): Promise<void> {
  const token = String(f.get('token') ?? '');
  const code = String(f.get('code') ?? '').slice(0, 200);
  if (!isHosted() || !TOKEN_RE.test(token)) redirect('/');
  const r = code ? await verifyCheckEmail(token, code) : { error: 'code_invalid' as const };
  // schon bestätigt (zweiter Klick) ist kein Fehler – die Seite zeigt einfach den Stand
  const q = 'ok' in r ? '?bestaetigt=1' : r.error !== 'wrong_state' ? `?fehler=${encodeURIComponent(r.error)}` : '';
  // dieser Browser hat die Adresse bestätigt → nur hier darf die Registrierung die E-Mail vorbelegen
  if ('ok' in r) {
    const secure = publicUrl().startsWith('https:');
    (await cookies()).set(CHECK_VERIFIED_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 3600, secure });
  }
  revalidatePath(`/check/${token}`);
  redirect(`/check/${token}${q}`);
}

/** Funnel `buy_click` für Sprunglinks zu den Kaufoptionen (Leiste, Berichtsvorschau). Nur Quelle und Check – keine Nutzerdaten; der Kern speichert je Check und Quelle höchstens ein Ereignis. */
export async function trackBuyClickAction(token: string, source: 'bar' | 'preview'): Promise<void> {
  if (!isHosted() || typeof token !== 'string' || !TOKEN_RE.test(token)) return;
  if (source !== 'bar' && source !== 'preview') return;
  await trackBuyClick(token, { source }).catch(() => {});
}

/** Eine Änderung an den Fragen (kind=questions) oder Themen (kind=topics) eines fertigen Checks. */
export async function editCheckList(_prev: CheckListState, f: FormData): Promise<CheckListState> {
  const { t } = await getI18n();
  const e = t.check.edit.errors;
  const token = String(f.get('token') ?? '');
  if (!isHosted() || !TOKEN_RE.test(token)) return { error: e.not_found };
  const kind = String(f.get('kind') ?? '');
  const action = String(f.get('action') ?? '');
  const text = String(f.get('text') ?? '').slice(0, 1000);
  const expected = String(f.get('expected') ?? '').slice(0, 1000);
  const index = Number(f.get('index'));
  if (kind !== 'questions' && kind !== 'topics') return { error: e.generic };
  let op: ListOp;
  if (action === 'add') op = { action, text };
  else if (action === 'edit') op = { action, index, expected, text };
  else if (action === 'delete') op = { action, index, expected };
  else return { error: e.generic };
  const r = await (kind === 'questions' ? editCheckQuestions : editCheckTopics)(token, op);
  if ('error' in r) return { error: (kind === 'topics' ? t.check.edit.topicErrors[r.error] : undefined) ?? e[r.error] ?? e.generic };
  revalidatePath(`/check/${token}`);
  return { ok: true, list: r.list, seq: Date.now() };
}
