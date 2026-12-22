# Этап 88 — как запустить (тактика врага при вторжении)

Нужны файлы игры и записи из `~/workspace/theocracy/work/`. Дев-сервер — из `port/`:

```
npx vite --port 5410
```

## Замечание 57: что посмотреть

Две сцены рядом — ответ на вопрос «почему враг приходит по несколько человек». Обе равны записи оригинала кадр в кадр.

1. **С боевым ИИ — кучей.** p30: на войско игрока идёт плотная толпа, 117 человек первой волной. Адрес — ниже, в списке.
2. **Без боевого ИИ — по частям.** Провинции 5 и 26 при первом входе: боевой ИИ запрещён миссией, и в оригинале тоже. Войску дан тот же приказ, что при съёмке, он уже в адресе.
   - **p5a.** Лучше видно: враги выходят на мост по нескольку человек, всего дошло 18 из 155. Первый контакт — такт 110:
     `http://localhost:5410/?view=combat&state=e88/p5a&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=5&cmd=71@manMove:tribe=0,province=5,men=2680.,x=66,y=208&cmd=71@manMove:tribe=0,province=5,men=2638.,x=67,y=210&cmd=71@manMove:tribe=0,province=5,men=1625.,x=73,y=213&cmd=71@manMove:tribe=0,province=5,men=1795.,x=73,y=221&cmd=71@manMove:tribe=0,province=5,men=1620.,x=73,y=207&t=285&x=1152&y=1750`
   - **p26a.** Лес, людей видно по флажкам; волны 6, 5, 5 и 1, дошло 17 из 229. Первый контакт — такт 211:
     `http://localhost:5410/?view=combat&state=e88/p26a&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=26&cmd=85@manMove:tribe=0,province=26,men=331.,x=88,y=175&cmd=85@manMove:tribe=0,province=26,men=760.,x=93,y=178&cmd=85@manMove:tribe=0,province=26,men=2837.,x=87,y=173&cmd=85@manMove:tribe=0,province=26,men=2847.,x=93,y=186&cmd=85@manMove:tribe=0,province=26,men=1816.,x=93,y=172&t=788&x=2384&y=1580`

## Посмотреть бой в лаборатории

Каждый адрес открывает бой сразу на пике. В этом списке войско игрока вошло и стоит без приказов, враг пришёл сам. Загрузка — 10–40 секунд.

- **p30.** Широкое место: на войско игрока идёт плотная толпа, рядом 115 врагов. Самая наглядная сцена:
  `http://localhost:5410/?view=combat&state=e88/p30&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=30&t=1000&x=5440&y=1630`
- **h35.** Самый узкий проход: 126 врагов у войска игрока. Бой в лесу, людей видно по флажкам:
  `http://localhost:5410/?view=combat&state=e88/h35&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=35&t=2300&x=576&y=1510`
- **p0.** Провинция 0: рядом 65 врагов; первые подходили по одному-двое:
  `http://localhost:5410/?view=combat&state=e88/p0&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=0&t=1800&x=4544&y=2850`
- **h12.** Провинция 12, вторжение самого человека:
  `http://localhost:5410/?view=combat&state=e88/h12&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=12&t=3000&x=7408&y=4200`
- **p41.** Провинция 41, нейтралы:
  `http://localhost:5410/?view=combat&state=e88/p41&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=41&t=800&x=7536&y=1260`
- **hero.** Герой с 4 мечниками:
  `http://localhost:5410/?view=combat&state=e88/hero&modules=economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original&cmd=enterProvince:province=40&t=1600&x=2528&y=730`

- «пуск» — смотреть дальше. С начала — `t=1` вместо такта в адресе; первый контакт в p30 на такте 732, в p0 — 1238, в h35 — 1668.
- `x`, `y` — камера. Лаборатория убирает их из адресной строки: чтобы открыть снова, берите адрес отсюда.
- Без `modules=…` лаборатория ставит заглушки, и враг не пойдёт.
- Адреса считает `src/address88.ts`.
- В `e88/p26a` и `e88/p5a` без приказа войску враг не выходит — поэтому он вписан в адрес.

## Сыграть самому

1. Откройте `http://localhost:5410/?view=play&state=e88/p30` и нажмите «сохранить .tsg».
2. На `/play.html` выберите файл в «свой .tsg в слот», затем Load → этот слот.
3. Правый щелчок по провинции 30. Так же с другими сценами, провинция — в таблице `research-oracle.md`, «Сцены».

## Прогнать сверки

Из `port/`:

```
npx vitest run tests/enemy-88-oracle.test.ts     # порт против записей эталона, кадр в кадр
npx vitest run tests/enemy-88-fixes.test.ts      # правки по одной
npx vitest run tests/enemy-88-lab.test.ts        # состояния e88/* в лаборатории
npx vitest run tests/late-missions.test.ts tests/b41-missions.test.ts   # бои миссий
```

## Переснять эталон

Команды — `research-oracle.md`, «Как снять заново». Одна сцена — 5–20 минут, эталон под блокировкой.
