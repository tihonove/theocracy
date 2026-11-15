// Автопрогон (этап 13, критерий 9): мир такта (шов World ядра) в node — так же, как его даёт приложение (AppSession.world,
// src/app/session.ts) и лаборатория (src/lab/world.ts): карта провинции из файлов игры, tribe%d.dsc, строй, тексты миссий.
// Такт ядра синхронный — файлы карты грузятся заранее (`prepare` перед входом в провинцию).
import { paramsFromSelap, SELAP_PATH, type GameState, type Params, type World } from '../../../src/core/index.ts';
import { Resources, type FileSource } from '../../../src/view/index.ts';
import { mapPath, screenFiles, screenFromState } from '../../../src/view/province/index.ts';
import { provinceTerrain } from '../../../src/app/terrain.ts';
import { TRIBE_DSC_FILES, tribeDescrFrom, tribeFormsFrom } from '../../../src/app/realm-world.ts';
import { gameTextFrom, MAN_CFG_FILES } from '../../../src/app/missions/world.ts';

export interface SoakWorld {
  world: World;
  res: Resources;
  params: Params;
  /** Файлы карты провинции — до входа (без них правила входа и бой без сетки). */
  prepare(s: GameState, province: number): Promise<void>;
}

/** Мир для партии `get()` (состояние меняется при загрузке сохранения — карта берётся у текущего). */
export async function soakWorld(files: FileSource, get: () => GameState): Promise<SoakWorld> {
  const res = new Resources(files);
  await res.load(TRIBE_DSC_FILES);
  await res.load(MAN_CFG_FILES);
  const params = paramsFromSelap(await files.read(SELAP_PATH));
  const world: World = {
    terrain(i, framed = true) {
      const p = get().save.game.realm.provinces.items[i];
      return p && res.has(mapPath(p)) ? provinceTerrain(res, p, framed) : null;
    },
    tribeDescr: tribeDescrFrom(res), tribeForms: tribeFormsFrom(res), gameText: gameTextFrom(res),
  };
  return {
    world, res, params,
    async prepare(s, i) {
      const p = s.save.game.realm.provinces.items[i];
      if (p && !res.has(mapPath(p))) await res.load(screenFiles(screenFromState(s, i).province));
    },
  };
}
