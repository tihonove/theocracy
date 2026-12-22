// Этап 72 (замечание 42, скорость; stages/72-perf/STAGE.md, критерии 4 и 5): состояния каталога «тысячи юнитов в бою»
// (states/built/perf-72.ts: 500 / 1000 / 2000 людей в 25 и враги — собраны кодом, без файлов человека; perf72-calm-* — без врагов) и неизменность поведения:
// журнал хэшей (состояние — JSON с живыми полями и байты .tsg; кадр вида) после входа и кадров провинции, и после суток Realm,
// равен снятому ДО правок ускорения (tests/data/perf72-before.json, stages/72-perf/src/states-hashes.ts; база — port/src main 7877d1e0). Значения не обновлять:
// расхождение — правка изменила поведение.
// Исключение — этап 73 (stages/73-slaves-attack/out/research.md §14): province/perf72-crowd-* пересняты после намеренной правки
// поведения в бою (постройки и люди экономики — после шага 4 кадра, как cProvince::Do); calm и realm — прежние.
// Порядок кадра изменён коммитом 31f4f786, хэши пересняты коммитом 484548c6 (states-hashes.ts этапа 72); согласовано менеджером
// спринта 2026-12-18. Записи эталона и сценарии других этапов при этом не обновлялись (полный check 10494 зелёных).
// Этап 76 (замечание 45; stages/76-pyramid-priest/out/research.md §10): жрецы — работники cWorker, у них в памяти место работы
// (workBuilding = 0 при чтении .tsg и создании; в файл не пишется). Поэтому изменилась только JSON-половина хэша состояния
// во всех 48 точках; байты .tsg и кадры — те же, и JSON без поля workBuilding у жрецов совпал с деревом до правки
// (14571425^) во всех точках — ход игры не изменился. Пересняты 2026-12-19 тем же скриптом (states-hashes.ts before).
// Этап 77 (замечание 47, звено 3; stages/77-commanders-stuck/out/research.md): province/perf72-crowd-500, точки 80 и 120 —
// намеренная правка поведения в сторону оригинала: проверка «застрял» сразу после WalkToTarget без проверки status (frame.ts,
// 📖 0x80a19be, ✅ запись эталона oracle/one кадр 165) — в бою толпы одиночка, сдавшийся в WalkToTarget (status 1), уходит в
// охрану в том же кадре. Проверено: на дереве с откатом только этой строки frame.ts все perf72-crowd-* совпадают с прежней записью;
// остальные 13 записей при пересъёмке не изменились (кадр вида — тот же). Переснято 2026-12-19 (этап 77) states-hashes.ts before.
// Этап 77 (ord144, stages/77-commanders-stuck/out/research.md «blockWait / обход (ord144)»): «в лесу» +0xe8 и hideTime людям,
// поставленным на карту при входе (combat/enter.ts appearForest, как cProvince::Appear 0x81d1a80 📖; ✅ запись эталона at137-1 —
// радиус осмотра охраны в лесу 9, цены шага 18 по кадрам = эталону). Все 6 записей province/perf72-* изменились в JSON-половине
// (живые поля inForest/hideTime стоящих в лесу) во всех точках; байты .tsg и кадр вида те же у calm-* и crowd-500/1000 во всех
// точках, у crowd-2000 с точки 40 меняются байты .tsg (в бою 2000 людей охрана в лесу смотрит радиусом 3·обзор·40 % — иной ход
// боя), кадр вида тот же. Остальные записи не изменились. Переснято 2026-12-19 (этап 77) states-hashes.ts before.
// Этап 87 (Б, stages/87-commanders-battle/out/research-b.md): cProvince::Appear и при выходе из постройки (vslot36 📖, ✅ запись
// эталона hut — +0xe8 в кадре выхода = клетке у 31 из 31). province/perf72-calm-500/1000/2000 — только JSON-половина во всех 4
// точках: раб 1656, вышедший при входе из постройки на лесную клетку (161, 322), теперь «в лесу» 1 и hideTime 1 (было 0 и 0);
// байты .tsg и кадр вида те же; crowd-* и realm — без изменений. Заменены значения трёх записей calm-* полученными (2026-12-21).
// Этап 88 (замечание 57; stages/88-enemy-tactics/out/research-oracle.md): province/perf72-crowd-500/1000/2000, точки 40, 80 и 120 —
// две правки в сторону оригинала. ccee5b5b («запрос пути в очереди» — связь в списке сервера, 0x80a0ae0, ✅ запись p0 @1524):
// crowd-1000 — у одного человека к кадру 40 другой запрос пути и направление, дальше иной ход боя (JSON, .tsg с точки 40, кадр
// вида с 80); crowd-500 — JSON в точке 120; crowd-2000 — без изменений. 05547754 (запрос, ждущий волны, пойдёт из текущей клетки, 0x81d20c0, ✅ h35 @916): у всех трёх
// только JSON — живые поля rsFromX/rsFromY у 2–6 идущих; .tsg и кадр те же. Прочие правки этапа записей не меняют; calm-* и
// realm — прежние. Переснято 2026-12-22 states-hashes.ts before.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { menOf } from '../src/core/index.ts';
import { ORIGIN_TITLE } from '../src/lab/catalog.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { PERF72_CALM_STATES, PERF72_PROVINCE, PERF72_SIZES, PERF72_STATES } from '../states/built/perf-72.ts';
import { cat, PROVINCE_IDS, provinceJournal, REALM_IDS, realmJournal, src } from './lib/perf72.ts';

const BEFORE = JSON.parse(readFileSync(new URL('./data/perf72-before.json', import.meta.url), 'utf8')) as Record<string, string[]>;
const SIZES_MIN = 3; // число: критерий 5 — не меньше 3 размеров

describe('этап 72: состояния perf72-crowd-* (тысячи юнитов в бою)', () => {
  it('не меньше трёх размеров, в каталоге, «собрано кодом», с описанием и пометками', () => {
    expect(PERF72_STATES.length).toBeGreaterThanOrEqual(SIZES_MIN);
    for (const b of [...PERF72_STATES, ...PERF72_CALM_STATES]) {
      expect(BUILT_STATES).toContain(b);
      expect(ORIGIN_TITLE[cat.find(x => x.id === `built/${b.id}`)!.origin]).toBe('собрано кодом');
      expect(b.description).toMatch(/📖|✅|❓/);
    }
  });
  it('людей игрока в 25 — по размеру, враги племени 1 есть', async () => {
    for (const [i, b] of PERF72_STATES.entries()) {
      const s = await cat.find(x => x.id === `built/${b.id}`)!.load(src);
      const p = s.save.game.realm.provinces.items[PERF72_PROVINCE];
      expect(menOf(p.men[0]).length, b.id).toBe(PERF72_SIZES[i].men);
      expect(menOf(p.men[1]).length, b.id).toBe(PERF72_SIZES[i].foes);
      expect(p.buildings.some(x => x.assignedMen.some(n => n > 0)), b.id).toBe(true);
      const c = await cat.find(x => x.id === `built/${PERF72_CALM_STATES[i].id}`)!.load(src);
      const q = c.save.game.realm.provinces.items[PERF72_PROVINCE];
      expect(menOf(q.men[0]).length, PERF72_CALM_STATES[i].id).toBe(PERF72_SIZES[i].men);
      expect(menOf(q.men[1] ?? { groups: [], singles: [] }).length, PERF72_CALM_STATES[i].id).toBe(0);
    }
  }, 120_000);
});

describe('этап 72: поведение не изменилось (журнал хэшей = снятому до правок)', () => {
  for (const id of PROVINCE_IDS)
    it(`${id}: вход в 25 и кадры провинции — состояние и кадр`, async () => {
      expect(await provinceJournal(id)).toEqual(BEFORE[`province/${id}`]);
    }, 300_000);
  for (const id of REALM_IDS)
    it(`${id}: сутки Realm — состояние`, async () => {
      expect(await realmJournal(id)).toEqual(BEFORE[`realm/${id}`]);
    }, 300_000);
});
