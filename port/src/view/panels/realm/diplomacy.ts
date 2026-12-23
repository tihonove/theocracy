// Diplomacy — cVODiplomacy (этап 14, кусок Б). Чистый код. Разбор — stages/14-panels/src/notes/realm-diplomacy.md.
//
// Открывается кнопкой 1.raw верхней полосы Realm (0xe1, 3; сообщение 10) и клавишей d (eKeyCode 0xf): FUN_08162220 —
// время заперто (FUN_081f93f0); отпирания у дипломатии нет ни в деструкторе 0x815d480, ни где-либо (📖 — повторяем).
// Конструктор 0x815bf30: строки держав id 1…5 жёстко по id (строка id − 1), видны — известные игроку (relation ≠ 0) и
// с провинцией; Paint 0x815efe0 — статус (cTribe::RelationName 0x815a600). Выбор державы — переключатель строки
// (Notify 1…5); кнопки действий по отношению к выбранной — FUN_0815f450. Кнопка действия → диалог: cDipSureBox (Yes/No)
// или cDipJewelBox (сумма драгоценностей, OK/Cancel); Yes/OK — действие (Tribe_* / cTribe::DeclareWar) — здесь команда
// ядра `diplomacy` / `diplomacyOffer` (исполнит этап 10/11; ответ ИИ — окно cDipTextBox — по событию, ❓ не сделано).
// Закрытие: Close (id 0xf) или клавиша d (Process 0x815d750, событие 8, код 0xf).

import type { GameState } from '../../../core/index.ts';
import { fontHeight as fontH, putText } from '../../text.ts';
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { BIG_BLACK, paintTextBox, paintTextButtonLabel, SMALL_BLACK } from './common.ts';

declare module '../../../core/command.ts' {
  interface TribeCommands {
    /** Действие дипломатии с суммой драгоценностей (cDipJewelBox: Request Peace, Open Borders, Offer Trade Treaty,
     *  Offer Alliance, Request Aid) — заготовка ❓ имя; `diplomacy` ядра — без суммы (cDipSureBox). Исполнит этап 10/11. */
    diplomacyOffer: { tribe: number; other: number; action: string; jewels: number };
  }
}

const DIR = 'data/dip/';
export const DIP_BG = `${DIR}alap.raw`;
const TRIBE_BTN = `${DIR}tribe.raw`, SW = `${DIR}g1.raw`, SWB = `${DIR}g1b.raw`, HEAD = `${DIR}vil.raw`;
const BUTT = [`${DIR}butt0.raw`, `${DIR}butt1.raw`] as const;
const KG = [`${DIR}kg.raw`, `${DIR}kgb.raw`] as const;
/** Флаги держав 1…5 (cVOHead): data/dip/color/fl, fs, fz, fp, ft ✅ (id 1 — fl, фиолетовый). */
const FLAGS = ['fl', 'fs', 'fz', 'fp', 'ft'].map(n => `${DIR}color/${n}.raw`);

export const DIP_HOTKEY = 0xf; // число: eKeyCode d (cRealmMenu: кнопка 1.raw, +0xbc; Process 0x815d750)
export const DIP_SIZE = { w: 471, h: 362 }; // число: размер data/dip/alap.raw
/** Место — задано в конструкторе 0x815bf30: (0xa4, 0x77) = (164, 119) (не MoveToCenter) ✅ кадры. */
export const DIP_AT = { x: 0xa4, y: 0x77 }; // число: cVODiplomacy::cVODiplomacy 0x815bf30 (local_5c, local_58)
/** Держав в списке: id 1…5 (цикл конструктора 0x815bf30); испанцы (6) и прочие не перечисляются. */
export const DIP_TRIBES = [1, 2, 3, 4, 5] as const; // число: id держав (TribeName_1…5)
const ROW = { step: 40, btnX: 118, btnY: 56, sw: 6, nameX: 30, nameY: 5, headX: 83, headY: 57, flag: { x: 5, y: 3 }, statusX: 300, statusY: 63, helpW: 135, helpH: 24 }; // число: конструктор 0x815bf30, Paint 0x815efe0

/** Отношения (cTribe +0x8 + 4i): 0 неизвестно, 1 война, 2 границы закрыты, 3 нейтралитет, 4 торговый договор, 5 союз. */
export const REL = { unknown: 0, war: 1, hostile: 2, neutral: 3, friendly: 4, allied: 5 } as const; // число: значения relation (cTribe::RelationName 0x815a600)
/** Подпись отношения (cTribe::RelationName 0x815a600): ключи dip_rel_* или литералы кода. */
export function relationName(c: PanelCtx, r: number): string {
  switch (r) {
    case REL.war: return c.res.str('dip_rel_wary');
    case REL.hostile: return 'Hostile'; // литерал кода 0x815a600
    case REL.neutral: return c.res.str('dip_rel_neutral');
    case REL.friendly: return 'Friendly'; // литерал кода 0x815a600
    case REL.allied: return c.res.str('dip_rel_allied');
    default: return 'Unknown'; // литерал кода 0x815a600
  }
}

/** Кнопки действий (cDButton; поле объекта → id, текст, y): FUN_0815f450 показывает часть по отношению. */
export const DIP_ACTIONS = {
  requestAid: { id: 0xe, text: 'Request Aid', y: 280, jewels: true }, // число: id кнопки, y (конструктор 0x815bf30)
  breakAlliance: { id: 0xd, key: 'dip_action_breakalliance', y: 270, jewels: false }, // число: то же
  offerAlliance: { id: 0xb, key: 'dip_action_offeralliance', y: 270, jewels: true }, // число: то же
  terminateTradeTreaty: { id: 0xc, text: 'Terminate Trade Treaty', y: 280, jewels: false }, // число: то же
  offerTradeTreaty: { id: 9, text: 'Offer Trade Treaty', y: 260, jewels: true }, // число: то же
  closeBorders: { id: 10, text: 'Close Borders', y: 280, jewels: false }, // число: то же
  openBorders: { id: 7, text: 'Open Borders', y: 260, jewels: true }, // число: то же
  requestPeace: { id: 6, key: 'dip_action_requestpeace', y: 270, jewels: true }, // число: то же
  declareWar: { id: 8, key: 'dip_action_declarewar', y: 290, jewels: false }, // число: то же
} as const satisfies Record<string, { id: number; key?: string; text?: string; y: number; jewels: boolean }>;
export type DipAction = keyof typeof DIP_ACTIONS;
const ACTION_X = 168, ACTION_TEXT_DX = 35; // число: cDButton (168, y); текст (+35, (20 − высота шрифта)/2)

/** Нажатые кнопки окна: переключатель выбранной державы. */
export function diplomacyPressed(u: DiplomacyUi): string[] {
  return u.sel > 0 ? [`dip-tribe-${u.sel}`] : [];
}

/** Видимые кнопки действий по отношению игрока к выбранной державе — FUN_0815f450 (📖, проверено по objdump). */
export function visibleActions(rel: number | null): DipAction[] {
  switch (rel) {
    case REL.allied: return ['breakAlliance', 'declareWar'];
    case REL.friendly: return ['offerAlliance', 'terminateTradeTreaty', 'declareWar'];
    case REL.neutral: return ['offerAlliance', 'declareWar'];
    case REL.hostile: return ['openBorders', 'declareWar'];
    case REL.war: return ['requestPeace'];
    default: return [];
  }
}

/** Диалог действия: SureBox (Yes/No) или JewelBox (сумма, OK/Cancel). */
/** Диалог действия. JewelBox: сумма (cViewedSlider +0x2e8), разгон (+0x2f8) и задержка (+0x2f6) удержания ▲/▼. */
export interface DipDialog { action: DipAction; jewels: number; speed: number; delay: number }
export interface DiplomacyUi {
  /** Видимые державы — список строится один раз при открытии (конструктор). */
  tribes: number[];
  /** Выбранная держава (+0xd3c; −1 — нет). */
  sel: number;
  dialog: DipDialog | null;
  /** Ответ — окно cDipTextBox (ключ текста локали); null — нет. */
  answer?: string | null;
}

/** Видна ли держава: Tribe_IsKnown(игрок, id) (relation ≠ 0) и у неё есть провинция (FUN_08159f00). */
export function knownTribes(s: GameState, tribe: number): number[] {
  const g = s.save.game, me = g.tribes[tribe];
  return DIP_TRIBES.filter(id => (me?.relation[id] ?? 0) !== REL.unknown && g.realm.provinces.items.some(p => p.owner === id));
}
export const diplomacyUiOf = (s: GameState, tribe: number): DiplomacyUi => ({ tribes: knownTribes(s, tribe), sel: -1, dialog: null });
export const relationTo = (s: GameState, tribe: number, other: number): number => s.save.game.tribes[tribe]?.relation[other] ?? REL.unknown;

/** Нажата кнопка панели (id элемента) → новое состояние окна (null — не её кнопка). */
export function diplomacyClick(u: DiplomacyUi, id: string): DiplomacyUi | null {
  const m = /^dip-tribe-(\d)$/.exec(id);
  if (m) { const t = Number(m[1]); return { ...u, sel: u.sel === t ? -1 : t }; }
  const a = /^dip-act-(\w+)$/.exec(id);
  if (a && a[1] in DIP_ACTIONS) return { ...u, dialog: { action: a[1] as DipAction, jewels: 0, speed: 0, delay: 0 } };
  return null;
}

/** Yes/OK диалога → команда (действие не исполняется здесь). */
export function dialogCommand(u: DiplomacyUi, tribe: number) {
  const d = u.dialog;
  if (!d || u.sel < 0) return null;
  return DIP_ACTIONS[d.action].jewels
    ? { type: 'diplomacyOffer' as const, tribe, other: u.sel, action: d.action, jewels: d.jewels }
    : { type: 'diplomacy' as const, tribe, other: u.sel, action: d.action };
}

const actionText = (c: PanelCtx, a: DipAction): string => {
  const d: { key?: string; text?: string } = DIP_ACTIONS[a];
  return d.key ? c.res.str(d.key) : d.text ?? '';
};

export function diplomacyPanel(u: DiplomacyUi): Panel {
  return {
    id: 'diplomacy',
    rect: { ...DIP_AT, ...DIP_SIZE },
    source: 'cVODiplomacy: FUN_08162220, конструктор 0x815bf30, Paint 0x815efe0, Notify 0x815d870, FUN_0815f450; cVOTribeButton, cVOHead, cDButton',
    elements: (c: PanelCtx) => {
      const out: Element[] = [{ kind: 'image', x: 0, y: 0, img: DIP_BG, mode: 'key' }];
      // Paint панели: статус каждой видимой строки (перечитывается каждый кадр)
      for (const id of u.tribes) {
        const i = id - 1;
        out.push({ kind: 'text', x: ROW.statusX, y: ROW.statusY + ROW.step * i, font: SMALL_BLACK, text: x => relationName(x, relationTo(x.state, x.tribe, id)) });
      }
      for (const id of u.tribes) {
        const i = id - 1, y = ROW.btnY + ROW.step * i;
        out.push({ kind: 'image', x: ROW.btnX, y, img: TRIBE_BTN, mode: 'copy', clip: { x: ROW.btnX, y, w: ROW.helpW, h: ROW.helpH } }); // ребёнок cVOHelpBox — отсечён им
        out.push({ kind: 'button', id: `dip-tribe-${id}`, x: ROW.btnX + ROW.sw, y: y + ROW.sw, img: SW, pressedImg: SWB, toggle: true, msg: id, ui: 'dip-click' });
        out.push({ kind: 'text', x: ROW.btnX + ROW.nameX, y: y + ROW.nameY, font: SMALL_BLACK, text: x => x.res.str(`TribeName_${id}`) });
        const hy = ROW.headY + ROW.step * i;
        out.push({ kind: 'image', x: ROW.headX, y: hy, img: HEAD, mode: 'add', when: () => u.sel === id });
        out.push({ kind: 'image', x: ROW.headX + ROW.flag.x, y: hy + ROW.flag.y, img: FLAGS[i], mode: 'key' });
      }
      if (!u.tribes.length) out.push(textBox('diplomacy_no_tribes', { x: 40, y: 150, w: DIP_SIZE.w - 80, h: 130 }, SMALL_BLACK, -1)); // число: cTextBox (40, 150, w − 80, 130)
      out.push(...button('dip-close', 208, 330, 'diplomacy_button_close', 0xf, DIP_ESCAPE)); // число: cCloseButton (208, 330)
      out.push(textBox('diplomacy_main', { x: 40, y: 13, w: DIP_SIZE.w - 80, h: 30 }, BIG_BLACK, 0)); // число: cTextBox (40, 13, w − 80, 30)
      // кнопки действий (вставляются позже — по выбору)
      for (const a of visibleActions(u.sel < 0 ? null : relationTo(c.state, c.tribe, u.sel))) {
        const d = DIP_ACTIONS[a];
        out.push({ kind: 'button', id: `dip-act-${a}`, x: ACTION_X, y: d.y, img: KG[0], pressedImg: KG[1], msg: d.id, ui: 'dip-click' });
        out.push({ kind: 'custom', paint: (f, x, at) => {
          const font = x.res.font(SMALL_BLACK), h = x.res.image(KG[0]).height;
          putText(f, font, actionText(x, a), at.x + ACTION_X + ACTION_TEXT_DX, at.y + d.y + ((h - fontH(font)) >> 1));
        } });
      }
      return out;
    },
  };
}


/** Элемент cTextBox (шрифт, окно относительно панели, выравнивание FUN_0816d6b0). */
function textBox(key: string, r: { x: number; y: number; w: number; h: number }, font: string, align: -1 | 0 | 1, text?: (c: PanelCtx) => string): Element {
  return { kind: 'custom', files: () => [font], paint: (f, c, at) => paintTextBox(f, c.res.font(font), text ? text(c) : c.res.str(key), { x: at.x + r.x, y: at.y + r.y, w: r.w, h: r.h }, align) };
}

// ---------------------------------------------------------------- диалоги
const SURE = { img: `${DIR}box3.raw`, x: 105, y: 120 }; // число: cDipSureBox (105, 120) от панели
const JEWEL = { img: `${DIR}box2.raw`, x: 32, y: 50 }; // число: cDipJewelBox (32, 50) от панели
const FIELD = { img: `${DIR}t1.raw`, x: 165, y: 125 }; // число: cViewedSlider FUN_0816f7f0 (165, 125) в cDipJewelBox
const PLUS = ['data/provinfo/plus0.raw', 'data/provinfo/plus1.raw'] as const;
const MINUS = ['data/provinfo/minus0.raw', 'data/provinfo/minus1.raw'] as const;

/** Казна игрока (Tribe_GetJewels) — предел суммы JewelBox. */
export const treasury = (s: GameState, tribe: number): number => s.save.game.tribes[tribe]?.jewel ?? 0;

/**
 * Поле суммы cViewedSlider::Process 0x816fda0 — вызывается на каждое событие ввода, в порте — раз в кадр (❓), пока ▲/▼
 * зажата (кнопка +0x12e / +0x21e нажата): ▲ — если сумма < макс и (задержка = 0 или разгон > 5): разгон = min(0x563,
 * s + 1 + s/10), задержка 3, сумма += s/10 + 1 (не больше макс); ▼ — если сумма > мин и (задержка = 0 или разгон > 5):
 * разгон + 1, задержка 3, сумма − 1 (− 2 при разгоне > 10; ещё − 6 при разгоне > 0x89), не меньше мин; обе отпущены —
 * разгон 0; задержка − 1 за вызов. Мин — 0, макс — казна игрока (Tribe_GetJewels; cDipJewelBox).
 */
export function jewelTick(u: DiplomacyUi, up: boolean, down: boolean, max: number): DiplomacyUi {
  const d0 = u.dialog;
  if (!d0 || !DIP_ACTIONS[d0.action].jewels) return u;
  const d = { ...d0 };
  if (!up && !down) d.speed = 0;
  if (up && d.jewels < max && (d.delay === 0 || d.speed > 5)) { // число: cViewedSlider::Process (порог разгона 5)
    d.speed = Math.min(0x563, d.speed + 1 + Math.trunc(d.speed / 10)); // число: то же (предел 0x563, /10)
    d.delay = 3; // число: то же
    d.jewels = Math.min(max, d.jewels + Math.trunc(d.speed / 10) + 1); // число: то же
  }
  if (down && d.jewels > 0 && (d.delay === 0 || d.speed > 5)) { // число: то же
    d.speed += 1; d.delay = 3; // число: то же
    d.jewels -= d.speed > 10 ? 2 : 1; // число: то же
    if (d.speed > 0x89) d.jewels -= 6; // число: то же
    d.jewels = Math.max(0, d.jewels);
  }
  if (d.delay > 0) d.delay--;
  return { ...u, dialog: d };
}

/** Окно диалога поверх панели (null — нет диалога). Вопрос — ключ diplomacy_<действие>_question_<id> (FUN_0815b3e0, sprintf без аргументов). */
export function dialogPanel(u: DiplomacyUi): Panel | null {
  if (u.answer) return answerPanel(u.answer);
  const d = u.dialog;
  if (!d) return null;
  const jewel = DIP_ACTIONS[d.action].jewels, b = jewel ? JEWEL : SURE;
  const w = jewel ? 405 : 266, h = jewel ? 258 : 116; // число: размеры box2.raw / box3.raw
  const q = `diplomacy_${QUESTION[d.action]}_question_${u.sel}`;
  return {
    id: jewel ? 'dip-jewelbox' : 'dip-surebox',
    rect: { x: DIP_AT.x + b.x, y: DIP_AT.y + b.y, w, h },
    source: jewel ? 'cDipJewelBox (0x6f4, msg 0x17); cViewedSlider FUN_0816f7f0' : 'cDipSureBox (0x3f8, msg 0x18)',
    elements: () => {
      const out: Element[] = [{ kind: 'image', x: 0, y: 0, img: b.img, mode: 'key' }];
      // заголовок (40, 13, w − 80, 30): у cDipSureBox создан (+0x78), но не вставлен в дерево — не виден ✅ кадр dip-sure
      if (jewel) out.push(textBox('diplomacy_jewelbox', { x: 40, y: 13, w: w - 80, h: 30 }, BIG_BLACK, 0)); // число: заголовок cDipJewelBox
      out.push(textBox(q, jewel ? { x: 20, y: 70, w: 365, h: 200 } : { x: 20, y: 30, w: 226, h: 200 }, SMALL_BLACK, 0, c => { try { return c.res.str(q); } catch { return ''; } })); // число: вопрос (конструкторы диалогов)
      if (jewel) {
        out.push({ kind: 'image', x: FIELD.x, y: FIELD.y, img: FIELD.img, mode: 'key' });
        out.push({ kind: 'button', id: 'dip-j-up', x: FIELD.x + 0x31, y: FIELD.y + 4, img: PLUS[0], pressedImg: PLUS[1] }); // число: FUN_0816f7f0 (0x31, 4)
        out.push({ kind: 'button', id: 'dip-j-down', x: FIELD.x + 0x31, y: FIELD.y + 0xd, img: MINUS[0], pressedImg: MINUS[1] }); // число: (0x31, 0xd)
        out.push(textBox('', { x: FIELD.x + 2, y: FIELD.y + 5, w: 0x2c, h: 0x14 }, SMALL_BLACK, 1, () => String(d.jewels))); // число: cTextBox (2, 5, 0x2c, 0x14), FUN_0816d6b0(…, 1)
        out.push(...button('dip-ok', 122, 226, 'diplomacy_button_ok', 0x11, DIP_RETURN)); // число: OK (122, 226)
        out.push(...button('dip-cancel', 231, 226, 'diplomacy_button_cancel', 0x12, DIP_ESCAPE)); // число: Cancel (231, 226)
      } else {
        out.push(...button('dip-ok', 72, 78, 'diplomacy_button_yes', 0x13, DIP_RETURN)); // число: Yes (72, 78)
        out.push(...button('dip-cancel', 139, 78, 'diplomacy_button_no', 0x14, DIP_ESCAPE)); // число: No (139, 78)
      }
      return out;
    },
  };
}
/** cTextButton (butt0/butt1 55×25, small_black): кнопка и надпись (paintTextButtonLabel). */
// этап 69: горячие клавиши кнопок (cVOAButton +0xbc, модификатор +0xc0 = 0): cYesButton / cOKButton / cCloseButton — Return
// (0x48), cNoButton / cCancelButton — Escape (1) (конструкторы); Close окна — Escape: конструктор cVODiplomacy переписывает
// +0xcb4 := 1 (cCloseButton +0xbf8) 📖
const DIP_RETURN = 0x48, DIP_ESCAPE = 1; // число: eKeyCode Return / Escape (KeyTableConvert)
const PRESS_SHIFT = 1; // число: сдвиг надписи нажатой cTextButton (+0x118, +0x11c) = (1, 1) — cOKButton и соседи; ✅ ok/ok-down.png
const button = (id: string, x: number, y: number, key: string, msg: number, hotkey?: number): Element[] => [
  { kind: 'button', id, x, y, img: BUTT[0], pressedImg: BUTT[1], msg, ui: id, plain: true, ...(hotkey ? { hotkey } : {}) },
  { kind: 'custom', paint: (f, c, at) => { const i = c.res.image(BUTT[0]), d = c.ui.down === id ? PRESS_SHIFT : 0; paintTextButtonLabel(f, c.res.font(SMALL_BLACK), c.res.str(key), at.x + x + d, at.y + y + d, i.width, i.height); } },
];
/** Часть ключа вопроса по действию (diplomacy_<…>_question_N). */
const QUESTION: Record<DipAction, string> = {
  requestAid: 'requestaid', breakAlliance: 'breakalliance', offerAlliance: 'offeralliance', terminateTradeTreaty: 'terminatetradetreaty',
  offerTradeTreaty: 'offertradetreaty', closeBorders: 'closeborders', openBorders: 'openborder', requestPeace: 'requestpeace', declareWar: 'declarewar',
};

export const diplomacyFiles = (): string[] => [DIP_BG, `${DIR}box1.raw`, TRIBE_BTN, SW, SWB, HEAD, ...BUTT, ...KG, ...FLAGS, SURE.img, JEWEL.img, FIELD.img, ...PLUS, ...MINUS, BIG_BLACK, SMALL_BLACK];

// ---------------------------------------------------------------- ответ (cDipTextBox)
const ANSWER = { img: `${DIR}box1.raw`, x: 32, y: 50 }; // число: cDipTextBox (32, 50) от панели
/** Действия cDipSureBox без согласия другой стороны — ответ известен сразу (ключ по действию; у Declare War — ещё и по
 *  отношению ДО объявления: allied, friendly, neutral, hostile) 📖 notes/realm-diplomacy.md; ✅ кадр dip-answer (neutral).
 *  У действий JewelBox ответ — accept/reject по решению ИИ (cEmpireAI) — в порте ждёт события исполнителя (❓ не сделано). */
const REL_KEY: Readonly<Record<number, string>> = { [REL.allied]: 'allied', [REL.friendly]: 'friendly', [REL.neutral]: 'neutral', [REL.hostile]: 'hostile' };
export function answerKey(action: DipAction, relBefore: number, other: number): string | null {
  const rel = REL_KEY;
  switch (action) {
    case 'declareWar': return rel[relBefore] ? `diplomacy_declarewar_answer_${rel[relBefore]}_${other}` : null;
    case 'breakAlliance': return `diplomacy_breakalliance_answer_${other}`;
    case 'terminateTradeTreaty': return `diplomacy_terminatetradetreaty_answer_${other}`;
    case 'closeBorders': return `diplomacy_closeborders_answer_${other}`;
    default: return null;
  }
}

/** Окно ответа: box1.raw, заголовок diplomacy_messagebox (40, 13, 325×30) big по центру; текст (40, 50, 325×200) small по центру
 *  (✅ кадр — строки по центру); OK (181, 225) — id 0x11. */
const answerPanel = (key: string): Panel => textBoxPanel('dip-answer', { x: DIP_AT.x + ANSWER.x, y: DIP_AT.y + ANSWER.y }, key);
/** cDipTextBox (конструктор 0x8160f00) с текстом key в точке экрана; кнопка OK — `<id>-ok`. */
function textBoxPanel(id: string, at: { x: number; y: number }, key: string): Panel {
  return {
    id,
    rect: { ...at, w: 405, h: 258 }, // число: размер box1.raw
    source: 'cDipTextBox (0x2c0, msg 0x19)',
    elements: () => [
      { kind: 'image', x: 0, y: 0, img: ANSWER.img, mode: 'key' },
      textBox('diplomacy_messagebox', { x: 40, y: 13, w: 325, h: 30 }, BIG_BLACK, 0), // число: cDipTextBox — заголовок
      textBox(key, { x: 40, y: 50, w: 325, h: 200 }, SMALL_BLACK, 0, c => { try { return c.res.str(key); } catch { return ''; } }), // число: текст
      ...button(`${id}-ok`, 181, 225, 'diplomacy_button_ok', 0x11, DIP_RETURN), // число: OK (181, 225)
    ],
  };
}

// ---------------------------------------------------------------- письмо державы (этап 90, FUN_08162390)
/** Письмо державы игроку — событие diplomacyLetter: кто, код FUN_08162390, отношение игрока к ней до действия. */
export interface PowerLetter { tribe: number; code: number; before: number }
/** Место окна письма на экране: (200, 150) — тот же cDipTextBox, что ответ в Diplomacy, но прямо в корне экрана ✅ war/letter.png. */
export const LETTER_AT = { x: 200, y: 150 }; // число: FUN_08162390, конструктор 0x8160f00
const LETTER_WAR = 6; // число: код письма о войне (cTribe::DeclareWar 0x815acf0)
export const LETTER_PANEL = 'power-letter';
/** Ключ текста письма: война — diplomacy_declarewar_request_<отношение до>_<держава>. Прочие коды (0…5, 7, 8) в Prophecy никто
 *  не шлёт 📖 (stages/90-power-letter/out/research.md §1) — null, окна нет. */
export function letterKey(l: PowerLetter): string | null {
  const rel = REL_KEY[l.before];
  return l.code === LETTER_WAR && rel ? `diplomacy_declarewar_request_${rel}_${l.tribe}` : null;
}
export const letterPanel = (l: PowerLetter): Panel => textBoxPanel(LETTER_PANEL, LETTER_AT, letterKey(l) ?? '');
