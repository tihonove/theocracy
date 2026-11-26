# Этап 25 — что можно запустить и посмотреть

## Живая карта в лаборатории (критерий 4)
Всё — из `port/`: `npm run dev` (у человека — окно tmux `play`, порт **5180**). Лаборатория `/`, виды `anim-*`.
Один шаг лаборатории с `dt=83333` (по умолчанию) = один кадр провинции: анимации идут по кнопкам «шаг»/«пуск», скорость —
общая кнопка лаборатории; на паузе стоят. Провинция должна быть открыта командой входа (`cmd=enterProvince:…`) — иначе
часов анимаций нет и карта неподвижна (так же открывается на заглушках всех модулей: убрать `modules=…` и `cmd=…`).

Префикс: `http://localhost:5180/?`

| вид | адрес (префикс + …) | что видно |
|---|---|---|
| вода | `view=anim-water&state=built/anim-water-25&modules=combat=original&cmd=enterProvince:province=25&t=12` | вода у берега 25 «течёт» (тайлы tablejo по счётчику воды), рыбы jump1, утки; справа — счётчик воды и сдвиг тайла |
| анимации карты | `view=anim-map&state=built/anim-swarm-25&modules=combat=original&cmd=enterProvince:province=25&t=12` | рой raj1 (режим Alfa — полупрозрачно); справа — объекты cMapAnim в окне: спрайт, режим, кадр |
| птицы | `view=anim-birds&state=built/anim-edge-25&modules=combat=original&cmd=enterProvince:province=25&t=12` | птицы и «ящерицы/змеи» (вид 5) у угла карты: уходят за край и появляются с другой стороны; справа — птицы в окне |
| постройки | `view=anim-bld&state=built/anim-build-25&modules=economy=original,combat=original&cmd=enterProvince:province=25&t=12` | стройка лесопилки: рабочие на лесах (слои 0, 1); камера — на постройке с включённым слоем; справа — включённые слои |
| вспышки/взрывы | `view=anim-boom&state=built/anim-cannon&modules=combat=original&cmd=enterProvince:province=25&t=272` | пушка выстрелила (вспышка gunshoot, сложение), ядро долетело — взрыв gunboom в толпе; справа — узлы cAnimUFO (кадр, шаг, точка, «ждёт») |
| жрец в фазе 0 | `view=anim-priest&state=built/anim-priest&modules=combat=original,magic=original&cmd=enterProvince:province=25&t=12` | жрец Sun сам начал Sacred Fire по врагу и в фазе 0 играет `*_cast`; объект заклинания в фазе 0 не рисуется; справа — doing, кадр анимации, фаза |

Другие состояния этапа (тот же вид, другой `state`):
- `view=anim-birds&state=built/anim-far-25&modules=combat=original&cmd=enterProvince:province=25&t=12` — дальний вид: птицы
  шагают, но не рисуются, вода стоит (кадр не меняется);
- `view=anim-map&state=built/anim-swarm-15&modules=combat=original&cmd=enterProvince:province=15&t=12` — провинция 15: рой и рыбы;
- `view=anim-map&state=built/anim-map-22&modules=combat=original&cmd=enterProvince:province=22&t=12` — провинция 22: рыбаки, дым, мост;
- `view=anim-water&state=built/anim-water-25&…` с `x=…&y=…` — своя камера (у всех видов: `prov`, `x`, `y`, `v` — как у вида `province`);
- `view=anim-bld&state=built/anim-farms-25&modules=combat=original&cmd=enterProvince:province=25&t=12` — фермы с рабами внутри
  (слои «работает» 6/7);
- `view=anim-bld&state=built/anim-barrack-25&modules=combat=original&cmd=enterProvince:province=25&t=12` — казарма Barrack1
  учит мечников, 2 раба внутри: слои 9, 10 (свой vslot6 казармы, как сцена эталона r25);
- `view=anim-bld&state=built/anim-mine-22&modules=combat=original&cmd=enterProvince:province=22&t=12` — золотая шахта
  провинции 22: слой gold.spn горит всегда (свой vslot6 шахт, как m22);
- `view=anim-boom&state=built/anim-musket&modules=combat=original&cmd=enterProvince:province=25&t=243` — мушкетёр: вспышка
  musketshoot и взрыв musketboom; `state=built/anim-mainmusket` — ведущий мушкетёр (своя таблица смещений вспышки).

Вспышки и взрывы в **игре** (вид `combat`, страница игры) пока не рисуются: сборка спрайтов ufoList — файл этапа 24
(`app/magic-view.ts`), подключение записано в его «Входящие». В виде `anim-boom` они видны без правки `app/`.

## Тесты
```
cd port
npx playwright test tests/e2e/anim-lab.spec.ts --project dev   # браузер: 6 видов anim-* (+ дальний вид, заглушки), кадр не пустой и меняется
E2E_PORT=5346 npx playwright test -c playwright.anim-timing.config.ts   # темп на сцене с водой (2 × 35 с), out/timing.md
npx vitest run tests/anim-lab.test.ts tests/anim-ufo.test.ts tests/anim-map.test.ts tests/anim-birds.test.ts tests/anim-bld.test.ts
npx vitest run tests/anim-oracle.test.ts       # против эталона (нужен work/25-animations, манифест out/manifest-oracle.sha256)
```
Сцены эталона пересоздаются `python3 -I stages/25-animations/src/anim_oracle.py w25 h25 k25 g25 c25 manifest` (scenarios.md).
