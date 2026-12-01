# Этап 39 — сценарии против эталона

Подробно (что сверено, чем, результат, объяснение расхождений):
- [`scenarios-a.md`](scenarios-a.md) — вход (9, 10, 11); записи `work/39-province-enter/a/`, манифест [`manifest-oracle-a.sha256`](manifest-oracle-a.sha256);
- [`scenarios-b.md`](scenarios-b.md) — владелец, снятие с работы, «зажат ли» (15, 13, 14); записи `b39-*`, манифест [`manifest-oracle-b.sha256`](manifest-oracle-b.sha256);
- [`scenarios-c.md`](scenarios-c.md) — выход и Escape (12, 16); записи `work/39-province-enter/c/`, манифест [`manifest-oracle-c.sha256`](manifest-oracle-c.sha256).

Мутации (правка → тест → откат проверен): [`mutations-a.md`](mutations-a.md), [`mutations-b.md`](mutations-b.md), [`mutations-c.md`](mutations-c.md).
Разборы по коду оригинала: [`feedback-a.md`](feedback-a.md), [`feedback-b.md`](feedback-b.md), [`feedback-c.md`](feedback-c.md).

## Сводка
| Критерий | Запись эталона | Итог |
|---|---|---|
| 9 | place-s3-built R, place-s6-year R (этап 7); a/s3, a/s6 (трасса) | 112 из 112; 98 из 98 |
| 10 | e37-school save00; a/school | 20 из 20 у школы при числе кадров эталона |
| 11 | b36-march-reenter, b36-inside-reenter | 110 из 110 |
| 12 | c/slave, c/mitem, c/hut, c/hut-wait, c/walk, c/move | рабы 63 из 63; предмет подобран; 8 из 8 в хижине; шедшие 111 из 112 (носильщик 976 — ход этапа 7) |
| 13 | b39-carrier, b39-plus3 | «+» ×3: 794, 834, 835 — те же; «−»: 834 у эталона, 835 у порта (порядок прихода, объяснено) |
| 14 | b39-boxed | зажатый стоит 30 с — так же |
| 15 | b39-owner-tent | 21 из 21 построек, 110 из 110 людей |
| 16 | c/esc (правая кнопка и Escape в одном кадре) | 110 из 110 при выходе и после повторного входа |
