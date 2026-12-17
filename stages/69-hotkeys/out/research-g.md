# Клавиши g / u — группировка в отряд (замечание 36)

Пометки: ✅ эталон, 📖 код оригинала, ❓ предположение.

## Справка
`raw/installed/ReadME.txt`, раздел V. HOTKEYS: `g — group`, `u — ungroup`.

## Оригинал
- **Клавиши — у кнопок, не у обработчика карты.** Конструктор панели группы cVOSelectedMen `FUN_080cdb10` (cVOManPanel.c):
  кнопка GROUP (cVOTextedButton +0xa04, (0xd, 0x109), сообщение 6) и UNGROUP (+0xb88, то же место, сообщение 7);
  горячие клавиши — поле +0xbc кнопки: `*(param_1 + 0xac0) = 0x12` (g), `*(param_1 + 0xc44) = 0x20` (u); модификатор +0xc0 = 0 📖.
  UNGROUP панели одного человека (`FUN_080c7f40`, сообщение 8) — тоже 0x20 (было в порте и раньше).
- Обработчик клавиш карты провинции `FUN_081e2330`: в рабочей ветке case 0x12 / 0x20 нет; в отладочной (флаг `DAT_084c9124`)
  0x12 — наместник («Governor is installed…»), 0x20 — отладочное действие над клеткой; без флага не работают 📖.
- Кнопка срабатывает по клавише в `cVOAButton::Process` (libmvos 0x472f0, событие 8): код = +0xbc, модификатор = +0xc0,
  кнопка не заблокирована (+0xb5 = 0) → сообщение родителю, как щелчок 📖. Ввод идёт обходом дерева `cVObject::ProcessTree`
  — без проверки видимости 📖.
- Какая кнопка на панели (cVOManPanel::vslot2 0x80c18a0): `cProvince::vslot23` → `FUN_081c4930` (SelectedMen_CanFormSquad)
  — GROUP; иначе `vslot24` → `FUN_081c4bb0` — UNGROUP; иначе нет кнопки (и клавиши) 📖.
- **CanFormSquad 0x81c4930:** среди выделенных ровно один командир (каста с флагом DAT_084c7740); каждый другой — либо уже его
  подчинённый (cMan +0xc), либо его каста ему подвластна (`FUN_08099190`, CanLead); подчинённые чужого отряда годны, если
  каста подвластна; в отряде командира сейчас ≤ предела: погонщик лам (0x1e) — `LAMADRIVER_INFERIORS`, MoJaguar (0x1d) —
  `MOJAGUAR_INFERIORS`, прочие — 120 📖.
- **GROUP (команда 0x29, FUN_081c4f40):** каждый невыделенный-командир вступает (`AddInferior`: из старого отряда выходит,
  отряд полон — не вступает, предупреждение) 📖. **UNGROUP (0x2a, FUN_081c5500):** подчинённый уходит, у командира —
  все подчинённые 📖.
- Выделение: Add командира снимает его подчинённых (FUN_081c03f0) — поэтому при выделенном целиком отряде видна GROUP
  (командир + новые), а UNGROUP группы видна, только когда GROUP нельзя (например, два командира). Один командир — панель
  одного человека, её UNGROUP (u) распускает весь отряд 📖.

## Эталон
- Боковая панель после входа в провинцию скрыта, пробел её показывает ✅ (кадры `work/0-oracle/runs/34a-keys/province.png`,
  `k1-altf.png`).
- Запись g / u на эталоне (`src/g_oracle.py`: состояния g69-* → Load → 25 → 1, g при скрытой панели → пробел → 1, g → 2, u;
  подчинённые — из памяти игры, cMan +0xc) **не снята**: эталон был занят полным e2e и полным check другой сессии.
  Повторить: `cd port && node ../stages/69-hotkeys/src/g_saves.ts && cd .. && python3 -I stages/69-hotkeys/src/g_oracle.py`
  → `~/workspace/theocracy/work/69-hotkeys/oracle-g/<id>/result.json`. Действует ли g при скрытой панели — по коду
  оригинала да (📖, `assumptions-g.md`); порт исправлен (этап 69, пачка 1). Всё остальное — 📖 по коду.

## Порт: было → стало
- Было: кнопка GROUP/UNGROUP панели группы (`port/src/view/panels/province/men.ts`, `groupButton`) без `hotkey` — g и u
  на панели группы молчали. Условия (canFormSquad / canUngroup) и команда `menGroup` (combat/orders.ts, этап 8) — уже как
  в оригинале (CanFormSquad, AddInferior с пределом, FUN_081c5500).
- Стало: `hotkey: KEY_GROUP (0x12)` у GROUP, `KEY_UNGROUP (0x20)` у UNGROUP (`men.ts`). Модификатор — 0 (Shift/Alt/Ctrl + g
  кнопку не жмут; Alt + u — по-прежнему выбор рабов по касте, `app/keysel.ts`).
- Этап 69, пачка 1: клавиши кнопок **скрытой** боковой панели работают, как у оригинала (`app/panels/input.ts
  panelInputRegions` / `panelFired`, `assumptions-g.md`). До этого g после входа в провинцию (панель скрыта) молчала.
- Классика и веб-режим — одна цепочка (KeyboardEvent → eKeyCode по месту клавиши, этап 34): русская раскладка «п»/«г» = g/u.

## Проверки
- `port/tests/group-g.test.ts` — страница игры (AppSession, модули игры): состояния g69-* → Load → 25 → 1 / 2 → g / u.
- `port/tests/e2e/hotkeys-69-g-game.spec.ts` (`playwright.hk69.config.ts`) — /play.html, классика и веб.
- Состояния каталога `port/states/built/group-g.ts`: `g69-singles`, `g69-members`, `g69-limit`.
- Запись эталона: `stages/69-hotkeys/src/g_saves.ts` (сохранения состояний) и `g_oracle.py` → `work/69-hotkeys/oracle-g/`.
