import { useEffect } from 'react';

/** Applies light / dark / system theme to <html> and keeps the browser chrome colour in sync. */
export function useTheme(pref) {
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const theme = pref === 'system' ? (mq.matches ? 'dark' : 'light') : pref;
      const root = document.documentElement;
      root.dataset.theme = theme;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', theme === 'dark' ? '#000000' : '#f2f2f7');
      const sb = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (sb) sb.setAttribute('content', theme === 'dark' ? 'black-translucent' : 'default');
    };
    apply();
    if (pref !== 'system') return undefined;
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [pref]);
}
