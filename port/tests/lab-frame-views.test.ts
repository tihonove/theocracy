// Виды-кадры лаборатории (src/lab/views.ts): обёртка «кадр → canvas» исполняется в node на подставном контейнере
// (canvas с getContext/putImageData) — тот же код, что в браузере (его проходит tests/e2e/lab.spec.ts).
import { describe, expect, it } from 'vitest';
import { loadGame } from '../src/core/index.ts';
import { findView, renderFrameInto, VIEWS } from '../src/lab/views.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { buildCatalog } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { createFrame } from '../src/view/index.ts';
import { gameFile } from './lib/data.ts';

interface FakeCanvas { dataset: Record<string, string>; puts: number; getContext(): unknown }
interface FakeStatus { textContent: string; className: string }

/** Контейнер: innerHTML создаёт canvas#frame и p#frame-status, querySelector их находит. */
function fakeEl() {
  let canvas: FakeCanvas | null = null, status: FakeStatus | null = null, html = '';
  const el = {
    get innerHTML() { return html; },
    set innerHTML(v: string) {
      html = v;
      const c: FakeCanvas = {
        dataset: {}, puts: 0,
        getContext: () => ({
          createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: () => { c.puts++; },
        }),
      };
      canvas = c;
      status = { textContent: '', className: '' };
    },
    querySelector(sel: string) { return sel.startsWith('canvas') ? canvas : sel === '#frame-status' ? status : null; },
  };
  return { el: el as unknown as HTMLElement, canvas: () => canvas!, status: () => status! };
}

const files = diskFiles();
const session = (): Session => ({ files, ticks: 0, address: { dt: 0 }, state: loadGame(gameFile('data/campaign/init.dat')) }) as unknown as Session;

/** Дождаться, пока кадр выведен (render не возвращает обещание — опрос). */
async function settle(get: () => FakeStatus, ms = 30000): Promise<void> {
  const t0 = Date.now();
  while (!get().textContent && Date.now() - t0 < ms) await new Promise(r => setTimeout(r, 20));
}

describe('виды-кадры лаборатории в node', () => {
  const ids = VIEWS.filter(v => v.id !== 'table' && v.id !== 'economy' && v.id !== 'combat' && v.id !== 'realm-units' && !v.id.startsWith('magic') && v.id !== 'ai' && v.id !== 'ai2' && v.id !== 'missions' && v.id !== 'armoury' && v.id !== 'dragon' && v.id !== 'punt' && v.id !== 'lightning' && v.id !== 'battle-exact' && v.id !== 'sound' && v.id !== 'music' && !v.id.startsWith('anim-') && v.id !== 'food').map(v => v.id); // ai2 — свой тест (tests/ai2/lab.test.ts, этап 44: нужно состояние каталога и ai=own); food — свой тест (food-window-lab, нужны параметры сеанса); economy, combat, magic*, ai, armoury, dragon, punt, lightning, battle-exact — свои тесты (economy-lab, combat-lab, magic-lab, ai-lab, wonderbow-lab, dragon-lab, punt-lab, lightning-lab, battle-exact-lab); realm-units, missions, sound, music — таблицы (realm-states.test.ts, missions-lab.test.ts, sound/lab.test.ts, sound/music-lab.test.ts); anim-* — anim-lab.test.ts (этап 25)
  it('все виды этапа 6 в реестре', () => {
    for (const id of ['menu', 'intro', 'realm', 'save', 'load', 'province', 'panels']) expect(ids).toContain(id);
  });
  for (const id of ids) {
    it(`${id}: кадр выведен на canvas, строка состояния — экран`, async () => {
      const f = fakeEl(), s = session();
      findView(id)!.render(f.el, s);
      await settle(f.status);
      expect(f.status().className).toBe('');
      expect(f.status().textContent).toContain('экран');
      expect(f.canvas().puts).toBe(1);
      expect(f.canvas().dataset.screen).toBeTruthy();
      // повторный вызов (шаг лаборатории) рисует в тот же canvas
      const c = f.canvas();
      findView(id)!.render(f.el, s);
      await new Promise(r => setTimeout(r, 50));
      await settle(f.status);
      expect(f.canvas()).toBe(c);
    });
  }
  it('table: HTML таблиц в контейнер', async () => {
    const s = await openSession(buildCatalog([]), { files, work: async () => null, human: () => null }, parseAddress('view=table&state=init'));
    const f = fakeEl();
    findView('table')!.render(f.el, s);
    expect(f.el.innerHTML).toContain('id="summary"');
  });
  it('ошибка кадра — в строку состояния (class err)', async () => {
    const f = fakeEl();
    await renderFrameInto(f.el, () => Promise.reject(new Error('нет файла')));
    expect(f.status().textContent).toBe('нет файла');
    expect(f.status().className).toBe('err');
    await renderFrameInto(f.el, () => Promise.reject('строка'));
    expect(f.status().textContent).toBe('строка');
    await renderFrameInto(f.el, async () => ({ f: createFrame(), status: 'ok', screen: 'x' }));
    expect(f.canvas().dataset.screen).toBe('x');
  });
});
