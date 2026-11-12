// Поиск позиции ресурса на кадре эталона (для подбора опорных картинок; в тесте позиция фиксируется).
// node stages/2-resources/src/refs/find.ts <кадр.png> <data/…> [--frame N] [--pal I | --pal data/…raw] [--key IDX] [--min 0.5] [--at X,Y]
//   шрифт .mft: --text СТРОКА [--pal I]
//   картинка mhwanh: по умолчанию все пиксели непрозрачны; --key IDX — индекс цветового ключа (прозрачный)
//   спрайт: кадр N (все кадры, если не задан), палитра — своя I (по умолчанию 0) или из файла mhwanh
import { readGameFile } from '../../out/loaders/src/node/gamedata.ts';
import { readPng } from '../../out/loaders/src/node/pngread.ts';
import { parseMhwanh } from '../../out/loaders/src/formats/mhwanh.ts';
import { parseSprite } from '../../out/loaders/src/formats/sprite.ts';
import { frameToRgba, mhwanhToRgba, spritePalette } from '../../out/loaders/src/render.ts';
import { parseMft } from '../../out/loaders/src/formats/mft.ts';
import { textToRgba } from '../../out/loaders/src/text.ts';
import { compareAt, findBest, toScreen565 } from '../../out/loaders/src/screen.ts';

const args = process.argv.slice(2);
const opt = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const [framePath, res] = args;
const frame = readPng(framePath);
const min = Number(opt('--min') ?? 0.5);
const at = opt('--at')?.split(',').map(Number); // --at X,Y: не искать, сравнить в точке
const search = (img: Parameters<typeof findBest>[1], n = 5) => at ? [{ x: at[0], y: at[1], ...compareAt(frame, img, at[0], at[1]) }] : findBest(frame, img, min, n);
if (/\.mft$/i.test(res)) {
  const font = parseMft(readGameFile(res)), text = opt('--text') ?? 'Prophecy';
  console.log(res, JSON.stringify(text), search(toScreen565(textToRgba(font, text, Number(opt('--pal') ?? 0)))));
} else if (/\.(raw|pic|pal)$/i.test(res)) {
  const m = parseMhwanh(readGameFile(res));
  const key = opt('--key');
  const img = toScreen565(mhwanhToRgba(m, m.palette, key === undefined ? null : Number(key)));
  console.log(res, `${m.width}×${m.height}`, search(img));
} else {
  const s = parseSprite(readGameFile(res));
  const pal = opt('--pal');
  const palette = pal && /\D/.test(pal) ? parseMhwanh(readGameFile(pal)).palette : spritePalette(s, Number(pal ?? 0));
  const fr = opt('--frame');
  const list = fr !== undefined ? [Number(fr)] : s.frames.map((_, i) => i);
  for (const i of list) {
    const f = s.frames[i];
    if (!f.width || !f.height) continue;
    const best = search(toScreen565(frameToRgba(f, palette)), 3);
    if (best.length) console.log(res, 'кадр', i, `${f.width}×${f.height} привязка ${f.x},${f.y}`, best);
  }
}
