// Вид лаборатории `ai` (этап 11, критерий 4): «Realm с ходом ИИ по суткам». Кадр 800×600 — карта Realm (вид этапа 6:
// владельцы, отряды-армии ИИ на дорогах) с армией-числом у города каждой провинции ИИ; рядом таблицы: армии ИИ (племя →
// провинции: армия, потолок, дни от столицы, остаток роста, таймер переброски, отряд; шаг автомата) и журнал решений ИИ по
// суткам — из событий модуля ИИ (aiStep, aiGrow, aiAttack, aiScout, aiBattle, aiSpawn, aiMenToArmy, aiHero) и Realm
// (объявление войны, смена владельца). Таблицы — HTML, как realm-units/economy (числа — не интерфейс игры).
// Слой app: читает память ИИ из состояния и потолок — функцией модуля ИИ (armyCap). С ai=stub таблица стоит.

import { formatDay, type GameEvent, type GameState } from '../core/index.ts';
import { armyCap, NO_UNIT, STATE } from '../ai/index.ts';
import { mapOrigin, putText, REALM_FONT, REALM_TOPBAR, Resources, textLength, type FileSource, type Frame } from '../view/index.ts';
import type { LogRecord, Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import { stateLabFrame } from './lab-views.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cell = (v: string | number) => `<td>${esc(String(v))}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;

/** Имена шагов автомата (EmpireAI_Process, ai.md §3). */
export const STEP_NAMES: Readonly<Record<number, string>> = {
  [STATE.init]: 'начало', [STATE.grow]: 'рост', [STATE.attack]: 'поход', [STATE.diplomacy]: 'дипломатия',
  [STATE.scouts]: 'переброски', [STATE.idle]: 'пауза',
};
const stepName = (n: number) => STEP_NAMES[n] ?? `?${n}`;

export interface AiProvinceRow {
  province: number; army: number; cap: number; days: number; remainder: number; transferTimer: number; unit: number | null;
}
export interface AiTribeRow {
  tribe: number; state: number; lastGrowthTime: number; armies: number; caps: number; heroes: number; provinces: AiProvinceRow[];
}

/** Армии ИИ: племена с памятью (не игрок) → свои провинции (owner = племя). */
export function aiArmyRows(s: GameState): AiTribeRow[] {
  const g = s.save.game, P = g.realm.provinces.items;
  const out: AiTribeRow[] = [];
  g.empireAI.forEach((ai, tribe) => {
    if (!ai || tribe === g.playerTribe) return;
    const provinces = ai.provinces.flatMap((ap, i) => P[i]?.owner === tribe ? [{
      province: i, army: ap.army, cap: armyCap(ap), days: ap.days, remainder: ap.armyRemainder, transferTimer: ap.transferTimer,
      unit: ap.realmUnit === NO_UNIT ? null : ap.realmUnit,
    }] : []);
    const heroes = ai.men.groups.length + ai.men.singles.length;
    out.push({
      tribe, state: ai.state, lastGrowthTime: ai.lastGrowthTime, heroes, provinces,
      armies: provinces.reduce((a, p) => a + p.army, 0), caps: provinces.reduce((a, p) => a + p.cap, 0),
    });
  });
  return out;
}

export interface AiJournalRow { day: number; tribe: number | null; kind: string; text: string }

/** События, которые идут в журнал решений. */
export const AI_EVENTS: ReadonlySet<string> = new Set([
  'aiStep', 'aiGrow', 'aiAttack', 'aiScout', 'aiBattle', 'aiSpawn', 'aiMenToArmy', 'aiHero', 'diplomacyResult', 'provinceOwner', 'unhandled',
]);

function journalRow(e: GameEvent, day: number): AiJournalRow | null {
  const x = e as GameEvent & Record<string, unknown>;
  const n = (k: string) => Number(x[k]);
  switch (e.type) {
    case 'aiGrow': return { day, tribe: n('tribe'), kind: 'рост', text: `Δt ${n('dt')} сут.: Σармий ${n('before')} → ${n('after')}` +
      (n('carryLost') ? `, пропал перенос ${n('carryLost')}` : '') };
    case 'aiAttack': return { day, tribe: n('tribe'), kind: 'поход', text: `цель ${n('to')}, источник ${n('from')}, размер ${n('armies')}` };
    case 'aiScout': return { day, tribe: n('tribe'), kind: 'переброска', text: `отряд «1»: ${n('from')} → ${n('to')}` };
    case 'aiBattle': return { day, tribe: n('tribe'), kind: 'бой числом', text: `провинция ${n('province')}: нападает ${n('attacker')} ` +
      `(${n('armies')}), потери нападающего ${n('lost')} — ${x.captured ? 'провинция взята' : 'защита устояла'}` };
    case 'aiSpawn': return { day, tribe: n('tribe'), kind: 'армия → люди', text: `${n('men')} чел. в провинции ${n('province')}` +
      (x.unit !== undefined ? ` (отряд ${n('unit')})` : '') };
    case 'aiMenToArmy': return { day, tribe: n('tribe'), kind: 'люди → армия', text: `+${n('armies')} в провинции ${n('province')}` };
    case 'aiHero': return { day, tribe: n('tribe'), kind: 'герой', text: `${n('man')} ${x.arrived ? 'пришёл к армии' : 'остался в запасе'}` };
    case 'diplomacyResult':
      return x.action === 'declareWar' ? { day, tribe: n('tribe'), kind: 'война', text: `объявлена племени ${n('other')}` } : null;
    case 'provinceOwner': return { day, tribe: n('to'), kind: 'владелец', text: `провинция ${n('province')}: ${n('from')} → ${n('to')}` };
    case 'unhandled': {
      const c = x.command as { type: string; tribe?: number };
      if (c.type !== 'diplomacy' && !c.type.startsWith('ai')) return null;
      return { day, tribe: c.tribe ?? null, kind: 'не исполнено', text: `${c.type}: ${String(x.reason)}` };
    }
    default: return null;
  }
}

/** Журнал решений ИИ по журналу сессии (по порядку). Сутки — по aiStep/days такта; шаги автомата за сутки — одной строкой. */
export function aiJournal(log: readonly LogRecord[]): AiJournalRow[] {
  const out: AiJournalRow[] = [];
  for (const r of log) {
    const first = r.events.find(e => e.type === 'aiStep' || e.type === 'days') as (GameEvent & { day: number }) | undefined;
    let day = first?.day ?? -1;
    let steps: AiJournalRow | null = null;
    for (const e of r.events) {
      if (e.type === 'days') { day = (e as GameEvent & { day: number }).day; steps = null; continue; }
      if (e.type === 'aiStep') {
        const x = e as GameEvent & { tribe: number; state: number; day: number };
        if (!steps || steps.day !== x.day) { steps = { day: x.day, tribe: null, kind: 'шаги', text: '' }; out.push(steps); }
        day = x.day;
        steps.text += `${steps.text ? ', ' : ''}${x.tribe}:${stepName(x.state)}`;
        continue;
      }
      const row = journalRow(e, day);
      if (row) out.push(row);
    }
  }
  return out;
}

/** HTML таблиц вида (чистая функция — тестируется в node). */
export function aiTablesHtml(s: Session): string {
  const st = s.state, g = st.save.game;
  const impl = s.modules.ai.impl;
  const top = `<p id="ai-head">сутки <b id="ai-day">${formatDay(g.realm.day)}</b> (${g.realm.day}); такт ${st.tick}; ИИ: <b id="ai-impl">` +
    `${esc(impl)}</b>${impl === 'stub' ? ' — заглушка: армии стоят, решений нет' : ''}; Realm: ${esc(s.modules.realm.impl)}; ` +
    `Prophecy: ${g.scenarioId === 0 ? 'да' : 'нет (ИИ державы молчит)'}</p>`;
  const rows = aiArmyRows(st).map(t => {
    const hdr = `<tr class="ai-tribe" data-tribe="${t.tribe}"><th colspan="7">племя ${t.tribe}: шаг ${t.state} (${esc(stepName(t.state))}); ` +
      `Σармий ${t.armies} / Σпотолков ${t.caps}${t.provinces.length && t.armies >= t.caps ? ' — на потолке' : ''}; рост от ${t.lastGrowthTime}; ` +
      `героев в запасе ${t.heroes}${t.provinces.length ? '' : '; провинций нет'}</th></tr>`;
    return hdr + t.provinces.map(p => `<tr data-tribe="${t.tribe}" data-prov="${p.province}">${cell(p.province)}${cell(p.army)}${cell(p.cap)}` +
      `${cell(p.days)}${cell(p.remainder)}${cell(p.transferTimer)}${cell(p.unit ?? '—')}</tr>`).join('');
  }).join('');
  const armies = `<h3>армии ИИ</h3><table id="ai-armies">${head(['провинция', 'армия', 'потолок', 'дней от столицы', 'остаток роста', 'таймер переброски', 'отряд'])}${rows}</table>`;
  const j = aiJournal(s.log).slice(-JOURNAL_ROWS).reverse();
  const journal = `<h3>журнал решений ИИ (новые сверху)</h3><table id="ai-journal">${head(['сутки', 'племя', 'что', 'подробно'])}` +
    j.map(r => `<tr data-kind="${esc(r.kind)}">${cell(formatDay(r.day < 0 ? g.realm.day : r.day))}${cell(r.tribe ?? '—')}${cell(r.kind)}${cell(r.text)}</tr>`).join('') +
    '</table>';
  return top + armies + journal;
}
const JOURNAL_ROWS = 200; // число: строк журнала на экране (показ)

// ---------------------------------------------------------------- кадр: карта Realm + армии у городов

const fonts = new WeakMap<FileSource, Promise<Resources>>();
function labelRes(files: FileSource): Promise<Resources> {
  let r = fonts.get(files);
  if (!r) { const res = new Resources(files); r = res.load([REALM_FONT, REALM_TOPBAR]).then(() => res); fonts.set(files, r); }
  return r;
}
const LABEL_DY = 2; // число: подпись под точкой города (показ)

/** Кадр вида: Realm (stateLabFrame этапа 6) и армия-число провинций ИИ у их городов (шрифт Realm). */
export async function aiLabFrame(files: FileSource, s: GameState, mode?: string): Promise<Frame> {
  const f = await stateLabFrame(files, 'realm', s, mode);
  const res = await labelRes(files), font = res.font(REALM_FONT), o = mapOrigin(res);
  const r = s.save.game.realm;
  for (const t of aiArmyRows(s)) for (const p of t.provinces) {
    const c = r.crosses.items[r.provinces.items[p.province].town];
    if (!c) continue;
    const txt = String(p.army);
    putText(f, font, txt, o.x + c.fields[0] - (textLength(font, txt) >> 1), o.y + c.fields[1] + LABEL_DY);
  }
  return f;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `ai`: кадр слева, таблицы справа; пересчитывается после каждого шага (пауза, шаг, скорость — лаборатории). */
export function aiView(frameInto: FrameInto): LabView {
  return {
    id: 'ai',
    title: 'ИИ: Realm с ходом ИИ по суткам (армии и решения)',
    render(el, s) {
      if (!el.querySelector('#ai-wrap'))
        el.innerHTML = '<div id="ai-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="ai-frame"></div><div id="ai-tables"></div></div>';
      el.querySelector<HTMLElement>('#ai-tables')!.innerHTML = aiTablesHtml(s);
      const mode = query().get('mode') ?? undefined;
      void frameInto(el.querySelector<HTMLElement>('#ai-frame')!, async () => ({
        f: await aiLabFrame(s.files, s.state, mode), status: `ИИ: ${s.modules.ai.impl}; такт ${s.state.tick}`, screen: 'ai',
      }));
    },
  };
}
