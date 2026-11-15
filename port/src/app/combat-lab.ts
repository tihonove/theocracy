// Виды лаборатории этапа 8 (критерий 4): `combat` — бой в провинции и `battle-stat` — окно итогов боя.
//   combat: кадр провинции (вид этапа 6 с позой людей и снарядами — app/combat-view.ts) с боковой панелью этапа 14 —
//     панель одного человека cVOSelectedMan или группы (числа — поля Man ядра: HP, ST, ATT, DEF, XP, предметы), камера —
//     на выделенных; рядом таблицы: люди (каста, племя, клетка, HP, ST, ATT, DEF, XP, doing, mode/status, цель, приказ),
//     состояние боя провинции (BattleState модуля боя), журнал событий боя; после конца боя — кадр окна итогов.
//     Действия (команды модуля боя через сессию лаборатории — адрес `cmd=`): щелчок по кадру — выделить своего (Shift —
//     добавить), правый — приказ (app/combat-orders.ts: атаковать врага, в здание, идти); кнопки «стоять», «охранять»,
//     «Guard», «выйти из здания», «войти в провинцию». Выделение — параметр адреса `men=1,2` (по умолчанию — свои бойцы на
//     карте, нет — последний свой); камера — `x`, `y` (нет — центр выделенных), `prov`.
//   battle-stat: окно итогов по состоянию (снимок «до» модуля боя и «после» сейчас — app/combat-stat.ts); боя не было —
//     «до» = «после» = сейчас (`win=0` — поражение) — так окно видно на любом состоянии.
// Слой app: модуль боя не правится, читаются его типы живого состояния.

import { casteName, PROVINCE_FRAME_US, type Command, type GameEvent, type GameState, type Man, type Province } from '../core/index.ts';
import type { ManCombat } from '../combat/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { createFrame, frameToRgba, LOCALE_SDB } from '../view/index.ts';
import { paintPanel, panelUiIdle, STUB_VALUES, manClass } from '../view/panels/index.ts';
import { battleStatFiles, battleStatPanel, type BattleStatData } from '../view/panels/windows/index.ts';
import {
  boundView, cellCenter, MAN_H, MAN_W, manAt, menOnMap, sceneMap, screenFiles, WIN_PANEL, worldPx, type Pt,
} from '../view/province/index.ts';
import { paintRealmPointer } from '../view/realm/realm.ts';
import type { Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import { panelLabFrame, type PanelLabView } from './panel-lab.ts';
import { PROVINCE_PARK, provinceLabOpts, type ProvinceLabOpts } from './lab-views.ts';
import { combatPose } from './combat-view.ts';
import { AppSession } from './session.ts';
import { PROPHECY_START_PROVINCE } from './shell.ts';
import { ordersAt } from './combat-orders.ts';
import { battleStatOf, statCensus } from './combat-stat.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const td = (k: string, v: string | number) => `<td data-k="${k}">${typeof v === 'number' ? v : esc(v)}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;
const TRIBE_ITEMS = 9; // число: племя 9 — предметы
const DOING_DYING = 2, DOING_GHOST = 10; // число: cMan.doing
const alive = (m: Man) => (m.cur[0] ?? 0) > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST;
const MODE_REST = 6; // число: cMan +0x104 Rest
/** Имена режимов cMan +0x104 (таблица 0x8317190) и действий +0x11c — для таблицы. */
const MODE_NAMES: Readonly<Record<number, string>> = { 0: 'Move', 1: 'ToBuilding', 3: 'PickUp', 4: 'Attack', 6: 'Rest', 7: 'Guard', 8: 'Patrol', 9: 'Teleport', 10: 'Follow', 11: 'Cast' }; // число: коды mode
const DOING_NAMES: Readonly<Record<number, string>> = { 0: 'стоит', 1: 'идёт', 2: 'умирает', 3: 'переминается', 4: 'удар', 5: 'выстрел', 7: 'заклинание', 10: 'призрак' }; // число: коды doing
const CMD_NAMES: Readonly<Record<number, string>> = { 1: 'идти', 2: 'в здание', 5: 'выйти', 7: 'атаковать', 0xd: 'стоп', 0xe: 'охранять', 0xf: 'Guard' }; // число: коды userCmd

/** События боя в журнале вида. */
export const COMBAT_EVENTS: ReadonlySet<string> = new Set(['manHit', 'manDied', 'itemsLost', 'battleBegin', 'battleEnd', 'surrender', 'outcome',
  'enteredProvince', 'leftProvince', 'unhandled', 'warning', 'buildingOwner', 'provinceOwner', 'manCaste', 'itemDropped', 'itemPicked', 'itemWarning']);

export const playerOf = (s: GameState): number => s.save.game.playerTribe;

/** Провинция вида: адрес `prov`; иначе открытая; иначе 25. */
export function combatProvince(s: GameState, prov?: number): number {
  if (prov !== undefined) return prov;
  return s.screen.kind === 'province' ? s.screen.province : PROPHECY_START_PROVINCE;
}

/** Выделение по умолчанию: есть враги на карте — свои живые бойцы; нет — последний добавленный свой (наибольший номер;
 *  подчинённый — его командир): у состояний move-* это «консольный» человек. */
export function defaultSelection(s: GameState, prov: number): number[] {
  const p = s.save.game.realm.provinces.items[prov];
  if (!p) return [];
  const on = menOnMap(p), player = playerOf(s);
  const own = on.filter(m => m.tribe === player && alive(m));
  const foes = on.some(m => m.tribe !== player && m.tribe !== TRIBE_ITEMS && alive(m));
  const fighters = own.filter(m => manClass(m).soldier);
  if (foes && fighters.length) return fighters.map(m => m.index);
  const last = own.reduce<Man | null>((a, m) => (!a || m.index > a.index ? m : a), null);
  if (!last) return [];
  const g = p.men[player]?.groups.find(x => x.members.includes(last));
  return [(g && alive(g.leader) ? g.leader : last).index];
}

/** Выделение, которое видит вид: только свои живые на карте (мёртвые выпадают — как у оригинала). */
export function liveSelection(s: GameState, prov: number, sel: readonly number[]): number[] {
  const p = s.save.game.realm.provinces.items[prov];
  if (!p) return [];
  const ok = new Set(menOnMap(p).filter(m => m.tribe === playerOf(s) && alive(m)).map(m => m.index));
  return sel.filter(i => ok.has(i));
}

/** Камера на центр выделенных (нет выделенных — на всех чужих/своих людях боя), в границах карты (BoundCoord). */
export function combatCamera(s: GameState, prov: number, sel: readonly number[], grid: { w: number; h: number }): Pt {
  const p = s.save.game.realm.provinces.items[prov];
  const want = new Set(sel);
  let men = p ? menOnMap(p).filter(m => want.has(m.index)) : [];
  if (!men.length && p) men = menOnMap(p).filter(m => m.tribe !== playerOf(s) && m.tribe !== TRIBE_ITEMS && alive(m));
  if (!men.length) return boundView({ x: p?.viewX ?? 0, y: p?.viewY ?? 0 }, WIN_PANEL, worldPx(grid, false), false);
  const c = men.map(m => cellCenter(m.x, m.y, MAN_W, MAN_H));
  const cx = Math.trunc(c.reduce((a, q) => a + q.x, 0) / c.length), cy = Math.trunc(c.reduce((a, q) => a + q.y, 0) / c.length);
  return boundView({ x: cx - (WIN_PANEL.w >> 1), y: cy - (WIN_PANEL.h >> 1) }, WIN_PANEL, worldPx(grid, false), false);
}

// ---------------------------------------------------------------- таблицы

/** Люди таблицы: выделенные, чужие (не предметы), свои бойцы и все, у кого есть приказ/режим не «отдых». */
export function tableMen(s: GameState, prov: number, sel: readonly number[]): Man[] {
  const p = s.save.game.realm.provinces.items[prov];
  if (!p) return [];
  const want = new Set(sel), player = playerOf(s);
  const all = p.men.flatMap((l, t) => (t === TRIBE_ITEMS || !l ? [] : [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]));
  return all.filter(m => m.doing !== DOING_GHOST && (want.has(m.index) || m.tribe !== player || manClass(m).soldier ||
    (m.combat && (m.combat.rt.mode !== MODE_REST || m.combat.mv.userCmd)))).sort((a, b) => a.tribe - b.tribe || a.index - b.index);
}

const live = (m: Man): ManCombat | undefined => m.combat;

/** Строка таблицы людей (data-k — для тестов). */
export function manRow(m: Man, sel: boolean): string {
  const lv = live(m), ft = lv?.ft;
  const target = ft ? (ft.attackTarget || ft.target || 0) : 0;
  const u = lv?.mv.userCmd;
  return `<tr data-m="${m.index}"${sel ? ' class="sel"' : ''}>${td('index', m.index)}${td('tribe', m.tribe)}${td('caste', casteName(m.caste))}` +
    `${td('cell', `${m.x},${m.y}`)}${td('hp', `${m.cur[0]}/${m.max[0]}`)}${td('st', `${m.cur[1]}/${m.max[1]}`)}${td('att', m.cur[2])}${td('def', m.cur[3])}` +
    `${td('xp', m.xp)}${td('doing', `${m.doing} ${DOING_NAMES[m.doing] ?? ''}`.trim())}` +
    `${td('mode', lv ? `${lv.rt.mode} ${MODE_NAMES[lv.rt.mode] ?? ''}`.trim() : '—')}${td('status', lv ? lv.rt.status : '—')}` +
    `${td('target', target || '')}${td('order', u ? `${u.cmd} ${CMD_NAMES[u.cmd] ?? ''}`.trim() : '')}${td('building', m.building || '')}${td('items', m.items.length || '')}</tr>`;
}

/** Состояние боя провинции (BattleState, счётчик капитуляции, снаряды). */
export function battleTableHtml(p: Province): string {
  const b = p.combat?.battle;
  const cell = (k: string, v: string | number) => `<td data-k="${k}">${esc(String(v))}</td>`;
  const yes = (x: boolean | undefined) => (x ? 'да' : 'нет');
  return `<table id="cb-battle">${head(['враги (hostiles)', 'бой идёт', 'конец', 'кадров до конца', 'флаг конца', 'потери: свои', 'враги', 'до: свои', 'до: враги', 'снарядов'])}` +
    `<tr>${cell('hostiles', yes(b?.hostiles))}${cell('situation', yes(b?.situation))}${cell('ending', yes(b?.ending))}${cell('statFrames', b?.statFrames ?? '—')}` +
    `${cell('endFlag', yes(b?.endFlag))}${cell('lossPlayer', b?.losses.player ?? 0)}${cell('lossEnemy', b?.losses.enemy ?? 0)}` +
    `${cell('beforePlayer', b?.before ? b.before.player.join('/') : '—')}${cell('beforeEnemy', b?.before ? b.before.enemy.join('/') : '—')}` +
    `${cell('ufos', p.combat?.ufos?.length ?? 0)}</tr></table>`;
}

export function combatEventText(e: GameEvent): string {
  const { type, ...rest } = e as GameEvent & Record<string, unknown>;
  return `${type} ${Object.entries(rest).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(' ')}`.trim();
}
const EVENTS_SHOWN = 60; // число: строк журнала в виде (своё)

/** Таблицы вида (чистая функция — тестируется в node). */
export function combatTablesHtml(s: Session, prov: number, sel: readonly number[]): string {
  const st = s.state, p = st.save.game.realm.provinces.items[prov];
  if (!p) return `<p id="cb-error" class="err">нет провинции ${prov}</p>`;
  const open = st.screen.kind === 'province' && st.screen.province === prov;
  const impl = s.modules.combat.impl;
  const top = `<p id="cb-head">провинция <b id="cb-prov">${prov}</b> (владелец <b id="cb-owner">${p.owner}</b>, игрок ${playerOf(st)}); бой: <b id="cb-impl">${esc(impl)}</b>` +
    `${impl === 'stub' ? ' — заглушка: люди стоят, приказы не исполняются' : ''}; такт <b id="cb-tick">${st.tick}</b>; ` +
    `${open ? `провинция открыта, кадров <b id="cb-frames">${st.screen.kind === 'province' ? st.screen.frames : 0}</b>` : '<b id="cb-closed">провинция не открыта</b> — кадров боя нет (кнопка «войти»)'}; партия <b id="cb-flow">${st.flow}</b></p>`;
  const want = new Set(sel);
  const men = tableMen(st, prov, sel);
  const people = `<h3>люди</h3><table id="cb-men">${head(['#', 'племя', 'каста', 'клетка', 'HP', 'ST', 'ATT', 'DEF', 'XP', 'doing', 'mode', 'status', 'цель', 'приказ', 'здание', 'предметы'])}` +
    `${men.map(m => manRow(m, want.has(m.index))).join('')}</table>`;
  const ev = s.log.flatMap(r => r.events.filter(e => COMBAT_EVENTS.has(e.type)).map(e => ({ tick: r.tick, e })));
  const events = `<h3>события боя</h3><ul id="cb-events">${ev.slice(-EVENTS_SHOWN).reverse().map(x => `<li>такт ${x.tick}: ${esc(combatEventText(x.e))}</li>`).join('')}</ul>`;
  return `${top}<h3>бой провинции</h3>${battleTableHtml(p)}${people}${events}`;
}

// ---------------------------------------------------------------- действия

/** Команда по кнопке вида (null — нечего слать). */
export function combatActionCommand(s: Session, act: string, prov: number, sel: readonly number[]): Command | null {
  const base = { tribe: playerOf(s.state), province: prov, men: liveSelection(s.state, prov, sel) };
  switch (act) {
    case 'enter': return { type: 'enterProvince', province: prov };
    case 'leave': return { type: 'leaveProvince' };
    case 'stop': return base.men.length ? { type: 'manStop', ...base } : null;
    case 'guard': return base.men.length ? { type: 'manGuard', ...base } : null;
    case 'guardStrict': return base.men.length ? { type: 'manGuard', ...base, strict: true } : null;
    case 'leaveBld': {
      const p = s.state.save.game.realm.provinces.items[prov];
      const inside = p ? p.men[playerOf(s.state)]?.singles.filter(m => m.building && sel.includes(m.index)).map(m => m.index) ?? [] : [];
      return inside.length ? { type: 'manLeave', tribe: base.tribe, province: prov, men: inside } : null;
    }
  }
  return null;
}

/** Послать команды (Session.send → адрес `cmd=`) и сделать такт. */
export async function sendAndStep(s: Session, cmds: readonly Command[]): Promise<GameEvent[]> {
  if (!cmds.length) return [];
  for (const c of cmds) await s.send(c);
  return s.step();
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();
const appOf = (files: FileSource): Promise<AppSession> => { if (!apps.has(files)) apps.set(files, AppSession.open(files)); return apps.get(files)!; };

/** Камера и окно кадра вида: адрес x/y или центр выделенных (карта провинции должна быть загружена — грузит кадр). */
export async function combatLabOpts(files: FileSource, s: GameState, prov: number, sel: readonly number[], o: ProvinceLabOpts = {}): Promise<ProvinceLabOpts> {
  const app = await appOf(files), p = s.save.game.realm.provinces.items[prov];
  if (!p) return { ...o, prov };
  await app.res.load(screenFiles(p)); // карта и постройки (попадание щелчка — по картинкам построек)
  const grid = sceneMap(app.res, p).grid;
  const cam = o.x !== undefined && o.y !== undefined ? { x: o.x, y: o.y } : combatCamera(s, prov, sel, grid);
  return { ...o, prov, v: 0, panel: 1, x: cam.x, y: cam.y }; // число: вид 0 — ближний; боковая панель открыта
}

/** Кадр вида combat: провинция (поза, снаряды) + боковая панель людей (один / группа / пусто). */
export async function combatLabFrame(files: FileSource, s: GameState, prov: number, sel: readonly number[], o: ProvinceLabOpts = {}): Promise<Frame> {
  const men = liveSelection(s, prov, sel);
  const view: PanelLabView = men.length === 0 ? 'panel-side' : men.length === 1 ? 'panel-man' : 'panel-men';
  return panelLabFrame(files, view, s, { ...(await combatLabOpts(files, s, prov, sel, o)), men });
}

/** Кадр окна итогов (данные — battleStatOf или «сейчас»). */
export async function battleStatLabFrame(files: FileSource, d: BattleStatData, pointer: Pt = PROVINCE_PARK): Promise<Frame> {
  const app = await appOf(files);
  await app.res.load([LOCALE_SDB, ...battleStatFiles()]);
  const f = createFrame();
  paintPanel(f, battleStatPanel(d), { state: null as never, province: 0, tribe: 0, res: app.res, values: STUB_VALUES, params: app.params, ui: panelUiIdle() });
  paintRealmPointer(f, app.res, pointer.x, pointer.y, 0);
  return f;
}

/** Данные окна итогов для вида battle-stat: бой был — по снимкам; нет — «до» = «после» = сейчас (`win` — победа). */
export function battleStatLabData(s: GameState, prov: number, win?: boolean): { data: BattleStatData; real: boolean } {
  const d = battleStatOf(s, prov);
  if (d) return { data: win === undefined ? d : { ...d, victory: win }, real: true };
  const p = s.save.game.realm.provinces.items[prov];
  const c = p ? statCensus(p, playerOf(s)) : { player: [], enemy: [] };
  return { data: { victory: win ?? true, cols: [c.player, c.player, c.enemy, c.enemy] }, real: false };
}

/** Щелчок по кадру вида: левая — выделение своего (Shift — переключить), правая — приказ выделенным. */
export async function frameClick(s: Session, prov: number, sel: readonly number[], pt: Pt, button: number, shift: boolean, o: ProvinceLabOpts = {}):
  Promise<{ sel: number[]; cmds: Command[] }> {
  const app = await appOf(s.files), p = s.state.save.game.realm.provinces.items[prov];
  if (!p) return { sel: [...sel], cmds: [] };
  const oo = await combatLabOpts(s.files, s.state, prov, sel, o);
  const view = { x: oo.x!, y: oo.y! }, win = WIN_PANEL;
  if (button === 2) { // число: правая кнопка
    const cmds = ordersAt({ res: app.res, province: p, index: prov, playerTribe: playerOf(s.state), grid: sceneMap(app.res, p).grid }, liveSelection(s.state, prov, sel), pt, view, win);
    return { sel: [...sel], cmds };
  }
  const m = manAt(pt, p, view, win, { pose: combatPose });
  if (!m || m.tribe !== playerOf(s.state) || !alive(m)) return { sel: shift ? [...sel] : [], cmds: [] };
  if (!shift) return { sel: [m.index], cmds: [] };
  return { sel: sel.includes(m.index) ? sel.filter(i => i !== m.index) : [...sel, m.index], cmds: [] };
}

// ---------------------------------------------------------------- виды лаборатории

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');
const menParam = (q: URLSearchParams): number[] | undefined => {
  const v = q.get('men');
  return v ? v.split(',').map(Number).filter(n => Number.isInteger(n)) : undefined;
};

/** Кнопки действий вида. */
export function combatControlsHtml(s: Session, prov: number, status = ''): string {
  const open = s.state.screen.kind === 'province' && s.state.screen.province === prov;
  return `<p id="cb-controls">${open ? '<button data-act="leave">выйти в Realm</button>' : `<button data-act="enter">войти в провинцию ${prov}</button>`}
 · выделенным: <button data-act="stop">стоять (manStop)</button> <button data-act="guard">охранять (manGuard)</button>
 <button data-act="guardStrict">Guard (strict)</button> <button data-act="leaveBld">выйти из здания</button>
 · <button data-act="selDefault">выделить своих бойцов</button> <button data-act="selNone">снять выделение</button></p>
<p><small>Кадр: левая кнопка — выделить своего (Shift — добавить/убрать), правая — приказ выделенным: по врагу — атаковать,
по постройке — в здание, иначе — идти (групповой приказ — каждому своя клетка).</small></p><p id="cb-action-status">${esc(status)}</p>`;
}

export function combatView(frameInto: FrameInto): LabView {
  const sels = new WeakMap<Session, number[]>();
  const said = new WeakMap<Session, string>(); // строка «что сделала последняя команда» (переживает перерисовку)
  const bound = new WeakSet<HTMLElement>();
  const view: LabView = {
    id: 'combat',
    title: 'бой: провинция, люди, приказы',
    render(el, s) {
      const q = query(), o = provinceLabOpts(q), prov = combatProvince(s.state, o.prov);
      if (!sels.has(s)) sels.set(s, menParam(q) ?? defaultSelection(s.state, prov));
      const sel = () => sels.get(s)!;
      if (!bound.has(el)) {
        bound.add(el);
        el.innerHTML = '<div id="cb-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div><div id="cb-frame"></div><div id="cb-stat"></div></div><div id="cb-side"><div id="cb-ctl"></div><div id="cb-tables"></div></div></div>';
        const status = (t: string) => { said.set(s, t); const x = el.querySelector('#cb-action-status'); if (x) x.textContent = t; };
        const done = (cmds: Command[], ev: GameEvent[]) => {
          const bad = ev.filter(e => e.type === 'unhandled');
          status(cmds.length ? `${cmds.map(c => c.type).join(', ')}: ${bad.length ? combatEventText(bad[0]) : 'исполнено'}` : 'нечего слать (никто не выделен?)');
          el.dispatchEvent(new CustomEvent('lab:changed', { bubbles: true }));
          view.render(el, s);
        };
        el.addEventListener('click', ev => {
          const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
          if (!b) return;
          const act = b.dataset.act!;
          if (act === 'selDefault') { sels.set(s, defaultSelection(s.state, prov)); view.render(el, s); return; }
          if (act === 'selNone') { sels.set(s, []); view.render(el, s); return; }
          const c = combatActionCommand(s, act, prov, sel());
          void sendAndStep(s, c ? [c] : []).then(e => done(c ? [c] : [], e)).catch(e => status(String(e)));
        });
        const onCanvas = (ev: MouseEvent) => {
          const c = (ev.target as HTMLElement).closest('canvas#frame') as HTMLCanvasElement | null;
          if (!c || !el.querySelector('#cb-frame')?.contains(c)) return;
          ev.preventDefault();
          const r = c.getBoundingClientRect();
          const pt = { x: Math.floor(((ev.clientX - r.left) * c.width) / r.width), y: Math.floor(((ev.clientY - r.top) * c.height) / r.height) };
          void frameClick(s, prov, sel(), pt, ev.button, ev.shiftKey, o).then(async r2 => {
            sels.set(s, r2.sel);
            if (r2.cmds.length) done(r2.cmds, await sendAndStep(s, r2.cmds));
            else view.render(el, s);
          });
        };
        el.addEventListener('mousedown', ev => { if (ev.button === 0 || ev.button === 2) onCanvas(ev); }); // число: кнопки мыши
        el.addEventListener('contextmenu', ev => { if ((ev.target as HTMLElement).closest('canvas')) ev.preventDefault(); });
      }
      el.querySelector<HTMLElement>('#cb-ctl')!.innerHTML = combatControlsHtml(s, prov, said.get(s) ?? '');
      const cur = liveSelection(s.state, prov, sel());
      el.querySelector<HTMLElement>('#cb-tables')!.innerHTML = combatTablesHtml(s, prov, cur);
      void frameInto(el.querySelector<HTMLElement>('#cb-frame')!, async () => ({
        f: await combatLabFrame(s.files, s.state, prov, cur, o),
        status: `провинция ${prov}; выделено ${cur.length ? cur.join(',') : '—'}; такт ${s.state.tick} (шаг ${s.address.dt} мкс${s.address.dt === PROVINCE_FRAME_US ? ' — кадр провинции' : ''})`,
        screen: 'combat',
      }));
      const stat = el.querySelector<HTMLElement>('#cb-stat')!;
      const d = battleStatOf(s.state, prov), ended = s.log.some(r => r.events.some(e => e.type === 'battleEnd' && (e as { province?: number }).province === prov));
      if (d && ended) {
        if (!stat.querySelector('canvas')) stat.innerHTML = '<h3>окно итогов боя (cVOBattleStat)</h3><canvas id="cb-stat-frame" width="800" height="600"></canvas>';
        void battleStatLabFrame(s.files, d).then(f => drawTo(stat.querySelector<HTMLCanvasElement>('#cb-stat-frame')!, f));
      } else stat.innerHTML = '';
    },
  };
  return view;
}

/** Кадр на canvas (как renderFrameInto, но без строки состояния). */
function drawTo(c: HTMLCanvasElement, f: Frame): void {
  const ctx = c.getContext('2d')!, img = ctx.createImageData(f.width, f.height);
  frameToRgba(f, img.data);
  ctx.putImageData(img, 0, 0);
}

/** Вид battle-stat: окно итогов по состоянию; адрес prov, win=0|1. */
export function battleStatView(frameInto: FrameInto): LabView {
  return {
    id: 'battle-stat',
    title: 'бой: окно итогов (cVOBattleStat)',
    render(el, s) {
      const q = query(), o = provinceLabOpts(q), prov = combatProvince(s.state, o.prov), w = q.get('win');
      const { data, real } = battleStatLabData(s.state, prov, w === null ? undefined : w !== '0');
      void frameInto(el, async () => ({
        f: await battleStatLabFrame(s.files, data, { x: o.px ?? PROVINCE_PARK.x, y: o.py ?? PROVINCE_PARK.y }),
        status: `экран: battle-stat; провинция ${prov}: ${data.victory ? 'Victory' : 'Defeat'}; ${real ? 'снимки боя (до — начало боя, после — сейчас)' : 'боя не было: до = после = сейчас'}; такт ${s.state.tick}`,
        screen: 'battle-stat',
      }));
    },
  };
}
