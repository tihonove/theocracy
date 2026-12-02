// Этап 50, п. 12 — «труба» команд провинции DAT_08645360 (stages/50-province-enter-2/out/feedback-12.md) 📖, ✅ pipe12.
// Слой ввода/оболочки: какие команды игрока ждут кадра провинции и что с ними при выходе и следующем входе. Чистый код.
//
// У оригинала обработчики интерфейса провинции (кнопки панелей, мышь по карте, клавиши) кладут сообщение в трубу; исполняет
// его cProvince::Do FUN_081da420 в самом начале кадра (FUN_0817c150 — перелить, FUN_0817c030 — разобрать: 6…0x26 —
// FUN_081de5d0, 0x29…0x33 — FUN_081dfdb0), до людей, по порядку подачи. Кого назначить/вывести, выбирает обработчик в момент
// щелчка (номер человека — внутри сообщения), а приказы выделенным (0x12 «идти», 0x14 «стоп», 0x20 заклинание…) берут
// SelectedMen в момент исполнения. Escape (FUN_081e2330 → FUN_081e72f0: +0x40aad := 1) — мимо трубы и трубу не чистит:
// FUN_0817c680 («слить всё») зовёт только cNetGame — остаток исполняет первый Do следующего входа ✅ pipe12 B.
//
// Писатели трубы (stages/50-province-enter-2/src/pipe_writers.py) → команды порта:
//   cVOBldMIB::Notify 0x80e1f70 — «+» 0x1d / «−» 0x1c (assignMen); cVOBldPanel 0x80fab50 / cVOBldMen 0x80f64d0 — 8 + 0x1b + 0xf
//   («выйти всем» leaveBuilding, одному manLeave); cVOCommandPanel 0x80c76f0 / cVOSelectedMan(Men) 0x80c8c00, 0x80cfb10 —
//   0x13, 0x14, 0x16, 0x23, 0x24 (menOrder), 0x2c (leaveSquad); cVOManPanel → cProvince::vslot25/26 — 0x29 / 0x2a (menGroup);
//   cVOFormationPanel 0x80df470 — 0x2f, 0x31, 0x32 (formation); cVOSpellPanel 0x80d1c80 — 0x20 (cast); окно построений
//   FUN_08180230 и его клиенты — 0x2b (teamAdd), 0x2c (leaveSquad), 0x2d (teamPlace), 0x2e (teamLayout), 0x30 (teamCopy), 0x33
//   (teamAssemble); клавиши FUN_081e2120 / FUN_081e2330 — 6 (manSetStore), 0x25 (menKill), 0x2e + 0x33 (teamLayout,
//   teamAssemble); правая кнопка по карте FUN_081e0510 → cProvince::vslot27…31 — приказы (действие оболочки с `pipe`).
// Мимо трубы (сразу) 📖: постановка постройки (FUN_081e0510 case 5: FUN_0813bbf0 и vtable+0x30 прямо в обработчике), снос
//   (cVOBldPanel::Notify 0xc4 / 0x29a: vtable+0xf8 прямо), радио строя окна построений (teamSetGrid) и «своя» сетка
//   (teamGridCustom) — прямой записью (combat/team.ts), окно Province Info (FUN_0807b7e0 — писателей трубы нет), панели
//   построек со своими кнопками (школа, пирамида, дворец — в трубу не пишут), окно выхода (provinceEscape / provinceEmulate).
// Выделение: у оригинала — тоже сообщения трубы (cProvince::vslot14/15/18, FUN_081e1aa0 0xe, FUN_081d0e20 7…), у порта — состояние
//   оболочки сразу, команда ядра manSelect (флаг 0x80) — сразу. Результат тот же: до начала следующего кадра состояние партии не
//   меняется, кого выделит рамка/щелчок при исполнении — тех же, кого при щелчке; разница — только в пачке «выделить + Escape»
//   (у оригинала выделение всплывёт при следующем входе) ❓ не снималось — assumptions.md.

import type { Command } from '../core/index.ts';

/** Команды кнопок панелей и клавиш провинции, которые у оригинала идут трубой (тип команды панели — до перевода
 *  economy-panels.ts / magic-orders.ts). Приказы правой кнопкой помечает сама оболочка (`pipe` действия). */
export const PIPE_COMMANDS: ReadonlySet<string> = new Set([
  'assignMen', 'leaveBuilding', 'manLeave', 'menOrder', 'menGroup', 'formation', 'cast', 'leaveSquad',
  'teamAdd', 'teamPlace', 'teamLayout', 'teamCopy', 'teamAssemble', 'manSetStore', 'menKill',
]);

/** Приказы выделенным: сообщение несёт только цель, людей берёт SelectedMen при исполнении (FUN_081c0fb0 0x12, FUN_081c0d60
 *  0x1a, 0x1e, 0x1f, 0x14 — vslot27…31; патруль 0x18 FUN_081c3910; 0x13/0x14/0x16/0x23/0x24 — FUN_081c5f50…; 0x20 FUN_081c21d0;
 *  0x29/0x2a FUN_081c4f40/FUN_081c5500; 6 FUN_081bf900 — «нет выделенных — ничего»; 0x25 FUN_081c2ac0). */
export const BY_SELECTION: ReadonlySet<string> = new Set([
  'manMove', 'manToBuilding', 'manAttack', 'manPickUp', 'manPatrol', 'manStop', 'manGuard', 'cast',
  'menOrder', 'menGroup', 'manSetStore', 'menKill',
]);

/** Команда (тип команды панели) идёт трубой. */
export const piped = (c: Command, rightClick: boolean): boolean => rightClick || PIPE_COMMANDS.has(c.type);

/** Остаток трубы при входе в провинцию `province` (труба наполнялась в `from`). Выход (cProvince::vslot2 → FUN_081c0af0)
 *  очищает SelectedMen, при входе выделения нет — приказы выделенным исполнятся впустую (✅ c/esc этапа 39: «идти» из пачки с
 *  Escape следа не оставил), остальные (номер человека в сообщении) — как есть (✅ pipe12 B: «+» исполнен в первом кадре).
 *  Вход в другую провинцию — остаток отброшен ❓ (у оригинала его разберёт Do новой провинции с глобальными номерами — не
 *  снималось; команды порта адресованы своей провинции, а она уже в эмуляции). */
export function pipeOnEnter(pipe: readonly Command[], from: number | null, province: number): Command[] {
  if (from !== province) return [];
  return pipe.filter(c => !BY_SELECTION.has(c.type));
}
