'use client';
import type { ReactNode } from 'react';
import { trackBuyClickAction } from '@/lib/actions/check';

/**
 * Sprunglink zu den Kaufoptionen (#kaufen) mit Funnel-Ereignis `buy_click` – gespeichert vom eigenen Server (Server Action),
 * ohne Drittanbieter-Skript und ohne personenbezogene Daten. Der Sprung selbst funktioniert auch ohne JavaScript.
 */
export function BuyAnchor({ token, source, className, testId, children }: {
  token: string; source: 'bar' | 'preview'; className?: string; testId?: string; children: ReactNode;
}) {
  return (
    <a href="#kaufen" className={className} data-testid={testId}
      onClick={() => { void trackBuyClickAction(token, source).catch(() => {}); }}>
      {children}
    </a>
  );
}
