// Этап 89, критерии 1 и 3: «окно × клавиша → что открыто» — все окна порта с кнопкой закрытия, классика (кадр 800) и веб (1422).
// Окна каравана и окна поверх них — tests/escape-89.test.ts; против эталона — tests/escape-89{,-windows}-oracle.test.ts. Чем
// закрывается у оригинала (адреса) — stages/89-escape-exit/out/research.md, «Таблица критерия 1». Клавиша, которой нет в `keys`
// строки, не меняет открытых окон. Окна, для которых нужен долгий путь (враги, итоги боя, миссия, письмо, диалог державы),
// ставятся прямо в состояние оболочки; ввод — настоящий, через AppSession.input.
import { expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { realmPanelStack, realmPanelsIdle } from '../src/app/panels/realm.ts';
import { saveGame } from '../src/core/index.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { objectivesFiles } from '../src/view/missions/index.ts';
import { battleStatFiles } from '../src/view/panels/windows/index.ts';
import type { WindowsState } from '../src/app/panels/windows.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { OWN_PROVINCE_AT } from './lib/port-saves.ts';

const GAME_WIN = 2; // число: код исхода YOU WIN (app/session.ts)
const files = diskFiles(), WEB_W = 1422; // число: ширина веб-кадра (tests/hotkeys-69-web.test.ts)
const saved = (async () => saveGame(await BUILT_STATES.find(b => b.id === 'hk69-tab')!.build(await initEntry.load({ files, work: async () => null, human: () => null }), await buildEnv(files))))();
const KEYS: Record<string, [string, string]> = {
  Escape: ['Escape', 'Escape'], Return: ['Enter', 'Enter'], Space: [' ', 'Space'], BackSpace: ['Backspace', 'Backspace'],
  p: ['p', 'KeyP'], i: ['i', 'KeyI'], o: ['o', 'KeyO'], d: ['d', 'KeyD'], l: ['l', 'KeyL'], t: ['t', 'KeyT'],
};
type App = AppSession;
/** Всё открытое одной строкой: экран, панели, окна, ролики миссий, титры. */
function shown(a: App): string {
  if (a.credits) return `credits${a.credits.index}`;
  if (a.gameOver) return 'gameOver';
  const s = a.shell, w: WindowsState = s.windows ?? {}, pn = s.prov?.panels, out: string[] = [s.screen];
  if (a.missionWins.info) out.push('missionInfo');
  if (a.missionWins.objectives) out.push('objectives');
  if (s.screen === 'realm' && s.realmPanels) out.push(...realmPanelStack(s.realmPanels).map(p => p.panel.id));
  if (s.screen === 'game') { if (pn?.info) out.push('info'); if (pn?.storage) out.push('storage'); if (s.team) out.push('team'); }
  if (s.saveName !== null && s.screen === 'save') out.push('name');
  for (const k of ['menuExit', 'confirm', 'battleStat', 'settings', 'pause', 'charPanel'] as const) if (w[k]) out.push(k);
  if (w.provExit) out.push('provExit', ...(w.provExit.confirm ? [`confirm-${w.provExit.confirm}`] : []));
  return out.join('+');
}
const tap = async (a: App, p: { x: number; y: number }, button = 0) => {
  const q = { x: p.x + centerShift(a.frameWidth()), y: p.y };
  a.input({ kind: 'move', ...q }); a.tick(0); a.input({ kind: 'down', ...q, button }); a.tick(0); a.input({ kind: 'up', ...q, button }); a.tick(0);
  await a.settled(); a.tick(0);
};
async function press(a: App, k: string) {
  const code = keyCodeOf(...KEYS[k]!);
  a.input({ kind: 'key', code, qualifier: 0 }); a.tick(0); a.input({ kind: 'keyup', code }); a.tick(0); await a.settled(); a.tick(0);
}
const mid = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const SAVE = { x: 120, y: 13 }, LIMIT = { x: 520, y: 14 }, PLACE = { x: 421, y: 352 }; // число: Save, кнопка Limit, своя провинция (stages/14-panels/src/frames_realm.py)
const button = (id: string) => async (a: App) => tap(a, mid(a.lay.menu.buttons.find(b => b.id === id)!.rect));
const realm = async (a: App) => { await button('load')(a); await tap(a, a.lay.saveLoad.slots[0] ? mid(a.lay.saveLoad.slots[0]) : PLACE); expect(a.shell.screen).toBe('realm'); };
const prov = async (a: App) => { await realm(a); await tap(a, OWN_PROVINCE_AT, 2); expect(a.shell.screen).toBe('game'); }; // число: правая кнопка
const then = (base: (a: App) => Promise<void>, ...ks: (string | { x: number; y: number })[]) => async (a: App) => { await base(a); for (const k of ks) if (typeof k === 'string') await press(a, k); else await tap(a, k); };
const wins = (w: WindowsState) => async (a: App) => { await prov(a); await a.res.load(battleStatFiles()); a.shell = { ...a.shell, windows: w }; a.tick(0); };
const dialog = (d: object) => async (a: App) => {
  await then(realm, 'd')(a);
  const r = a.shell.realmPanels!;
  a.shell = { ...a.shell, realmPanels: { ...r, diplomacy: { ...r.diplomacy!, tribes: [1], sel: 1, dialog: null, ...d } } }; // число: держава 1
  a.tick(0); await a.settled();
};
const CONFIRM = { kind: 'demolish', command: { type: 'pause' } } as never as NonNullable<WindowsState['confirm']>; // команда неважна: проверяется окно

/** Окно: как открыть; что открыто; клавиша → что открыто после неё. */
interface Win { name: string; open: (a: App) => Promise<void>; at: string; keys: Record<string, string> }
const all = (to: string, ...ks: string[]) => Object.fromEntries(ks.map(k => [k, to]));
const WINS: Win[] = [
  // стартовое меню, загрузка и сохранение
  { name: 'стартовое меню (не окно: клавиш выхода у пунктов нет)', open: async () => {}, at: 'menu', keys: {} },
  // в веб-режиме пункт Exit серый (этап 60) — окно ставится прямо
  { name: 'меню Exit → cConfirmVO', open: async a => { if (a.modeId === 'web') a.shell = { ...a.shell, windows: { menuExit: true } }; else await button('exit')(a); a.tick(0); }, at: 'menu+menuExit', keys: all('menu', 'Escape', 'Return') },
  { name: 'заставка Prophecy (cVOMissionInfo с Back)', open: button('single'), at: 'intro', keys: { Escape: 'menu', Return: 'game' } },
  { name: 'Load Game (список слотов)', open: button('load'), at: 'load', keys: { Escape: 'menu' } },
  { name: 'Save Game (список слотов)', open: then(realm, SAVE), at: 'save', keys: { Escape: 'realm' } },
  { name: 'имя сохранения (cVOInputString)', open: async a => { await then(realm, SAVE)(a); await tap(a, mid(a.lay.saveLoad.slots[2]!)); }, at: 'save+name', keys: { Return: 'realm' } }, // число: слот 3
  // Realm
  { name: 'Realm: Game Settings', open: then(realm, 'o'), at: 'realm+settings', keys: all('realm', 'Escape', 'Return', 'o') },
  { name: 'Realm: Storage Limit', open: then(realm, 'p', PLACE), at: 'realm+storage', keys: all('realm', 'Escape', 'Return', 'p') },
  { name: 'Realm: Province Info', open: then(realm, 'i', PLACE), at: 'realm+info', keys: all('realm', 'Escape', 'Return', 'i') },
  { name: 'Realm: Storage Limit поверх Province Info', open: then(realm, 'i', PLACE, LIMIT), at: 'realm+info+storage', keys: { ...all('realm', 'Escape', 'Return', 'i'), p: 'realm+info' } },
  { name: 'Diplomacy', open: then(realm, 'd'), at: 'realm+diplomacy', keys: all('realm', 'Escape', 'd') },
  { name: 'Diplomacy: SureBox', open: dialog({ dialog: { action: 'declareWar', jewels: 0, speed: 0, delay: 0 } }), at: 'realm+diplomacy+dip-surebox', keys: { Escape: 'realm+diplomacy', Return: 'realm+diplomacy+dip-answer', d: 'realm' } },
  { name: 'Diplomacy: JewelBox', open: dialog({ dialog: { action: 'offerAlliance', jewels: 0, speed: 0, delay: 0 } }), at: 'realm+diplomacy+dip-jewelbox', keys: { Escape: 'realm+diplomacy', Return: 'realm+diplomacy+dip-answer', d: 'realm' } },
  { name: 'Diplomacy: ответ (cDipTextBox)', open: dialog({ answer: 'diplomacy_main' }), at: 'realm+diplomacy+dip-answer', keys: { Return: 'realm+diplomacy', d: 'realm' } },
  { name: 'Message History (письма)', open: async a => { await realm(a); a.game!.runner.send({ type: 'timeLock' }); a.shell = { ...a.shell, realmPanels: { ...(a.shell.realmPanels ?? realmPanelsIdle()), msgHist: true } }; a.tick(0); await a.settled(); },
    at: 'realm+msghist', keys: all('realm', 'Escape', 'Return', 'l') },
  { name: 'выход из Realm (cVOExit)', open: then(realm, 'Escape'), at: 'realm+exit-realm', keys: { Escape: 'realm', Return: 'menu' } },
  // провинция
  { name: 'Province Info', open: then(prov, 'i'), at: 'game+info', keys: all('game', 'Escape', 'Return', 'i') },
  { name: 'Storage Limit поверх Province Info', open: then(prov, 'i', LIMIT), at: 'game+info+storage', keys: { ...all('game', 'Escape', 'Return', 'i'), p: 'game+info' } },
  { name: 'провинция: Game Settings', open: then(prov, 'o'), at: 'game+settings', keys: all('game', 'Escape', 'Return', 'o') },
  { name: 'построения (TeamHandler)', open: then(prov, 't'), at: 'game+team', keys: all('game', 'Escape', 't') },
  { name: 'пауза (cPausePanel)', open: then(prov, 'BackSpace'), at: 'game+pause', keys: all('game', 'Return', 'BackSpace') },
  { name: 'Character Info', open: async a => {
    await prov(a);
    const m = a.game!.state.save.game.realm.provinces.items[25]!.men[0]!.singles[0]!; // число: Halls of Freedom, свой человек
    a.shell = { ...a.shell, windows: { charPanel: { man: m.index } } }; a.tick(0); await a.settled();
  }, at: 'game+charPanel', keys: all('game', 'Escape', 'Space') },
  { name: 'выход из провинции с врагами (cVOProvExit)', open: wins({ provExit: { confirm: null, emulateOff: false } }), at: 'game+provExit', keys: { Escape: 'game', Return: 'game+provExit+confirm-escape' } },
  { name: 'cVOProvExit → подтверждение Emulate', open: wins({ provExit: { confirm: 'emulate', emulateOff: false } }), at: 'game+provExit+confirm-emulate', keys: { Escape: 'game+provExit', Return: 'game' } },
  { name: 'подтверждение сноса / понижения (cConfirmVO)', open: wins({ confirm: CONFIRM }), at: 'game+confirm', keys: all('game', 'Escape', 'Return') },
  { name: 'итоги боя (cVOBattleStat)', open: wins({ battleStat: { victory: true, cols: [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0, 0, 0, 0]) } }), at: 'game+battleStat', keys: all('game', 'Escape', 'Return') }, // число: столбцы × категории
  { name: 'цели миссии (cVOMissionObjective)', open: async a => { await prov(a); await a.res.load(objectivesFiles()); a.missionWins.objectives = { name: 'mission_name_08', items: [] }; a.tick(0); },
    at: 'game+objectives', keys: all('game', 'Escape', 'Return') },
  { name: 'окно миссии (cVOMissionInfo без Back)', open: async a => { await prov(a); a.missionWins.queue.push({ mission: 1, text: 'mission01_info', images: ['data/mission/n1.raw', 'data/mission/lib.raw'] }); await a.missionWins.openNext(a.res); }, // число: миссия 1
    at: 'game+missionInfo', keys: { Return: 'game' } },
  { name: 'конец партии (cVOMissionInfo) → титры', open: async a => { await realm(a); a.openGameOver(GAME_WIN); await a.settled(); }, at: 'gameOver', keys: { Return: 'credits0' } },
  { name: 'титры (cCreditBitmap)', open: async a => { await realm(a); a.openGameOver(GAME_WIN); await a.settled(); await press(a, 'Return'); }, at: 'credits0', keys: { Escape: 'menu', Space: 'credits1' } },
];

for (const web of [false, true]) for (const w of WINS) {
  it(`${web ? 'веб' : 'классика'} — ${w.name}: ${Object.entries(w.keys).map(([k, to]) => `${k} → ${to}`).join('; ') || 'клавиш закрытия нет'}`, async () => {
    const fresh = async () => {
      const saves = memoryStore();
      await saves.putMany([[slotPath(0), await saved]]);
      const a = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode: web ? 'web' : 'classic' });
      if (web) a.resize(WEB_W);
      await w.open(a);
      expect(shown(a), 'окно открыто').toBe(w.at);
      return a;
    };
    const got: Record<string, string> = {}, order = Object.keys(KEYS).sort((x, y) => Number(x in w.keys) - Number(y in w.keys)); // сначала клавиши, которые окна не трогают
    let a: App | null = null;
    for (const k of order) {
      a ??= await fresh();
      await press(a, k);
      const now = shown(a);
      if (now !== w.at) { got[k] = now; a = null; }
    }
    expect(got).toEqual(w.keys);
  }, 120_000); // число: мс
}
