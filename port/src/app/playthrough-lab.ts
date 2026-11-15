// Вид лаборатории `play` (этап 13, критерий 4): «полная игра» — кадр по экрану партии (Realm — карта этапа 6; провинция —
// кадр боя этапа 8 с людьми, позами, снарядами) и сводка партии: дата, исход, казна и мана, свои провинции, отряды Realm,
// люди по провинциям, какие модули настоящие (с модулями игры PLAY_MODULES — все, кроме звука), последние события.
// Модули задаёт адрес (`modules=economy=original,combat=original,…`); без него — заглушки (вид открывается и на них).
// Слой app: только читает состояние и рисует кадр кодом других видов.

import { formatDay, menOf, summary, type GameState } from '../core/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { moduleRows, type Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import { stateLabFrame } from './lab-views.ts';
import { combatLabFrame, defaultSelection } from './combat-lab.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cell = (v: string | number) => `<td>${esc(String(v))}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;
const UNIT_TRIBE = 4; // число: cRealmUnit +0x20 — поле 4 RealmUnit.fields (племя отряда)
const EVENTS_SHOWN = 30; // число: строк журнала событий (показ)
/** Аспекты симуляции (seams.md): «полная игра» — все настоящие; звук и часы — не аспекты партии. */
export const SIM_ASPECTS = ['economy', 'combat', 'magic', 'realm', 'ai', 'missions'] as const;

/** Строки модулей сессии; сессия без набора модулей (вид открыт на голом состоянии, как в общем тесте видов) — пусто. */
const rowsOf = (s: Session) => (s.modules ? moduleRows(s.modules) : []);

/** Все ли аспекты симуляции настоящие (не заглушка). */
export function fullGame(s: Session): boolean {
  const rows = rowsOf(s);
  return SIM_ASPECTS.every(a => rows.some(r => r.aspect === a && !r.stub));
}

const alive = (st: GameState, p: number, t: number): number => {
  const l = st.save.game.realm.provinces.items[p]?.men[t];
  return l ? menOf(l).filter(m => m.cur[0] > 0).length : 0;
};

/** HTML сводки вида (чистая функция — тестируется в node). */
export function playTablesHtml(s: Session): string {
  const st = s.state, g = st.save.game, me = g.playerTribe, sm = summary(st.save, me);
  const provs = g.realm.provinces.items;
  const screen = st.screen.kind === 'realm' ? 'Realm' : `провинция ${st.screen.province}`;
  const top = `<p id="pt-head">дата <b id="pt-date">${formatDay(g.realm.day)}</b>; экран <b id="pt-screen">${esc(screen)}</b>; партия ` +
    `<b id="pt-flow">${st.flow}</b>; такт ${st.tick}; казна <b id="pt-jewel">${sm.treasury}</b>; мана ${sm.mana.join('/')}</p>` +
    `<p id="pt-full">${fullGame(s) ? 'полная игра: все модули симуляции настоящие (звук — немой, ролики не проигрываются)' : 'есть заглушки — см. таблицу модулей'}</p>`;
  const mods = `<table id="pt-modules">${head(['аспект', 'реализация', ''])}` +
    rowsOf(s).map(r => `<tr data-aspect="${esc(r.aspect)}">${cell(r.aspect)}${cell(r.impl)}${cell(r.stub ? 'заглушка' : 'настоящий')}</tr>`).join('') + '</table>';
  const own = provs.map((p, i) => ({ p, i })).filter(x => x.p.owner === me);
  const watched = new Set([...own.map(x => x.i), ...(st.screen.kind === 'province' ? [st.screen.province] : [])]);
  const provRows = [...watched].sort((a, b) => a - b).map(i => {
    const p = provs[i], foes = p.men.reduce((a, _l, t) => a + (t === me ? 0 : alive(st, i, t)), 0);
    const entry = p.enterPositions.reduce((a, e) => a + menOf(e.men).length, 0);
    return `<tr data-prov="${i}">${cell(i)}${cell(p.owner)}${cell(alive(st, i, me))}${cell(foes)}${cell(entry)}${cell(p.buildings.length)}${cell(p.underAttack ? 'да' : '')}</tr>`;
  }).join('');
  const provinces = `<h3>провинции (свои и открытая)</h3><table id="pt-provinces">${head(['#', 'владелец', 'своих живых', 'чужих живых', 'у входа', 'построек', 'под атакой'])}${provRows}</table>`;
  const units = g.realm.realmUnits.items.map((u, i) => ({ u, i })).filter(x => x.u.fields[UNIT_TRIBE] === me);
  const unitRows = units.map(({ u, i }) => `<tr data-unit="${i}">${cell(i)}${cell(menOf(u.men).length)}${cell(u.cmds.items.map(c => c.cls).join(' → '))}</tr>`).join('');
  const realm = `<h3>свои отряды Realm</h3><table id="pt-units">${head(['#', 'людей', 'приказы'])}${unitRows}</table>`;
  const ev = (s.log ?? []).slice(-EVENTS_SHOWN).reverse().map(r => `<li>такт ${r.tick}: ${esc(r.events.map(e => e.type).join(', '))}</li>`).join('');
  return `${top}${mods}${provinces}${realm}<h3>события (новые сверху)</h3><ul id="pt-events">${ev}</ul>`;
}

/** Кадр вида: провинция — кадр боя (combatLabFrame этапа 8, выделены свои бойцы), Realm — карта (stateLabFrame этапа 6). */
export async function playLabFrame(files: FileSource, s: GameState, mode?: string): Promise<Frame> {
  if (s.screen.kind === 'province') {
    const p = s.screen.province;
    return combatLabFrame(files, s, p, defaultSelection(s, p));
  }
  return stateLabFrame(files, 'realm', s, mode);
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `play`: кадр слева, сводка справа; пересчитывается после каждого шага (пауза, шаг, скорость — лаборатории). */
export function playView(frameInto: FrameInto): LabView {
  return {
    id: 'play',
    title: 'полная игра: кадр по экрану партии и сводка (modules=… игры — все настоящие)',
    render(el, s) {
      if (!el.querySelector('#pt-wrap') && !el.querySelector('canvas')) // разметка — один раз (кадр уже есть — не трогать)
        el.innerHTML = '<div id="pt-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="pt-frame"></div><div id="pt-tables"></div></div>';
      // контейнер без разметки (поддельный элемент общего теста видов) — кадр прямо в него, сводки нет
      const tables = el.querySelector<HTMLElement>('#pt-tables');
      if (tables) tables.innerHTML = playTablesHtml(s);
      const mode = query().get('mode') ?? undefined;
      void frameInto(el.querySelector<HTMLElement>('#pt-frame') ?? el, async () => ({
        f: await playLabFrame(s.files, s.state, mode), status: `экран: ${s.state.screen.kind}; такт ${s.state.tick}`, screen: s.state.screen.kind,
      }));
    },
  };
}
