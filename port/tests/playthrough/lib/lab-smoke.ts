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
};

/** Адрес вида для дымового прогона (query без «?»). */
export function smokeAddress(view: string): string {
  return `view=${view}&${SMOKE_ADDRESS[view] ?? 'state=init'}`;
}
