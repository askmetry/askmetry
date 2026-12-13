import { notFound } from 'next/navigation';
import { ForgotPasswordForm } from '@/components/auth/password-forms';
import { getT } from '@/lib/i18n/server';
import { isHosted } from '@/lib/hosted/server';
import { safeNext } from '@/lib/hosted/safe-next';

export async function generateMetadata() {
  return { title: (await getT()).account.forgot.metaTitle };
}
export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!isHosted()) notFound();
  const sp = await searchParams;
  return <ForgotPasswordForm next={safeNext(typeof sp.next === 'string' ? sp.next : null)} />;
}
