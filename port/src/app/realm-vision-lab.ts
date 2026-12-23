// Вид лаборатории `realm-vision` (этап 94): экран Realm, на нём подкрашены провинции, открытые игроку (+0x40a30, FUN_081f9ff0).
// В самой игре обзор на карте не виден (оригинал рисует все провинции — stages/94-ally-vision/out/research.md): вид — для показа.
//   view=realm-vision&state=built/vision-ally-war      — союзник объявил войну, его провинции ещё открыты
//   view=realm-vision&state=built/vision-ally-loaded   — то же после сброса карты
import { MS_PER_DAY_AT_SCALE_1, type GameState } from '../core/index.ts';
import { buildProvinceMask, createFrame, mapOrigin, paintHighlight, paintRealm, realmViewOf, REALM_MASK, rgb565, type FileSource, type Frame } from '../view/index.ts';
import type { LabView } from '../lab/views.ts';
import { AppSession } from './session.ts';

const OPEN = rgb565(0, 70, 0); // число: подкраска открытой провинции (своё, показ)
const apps = new WeakMap<FileSource, Promise<AppSession>>();

/** Номера открытых провинций. */
export const openProvinces = (s: GameState): number[] => s.save.game.realm.provinces.items.flatMap((p, i) => (p.unk40a30 ? [i] : []));

export async function realmVisionLabRender(files: FileSource, state: GameState): Promise<Frame> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const { res, params } = await apps.get(files)!;
  const v = realmViewOf(state, { manaGradient: params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1 });
  const f = createFrame(), o = mapOrigin(res);
  paintRealm(f, res, v);
  const mask = buildProvinceMask(res.image(REALM_MASK), v.crosses, v.provinces.length);
  for (const i of openProvinces(state)) paintHighlight(f, mask, i, OPEN, o.x, o.y);
  return f;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;

/** Вид `realm-vision`. */
export function realmVisionView(frameInto: FrameInto): LabView {
  return {
    id: 'realm-vision',
    title: 'Realm: провинции, открытые игроку (+0x40a30) — этап 94',
    render(el, s) {
      void frameInto(el, async () => ({ f: await realmVisionLabRender(s.files, s.state), status: `экран: realm-vision; открыты ${openProvinces(s.state).join(', ')}; такт ${s.state.tick}`, screen: 'realm-vision' }));
    },
  };
}
