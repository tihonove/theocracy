// Вид лаборатории `food` (этап 24, кусок А): окно еды Province Info (cVOFoodWindow3) отдельно — кадр Province Info, где
// оставлено только окно еды (0x226, 0x115; 0x82×0x78), — и рядом таблица расчёта FoodWindow_RecalcBalance 0x808a560:
// едоки (люди / ламы / ягуары), потребность за месяц (едоки · 20), выработка за месяц в «сытости» (Province_RatePerPeriod ·
// CORNSTRENGTH / MEATSTRENGTH), число строки, длина и цвет полосы (cVOFoodLine::Paint 0x80893d0). Числа — функциями модуля
// экономики (food-window.ts); вид состояние не меняет. Адрес: prov (нет — открытая / первая своя), остальное — как у panel-info.

import { DAYS_PER_MONTH } from '../core/index.ts';
import { foodBalance, foodEaters, provinceRateExact, R, recount } from '../economy/index.ts';
import { fill, type Frame } from '../view/index.ts';
import { FOOD_WINDOW, foodBarSpan } from '../view/panels/index.ts';
import type { Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import { panelValuesFor } from './economy-panels.ts';
import { economyProvince } from './economy-lab.ts';
import { provinceLabOpts } from './lab-views.ts';
import { panelLabFrame, panelLabOpts } from './panel-lab.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cell = (k: string, v: string | number) => `<td data-k="${k}">${typeof v === 'number' ? v : esc(v)}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;
const ROWS = ['люди', 'ламы', 'ягуары'] as const;
const DIGITS = 4; // число: знаков после запятой в таблице (своё)

/** Строка окна еды для таблицы вида. */
export interface FoodRow { name: string; eaters: number; need: number; value: number | null; bar: string; color: string }

/** Расчёт окна еды провинции (чистая функция): строки, выработка кукурузы и мяса в «сытости». */
export function foodRows(s: Session, prov?: number): { rows: FoodRow[]; corn: number; meat: number } | null {
  const p = s.state.save.game.realm.provinces.items[economyProvince(s, prov)];
  if (!p) return null;
  const L = recount(s.state.save.game, p, s.params);
  const n = foodEaters(p), v = foodBalance(p, s.params, L);
  const corn = provinceRateExact(p, R.corn, s.params, L) * s.params.CORNSTRENGTH;
  const meat = provinceRateExact(p, R.meat, s.params, L) * s.params.MEATSTRENGTH;
  const rows = ROWS.map((name, i) => {
    const x = v[i]!, sp = x < 0 ? null : foodBarSpan(x);
    return {
      name, eaters: n[i]!, need: n[i]! * DAYS_PER_MONTH, value: x < 0 ? null : x,
      bar: sp ? (sp.x0 < 0 ? 'точки x−1, x (длина 0)' : `${sp.w} пикс.`) : 'строки нет',
      color: x < 0 ? '—' : x >= 1 ? 'зелёная' : 'красная',
    };
  });
  return { rows, corn, meat };
}

/** Таблица вида (чистая функция — тестируется в node). */
export function foodTablesHtml(s: Session, prov?: number): string {
  const pi = economyProvince(s, prov), r = foodRows(s, prov);
  if (!r) return `<p id="food-error" class="err">нет провинции ${pi}</p>`;
  const impl = s.modules.economy.impl;
  const top = `<p id="food-head">провинция <b>${pi}</b>; экономика <b id="food-impl">${esc(impl)}</b>` +
    `${impl === 'stub' ? ' — заглушка: числа окна пусты, строки — по едокам (modules=economy=original)' : ''}; такт ${s.state.tick}</p>` +
    `<p>FoodWindow_RecalcBalance 0x808a560: выработка за месяц — кукуруза <b id="food-corn">${r.corn.toFixed(DIGITS)}</b>, ` +
    `мясо <b id="food-meat">${r.meat.toFixed(DIGITS)}</b> «сытости»; ламы едят кукурузу, ягуары — мясо, люди — остаток ` +
    '(stages/24-ui-tails/out/assumptions.md, кусок А).</p>';
  const table = `<table id="food-rows">${head(['строка', 'едоки', 'нужно за месяц', 'v', 'полоса', 'цвет'])}` +
    r.rows.map((x, i) => `<tr data-i="${i}">${cell('name', x.name)}${cell('eaters', x.eaters)}${cell('need', x.need)}` +
      `${cell('value', x.value === null ? '−1' : x.value.toFixed(DIGITS))}${cell('bar', x.bar)}${cell('color', x.color)}</tr>`).join('') + '</table>';
  return top + table;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');
const BLACK = 0; // число: чёрный 565

/** Кадр: Province Info с числами экономики набора, вне окна еды — чёрное (окно отдельно). */
export async function foodWindowFrame(s: Session, q: URLSearchParams): Promise<Frame> {
  const o = panelLabOpts(q, provinceLabOpts(q));
  const f = await panelLabFrame(s.files, 'panel-info', s.state, { ...o, prov: economyProvince(s, o.prov), values: panelValuesFor(s.modules, s.params) });
  const w = FOOD_WINDOW;
  fill(f, BLACK, { x: 0, y: 0, w: f.width, h: w.y });
  fill(f, BLACK, { x: 0, y: w.y + w.h, w: f.width, h: f.height - w.y - w.h });
  fill(f, BLACK, { x: 0, y: w.y, w: w.x, h: w.h });
  fill(f, BLACK, { x: w.x + w.w, y: w.y, w: f.width - w.x - w.w, h: w.h });
  return f;
}

/** Вид `food`: окно еды слева, таблица расчёта справа. */
export function foodView(frameInto: FrameInto): LabView {
  return {
    id: 'food',
    title: 'Окно еды Province Info (люди / ламы / ягуары)',
    render(el, s) {
      if (!el.querySelector('#food-wrap'))
        el.innerHTML = '<div id="food-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="food-frame"></div><div id="food-side"></div></div>';
      const q = query();
      const prov = q.get('prov') ? Number(q.get('prov')) : undefined;
      el.querySelector<HTMLElement>('#food-side')!.innerHTML = foodTablesHtml(s, prov);
      void frameInto(el.querySelector<HTMLElement>('#food-frame')!, async () => ({
        f: await foodWindowFrame(s, q), status: `окно еды; такт ${s.state.tick}`, screen: 'food',
      }));
    },
  };
}
