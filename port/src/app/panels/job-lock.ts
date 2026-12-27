// Замок работы окна наместника Province Info (этап 16, кусок В1). Чистый код. Источник 📖 (readable/theocracy.real):
//   cVOLittleSlider::vslot2 0x8083360 — событие sInput 4/2 (нажатие правой кнопки) в прямоугольнике ползунка (IsInFocus):
//     +0x10c ^= 1 (вид — бегунок cVOLittleDragBox +0x9c: Paint 0x8082d90 рисует Alfa, Process 0x8082b60 не берёт), окну
//     сообщение с параметром 0xffff;
//   cVOJobWindow::Notify 0x8084370, параметр 0xffff: FUN_080b9020(k) — Job.flag ^= 1 (+0x11); затем считает включённые
//     (Job.unk10) незапертые работы; если такая осталась ровно одна (j):
//       - k теперь заперта: окно помнит +0x94 = k, +0x98 = j и запирает j тоже (FUN_080b9020(j), +0x10c ползунка j ^= 1) —
//         одна незапертая работа двигаться не может (SetJobKeepSum требует двух);
//       - k теперь отперта (была заперта последней): отпереть ещё одну — +0x98, если она включена; иначе первую включённую
//         запертую (+0x98 := она; нет — ничего). Если +0x98 уже не заперта — +0x94 (если включена и заперта), иначе первую
//         включённую запертую (+0x94 := она).
//   Окно создаётся при открытии Province Info (локальный объект FUN_0807b7e0): +0x10c = 0 у всех, затем построитель (0x807c1a0…)
//   переключает вид каждой работы с Job.flag — запертая в сохранении показана запертой и не берётся ✅ эталон e105-sliders
//   (p6-open; этап 105 — раньше порт показывал её отпертой); +0x94 / +0x98 конструктор
//   не пишет ❓ (порт: 9 — «нет»). Выключение наместника (сообщение 0x802): FUN_08084130 снимает вид замков (+0x10c := 0), а
//   cJobHandler::UnlockAll — Job.flag (экономика, governorDisable).
// Команда jobLock (работы, которым переключить Job.flag) исполняет экономика (economy/commands.ts).

import type { Command, Job } from '../../core/index.ts';
import { jobSliderAt, type PanelCtx } from '../../view/panels/index.ts';

/** Вид замков и память окна работ (cVOJobWindow +0x94 / +0x98; 9 — нет). */
export interface JobLockUi { shown: number[]; last: number; auto: number }
export const JOB_NONE = 9; // число: работ 9 (0…8); «< 9» — проверка окна
/** Окно только что открыто: вид — по Job.flag работ провинции. */
export const jobLockIdle = (jobs: readonly Job[] = []): JobLockUi => ({ shown: jobs.filter(j => j.flag).map(j => j.type), last: JOB_NONE, auto: JOB_NONE });

const xor = (a: readonly number[], k: number): number[] => (a.includes(k) ? a.filter(x => x !== k) : [...a, k]);

/** cVOJobWindow::Notify (0xffff) по ползунку k: какие Job.flag переключить и новый вид/память окна. */
export function jobLockToggle(jobs: readonly Job[], k: number, ui: JobLockUi): { ui: JobLockUi; toggle: number[] } {
  const flag = new Map(jobs.map(j => [j.type, j.flag]));
  const enabled = (t: number) => !!jobs.find(j => j.type === t)?.unk10;
  const toggle = [k];
  flag.set(k, !flag.get(k));
  let shown = xor(ui.shown, k), { last, auto } = ui;
  const free = [...Array(JOB_NONE).keys()].filter(t => enabled(t) && !flag.get(t));
  if (free.length !== 1) return { ui: { shown, last, auto }, toggle };
  const lockedFirst = () => [...Array(JOB_NONE).keys()].find(t => enabled(t) && flag.get(t));
  let other: number | undefined;
  if (flag.get(k)) { last = k; auto = free[0]!; other = auto; }
  else {
    if (!(auto < JOB_NONE && enabled(auto))) auto = lockedFirst() ?? JOB_NONE;
    if (auto === JOB_NONE) return { ui: { shown, last, auto }, toggle };
    if (!flag.get(auto)) {
      if (!(last < JOB_NONE && enabled(last) && flag.get(last))) last = lockedFirst() ?? last; // не нашли — +0x94 прежнее
      other = last < JOB_NONE ? last : undefined; // ❓ прежнее +0x94 вне 0…8 — в оригинале мусор; порт — ничего
    } else other = auto;
  }
  if (other !== undefined) { toggle.push(other); shown = xor(shown, other); }
  return { ui: { shown, last, auto }, toggle };
}

/** Нажатие правой кнопки в Province Info: по ползунку — команда jobLock и новый вид; иначе null. */
export function jobLockAt(c: PanelCtx, ui: JobLockUi | null, x: number, y: number): { ui: JobLockUi; command: Command } | null {
  const k = jobSliderAt(c, x, y);
  const p = c.state.save.game.realm.provinces.items[c.province];
  if (k === null || !p) return null;
  const r = jobLockToggle(p.jobs, k, ui ?? jobLockIdle(p.jobs));
  return { ui: r.ui, command: { type: 'jobLock', tribe: c.tribe, province: c.province, jobs: r.toggle } };
}
