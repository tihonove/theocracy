// Машинная таблица музыки оригинала (cCDPlayer) → stages/22-music/out/music-table.json.
//
// Запуск: node stages/22-music/src/extract.ts   (Node 25, без зависимостей; THEO_ROOT — основной каталог, по умолчанию
// ~/workspace/theocracy). Числа — из дизассемблера; руками набраны только смысловые имена мест вызова (SITES ниже:
// адрес → экран порта) и тексты окон FUN_0820f500 (адрес → ключ текста) — в выходе помечены «подпись».
//
// Входы: дизассемблер этапа 4 (work/4-balance/theocracy.real.objdump; манифест — stages/4-balance/out). Разбор —
// stages/22-music/out/music-code.md.
//
// Что откуда (адреса — theocracy.real, 📖 по коду):
//   lists   — конструктор cCDPlayer 0x81a35a0: узлы cCDTrackREF (new 0x10, +0xc — номер дорожки, movb $N,0xc(%reg)) в
//             списки this+0x1c+k·0x18 (хвост-страж this+0x28+k·0x18: add $0x28/0x40/0x58/0x70,%reg); порядок — вставки в хвост;
//   stop    — режим «стоп»: movl $0x4,0x18(%edi) в конструкторе (и cmp $0x4 в FUN_081a3a70);
//   rng     — ГСЧ cCDPlayer (cRandom this+0x7c: +0 счётчик, +4 x): movl $0x7b9f846,0x4(%esi), movl $0x0,0x7c(%edi);
//   poll    — поток cCDPlayer::vslot9 0x81a39e0: Sleep(push $0x186a0) × (cmp $0x31 → 50 раз), затем проверка дорожки;
//   sites   — вызовы FUN_081a3a70(this, режим): push $режим перед call;
//   settings— FUN_0817b410: флаг CD Tracks по умолчанию (movb $0x1,-0x25(%ebp)), байт в .gamesettings (после 1+4+2+2+17·4);
//   cdVolume— ползунок CD volume в FUN_08166950 (SetRange FUN_082cf1b0: push $0xff, push $0x0) — создан, но не добавлен.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const STAGE = join(HERE, '..');
const REPO = join(STAGE, '..', '..');
const THEO = process.env.THEO_ROOT ?? join(process.env.HOME ?? '', 'workspace/theocracy');
const OBJDUMP = join(THEO, 'work/4-balance/theocracy.real.objdump');
const OUT = join(process.env.MUSIC_OUT_DIR ?? join(STAGE, 'out'), 'music-table.json');

const hex = (a: number) => `0x${a.toString(16).padStart(8, '0')}`;
const lines = readFileSync(OBJDUMP, 'utf8').split('\n');
const OA: { a: number; ins: string }[] = [];
for (const l of lines) {
  const m = /^ ([0-9a-f]{7,8}):\t(.*)$/.exec(l);
  if (m) OA.push({ a: parseInt(m[1], 16), ins: m[2].replace(/\s+/g, ' ').trim() });
}
const at = (a: number) => { const i = OA.findIndex(o => o.a === a); if (i < 0) throw new Error(`нет ${hex(a)} в objdump`); return i; };
const range = (a: number, b: number) => OA.filter(o => o.a >= a && o.a < b);
const imm = (s: string) => parseInt(s.replace('$', ''), 16);

// ---------- списки дорожек: конструктор 0x81a35a0 … Launch (0x81a37b0)
const CTOR = 0x81a35a0, CTOR_END = 0x81a37b0;
const LIST_HEAD = 0x1c, LIST_STRIDE = 0x18, LIST_TAIL = 0x28;
const regList: Record<string, number> = {};
const lists: { cat: number; tracks: number[]; src: string[] }[] = [];
let pendingTrack: { t: number; a: number } | null = null;
let stop: { value: number; src: string } | null = null;
let rng: { x: number; count: number; src: string } | null = null;
for (const o of range(CTOR, CTOR_END)) {
  let m = /^add \$0x([0-9a-f]+),%(e[a-d]x)$/.exec(o.ins);
  if (m) { const off = parseInt(m[1], 16); if (off >= LIST_TAIL && (off - LIST_TAIL) % LIST_STRIDE === 0) regList[m[2]] = (off - LIST_TAIL) / LIST_STRIDE; continue; }
  m = /^movb \$0x([0-9a-f]+),0xc\(%e[a-d]x\)$/.exec(o.ins);
  if (m) { pendingTrack = { t: parseInt(m[1], 16), a: o.a }; continue; }
  m = /^mov %(e[a-d]x),\(%e[a-d]x\)$/.exec(o.ins);
  if (m && pendingTrack) {
    const k = regList[m[1]];
    if (k === undefined) throw new Error(`список не найден у ${hex(o.a)}`);
    let L = lists.find(l => l.cat === k);
    if (!L) { L = { cat: k, tracks: [], src: [] }; lists.push(L); }
    L.tracks.push(pendingTrack.t); L.src.push(hex(pendingTrack.a));
    pendingTrack = null; continue;
  }
  m = /^movl \$0x([0-9a-f]+),0x18\(%edi\)$/.exec(o.ins);
  if (m) { stop = { value: parseInt(m[1], 16), src: `${hex(o.a)} cCDPlayer::cCDPlayer (cCDPlayer.c:81)` }; continue; }
  m = /^movl \$0x([0-9a-f]+),0x4\(%esi\)$/.exec(o.ins);
  if (m && o.a > 0x81a3700) rng = { x: parseInt(m[1], 16), count: 0, src: `${hex(o.a)} cCDPlayer::cCDPlayer (cCDPlayer.c:150): cRandom this+0x7c, +4 x; ${hex(OA[at(o.a) + 1].a)} +0 счётчик := 0` };
}
lists.sort((a, b) => a.cat - b.cat);
if (lists.length !== 4 || !stop || !rng) throw new Error('конструктор cCDPlayer не разобран');
// проверка: FUN_081a3a70 сравнивает режим с тем же «стоп»
const setCat = range(0x81a3a70, 0x81a3ae0).find(o => /^cmp \$0x[0-9a-f]+,%esi$/.test(o.ins));
if (!setCat || imm(setCat.ins.split(' ')[1].split(',')[0]) !== stop.value) throw new Error('FUN_081a3a70: другой режим «стоп»');
stop.src += `; ${hex(setCat.a)} FUN_081a3a70 (cCDPlayer.c:244)`;

// ---------- поток опроса vslot9 0x81a39e0
const th = range(0x81a39e0, 0x81a3a70);
const sl = th.find(o => /^push \$0x[0-9a-f]+$/.test(o.ins))!;
const cnt = th.find(o => /^cmp \$0x[0-9a-f]+,%ebx$/.test(o.ins))!;
const poll = {
  sleepUs: imm(sl.ins.split(' ')[1]), times: imm(cnt.ins.split(' ')[1].split(',')[0]) + 1,
  src: `${hex(sl.a)} Sleep(push); ${hex(cnt.a)} cmp/jle — cCDPlayer::vslot9 (cCDPlayer.c:213)`,
};

// ---------- места вызова FUN_081a3a70(this, режим): подписи — какой экран
const SITES: { name: string; call: number; fn: string }[] = [
  { name: 'menu', call: 0x8130524, fn: 'FUN_0812e980 главное меню (cApplication.c:3380)' },
  { name: 'scenarioMenu', call: 0x80668ff, fn: 'FUN_080663e0 экран сценариев (cApplication.c:751)' },
  { name: 'realm', call: 0x81a7031, fn: 'FUN_081a67a0 цикл Realm (cApplication.c:5398)' },
  { name: 'briefing', call: 0x820edf1, fn: 'MissionInfo_Show 0x820e7f0 (_other/08200000-0820ffff.c:456)' },
  { name: 'battle', call: 0x80bbe79, fn: 'FUN_080bb590 цикл провинции: vslot43 (hostilesPresent) ∨ FUN_081ecaa0 (battleSituation) (_other/080b0000-080bffff.c:3250)' },
  { name: 'province', call: 0x80bbe79, fn: 'FUN_080bb590 цикл провинции: иначе (_other/080b0000-080bffff.c:3250)' },
  { name: 'scenarioBriefing', call: 0x82263a1, fn: 'FUN_08225a50 брифинг сценария/обучения (iScenario.c:114)' },
];
const sites: Record<string, { cat: number; src: string }> = {};
for (const s of SITES) {
  const i = at(s.call);
  if (!/^call 81a3a70/.test(OA[i].ins)) throw new Error(`${hex(s.call)}: не вызов FUN_081a3a70`);
  let push: { a: number; v: number } | null = null;
  if (s.name === 'battle' || s.name === 'province') {
    // ветка: push $0x2 (бой) / push $0x3 (мир), общий call
    const ps = OA.slice(i - 8, i).filter(o => /^push \$0x[0-9a-f]+$/.test(o.ins));
    if (ps.length !== 2) throw new Error('цикл провинции: не две ветки');
    const p = s.name === 'battle' ? ps[0] : ps[1];
    push = { a: p.a, v: imm(p.ins.split(' ')[1]) };
  } else {
    for (let k = i - 1; k > i - 4; k--) if (/^push \$0x[0-9a-f]+$/.test(OA[k].ins)) { push = { a: OA[k].a, v: imm(OA[k].ins.split(' ')[1]) }; break; }
  }
  if (!push) throw new Error(`${hex(s.call)}: нет push режима`);
  sites[s.name] = { cat: push.v, src: `${hex(push.a)} push, ${hex(s.call)} call — ${s.fn} (подпись)` };
}

// ---------- настройки
const set = range(0x817b410, 0x817b470);
const def = set.find(o => /^movb \$0x[0-9a-f]+,-0x25\(%ebp\)$/.test(o.ins))!;
const settings = {
  cdTracksDefault: imm(def.ins.split(' ')[1].split(',')[0]),
  src: `${hex(def.a)} FUN_0817b410 (_other/08170000-0817ffff.c:1261): local_29 по умолчанию; последний байт .gamesettings (FUN_0817b230)`,
};
const sv = OA[at(0x8168213) - 3], sv2 = OA[at(0x8168213) - 2];
const cdVolume = {
  min: imm(sv2.ins.split(' ')[1]), max: imm(sv.ins.split(' ')[1]),
  src: `${hex(sv.a)} SetRange FUN_082cf1b0 в FUN_08166950 (cRealmMenu.c:883): ползунок +0x448/+0x4b8 создан, но не добавлен в панель (этап 14)`,
};

// ---------- окна cVOMissionInfo без смены музыки: FUN_0820f500 (не MissionInfo_Show) — подписи по месту вызова
const noMusicWindows = [
  { text: 'mission03_info', call: '0x08216978', src: 'cMissionHandler::DailyTick (cMissionHandler.c:520): накладка DAT_08662e80 = data/mission/scb.raw' },
  { text: 'missionSpain_info_', call: '0x082139f3', src: 'cMissionTimer_Spain0::Fire (cMissionTimer_Spain0.c:64)' },
  { text: 'gameover_', call: '0x08217c4e, 0x08217c7c', src: 'cMissionHandler::vslot4 0x8217bc0 — конец партии' },
];
for (const w of noMusicWindows) for (const c of w.call.split(', ')) if (!/^call 820f500/.test(OA[at(parseInt(c, 16))].ins)) throw new Error(`${c}: не FUN_0820f500`);

const out = {
  note: 'stages/22-music/src/extract.ts из дизассемблера theocracy.real (этап 4); разбор — out/music-code.md',
  objdump: relative(THEO, OBJDUMP),
  lists, stop, rng, poll, sites, settings, cdVolume, noMusicWindows,
};
writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log(`${relative(REPO, OUT)}: ${lists.map(l => `${l.cat}:[${l.tracks}]`).join(' ')}; стоп ${stop.value}; зерно ${hex(rng.x)}; опрос ${poll.times}×${poll.sleepUs} мкс; ${Object.entries(sites).map(([k, v]) => `${k}=${v.cat}`).join(' ')}`);
