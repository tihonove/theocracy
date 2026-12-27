// Окно построений TeamHandler (этап 32, кусок Б) — состояние окна, данные вида и ввод. Чистый код.
// Источник 📖 theocracy.real: FUN_081e71e0 (открытие), FUN_08180230 (цикл окна), клиенты окон cVOLdrWndClient::vslot2
// 0x8184cf0, cVOInfWndClient::vslot2 0x8186dc0, cVOInfWindowF::vslot2 0x81866a0, cVOLClub::vslot2 0x8184590; вид —
// view/panels/windows/teamhandler.ts.
//   Открытие (клавиша t — eKeyCode 0x1f, FUN_081e2330 case 0x1f; кнопка form верхней полосы — cVOProvince::Notify 0xc1):
//     лидер окна DAT_0864684e — выделенный (cProvince vtable+0x5c: выделен ровно один — он ✅ кадр comm), если он
//     командирской касты (IS_LEADER_CASTE), иначе нет.
//   Каждый кадр цикла: «труба» {4, 1, племя} ❓ (снять выделение), cProvince::Do (партия идёт), лидер умер / призрак — его
//     нет (FUN_08180090); текст полосы — GetHelpText объекта под курсором («NULL» — пусто).
//   Нажатие (сообщение 4, 0) по объекту в фокусе:
//     клиент лидеров — номер y / 0x2e среди живых бойцов-командиров (vtable+0x10) → лидер окна (меньше их — иначе ничего);
//     cVOLClub — лидера нет (окно «одиноких» одиночек провинции);
//     клиент «одиноких» — номер ((y − 3) / 0x30)·0x11 + (x − 3) / 0x1c среди показанных → его тащат (DAT_0864684c);
//     сетка (cVOInfWindowF) — клетка ((x − 0x53) / 0x2c, (y − 0x1c) / 0x2c): человек клетки тащат (нет — не тащат), и если
//       он есть — шаблон активной сетки лидера := −1 (команда teamGridCustom).
//   Отпускание (4, 1) по объекту в фокусе, если тащат:
//     сетка — клетка в 0…10 по обеим осям → 0x2d ChangePosInForm (teamPlace);
//     клиент лидеров — тащат не командира, номер командира как при нажатии, CanLead(командир, каста +0xb3) → 0x2b
//       AddInferiorToLeader (teamAdd);
//     cVOLClub — тащат не командира → 0x2c RemoveInferiorFromTeam (leaveSquad);
//   затем цикл окна (сообщение 4, 1 без объекта) — не тащат.
//   Радио строев (DAT_08646850): с Shift (Intuition +0x73/+0x74) — 0x30 CopyFormation(лидер, текущая, новая) (teamCopy);
//     затем cMsgSender «changeform» (DAT_08645c28, номер строя) и +0x1bc := новая (teamSetGrid). «changeform» — не звук:
//     подписчик — cVOManPanel (радио строя боковой панели, cVOManPanel.c Subscribe); панель порта берёт +0x1bc каждый кадр 📖.
//   Радио шаблонов (DAT_08646854): 0x2e ChangeDefFormation(лидер, шаблон, активная сетка) (teamLayout); повторное нажатие
//     нажатой — индекс 6 → шаблон нажатой (+0xf0) — то же.
//   Ползунки окон (cVOSlider / cVODragBox; этап 40): бегунок тащится — нажатие левой в бегунке (cVODragBox::Process), движение —
//     y бегунка в [0, высота ползунка − высота бегунка], значение = YY·max/0xffff пикселей, клиент окна в y = −значение (окно
//     лидеров — cVOLdrWindow::Notify 0x8185d50, «одиноких» — cVOInfWindow::Notify 0x8187ed0); отпускание — не взят. Формулы —
//     view/panels/windows/teamhandler.ts (teamSlideValue, teamScrollMax) ✅ память эталона e40-team.
//   Выход: Exit, Escape (eKeyCode 1), t (0x1f) — у живого лидера, ведущего строй, 0x33 AssembleFormation (teamAssemble);
//     после окна FUN_081e71e0: «труба» {4, 1, племя} и cProvince vtable+0x40(лидер) — порт: выделение := лидер окна (✅ память
//     эталона после Exit: SelectedMen = [герой], tests/team-window-oracle.test.ts; разбор «трубы» 1 не сделан).

import type { Command, GameState, Man, Province } from '../core/index.ts';
import { IS_LEADER_CASTE, menOf } from '../core/index.ts';
import { canLead, FORMATION_TEMPLATES, gridsPeek } from '../combat/index.ts';
import type { InputEvent } from '../input/index.ts';
import type { PanelCtx } from '../view/panels/index.ts';
import { manClass } from '../view/panels/province/man.ts';
import { MAN_CLASSES } from '../view/panels/province/tables.gen.ts';
import { TH_FILES, TH_GRID, TH_INF, TH_LDR, teamFocusPath, teamRects, teamScrollMax, teamSlideValue, teamThumbAt, teamThumbBound, teamTree, type TeamView } from '../view/panels/windows/index.ts';

export const TEAM_KEY = 0x1f; // число: eKeyCode t (FUN_081e2330 case 0x1f)
const KEY_ESC = 1; // число: eKeyCode Escape (цикл FUN_08180230: сообщение 8, код 1 или 0x1f)
const SHIFT = 1; // число: бит Shift квалификатора (cIntuition +0xb0)
const LEFT = 0; // число: левая кнопка
const DYING = 2, GHOST = 10; // число: doing 2 / 10
const LONELY_PAD = 3; // число: cVOInfWndClient::vslot2 — (x − 3), (y − 3)

/** Состояние окна (оболочка): лидер окна и кого тащат (Man.index; 0 — нет), фаза мигания, прокрутки; бегунки ползунков (y) и
 *  взятый бегунок (этап 40; нет — вверху, не взят). */
export interface TeamWin {
  leader: number;
  drag: number;
  blink: boolean;
  ldrScroll: number;
  lonelyScroll: number;
  ldrThumb?: number;
  lonelyThumb?: number;
  slide?: { which: 'ldr' | 'lonely'; grab: number } | null;
}

const alive = (m: Man | null | undefined): m is Man => !!m && (m.cur[0] ?? 0) > 0 && m.doing !== DYING && m.doing !== GHOST;
const soldier = (m: Man): boolean => !!MAN_CLASSES[m.caste]?.soldier;

/** FUN_081e71e0: лидер окна — выделенный командир: cProvince vtable+0x5c — выделен ровно один (✅ кадр comm: три
 *  выделенных командира (Alt+l) — окно без лидера, кадр = кадру none). */
export function teamOpen(p: Province | undefined, selected: readonly number[]): TeamWin {
  const by = byIndex(p);
  const m = selected.length === 1 ? by.get(selected[0]!) : undefined;
  return { leader: m && IS_LEADER_CASTE[m.caste] ? m.index : 0, drag: 0, blink: false, ldrScroll: 0, lonelyScroll: 0 };
}

function byIndex(p: Province | undefined): Map<number, Man> {
  const out = new Map<number, Man>();
  for (const l of p?.men ?? []) if (l) for (const m of menOf(l)) out.set(m.index, m);
  return out;
}

/** Лидер окна, если он есть и живой (manByIndex[DAT_0864684e], doing ≠ 10; для показа сетки — ещё HP > 0, doing ≠ 2). */
function windowLeader(p: Province | undefined, w: TeamWin): Man | null {
  const m = w.leader ? byIndex(p).get(w.leader) : undefined;
  return m && m.doing !== GHOST ? m : null;
}

/** Данные вида окна. */
export function teamViewOf(s: GameState, province: number, tribe: number, w: TeamWin, help: string | null = null): TeamView {
  const p = s.save.game.realm.provinces.items[province];
  const list = p?.men[tribe];
  const L0 = windowLeader(p, w), leader = alive(L0) ? L0 : null; // мёртвый / умирающий лидер — его нет (цикл: FUN_08180090)
  const leads = !!leader && manClass(leader).leads;
  const group = leader ? list?.groups.find(g => g.leader === leader) : undefined;
  const lonely = (leader ? group?.members ?? [] : list?.singles ?? []).filter(m => alive(m) && soldier(m));
  const by = byIndex(p);
  let grid: (Man | null)[] = [], gridNo = 0, template = -1;
  if (leader && leads) {
    const g = gridsPeek(leader);
    gridNo = leader.unk1bc;
    grid = (g.cells[gridNo] ?? []).map(i => (i ? by.get(i) ?? null : null));
    template = (g.tail[gridNo] ?? 0) << 16 >> 16; // число: s16 (+0xc сетки)
  }
  return {
    leaders: (list?.groups ?? []).map(g => g.leader).filter(m => alive(m) && soldier(m)),
    leader, leads, lonely, grid, gridNo, template, inferiors: group?.members.length ?? 0,
    templates: FORMATION_TEMPLATES, blink: w.blink, help, ldrScroll: w.ldrScroll, lonelyScroll: w.lonelyScroll,
    ldrThumb: w.ldrThumb ?? 0, lonelyThumb: w.lonelyThumb ?? 0,
  };
}

/** Текст полосы: GetHelpText объекта под точкой («NULL» — пусто). */
export function teamHelpText(c: PanelCtx, v: TeamView, x: number, y: number): string | null {
  const id = teamFocusPath(teamTree(c, v), x, y).reverse().find(n => n.key)?.key ?? null;
  if (!id) return null;
  const t = c.res.str(id);
  return t === 'NULL' ? null : t;
}

/** Кадр окна (цикл FUN_08180230): мигание выделения лидера — каждый Paint клиента лидеров (у порта — раз в кадр провинции:
 *  частота цикла окна у оригинала — кадр cProvince::Do ❓; ✅ кадры эталона — одна из двух фаз). */
export const teamFrame = (w: TeamWin): TeamWin => ({ ...w, blink: !w.blink });

export interface TeamInputResult { win: TeamWin; commands: Command[]; close: boolean }

/** Ввод окна: событие и сработавшие кнопки оболочки (id th-*). */
export function teamInput(c: PanelCtx, w: TeamWin, e: InputEvent, fired: readonly string[]): TeamInputResult {
  const s = c.state, base = { tribe: c.tribe, province: c.province };
  const v = teamViewOf(s, c.province, c.tribe, w);
  const commands: Command[] = [];
  let win = { ...w };
  let close = false;
  const L = v.leader;
  for (const id of fired) {
    if (id === 'th-exit') close = true;
    else if (id.startsWith('th-form') && L && v.leads) {
      const k = Number(id.slice('th-form'.length));
      if (k !== v.gridNo) { // радио с «залипанием» (+0x7c = 1): нажатая — сообщения нет
        if (e.kind !== 'key' && e.kind !== 'keyup' && e.kind !== 'move' && ((e.qualifier ?? 0) & SHIFT)) commands.push({ type: 'teamCopy', ...base, leader: L.index, from: v.gridNo, to: k });
        commands.push({ type: 'teamSetGrid', ...base, leader: L.index, grid: k });
      }
    } else if (id.startsWith('th-tpl') && L && v.leads) {
      commands.push({ type: 'teamLayout', ...base, leader: L.index, grid: v.gridNo, template: Number(id.slice('th-tpl'.length)) });
    }
  }
  if (e.kind === 'key' && (e.code === KEY_ESC || e.code === TEAM_KEY)) close = true;
  // этап 40: бегунки ползунков (cVODragBox::Process): взять / тащить / отпустить
  if (e.kind === 'down' && e.button === LEFT) { const t = teamThumbAt(c, v, e.x, e.y); if (t) win.slide = { which: t.which, grab: t.grab }; }
  else if (e.kind === 'move' && win.slide) win = teamSlide(c, v, win, e.y);
  else if (e.kind === 'up' && e.button === LEFT && win.slide) win.slide = null;
  const path = e.kind === 'down' || e.kind === 'up' ? teamFocusPath(teamTree(c, v), e.x, e.y).map(n => n.id) : [];
  const focus = path.at(-1);
  const R = teamRects(c, v);
  const ldrAt = (y: number): Man | null => { const i = Math.trunc((y - R.ldrClient.y) / TH_LDR.dy); return i >= 0 && i < v.leaders.length ? v.leaders[i]! : null; };
  const by = byIndex(s.save.game.realm.provinces.items[c.province]);
  if (e.kind === 'down' && e.button === LEFT) {
    if (focus === 'ldr-client') { const m = ldrAt(e.y); if (m) win.leader = m.index; }
    else if (focus === 'club') win.leader = 0;
    else if (focus === 'lonely-client') {
      const k = Math.trunc((e.y - R.lonelyClient.y - LONELY_PAD) / TH_INF.dy) * TH_INF.row + Math.trunc((e.x - R.lonelyClient.x - LONELY_PAD) / TH_INF.dx);
      const m = v.lonely[k];
      if (m) win.drag = m.index;
    } else if (focus === 'grid' && L) {
      const x = Math.trunc((e.x - R.inf.x - TH_GRID.cx) / TH_GRID.cell), y = Math.trunc((e.y - R.inf.y - TH_GRID.cy) / TH_GRID.cell);
      const m = x >= 0 && y >= 0 && x < TH_GRID.n && y < TH_GRID.n ? v.grid[x + y * TH_GRID.n] ?? null : null;
      win.drag = m ? m.index : 0;
      if (m) commands.push({ type: 'teamGridCustom', ...base, leader: L.index });
    }
  }
  if (e.kind === 'up' && e.button === LEFT) {
    const d = win.drag ? by.get(win.drag) : undefined, dm = d && d.doing !== GHOST ? d : null;
    if (dm) {
      if (focus === 'grid' && L) {
        const x = Math.trunc((e.x - R.inf.x - TH_GRID.cx) / TH_GRID.cell), y = Math.trunc((e.y - R.inf.y - TH_GRID.cy) / TH_GRID.cell);
        if (x >= 0 && y >= 0 && x < TH_GRID.n && y < TH_GRID.n) commands.push({ type: 'teamPlace', ...base, man: dm.index, x, y });
      } else if (focus === 'ldr-client' && !IS_LEADER_CASTE[dm.caste]) {
        const m = ldrAt(e.y);
        if (m && canLead(m, dm.casteField)) commands.push({ type: 'teamAdd', ...base, leader: m.index, man: dm.index });
      } else if (focus === 'club' && !IS_LEADER_CASTE[dm.caste]) commands.push({ type: 'leaveSquad', ...base, men: [dm.index] });
    }
    win.drag = 0;
  }
  if (close && L && alive(L) && v.leads) commands.push({ type: 'teamAssemble', ...base, leader: L.index });
  return { win, commands, close };
}

/** Движение взятого бегунка: y бегунка (Bound), значение ползунка — прокрутка клиента (этап 40). */
function teamSlide(c: PanelCtx, v: TeamView, w: TeamWin, y: number): TeamWin {
  const sl = w.slide!, R = teamRects(c, v), r = sl.which === 'ldr' ? R.ldrSlider : R.lonelySlider;
  const db = c.res.image(TH_FILES.dragbox), span = r.h - db.height;
  const t = teamThumbBound(y - r.y - sl.grab, span), value = teamSlideValue(t, span, teamScrollMax(v, sl.which));
  return sl.which === 'ldr' ? { ...w, ldrThumb: t, ldrScroll: value } : { ...w, lonelyThumb: t, lonelyScroll: value };
}

/** Окно с бегунками в y (лаборатория, этап 40): бегунок прижат к ползунку, прокрутка — по нему (как после перетаскивания). */
export function teamThumbsAt(c: PanelCtx, s: GameState, w: TeamWin, ldrY?: number, lonelyY?: number): TeamWin {
  let out = w;
  for (const [which, y] of [['ldr', ldrY], ['lonely', lonelyY]] as const) {
    if (y === undefined) continue;
    const v = teamViewOf(s, c.province, c.tribe, out), R = teamRects(c, v), r = which === 'ldr' ? R.ldrSlider : R.lonelySlider;
    out = teamSlide(c, v, { ...out, slide: { which, grab: 0 } }, r.y + y);
    out = { ...out, slide: null };
  }
  return out;
}

/** Выделение после окна (FUN_081e71e0: vtable+0x40 — выделен один лидер окна ✅ память эталона после Exit; лидера окна нет —
 *  vtable+0x40 не зовётся, выделение остаётся прежним `kept` ✅ e105-71 close-demoted: 15 выделенных до и после). */
export function teamCloseSelection(s: GameState, province: number, w: TeamWin, kept: readonly (number | null)[]): (number | null)[] {
  const L = windowLeader(s.save.game.realm.provinces.items[province], w);
  return alive(L) ? [L.index] : [...kept]; // неживого лидера цикл окна уже снял (DAT_0864684e := 0)
}

/** Кого тащат (указатель cSprMan) — живой человек или null. */
export function teamDragMan(s: GameState, province: number, w: TeamWin): Man | null {
  const m = w.drag ? byIndex(s.save.game.realm.provinces.items[province]).get(w.drag) : undefined;
  return m && m.doing !== GHOST ? m : null;
}
