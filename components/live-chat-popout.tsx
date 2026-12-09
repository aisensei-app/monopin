'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// Chrome and Edge can keep a small window above every other window,
// including a full-screen PowerPoint slide show (Document Picture-in-Picture).
// Other browsers get an ordinary pop-up window instead.
type PipApi = { requestWindow(options?: { width?: number; height?: number }): Promise<Window>; window: Window | null };
const pipApi = (): PipApi | undefined => (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture;

export type PopoutKind = 'pip' | 'window';

export function popoutKind(): PopoutKind {
  return typeof window !== 'undefined' && pipApi() ? 'pip' : 'window';
}

// Copies the page's styles into the new window so the comments look the same.
function copyStyles(from: Document, to: Document) {
  for (const sheet of Array.from(from.styleSheets)) {
    try {
      const css = Array.from(sheet.cssRules).map((rule) => rule.cssText).join('\n');
      const style = to.createElement('style');
      style.textContent = css;
      to.head.appendChild(style);
    } catch {
      if (!sheet.href) continue;
      const link = to.createElement('link');
      link.rel = 'stylesheet';
      link.href = sheet.href;
      to.head.appendChild(link);
    }
  }
}

export async function openPopout(title: string): Promise<Window | null> {
  const api = pipApi();
  let win: Window | null = null;
  if (api) {
    try {
      win = await api.requestWindow({ width: 380, height: 560 });
    } catch {
      win = null;
    }
  }
  if (!win) {
    win = window.open('', 'monopin-comments', 'popup,width=420,height=680');
    if (!win) return null;
    win.document.body.replaceChildren();
    win.document.head.replaceChildren();
  }
  win.document.title = title;
  const meta = win.document.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  win.document.head.appendChild(meta);
  copyStyles(document, win.document);
  win.document.documentElement.lang = 'ja';
  win.document.body.className = 'live-popout-body';
  return win;
}

// Renders its children inside the given window and reports when the window closes.
export function PopoutPortal({ win, onClose, children }: { win: Window; onClose: () => void; children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const el = win.document.createElement('div');
    el.className = 'live-popout-root';
    win.document.body.appendChild(el);
    setHost(el);
    const closed = () => closeRef.current();
    win.addEventListener('pagehide', closed);
    win.addEventListener('beforeunload', closed);
    // An ordinary pop-up does not always fire pagehide, so check it as well.
    const timer = window.setInterval(() => { if (win.closed) closed(); }, 1000);
    return () => {
      window.clearInterval(timer);
      win.removeEventListener('pagehide', closed);
      win.removeEventListener('beforeunload', closed);
      el.remove();
    };
  }, [win]);

  return host ? createPortal(children, host) : null;
}
