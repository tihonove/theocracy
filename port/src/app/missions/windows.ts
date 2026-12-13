// Окна миссий в игре (этап 12, кусок Г): события модуля миссий → окна, их ввод и кадр. Слой «приложение»: знает модуль миссий
// (src/missions: цели, кнопка целей), вид окон (src/view/missions) и ввод. Подключает AppSession (src/app/session.ts).
//
// Как в оригинале (stages/12-missions/out/formulas.md §7, scenarios.md):
//   • событие missionInfo {mission, text, bg, overlay} — окно cVOMissionInfo (MissionInfo_Show / FUN_0820f500): свой экран
//     800×600, модальный цикл — пока окно открыто, кадры Realm и провинции стоят ✅ (С2: «время стоит до Ok»; Б2: «окно итога
//     модальное: пока оно открыто, кадры провинции стоят»). Ok (Return) закрывает, Pause (BackSpace) / Replay (Space) — свиток.
//     Несколько окон за такт — по очереди (в оригинале каждое — свой модальный цикл в месте вызова).
//   • кнопка «mo» верхней полосы провинции / клавиша m — окно целей cVOMissionObjective по первой миссии списка провинции
//     (objectives модуля миссий), содержимое считается при открытии; кнопка доступна, если objectivesButton (FUN_0820f1f0);
//     модальное (+0x6e) — провинция под ним стоит ❓ (у окна свой цикл не разобран; как у cVOBattleStat — стоит).
//   • после Ok время Realm идёт дальше ✅ (С3: после брифинга М11 1419/07/20 сутки дошли до брифинга М9 08/01); MissionInfo_Show
//     таймер запирает, а отпирает ли — по коду ❓ (formulas.md §7.1) — порт не запирает (окно и так останавливает кадры).
//   • конец партии (gameEnd/outcome) — окно view/gameover.ts в AppSession (этап 8); Ok → главное меню ✅ (С16, С17); у YOU WIN
//     перед меню — титры (этап 30: app/credits.ts); ролик end.mpg — AppSession (этап 61).
//   • этап 61: ролики миссий (scroll, dragon, armory, tworings, spain — app/video-cues.ts) стоят в той же очереди, что окна, в
//     порядке оригинала; ролик в голове очереди — партия стоит, окно за ним ждёт (играет страница: AppSession.videoNow).

import type { GameEvent, GameState, ModuleSet } from '../../core/index.ts';
import { buttonsFrame, buttonsIdle, buttonsInput, pressedOf, type ButtonsState, type InputEvent, type Region } from '../../input/index.ts';
import { LOCALE_SDB, type Frame, type Resources } from '../../view/index.ts';
import { paintPanel, panelRegions, panelUiIdle, STUB_VALUES, type PanelCtx } from '../../view/panels/index.ts';
import {
  missionImage, missionInfoFiles, missionInfoLayout, objectivesFiles, objectivesPanel, paintMissionInfo, type MissionInfoWin, type ObjectivesData,
} from '../../view/missions/index.ts';
import { scrollPause, scrollReplay, scrollStart, scrollTick } from '../../view/index.ts';
import { objectives, objectivesButton } from '../../missions/index.ts';
import { insertVideo, isVideoRequest, videoCueOf, type VideoRequest } from '../video-cues.ts';

/** Окно миссии из события (до загрузки файлов). */
export interface InfoRequest { mission: number; text: string; images: readonly [string, string] }

/** Событие missionInfo → запрос окна (картинки — пути data/mission/<имя>.raw). */
export function infoRequestOf(e: GameEvent): InfoRequest | null {
  if (e.type !== 'missionInfo') return null;
  return { mission: e.mission, text: e.text, images: [missionImage(e.bg), missionImage(e.overlay)] };
}

/** Модуль миссий набора — настоящий (заглушка окон не даёт и целей не знает). */
export const missionsReal = (m: Pick<ModuleSet, 'missions'> | null | undefined): boolean => !!m && m.missions.impl !== 'stub';

/** Кнопка целей провинции доступна (FUN_0820f1f0: Prophecy и у списка есть миссия со слотом 16 = 1). */
export function objectivesEnabled(s: GameState, m: Pick<ModuleSet, 'missions'> | null | undefined, prov: number): boolean {
  return missionsReal(m) && s.save.game.scenarioId === 0 && objectivesButton(s, prov); // число: scenarioId 0 — Prophecy
}

/** Данные окна целей (null — у провинции нет миссии: оригинал печатает «No available mission on this province.»). */
export function objectivesOf(s: GameState, prov: number): ObjectivesData | null {
  const o = objectives(s, prov);
  return o ? { name: o.name, items: o.items } : null;
}

const objCtx = (res: Resources, b: ButtonsState): PanelCtx =>
  ({ state: null as unknown as GameState, province: 0, tribe: 0, res, values: STUB_VALUES, ui: { ...panelUiIdle(), focus: b.focus, down: pressedOf(b) } });

/** Окна миссий партии: очередь окон-свитков, открытое окно, окно целей. */
export class MissionWindows {
  queue: (InfoRequest | VideoRequest)[] = [];
  /** Этап 61: ставить ролики миссий в очередь — только те, что есть (страница с роликами; тесты и лаборатория — null). */
  videos: ((name: string) => boolean) | null = null;
  info: MissionInfoWin | null = null;
  objectives: ObjectivesData | null = null;
  private buttons: ButtonsState = buttonsIdle();
  busy = false;
  /** Сколько записей журнала уже просмотрено. */
  private seen = 0;

  /** Этап 40: нажатая кнопка окна (в фокусе и взведена) — для звука нажатия (cVOAButton::Press: кнопкам окна брифинга
   *  cVOMissionInfo и окна целей cVOMissionObjective задан сервер и сэмпл — SetSoundSrv / SetSample 📖). */
  get pressedButton(): string | null { return pressedOf(this.buttons); }

  /** Открыто ли модальное окно (или ждёт загрузки) — партия стоит. */
  get modal(): boolean { return !!(this.info || this.objectives || this.queue.length); }

  /** Новые события журнала → очередь окон. */
  scan(log: readonly unknown[]): void {
    for (; this.seen < log.length; this.seen++) {
      const r = infoRequestOf(log[this.seen] as GameEvent);
      if (r) this.queue.push(r);
      const v = this.videos ? videoCueOf(log[this.seen] as GameEvent) : null;
      if (v && this.videos?.(v.name)) insertVideo(this.queue, v, this.info || this.busy ? 1 : 0); // открытое/грузящееся окно — голова очереди
    }
  }

  /** Этап 61: ролик в голове очереди (окно не открыто и не грузится) — его играет страница; null — нет. */
  get video(): string | null {
    const q = this.queue[0];
    return !this.info && !this.busy && isVideoRequest(q) ? q.video : null;
  }
  /** Этап 61: ролик доигран / пропущен / не найден — дальше по очереди. */
  videoDone(): void { if (this.video !== null) this.queue.shift(); }

  /** Сбросить (новая партия, выход в меню). `seen` — с какой записи журнала смотреть дальше. */
  reset(seen: number): void { this.queue = []; this.info = null; this.objectives = null; this.buttons = buttonsIdle(); this.seen = seen; }

  /** Окно не открыто, а в очереди есть — загрузить файлы и открыть (асинхронно; до загрузки партия стоит). */
  async openNext(res: Resources): Promise<void> {
    if (this.info || this.busy || !this.queue.length || isVideoRequest(this.queue[0])) return;
    this.busy = true;
    try {
      const r = this.queue[0] as InfoRequest;
      await res.load([LOCALE_SDB]);
      await res.load(missionInfoFiles(res, r.text, r.images));
      this.info = { ...r, layout: missionInfoLayout(res, r.text), scroll: scrollStart(), pressed: null };
      this.buttons = buttonsIdle();
    } finally { this.busy = false; }
  }

  /** Окно целей по провинции (данные — один раз при открытии). */
  async openObjectives(res: Resources, s: GameState, prov: number): Promise<void> {
    const d = objectivesOf(s, prov);
    if (!d) return;
    await res.load([LOCALE_SDB, ...objectivesFiles()]);
    this.objectives = d;
    this.buttons = buttonsIdle();
  }

  /** Кадр: свиток открытого окна (cScrollTextVO::vslot2). */
  tick(dtUs: number, periodUs: number): void {
    if (this.info) this.info = { ...this.info, scroll: scrollTick(this.info.scroll, dtUs, periodUs, this.info.layout.scrollEnd) };
  }

  regions(res: Resources): Region[] {
    if (this.info) return this.info.layout.buttons.map(b => ({ id: b.id, rect: b.rect, hotkey: b.hotkey, hotkeyQualifier: b.hotkeyQualifier }));
    if (this.objectives) return panelRegions(objectivesPanel(this.objectives), objCtx(res, this.buttons));
    return [];
  }

  /** Ввод модального окна; `pointer` — курсор экрана. Возвращает закрытое окно миссии (Ok) или null. */
  input(e: InputEvent, pointer: { x: number; y: number }, res: Resources): InfoRequest | null {
    const regs = this.regions(res);
    this.buttons = buttonsFrame(this.buttons, pointer.x, pointer.y, regs);
    const r = buttonsInput(this.buttons, e, regs);
    this.buttons = r.state;
    let closed: InfoRequest | null = null;
    for (const id of r.fired) {
      if (this.info) {
        if (id === 'ok') { closed = (this.queue.shift() as InfoRequest | undefined) ?? null; this.info = null; this.buttons = buttonsIdle(); }
        else if (id === 'pause') this.info = { ...this.info, scroll: scrollPause(this.info.scroll) };
        else if (id === 'replay') this.info = { ...this.info, scroll: scrollReplay(this.info.scroll) };
      } else if (this.objectives && id === 'mobj-close') { this.objectives = null; this.buttons = buttonsIdle(); }
    }
    if (this.info) this.info = { ...this.info, pressed: pressedOf(this.buttons) };
    return closed;
  }

  /** Окно-свиток — весь экран (true — нарисовано, провинцию/Realm не рисовать). */
  paintFull(f: Frame, res: Resources): boolean {
    if (!this.info) return false;
    paintMissionInfo(f, res, this.info);
    return true;
  }

  /** Окно целей — поверх провинции. */
  paintOver(f: Frame, res: Resources): void {
    if (this.objectives) paintPanel(f, objectivesPanel(this.objectives), objCtx(res, this.buttons));
  }
}
