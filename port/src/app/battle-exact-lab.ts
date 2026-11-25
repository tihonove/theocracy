// Вид лаборатории `battle-exact` (этап 26, критерий 4): бой порта против покадровой записи эталона. Состояние — бой эталона
// из каталога (`battle/c2`, `battle/B1`, … — port/states/battles/*.json: start.tsg эталона + срез lab_slice.py); порт сам
// ведёт бой от Load (команда входа в адресе), шаг лаборатории = кадр провинции. После каждого шага (наблюдатель сессии,
// ставится до первого такта — сверены и первые `t` кадров) — сверка с записью (src/lab/battle-exact.ts): ГСЧ {count, x},
// у каждого человека клетка и жизни. Показ: кадр провинции (вид combat этапа 8) с пометками расходящихся людей — красная
// рамка там, где человек у порта, жёлтая — где он у эталона (вне окна — у края в его сторону); камера — на расходящихся (нет — как combat; `x`/`y` адреса —
// своя); рядом — номер кадра, «совпадает / расходится», первый расходящийся кадр (всего, ГСЧ, люди), список расхождений
// кадра (номер человека, поле, порт против эталона). Записи нет (статическая сборка, нет файла в work/) — так и сказано.
// Адрес (how-to-run.md этапа 26):
//   ?view=battle-exact&state=battle/c2&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original
//    &game=pause&cmd=enterProvince:province=32&t=0
// Слой app: только читает состояние и запись, рисует кадр кодом вида combat.

import { PROVINCE_FRAME_US, type GameState } from '../core/index.ts';
import { fill, intersect, type FileSource, type Frame, type Rect } from '../view/index.ts';
import { cellCenter, MAN_H, MAN_W, manRect, WIN_PANEL, type Pt } from '../view/province/index.ts';
import type { Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import {
  checkFrame, diffText, divergentMen, newTrack, parseBattleRecord, portFrameOf, portMenOf, recordFrame, trackStep,
  type BattleRecord, type BattleTrack, type FrameCheck, type FrameDiff,
} from '../lab/battle-exact.ts';
import { combatLabFrame, combatLabOpts, defaultSelection, liveSelection } from './combat-lab.ts';
import { provinceLabOpts, type ProvinceLabOpts } from './lab-views.ts';

export const BATTLE_VIEW = 'battle-exact';
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cell = (k: string, v: string | number) => `<td data-k="${k}">${typeof v === 'number' ? v : esc(v)}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;
const DIFFS_SHOWN = 80; // число: строк списка расхождений (показ)
const MARK_PORT = 0xf800; // число: RGB565 красный — человек у порта
const MARK_ORACLE = 0xffe0; // число: RGB565 жёлтый — тот же человек у эталона
const MARK_W = 2; // число: толщина рамки, пикселей

/** Состояние сверки сессии: запись (или почему её нет) и ход сверки. */
export interface BattleLab { record: BattleRecord | null; why: string; track: BattleTrack | null }
const labs = new WeakMap<Session, Promise<BattleLab>>();

/** Загрузить запись состояния (`records.frames` описания; файл из work/ со сверкой sha256). */
export async function loadBattleRecord(s: Session): Promise<{ record: BattleRecord | null; why: string }> {
  const f = s.entry.records?.frames;
  if (!f) return { record: null, why: `у состояния ${s.entry.id} нет записи эталона (бои с записью — battle/…)` };
  const b = await s.work(f);
  if (!b) return { record: null, why: `записи эталона нет: work/${f.file} не найден или sha256 не тот (дев-сервер раздаёт work/; пересоздать: ${s.entry.recreate ?? '?'})` };
  try { return { record: parseBattleRecord(b), why: '' }; } catch (e) { return { record: null, why: `запись эталона не читается: ${e instanceof Error ? e.message : String(e)}` }; }
}

/** Подключить сверку к сессии (до первого такта — с кадра 1; позже — с текущего кадра: ранние не видны). Повторно — то же. */
export function attachBattle(s: Session): Promise<BattleLab> {
  let p = labs.get(s);
  if (!p) {
    p = loadBattleRecord(s).then(({ record, why }) => {
      if (!record) return { record, why, track: null };
      const f = portFrameOf(s.state, record.prov);
      const track = newTrack(record, f >= 1 ? f : 1);
      if (f >= 1) trackStep(track, s.state);
      s.observers.push(x => { trackStep(track, x.state); });
      return { record, why, track };
    });
    labs.set(s, p);
  }
  return p;
}

/** Провинция боя: адрес `prov`, иначе записи, иначе описания состояния, иначе открытая. */
export function battleProvince(s: Session, rec: BattleRecord | null, o: ProvinceLabOpts = {}): number {
  return o.prov ?? rec?.prov ?? s.entry.prov ?? (s.state.screen.kind === 'province' ? s.state.screen.province : -1);
}

const rngCell = (c: number, x: number) => `${c} / ${x >>> 0}`;

/** Боковая панель вида (чистая функция — тестируется в node). */
export function battleExactHtml(s: Session, lab: BattleLab, prov = battleProvince(s, lab.record)): string {
  const st: GameState = s.state;
  const f = portFrameOf(st, prov);
  const top = `<p id="be-head">состояние <b>${esc(s.entry.id)}</b>; провинция <b id="be-prov">${prov}</b>; кадр порта <b id="be-frame">${f}</b>` +
    `${lab.record ? ` из ${lab.record.last}` : ''}; такт ${st.tick} (шаг ${s.address.dt} мкс${s.address.dt === PROVINCE_FRAME_US ? ' — кадр провинции' : ''})</p>`;
  if (!lab.record || !lab.track) return `${top}<p id="be-norecord" class="err">${esc(lab.why)}</p>`;
  const r = lab.record, t = lab.track;
  const c: FrameCheck = checkFrame(st, r);
  const status = f < 1 ? `<b id="be-status" data-v="outside">бой не начат</b> (порт не в провинции ${prov}: нужен шаг с командой входа cmd=enterProvince:province=${prov})`
    : !c.recorded ? `<b id="be-status" data-v="norecord">кадра ${f} нет в записи</b>${f > r.last ? ' (запись кончилась)' : ''}`
      : c.diffs.length ? `<b id="be-status" data-v="diverge" class="err">расходится</b> (${c.diffs.length})` : `<b id="be-status" data-v="match" class="ok">совпадает</b>`;
  const rf = c.recorded ? recordFrame(r, f)! : undefined;
  const rng = `<table id="be-rng">${head(['ГСЧ', 'count / x'])}<tr>${cell('who', 'порт')}${cell('port', rngCell(st.rng.main.count, st.rng.main.x))}</tr>` +
    `<tr>${cell('who', 'эталон')}${cell('oracle', rf ? rngCell(rf.rng[0], rf.rng[1]) : '—')}</tr></table>`;
  const firstOf = (x: number | null) => (x === null ? 'нет' : String(x));
  const start = t.from;
  const lateNote = start > 1 ? ` (сверка с кадра ${start}: вид подключён позже — ранние кадры не видны)` : '';
  const first = `<p id="be-first">первый расходящийся кадр: <b id="be-first-any">${firstOf(t.first)}</b>; ГСЧ — <b id="be-first-rng">${firstOf(t.firstRng)}</b>; ` +
    `люди — <b id="be-first-men">${firstOf(t.firstMen)}</b>; сверено кадров ${t.compared} (до ${t.checked})${lateNote}${t.skipped ? `; пропущено ${t.skipped}` : ''}</p>`;
  const rows = (ds: readonly FrameDiff[], id: string) => ds.length === 0 ? `<p id="${id}">—</p>`
    : `<table id="${id}">${head(['человек', 'поле', 'порт', 'эталон'])}${ds.slice(0, DIFFS_SHOWN).map(d => `<tr data-man="${d.man}">` +
      `${cell('man', d.man < 0 ? 'ГСЧ' : d.man)}${cell('field', d.field)}${cell('port', d.port ?? '—')}${cell('oracle', d.oracle)}</tr>`).join('')}</table>` +
      (ds.length > DIFFS_SHOWN ? `<p>… и ещё ${ds.length - DIFFS_SHOWN}</p>` : '');
  const firstList = t.first !== null && t.first !== f
    ? `<details id="be-first-details"><summary>расхождения первого расходящегося кадра ${t.first}</summary><ul>${t.firstDiffs.slice(0, DIFFS_SHOWN).map(d => `<li>${esc(diffText(d))}</li>`).join('')}</ul></details>` : '';
  return `${top}<p>кадр ${f}: ${status}</p>${rng}${first}<h3>расхождения кадра ${f}</h3>${rows(c.diffs, 'be-diffs')}${firstList}` +
    `<p><small>Красная рамка — человек у порта, жёлтая — где он у эталона. Запись: ${esc(r.source ?? '')}. Сверка — src/lab/battle-exact.ts ` +
    `(ГСЧ и выравнивание кадров — как tests/lib/rng-battles.ts).</small></p>`;
}

/** Обвести прямоугольник рамкой толщины MARK_W в пределах окна карты. */
function outline(f: Frame, r: Rect, c: number): void {
  for (const e of [{ x: r.x, y: r.y, w: r.w, h: MARK_W }, { x: r.x, y: r.y + r.h - MARK_W, w: r.w, h: MARK_W },
    { x: r.x, y: r.y, w: MARK_W, h: r.h }, { x: r.x + r.w - MARK_W, y: r.y, w: MARK_W, h: r.h }]) {
    const q = intersect(e, WIN_PANEL);
    if (q.w > 0 && q.h > 0) fill(f, c, q);
  }
}

const EDGE = 24; // число: отступ пометки от края окна карты, пикселей (человек вне окна — пометка у края в его сторону)
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const grow = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + d + d, h: r.h + d + d });
/** Центр клетки человека на экране; вне окна карты (камера в границах карты, люди у края — в рамке за ней) — прижат к краю. */
const toScreen = (x: number, y: number, cam: Pt): Pt => {
  const c = cellCenter(x, y, MAN_W, MAN_H);
  return { x: clamp(WIN_PANEL.x + c.x - cam.x, WIN_PANEL.x + EDGE, WIN_PANEL.x + WIN_PANEL.w - EDGE),
    y: clamp(WIN_PANEL.y + c.y - cam.y, WIN_PANEL.y + EDGE + EDGE, WIN_PANEL.y + WIN_PANEL.h - EDGE) };
};

/** Кадр вида: combat (камера — на расходящихся) + рамки расходящихся людей: порт — красная, эталон — жёлтая. */
export async function battleExactFrame(files: FileSource, s: GameState, prov: number, rec: BattleRecord | null, o: ProvinceLabOpts = {}): Promise<Frame> {
  const c = rec ? checkFrame(s, rec) : null;
  const bad = c ? divergentMen(c.diffs) : [];
  const men = portMenOf(s, prov);
  const onMap = bad.filter(i => { const m = men.get(i); return m && m.x !== 0xffff; }); // число: u16 −1 — не на карте
  const panelSel = liveSelection(s, prov, defaultSelection(s, prov));
  const opts = await combatLabOpts(files, s, prov, onMap.length ? onMap : panelSel, o);
  const f = await combatLabFrame(files, s, prov, panelSel, opts);
  if (!c?.recorded || !bad.length) return f;
  const cam = { x: opts.x ?? 0, y: opts.y ?? 0 };
  const rf = recordFrame(rec!, c.f)!;
  for (const i of bad) {
    const m = men.get(i), o2 = rf.men[String(i)];
    if (o2 && o2[0] >= 0 && o2[1] >= 0) outline(f, grow(manRect(m ?? { caste: 0 }, toScreen(o2[0], o2[1], cam)), MARK_W + 1), MARK_ORACLE); // шире — видна и под красной
    if (m && m.x !== 0xffff) outline(f, manRect(m, toScreen(m.x, m.y, cam)), MARK_PORT); // число: u16 −1 — не на карте
  }
  return f;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `battle-exact`. */
export function battleExactView(frameInto: FrameInto): LabView {
  return {
    id: BATTLE_VIEW,
    title: 'бой против записи эталона кадр в кадр (battle/…)',
    async open(s) { await attachBattle(s); },
    render(el, s) {
      if (!el.querySelector('#be-wrap'))
        el.innerHTML = '<div id="be-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="be-frame-box"></div><div id="be-side"></div></div>';
      const side = el.querySelector<HTMLElement>('#be-side')!, box = el.querySelector<HTMLElement>('#be-frame-box')!;
      const o = provinceLabOpts(query());
      void attachBattle(s).then(lab => {
        const prov = battleProvince(s, lab.record, o);
        side.innerHTML = battleExactHtml(s, lab, prov);
        return frameInto(box, async () => ({
          f: await battleExactFrame(s.files, s.state, prov, lab.record, o),
          status: `бой против эталона; провинция ${prov}; кадр ${portFrameOf(s.state, prov)}; такт ${s.state.tick}`,
          screen: BATTLE_VIEW,
        }));
      });
    },
  };
}
