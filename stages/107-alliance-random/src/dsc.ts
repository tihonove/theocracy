// Дипломатия и столица племён из tribe%d.dsc: node --import ./register.mjs dsc.ts
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { parseDsc } from '@loaders/formats/dsc.ts';
const D = homedir() + '/workspace/theocracy/work/0-oracle/install/data/descr/tribe/';
for (let t = 0; t < 8; t++) console.log(t, JSON.stringify(parseDsc(new Uint8Array(readFileSync(`${D}tribe${t}.dsc`)), 'tribe')));
