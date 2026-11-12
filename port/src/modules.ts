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
  // Следующие этапы добавляют строки вида:
  // { name: 'economy', dir: 'src/economy', layer: 'sim', deps: ['core'], stage: '6-…' },
  // { name: 'view', dir: 'src/view', layer: 'view', deps: ['core'], loaders: true, stage: '…' },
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
