// Этап 30, К5 (критерий 4): дымовой прогон лаборатории в node — КАЖДЫЙ вид реестра (src/lab/views.ts VIEWS) открывается
// по своему адресу (tests/playthrough/lib/lab-smoke.ts; нет строки — state=init): сессия (openSession, как main.ts лаборатории,
// с крючком open вида), render вида в подставной контейнер (тот же код, что в браузере), кадры выведены, ошибок нет.
// Новый вид в реестре прогоняется сам. Браузерный двойник — tests/e2e/playthrough-lab.spec.ts («все виды»).
// Этап 49, К3а: плюс адреса состояний спринта 5 (SMOKE_EXTRA) и каждое состояние каталога — открывается, вид realm рисует кадр.
import { readFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { buildCatalog, type StateSource } from '../../src/lab/catalog.ts';
import { parseAddress } from '../../src/lab/address.ts';
import { openSession } from '../../src/lab/session.ts';
import { findView, VIEWS } from '../../src/lab/views.ts';
import { readBattleDescs, readOracleDescs, workFileStatus } from '../../src/lab/node/work-plugin.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { SMOKE_ADDRESS, SMOKE_EXTRA, smokeAddress } from './lib/lab-smoke.ts';

/** Подставной элемент: innerHTML создаёт по элементу на каждый id="…" (и canvas), querySelector находит их рекурсивно. */
class FakeEl {
  readonly kids: FakeEl[] = [];
  dataset: Record<string, string> = {};
  textContent = '';
  className = '';
  puts = 0;
  private html = '';
  readonly tag: string;
  readonly id: string;
  readonly all: FakeEl[];
  constructor(tag: string, id: string, all: FakeEl[]) { this.tag = tag; this.id = id; this.all = all; all.push(this); }
  get innerHTML() { return this.html; }
  set innerHTML(v: string) {
    this.html = v;
    this.kids.length = 0;
    for (const m of v.matchAll(/<([a-z0-9]+)\b([^>]*)>/gi)) {
      const id = /\bid="([^"]+)"/.exec(m[2])?.[1] ?? '';
      if (id || m[1].toLowerCase() === 'canvas') this.kids.push(new FakeEl(m[1].toLowerCase(), id, this.all));
    }
  }
  querySelector(sel: string): FakeEl | null {
    const [, tag, id] = /^([a-z0-9]*)(?:#([\w-]+))?$/i.exec(sel) ?? [];
    for (const k of this.kids) {
      if ((!tag || k.tag === tag.toLowerCase()) && (!id || k.id === id)) return k;
      const d = k.querySelector(sel);
      if (d) return d;
    }
    return null;
  }
  querySelectorAll(): FakeEl[] { return []; }
  addEventListener(): void {}
  dispatchEvent(): boolean { return true; }
  contains(): boolean { return false; }
  insertAdjacentHTML(_where: string, h: string): void { const keep = [...this.kids]; this.innerHTML = this.html + h; this.kids.unshift(...keep.filter(k => !this.kids.includes(k))); }
  getContext() {
    return { createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => { this.puts++; }, drawImage() {}, fillRect() {}, clearRect() {} };
  }
}

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs(), [], readBattleDescs()); // как main.ts лаборатории: ORACLE + BATTLES (late/*, battle/*, magic/*)
const g = globalThis as unknown as { location?: { search: string } };
const saved = g.location;
afterAll(() => { g.location = saved; });

const SETTLE_MS = 120_000; // число: предел ожидания кадра вида (тяжёлые — бой с записью эталона)

/** Открыть адрес лаборатории, как main.ts: сессия, render вида, дождаться кадров; проверки — без ошибок, кадры выведены. */
async function smoke(q: string): Promise<void> {
  g.location = { search: `?${q}` }; // параметры вида (page, prov, at, …) — из адреса страницы, как в браузере
  const view = findView(parseAddress(q).view!)!;
  expect(view, q).toBeDefined();
  const s = await openSession(cat, src, parseAddress(q), undefined, view.open?.bind(view));
  const all: FakeEl[] = [];
  const root = new FakeEl('div', 'view', all);
  view.render(root as unknown as HTMLElement, s);
  const statuses = () => all.filter(e => e.id === 'frame-status');
  const t0 = Date.now();
  const pending = () => !root.innerHTML || statuses().some(e => !e.textContent && !e.className); // таблицы (sound, music) — асинхронно
  while (pending() && Date.now() - t0 < SETTLE_MS) await new Promise(r => setTimeout(r, 20)); // число: опрос, мс
  const errs = statuses().filter(e => e.className === 'err').map(e => e.textContent);
  expect(errs, q).toEqual([]);
  expect(all.filter(e => /error$/.test(e.id)).map(e => e.id), `${q}: ${root.innerHTML.slice(0, 300)}`).toEqual([]); // snd-error, mus-error, …
  const errHtml = all.map(e => e.innerHTML).filter(h => /class="err"/.test(h)); // ошибка внутри таблиц вида (как .err в браузере)
  expect(errHtml.map(h => h.slice(0, 300)), q).toEqual([]);
  expect(statuses().filter(e => !e.textContent), `${q}: кадр не выведен`).toEqual([]);
  const canvases = all.filter(e => e.tag === 'canvas' && e.id === 'frame');
  for (const c of canvases) expect(c.puts, `${q}: canvas#frame`).toBeGreaterThan(0);
  expect(root.innerHTML.length + canvases.length, `${q}: пусто`).toBeGreaterThan(0);
  // второй render (после шага) — тоже без исключений
  s.step();
  view.render(root as unknown as HTMLElement, s);
}

describe('лаборатория: дымовой прогон всех видов реестра (node)', () => {
  it('у каждой строки таблицы адресов есть вид в реестре (нет мёртвых строк)', () => {
    expect(Object.keys(SMOKE_ADDRESS).filter(v => !findView(v))).toEqual([]);
    expect(SMOKE_EXTRA.map(q => parseAddress(q).view).filter(v => !v || !findView(v))).toEqual([]);
    expect(VIEWS.length).toBeGreaterThanOrEqual(65); // число: видов в реестре на конец спринта 5 (+ realm-help этапа 40)
  });

  it.each(VIEWS.map(v => [v.id]))('%s: открывается, render без ошибок, кадры выведены', id => smoke(smokeAddress(id)), 300_000);
});

describe('лаборатория: состояния спринта 5 по адресам how-to-run (node)', () => {
  it.each(SMOKE_EXTRA.map(q => [q]))('%s', q => smoke(q), 300_000);
});

describe('лаборатория: каждое состояние каталога открывается (node)', () => {
  it('в каталоге — все собранные кодом состояния спринта 5 (fb39*, t40, g41, fb47, fb50, k51)', () => {
    const ids = cat.map(e => e.id);
    for (const p of ['built/fb39-', 'built/fb39b-', 'built/fb39c-', 'built/t40-', 'built/g41-', 'built/fb47-', 'built/fb50-', 'built/k51-'])
      expect(ids.filter(i => i.startsWith(p)).length, p).toBeGreaterThan(0);
    expect(ids.filter(i => i.startsWith('built/fb47-')).length).toBe(7); // число: состояний логова этапа 47 (how-to-run)
  });

  it.each(cat.map(e => [e.id]))('%s: открывается, вид realm рисует кадр', async id => {
    const s = await openSession(cat, src, parseAddress(`view=realm&state=${id}&game=pause`));
    const all: FakeEl[] = [];
    const root = new FakeEl('div', 'view', all);
    findView('realm')!.render(root as unknown as HTMLElement, s);
    const st = () => all.find(e => e.id === 'frame-status');
    const t0 = Date.now();
    while (!st()?.textContent && Date.now() - t0 < SETTLE_MS) await new Promise(r => setTimeout(r, 10)); // число: опрос, мс
    expect([st()?.className, st()?.textContent ?? ''], id).toEqual(['', expect.stringContaining('экран: realm')]);
    expect(all.find(e => e.tag === 'canvas' && e.id === 'frame')?.puts, id).toBeGreaterThan(0);
  }, 120_000);
});
