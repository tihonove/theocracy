// Заголовок шрифта MVOS (.mft): "MVOSFONT", версия u32, с 0x10 — 256 записей по 8 байт
// (ширина u16, высота u16, смещение u32). Формат пикселей ещё не разобран (см. README, «Шрифты»).
export interface Glyph { code: number; width: number; height: number; offset: number }
export interface MftHeader { version: number; glyphs: Glyph[] }

export function parseMftHeader(buf: ArrayBuffer): MftHeader {
  const magic = new TextDecoder('latin1').decode(new Uint8Array(buf, 0, 8));
  if (magic !== 'MVOSFONT') throw new Error(`not an MVOS font: ${JSON.stringify(magic)}`);
  const v = new DataView(buf);
  const glyphs: Glyph[] = [];
  for (let code = 0; code < 256; code++) {
    const o = 0x10 + code * 8;
    const g = { code, width: v.getUint16(o, true), height: v.getUint16(o + 2, true), offset: v.getUint32(o + 4, true) };
    if (g.width && g.height) glyphs.push(g);
  }
  return { version: v.getUint32(8, true), glyphs };
}
