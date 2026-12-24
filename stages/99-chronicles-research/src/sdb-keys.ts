// Ключи локали сценариев из english.sdb (только чтение). Запуск: node sdb-keys.ts <regexp>
import { readFileSync } from 'node:fs';
import { parseSdb } from '../../2-resources/out/loaders/src/formats/sdb.ts';
const sdb: any = parseSdb(new Uint8Array(readFileSync(process.env.HOME + '/workspace/theocracy/raw/installed/data/locale/english.sdb')));
const re = new RegExp(process.argv[2]);
for (const e of sdb.entries) { const k = e.key ?? e.name; if (re.test(k)) console.log(k, '=>', JSON.stringify(e.text ?? e.value)); }
