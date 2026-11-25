// Вид лаборатории `dragon` (этап 23): дракон миссии 6 — кадр провинции (вид combat этапа 8: люди, снаряды и семья дракона
// из ufoList — app/dragon-view.ts) с камерой на драконе (или на шаре/взрыве; нет — как combat), рядом таблица дракона
// (состояние, направление, место, цель, точки полёта, кадр, задержка), шары и взрывы, состояние М6 и журнал событий
// `dragon`/`missionDragon`/`manDied`. Вид состояние не меняет. Адрес: как у combat (`prov` — по умолчанию 43, `x`/`y` — камера).
//   view=dragon&state=built/dragon-m6&modules=combat=original,missions=original&cmd=enterProvince:province=43&t=120

import { PROVINCE_FRAME_US, type GameEvent, type GameState, type Province } from '../core/index.ts';
import { DSTATE, isDragonUfo, type Dragon, type DragonBall, type DragonSplash, type DragonUfo } from '../combat/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { WIN_PANEL } from '../view/province/index.ts';
import type { Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import { combatLabFrame, combatEventText, defaultSelection, liveSelection } from './combat-lab.ts';
import { provinceLabOpts, type ProvinceLabOpts } from './lab-views.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cell = (k: string, v: string | number) => `<td data-k="${k}">${typeof v === 'number' ? v : esc(v)}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;
const DRAGON_PROV = 43; // число: провинция М6
const M6 = 6; // число: номер миссии
const STATE_NAMES = ['show', 'fly', 'attack', 'hide', 'die', 'none']; // cDragon +0x10
const DIR_NAMES = ['left', 'right', 'up', 'down']; // cDragon +0x18
const EVENTS_SHOWN = 60; // число: строк журнала (своё)
/** События вида. */
export const DRAGON_EVENTS: ReadonlySet<string> = new Set(['dragon', 'missionDragon', 'manDied', 'missionResult', 'missionInfo', 'enteredProvince', 'leftProvince', 'unhandled']);

export const dragonUfos = (p: Province | undefined): DragonUfo[] => (p?.combat?.ufos ?? []).filter(isDragonUfo);
export const dragonOf = (p: Province | undefined): Dragon | undefined => dragonUfos(p).find((u): u is Dragon => u.kind === 'dragon');

/** Провинция вида: адрес `prov`; иначе 43. */
export const dragonProvince = (o: ProvinceLabOpts): number => o.prov ?? DRAGON_PROV;

/** Камера: центр окна карты на драконе (или первом шаре/взрыве); нет — null (камера вида combat). */
export function dragonCamera(p: Province | undefined): { x: number; y: number } | null {
  const u = dragonOf(p) ?? dragonUfos(p)[0];
  if (!u) return null;
  return { x: u.x - (WIN_PANEL.w >> 1), y: u.y - (WIN_PANEL.h >> 1) };
}

/** Таблицы вида (чистая функция — тестируется в node). */
export function dragonTablesHtml(s: Session, prov: number): string {
  const st: GameState = s.state, p = st.save.game.realm.provinces.items[prov];
  if (!p) return `<p id="dr-error" class="err">нет провинции ${prov}</p>`;
  const m = st.save.game.missions.missions[M6 - 1];
  const open = st.screen.kind === 'province' && st.screen.province === prov;
  const top = `<p id="dr-head">провинция <b>${prov}</b> (владелец ${p.owner}); бой <b id="dr-impl">${esc(s.modules.combat.impl)}</b>, миссии ` +
    `<b>${esc(s.modules.missions.impl)}</b>; ${open ? `открыта, кадров <b id="dr-frames">${st.screen.kind === 'province' ? st.screen.frames : 0}</b>` : '<b id="dr-closed">не открыта</b> (cmd=enterProvince:province=43)'}; ` +
    `М6 complete/active/initialized: <b id="dr-m6">${m ? `${m.flags[0]}/${m.flags[1]}/${m.flags[2]}` : '—'}</b>; партия ${st.flow}</p>`;
  const d = dragonOf(p);
  const dragon = !d ? '<p id="dr-none">дракона нет (появляется при входе в 43, пока М6 идёт; ufoList — живое состояние)</p>'
    : `<table id="dr-dragon">${head(['состояние', 'направление', 'место', 'кадр', 'задержка', 'шагов', 'цель', 'атака', 'уход', 'люди найдены', 'смерть'])}<tr>` +
      `${cell('state', `${d.state} ${STATE_NAMES[d.state] ?? ''}`)}${cell('dir', `${d.dir} ${DIR_NAMES[d.dir] ?? ''}`)}${cell('pos', `${d.x},${d.y}`)}` +
      `${cell('frame', d.frame)}${cell('delay', d.delay)}${cell('steps', d.steps)}${cell('target', `${d.tgtX},${d.tgtY}`)}${cell('atk', `${d.atkX},${d.atkY}`)}` +
      `${cell('away', `${d.awayX},${d.awayY}`)}${cell('found', d.found ? 'да' : 'нет')}${cell('die', d.dieReq ? `клетка ${d.dieX},${d.dieY}` : '—')}</tr></table>`;
  const rest = dragonUfos(p).filter((u): u is DragonBall | DragonSplash => u.kind !== 'dragon');
  const balls = rest.length === 0 ? '' : `<table id="dr-balls">${head(['что', 'место', 'кадр', 'цель / шагов'])}${rest.map(u => `<tr>${cell('kind', u.kind)}${cell('pos', `${u.x},${u.y}`)}${cell('frame', u.frame)}` +
    `${cell('to', u.kind === 'ball' ? `${u.tx},${u.ty} / ${u.steps}` : '—')}</tr>`).join('')}</table>`;
  const ev = s.log.flatMap(r => r.events.filter((e: GameEvent) => DRAGON_EVENTS.has(e.type)).map(e => ({ tick: r.tick, e })));
  const log = `<h3>журнал</h3><ul id="dr-events">${ev.slice(-EVENTS_SHOWN).reverse().map(x => `<li>такт ${x.tick}: ${esc(combatEventText(x.e))}</li>`).join('') || '<li>—</li>'}</ul>`;
  return `${top}<h3>дракон (cDragon)</h3>${dragon}${balls}${log}<p><small>Автомат cDragon::vslot2 0x8178810: none → show (заход, 1 Rnd) → fly → ` +
    `attack (шар на кадре 20) → fly → hide → none (задержка 30…160, 1 Rnd). Взрыв: на кадре 10 — гибель всех живых в радиусе 11 клеток. ` +
    `Убить дракона можно только кольцом Dragon Ring в пещере (stages/23-mechanics/out/dragon.md).</small></p>`;
}

/** Кадр вида: combat с камерой на драконе. */
export async function dragonLabFrame(files: FileSource, s: GameState, prov: number, o: ProvinceLabOpts = {}): Promise<Frame> {
  const p = s.save.game.realm.provinces.items[prov];
  const cam = o.x !== undefined && o.y !== undefined ? null : dragonCamera(p);
  const sel = liveSelection(s, prov, defaultSelection(s, prov));
  return combatLabFrame(files, s, prov, sel, cam ? { ...o, x: cam.x, y: cam.y } : o);
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `dragon`. */
export function dragonView(frameInto: FrameInto): LabView {
  return {
    id: 'dragon',
    title: 'дракон М6: провинция 43, автомат, шар и взрыв',
    render(el, s) {
      if (!el.querySelector('#dr-wrap'))
        el.innerHTML = '<div id="dr-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="dr-frame"></div><div id="dr-side"></div></div>';
      const o = provinceLabOpts(query()), prov = dragonProvince(o);
      el.querySelector<HTMLElement>('#dr-side')!.innerHTML = dragonTablesHtml(s, prov);
      void frameInto(el.querySelector<HTMLElement>('#dr-frame')!, async () => ({
        f: await dragonLabFrame(s.files, s.state, prov, o),
        status: `дракон; провинция ${prov}; такт ${s.state.tick} (шаг ${s.address.dt} мкс${s.address.dt === PROVINCE_FRAME_US ? ' — кадр провинции' : ''})`,
        screen: 'dragon',
      }));
    },
  };
}
