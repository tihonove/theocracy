// Этап 30, К5 (критерий 4): дымовой прогон лаборатории — по одному адресу на каждый вид реестра (src/lab/views.ts VIEWS).
// Список видов — из реестра (node: VIEWS; браузер: ссылки главной лаборатории), здесь — только адрес вида; нет строки —
// `view=<вид>&state=init` (новый вид без своей строки всё равно прогоняется и роняет тест, если на стартовом состоянии
// не открывается). Адреса — из how-to-run.md этапов-владельцев (там же — что видно). Проверки — playthrough-lab-smoke.test.ts
// (node), tests/e2e/playthrough-lab.spec.ts (браузер).

/** Все модули симуляции настоящие (PLAY_MODULES — src/registry.ts) и звук. */
export const ALL_MODULES = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original';

/** Вид → адрес (без `view=`). Состояния late/*, battle/*, magic/* — сохранения эталона из work/ (дев-сервер, workFileStatus). */
export const SMOKE_ADDRESS: Readonly<Record<string, string>> = {
  'panel-bld': 'state=built/special-pyramid-empty&bld=481&modules=economy=original,magic=original',
  'panel-bldsel': 'state=init&place=19',
  'realm-unitreq': 'state=built/trade-four',
  'realm-unitcmd': 'state=built/trade-four&unit=3&dest=31&modules=realm=original',
  'realm-letter': 'state=built/letter-war',
  'realm-vision': 'state=built/vision-ally-war', // этап 94
  economy: 'state=built/pt-built&modules=economy=original&game=pause',
  combat: `state=built/pt-gates&modules=${ALL_MODULES}&cmd=enterProvince:province=31&t=1`,
  'battle-stat': 'state=built/fight-5v5',
  'realm-units': 'state=built/realm-caravan-cargo',
  magic: 'state=built/magic-sun&modules=combat=original,magic=original&cmd=enterProvince:province=25&t=2',
  'magic-pyramid': 'state=built/pt-built&modules=magic=original&game=pause',
  ai: 'state=built/ai-start&modules=economy=original,realm=original,ai=original&cmd=enterProvince:province=31&t=1',
  missions: `state=late/m6&modules=${ALL_MODULES}&t=4`,
  'mission-info': `state=late/m2&modules=${ALL_MODULES}&t=15`,
  'mission-outcome': 'state=init&m=5&result=1',
  'mission-objectives': 'state=built/m5-enter&prov=23',
  'mission-landing': 'state=built/spain-first-eve&modules=missions=original&t=14',
  'mission-gameend': 'state=init&code=2',
  'mission-credits': 'state=built/missions-day1&modules=missions=original&page=9',
  play: `state=late/win&modules=${ALL_MODULES}&t=8`,
  sound: 'state=built/dragon-m6&modules=combat=original,missions=original,sound=original&cmd=enterProvince:province=43&t=3',
  music: 'state=init&t=2',
  armoury: 'state=built/pt-built&modules=economy=original&game=pause',
  food: 'state=built/pt-built&modules=economy=original&game=pause',
  dragon: 'state=built/dragon-m6&modules=combat=original,missions=original&cmd=enterProvince:province=43&t=3',
  punt: 'state=built/spain-first-eve&modules=missions=original&t=2',
  lightning: 'state=built/fight-5v5&modules=combat=original&cmd=enterProvince:province=25&t=3',
  'battle-exact': 'state=battle/c2&t=7&modules=combat=original&game=pause&cmd=enterProvince:province=25',
  'magic-exact': `state=magic/sun1&modules=${ALL_MODULES}&game=pause&cmd=enterProvince:province=25&t=10`,
  'panel-slide': 'state=built/slide-hidden&phase=5',
  'far-orders': 'state=built/far-select&sel=436,256,512,302&order=92,292',
  msgbar: 'state=init&msgs=provmsg_1&ticks=60',
  'info-help': 'state=init&at=100,70',
  teamhandler: 'state=init&leader=768',
  'tent-hand': 'state=built/tent-near&at=350,480',
  'anim-water': 'state=built/anim-water-25&modules=combat=original&cmd=enterProvince:province=25&t=12',
  'anim-map': 'state=built/anim-swarm-25&modules=combat=original&cmd=enterProvince:province=25&t=12',
  'anim-birds': 'state=built/anim-edge-25&modules=combat=original&cmd=enterProvince:province=25&t=12',
  'anim-bld': 'state=built/anim-build-25&modules=economy=original,combat=original&cmd=enterProvince:province=25&t=12',
  'anim-boom': 'state=built/anim-cannon&modules=combat=original&cmd=enterProvince:province=25&t=272',
  'anim-priest': 'state=built/anim-priest&modules=combat=original,magic=original&cmd=enterProvince:province=25&t=12',
  'realm-help': 'state=built/t40-realm-army&trade=0&at=192,206', // этап 40 (спринт 5), how-to-run: окно торговли Tharm0
};

/** Этап 49, К3а: адреса состояний спринта 5 (этапы 39–55) — сверх одного адреса на вид: каждый открывается тем же
 *  дымом (node и браузер). Адреса — из out/how-to-run.md этапов-владельцев; `<все>` там — ALL_MODULES, вход — с `t=1`
 *  (вход и первый кадр провинции). Каждое состояние каталога целиком (открывается и рисует Realm) — lab-smoke.test.ts. */
const ENTER25 = `modules=${ALL_MODULES}&cmd=enterProvince:province=25&t=1`;
export const SMOKE_EXTRA: readonly string[] = [
  // этап 39: вход в провинцию (хижины, носильщики, стройки)
  `view=play&state=built/fb39-hut-carriers&${ENTER25}`,
  `view=play&state=built/fb39b-owner-tent&${ENTER25}`,
  `view=play&state=built/fb39c-esc-site&${ENTER25}`,
  // этап 40: подсветка и полоса Realm
  'view=realm-help&state=init&at=455,385',
  'view=realm-help&state=built/t40-realm-caravan&trade=0&at=365,171',
  'view=realm-help&state=built/t40-realm-route&trade=0&dest=31&at=365,169',
  // этап 41: миссии, стена М11, ягуары (сохранения эталона a41, b41, d41, g41, v41)
  `view=missions&state=a41/a-annex&modules=${ALL_MODULES}&t=20`,
  `view=missions&state=b41/b-m4&modules=${ALL_MODULES}`,
  `view=play&state=a41/win-19&modules=${ALL_MODULES}`,
  `view=play&state=d41/d-wall&modules=${ALL_MODULES}&cmd=enterProvince:province=2&t=1`,
  'view=missions&state=g41/g-m3',
  `view=play&state=built/g41-site-foreign&${ENTER25}`,
  `view=magic-exact&state=v41/jag-follow&modules=${ALL_MODULES}&game=pause&cmd=enterProvince:province=25&t=700`,
  // этап 47: логово лам — все состояния, вход в 25; панель логова
  ...['fb47-lair', 'fb47-lair-slave', 'fb47-lair-slaves10', 'fb47-lair-free-driver', 'fb47-lair-driver', 'fb47-lair-driver9', 'fb47-lair-full2']
    .map(id => `view=play&state=built/${id}&${ENTER25}`),
  'view=panel-bld&state=built/fb47-lair-driver9&bld=629',
  // этап 48: груз отряда лам при входе — все состояния, вход в 25; лама приказом в склад
  ...['fb48-unit-cargo', 'fb48-enter-store', 'fb48-enter-nostore', 'fb48-build-cargo', 'fb48-leave-rest']
    .map(id => `view=play&state=built/${id}&${ENTER25}`),
  `view=play&state=built/fb48-lama-store&modules=${ALL_MODULES}&cmd=enterProvince:province=25&cmd=1@manToBuilding:tribe=0,province=25,men=280.,building=468&t=700`,
  // этап 50: хижины, носильщики, школа
  `view=play&state=built/fb50-hut-soldier&${ENTER25}`,
  `view=play&state=built/fb50-carriers&${ENTER25}`,
  `view=play&state=built/fb50-school-slots&${ENTER25}`,
  // этап 51: рамка М8, стена М11, Emulate, туман, призрак в руке, ягуары М2
  `view=play&state=r51/b-m8-frame&modules=${ALL_MODULES}`,
  `view=play&state=k51/k-wall&modules=${ALL_MODULES}&cmd=enterProvince:province=2&t=1`,
  'view=play&state=e51/e-win&modules=economy=original,combat=original,magic=original,realm=original,missions=original&cmd=enterProvince:province=25&cmd=1@provinceEmulate:tribe=0,province=25&t=2',
  `view=play&state=t51/fogwalk&modules=${ALL_MODULES}&cmd=enterProvince:province=25&t=3`,
  'view=tent-hand&state=built/k51-ghost&type=1&at=240,460',
  `view=play&state=ya51/m2&modules=${ALL_MODULES}&cmd=enterProvince:province=26&t=3`,
];

/** Адрес вида для дымового прогона (query без «?»). */
export function smokeAddress(view: string): string {
  return `view=${view}&${SMOKE_ADDRESS[view] ?? 'state=init'}`;
}
