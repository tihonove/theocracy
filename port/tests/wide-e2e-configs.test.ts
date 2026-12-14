// Этап 53, кусок 6: какие спеки берут конфиги playwright (как `npx playwright test --list`, по путям файлов). Широкие спеки ждут
// своего окна и веб-режима — только playwright.wide53.config.ts (и замер — playwright.perf53.config.ts); проект dev общего
// конфига (VITE_PLAY_MODE=classic) их не берёт: шаблон dev без якоря цеплял wide-province.spec.ts. Путь worktree сам содержит
// «wide-» (…/53-wide-screen/…) — проверка по полному пути, как у playwright.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import main from '../playwright.config.ts';
import wide53 from '../playwright.wide53.config.ts';
import perf53 from '../playwright.perf53.config.ts';
import scale55 from '../playwright.scale55.config.ts';
import perf55 from '../playwright.perf55.config.ts';
import perf57 from '../playwright.perf57.config.ts';

const DIR = join(__dirname, 'e2e');
const specs = readdirSync(DIR).filter(f => f.endsWith('.spec.ts')).sort();
type Pat = string | RegExp | (string | RegExp)[] | undefined; // у нас — только RegExp (строка — glob playwright, здесь — по концу пути)
const hit = (p: Pat, path: string): boolean => (Array.isArray(p) ? p : p === undefined ? [] : [p]).some(r => (r instanceof RegExp ? r.test(path) : path.endsWith(r)));
/** Спеки, которые берёт проект (или весь конфиг без проектов). */
function picked(cfg: { testMatch?: Pat; testIgnore?: Pat; projects?: { name?: string; testMatch?: Pat; testIgnore?: Pat }[] }, project?: string): string[] {
  const p = project ? cfg.projects!.find(x => x.name === project)! : {};
  const match = p.testMatch ?? cfg.testMatch, ignore = p.testIgnore ?? cfg.testIgnore;
  return specs.filter(f => { const path = join(DIR, f); return hit(match, path) && !hit(ignore, path); });
}
const WIDE = /^wide/;

describe('конфиги playwright: широкие спеки — только в своих', () => {
  it('dev общего конфига: ни одного wide*; прежние спеки на месте (province, smoke, game, scroll-web-game)', () => {
    const dev = picked(main, 'dev');
    expect(dev.filter(f => WIDE.test(f))).toEqual([]);
    for (const f of ['province.spec.ts', 'smoke.spec.ts', 'game.spec.ts', 'lab.spec.ts', 'scroll-web-game.spec.ts', 'windows.spec.ts']) expect(dev).toContain(f);
    expect(specs).toContain('wide-province.spec.ts'); // есть что не брать
  });
  it('build-server, build-user — только свои', () => {
    expect(picked(main, 'build-server')).toEqual(['build-server.spec.ts']);
    expect(picked(main, 'build-user')).toEqual(['build-user-image59.spec.ts', 'build-user-video61.spec.ts', 'build-user.spec.ts', 'music-user.spec.ts']);
  });
  it('wide53 — все wide-*.spec.ts и scroll-web-game; perf53 — только замер', () => {
    expect(picked(wide53)).toEqual([...specs.filter(f => /^wide-/.test(f)), 'scroll-web-game.spec.ts'].sort());
    expect(picked(perf53)).toEqual(['wide53-perf.spec.ts']);
  });
  it('этап 55: scale55 — только scale-*.spec.ts; ни dev, ни wide53 их не берут', () => {
    const scale = specs.filter(f => /^scale-/.test(f));
    expect(scale.length).toBeGreaterThan(0);
    expect(picked(scale55)).toEqual(scale);
    expect(picked(main, 'dev').filter(f => scale.includes(f))).toEqual([]);
    expect(picked(wide53).filter(f => scale.includes(f))).toEqual([]);
    // замер этапа 55 — только свой конфиг
    expect(picked(perf55)).toEqual(['scale55-perf.spec.ts']);
    for (const c of [scale55, wide53, perf53]) expect(picked(c)).not.toContain('scale55-perf.spec.ts');
    expect(picked(main, 'dev')).not.toContain('scale55-perf.spec.ts');
  });
  it('этап 57: perf57 — только замер Realm; широкий спек Realm (wide-realm) — в wide53, не в dev', () => {
    expect(picked(perf57)).toEqual(['realm57-perf.spec.ts']);
    for (const c of [wide53, perf53, perf55, scale55]) expect(picked(c)).not.toContain('realm57-perf.spec.ts');
    expect(picked(main, 'dev')).not.toContain('realm57-perf.spec.ts');
    expect(picked(wide53)).toContain('wide-realm.spec.ts');
    expect(picked(main, 'dev')).not.toContain('wide-realm.spec.ts');
  });
});
