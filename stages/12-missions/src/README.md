# Съёмка миссий с эталона (этап 12, кусок Б)

Эталон — этап 0 (`stages/0-oracle/out/`), каждая задача — свой живой сеанс под его блокировкой. Записи —
`~/workspace/theocracy/work/12-missions/scenarios/<id>/`, срезы — `out/records/`, манифест — `out/manifest-scenarios.sha256`.

```
stages/12-missions/src/run-tasks.sh                 # все задачи по порядку (start — первой: его t01.tsg — «до» прочих), затем манифест
stages/12-missions/src/run-tasks.sh m3-scroll conds # выборочно; журнал — work/12-missions/_sessions/<задача>.log
python3 -I stages/12-missions/src/analyze.py        # срезы out/records/*.json из записей
python3 -I stages/12-missions/src/mission_oracle.py list
```

- `mission_oracle.py` — задачи (сценарии С1–С11 `out/scenarios.md`); `mlib.py` — сеанс, чтение памяти (обработчик миссий, ГСЧ,
  Realm; копия `alib.py` этапа 11 + своё); `edit-tsg.ts`/`peek-tsg.ts` — правка/чтение `.tsg` кодеком порта (`node --import ./register.mjs`).
- Длительность: start ~2 мин, m3-scroll ~3, m11-m9 ~3, conds ~2, m1-* ~1, enter-23 ~2, spain-early ~4, spain-win ~15 (+8 мин
  попыток сохранения на экране победы), defeat-aztec ~1; кусок Б2: enter-19-win ~2, enter-23-win ~2, enter-11-fail ~3, m3-win ~3,
  defeat-spain ~1, after-win ~2.
- Б2: «до» чистого входа — `work/10-realm/scenarios/e0-attack-31/army.tsg` (этап 10, только читаем); отряд в другой город —
  `teleport_js`; исход — `outcome()` (покадровая трасса `frames.jsonl`: поля миссии, число окон, флаги боя провинции).
- Ввод не вполне детерминирован (паузы, перелёт суток при остановке времени), поэтому вехи помечены фактической датой; данные
  обработчика и ГСЧ — в `mh.jsonl`.
