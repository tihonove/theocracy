// Вид лаборатории `punt` (этап 23): лодка испанцев cPunt — кадр провинции (вид province: карта, постройки, люди, ufoList —
// лодка из app/punt-view.ts) с камерой на лодке, рядом таблица провинций высадки (владелец, puntChecked +0x40a51), лодки
// открытой провинции (точка, кадр) и журнал событий `puntAdded`/`spainLanding`/вход-выход. Вид состояние не меняет.
// Адрес: `prov` — провинция кадра (по умолчанию открытая, иначе 25), `x`/`y` — камера (нет — из сохранения: состояния punt-*
// ставят её на лодку, с границами, как у эталона).
//   view=punt&state=built/punt-25&modules=missions=original&cmd=enterProvince:province=25&t=2

import { PROVINCE_FRAME_US, type GameEvent, type GameState } from '../core/index.ts';
import { LANDING_PROVINCES, PUNT_PROVINCES, realMode } from '../missions/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import type { Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import { provinceLabFrame, provinceLabOpts, type ProvinceLabOpts } from './lab-views.ts';
import { PUNT_ANIM } from './punt-view.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cell = (k: string, v: string | number) => `<td data-k="${k}">${typeof v === 'number' ? v : esc(v)}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;
const HOME = 25; // число: провинция игрока в начале Prophecy (Halls of Freedom)
const EVENTS_SHOWN = 40; // число: строк журнала (своё)
/** События вида. */
export const PUNT_EVENTS: ReadonlySet<string> = new Set(['puntAdded', 'spainLanding', 'missionInfo', 'enteredProvince', 'leftProvince', 'unhandled']);

/** Провинция вида: адрес `prov`; иначе открытая; иначе 25. */
export function puntProvince(s: GameState, o: ProvinceLabOpts): number {
  return o.prov ?? (s.screen.kind === 'province' ? s.screen.province : HOME);
}

/** Таблицы вида (чистая функция — тестируется в node). */
export function puntTablesHtml(s: Session, prov: number): string {
  const st = s.state, items = st.save.game.realm.provinces.items, p = items[prov];
  if (!p) return `<p id="pt-error" class="err">нет провинции ${prov}</p>`;
  const top = `<p id="pt-head">провинция <b>${prov}</b> (владелец ${p.owner}); миссии <b id="pt-impl">${esc(s.modules.missions.impl)}</b>; ` +
    `${realMode(st, prov) ? `открыта, кадров <b id="pt-frames">${st.screen.kind === 'province' ? st.screen.frames : 0}</b>` : `<b id="pt-closed">не открыта</b> (cmd=enterProvince:province=${prov})`}; ` +
    `дата Realm ${st.save.game.realm.day}; партия ${st.flow}</p>`;
  const rows = LANDING_PROVINCES.map(i => `<tr>${cell('prov', i)}${cell('owner', items[i]?.owner ?? '—')}${cell('checked', items[i]?.puntChecked ?? '—')}` +
    `${cell('boat', PUNT_PROVINCES.includes(i) ? 'да' : 'нет')}${cell('punts', items[i]?.punts?.length ?? 0)}</tr>`).join('');
  const table = `<table id="pt-provs">${head(['провинция', 'владелец', 'puntChecked', 'бывает лодка', 'лодок сейчас'])}${rows}</table>`;
  const punts = p.punts ?? [];
  const list = punts.length ? `<table id="pt-punts">${head(['точка', 'кадр'])}${punts.map(u => `<tr>${cell('pos', `${u.x},${u.y}`)}${cell('frame', u.frame)}</tr>`).join('')}</table>`
    : `<p id="pt-none">лодки нет (встаёт при входе в 15/25/32 с puntChecked = 1; ufoList — живое состояние)</p>`;
  const ev = s.log.flatMap(r => r.events.filter((e: GameEvent) => PUNT_EVENTS.has(e.type)).map(e => ({ tick: r.tick, e })));
  const text = (e: GameEvent) => `${e.type} ${Object.entries(e).filter(([k]) => k !== 'type').map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(' ')}`;
  const log = `<h3>журнал</h3><ul id="pt-events">${ev.slice(-EVENTS_SHOWN).reverse().map(x => `<li>такт ${x.tick}: ${esc(text(x.e))}</li>`).join('') || '<li>—</li>'}</ul>`;
  return `${top}<h3>провинции высадки</h3>${table}<h3>лодки (cPunt)</h3>${list}${log}<p><small>FUN_081ed050: высадка испанцев ` +
    `ставит puntChecked := 1 провинции высадки; лодка (${esc(PUNT_ANIM)} + тень вычитанием) — в 15, 25, 32, пока игрок внутри; ` +
    `при каждом входе встаёт снова (stages/23-mechanics/out/punt.md).</small></p>`;
}

/** Кадр вида: провинция `prov` (вид и камера — из сохранения или адреса). */
export async function puntLabFrame(files: FileSource, s: GameState, prov: number, o: ProvinceLabOpts = {}): Promise<Frame> {
  return provinceLabFrame(files, 'province', s, { ...o, prov });
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `punt`. */
export function puntView(frameInto: FrameInto): LabView {
  return {
    id: 'punt',
    title: 'лодка испанцев у берега (cPunt): провинции высадки 15/25/32',
    render(el, s) {
      if (!el.querySelector('#pt-wrap'))
        el.innerHTML = '<div id="pt-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="pt-frame"></div><div id="pt-side"></div></div>';
      const o = provinceLabOpts(query()), prov = puntProvince(s.state, o);
      el.querySelector<HTMLElement>('#pt-side')!.innerHTML = puntTablesHtml(s, prov);
      void frameInto(el.querySelector<HTMLElement>('#pt-frame')!, async () => ({
        f: await puntLabFrame(s.files, s.state, prov, o),
        status: `лодка; провинция ${prov}; такт ${s.state.tick} (шаг ${s.address.dt} мкс${s.address.dt === PROVINCE_FRAME_US ? ' — кадр провинции' : ''})`,
        screen: 'punt',
      }));
    },
  };
}
