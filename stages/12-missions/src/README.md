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
  попыток сохранения на экране победы), defeat-aztec ~1.
- Ввод не вполне детерминирован (паузы, перелёт суток при остановке времени), поэтому вехи помечены фактической датой; данные
  обработчика и ГСЧ — в `mh.jsonl`.
