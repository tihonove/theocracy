// Сохранения «до» для эталона и каталога (строка 13, этап 35) — правка .tsg кодеком порта (readSave/writeSave тождественны):
//   e35-capture/save00.tsg — arrived.tsg записи С12 enter-19-win (отряд игрока у ворот 19, М1 не начата, жители Pueblo —
//   племя 7: 23 Spearman, 56 Archer, 4 LamaDriver, 16 Lama, 35 Slave) + 5 зданий-целей Lamal (флаг 2) — у игрока (как будто
//   захвачены). Вход → первый Check М1: «You are captured a mission building» ×5 → успех → Finish: Province_ChangeOwner(19, 0, 1).
//   node --import ./alias.mjs make-saves.ts   (пишет в ~/workspace/theocracy/work/35-feedback-5/)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { readSave, writeSave } from '../../../port/src/core/index.ts';

const WORK = process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work');
const SRC = join(WORK, '12-missions/scenarios/enter-19-win/arrived.tsg');
const TARGET_FLAG = 2; // число: bld+0xc & 2 — здание миссии
const PROV = 19, PLAYER = 0; // число: провинция М1, племя игрока
const d = readSave(new Uint8Array(readFileSync(SRC)));
const p = d.game.realm.provinces.items[PROV];
let n = 0;
for (const b of p.buildings) if (b.unkC & TARGET_FLAG) { b.tribe = PLAYER; n++; }
if (n !== 5) throw new Error(`зданий-целей ${n}, ждали 5`); // число: Lamal ×5
const dir = join(WORK, '35-feedback-5/e35-capture');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'save00.tsg'), writeSave(d));
console.log(join(dir, 'save00.tsg'));
