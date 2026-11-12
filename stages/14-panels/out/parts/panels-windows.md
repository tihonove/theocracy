# Окна (кусок В) — перечень, источники, как дополнять

Код: вид — `port/src/view/panels/windows/` (`exit.ts` — cVOExit, cVOProvExit, cConfirmVO; `editrow.ts` — cVOEditRow;
`selbox.ts` — рамка выделения); ввод и состояние — `port/src/app/panels/windows.ts` (окна меню и провинции), `realm.ts`
(cVOExit — в стеке окон Realm), `cursors.ts` (указатель провинции); лаборатория — `port/src/app/panels/windows-lab.ts`;
подключение — `app/shell.ts` (`ShellState.windows`, `nameEdit`, `editPulse`, `provPointer`), `app/session.ts` (контекст,
рисование, предзагрузка указателей), `view/saveload/saveload.ts` (`SaveLoadView.paintName`), `view/province/screen.ts`
(`ProvinceScreen.over` — рамка выделения). Разбор кода — `src/notes/windows-*.md`.
Пометки: ✅ сверено с кадром эталона, 📖 по коду, ❓ своё/не сверено.

| Окно / элемент | Чем открывается (как в оригинале) | Закрывается / действия | Источник | Тест | Кадры эталона |
|---|---|---|---|---|---|
| **Выход Realm** (cVOExit) | кнопка Exit верхней полосы (0x53, 3; сообщение 0x458) / **Escape**; режим карты → 0; **timeLock** | Yes (Return) — timeUnlock + в главное меню (`quitGame`, действие оболочки); No (Escape) — timeUnlock | cRealmMenu::Notify 0x458, cVOExit 0x823acd0 (vslot1 0x823b250, Notify 0x823b400) | `windows-exit`, `realm-panels-frames` | ✅ 3 состояния (s3-built, s6-year, s2-days): quit, quit-closed, key-escape, realm-end — весь экран 100 % |
| **Выход провинции** (cVOProvExit) | **Escape** / кнопка `upper/map.raw` (0x53, 3; 0xbb) — **только если есть чужие** (hostilesPresent), иначе сразу Realm ✅; timeLock нет 📖 (провинция живёт ✅) | Escape-кнопка (Return) → cConfirmVO «бегство»; Emulate → cConfirmVO «эмуляция» (серая: Prophecy и люди племени 6 📖); Cancel (Escape) — закрыть | FUN_081e72f0, cVOProvExit::Notify 0x823c0d0, hostilesPresent FUN_081d7e40 | `windows-exit` | ✅ 2 состояния (новая партия, s3-built) + кнопка: provexit-escape, -hover, -confirm-escape, -button, -confirm-emulate — окна 100 % |
| **Подтверждение** (cConfirmVO) | из cVOProvExit — в (300, 315); из меню — MoveToCenter (267, 242) | Yes (Return): провинция — команда `provinceEscape` / `provinceEmulate` (заготовки модуля боя), закрыть оба окна; меню — закрыть (выхода из программы в браузере нет ❓); No (Escape) — закрыть подтверждение | cConfirmVO 0x823cda0 (Notify 0x823d4b0); меню cApplication.c:4213 | `windows-exit` | ✅ provexit-confirm-escape, -confirm-emulate (2 состояния); меню menu-exit — весь экран 100 % |
| **Выход из главного меню** | пункт Exit (id 7) | Yes / No / Escape — закрыть | то же | `windows-exit`, `app-shell` | ✅ menu-exit (1 состояние: меню одно) |
| **Строка ввода имени** (cVOEditRow) | окно имени сохранения (Save → слот): текст = дата, курсор в 0 | клавиши: ←/→, Home/End, BackSpace, Delete, Insert (вставка/замена), печатные (Raw2Char, Shift), Return = Ok; клик — курсор на ближайшую границу; предел 40; прокрутка (w − 11) | libmvos cVOEditRow (Key 0x51190, Paint 0x51750, ShowCursor 0x514f0, SetCursorPos 0x513b0, Raw2Char 0x50b40), cEditRow::Action 0x50900; FUN_0819d6e0 | `windows-editrow`, `saveload-view` | ✅ editrow-s3-built, editrow-s6-year — 24 кадра × 2 состояния, весь экран 100 % (яркость курсора — из кадра, в ряду 0…155) |
| **Рамка выделения** | протяжка левой кнопкой в провинции (любая сторона) | исчезает при отпускании | cProvince::Paint 0x81d93b0 (конец), FUN_081e76e0 (selRect) | `windows-cursors` | ✅ drag-new, drag-s3-built: drag-a/b/small/back, far-drag (ближний и дальний вид), released — множество пикселей SELECTBOX 100 % |
| **Указатели провинции** | по ситуации каждый кадр (FUN_081e76e0): move / move2 / lens / no / attack / spellcast / patrol | смена — анимация нажатия заново (SetPointer → Init) | FUN_081e76e0, FUN_0817e9d0; vslot18/19 cMan («может бить») | `windows-cursors` | ✅ move (кадры анимации нажатия 0…4) — 2 состояния, 100 %; особые — см. `scenarios-windows.md` |
| **Указатели Realm** | режимы карты Info / Storage (кусок Б) | — | FUN_081a7ec0, таблица 0x84c9d90 | `realm-panels-frames` | ✅ 3 состояния |

## Время
cVOExit — timeLock при открытии, timeUnlock любой кнопкой (📖, ✅ кадры: после No Realm на паузе, как до окна).
cVOProvExit и cConfirmVO — без запирания 📖 (провинция под окном живёт ✅ provexit-escape → provexit-hover).

## Как этапам 7–12 добавить действие
- `provinceEscape { tribe, province }` — бегство (Province_EmulatedEscape 0x81eb0f0, MissionList_FailAll) — модуль боя (этап 8);
  `provinceEmulate { tribe, province }` — эмуляция боя до конца (Province_EmulatedBattle 0x81eb450) — этап 8. Объявлены в
  `view/panels/windows/exit.ts` (слияние CommandMap). Без исполнителя — `unhandled`, провинция остаётся открытой.
- Часть hostilesPresent про миссии (провинция 0x2b с невыполненной миссией, MissionList_AnyKeepsBattle) и «Emulate серая, пока
  миссии не выполнены» — модулю миссий (этап 12): в сохранении ядра списка миссий провинции (+0x40aa4) нет.
- Тип цели заклинания жреца (cMan::vslot32 по номеру заклинания) — модуль магии (этап 9): `PointerCtx.spellTarget`.
