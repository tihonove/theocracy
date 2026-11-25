// Вид лаборатории `armoury` (этап 23): «оружейная в цикле» — панель выделенной Hall of Wonders (вид panel-bld этапа 14, числа
// экономики через app/economy-panels.ts) и рядом таблица цикла Wonderbow по каждой оружейной провинции: рабы, дерево и рабы
// на изделие, workTime, шаг, до следующей единицы, Days left, «работает», Wonderbow в провинции; журнал — гибель рабов и
// выпуск Wonderbow. Числа — функциями модуля экономики (armoury.ts); вид состояние не меняет. Адрес: prov, bld (хэндл
// оружейной; нет — первая), остальное — как у panel-bld.

import { menOf, SECONDS_PER_DAY, type GameEvent, type Province } from '../core/index.ts';
import {
  ARM, armouryDaysLeftOf, armouryRecipe, armourySlavesShort, armouryStep, armouryWorking, C, insideOf, R, recount, specOf,
} from '../economy/index.ts';
import type { Frame } from '../view/index.ts';
import type { Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import { panelValuesFor } from './economy-panels.ts';
import { economyProvince } from './economy-lab.ts';
import { provinceLabOpts } from './lab-views.ts';
import { panelLabFrame, panelLabOpts } from './panel-lab.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cell = (k: string, v: string | number) => `<td data-k="${k}">${typeof v === 'number' ? v : esc(v)}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;

/** Строка таблицы цикла одной оружейной. */
export interface ArmouryRow {
  index: number; slaves: number; inside: number; wood: string; slavesUsed: string; workTime: number; step: number;
  nextWoodDays: number | null; daysLeft: number; working: boolean; short: number;
}

/** Оружейные провинции (готовые и строящиеся). */
export const armouriesOf = (p: Province): Province['buildings'] => p.buildings.filter(b => specOf(b.type).kind === 'armoury');

/** Таблица цикла по оружейным провинции (чистая функция). */
export function armouryRows(s: Session, prov?: number): ArmouryRow[] {
  const pi = economyProvince(s, prov), p = s.state.save.game.realm.provinces.items[pi];
  if (!p) return [];
  const rec = armouryRecipe(s.params), wood = recount(s.state.save.game, p, s.params).total[R.wood];
  return armouriesOf(p).map(b => {
    const a = b.armoury ?? [0, 0, 1, 0], n = b.assignedMen[C.Slave], step = armouryStep(rec.itemTime, n);
    const woodLeft = rec.woodPerItem - a[ARM.woodUsed];
    return {
      index: b.index, slaves: n, inside: insideOf(p, b, C.Slave), wood: `${a[ARM.woodUsed]}/${rec.woodPerItem}`,
      slavesUsed: `${a[ARM.slavesUsed]}/${rec.slavesPerItem}`, workTime: a[ARM.workTime], step,
      nextWoodDays: step === 0 ? null : Math.ceil(Math.max(0, step - a[ARM.workTime]) / SECONDS_PER_DAY),
      daysLeft: armouryDaysLeftOf(b, s.params, wood), working: armouryWorking(woodLeft, wood, n),
      short: armourySlavesShort(rec.slavesPerItem, a[ARM.slavesUsed], n),
    };
  });
}

/** События цикла в журнале сессии (последние сверху). */
export const ARMOURY_EVENTS: ReadonlySet<string> = new Set(['armourySlaveDied', 'wonderbowMade']);
const eventText = (e: GameEvent): string => {
  const { type, ...rest } = e as GameEvent & Record<string, unknown>;
  return type === 'wonderbowMade' ? `Wonderbow №${String(rest.man)} (оружейная ${String(rest.building)})`
    : `раб №${String(rest.man)} погиб (оружейная ${String(rest.building)}; ещё нужно ${String(rest.needed)}, не хватает ${String(rest.left)})`;
};

/** Таблицы вида (чистая функция — тестируется в node). */
export function armouryTablesHtml(s: Session, prov?: number): string {
  const pi = economyProvince(s, prov), p = s.state.save.game.realm.provinces.items[pi];
  if (!p) return `<p id="arm-error" class="err">нет провинции ${pi}</p>`;
  const rows = armouryRows(s, prov);
  const impl = s.modules.economy.impl;
  const wb = p.men.flatMap(menOf).filter(m => m.caste === C.Dragonkiller && m.cur[0] > 0);
  const top = `<p id="arm-head">провинция <b>${pi}</b>; экономика <b id="arm-impl">${esc(impl)}</b>` +
    `${impl === 'stub' ? ' — заглушка: время цикл не двигает (modules=economy=original)' : ''}; такт ${s.state.tick}; ` +
    `Wonderbow в провинции: <b id="arm-wb">${wb.length}</b></p>` +
    '<p>Цикл — cBld_Armourer::vslot12 0x827ec70: шаг = itemTime / рабы, за шаг — единица дерева; 50-я → гибнут 5 рабов → ' +
    'Wonderbow (stages/23-mechanics/out/wonderbow.md).</p>';
  const table = rows.length === 0 ? '<p id="arm-none">оружейных нет</p>'
    : `<table id="arm-rows">${head(['#', 'рабы', 'внутри', 'дерево', 'рабы ушли', 'workTime, с', 'шаг, с', 'до единицы, сут', 'Days left', 'работает', 'не хватает рабов'])}` +
      rows.map(r => `<tr data-b="${r.index}">${cell('index', r.index)}${cell('slaves', r.slaves)}${cell('inside', r.inside)}${cell('wood', r.wood)}` +
        `${cell('slavesUsed', r.slavesUsed)}${cell('workTime', r.workTime)}${cell('step', r.step)}${cell('nextWood', r.nextWoodDays ?? '—')}` +
        `${cell('daysLeft', r.daysLeft < 0 ? '----' : r.daysLeft)}${cell('working', r.working ? 'да' : 'нет')}${cell('short', r.short)}</tr>`).join('') + '</table>';
  const log = s.log.flatMap(l => l.events.filter(e => ARMOURY_EVENTS.has(e.type)).map(e => `<li>такт ${l.tick}: ${esc(eventText(e))}</li>`)).reverse().slice(0, 40); // число: строк журнала (своё)
  return `${top}${table}<h3>журнал цикла</h3><ul id="arm-events">${log.join('') || '<li>—</li>'}</ul>`;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Кадр панели оружейной (вид panel-bld с выделенной оружейной адреса или первой). */
export async function armouryPanelFrame(s: Session, q: URLSearchParams): Promise<Frame> {
  const o = panelLabOpts(q, provinceLabOpts(q));
  const pi = economyProvince(s, o.prov), p = s.state.save.game.realm.provinces.items[pi];
  const bld = o.bld ?? (p ? armouriesOf(p)[0]?.index : undefined);
  return panelLabFrame(s.files, 'panel-bld', s.state, { ...o, prov: pi, bld, values: panelValuesFor(s.modules, s.params) });
}

/** Вид `armoury`: панель оружейной слева, таблица цикла и журнал справа. */
export function armouryView(frameInto: FrameInto): LabView {
  return {
    id: 'armoury',
    title: 'Wonderbow: оружейная в цикле',
    render(el, s) {
      if (!el.querySelector('#arm-wrap'))
        el.innerHTML = '<div id="arm-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="arm-frame"></div><div id="arm-side"></div></div>';
      const q = query();
      const prov = q.get('prov') ? Number(q.get('prov')) : undefined;
      el.querySelector<HTMLElement>('#arm-side')!.innerHTML = armouryTablesHtml(s, prov);
      void frameInto(el.querySelector<HTMLElement>('#arm-frame')!, async () => ({
        f: await armouryPanelFrame(s, q), status: `оружейная; такт ${s.state.tick}`, screen: 'armoury',
      }));
    },
  };
}
