// Вид лаборатории `lightning` (этап 23): молния Spears of Lightning — кадр провинции (вид combat этапа 8: люди, снаряды и
// молнии из ufoList — app/lightning-view.ts) с камерой на последней молнии (нет — на владельце Spears of Lightning; нет и его —
// как combat), рядом таблица молний (кадр, точка, клетка), владельцы предмета 27 и журнал ударов. Вид состояние не меняет.
// Адрес: как у combat (`prov` — по умолчанию 25, `x`/`y` — камера).
//   view=lightning&state=built/lightning-duel&modules=combat=original&cmd=enterProvince:province=25&t=45

import { PROVINCE_FRAME_US, menOf, type GameEvent, type GameState, type Man, type Province } from '../core/index.ts';
import { equipped, isLightningUfo, pxToCell, LIGHTNING_FRAMES, type LightningUfo } from '../combat/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { WIN_PANEL } from '../view/province/index.ts';
import type { Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import { combatLabFrame, combatEventText, defaultSelection, liveSelection } from './combat-lab.ts';
import { provinceLabOpts, type ProvinceLabOpts } from './lab-views.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cell = (k: string, v: string | number) => `<td data-k="${k}">${typeof v === 'number' ? v : esc(v)}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;
const HOME = 25; // число: провинция боёв эталона (Halls of Freedom)
const SL = 27; // число: тип предмета Spears of Lightning
const EVENTS_SHOWN = 40; // число: строк журнала (своё)
/** События вида. */
export const LIGHTNING_EVENTS: ReadonlySet<string> = new Set(['manHit', 'manDied', 'enteredProvince', 'leftProvince']);

export const lightningUfos = (p: Province | undefined): LightningUfo[] => (p?.combat?.ufos ?? []).filter(isLightningUfo);
/** Люди провинции с надетым Spears of Lightning. */
export const lightningBearers = (p: Province | undefined): Man[] =>
  (p?.men ?? []).flatMap(l => menOf(l)).filter(m => m.items.some(it => it.type === SL && equipped(it)));

/** Провинция вида: адрес `prov`; иначе 25. */
export const lightningProvince = (o: ProvinceLabOpts): number => o.prov ?? HOME;

/** Камера: центр окна карты на последней молнии; нет — null (камера вида combat: на выделенных). */
export function lightningCamera(p: Province | undefined): { x: number; y: number } | null {
  const u = lightningUfos(p).at(-1);
  return u ? { x: u.x - (WIN_PANEL.w >> 1), y: u.y - (WIN_PANEL.h >> 1) } : null;
}

/** Таблицы вида (чистая функция — тестируется в node). */
export function lightningTablesHtml(s: Session, prov: number): string {
  const st: GameState = s.state, p = st.save.game.realm.provinces.items[prov];
  if (!p) return `<p id="lt-error" class="err">нет провинции ${prov}</p>`;
  const open = st.screen.kind === 'province' && st.screen.province === prov;
  const top = `<p id="lt-head">провинция <b>${prov}</b> (владелец ${p.owner}); бой <b id="lt-impl">${esc(s.modules.combat.impl)}</b>; ` +
    `${open ? `открыта, кадров <b id="lt-frames">${st.screen.kind === 'province' ? st.screen.frames : 0}</b>` : `<b id="lt-closed">не открыта</b> (cmd=enterProvince:province=${prov})`}</p>`;
  const bearers = lightningBearers(p);
  const who = bearers.length === 0 ? '<p id="lt-nobody">ни у кого нет надетого Spears of Lightning (предмет 27)</p>'
    : `<table id="lt-bearers">${head(['номер', 'племя', 'каста', 'клетка', 'HP', 'ATT'])}${bearers.map(m => `<tr>${cell('index', m.index)}${cell('tribe', m.tribe)}` +
      `${cell('caste', m.caste)}${cell('cell', `${m.x},${m.y}`)}${cell('hp', m.cur[0])}${cell('att', m.cur[2])}</tr>`).join('')}</table>`;
  const ls = lightningUfos(p);
  const table = ls.length === 0 ? '<p id="lt-none">молний нет (ufoList — живое состояние; молния живёт 18 кадров)</p>'
    : `<table id="lt-list">${head(['№ в ufoList', 'кадр', 'точка', 'клетка людей'])}${ls.map(u => {
      const c = pxToCell(u.x, u.y), i = (p.combat?.ufos ?? []).indexOf(u);
      return `<tr>${cell('i', i)}${cell('frame', `${u.lightning} / ${LIGHTNING_FRAMES - 1}`)}${cell('pos', `${u.x},${u.y}`)}${cell('cell', `${c.x},${c.y}`)}</tr>`;
    }).join('')}</table>`;
  const ev = s.log.flatMap(r => r.events.filter((e: GameEvent) => LIGHTNING_EVENTS.has(e.type)).map(e => ({ tick: r.tick, e })));
  const log = `<h3>журнал</h3><ul id="lt-events">${ev.slice(-EVENTS_SHOWN).reverse().map(x => `<li>такт ${x.tick}: ${esc(combatEventText(x.e))}</li>`).join('') || '<li>—</li>'}</ul>`;
  return `${top}<h3>Spears of Lightning</h3>${who}<h3>молнии (cLightningUFO)</h3>${table}${log}<p><small>cMI_Spears_of_Lightning::vslot4 0x81fe700: ` +
    `при каждом своём ударе (ближний, бросок — при вылете, заклинание) — молния в клетке цели; урон не меняется, ГСЧ не тратится. ` +
    `cLightningUFO::vslot2 0x820e260: кадр +1 до 17, затем удалить (stages/23-mechanics/out/lightning.md).</small></p>`;
}

/** Кадр вида: combat с камерой на молнии. */
export async function lightningLabFrame(files: FileSource, s: GameState, prov: number, o: ProvinceLabOpts = {}): Promise<Frame> {
  const p = s.save.game.realm.provinces.items[prov];
  const cam = o.x !== undefined && o.y !== undefined ? null : lightningCamera(p);
  const sel = liveSelection(s, prov, defaultSelection(s, prov));
  return combatLabFrame(files, s, prov, sel, cam ? { ...o, x: cam.x, y: cam.y } : o);
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `lightning`. */
export function lightningView(frameInto: FrameInto): LabView {
  return {
    id: 'lightning',
    title: 'молния Spears of Lightning: бой, молнии в ufoList',
    render(el, s) {
      if (!el.querySelector('#lt-wrap'))
        el.innerHTML = '<div id="lt-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="lt-frame"></div><div id="lt-side"></div></div>';
      const o = provinceLabOpts(query()), prov = lightningProvince(o);
      el.querySelector<HTMLElement>('#lt-side')!.innerHTML = lightningTablesHtml(s, prov);
      void frameInto(el.querySelector<HTMLElement>('#lt-frame')!, async () => ({
        f: await lightningLabFrame(s.files, s.state, prov, o),
        status: `молния; провинция ${prov}; такт ${s.state.tick} (шаг ${s.address.dt} мкс${s.address.dt === PROVINCE_FRAME_US ? ' — кадр провинции' : ''})`,
        screen: 'lightning',
      }));
    },
  };
}
