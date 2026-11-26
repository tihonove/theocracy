# Этап 27 — что можно запустить и посмотреть

## Заклинание против записи эталона кадр в кадр (лаборатория, критерий 4)
Всё — из `port/`: `npm run dev` (у человека — окно tmux `play`, порт **5180**). Лаборатория `/`, вид `magic-exact`.
Записи эталона — только с дев-сервера (он раздаёт `work/`); статическая сборка их не видит — вид так и пишет «записи нет».

Адрес сцены (порт сам ведёт её от Load `start.tsg` эталона; один шаг лаборатории = один кадр провинции; людей консоли и
приказы эталона вид отдаёт сам в те же кадры — в адресе они появляются как `cmd=<такт>@cast:…`, `manSelect`):
```
http://localhost:5180/?view=magic-exact&state=magic/sun1&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original&game=pause&cmd=enterProvince:province=25&t=0
```
Сцены: `magic/sun1` … `magic/sun6` (что в каждой — `scenarios.md`). Сразу к кадру — `t=<кадр>` (сверка всё равно с кадра 1).
Удобные кадры: sun1 `t=335` (Sun1 бьёт всадника и соседей), sun2 `t=200` (огни вокруг жреца), sun3 `t=400` (Daemon Ball
летит), sun4 `t=400` (ATT +25 мечнику), sun5 `t=410` (вспышка, ослепление), sun6 `t=410` (Ring of Flame).
Природа и Душа (`magic/nature1` … `magic/nature6`, `magic/soul1` … `magic/soul6`): nature1 `t=300` (глаз бродит), nature2
`t=250` (Ring of Love, мечник рубит жреца — лечение), nature3 `t=450` (корни бьют всадников), nature4 `t=470` (всадник №327 стал
ламой племени 0), nature5 `t=520` (лечение мечника, которого рубит всадник), nature6 `t=300` (12 ягуаров), soul1 `t=330`
(Daemon of Blood), soul2 `t=300` (лучники по жрецу под Protecting Veil), soul4 `t=500` (ATT/DEF +10 мечнику), soul5 `t=175`
(жрец перенесён), soul6 `t=470` (2 мечника перешли в племя 0).
Луна и Звёзды (`magic/moon1` … `magic/moon6`, `magic/stars1` … `magic/stars6`; вторые сцены `magic/moon2b`, `magic/moon5b`,
`magic/moon6b`, `magic/stars5b`): moon1 `t=380` (Moon1 охраны бьёт всадников и соседей), moon2 `t=400` (мечники бьют жреца
под щитом по 4), moon2b `t=680` (после снятия щита meleeRes 20 — урон 17), moon3 `t=470` (White Wind), moon4 `t=500` (DEF +20
мечнику), moon5 `t=400` (мечник невидим), moon5b `t=600` (всадник переключился на мечника, когда тот стал видим), moon6
`t=460` (8 каменных воинов), moon6b `t=3000` (воины гибнут на конце), stars1 `t=330` (звезда 0 бьёт), stars2 `t=290` (искры бьют
мечников), stars3 `t=470` (вихрь бродит), stars4 `t=500` (всаднику DEF/ATT −10), stars5b `t=500` (2 всадника оглушены),
stars6 `t=500` (5 теней, угасание, лечение от удара).

Что видно:
- слева — кадр провинции (вид `combat`), расходящиеся люди помечены (красная рамка — порт, жёлтая — эталон);
- справа — кадр порта, «совпадает / расходится», ГСЧ порта и эталона, первый расходящийся кадр (вид `battle-exact` этапа 26) и
  **заклинания ufoList** порта и эталона текущего кадра (номер, фаза, кадр фазы, урон, отмена, жрец, цель, пиксель цели,
  позиция, цена) — «совпадают / расходятся»; ввод эталона (кадр → команда) и кадры людей консоли.

Срез для лаборатории (после каждой пересъёмки сцены):
`cd stages/27-verify-magic/src && node --import ./register.mjs lab-slice.ts [<сцена> …]` → `work/27-verify-magic/lab/<сцена>.json`,
описания `port/states/battles/magic-<сцена>.json`, манифест `out/manifest-lab.sha256`.

## Проверки
- Строгая сверка: `cd port && npx vitest run tests/magic-exact.test.ts --silent=false` — по сцене строка «ГСЧ / люди /
  заклинания / мана / сервер осмотра до кадра …» и первое расхождение.
- Лаборатория: `npx vitest run tests/magic-exact-lab.test.ts` (синтетика без work/ + сцены из work/, если есть).
- Юнит: `npx vitest run tests/magic-sun.test.ts` (в т. ч. позиция Sun4 за отрядом), `tests/combat-*.test.ts` (выделенный колдун).

## Пересъёмка (эталон, под его блокировкой — `out/run` берёт её сам)
```
python3 -I stages/27-verify-magic/src/magic_oracle.py list
python3 -I stages/27-verify-magic/src/magic_oracle.py run sun1 sun2 sun3 sun4 sun5 sun6    # ~1,5 мин на сцену
python3 -I stages/27-verify-magic/src/magic_oracle.py slice       # → out/records/magic-exact.json (в git)
python3 -I stages/27-verify-magic/src/magic_oracle.py manifest    # → out/manifest-magic.sha256
```
Как добавить сцену следующей школы — `src/README.md`.
