// Этап 102, замечания 66 и 68: картинки оформления лаунчера и страницы игры — переменные CSS (--tx-stone, --tx-frame, --tx-wall,
// --tx-scene; вид — theme.css). Сначала — свои рисунки (art.ts); есть копия игры — родные (native.ts) через canvas → blob:
// живут только в памяти вкладки. Размеры у своих и родных одни — подмена не двигает раскладку. Только браузер (canvas, blob).
import { frameSvg, sceneSvg, stoneSvg, svgUri, wallSvg } from './art.ts';
import type { NativeSet, Rgba } from './native.ts';

const root = () => document.documentElement;
let blobs: string[] = [];

/** Свои рисунки; родные (если были) — убрать. */
export function ownDecor(scene: boolean): void {
  const st = root().style;
  st.setProperty('--tx-stone', svgUri(stoneSvg())); st.setProperty('--tx-frame', svgUri(frameSvg())); st.setProperty('--tx-wall', svgUri(wallSvg()));
  if (scene) st.setProperty('--tx-scene', svgUri(sceneSvg()));
  delete root().dataset.native;
  for (const u of blobs) URL.revokeObjectURL(u);
  blobs = [];
}

async function blobUrl(p: Rgba): Promise<string | null> {
  const c = document.createElement('canvas');
  c.width = p.width; c.height = p.height;
  c.getContext('2d')!.putImageData(new ImageData(p.data, p.width, p.height), 0, 0);
  const b = await new Promise<Blob | null>(r => c.toBlob(r));
  return b && URL.createObjectURL(b);
}

/** Картинка загружена и разобрана браузером — подмена без мигания. */
const ready = (u: string) => { const i = new Image(); i.src = u; return i.decode().catch(() => undefined); };

/** Родные картинки из копии игры. still — оформление ещё нужно (файлы не удалили, пока разбирали). */
export async function nativeDecor(set: NativeSet, still: () => boolean = () => true): Promise<void> {
  const made: [string, string][] = [];
  for (const [name, p] of [['--tx-scene-native', set.scene], ['--tx-frame', set.frame], ['--tx-stone', set.stone]] as const) {
    const u = p && await blobUrl(p);
    if (u) { await ready(u); made.push([name, u]); }
  }
  if (!still()) { for (const [, u] of made) URL.revokeObjectURL(u); return; }
  for (const [name, u] of made) { root().style.setProperty(name, `url("${u}")`); blobs.push(u); }
  if (made.length) root().dataset.native = made.map(([n]) => n.replace(/^--tx-|-native$/g, '')).join(' ');
}
