// Этап 61: манифест роликов Prophecy — размеры и sha256 исходников из raw/video/ (сами ролики не в git) →
// stages/61-video/out/video-manifest.json; сверка с таблицей в коде (port/src/platform/video/manifest.ts). Расхождение —
// выход с кодом 1 (поправить таблицу в коде). Запуск из корня репозитория:
//   node stages/61-video/src/gen-video-manifest.ts [каталог роликов]
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { VIDEO_CLIPS, VIDEO_MANIFEST_ID } from '../../../port/src/platform/video/manifest.ts';

const dir = process.argv[2] ?? join(homedir(), 'workspace/theocracy/raw/video');
const clips = VIDEO_CLIPS.map(c => {
  const b = readFileSync(join(dir, `${c.name}.mpg`));
  return { name: c.name, file: `movie/${c.name}.mpg`, size: b.length, sha256: createHash('sha256').update(b).digest('hex'), seconds: c.seconds };
});
const out = resolve(import.meta.dirname, '../out/video-manifest.json');
writeFileSync(out, JSON.stringify({ format: 1, id: VIDEO_MANIFEST_ID, source: 'raw/video (CD2 movie/), этап 61', clips }, null, 1) + '\n');
const bad = clips.filter((c, i) => c.size !== VIDEO_CLIPS[i].size || c.sha256 !== VIDEO_CLIPS[i].sha256);
console.log(`${out}: ${clips.length} роликов, ${clips.reduce((a, c) => a + c.size, 0)} байт; расходится с кодом: ${bad.map(c => c.name).join(', ') || 'нет'}`);
process.exit(bad.length ? 1 : 0);
