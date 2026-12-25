// Таблица модулей порта — единственное место правил слоёв и импортов (корневой CLAUDE.md, «Слои и швы»).
// Проверяет tests/boundaries.test.ts. Новый этап добавляет сюда строку своего модуля (каталог, слой, от кого зависит).
//
// Слои: sim — симуляция (состояние + команды → состояние; не знает экрана, браузера); view — вид (состояние → кадр;
// не знает правил); input — ввод (мышь/клавиши → команды); platform — файлы, время, звук, хранилище (не знает игры);
// app — сборка целого (лаборатория, страница игры): может всё.
//
// Правила (tests/boundaries.test.ts):
// 1. Каждый файл src/ принадлежит ровно одному модулю (по самому длинному совпавшему каталогу).
// 2. Модуль импортирует только себя и модули из своего `deps` (сосед-симуляция соседа не видит — только через core).
// 3. Слои: sim → только sim-ядро (core); view/input → core (типы, состояние), не модули симуляции аспектов;
//    platform → никого из игры; app → любой.
// 4. `@loaders` (загрузчики этапа 2, чистый код) — только модулям с `loaders: true`; `@loaders/node/*` — никому.
// 5. node:* и пакеты node — только в каталогах `node/` (тесты и скрипты вне src/ не проверяются).

export type Layer = 'sim' | 'view' | 'input' | 'platform' | 'app';

export interface ModuleRule {
  name: string;
  /** Каталог от корня port/. */
  dir: string;
  layer: Layer;
  /** Модули, которые можно импортировать (кроме себя). */
  deps: string[];
  /** Можно ли импортировать загрузчики форматов этапа 2. */
  loaders?: boolean;
  /** Этап-владелец. */
  stage: string;
}

export const MODULES: ModuleRule[] = [
  { name: 'core', dir: 'src/core', layer: 'sim', deps: [], loaders: true, stage: '5-core' },
  { name: 'platform', dir: 'src/platform', layer: 'platform', deps: [], stage: '5-core' },
  { name: 'lab', dir: 'src/lab', layer: 'app', deps: ['*'], loaders: true, stage: '5-core' },
  /** Каталог состояний, собранных кодом (port/states/built): правки полей стартового состояния — только ядро. */
  { name: 'states', dir: 'states', layer: 'sim', deps: ['core'], stage: '5-core' },
  // Заявленные модули: этап создаёт каталог и реализует шов ядра (src/core/seams.ts; stages/5-core/out/seams.md).
  // Модули симуляции — только core; вид и ввод — core (типы, состояние, команды), не модули аспектов.
  { name: 'economy', dir: 'src/economy', layer: 'sim', deps: ['core'], stage: '7-economy' },
  { name: 'combat', dir: 'src/combat', layer: 'sim', deps: ['core'], stage: '8-combat' },
  { name: 'magic', dir: 'src/magic', layer: 'sim', deps: ['core'], stage: '9-magic' },
  { name: 'realm', dir: 'src/realm', layer: 'sim', deps: ['core'], stage: '10-realm' },
  { name: 'ai', dir: 'src/ai', layer: 'sim', deps: ['core'], stage: '11-ai' },
  /** Тактический ИИ боя (cBattleAI, этап 17): отдельный модуль — собирается с ИИ державы в реестре (withTactics). */
  { name: 'ai-tactics', dir: 'src/ai/tactics', layer: 'sim', deps: ['core'], stage: '17-ai-tactics' },
  { name: 'missions', dir: 'src/missions', layer: 'sim', deps: ['core'], stage: '12-missions' },
  { name: 'view', dir: 'src/view', layer: 'view', deps: ['core'], loaders: true, stage: '6-shell' },
  { name: 'input', dir: 'src/input', layer: 'input', deps: ['core'], stage: '6-shell' },
  /** Приложение (страница игры): автомат экранов, игровой цикл; собирает ядро, вид, ввод, платформу. */
  { name: 'app', dir: 'src/app', layer: 'app', deps: ['*'], loaders: true, stage: '6-shell' },
  /** Панели и окна (этап 14): каркас и панели — слой «вид» (знает core и вид оболочки); ввод и виды лаборатории панелей —
   *  приложение. Отдельные строки — чтобы пометки-вопросы кода попадали в допущения этапа 14 (scripts/gen-assumptions.ts); порог
   *  покрытия и сторож чисел — по родительским каталогам src/view, src/app (vitest.config.ts, balance-constants). */
  { name: 'panels', dir: 'src/view/panels', layer: 'view', deps: ['core', 'view'], loaders: true, stage: '14-panels' },
  { name: 'app-panels', dir: 'src/app/panels', layer: 'app', deps: ['*'], loaders: true, stage: '14-panels' },
  /** Окна миссий (этап 12): брифинг/итог (cVOMissionInfo), цели (cVOMissionObjective) — вид на каркасе этапа 14; подключение
   *  событий модуля миссий и виды лаборатории — приложение. Отдельные строки — для допущений этапа 12. */
  { name: 'mission-views', dir: 'src/view/missions', layer: 'view', deps: ['core', 'view', 'panels'], loaders: true, stage: '12-missions' },
  { name: 'help-view', dir: 'src/view/help', layer: 'view', deps: ['core', 'view', 'panels'], loaders: true, stage: '96-help-screen' }, // этап 96: экран справки
  { name: 'tutorial-view', dir: 'src/view/tutorial', layer: 'view', deps: ['core', 'view'], loaders: true, stage: '97-tutorial' }, // этап 97: экран выбора урока, субтитры
  { name: 'app-missions', dir: 'src/app/missions', layer: 'app', deps: ['*'], loaders: true, stage: '12-missions' },
  /** Звук (этап 21): события такта, кадр вида и интерфейс → звуки (шов SoundModule); WebAudio — в platform. Слой «вид»: знает
   *  core, не правила. Сторож чисел и порог покрытия — как у модулей симуляции (balance-constants, vitest.config.ts). */
  { name: 'sound', dir: 'src/sound', layer: 'view', deps: ['core'], loaders: true, stage: '21-sound' },
];

/** Корневые файлы src/ (точки входа страниц) — слой app. */
export const ROOT_MODULE: ModuleRule = { name: 'root', dir: 'src', layer: 'app', deps: ['*'], loaders: true, stage: '5-core' };

/** Что слой вправе импортировать (по слою цели); app → всё. */
export const LAYER_MAY_IMPORT: Record<Layer, Layer[] | '*'> = {
  sim: ['sim'],
  view: ['sim'], // только core — см. правило 3, проверяется отдельно
  input: ['sim'], // только core
  platform: [],
  app: '*',
};
