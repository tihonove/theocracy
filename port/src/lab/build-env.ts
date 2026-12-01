// BuildEnv для состояний каталога, собранных командами (port/states/built, этап 7): параметры selap.txt из файлов игры и
// набор модулей с настоящей экономикой (economy=original из реестра). Остальные аспекты — заглушки ядра.
import { paramsFromSelap, resolveModules, SELAP_PATH } from '../core/index.ts';
import type { BuildEnv } from '../../states/built/index.ts';
import type { GameFiles } from '../platform/files.ts';
import { PLAY_MODULES, REGISTRY } from '../registry.ts';
import { Resources } from '../view/index.ts';
import { TRIBE_DSC_FILES, tribeDescrFrom } from '../app/realm-world.ts';

/** Набор модулей, которым собираются состояния каталога. */
export const BUILD_MODULES = 'economy=original';
/** Набор для состояний Realm (этап 10). */
export const REALM_BUILD_MODULES = 'economy=original,realm=original';
/** Набор для состояний ИИ (этап 11). */
export const AI_BUILD_MODULES = 'economy=original,realm=original,ai=original';

const cache = new WeakMap<GameFiles, Promise<BuildEnv>>();

export function buildEnv(files: GameFiles): Promise<BuildEnv> {
  let e = cache.get(files);
  if (!e) {
    const res = new Resources(files);
    e = Promise.all([files.read(SELAP_PATH), res.load(TRIBE_DSC_FILES).catch(() => {})]).then(([b]) => ({
      params: paramsFromSelap(b), modules: resolveModules(BUILD_MODULES, REGISTRY),
      realm: resolveModules(REALM_BUILD_MODULES, REGISTRY), // этап 10: состояния Realm собираются его командами
      ai: resolveModules(AI_BUILD_MODULES, REGISTRY), // этап 11: состояния ИИ — ходом ИИ
      play: resolveModules(PLAY_MODULES, REGISTRY), // этап 13: состояния сквозной партии — всеми модулями игры
      own: resolveModules(PLAY_MODULES.replace('ai=original', 'ai=own'), REGISTRY), // этап 44: состояния своего ИИ
      world: { terrain: () => null, tribeDescr: tribeDescrFrom(res) }, // этап 11: tribe%d.dsc (описания ИИ); карт не нужно
    }));
    cache.set(files, e);
  }
  return e;
}
