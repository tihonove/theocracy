// Строки english.sdb: node --import ./register.mjs sdb-dump.ts <english.sdb> → «ключ\tтекст» построчно
import { readFileSync } from 'node:fs';
import * as S from '../../2-resources/out/loaders/src/formats/sdb.ts';
const f: any = (S as any).parseSdb ?? (S as any).readSdb ?? (S as any).loadSdb ?? Object.values(S).find((v: any) => typeof v === 'function');
const r: any = f(new Uint8Array(readFileSync(process.argv[2])));
const ents: any[] = r.entries ?? r;
for (const e of ents) console.log(`${e.key}\t${String(e.text).replace(/\n/g, ' ')}`);
