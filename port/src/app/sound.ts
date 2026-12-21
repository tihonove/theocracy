// Связка звука с оболочкой (этап 21): камера вида провинции → слушатель звука (Runner.listener), переходы состояния
// оболочки → звуки интерфейса (SoundModule.ui). Точки оригинала — stages/21-sound/out/events-gap.md §3.
import type { GameState, SoundListener, UiSound } from '../core/index.ts';
import { provKeyRoute } from './keysel.ts';
import { pressedOf } from '../input/index.ts';
import { mapWindow } from '../view/province/index.ts';
import type { Action, ShellState } from './shell.ts';
import type { InputEvent } from '../input/index.ts';
import { MODE_INFO, MODE_STORAGE, realmPanelOpen, type RealmPanelCtx } from './panels/realm.ts';
import { windowsOpen } from './panels/windows.ts';
import { placingCamp } from './panels/input.ts';
import { parseWav, wavChannel } from '@loaders/formats/wav.ts';
import { webAudioMixer, type AudioCtx, type DecodedSample, type WebAudioMixer } from '../platform/webaudio.ts';
import { originalSound, type Sound } from '../sound/index.ts';
import type { ModuleRegistry } from '../core/index.ts';

/** wav → отсчёты каналов (загрузчик этапа 2). */
export function decodeWav(bytes: Uint8Array): DecodedSample {
  const w = parseWav(bytes);
  return { rate: w.fmt.sampleRate, channels: Array.from({ length: w.fmt.channels }, (_, i) => wavChannel(w, i)) };
}

/** Звук страницы: микшер WebAudio над файлами игры и реестр с ним (`sound=original` набора модулей). */
export function pageSound(read: (path: string) => Promise<Uint8Array>, context: () => AudioCtx, registry: ModuleRegistry):
  { mixer: WebAudioMixer; registry: ModuleRegistry } {
  const mixer = webAudioMixer({ context, read, decode: decodeWav });
  const make = (): Sound => originalSound({ mixer, lengthUs: f => mixer.lengthUs(f) });
  return { mixer, registry: { ...registry, sound: { ...registry.sound, original: make } } };
}

/** Камера экрана провинции (ProvCam: положение, вид 0/1/2, окно карты с панелью или без); не провинция — null. */
export function soundListenerOf(s: ShellState): SoundListener | null {
  const c = s.prov;
  if (s.screen !== 'game' || !c) return null;
  const w = mapWindow(c.panel, c.slide?.off, c.fw); // этап 53: ширина кадра; этап 24: во время выезда панели — окно по сдвигу (✅ build-1 pf 105–115)
  return { view: c.viewId, x: c.view.x, y: c.view.y, w: w.w, h: w.h };
}

/* Ползунков со звуком в порте нет (этап 60, замечание 26): единственный ползунок, который тянут через оболочку (sliderDrag), —
 * шкала времени Realm (cVOTime, FUN_081ae4d0). По коду ей задан сервер DAT_084c9304 и cAO slider3 (+0x200/+0x204 cVOTime =
 * +0x94/+0x98 cVOSlider), но маска событий ползунка 0x25 (без 0x40): cVObject::ProcessTree не зовёт его vslot2 на кадре —
 * PlayLoop недостижим 📖; у эталона перетаскивание бегунка не даёт ни одной строки slider3 ✅ (f60-26-slider-1/-2,
 * stages/60-feedback-11/out/research.md, раздел 26); ползунки окна Settings — тоже без звука ✅ settings-1 этапа 21.
 * Событие `slider` модуля звука остаётся (cVOSlider::vslot2 0x82ceee0), оболочка его не шлёт. */

/** Кнопка вида провинции по номеру вида (cVOProvince: ближний +0x128bc, дальний +0x129ac, карта +0x12a9c — FUN_080befe0). */
export const VIEW_BUTTONS = ['prov-near', 'prov-far', 'prov-provmap'] as const;
/** Нажатие кнопки текущего вида — FUN_080befe0 0x80befe0 📖: Release всех трёх, затем cVOAButton::Press кнопки вида
 *  (после Release она отжата — Press звучит всегда). Зовут: смена вида (FUN_081d8970 / FUN_081d8c30 / FUN_081d8ed0 →
 *  сообщение 0x2d, cVOProvince::Notify), «в руке» постройка (mouseState 5, cVOProvince.c 0x80c0…: FUN_080befe0) и щелчок ею
 *  (сообщение 0x2c). ✅ views-1: кнопка вида звучит на нажатие и ещё раз на отпускание (Notify → смена вида) — тот же AO. */
export const viewButtonSound = (viewId: number): UiSound => ({ kind: 'button', id: VIEW_BUTTONS[viewId] ?? VIEW_BUTTONS[0] });

/** Этап 83 (замечание 54): кнопки без звука нажатия 📖. cVOAButton::Press (libmvos 0x46570) играет, только если задан сервер
 *  +0xcc (SetSoundSrv 0x464e0); конструктор (libmvos 0x44fb0) ставит +0xcc = 0, +0xd0 (AO) = 0. Этим кнопкам SetSoundSrv не зовёт
 *  никто (разбор — stages/83-feedback-20/out/research-54.md, таблица кнопок):
 *  - «−» касты в панели выделенных — cVOAButton cVOManIcon +0x164 (ctor 0x80d5ea0; иконки создаёт cVOManQueue 0x32 шт.) ✅
 *    f83-54-drop-1: один щелчок — один button1, и тот на сервере игры (команда выбора 0x10, звук «выбор»);
 *  - значок касты там же и в окне выбора касты постройки — cVOManPic (ctor 0x80d6390: cVOAButton(…, 0, 1, 1, msg), без SetSoundSrv),
 *    cVOManIcon +0x70, cVOBuildingSelection 0xee…0xf2 ✅ f83-54-drop-1 (значок касты);
 *  - «выгнать» epm в списке людей постройки — FUN_080f5020, цикл 9 кнопок 0xc6 + i (SetRepeat*, без SetSoundSrv; tkhg 0xdb,
 *    next 0xda, emv 0xea того же конструктора — со звуком);
 *  - переключатели обучения: школа cVOBldSchool 0xf3…0xfa, дворец cVOBldPalace 0xfb/0xfc (+0xb9c/+0xc8c; звук задан только
 *    Upgrade +0x620);
 *  - снос dem 0xc3 (FUN_080e3ab0 +0x78; emp 0xd9 и tkhg 0xdb — со звуком);
 *  - верхняя полоса провинции: form (0x10b, 3; 0xc1) и sp (0x26f, 0; 0xc0) — FUN_080bc060: SetSoundSrv идёт всем кнопкам
 *    полосы, кроме этих двух;
 *  - строй в панели человека — cVOFormationPanel FUN_080de8d0: j/b (4, 5) и переключатели 9…0xc (звук щелчка — только отклик
 *    людей parancs, сервер игры);
 *  - заклинания жреца — FUN_080d0060, 30 переключателей 0x9a…0xb7; предметы — cVOMagicItemButton (ctor: cVOAButton(…, 0, 0, 1, msg));
 *  - Governor в Province Info — FUN_0807b7e0 (0x802; в функции SetSoundSrv нет вовсе).
 *  Этап 86, часть Б (разбор — stages/86-panel-tails/out/research-b.md; эталон b86-sound-1):
 *  - Governor панели дворца — cVOBldPalace +0x530 (0xdf): SetSoundSrv в конструкторе и vslot6 — только Upgrade +0x620; звук
 *    щелчка — governor.wav из Notify 0xdf (soundActions). Ceremony / Sacrifice пирамиды (+0x530 / +0x620) звук получают
 *    (cVOBldPyramid::vslot6 — SetSoundSrv при подключении) — не здесь;
 *  - Exit (0x800) и Limit (0x801) окна Province Info — FUN_0807b7e0, как Governor;
 *  - верхняя полоса Realm: Settings (+0xa04, 0xb) и Diplomacy (+0x914, 10) — cRealmMenu 0x8190620 даёт SetSoundSrv только
 *    exit / save / info / storage;
 *  - окно Settings (cOptionsPanel FUN_08166950): флажки set-trap (+0x80, 5) и set-cd (+0x170, 6), радио сообщений (cVORadioB
 *    cVOMessageSet, кнопки без сервера); Ok (+0x4e0) — со звуком;
 *  - кнопка письма полосы Realm — cVOMsgBar::cVOLetterButton (ctor 0x818ed70; SetSoundSrv в cVOMsgBar нет);
 *  - Transportation Panel (FUN_08196c70): pinfo (Tharm0 +0x80, 0x2bcc), «выбросить» (0x6f + i), цены, «есть», «туда/сюда»
 *    (Tharm2) — сервер задан только Exit; ящики ▲/▼ — cVOValueBox (со звуком);
 *  - окно построений TeamHandler (FUN_08180230): строи (4 кнопки cVORadioB) и шаблоны (6 × cVOADefButton) — сервер только у Exit.
 *  Этап 85: портрет панели одного cVOManPicOb (ctor 0x80d6990) и Close окна Character Info (ctor cVOCharPanel 0x80c9a80) — без
 *    SetSoundSrv ✅ a-sound.log / b-sound.log эталона (за всё время окна — ни одного play, кроме button1 выбора). */
const SILENT_BUTTONS: readonly RegExp[] = [/^men-(drop|caste)-\d+$/, /^bldsel-\d+$/, /^bld-men-out-\d+$/, /^bld-edu-\d+$/, /^bld-demolish$/,
  /^prov-(form|sp)$/, /^form-(j|b|\d)$/, /^spell-\d+$/, /^item-\d+$/, /^info-(governor|ok|limit)$/,
  /^bld-governor$/, /^(settings|diplomacy|letter)$/, /^set-(trap|cd|msg-\d+-\d+)$/,
  /^trade-(pinfo2?|price[12]|eat[12]|dump-\d+|here-\d+|there-\d+)$/, /^th-(form|tpl)\d+$/, /^man-charinfo$/, /^charpanel-close$/];
/** Есть ли у кнопки звук нажатия (cVOAButton с сервером звука). */
export const buttonSounds = (id: string): boolean => !SILENT_BUTTONS.some(r => r.test(id));

const REALM_PAUSE = 'pause'; // id кнопки Pause cVOTime на экране Realm (view/realm PAUSE_BUTTON)
const KEY_F1 = 0x26, KEY_F3 = 0x28, SHIFT = 1; // число: eKeyCode F1…F3 (FUN_081e2330 case 0x26…0x28), бит Shift

/** Звуки интерфейса по переходу оболочки `a` → `b` 📖: кнопка нажата (взведена в фокусе — cVOAButton::Press, libmvos+0x46570:
 *  звук, если кнопка ещё не нажата; AO свой у каждой кнопки — `id`; горячая клавиша — только у переключателей, этап 40), в провинции сменилось выделение людей на непустое (FUN_081de5d0 команды
 *  выбора 0xa…0x10 → button1 таблицы), смена вида (кнопкой, щелчком выбора точки, F1–F3 — функции вида шлют 0x2d всегда,
 *  даже если вид тот же 📖), открытие сетки построек (FUN_080fd5d0) — нажатие кнопки текущего вида (viewButtonSound). */
export function soundInput(a: ShellState, b: ShellState, e?: InputEvent): UiSound[] {
  const out: UiSound[] = [];
  const pb = pressedOf(b.buttons);
  // кнопка паузы Realm — cVOTime: её нажатое состояние ведёт время (timeButton), щелчок по нажатой — Release без звука;
  // этап 40: переключатель (+0xb2), уже нажатый, мышью отпускается — cVOAButton::Process (событие 4, параметр 0) → Release, без звука
  if (pressedOf(a.buttons) === null && pb !== null && !toggledOn(a, pb) && buttonSounds(pb)) out.push(b.screen === 'realm' && pb === REALM_PAUSE ? { kind: 'timeButton', act: 'click' } : { kind: 'button', id: pb });
  // этап 40: горячая клавиша (cVOAButton::Process, событие 8): у обычной кнопки — только сообщение (без звука), у переключателя —
  // Press (звук, если не нажат) или Release, затем сообщение ✅ c0 pf 108 (клавиша l: button1 ch 0 — кнопка лагеря)
  if (e?.kind === 'key') for (const id of TOGGLE_IDS) if (!toggledOn(a, id) && toggledOn(b, id)) out.push({ kind: 'button', id });
  // ползунок времени Realm (sliderDrag) — без звука ✅ (этап 60, замечание 26)
  const ma = a.prov?.selectedMen ?? [], mb = b.prov?.selectedMen ?? [];
  // этап 40: щелчок и рамка мыши — команды «трубы» со звуком выбора, по их числу (province-input.ts provMouseUpHit); прочие
  // пути выделения (клавиши, панели) — по смене выделения на непустое, как у этапа 21 ❓
  const cmds = b.screen === 'game' && a.prov && b.prov ? (b.prov.selCmds ?? 0) - (a.prov.selCmds ?? 0) : 0;
  if (cmds > 0) for (let k = 0; k < cmds; k++) out.push({ kind: 'select' });
  else if (b.screen === 'game' && mb.length && (ma.length !== mb.length || mb.some((x, i) => ma[i] !== x))) out.push({ kind: 'select' });
  if (b.screen === 'game' && b.prov && viewMessage(a, b, e)) out.push(viewButtonSound(b.prov.viewId));
  return out;
}

/** Этап 40: кнопки-переключатели оболочки (cVOAButton +0xb2 = 1, аргумент 5 конструктора) и их нажатое состояние в порте:
 *  sator (DAT_085a7640, 0x8111… — FUN_08111… : cVOAButton(…, 1, 0, 1, 0xc5)) — лагерь «в руке»; build (DAT_085a7540 — (…, 1, 0,
 *  1, 0xb8)) — открыта сетка построек 📖. Остальные кнопки с горячими клавишами — обычные (+0xb2 = 0): Realm (cRealmMenu
 *  0x8190620), sound / sp верхней полосы (FUN_080bc060), stop / holdpos / patrol (FUN_080c6dc0) 📖; прочие — ❓ не разобраны. */
const TOGGLE_IDS = ['prov-sator', 'prov-build'] as const;
function toggledOn(s: ShellState, id: string): boolean {
  const p = s.screen === 'game' ? s.prov?.panels : undefined;
  if (!p) return false;
  if (id === 'prov-sator') return placingCamp(p);
  if (id === 'prov-build') return p.side.open && p.side.child === 'build';
  return false;
}

/** Переход `a` → `b` шлёт сообщение 0x2d — FUN_080befe0 (кнопка текущего вида; она же ставит боковую панель на место без
 *  выезда — app/side-slide.ts): смена вида, F1–F3 (функции вида шлют 0x2d всегда, даже если вид тот же 📖), открытие сетки
 *  построек (FUN_080fd5d0 0x80fd615) ✅ build-1. */
export function viewMessage(a: ShellState, b: ShellState, e?: InputEvent): boolean {
  if (b.screen !== 'game' || !a.prov || !b.prov) return false;
  const fkey = e?.kind === 'key' && e.code >= KEY_F1 && e.code <= KEY_F3 && !(e.code === KEY_F1 && (e.qualifier & SHIFT)) && provKeyRoute(e.qualifier) === 'plain' && !windowsOpen(a.windows); // Alt / Ctrl — не FUN_081e2330 (этап 31, Г1)
  const grid = (c: ShellState['prov']) => !!c?.panels?.side.open && c.panels.side.child === 'build';
  // этап 40: лагерь «в руке» — cVOProvince::Notify 0xc5 с параметром ≠ 0 (кнопка sator нажата): mouseState 5, FUN_080befe0
  // (0x80c07f3) 📖 ✅ c0 pf 108 (клавиша l: button1 ch 1 — тот же AO, что у кнопки вида при входе)
  const camp = (c: ShellState['prov']) => !!c?.panels && placingCamp(c.panels);
  return a.prov.viewId !== b.prov.viewId || fkey || (!grid(a.prov) && grid(b.prov)) || (!camp(a.prov) && camp(b.prov));
}

const RIGHT = 2; // число: правая кнопка мыши (MouseEvent.button; cBigMap::vslot2 — param_2[1] == 2)

/** Щелчок по провинции на карте Realm — button3 (FUN_081a9500 0x81a954a 📖: звук до всех проверок, если под точкой провинция).
 *  Кто зовёт FUN_081a9500 (cBigMap::vslot2): режим 0 и 3 — правая кнопка, режимы 1/2 (Storage / Info: выбор провинции) —
 *  левая; окна Realm и модальные окна съедают ввод раньше карты. `c` — контекст панелей Realm (null — партии нет). */
export function realmClickSound(s: ShellState, e: InputEvent, c: Pick<RealmPanelCtx, 'provinceAt' | 'onMap'> | null): boolean {
  if (s.screen !== 'realm' || e.kind !== 'down' || !c || windowsOpen(s.windows)) return false;
  const r = s.realmPanels;
  if (r && realmPanelOpen(r)) return false;
  const mode = r?.mode ?? 0;
  const button = mode === MODE_STORAGE || mode === MODE_INFO ? 0 : RIGHT;
  return e.button === button && c.onMap(e.x, e.y) && c.provinceAt(e.x, e.y) !== null;
}

/** Звуки кнопок панелей построек по сработавшей кнопке (её команда — в действиях оболочки) 📖: Governor / Upgrade дворца
 *  (cVOBldPalace::Notify 0xdf / 0xe7 → governor.wav), Ceremony пирамиды (cVOBldPyramid::Notify 0xe8 → fopap.wav) — звук на
 *  Notify кнопки, до исполнения (прошла ли церемония — не важно). Снос (demolish.wav на Yes окна cConfirmVO) — по событию
 *  buildingDemolished модуля звука, здесь не задваивается. */
export function soundActions(actions: readonly Action[], state: GameState | null = null): UiSound[] {
  const out: UiSound[] = [];
  for (const a of actions) {
    if (a.type === 'placeRefused') out.push({ kind: 'cannot' }); // FUN_081e0510 case 5: звук 0xb в обработке нажатия (этап 24, кусок Г)
    if (a.type !== 'command') continue;
    const t = a.command.type;
    if (t === 'buyGovernor' || t === 'upgradePalace') out.push({ kind: 'governor' });
    else if (t === 'ceremony') out.push({ kind: 'ceremony' });
    else if (t === 'leaveBuilding') for (let k = 0; k < leaveAllSelects(state, a.command); k++) out.push({ kind: 'select' });
  }
  return out;
}

/** Кнопка выхода всех (tkhg, cVOBldPanel::Notify 0x80fab50, сообщение 0xdb) 📖: по каждому внутри (список +0x94) трубы 8
 *  (Clear + Add выделения, звук 9 «button1» — если жив) и 0x1b (выйти с флагом), затем 0xf (Clear, звук 9 всегда) — итог:
 *  выделение людей пусто (у панели постройки оно и так пусто), звук «выбор» 2 раза на живого внутри ✅ b39-plus3 (этап 39:
 *  двое внутри — 4 play button1 в одном кадре, выделение до и после пусто). */
function leaveAllSelects(s: GameState | null, c: { province: number; building: number }): number {
  const p = s?.save.game.realm.provinces.items[c.province];
  const b = p?.buildings.find(x => x.index === c.building);
  if (!p || !b) return 0;
  const byIndex = new Map(p.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]).map(m => [m.index, m]));
  let n = 0;
  for (const i of b.workers) { const m = byIndex.get(i); if (m) n += m.cur[0] > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST ? 2 : 1; } // число: трубы 8 и 0xf
  return n;
}
const DOING_DYING = 2, DOING_GHOST = 10; // число: cMan.doing — умирает, призрак (FUN_081de5d0 case 8: hp > 0 && doing ∉ {2, 10})
