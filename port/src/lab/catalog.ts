// Каталог состояний (корневой CLAUDE.md, «Каталог состояний и лаборатория»): именованное состояние = имя, описание,
// происхождение и способ получить GameState. Происхождение:
//   init   — стартовое init.dat из файлов игры;
//   oracle — сохранение, снятое с эталона скриптом (описания port/states/oracle/*.json; сами .tsg — вне git, в work/);
//   human  — сохранение человека (файл .tsg, открытый в лаборатории; позже — каталог work/0-oracle/human/);
//   built  — собранное кодом из стартового (port/states/built/, в git).
// Чистый код (браузер и node): откуда байты — решает источник StateSource (дев-сервер / диск / память).

import { loadGame, type GameState } from '../core/index.ts';
import type { GameFiles } from '../platform/files.ts';
import { BUILT_STATES } from '../../states/built/index.ts';
import { buildEnv } from './build-env.ts';

export type Origin = 'init' | 'oracle' | 'human' | 'built';

export const ORIGIN_TITLE: Readonly<Record<Origin, string>> = {
  init: 'стартовое (init.dat)', oracle: 'сохранение эталона', human: 'сохранение человека', built: 'собрано кодом',
};

/** Файл состояния эталона: путь от каталога work/ основного репозитория + sha256. */
export interface WorkFile { file: string; sha256: string }

/** Описание состояния эталона — формат port/states/oracle/*.json (пишет stages/5-core/src/catalog.ts; не менять). */
export interface OracleDesc {
  name: string;
  description: string;
  origin: 'oracle';
  recreate: string;
  files: Record<string, WorkFile>;
  runs?: Record<string, unknown>;
  shown?: Record<string, unknown>;
  /** Записи эталона к состоянию (этап 26: покадровый срез боя `frames`) — тоже из work/, не варианты. */
  records?: Record<string, WorkFile>;
  /** Провинция боя (этап 26). */
  prov?: number;
}

/** Откуда берутся байты состояний. */
export interface StateSource {
  files: GameFiles;
  /** Файл из work/ со сверкой sha256; нет файла или не тот — null. */
  work(f: WorkFile): Promise<Uint8Array | null>;
  /** Сохранения человека, открытые в этой сессии: имя → байты. */
  human?(name: string): Uint8Array | null;
}

export interface CatalogEntry {
  /** Имя в адресе: `init`, `oracle/s3-built`, `built/stores-full`, `human/<файл>`, `battle/c2`. */
  id: string;
  title: string;
  description: string;
  origin: Origin;
  /** Происхождение подробно: путь, команда пересоздания, из чего собрано. */
  provenance: string;
  /** Варианты (файлы X/Y/Z/W у сохранений эталона); первый — по умолчанию. */
  variants: string[];
  /** Команда пересоздания (oracle). */
  recreate?: string;
  /** Файлы вне git, нужные состоянию (oracle). */
  work?: Record<string, WorkFile>;
  /** Записи эталона к состоянию (этап 26: `frames` — покадровый срез боя; port/states/battles/*.json). */
  records?: Record<string, WorkFile>;
  /** Провинция боя записи (этап 26). */
  prov?: number;
  load(src: StateSource, variant?: string): Promise<GameState>;
}

export const INIT_PATH = 'data/campaign/init.dat';
/** Ключ файла настроек в описании эталона (.gamesettings, Д-20). */
export const SETTINGS_KEY = 'gamesettings';
/** Вариант по умолчанию у сохранений эталона: X — сохранение самой игры в этот момент. */
export const ORACLE_DEFAULT = 'X';

export class StateUnavailable extends Error {}

export const initEntry: CatalogEntry = {
  id: 'init', title: 'старт Prophecy', origin: 'init', variants: [],
  description: 'Новая партия Prophecy: data/campaign/init.dat из файлов игры, без настроек.',
  provenance: `файлы игры: ${INIT_PATH}`,
  async load(src) { return loadGame(await src.files.read(INIT_PATH)); },
};

function builtEntry(b: (typeof BUILT_STATES)[number]): CatalogEntry {
  return {
    id: `built/${b.id}`, title: b.title, description: b.description, origin: 'built', variants: [],
    provenance: `код: port/states/built/index.ts («${b.id}») из init`,
    async load(src) { return b.build(await initEntry.load(src), await buildEnv(src.files)); },
  };
}

export function oracleVariants(d: OracleDesc): string[] {
  const v = Object.keys(d.files).filter(k => k !== SETTINGS_KEY);
  return v.includes(ORACLE_DEFAULT) ? [ORACLE_DEFAULT, ...v.filter(k => k !== ORACLE_DEFAULT)] : v;
}

export function oracleEntry(d: OracleDesc): CatalogEntry {
  const variants = oracleVariants(d);
  return {
    id: d.name, title: d.name.replace(/^oracle\//, ''), description: d.description, origin: 'oracle', variants,
    recreate: d.recreate, work: d.files, ...(d.records ? { records: d.records } : {}), ...(d.prov !== undefined ? { prov: d.prov } : {}),
    provenance: `эталон: work/${d.files[variants[0]]?.file ?? '?'}; пересоздать: ${d.recreate}`,
    async load(src, variant = variants[0]) {
      const f = d.files[variant];
      if (!f || variant === SETTINGS_KEY) throw new StateUnavailable(`${d.name}: нет варианта «${variant}» (есть: ${variants.join(', ')})`);
      const bytes = await src.work(f);
      if (!bytes) throw new StateUnavailable(`${d.name}: нет файла work/${f.file} (или sha256 не тот); пересоздать: ${d.recreate}`);
      const st = d.files[SETTINGS_KEY];
      const settings = st ? await src.work(st) : null;
      return loadGame(bytes, settings);
    },
  };
}

/** Сохранение человека: файл .tsg, открытый в лаборатории (живёт, пока жива сессия источника). */
export function humanEntry(name: string): CatalogEntry {
  return {
    id: `human/${name}`, title: name, origin: 'human', variants: [],
    description: `Сохранение человека «${name}», открытое в лаборатории.`,
    provenance: 'файл пользователя (sessionStorage вкладки)',
    async load(src) {
      const b = src.human?.(name);
      if (!b) throw new StateUnavailable(`human/${name}: файл не открыт в этой вкладке — откройте .tsg на главной лаборатории`);
      return loadGame(b);
    },
  };
}

/** Весь каталог: стартовое, эталон (по описаниям), собранные кодом, сохранения человека; бои эталона с покадровой записью
 *  (этап 26, port/states/battles/*.json — тот же формат описания + records) — после сохранений эталона. */
export function buildCatalog(oracle: readonly OracleDesc[], human: readonly string[] = [], battles: readonly OracleDesc[] = []): CatalogEntry[] {
  return [
    initEntry,
    ...[...oracle].sort((a, b) => a.name.localeCompare(b.name)).map(oracleEntry),
    ...[...battles].sort((a, b) => a.name.localeCompare(b.name)).map(oracleEntry),
    ...BUILT_STATES.map(builtEntry),
    ...human.map(humanEntry),
  ];
}

/** Имя состояния в адресе: `oracle/s3-built@Y` → id и вариант. */
export function splitStateRef(ref: string): { id: string; variant?: string } {
  const i = ref.lastIndexOf('@');
  return i < 0 ? { id: ref } : { id: ref.slice(0, i), variant: ref.slice(i + 1) || undefined };
}

export function findEntry(cat: readonly CatalogEntry[], ref: string): { entry: CatalogEntry; variant?: string } {
  const { id, variant } = splitStateRef(ref);
  const entry = cat.find(e => e.id === id);
  if (!entry) throw new StateUnavailable(`нет состояния «${id}» в каталоге`);
  if (variant !== undefined && !entry.variants.includes(variant))
    throw new StateUnavailable(`${id}: нет варианта «${variant}» (есть: ${entry.variants.join(', ') || 'нет'})`);
  return { entry, variant };
}
