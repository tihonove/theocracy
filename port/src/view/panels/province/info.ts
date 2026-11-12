// Province Info — отдельный экран 800×600 (построитель FUN_0807b7e0; открывается кнопкой 5.raw верхней полосы провинции
// (0xf2, 3; сообщение 0xb9 — cVOProvince::Notify 0x80c0460) и клавишей i (eKeyCode 0x14, FUN_081e2330 case 0x14);
// в Realm — кнопкой Info, затем клик по провинции). Время Realm на время экрана заперто (FUN_081f93f0).
// Раскладка (📖, относительно экрана):
//   фон cVOBitmapProvinf data/provinfo/alap.raw в (0, 0) (PutBitmap_I);
//   заголовок cVOHeader (0x62, 8): PutText small_black.mft — имя провинции (FUN_081d4ee0; строка provincename_<номер> ❓);
//   кнопки с надписью small_black.mft: OK — data/provinfo/g1.raw / g1b.raw (0x2a1, 2), provinfo_exit; Limit —
//     prizebutton.raw / prizebuttondn.raw (0x1de, 2), provinfo_limit (окно Storage Limit — панели Realm, не здесь ❓);
//   список построек FUN_0808c640 (0x29, 100) → область cVOScrollArea (+0x13, +4; высота 0x87): готовые постройки
//     (+0xb8 = 0, +0xb9 = 0, есть значок +0x68) по местам FUN_0807f6c0 (INFO_BLD_SLOT); элемент cVOScrollItem 0x26 в
//     высоту, 3 в ряд с шагом ширина(hatter.raw)/3 (FUN_0808c020); значок INFO_BLD_ICONS[тип] (AMask) по центру квадрата
//     0x26: (((0x26 − w) >> 1) + 10, (0x26 − h) >> 1) (cVOScrollItem::vslot1 0x808b850); число — ❓ (место — по кадру).
// Не сделано (❓, out/assumptions.md): список людей (0x1a1, 100; значки data/teamh/people.spn), здоровье (FUN_08086cc0),
//   cVOJobWindow, cVOStatisticPanel, cVOEducation, cVOFoodWindow3, cVOStorePanel, cVOBirthPanel, кнопка губернатора.

import { buildingsByType } from '../../../core/index.ts';
import { blit, type Frame } from '../../frame.ts';
import { BOTTOM_AT, BOTTOM_BAR } from '../../province/panel.ts';
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { INFO_BLD_ICONS, INFO_BLD_SLOT } from './tables.gen.ts';

export const INFO_BG = 'data/provinfo/alap.raw';
export const INFO_FONT = 'data/fonts/small_black.mft';
export const INFO_ITEM_BG = 'data/provinfo/hatter.raw';
export const INFO_HOTKEY = 0x14; // число: eKeyCode i (FUN_081e2330 case 0x14 → FUN_0807b7e0)
const HEADER = { x: 0x62, y: 8 }; // число: cVOHeader (0x62, 8, 200, 0x2d) в FUN_0807b7e0
const BLD_LIST = { x: 0x29 + 0x13, y: 100 + 4 }; // число: FUN_0808c640(…, 0x29, 100) и его область (+0x13, +4)
const MEN_LIST = { x: 0x1a1 + 0x13, y: 100 + 4 }; // число: FUN_0808c640(…, 0x1a1, 100) — список людей
const SCROLL_DX = 0xf; // число: дорожка прокрутки левее области на 0xf (0x29 + 4) — по кадру info ❓
export const INFO_SCROLL = 'data/provinfo/scroll2.raw';
const LIST_H = 0x87; // число: FUN_0808c640 — высота области (+0xa4 = 0x87)
const ITEM_H = 0x26, ICON_DX = 10, COLS = 3; // число: cVOScrollItem — высота 0x26; значок + 10; FUN_0808c020 — 3 в ряд
const COUNT_DX = 0x42, COUNT_DY = 0xc; // число: место числа в элементе — подобрано по кадрам info эталона ❓ (дочерний cTextBox элемента не разобран)
const NO_SLOT = 0x3a; // число: FUN_0807f6c0 — default 0x3a (не показывать)

export const INFO_BUTTONS = [
  { id: 'info-ok', x: 0x2a1, y: 2, img: 'data/provinfo/g1.raw', pressedImg: 'data/provinfo/g1b.raw', key: 'provinfo_exit', ui: 'info-close', hotkeys: [0x48, 1, 0x14] }, // число: FUN_0807b7e0 (0x2a1, 2); выход — Enter, Escape, i (notes/realm-info.md 📖)
  { id: 'info-limit', x: 0x1de, y: 2, img: 'data/provinfo/prizebutton.raw', pressedImg: 'data/provinfo/prizebuttondn.raw', key: 'provinfo_limit', ui: 'info-limit', hotkeys: [] as number[] }, // число: (0x1de, 2)
] as const;

/** Постройки списка: место → [тип, число] (готовые, со значком). */
export function infoBuildings(c: PanelCtx): { slot: number; type: number; count: number }[] {
  const p = c.state.save.game.realm.provinces.items[c.province];
  if (!p) return [];
  const out: { slot: number; type: number; count: number }[] = [];
  for (const [type, count] of buildingsByType(p)) {
    const slot = INFO_BLD_SLOT[type] ?? NO_SLOT;
    if (slot >= NO_SLOT || !INFO_BLD_ICONS[type]) continue;
    const have = out.find(x => x.slot === slot);
    if (have) have.count += count; else out.push({ slot, type, count });
  }
  return out.sort((a, b) => a.slot - b.slot);
}

export const INFO_PANEL: Panel = {
  id: 'info',
  rect: { x: 0, y: 0, w: 800, h: 600 }, // число: экран 800×600 (FUN_0807b7e0: local_18f4 = 800, 600)
  source: 'FUN_0807b7e0, cVOHeader::vslot1 0x8086a20, FUN_0808c640, FUN_0808c020, cVOScrollItem::vslot1 0x808b850, FUN_0807f6c0',
  elements: c => {
    const out: Element[] = [{ kind: 'image', x: 0, y: 0, img: INFO_BG, mode: 'copy' }];
    // полоса сообщений внизу (FUN_0818c8f0 в FUN_0807b7e0 — та же cVOProvMsgBar, что у провинции): fopanel3.raw (0, 0x240)
    out.push({ kind: 'image', x: BOTTOM_AT.x, y: BOTTOM_AT.y, img: BOTTOM_BAR, mode: 'copy' });
    out.push({ kind: 'text', x: HEADER.x, y: HEADER.y, font: INFO_FONT, text: x => { try { return x.res.str(`provincename_${x.province}`); } catch { return null; } } });
    for (const b of INFO_BUTTONS) {
      out.push({ kind: 'button', id: b.id, x: b.x, y: b.y, img: b.img, pressedImg: b.pressedImg, ui: b.ui, hotkey: b.hotkeys[0], extraHotkeys: b.hotkeys.slice(1),
        label: { font: INFO_FONT, text: x => x.res.str(b.key) } });
    }
    // фон области списка — hatter.raw (cVOScrollArea::vslot1 0x808c3a0: PutBitmapAMask_I в (x, y + k·высота − 5), пока
    // k·высота < 2·высота + высота области), отсечение областью 0x87 (FUN_0808c640)
    const bg = c.res.image(INFO_ITEM_BG);
    for (const l of [BLD_LIST, MEN_LIST]) for (let k = 0; k * bg.height < 2 * bg.height + LIST_H; k++) // число: условие цикла vslot1
      out.push({ kind: 'image', x: l.x, y: l.y + k * bg.height - 5, img: INFO_ITEM_BG, mode: 'key', clip: { x: l.x, y: l.y, w: bg.width, h: LIST_H } }); // число: − 5 (vslot1: local_30 − 5)
    // полоса прокрутки списка (FUN_0808c640: cVODragBox по дорожке DAT_085a1c80 = scroll2.raw) — место подобрано по кадру ❓
    for (const l of [BLD_LIST, MEN_LIST]) out.push({ kind: 'image', x: l.x - SCROLL_DX, y: l.y, img: INFO_SCROLL, mode: 'key' });
    const colW = Math.trunc(bg.width / COLS);
    infoBuildings(c).forEach((it, i) => {
      const ix = BLD_LIST.x + (i % COLS) * colW, iy = BLD_LIST.y + Math.trunc(i / COLS) * ITEM_H;
      const icon = INFO_BLD_ICONS[it.type]!;
      out.push({ kind: 'custom', files: () => [icon], paint: (f, x) => {
        const im = x.res.image(icon);
        blitKey(f, x, icon, ix + ((ITEM_H - im.width) >> 1) + ICON_DX, iy + ((ITEM_H - im.height) >> 1));
      } });
      out.push({ kind: 'text', x: ix + COUNT_DX, y: iy + COUNT_DY, font: INFO_FONT, text: () => String(it.count) });
    });
    return out;
  },
};

function blitKey(f: Frame, c: PanelCtx, img: string, x: number, y: number): void { const i = c.res.image(img); blit(f, i, x, y, i.pal, 'key'); }

/** Файлы экрана (для предзагрузки): фон, кнопки, все значки построек. */
export function infoFiles(): string[] {
  return [INFO_BG, BOTTOM_BAR, INFO_SCROLL, INFO_FONT, INFO_ITEM_BG, ...INFO_BUTTONS.flatMap(b => [b.img, b.pressedImg]), ...INFO_BLD_ICONS.filter((x): x is string => !!x)];
}
