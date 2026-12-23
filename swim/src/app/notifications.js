// Browser side of reminders. Permission belongs to one device, so the on/off switch and the
// list of reminders already shown are kept here and not in the athlete's data.
import { useEffect, useSyncExternalStore } from 'react';
import { dueReminders, nextReminders } from '../lib/reminders.js';
import { navigate } from '../router.jsx';

const KEY = 'swimelite:reminders';
const KEEP = 3 * 86400000;
const listeners = new Set();
let cache = null;

function read() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    return { on: !!d?.on, since: Number(d?.since) || 0, shown: d?.shown && typeof d.shown === 'object' ? d.shown : {} };
  } catch {
    return { on: false, since: 0, shown: {} };
  }
}
function write(next) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable: reminders work until the app is closed */
  }
  cache = next;
  listeners.forEach((l) => l());
}
const device = () => (cache ??= read());
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    cache = null;
    listeners.forEach((l) => l());
  });

/** 'granted' | 'default' | 'denied' | 'install' (iPhone: add to the home screen first) | 'unsupported' */
export function notificationSupport() {
  if ('Notification' in window) return Notification.permission;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return ios ? 'install' : 'unsupported';
}

export function useRemindersOn() {
  const on = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => device().on,
  );
  return on && notificationSupport() === 'granted';
}

/** Has to be called from a tap: browsers ask for permission only then. */
export async function turnOnReminders() {
  const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (permission === 'granted') write({ ...device(), on: true, since: Date.now() });
  return permission;
}
export const turnOffReminders = () => write({ ...device(), on: false });

export async function showNotification({ key, title, body, url = '#/' }) {
  const options = { body, tag: key, icon: './icon-192.png', badge: './icon-192.png', lang: 'pl', data: { url } };
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg?.active) return reg.showNotification(title, options);
  const n = new Notification(title, options);
  n.onclick = () => {
    window.focus();
    navigate(url.replace(/^#/, ''));
    n.close();
  };
  return undefined;
}

/** Shows what is due and waits for the next one. Runs only while the app is open or kept in the background. */
export function useReminderRunner(state, enabled) {
  const on = useRemindersOn() && enabled;

  useEffect(() => {
    if (!on) return undefined;
    let timer;
    const run = () => {
      clearTimeout(timer);
      const now = new Date();
      cache = null; // another tab may have shown some already
      const d = device();
      const due = dueReminders(state, now, d.since, d.shown);
      if (due.length) {
        const shown = Object.fromEntries(Object.entries(d.shown).filter(([, at]) => now - at < KEEP));
        due.forEach((r) => (shown[r.key] = now.getTime()));
        write({ ...d, shown });
        due.forEach((r) =>
          showNotification(r).catch(() => {
            const { [r.key]: _failed, ...rest } = device().shown;
            write({ ...device(), shown: rest });
          }),
        );
      }
      const next = nextReminders(state, now, 1)[0];
      // At least every 15 minutes, because sleeping devices stop long timers.
      timer = setTimeout(run, Math.min(next ? next.at - now + 500 : Infinity, 15 * 60000));
    };
    const onVisible = () => !document.hidden && run();
    run();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [state, on]);

  // A tap on a notification is handled by the service worker, which sends the address here.
  useEffect(() => {
    const onMessage = (e) => e.data?.type === 'navigate' && typeof e.data.url === 'string' && navigate(e.data.url.replace(/^#/, ''));
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, []);
}
