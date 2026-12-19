// Подсказки экрана Province Info (этап 31, кусок Б): дерево объектов построителя FUN_0807b7e0 со строками +0x50
// (GetHelpText) — что под курсором попадает в полосу экрана Info (цикл FUN_0807b7e0 — то же правило, что у провинции
// FUN_080bb590; полоса и подсказка — app/info-help.ts, app/msgbar.ts). Вид только читает состояние.
// Дерево (дети корня cVOBitmapProvinf — в порядке подключения; позже подключённый — выше) и строки (english.sdb):
//   cVOHeader (0x62, 8, 200×0x2d) — нет строки; здоровье cVOSum FUN_08086cc0 (0x2e, 0x2d, 0x96×0x32) — provinfo_help_health;
//   таблица работ cVOStatisticPanel (0x7f, 0x104, 0x19a×300) → 9 строк cVOStatisticWindow (0, 0x13 + i·0x1d, 0x19a×0x14) →
//     значок cVOResourceHelp (3, 0, 0x16×0x16), столбцы cVOStatHelp (x, 3, 0x2a×0x15), Trash cVOValueBox (0x158, 2, 0x3c×0x14);
//     строки FUN_08082b00 из конструктора cVOStatisticPanel 0x8084860: provinfo_<ресурс>_icon/_slave/_worker/_building/
//     _monthly/_stored/_trash; вид строки (6 — без Stored/Trash, 7 — Slaves/Workers/Capacity, 8 — Slaves) — какие подключены;
//   обучение cVOEducation (0x2a2, 0x117, 100×300) → 8 cVOEducationBox (0, i·0x1d, 100×0x19): FUN_08081380 — доступно ?
//     provinfo_educenter_<каста> : provinfo_edu_<каста>;
//   еда cVOFoodWindow3 (0x226, 0x115, 0x82×0x78) → видимые cVOFoodEntry (0, 0x1e/0x3c/0x5a, 0x82×0x19): provinfo_manfoodline /
//     _lamafoodline / _jaguarfoodline (ctor 0x808a140: +0x148 / +0x2b0 / +0x418);
//   склады cVOStorePanel (0x154, 0x1fe, 400×0x32) → cVOStoreHelp (200, 3, 0x69×0x15) provinfo_help_storestore (второй,
//     (200, 0x21) provinfo_help_storefull, в дерево не подключён);
//   рождаемость cVOBirthPanel (0x1ea, 0x44, 400×0x14) → cVONumberWindow (0xcd, 0, 6·7×0xc) provinfo_birthht;
//   кнопки OK (0x2a1, 2) — нет строки, Limit (0x1de, 2) — provinfo_limithelp; кнопка наместника cVOGovernorEnabler (0x2d, 0xf7;
//     есть наместник) — GetHelpText 0x807fc40: нажата (+0xb6, governorOn) ? provinfo_disablegovernor : provinfo_enablegovernor;
//   окно работ cVOJobWindow (0x1e, 0x11b, 0x55×0xf7; governorOn) — provinfo_help_sliders (ползунки строки не имеют);
//   списки FUN_0808c640 (0x29 / 0x1a1, 100; ширина hatter + 0x14 × 0x96) → область (0x13, 4; ширина hatter × 0x87) → элементы
//     cVOScrollItem (ширина hatter / 3 × 0x26): FUN_0808bf00 / FUN_0808bf90 ставят +0x50 при создании элемента места —
//     строка первой постройки места (cBuilding::vslot8 0x81be870 = +0xb4, имя типа) / первого человека места (vslot44 —
//     имя касты; у лидера отряда — героя cHero (vslot21) кастой 0x21…0x23 — manname_hero_*);
//   полоса cVOProvMsgBar FUN_0818c8f0 (0, 0x240; fopanel3.raw) — HTLE_MessageBar («NULL»).
// Фокус — самый глубокий объект под курсором; среди соседей — подключённый раньше (InfoHelpNode); ребёнок отсечён родителем ❓.

import { isBuilt, type Man, type Province } from '../../../core/index.ts';
import type { Rect } from '../../frame.ts';
import type { PanelCtx } from '../panel.ts';
import { BOTTOM_AT, BOTTOM_BAR } from '../../province/panel.ts';
import { GOVERNOR_BTN, INFO_WIN_LAYOUT as W, education, foodRowsShown, infoAlive, provinceHasGovernor } from './info-windows.ts';
import { INFO_BUTTONS, INFO_ITEM_BG, INFO_LIST_LAYOUT as L, INFO_SCROLL_IDLE } from './info.ts';
import { manClass } from './man.ts';
import { BLD_NAME_KEYS, HERO0, INFO_BLD_ICONS, INFO_BLD_SLOT, INFO_MAN_SLOT, MAN_CLASSES } from './tables.gen.ts';

/** Объект дерева: прямоугольник (относительно родителя), ключ +0x50 (null — нет своей строки: строка родителя), дети —
 *  верхний первым. Верхний — подключённый раньше: подключение — в голову списка детей (AddHead), а обход (рисование, фокус) —
 *  от хвоста ✅ память эталона: заголовок окна еды cTextBox (подключён в конструкторе) закрывает начало строки людей
 *  (подключена позже, FUN_0808a560) — в (552…664, 312) строки нет. */
export interface InfoHelpNode { id: string; rect: Rect; key: string | null; kids?: InfoHelpNode[] }

/** Ресурс строки таблицы работ → часть ключа provinfo_<…>_* (cVOStatisticPanel ctor, case 0…8). */
export const INFO_JOB_KEYS = ['corn', 'meat', 'wood', 'stone', 'gold', 'jade', 'jewel', 'build', 'rest'] as const;
/** Строка обучения → часть ключа provinfo_edu_* / provinfo_educenter_* (FUN_08081380: каста 0xf, 0x13, 0x14, 8, 0xe, 0x1a, 1, 6). */
export const INFO_EDU_KEYS = ['farmer', 'lumberjack', 'miner', 'builder', 'craftsman', 'swordsman', 'spearman', 'archer'] as const;
const FOOD_KEYS = ['provinfo_manfoodline', 'provinfo_lamafoodline', 'provinfo_jaguarfoodline'] as const; // ctor 0x808a140

const SUM = { w: 0x96, h: 0x32 }; // число: FUN_08086cc0 — cVOSum 0x96×0x32
const STAT_PANEL = { w: 0x19a, h: 300, rowH: 0x14 }; // число: cVOStatisticPanel (…, 0x19a, 300), cVOStatisticWindow 0x19a×0x14
const ICON = { x: 3, y: 0, w: 0x16, h: 0x16 }; // число: cVOResourceHelp (3, 0), 0x16×0x16 (ctor 0x8081760)
const STAT_HELP = { y: 3, w: 0x2a, h: 0x15 }; // число: cVOStatHelp (x, 3), 0x2a×0x15
const VALUE_BOX = { w: 0x3c, h: 0x14 }; // число: FUN_08080160 — cVOValueBox 0x3c×0x14
const EDU_PANEL = { w: 100, h: 300, boxH: 0x19 }; // число: cVOEducation 100×300, cVOEducationBox 100×0x19
const FOOD_WIN = { w: 0x82, h: 0x78 }; // число: cVOFoodWindow3 0x82×0x78, cVOFoodEntry 0x82×0x19
const FOOD_TITLE = { w: 0x78, h: 0x28 }; // число: cTextBox (0, 0, 0x78, 0x28) окна еды (ctor 0x808a140) — подключён раньше строк
const BIRTH_TITLE_W = 200; // число: cTextBox (0, 0, 200, 0x14) cVOBirthPanel
const STORE_PANEL = { w: 400, h: 0x32, hx: 200, hy: 3, hw: 0x69, hh: 0x15 }; // число: cVOStorePanel (…, 400, 0x32), cVOStoreHelp (200, 3) 0x69×0x15
const BIRTH_NUM = { cw: 7, h: 0xc }; // число: cVONumberWindow — ширина цифры 7, высота 0xc (ширина = цифр · 7)
const HEADER = { x: 0x62, y: 8, w: 200, h: 0x2d }; // число: cVOHeader (0x62, 8, 200, 0x2d)
const JOB_WIN = { x: 0x1e, y: 0x11b, w: 0x55, h: 0xf7 }; // число: cVOJobWindow (0x1e, 0x11b, 0x55, 0xf7)
const LIST = { extraW: 0x14, h: 0x96 }; // число: FUN_0808c640 — ширина hatter + 0x14, высота 0x96
const SCREEN = { w: 800, h: 600 }; // число: экран Province Info 800×600
const HERO_CLASS = [0x21, 0x22, 0x23]; // число: FUN_0807b7e0 — лидер-герой (vslot21) кастой 0x21…0x23 — manname_hero_*

const prov = (c: PanelCtx): Province | undefined => c.state.save.game.realm.provinces.items[c.province];
const has = (c: PanelCtx, img: string): boolean => c.res.has(img);
const imgRect = (c: PanelCtx, x: number, y: number, img: string): Rect => {
  if (!has(c, img)) return { x, y, w: 0, h: 0 };
  const i = c.res.image(img);
  return { x, y, w: i.width, h: i.height };
};

/** Ключ строки элемента списка людей: имя касты (vslot44); лидер-герой 0x21…0x23 — manname_hero_* (FUN_0807b7e0 стр. 3440). */
export function infoManHelpKey(m: Man, leader: boolean): string | null {
  const d = MAN_CLASSES[m.caste];
  if (leader && d && d.name === null && HERO0[m.caste] && HERO_CLASS.includes(m.casteField)) return HERO0[m.casteField]?.[0] ?? null;
  return manClass(m).name;
}

/** Места списка людей → ключ первого человека места (обход построителя: лидеры отрядов — сначала члены, затем лидер; затем
 *  одиночки; живые: HP > 0, действие ≠ 2, 10). */
export function infoManHelpKeys(p: Province): Map<number, string | null> {
  const out = new Map<number, string | null>();
  const l = p.men[p.owner];
  if (!l) return out;
  const add = (m: Man, leader: boolean) => {
    if (!infoAlive(m)) return;
    const s = INFO_MAN_SLOT[m.caste] ?? L.noManSlot;
    const slot = typeof s === 'number' ? s : s[m.isHighPriest ? 1 : 0]!;
    if (slot >= L.noManSlot || out.has(slot)) return;
    out.set(slot, infoManHelpKey(m, leader));
  };
  for (const g of l.groups) { for (const m of g.members) add(m, false); add(g.leader, true); }
  for (const m of l.singles) add(m, false);
  return out;
}

/** Места списка построек → ключ имени первой готовой постройки места (по списку построек провинции). */
export function infoBldHelpKeys(p: Province): Map<number, string | null> {
  const out = new Map<number, string | null>();
  for (const b of p.buildings) {
    if (!isBuilt(b) || b.unkB9 || !INFO_BLD_ICONS[b.type]) continue;
    const slot = INFO_BLD_SLOT[b.type] ?? L.noSlot;
    if (slot >= L.noSlot || out.has(slot)) continue;
    out.set(slot, BLD_NAME_KEYS[b.type] ?? null);
  }
  return out;
}

/** Список: контейнер FUN_0808c640 → область → элементы мест по порядку мест (FUN_0808c020: (столбец · ширина) / 3, ряд · 0x26).
 *  Этап 78: прокрученная область — в y = −значение ползунка (cVOScrollWindow::Notify), элементы с ней; окно 0x87 их отсекает. */
function listNode(c: PanelCtx, id: string, at: { x: number; y: number }, keys: Map<number, string | null>, dy = 0): InfoHelpNode {
  const bw = has(c, INFO_ITEM_BG) ? c.res.image(INFO_ITEM_BG).width : 0;
  const slots = [...keys.keys()].sort((a, b) => a - b);
  const items: InfoHelpNode[] = slots.map((s, i) => ({ id: `${id}:${s}`, key: keys.get(s) ?? null,
    rect: { x: Math.trunc(((i % L.cols) * bw) / L.cols), y: Math.trunc(i / L.cols) * L.itemH - dy, w: Math.trunc(bw / L.cols), h: L.itemH } }));
  return { id, key: null, rect: { x: at.x, y: at.y, w: bw + LIST.extraW, h: LIST.h },
    kids: [{ id: `${id}:area`, key: null, rect: { x: L.area.dx, y: L.area.dy, w: bw, h: L.listH }, kids: items }] };
}

/** Строка таблицы работ j: подключённые объекты по виду строки (cVOStatisticWindow ctor 0x80819c0). */
function statRow(j: number): InfoHelpNode {
  const kind = W.rowKind[j]!, k = INFO_JOB_KEYS[j]!, col = W.col;
  const cell = (name: string, x: number): InfoHelpNode => ({ id: `stat:${j}:${name}`, key: `provinfo_${k}_${name}`, rect: { x, y: STAT_HELP.y, w: STAT_HELP.w, h: STAT_HELP.h } });
  const kids: InfoHelpNode[] = [{ id: `stat:${j}:icon`, key: `provinfo_${k}_icon`, rect: ICON }];
  if (kind === 0) kids.push(cell('stored', col.stored), { id: `stat:${j}:trash`, key: `provinfo_${k}_trash`, rect: { x: col.trash, y: W.trashY, w: VALUE_BOX.w, h: VALUE_BOX.h } });
  if (kind <= 1) kids.push(cell('monthly', col.monthly));
  if (kind <= 2) kids.push(cell('worker', col.workers), cell('building', col.capacity)); // число: виды 0…2 — Workers и Capacity
  kids.push(cell('slave', col.slaves));
  return { id: `stat:${j}`, key: null, rect: { x: 0, y: W.stat.row0 + j * W.stat.dy, w: STAT_PANEL.w, h: STAT_PANEL.rowH }, kids };
}

/** Дерево объектов экрана Province Info (корень — фон 800×600 без строки). */
export function infoHelpTree(c: PanelCtx): InfoHelpNode {
  const p = prov(c);
  const top: InfoHelpNode[] = [];
  const bar = imgRect(c, BOTTOM_AT.x, BOTTOM_AT.y, BOTTOM_BAR);
  top.push({ id: 'msgbar', key: 'HTLE_MessageBar', rect: bar });
  if (p) {
    const sc = c.ui.infoScroll ?? INFO_SCROLL_IDLE;
    top.push(listNode(c, 'men', L.lists[1]!, infoManHelpKeys(p), sc[1].value), listNode(c, 'bld', L.lists[0]!, infoBldHelpKeys(p), sc[0].value));
    if (provinceHasGovernor(p)) {
      if (p.governorOn) top.push({ id: 'jobs', key: 'provinfo_help_sliders', rect: JOB_WIN });
      top.push({ id: 'governor', key: p.governorOn ? 'provinfo_disablegovernor' : 'provinfo_enablegovernor', rect: imgRect(c, GOVERNOR_BTN.x, GOVERNOR_BTN.y, GOVERNOR_BTN.img) });
    }
  }
  const [ok, limit] = INFO_BUTTONS;
  top.push({ id: 'limit', key: 'provinfo_limithelp', rect: imgRect(c, limit.x, limit.y, limit.img) });
  top.push({ id: 'ok', key: null, rect: imgRect(c, ok.x, ok.y, ok.img) });
  const b = W.birth;
  top.push({ id: 'birth', key: null, rect: { x: b.x, y: b.y, w: STORE_PANEL.w, h: b.h },
    kids: [{ id: 'birth:title', key: null, rect: { x: 0, y: 0, w: BIRTH_TITLE_W, h: b.h } }, { id: 'birth:num', key: 'provinfo_birthht', rect: { x: b.nx, y: 0, w: b.digits * BIRTH_NUM.cw, h: BIRTH_NUM.h } }] });
  const s = W.store;
  top.push({ id: 'store', key: null, rect: { x: s.x, y: s.y, w: STORE_PANEL.w, h: STORE_PANEL.h },
    kids: [{ id: 'store:title', key: null, rect: { x: 0, y: s.ty, w: s.tw, h: s.th } }, { id: 'store:stored', key: 'provinfo_help_storestore', rect: { x: STORE_PANEL.hx, y: STORE_PANEL.hy, w: STORE_PANEL.hw, h: STORE_PANEL.hh } }] });
  const fd = W.food, shown = foodRowsShown(c);
  top.push({ id: 'food', key: null, rect: { x: fd.x, y: fd.y, w: FOOD_WIN.w, h: FOOD_WIN.h },
    kids: [{ id: 'food:title', key: null, rect: { x: 0, y: 0, w: FOOD_TITLE.w, h: FOOD_TITLE.h } }, ...fd.rows.map((ry, i) => ({ id: `food:${i}`, key: FOOD_KEYS[i]!, rect: { x: 0, y: ry, w: FOOD_WIN.w, h: fd.h } })).filter((_, i) => shown[i])] });
  const e = W.edu, edu = p ? education(p) : [];
  top.push({ id: 'edu', key: null, rect: { x: e.x, y: e.y, w: EDU_PANEL.w, h: EDU_PANEL.h },
    kids: edu.map((x, i) => ({ id: `edu:${i}`, key: `provinfo_${x.enabled ? 'educenter' : 'edu'}_${INFO_EDU_KEYS[i]}`, rect: { x: 0, y: i * e.dy, w: EDU_PANEL.w, h: EDU_PANEL.boxH } })) });
  top.push({ id: 'stat', key: null, rect: { x: W.stat.x, y: W.stat.y, w: STAT_PANEL.w, h: STAT_PANEL.h },
    kids: INFO_JOB_KEYS.map((_, j) => statRow(j)) });
  top.push({ id: 'health', key: 'provinfo_help_health', rect: { x: W.health.x, y: W.health.y, w: SUM.w, h: SUM.h } });
  top.push({ id: 'header', key: null, rect: HEADER });
  return { id: 'root', key: null, rect: { x: 0, y: 0, w: SCREEN.w, h: SCREEN.h }, kids: top.reverse() }; // построено от последнего подключённого — верхний первым
}

const inRect = (x: number, y: number, r: Rect): boolean => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
const clipTo = (r: Rect, c: Rect): Rect => {
  const x0 = Math.max(r.x, c.x), y0 = Math.max(r.y, c.y), x1 = Math.min(r.x + r.w, c.x + c.w), y1 = Math.min(r.y + r.h, c.y + c.h);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
};

/** Фокус под точкой экрана: путь от корня до самого глубокого объекта (верхний ребёнок первым; ребёнок отсечён родителем). */
export function infoFocusPath(tree: InfoHelpNode, x: number, y: number): InfoHelpNode[] {
  const path: InfoHelpNode[] = [];
  if (!inRect(x, y, tree.rect)) return path;
  let node: InfoHelpNode | undefined = tree, org = { x: tree.rect.x, y: tree.rect.y }, clip: Rect = tree.rect;
  while (node) {
    path.push(node);
    let next: InfoHelpNode | undefined;
    for (const k of node.kids ?? []) {
      const o = { x: org.x + k.rect.x, y: org.y + k.rect.y }, r = clipTo({ ...o, w: k.rect.w, h: k.rect.h }, clip);
      if (inRect(x, y, r)) { next = k; org = o; clip = r; break; }
    }
    node = next;
  }
  return path;
}

/** GetHelpText фокуса (cVObject::GetHelpText libmvos 0x8fb60: своя строка +0x50, иначе родителя): ключ .sdb или null. */
export function infoHelpKeyAt(c: PanelCtx, x: number, y: number): string | null {
  const path = infoFocusPath(infoHelpTree(c), x, y);
  for (let i = path.length - 1; i >= 0; i--) if (path[i]!.key) return path[i]!.key;
  return null;
}
