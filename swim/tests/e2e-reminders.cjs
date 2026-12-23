// Reminders in a real browser: permission, a real notification at the right moment, tap, calendar file.
// The page clock is moved forward, so nothing waits for real time.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const B = process.env.BASE_URL || 'http://localhost:4173/';
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok  -', m); };
(async () => {
  // Full Chromium: the lighter headless shell always refuses notifications.
  const b = await chromium.launch({ channel: 'chromium' });
  const ctx = await b.newContext({ viewport: { width: 393, height: 800 }, acceptDownloads: true, locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });
  await ctx.grantPermissions(['notifications'], { origin: new URL(B).origin });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.clock.install({ time: new Date('2026-12-24T15:30:00+01:00') });
  await p.goto(B + 'icon.svg');
  await p.evaluate(() => localStorage.setItem('swimelite:v1', JSON.stringify({ schemaVersion: 3, profile: { firstName: 'T' }, settings: { onboarded: true }, trainings: [{ id: 'a', kind: 'swim', title: 'Tlen', date: '2026-12-24', time: '17:00', durationMin: 90, status: 'planned', swim: { pool: 'AWF', plannedDistance: 4000, blocks: [] } }] })));
  await p.goto(B + '#/przypomnienia');
  await p.evaluate(() => navigator.serviceWorker.ready);
  const shown = () => p.evaluate(async () => (await (await navigator.serviceWorker.getRegistration()).getNotifications()).map((n) => [n.tag, n.title, n.body, n.data.url]));
  const move = async (min) => { await p.clock.fastForward(min * 60000); await new Promise((r) => setTimeout(r, 400)); };

  ok(await p.getByText('Trening o 17:00').isVisible(), 'upcoming reminders listed');
  await move(1);
  ok((await shown()).length === 0, 'nothing is sent before it is turned on');
  await p.getByRole('button', { name: 'Włącz przypomnienia' }).click();
  await p.getByRole('button', { name: 'Wyślij próbne' }).click();
  await new Promise((r) => setTimeout(r, 400));
  ok((await shown()).some((n) => n[0] === 'test'), 'test notification');
  await move(15);
  ok(!(await shown()).some((n) => n[0].startsWith('training')), '15:46: too early');
  await move(15);
  const n = (await shown()).find((x) => x[0].startsWith('training'));
  ok(n && n[1] === 'Trening o 17:00' && n[2] === 'Tlen · 1 h 30 min · AWF', '16:01: training reminder an hour before');
  await p.evaluate(async () => (await (await navigator.serviceWorker.getRegistration()).getNotifications()).forEach((x) => x.close()));
  await p.reload();
  await move(1);
  ok((await shown()).length === 0, 'not repeated after a restart');
  await p.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'navigate', url: '#/treningi/a' } })));
  await p.waitForFunction(() => location.hash === '#/treningi/a');
  ok(true, 'address from a tapped notification opens the training');

  await p.goto(B + '#/przypomnienia');
  await p.getByLabel('Kiedy').selectOption('30');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Pobierz plik kalendarza' }).click()]);
  const text = fs.readFileSync(await dl.path(), 'utf8');
  ok(dl.suggestedFilename() === 'swim-elite-plan.ics' && text.includes('DTSTART:20261224T170000') && text.includes('TRIGGER:-PT30M'), 'calendar file with the chosen alert');
  await p.getByRole('button', { name: 'Wyłącz' }).click();
  await move(35);
  ok((await shown()).length === 0, 'silent after turning off');
  ok(!errors.length, 'no page errors ' + errors.join());

  // iPhone in Safari, not installed: there is no Notification there
  const ios = await (await b.newContext({ ...devices['iPhone 14 Pro'] })).newPage();
  await ios.addInitScript(() => { delete window.Notification; });
  await ios.goto(B + 'icon.svg');
  await ios.evaluate(() => localStorage.setItem('swimelite:v1', JSON.stringify({ profile: { firstName: 'T' }, settings: { onboarded: true } })));
  await ios.goto(B + '#/przypomnienia');
  await ios.waitForTimeout(400);
  ok(await ios.getByText(/Do ekranu początkowego/).isVisible(), 'iPhone: told to install first');
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
