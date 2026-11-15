// Шов World.gameText для миссий (этап 12): открытый текст data/mission/mancfg/misiNNN.man из загруженных файлов игры
// (Resources, вид «text» — RSA4096 расшифрован). Файлы грузятся заранее (такт ядра синхронный); не загружены — null
// (миссия печатает предупреждение и людей не ставит).
import { MAN_CFG_FILES } from '../../missions/index.ts';
import type { Resources } from '../../view/index.ts';

export { MAN_CFG_FILES };

/** World.gameText по загруженным файлам (только текстовые файлы, уже загруженные). */
export function gameTextFrom(res: Resources): (path: string) => Uint8Array | null {
  return p => (res.has(p) ? res.text(p) : null);
}
