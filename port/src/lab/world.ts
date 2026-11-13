// Шов World ядра в лаборатории — так же, как в приложении (AppSession.world, app/session.ts): карта провинции из файлов
// игры (Resources вида → app/terrain.ts). Нужна правилам входа в провинцию (люди без места — core/placemen.ts, этап 7).
// Файлы карты грузятся заранее (prepare): такт ядра синхронный; нет файлов — terrain = null, правило пропускается.
import { isCommand, type Command, type GameState, type World } from '../core/index.ts';
import { Resources, type FileSource } from '../view/index.ts';
import { mapPath, screenFiles, screenFromState } from '../view/province/index.ts';
import { provinceTerrain } from '../app/terrain.ts';

export interface LabWorld extends World {
  /** Загрузить файлы карты провинции (до команды входа). */
  prepare(province: number): Promise<void>;
}

export function labWorld(files: FileSource, state: GameState): LabWorld {
  const res = new Resources(files);
  return {
    terrain(i) {
      const p = state.save.game.realm.provinces.items[i];
      return p && res.has(mapPath(p)) ? provinceTerrain(res, p) : null;
    },
    async prepare(i) {
      if (state.save.game.realm.provinces.items[i]) await res.load(screenFiles(screenFromState(state, i).province));
    },
  };
}

/** Провинции, в которые входят команды (их карты — заранее). */
export const enteredProvinces = (cs: readonly Command[]): number[] =>
  cs.flatMap(c => (isCommand(c, 'enterProvince') ? [c.province] : []));
