# Как запустить (этап 104)

Из `port/`:
- `npx vitest run tests/save09-104.test.ts --maxWorkers=1` — обе сцены против эталона, сутки за сутками и всё сохранение в конце. Нужны
  записи в `~/workspace/theocracy/work/104-save09-divergence/`; без них сверка пропускается, остаётся проверка среза.
- `npx vitest run tests/save09-causes-104.test.ts` — по тесту на каждую причину.

Из `stages/104-save09-divergence/src/`:
- `python3 -I oracle104.py` — справка: снять сцены заново (эталон, под блокировкой), срезы и манифест;
- `node --no-warnings --import ./trace-register.mjs trace-port.ts human 535549` — журнал ГСЧ порта против эталона за сутки;
- `node --no-warnings --import ./register.mjs compare-save.ts human after все` — сохранение порта против эталона поле за полем.

**В игре.** Загрузить `~/workspace/theocracy/work/human-saves/` → `save09` на `/play.html` и пустить время: владельцы, мана и ИИ
идут как в оригинале. На вид разница мала: в логовах провинции 19 больше лам, у людей провинции 30 через сутки HP 142 вместо 132.
