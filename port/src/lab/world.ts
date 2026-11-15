// Шов World ядра в лаборатории — так же, как в приложении (AppSession.world, app/session.ts): карта провинции из файлов
// игры (Resources вида → app/terrain.ts). Нужна правилам входа в провинцию (люди без места — core/placemen.ts, этап 7).
// Файлы карты грузятся заранее (prepare): такт ядра синхронный; нет файлов — terrain = null, правило пропускается.
import { isCommand, type Command, type GameState, type World } from '../core/index.ts';
import { Resources, type FileSource } from '../view/index.ts';
import { mapPath, screenFiles, screenFromState } from '../view/province/index.ts';
import { provinceTerrain } from '../app/terrain.ts';
import { TRIBE_DSC_FILES, tribeDescrFrom, tribeFormsFrom } from '../app/realm-world.ts';
import { gameTextFrom, MAN_CFG_FILES } from '../app/missions/world.ts';

export interface LabWorld extends World {
  /** Загрузить файлы карты провинции (до команды входа). */
  prepare(province: number): Promise<void>;
  /** tribe%d.dsc и misiNNN.man загружены (этап 11: ИИ без описания племени молчит; этап 12: миссии без .man — без людей)
   *  — такты сессии ждут их. */
  ready: Promise<void>;
}

export function labWorld(files: FileSource, state: GameState): LabWorld {
  const res = new Resources(files);
  const dsc = res.load(TRIBE_DSC_FILES).catch(() => {}) // этап 10: tribe%d.dsc — цены мира/союза (ответ ИИ)
    .then(() => res.load(MAN_CFG_FILES)).catch(() => {}); // этап 12: misiNNN.man (как AppSession); нет — людей миссий нет
  return {
    tribeDescr: tribeDescrFrom(res),
    tribeForms: tribeFormsFrom(res), // этап 17: строй боевого ИИ
    gameText: gameTextFrom(res),
    ready: dsc,
    terrain(i, framed = true) {
      const p = state.save.game.realm.provinces.items[i];
      return p && res.has(mapPath(p)) ? provinceTerrain(res, p, framed) : null;
    },
    async prepare(i) {
      await dsc;
      if (state.save.game.realm.provinces.items[i]) await res.load(screenFiles(screenFromState(state, i).province));
    },
  };
}

/** Провинции, в которые входят команды (их карты — заранее). */
export const enteredProvinces = (cs: readonly Command[]): number[] =>
  cs.flatMap(c => (isCommand(c, 'enterProvince') ? [c.province] : []));
