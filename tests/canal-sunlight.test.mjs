import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../assets/canal-sunlight.js', import.meta.url), 'utf8');
const minute = 60_000;

function startPage(iso, location = { hostname: 'unharu.vercel.app', search: '' }) {
  let now = Date.parse(iso);
  let timer;
  const root = { dataset: {} };
  const events = new Map();
  const meta = {};
  const document = {
    documentElement: root,
    querySelector: () => meta,
    addEventListener: (type, callback) => events.set(type, callback),
  };
  runInNewContext(script, {
    Date: class extends Date { static now() { return now; } },
    URLSearchParams,
    location,
    document,
    window: { addEventListener: (type, callback) => events.set(type, callback) },
    clearTimeout: () => { timer = undefined; },
    setTimeout: (callback, delay) => { timer = { callback, at: now + delay }; },
  });
  return {
    get theme() { return root.dataset.canalTheme; },
    get themeColor() { return meta.content; },
    get nextChange() { return timer?.at; },
    runTimer() { now = timer.at; timer.callback(); },
    returnToPage(iso) { now = Date.parse(iso); events.get('visibilitychange')(); },
  };
}

test('Seoul daylight follows local summer and winter sun times', () => {
  // Published Seoul times rounded to the minute, with a tolerance for the solar approximation.
  for (const [date, rise, set] of [['2026-06-21', '05:10', '19:56'], ['2026-12-07', '07:33', '17:13']]) {
    const beforeSunrise = startPage(`${date}T02:00:00+09:00`);
    const daytime = startPage(`${date}T12:00:00+09:00`);
    assert.equal(beforeSunrise.theme, 'night');
    assert.equal(daytime.theme, 'day');
    assert.ok(Math.abs(beforeSunrise.nextChange - Date.parse(`${date}T${rise}:00+09:00`)) <= 2 * minute);
    assert.ok(Math.abs(daytime.nextChange - Date.parse(`${date}T${set}:00+09:00`)) <= 2 * minute);
  }
});

test('the open page switches at sunrise and sunset and schedules the next morning', () => {
  const page = startPage('2026-12-06T22:00:00Z'); // The next day is already underway in Seoul.
  assert.equal(page.theme, 'night');
  assert.equal(page.themeColor, '#101c32');
  page.runTimer();
  assert.equal(page.theme, 'day');
  assert.equal(page.themeColor, '#142e2e');
  page.runTimer();
  assert.equal(page.theme, 'night');
  assert.equal(new Date(page.nextChange + 9 * 60 * minute).toISOString().slice(0, 10), '2026-12-08');
  page.runTimer();
  assert.equal(page.theme, 'day');
});

test('returning to a suspended tab catches up to the current time', () => {
  const page = startPage('2026-12-31T12:00:00+09:00');
  assert.equal(page.theme, 'day');
  page.returnToPage('2027-01-01T00:30:00+09:00');
  assert.equal(page.theme, 'night');
  assert.ok(page.nextChange > Date.parse('2027-01-01T07:00:00+09:00'));
  assert.ok(page.nextChange < Date.parse('2027-01-01T08:00:00+09:00'));
});

test('fixed themes are available only in the local design preview', () => {
  const iso = '2026-12-07T21:00:00+09:00';
  const search = '?test=canal-editorial&theme=day';
  const preview = startPage(iso, { hostname: '127.0.0.1', search });
  assert.equal(preview.theme, 'day');
  assert.equal(preview.nextChange, undefined);
  assert.equal(startPage(iso, { hostname: 'unharu.vercel.app', search }).theme, 'night');
  assert.equal(startPage(iso, { hostname: 'localhost', search: '?theme=day' }).theme, 'night');
});
