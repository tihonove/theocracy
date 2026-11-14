// BuildEnv для состояний каталога, собранных командами (port/states/built, этап 7): параметры selap.txt из файлов игры и
// набор модулей с настоящей экономикой (economy=original из реестра). Остальные аспекты — заглушки ядра.
import { paramsFromSelap, resolveModules, SELAP_PATH } from '../core/index.ts';
import type { BuildEnv } from '../../states/built/index.ts';
import type { GameFiles } from '../platform/files.ts';
import { REGISTRY } from '../registry.ts';

/** Набор модулей, которым собираются состояния каталога. */
export const BUILD_MODULES = 'economy=original';
/** Набор для состояний Realm (этап 10). */
export const REALM_BUILD_MODULES = 'economy=original,realm=original';

const cache = new WeakMap<GameFiles, Promise<BuildEnv>>();

export function buildEnv(files: GameFiles): Promise<BuildEnv> {
  let e = cache.get(files);
  if (!e) {
    e = files.read(SELAP_PATH).then(b => ({
      params: paramsFromSelap(b), modules: resolveModules(BUILD_MODULES, REGISTRY),
      realm: resolveModules(REALM_BUILD_MODULES, REGISTRY), // этап 10: состояния Realm собираются его командами
    }));
    cache.set(files, e);
  }
  return e;
}
