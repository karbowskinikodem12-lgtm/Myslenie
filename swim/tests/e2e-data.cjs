// Data safety, dependencies between modules and the newer screens, in a real browser.
// Run next to e2e.cjs (same server). Every scenario has its own empty browser profile.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const B = process.env.BASE_URL || 'http://localhost:4173/';
const KEY = 'swimelite:v1';
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv'); };
const base = (x = {}) => ({ schemaVersion: 1, profile: { firstName: 'T' }, settings: { onboarded: true }, trainings: [], results: [], competitions: [], events: [], ...x });
const sw = (id, n, x = {}) => ({ id, kind: 'swim', title: id, date: iso(n), time: '17:00', durationMin: 90, status: 'planned', swim: { poolLength: 50, plannedDistance: 5000, actualDistance: null, strokes: [], blocks: [] }, ...x });
const done = (id, n, m = 4000, x = {}) => sw(id, n, { status: 'done', swim: { poolLength: 50, plannedDistance: 5000, actualDistance: m, strokes: [], blocks: [] }, ...x });

const scenarios = {
  async 'series: weekday repeats, edit and delete of the following ones'({ p, go, get, ok }) {
    await go('/treningi');
    await p.getByRole('button', { name: 'Dodaj trening', exact: true }).click();
    await p.getByLabel('Nazwa').first().fill('Seria');
    const first = iso(1);
    await p.getByLabel('Data', { exact: true }).fill(first);
    await p.locator('.sheet').getByRole('button', { name: 'Co tydzień' }).click();
    await p.locator('.weekday-pick button').nth((new Date(iso(3)).getDay() + 6) % 7).click();
    await p.getByLabel('Do dnia').fill(iso(1 + 14));
    await p.getByRole('button', { name: 'Dodaj', exact: true }).click();
    await p.waitForTimeout(500);
    let t = (await get()).trainings.sort((a, b) => a.date.localeCompare(b.date));
    const wd = new Set(t.slice(1).map((x) => new Date(x.date).getDay()));
    ok(t.length === 5 && wd.size === 2, `5 sessions on 2 weekdays (${t.length}/${wd.size})`);
    await go('/treningi/' + t[1].id);
    await p.getByRole('button', { name: 'Zmień termin' }).first().click();
    await p.getByLabel('Godzina').fill('06:15');
    await p.getByRole('button', { name: 'Przenieś' }).click();
    await p.locator('.action-sheet').getByRole('button', { name: /^Ten i / }).click();
    await p.waitForTimeout(500);
    t = (await get()).trainings.sort((a, b) => a.date.localeCompare(b.date));
    ok(t[0].time === '17:00' && t.slice(1).every((x) => x.time === '06:15'), 'time changed from the chosen session on');
    await p.getByRole('button', { name: 'Usuń trening' }).click();
    await p.locator('.action-sheet').getByRole('button', { name: /^Ten i / }).click();
    await p.waitForTimeout(500);
    ok((await get()).trainings.length === 1, 'following sessions deleted');
    await p.getByRole('button', { name: 'Cofnij' }).click();
    await p.waitForTimeout(300);
    ok((await get()).trainings.length === 5, 'and brought back with undo');
  },
  seed_sched: base({ trainings: [sw('zajety', 8, { time: '17:00' })] }),
  async 'fixed schedule: create, edit, keep manual changes, pause, delete with undo'({ p, go, get, ok }) {
    const wd = (n) => (new Date(iso(n)).getDay() + 6) % 7;
    const mine = async () => (await get()).trainings.filter((t) => t.scheduleId).sort((a, b) => a.date.localeCompare(b.date));
    await go('/grafiki');
    await p.getByRole('button', { name: 'Nowy grafik' }).click();
    await p.getByRole('button', { name: 'Dodaj', exact: true }).click();
    ok(await p.getByText('Wybierz co najmniej jeden dzień').isVisible(), 'empty schedule refused');
    const slot = p.locator('.sheet .weekday-pick').first();
    await slot.locator('button').nth(wd(1)).click();
    await slot.locator('button').nth(wd(3)).click();
    await p.getByLabel('Godzina').fill('17:00');
    await p.getByLabel('Dystans planowany').fill('4000');
    await p.getByRole('button', { name: 'Dodaj', exact: true }).click();
    await p.waitForTimeout(600);
    let t = await mine();
    ok(t.length === 23 && !t.some((x) => x.date === iso(8)), `12 weeks x 2, taken slot skipped (${t.length})`);
    await go('/kalendarz?view=day&d=' + iso(10));
    ok(await p.getByText('17:00').first().isVisible(), 'visible in the calendar');

    // one session changed by hand, one deleted
    const [custom, gone] = [t[2], t[3]];
    await go('/treningi/' + custom.id);
    await p.getByRole('button', { name: 'Zmień termin' }).first().click();
    await p.getByLabel('Godzina').fill('09:00');
    await p.getByRole('button', { name: 'Przenieś' }).click();
    await p.waitForTimeout(400);
    await go('/treningi/' + gone.id);
    await p.getByRole('button', { name: 'Usuń trening' }).click();
    await p.locator('.action-sheet').getByRole('button', { name: 'Usuń' }).click();
    await p.waitForTimeout(400);
    await go('/grafiki');
    await p.getByRole('button', { name: 'Edytuj' }).click();
    await p.getByLabel('Godzina').fill('18:30');
    await p.getByRole('button', { name: 'Zapisz' }).click();
    await p.waitForTimeout(600);
    t = await mine();
    ok(t.find((x) => x.id === custom.id).time === '09:00' && t.filter((x) => x.id !== custom.id).every((x) => x.time === '18:30'), 'new hour everywhere except the session changed by hand');
    ok(!t.some((x) => x.id === gone.id), 'deleted session does not return');
    await p.reload();
    await p.waitForTimeout(500);
    ok((await mine()).length === t.length, 'no duplicates after a restart');

    await p.getByRole('button', { name: 'Wstrzymaj' }).click();
    await p.locator('.action-sheet').getByRole('button', { name: 'Wstrzymaj' }).click();
    await p.waitForTimeout(500);
    ok((await mine()).length === 1, 'pausing clears the plan, the manual one stays');
    await p.getByRole('button', { name: 'Wznów' }).click();
    await p.waitForTimeout(500);
    const n = (await mine()).length;
    ok(n >= 22, `resumed (${n})`);
    await p.getByRole('button', { name: 'Edytuj' }).click();
    await p.getByRole('button', { name: 'Usuń grafik' }).click();
    await p.locator('.action-sheet').getByRole('button', { name: /z planu/ }).click();
    await p.waitForTimeout(600);
    let s = await get();
    ok(!s.schedules.length && s.trainings.length === 1, 'schedule deleted with its sessions');
    await p.getByRole('button', { name: 'Cofnij' }).click();
    await p.waitForTimeout(400);
    s = await get();
    ok(s.schedules.length === 1 && (await mine()).length === n, 'and restored with undo');
  },
  seed_edit: base({ trainings: [done('a', -40, 4000, { notes: 'x' })] }),
  async 'edit: an old entry updates calories, distance, statistics'({ p, go, get, ok }) {
    await go('/treningi/a');
    await p.getByRole('button', { name: 'Edytuj', exact: true }).last().click();
    await p.getByLabel('Dystans wykonany').fill('6200');
    await p.getByLabel('Spalone kalorie').fill('810');
    await p.getByRole('button', { name: 'Zapisz' }).click();
    await p.waitForTimeout(500);
    const t = (await get()).trainings[0];
    ok(t.swim.actualDistance === 6200 && t.calories === 810 && t.notes === 'x' && t.date === iso(-40), 'saved, other fields unchanged');
    await go('/statystyki?okres=all');
    ok(await p.getByText('6,2').first().isVisible(), 'statistics show the new distance');
    ok(await p.getByText('wpisane w 1 z 1').isVisible(), 'calories coverage');
  },
  seed_journal: base({ trainings: [done('woda', -3), sw('silownia', -4, { kind: 'dry', status: 'done', swim: undefined, dry: { category: 'gym', exercises: [] } }), done('dawno', -80)] }),
  async 'journal: filters survive opening an entry and going back'({ p, go, ok }) {
    await go('/treningi?tab=dziennik');
    ok((await p.locator('.lrow .ltitle').count()) === 3, 'whole history');
    await p.getByRole('button', { name: 'Na sucho', exact: true }).click();
    ok((await p.locator('.lrow .ltitle').count()) === 1, 'filtered by kind');
    await p.locator('.lrow .ltitle').first().click();
    await p.waitForTimeout(300);
    await p.locator('.back-link').last().click();
    await p.waitForTimeout(300);
    ok((await p.locator('.lrow .ltitle').count()) === 1 && p.url().includes('kind=dry'), 'filter kept after going back');
    await p.getByRole('button', { name: 'Wyczyść filtry' }).click();
    await p.getByLabel('Szukaj treningów').fill('dawno');
    await p.waitForTimeout(500);
    ok((await p.locator('.lrow .ltitle').count()) === 1, 'search');
  },
  seed_backup: base({ trainings: [done('stary', -3)] }),
  async 'backups: delete all, restore the automatic copy, merge a file'({ p, go, get, ok }) {
    await go('/ustawienia');
    await p.getByText('Usuń wszystkie dane').click();
    await p.locator('.action-sheet').getByRole('button', { name: 'Usuń wszystko' }).click();
    await p.waitForTimeout(700);
    ok(!(await get())?.trainings?.length, 'data erased');
    const skip = p.getByRole('button', { name: 'Pomiń' });
    if (await skip.count()) await skip.click();
    await go('/ustawienia');
    await p.getByText('Przed usunięciem danych').first().click();
    await p.getByRole('button', { name: 'Przywróć tę kopię' }).click();
    await p.waitForTimeout(700);
    ok((await get()).trainings[0]?.id === 'stary', 'restored from the automatic copy');
    const file = `${require('os').tmpdir()}/swim-e2e-${process.pid}.json`;
    fs.writeFileSync(file, JSON.stringify({ app: 'swim-elite-pro', ...base({ trainings: [done('nowy', -1)] }) }));
    await p.locator('input[type=file]').setInputFiles(file);
    await p.locator('.action-sheet').getByRole('button', { name: 'Scal z obecnymi danymi', exact: true }).click();
    await p.waitForTimeout(700);
    fs.unlinkSync(file);
    ok((await get()).trainings.map((t) => t.id).sort().join() === 'nowy,stary', 'file merged with current data');
  },
  seed_corrupt: '{"trainings":[{"id":"a"',
  async 'corrupted save: kept, a fresh start is offered'({ p, go, ok }) {
    await go('/');
    ok(await p.getByText('Nie udało się odczytać danych').isVisible(), 'recovery screen');
    ok((await p.evaluate((k) => localStorage.getItem(k), KEY)) === '{"trainings":[{"id":"a"', 'nothing overwritten');
    await p.getByRole('button', { name: /Zacznij od nowa/ }).click();
    await p.waitForTimeout(500);
    ok(await p.evaluate(() => Object.keys(localStorage).some((k) => localStorage.getItem(k) === '{"trainings":[{"id":"a"')), 'broken text set aside');
  },
  async 'wellness: one entry a day, edit, undo delete'({ p, go, get, ok }) {
    await go('/samopoczucie');
    await p.getByRole('button', { name: 'Zapisz, jak się czujesz' }).click();
    await p.getByRole('button', { name: 'Zapisz', exact: true }).click();
    ok(await p.getByText('Uzupełnij co najmniej jedno pole').isVisible(), 'empty entry refused');
    await p.getByRole('button', { name: 'Energia: 4' }).click();
    await p.getByLabel('Długość snu').fill('8,5');
    await p.getByRole('button', { name: 'Zapisz', exact: true }).click();
    await p.waitForTimeout(500);
    let w = (await get()).wellness;
    ok(w.length === 1 && w[0].sleepHours === 8.5 && w[0].energy === 4, 'saved');
    await p.getByRole('button', { name: 'Zmień wpis' }).click();
    await p.getByRole('button', { name: 'Usuń wpis' }).click();
    await p.locator('.action-sheet').getByRole('button', { name: 'Usuń' }).click();
    await p.waitForTimeout(500);
    ok(!(await get()).wellness.length, 'deleted');
    await p.getByRole('button', { name: 'Cofnij' }).click();
    await p.waitForTimeout(300);
    ok((await get()).wellness.length === 1, 'undone');
  },
  seed_prep: base({ competitions: [{ id: 'c', name: 'Mistrzostwa', startDate: iso(9), endDate: '', poolLength: 50, priority: 'main' }], trainings: [done('t', -5)], results: [{ id: 'r0', eventId: '200fly', pool: 50, date: iso(-60), timeMs: 130000, competitionId: '' }, { id: 'r', competitionId: 'c', eventId: '200fly', pool: 50, date: iso(9), startTime: '', timeMs: null }] }),
  async 'competition: preparation panel, checklist, countdown without an hour'({ p, go, get, ok }) {
    await go('/zawody/c');
    ok(await p.getByText('dodaj godzinę startu').first().isVisible(), 'only days are counted without a start time');
    ok(await p.getByText(/rekord 2:10\.00/).isVisible(), 'own record shown');
    await p.getByText('Wstaw typową listę').click();
    await p.getByRole('checkbox').first().click();
    await p.waitForTimeout(300);
    const c = (await get()).competitions[0];
    ok(c.checklist.length === 8 && c.checklist[0].done, 'checklist saved');
  },
  async 'calendar: repeated and multi-day events, category filter'({ p, go, get, ok }) {
    const add = async () => {
      await p.locator('.page-head').getByRole('button', { name: /Dodaj/ }).first().click();
      await p.locator('.action-sheet').getByRole('button', { name: /wydarzenie|odpoczynek/i }).first().click();
      await p.waitForTimeout(300);
    };
    await go('/kalendarz');
    await add();
    await p.getByLabel('Nazwa').fill('Obóz');
    await p.getByLabel('Koniec (kilka dni)').fill(iso(3));
    await p.locator('.sheet').getByRole('button', { name: 'Dodaj', exact: true }).click();
    await p.waitForTimeout(500);
    await go('/kalendarz?view=day&d=' + iso(2));
    ok(await p.getByText('Obóz').first().isVisible(), 'visible on a middle day');
    await go('/kalendarz?view=day&d=' + iso(4));
    ok((await p.getByText('Obóz').count()) === 0, 'not visible after the end');
    await go('/kalendarz?view=day&d=' + iso(2) + '&f=swim');
    ok((await p.getByText('Obóz').count()) === 0, 'filter hides other categories');
    await go('/kalendarz');
    await add();
    await p.getByLabel('Nazwa').fill('Fizjo');
    await p.locator('.sheet').getByRole('button', { name: 'Co tydzień' }).click();
    await p.getByLabel('Do dnia').fill(iso(21));
    await p.locator('.sheet').getByRole('button', { name: 'Dodaj', exact: true }).click();
    await p.waitForTimeout(500);
    ok((await get()).events.filter((e) => e.title === 'Fizjo').length === 4, 'event repeated weekly');
  },
  seed_import: base({ results: [{ id: 'old', eventId: '50free', pool: 50, date: '2024-03-14', timeMs: 24510 }, { id: 'start', eventId: '100free', pool: 50, date: '2024-03-15', startTime: '10:00', round: 'final', timeMs: null }] }),
  async 'import from SwimRankings: paste, choose, add, undo'({ p, go, get, ok }) {
    const paste = (html, text) => p.getByLabel('Skopiowana strona').evaluate((el, [h, t]) => {
      const d = new DataTransfer();
      if (h) d.setData('text/html', h);
      d.setData('text/plain', t);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
    }, [html, text]);
    const tr = (event, course, time, date, city, meet) => `<tr class="athleteBest0"><td class="event"><a href="?x">${event}</a></td><td class="course">${course}</td><td class="time"><a href="?id=1">${time}</a></td><td class="code">600</td><td class="date">${date}</td><td class="city"><a href="?m" title="${meet}">${city}</a></td></tr>`;
    // Menu, nested layout tables and tooltips, like on the site.
    const html = `<select><option>50m Freestyle</option><option>100m Freestyle</option></select><table><tr><td><table class="athleteBest"><tr><th>Event</th><th>Course</th><th>Time</th><th>Pts.</th><th>Date</th><th>City</th></tr>${tr('50m Freestyle', '50m', '24.51', '14&nbsp;Mar&nbsp;2024', 'Lublin', 'Grand Prix')}${tr('100m Freestyle', '50m', '54.10', '15&nbsp;Mar&nbsp;2024', 'Lublin', 'Grand Prix')}${tr('200m Butterfly', '25m', '2:01.30', '30&nbsp;Nov&nbsp;2023', 'Łódź', 'MP Juniorów')}${tr('50m Backstroke', '25m', '27.40', '1&nbsp;Dec&nbsp;2023', 'Łódź', 'MP Juniorów')}</table></td></tr></table><img src=x onerror="document.title='hacked'">`;
    await go('/wyniki');
    const open = () => p.getByText('Import ze SwimRankings').click();
    await open();
    await paste('', 'to nie są wyniki');
    ok(await p.getByText('Nie znaleziono wyników').isVisible(), 'other text is refused');
    await paste(html, 'tekst');
    ok(await p.getByText('Znaleziono 4 wyniki. Już zapisane: 1.').isVisible() && await p.getByText('uzupełni zaplanowany start').isVisible(), 'found, with the saved one recognised');
    ok((await get()).results.length === 2, 'nothing saved before the confirmation');
    await p.locator('.sheet').getByRole('button', { name: /50 m grzbietowym/ }).click();
    await p.getByRole('button', { name: 'Dodaj 2', exact: true }).click();
    await p.waitForTimeout(500);
    let s = await get();
    const fly = s.results.find((r) => r.eventId === '200fly');
    ok(s.results.length === 3 && fly.timeMs === 121300 && fly.pool === 25 && fly.competitionName === 'MP Juniorów, Łódź', 'new result with the meet name');
    ok(s.results.find((r) => r.id === 'start').timeMs === 54100 && s.customEvents.length === 0, 'start filled in, skipped one left out');
    await p.getByRole('button', { name: 'Cofnij' }).click();
    await p.waitForTimeout(400);
    s = await get();
    ok(s.results.length === 2 && s.results.find((r) => r.id === 'start').timeMs === null, 'undo');
    await open();
    await paste(html, 'tekst');
    await p.getByRole('button', { name: 'Dodaj 3', exact: true }).click();
    await p.waitForTimeout(500);
    s = await get();
    ok(s.results.length === 4 && s.customEvents[0]?.id === '50back', 'missing event added');
    await open();
    await paste(html, 'tekst');
    ok(await p.getByText('Wszystko już masz').isVisible() && await p.getByRole('button', { name: 'Dodaj', exact: true }).isDisabled(), 'pasted again: nothing to add');
    await p.getByRole('button', { name: 'Wklej inną stronę' }).click();
    await paste('', '1:59.00\t700\t1 Mar 2025\tGdynia');
    await p.getByLabel('Konkurencja').selectOption('200fly');
    await p.locator('.sheet').getByRole('button', { name: '50 m', exact: true }).click();
    await p.getByRole('button', { name: 'Dodaj 1', exact: true }).click();
    await p.waitForTimeout(500);
    ok((await get()).results.some((r) => r.timeMs === 119000 && r.eventId === '200fly' && r.pool === 50), 'missing event and pool chosen by hand');
    ok((await p.title()) !== 'hacked', 'code in the pasted page does not run');
  },
  seed_resultsFile: base({ schemaVersion: 3, profile: { firstName: 'Ola', birthDate: '2010-05-05' } }),
  async 'restore of a results-only file asks first and keeps the profile'({ p, go, get, ok }) {
    await go('/ustawienia');
    const file = { app: 'swim-elite-pro', schemaVersion: 3, trainings: [], results: [{ id: 'res_x', eventId: '100breast', pool: 25, date: '2026-01-02', timeMs: 75000 }] };
    await p.locator('input[type=file]').setInputFiles({ name: 'w.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
    await p.getByRole('button', { name: 'Scal z obecnymi danymi', exact: true }).click();
    await p.waitForTimeout(600);
    const s = await get();
    ok(s.results.length === 1 && s.profile.firstName === 'Ola' && s.profile.birthDate === '2010-05-05' && s.seasons.length === 1, 'result added, profile and season unchanged');
  },
  seed_screens: base({ trainings: Array.from({ length: 90 }, (_, i) => done('t' + i, -i * 2, 3000 + i * 10, { title: 'Bardzo długa nazwa jednostki treningowej z wieloma szczegółami' })), results: [{ id: 'r1', eventId: '200fly', pool: 50, date: iso(-100), timeMs: 130000, competitionId: '' }, { id: 'r2', eventId: '200fly', pool: 50, date: iso(-20), timeMs: 128500, competitionId: '' }] }),
  async 'every screen opens, no overflow, no errors'({ p, go, ok }) {
    await p.setViewportSize({ width: 320, height: 700 });
    const bad = [];
    const routes = ['/', '/kalendarz', '/kalendarz?view=week', '/kalendarz?view=day', '/treningi', '/treningi?tab=dziennik', '/treningi/t1', '/grafiki', '/przypomnienia', '/zawody', '/wyniki', '/wyniki/200fly?pool=50', '/rekordy', '/cele', '/statystyki', '/statystyki?okres=week', '/statystyki?okres=month', '/statystyki?okres=all', '/tydzien', '/sezon', '/samopoczucie', '/kariera', '/profil', '/ustawienia', '/frekwencja', '/wiecej', '/nie-ma'];
    for (const r of routes) {
      await go(r, 250);
      // Lists clip what sticks out, so controls are measured separately.
      const cut = await p.evaluate((w) => [...document.querySelectorAll('.list .switch, .list .select, .list .input')].filter((e) => e.getBoundingClientRect().right > w - 8).length, p.viewportSize().width);
      if (cut) throw new Error(`${r}: ${cut} controls cut off`);
      // Against the device width: on phones innerWidth grows together with overflowing content.
      const x = await p.evaluate((w) => [document.documentElement.scrollWidth - w, document.body.innerText.length], p.viewportSize().width);
      if (x[0] > 0 || x[1] < 60) bad.push(`${r} ${x}`);
    }
    ok(!bad.length, `${routes.length} screens ${bad.join('; ')}`);
  },
};

(async () => {
  const b = await chromium.launch();
  let failed = 0;
  const names = Object.keys(scenarios).filter((k) => !k.startsWith('seed_') && k.includes(process.argv[2] || ''));
  const keys = Object.keys(scenarios);
  const run = async (name) => {
    const prev = keys[keys.indexOf(name) - 1];
    const seed = prev?.startsWith('seed_') ? scenarios[prev] : base();
    const ctx = await b.newContext({ ...devices['iPhone 14 Pro'], deviceScaleFactor: 1, locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });
    const p = await ctx.newPage();
    p.setDefaultTimeout(6000);
    const errors = [];
    const log = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    try {
      await p.goto(B + 'icon.svg');
      await p.evaluate(([k, s]) => localStorage.setItem(k, s), [KEY, typeof seed === 'string' ? seed : JSON.stringify(seed)]);
      const go = async (r, ms = 450) => { await p.goto(B + '#' + r); await p.waitForTimeout(ms); };
      const get = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
      const ok = (c, m) => { if (!c) throw new Error(m); log.push(`  ok   ${m}`); };
      await scenarios[name]({ p, go, get, ok });
      if (errors.length) throw new Error('page errors: ' + errors.join(' | '));
    } catch (e) {
      failed++;
      log.push('  FAIL ' + e.message.split('\n').slice(0, 4).join(' '));
    }
    console.log([name, ...log].join('\n'));
    await ctx.close();
  };
  // Three at a time keeps the run short without overloading the machine.
  await Promise.all([0, 1, 2].map(async () => { while (names.length) await run(names.shift()); }));
  await b.close();
  console.log(failed ? `${failed} FAILED` : 'all scenarios passed');
  process.exit(failed ? 1 : 0);
})();
