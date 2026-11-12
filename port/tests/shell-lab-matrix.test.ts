// Критерий 4 этапа 6 (лаборатория) и 13 (кадр в node): каждый вид этапа 6 × каждое состояние каталога (стартовое,
// сохранения эталона, собранные кодом) открывается через реестр видов лаборатории (src/lab/views.ts — тот же код, что в
// браузере) на заглушках всех модулей симуляции и даёт кадр 800×600 без ошибки. Свои состояния этапа 6 (built/realm-*,
// built/prov-*) — не меньше 10, у каждого есть название, описание с пометками источника и происхождение «собрано кодом».
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { moduleRows, openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';

/** Виды этапа 6 (кадры): стартовый экран, заставка, Realm, экраны сохранения/загрузки, провинция, карта провинции, полосы. */
export const SHELL_VIEWS = ['menu', 'intro', 'realm', 'save', 'load', 'province', 'minimap', 'panels'] as const;
/** Состояния каталога этапа 6 (собраны кодом: Realm — кусок Б, провинция — кусок В). */
export const SHELL_STATES = BUILT_STATES.filter(b => b.id.startsWith('realm-') || b.id.startsWith('prov-'));

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());

/** Контейнер вида: canvas с getContext/putImageData и строка состояния (как в tests/lab-frame-views.test.ts). */
function fakeEl() {
  const st = { canvas: null as null | { dataset: Record<string, string>; puts: number; px: Uint8ClampedArray | null }, status: { textContent: '', className: '' } };
  const el = {
    set innerHTML(_v: string) {
      const c = { dataset: {} as Record<string, string>, puts: 0, px: null as Uint8ClampedArray | null };
      st.canvas = c; st.status = { textContent: '', className: '' };
      (c as unknown as { getContext(): unknown }).getContext = () => ({
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
        putImageData: (img: { data: Uint8ClampedArray }) => { c.puts++; c.px = img.data; },
      });
    },
    querySelector(sel: string) { return sel.startsWith('canvas') ? st.canvas : sel === '#frame-status' ? st.status : null; },
  };
  return { el: el as unknown as HTMLElement, st };
}

describe('свои состояния каталога этапа 6', () => {
  it('не меньше 10 (built/realm-* и built/prov-*), все в каталоге лаборатории, «собрано кодом», с названием и описанием', () => {
    expect(SHELL_STATES.length).toBeGreaterThanOrEqual(10);
    for (const b of SHELL_STATES) {
      const e = cat.find(x => x.id === `built/${b.id}`);
      expect(e, b.id).toBeDefined();
      expect(e!.origin).toBe('built');
      expect(ORIGIN_TITLE[e!.origin]).toBe('собрано кодом');
      expect(b.title.length, b.id).toBeGreaterThan(5);
      // описание: что изменено и по какому полю, с пометкой источника (📖 код / ✅ эталон / ❓)
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
      expect(b.description.length, b.id).toBeGreaterThan(40);
    }
  });
});

describe('каждый вид этапа 6 × каждое состояние каталога — кадр в node на заглушках', () => {
  it('каталог: стартовое, эталона, собранные кодом', () => {
    expect(new Set(cat.map(e => e.origin))).toEqual(new Set(['init', 'oracle', 'built']));
    expect(cat.length).toBeGreaterThanOrEqual(10 + SHELL_STATES.length);
  });
  for (const e of cat) {
    it(`${e.id}: ${SHELL_VIEWS.join(', ')}`, async () => {
      for (const id of SHELL_VIEWS) {
        const s = await openSession(cat, src, parseAddress(`view=${id}&state=${e.id}&game=pause`));
        expect(moduleRows(s.modules).every(r => r.stub), 'все модули — заглушки').toBe(true);
        const f = fakeEl();
        findView(id)!.render(f.el, s);
        const t0 = Date.now();
        while (!f.st.status.textContent && Date.now() - t0 < 60_000) await new Promise(r => setTimeout(r, 10)); // число: ожидание кадра, мс
        expect(f.st.status.className, `${id} × ${e.id}: ${f.st.status.textContent}`).toBe('');
        expect(f.st.canvas!.puts, `${id} × ${e.id}`).toBe(1);
        expect(f.st.canvas!.dataset.screen, `${id} × ${e.id}`).toBeTruthy();
        expect(f.st.canvas!.px!.length).toBe(800 * 600 * 4); // число: кадр 800×600 RGBA
        expect(f.st.canvas!.px!.some((v, i) => (i & 3) !== 3 && v !== 0), `${id} × ${e.id}: кадр не чёрный`).toBe(true);
      }
    }, 300_000); // число: восемь видов, провинция — загрузка карты и тумана
  }
});
