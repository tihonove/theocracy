import { parseMftHeader } from './mft';

// Файлы игры в репозиторий не кладутся: дев-сервер раздаёт их из GAME_DATA как /game/.
const out = document.getElementById('out')!;
const cv = document.getElementById('cv') as HTMLCanvasElement;
const ctx = cv.getContext('2d')!;
const buf = await (await fetch('/game/fonts/menu.mft')).arrayBuffer();
const h = parseMftHeader(buf);
out.textContent = `menu.mft: version ${h.version}, ${h.glyphs.length} glyphs`;
// заглушка вместо пикселей: прямоугольники глифов «A…Z»
let x = 10;
for (const g of h.glyphs.filter(g => g.code >= 65 && g.code <= 90)) {
  ctx.strokeStyle = '#c33'; ctx.strokeRect(x, 20, g.width, g.height); x += g.width + 4;
}
