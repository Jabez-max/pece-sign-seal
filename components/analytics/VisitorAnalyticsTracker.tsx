'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

type AnalyticsEventType = 'page_view' | 'quote_click' | 'inquiry_submit';

const VISITOR_STORAGE_KEY = 'pece_visitor_id_v1';

function getVisitorId(): string | null {
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{16,100}$/.test(existing)) {
      return existing;
    }

    const generated =
      typeof window.crypto?.randomUUID === 'function'
        ? window.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

    window.localStorage.setItem(VISITOR_STORAGE_KEY, generated);
    return generated;
  } catch {
    // Analytics gracefully stays disabled when browser storage is unavailable.
    return null;
  }
}

function isTrackablePath(path: string): boolean {
  return Boolean(path) &&
    !path.startsWith('/admin') &&
    !path.startsWith('/api') &&
    !path.startsWith('/_next');
}

function sendAnalyticsEvent(
  eventType: AnalyticsEventType,
  pagePath: string
): void {
  if (!isTrackablePath(pagePath)) return;

  const visitorId = getVisitorId();
  if (!visitorId) return;

  const payload = {
    eventType,
    pagePath: pagePath.slice(0, 300),
    pageTitle: document.title.slice(0, 160),
    visitorId,
    referrer: document.referrer.slice(0, 2048),
  };

  void fetch('/api/public/analytics/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
    credentials: 'same-origin',
  }).catch(() => {
    // Tracking failures must never interrupt the public website.
  });
}

export default function VisitorAnalyticsTracker() {
  const pathname = usePathname();
  const lastTrackedPath = useRef('');
  const currentPath = useRef(pathname || '/');

  useEffect(() => {
    currentPath.current = pathname || '/';

    if (!pathname || !isTrackablePath(pathname)) return;
    if (lastTrackedPath.current === pathname) return;

    lastTrackedPath.current = pathname;
    sendAnalyticsEvent('page_view', pathname);
  }, [pathname]);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (!isTrackablePath(currentPath.current)) return;
      if (!(event.target instanceof Element)) return;

      const target = event.target.closest<HTMLElement>(
        'a, button, [role="button"], [data-analytics]'
      );
      if (!target) return;

      const href =
        target instanceof HTMLAnchorElement
          ? target.getAttribute('href') || ''
          : '';
      const label = `${target.innerText || ''} ${target.getAttribute('aria-label') || ''}`
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

      const explicitTracking = target.getAttribute('data-analytics') === 'quote';
      const quotationDestination =
        href.includes('/quotation') || href === '#quotation' || href === '/#quotation';
      const quotationLabel =
        /get a quotation|get a quote|request( a)? quotation|request( a)? quote|start an inquiry/.test(label);

      if (explicitTracking || quotationDestination || quotationLabel) {
        sendAnalyticsEvent('quote_click', currentPath.current);
      }
    }

    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, []);

  useEffect(() => {
    if (!document.body) return;

    const seenSuccessElements = new WeakSet<Element>();
    const checkForSuccessfulInquiry = () => {
      document.querySelectorAll('.quote-success').forEach((element) => {
        if (seenSuccessElements.has(element)) return;
        seenSuccessElements.add(element);
        sendAnalyticsEvent('inquiry_submit', currentPath.current);
      });
    };

    checkForSuccessfulInquiry();
    const observer = new MutationObserver(checkForSuccessfulInquiry);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, []);

  return null;
}
