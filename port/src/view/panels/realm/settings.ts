// Game Settings (Realm) — cOptionsPanel (этап 14, кусок Б). Чистый код. Разбор — stages/14-panels/src/notes/realm-settings.md.
//
// Открывается кнопкой верхней полосы Realm 3.raw (0x85, 3; сообщение 0xb) и клавишей o (eKeyCode 0x1a):
// cRealmMenu::Notify 0x8191d20 case 0xb → FUN_08166950(p, 1) — время заперто (FUN_081f93f0), в деструкторе 0x816ab10 —
// отперто (FUN_081f9430). Paint 0x816ae10: фон options.raw (AMask) и тексты; дети (порядок добавления, не пересекаются):
// ползунки Soundfx (id 2), Ambient (id 3), OK (id 0), флажки Trap Mouse (id 5), CD Tracks (id 6), ползунок Scroll (id 7),
// 15 строк сообщений cVOMessageSet (переключатель из трёх кнопок: время стоит / медленно / не меняется).
// Notify 0x816a990: громкости, флажки и скорости сообщений меняются сразу (отмены нет — Cancel не добавлен);
// Scroll — только при OK. OK и клавиши o / Escape / Return (Process 0x816a930) — записать .gamesettings (FUN_0817b230) и закрыть.

import type { GameSettings, GameState } from '../../../core/index.ts';
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { BIG_BLACK, centered, G1, G1B, paintSlider, sliderKnobDx, sliderValueAt, SMALL_BLACK, type Slider } from './common.ts';

export const SETTINGS_BG = 'data/realm/panel/options.raw';
const TRACK = 'data/realm/trade/csik.raw', KNOB = 'data/panel/opt/gomboc.raw';
const CHECK_OFF = 'data/realm/panel/gombpi.raw', CHECK_ON = 'data/realm/panel/gomb6b.raw', RADIO_OFF = 'data/realm/panel/gomb6k.raw';

/** Место панели: MoveToCenter → (119, 102) ✅ кадры settings (realm-s3-built, realm-s6-year, hotkeys-s2-days/key-o). */
export const SETTINGS_SIZE = { w: 563, h: 397 }; // число: размер options.raw
export const SETTINGS_AT = centered(SETTINGS_SIZE.w, SETTINGS_SIZE.h);
export const SETTINGS_HOTKEY = 0x1a; // число: eKeyCode o (cRealmMenu: +0xbc кнопки 3.raw)
export const KEY_ESCAPE = 1; // число: eKeyCode Escape (KeyTableConvert)
export const KEY_RETURN = 0x48; // число: eKeyCode Return

/** Пределы ползунков (SetRange FUN_082cf1b0 в FUN_08166950): Soundfx 0..255, Ambient 0..500, Scroll 50..200; шаг 1. */
export const SLIDERS = {
  sfx: { track: TRACK, knob: KNOB, min: 0, max: 0xff, step: 1, x: 0x58, y: 0x50 }, // число: FUN_08166950
  ambient: { track: TRACK, knob: KNOB, min: 0, max: 500, step: 1, x: 0x58, y: 0x74 }, // число: то же
  scroll: { track: TRACK, knob: KNOB, min: 0x32, max: 200, step: 1, x: 0x58, y: 0x9a }, // число: то же
} as const satisfies Record<string, Slider & { x: number; y: number }>;
/** Этап 22 (порт): ползунок громкости музыки. В оригинале «CD volume» создан, но не добавлен в окно: FUN_08166950 ставит его в
 *  (0x58, 1) (0x8167cd4 — на рамке окна, заготовка), SetRange 0…0xff (0x816820b); подпись gamesettings_cd («CD volume») в локали
 *  есть, Paint 0x816ae10 её не рисует 📖. Порт показывает его под флажком CD Tracks, в стиле соседних ползунков (x как у них,
 *  подписи — как у Soundfx: заголовок на 15 выше, Low/High — в строке ползунка); место — допущение этапа 22 (stages/22-music/out/assumptions.md). */
export const MUSIC_SLIDER = { track: TRACK, knob: KNOB, min: 0, max: 0xff, step: 1, x: 0x58, y: 0xe2 } as const satisfies Slider & { x: number; y: number }; // число: x и предел — FUN_08166950 (0x8167cd4, 0x816820b); y — место порта (допущение этапа 22)
const MUSIC_TEXT_DY = 15; // число: заголовок ползунка выше на 15 (Soundfx: текст y 65, ползунок 0x50 — Paint 0x816ae10)
const LOW_X = 39, HIGH_X = 177; // число: Low/High — x как у трёх ползунков (Paint 0x816ae10)
/** Область ползунка музыки порта в окне (подпись, Low/High, ползунок; до столбца строк сообщений ROW.x): кадры эталона её не
 *  содержат — сверка окна с эталоном её пропускает (tests/panels-v2-settings.test.ts). */
export const MUSIC_AREA = { x: LOW_X, y: MUSIC_SLIDER.y - MUSIC_TEXT_DY, w: 0xeb - LOW_X, h: 32 }; // число: до ROW.x = 0xeb; высота — подпись 15 + ползунок < 17
export type SliderId = keyof typeof SLIDERS | 'music';
const sliderOf = (id: SliderId): Slider & { x: number; y: number } => (id === 'music' ? MUSIC_SLIDER : SLIDERS[id]);

/** Строки сообщений: номер сообщения k по порядку строк — DAT_084c95c0 (15 × u32, .data) ✅ подписи на кадре. */
export const MSG_ROWS = [2, 3, 4, 5, 17, 7, 8, 9, 10, 11, 14, 15, 16, 13, 6] as const; // число: DAT_084c95c0
/** Ключи подписей строк (message_name_* — локаль имени таблицы FUN_0806b1a0, запись k). */
const MSG_KEYS: Readonly<Record<number, string>> = {
  2: 'message_name_bcomp', 3: 'message_name_starv', 4: 'message_name_sfull', 5: 'message_name_mrest', 17: 'message_name_mineempty', // число: номера сообщений k (таблица FUN_0806b1a0)
  7: 'message_name_noter', 8: 'message_name_noslr', 9: 'message_name_nowob', 10: 'message_name_chnat', 11: 'message_name_uarri', // число: номера сообщений k (таблица FUN_0806b1a0)
  14: 'message_name_unitwait', 15: 'message_name_unitdie', 16: 'message_name_unitnores', 13: 'message_name_unitstarving', 6: 'message_name_nores', // число: номера сообщений k (таблица FUN_0806b1a0)
};
const ROW = { x: 0xeb, y: 0x41, step: 20, button: 13, text: 0x32 }; // число: cVOMessageSet (0xeb, 0x41 + 20·i); кнопки 13×13 в (0,0),(13,0),(26,0); текст (+0x32, 0)
const SLOT_OF = (k: number) => k - 1; // слот .gamesettings = номер сообщения − 1 (FUN_0817b230)
const U32 = 0x100000000; // число: 2^32 (слоты .gamesettings — u32)

/** Скорость сообщения ↔ столбец: 0 → 0 (стоп), 1 → 1 (медленно), −1 → 2 (не меняется) — FUN_08166900 / FUN_081668b0. */
export const speedToCol = (v: number): number => ((v | 0) === -1 ? 2 : (v | 0) === 1 ? 1 : 0); // число: столбцы 0/1/2 и скорости 0/1/−1 (FUN_08166900, FUN_081668b0)
export const colToSpeed = (c: number): number => (c === 2 ? -1 : c); // число: столбцы 0/1/2 и скорости 0/1/−1 (FUN_08166900, FUN_081668b0)
const toU32 = (v: number) => (v < 0 ? v + U32 : v);

/** Громкости без файла .gamesettings (FUN_0817b410: local_28 = 0xb300cc — Soundfx 0xb3, Ambient 0xcc) 📖; этап 21. */
export const DEFAULT_FX = 0xb3, DEFAULT_AMBIENT = 0xcc; // число: FUN_0817b410 local_28 = 0xb300cc (Soundfx 179, Ambient 204)

/**
 * Настройки без файла .gamesettings (FUN_0817b410 «Using Default» ❓): scroll — поле сохранения +0x51; громкости — умолчание
 * FUN_0817b410: Soundfx 179, Ambient 204 📖 (этап 21: звук без файла играет на них же; эталон с `--mute` запускается с файлом,
 * где громкости 0, — кадры окна сняты так, поэтому тесты кадров задают настройки 0/0 явно: mutedSettings); сообщения — все «не меняется»,
 * кроме «Starving in a province» (стоп) ✅ .gamesettings эталона; CD Tracks — вкл ✅; Trap Mouse — 0 ✅.
 */
export function defaultSettings(scroll: number): GameSettings {
  const slots = new Array<number>(17).fill(U32 - 1); // число: 17 слотов (gamesettings.ts SLOTS); −1 как u32
  slots[SLOT_OF(3)] = 0; // число: сообщение 3 «Starving» — стоп
  return { mouse: 0, value51: scroll, volume: DEFAULT_FX, ambient: DEFAULT_AMBIENT, slots, unkLast: 1 };
}

/** Настройки, как у эталона с `--mute` (файл .gamesettings с Soundfx 0 и Ambient 0 ✅ кадры этапа 14): для сверки кадров. */
export function mutedSettings(scroll: number): GameSettings {
  return { ...defaultSettings(scroll), volume: 0, ambient: 0 };
}

/** Состояние окна (живёт в оболочке, пока окно открыто). trap — нажат ли флажок Trap Mouse: при открытии — только если мышь
 *  захвачена (VMouse +0x1c) — в Realm никогда ✅ кадр settings-reopen. */
export interface SettingsUi {
  settings: GameSettings;
  /** Значение ползунка Scroll (в settings.value51 — только при OK). */
  scroll: number;
  trap: boolean;
  /** Тянут бегунок: какой ползунок и смещение точки захвата от левого края бегунка. */
  drag: { slider: SliderId; grab: number } | null;
  /** Этап 22: громкость музыки порта 0…255 (MUSIC_SLIDER); нет — ползунка нет (как у оригинала: кадры эталона, лаборатория). */
  music?: number;
}

export function settingsUiOf(s: GameState): SettingsUi {
  const st = s.settings ?? defaultSettings(s.save.game.settings51);
  return { settings: { ...st, slots: [...st.slots] }, scroll: st.value51, trap: false, drag: null };
}

/** Значение ползунка из окна. */
export function sliderValue(u: SettingsUi, id: SliderId): number {
  return id === 'sfx' ? u.settings.volume : id === 'ambient' ? u.settings.ambient : id === 'music' ? (u.music ?? MUSIC_SLIDER.max) : u.scroll;
}

/** Нажатые кнопки окна: флажки и выбранный столбец каждой строки. */
export function settingsPressed(u: SettingsUi): string[] {
  const out: string[] = [];
  if (u.settings.unkLast) out.push('set-cd');
  if (u.trap) out.push('set-trap');
  MSG_ROWS.forEach((k, i) => out.push(`set-msg-${i}-${speedToCol(u.settings.slots[SLOT_OF(k)] ?? 0)}`));
  return out;
}

/** Клик по кнопке окна → новое состояние окна (null — кнопка не меняет окна). */
export function settingsClick(u: SettingsUi, id: string): SettingsUi | null {
  if (id === 'set-cd') return { ...u, settings: { ...u.settings, unkLast: u.settings.unkLast ? 0 : 1 } };
  if (id === 'set-trap') return { ...u, trap: !u.trap, settings: { ...u.settings, mouse: u.trap ? 0 : 1 } };
  const m = /^set-msg-(\d+)-(\d)$/.exec(id);
  if (m) {
    const slots = [...u.settings.slots];
    slots[SLOT_OF(MSG_ROWS[Number(m[1])])] = toU32(colToSpeed(Number(m[2])));
    return { ...u, settings: { ...u.settings, slots } };
  }
  return null;
}

/** Ползунок изменился (перетаскивание) — Soundfx/Ambient сразу в настройки (Notify id 2, 3), Scroll — в окне до OK. */
export function settingsSlide(u: SettingsUi, id: SliderId, v: number): SettingsUi {
  if (id === 'sfx') return { ...u, settings: { ...u.settings, volume: v } };
  if (id === 'ambient') return { ...u, settings: { ...u.settings, ambient: v } };
  if (id === 'music') return { ...u, music: v }; // этап 22: громкость музыки порта — сразу (приложение), хранится по OK
  return { ...u, scroll: v };
}

/** OK: настройки к записи (scroll → value51 — gameInfo+0x51). */
export const settingsCommit = (u: SettingsUi): GameSettings => ({ ...u.settings, value51: u.scroll });

/** Ползунок под точкой (на бегунке) — для перетаскивания; точка — экранная. */
export function settingsKnobAt(c: PanelCtx, u: SettingsUi, x: number, y: number): { slider: SliderId; grab: number } | null {
  const t = c.res.image(TRACK), k = c.res.image(KNOB);
  const ids: SliderId[] = [...Object.keys(SLIDERS) as SliderId[], ...(u.music === undefined ? [] : ['music' as const])];
  for (const id of ids) {
    const s = sliderOf(id);
    const kx = SETTINGS_AT.x + s.x + sliderKnobDx(s, sliderValue(u, id), t.width, k.width), ky = SETTINGS_AT.y + s.y;
    if (x >= kx && x < kx + k.width && y >= ky && y < ky + k.height) return { slider: id, grab: x - kx };
  }
  return null;
}

/** Значение ползунка при курсоре в x (тянут бегунок, захват grab). */
export function settingsDragValue(c: PanelCtx, d: { slider: SliderId; grab: number }, x: number): number {
  const s = sliderOf(d.slider), t = c.res.image(TRACK), k = c.res.image(KNOB);
  return sliderValueAt(s, x - d.grab - (SETTINGS_AT.x + s.x), t.width, k.width);
}

const TEXTS: readonly { key: string; x: number; y: number; big?: boolean }[] = [
  { key: 'gamesettings_title', x: 0x11b, y: 0xd, big: true }, // число: Paint 0x816ae10 — по центру
  { key: 'gamesettings_sfx', x: 39, y: 65 }, { key: 'gamesettings_ambient', x: 39, y: 101 }, { key: 'gamesettings_scroll', x: 39, y: 139 }, // число: Paint 0x816ae10
  { key: 'gamesettings_low', x: 39, y: 80 }, { key: 'gamesettings_low', x: 39, y: 116 }, { key: 'gamesettings_low', x: 39, y: 154 }, // число: то же
  { key: 'gamesettings_high', x: 177, y: 80 }, { key: 'gamesettings_high', x: 177, y: 116 }, { key: 'gamesettings_high', x: 177, y: 154 }, // число: то же
  { key: 'gamesettings_cdmusic', x: 64, y: 185 }, { key: 'gamesettings_ptrgrab', x: 64, y: 292 }, // число: то же
];

/** Окно Game Settings по состоянию окна. */
export function settingsPanel(u: SettingsUi): Panel {
  return {
    id: 'settings',
    rect: { ...SETTINGS_AT, ...SETTINGS_SIZE },
    source: 'cOptionsPanel: FUN_08166950 (конструктор), Paint 0x816ae10, Notify 0x816a990, Process 0x816a930; cVOSlider 0x82cef60; cVOMessageSet 0x82d2440',
    elements: () => {
      const out: Element[] = [{ kind: 'image', x: 0, y: 0, img: SETTINGS_BG, mode: 'key' }];
      for (const t of TEXTS) out.push({ kind: 'text', x: t.x, y: t.y, align: t.big ? 'mid' : 'left', font: t.big ? BIG_BLACK : SMALL_BLACK, text: x => x.res.str(t.key) });
      const slider = (id: SliderId): Element => ({
        kind: 'custom', files: () => [TRACK, KNOB],
        paint: (f, x, at) => paintSlider(f, x.res, sliderOf(id), sliderValue(u, id), at.x + sliderOf(id).x, at.y + sliderOf(id).y),
      });
      out.push(slider('sfx'), slider('ambient'));
      out.push({ kind: 'button', id: 'set-ok', x: 0xfa, y: 0x16f, img: G1, pressedImg: G1B, msg: 0, ui: 'settings-ok', // число: FUN_08166950 (0xfa, 0x16f)
        label: { font: SMALL_BLACK, text: x => x.res.str('gamesettings_ok') } });
      out.push({ kind: 'button', id: 'set-trap', x: 0x26, y: 0x124, img: CHECK_OFF, pressedImg: CHECK_ON, mode: 'key', msg: 5, toggle: true, ui: 'settings-click' }); // число: (0x26, 0x124)
      out.push({ kind: 'button', id: 'set-cd', x: 0x26, y: 0xb9, img: CHECK_OFF, pressedImg: CHECK_ON, mode: 'key', msg: 6, toggle: true, ui: 'settings-click' }); // число: (0x26, 0xb9)
      out.push(slider('scroll'));
      if (u.music !== undefined) { // этап 22: ползунок музыки порта (MUSIC_SLIDER) — с подписями в стиле соседних
        const y = MUSIC_SLIDER.y;
        out.push({ kind: 'text', x: LOW_X, y: y - MUSIC_TEXT_DY, align: 'left', font: SMALL_BLACK, text: x => x.res.str('gamesettings_cd') },
          { kind: 'text', x: LOW_X, y, align: 'left', font: SMALL_BLACK, text: x => x.res.str('gamesettings_low') },
          { kind: 'text', x: HIGH_X, y, align: 'left', font: SMALL_BLACK, text: x => x.res.str('gamesettings_high') }, slider('music'));
      }
      MSG_ROWS.forEach((k, i) => {
        const y = ROW.y + ROW.step * i;
        for (let col = 0; col < 3; col++) { // число: три столбца cVORadioB
          out.push({ kind: 'button', id: `set-msg-${i}-${col}`, x: ROW.x + ROW.button * col, y, img: RADIO_OFF, pressedImg: CHECK_ON, mode: 'key', toggle: true, ui: 'settings-click' });
        }
        out.push({ kind: 'text', x: ROW.x + ROW.text, y, font: SMALL_BLACK, text: x => x.res.str(MSG_KEYS[k]) });
      });
      return out;
    },
  };
}
