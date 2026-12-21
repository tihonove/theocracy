# Этап 86 — допущения

Пометки: ✅ эталон, 📖 код, ❓ предположение.

## Б. Звук нажатия кнопок (разбор — `research-b.md`)

- ✅ Без звука нажатия (button1 srv 0), запись `b86-sound-1`: Governor панели дворца (щелчок — только governor.wav),
  Settings и Diplomacy верхней полосы Realm, флажки и радио окна Settings, Exit и Limit окна Province Info.
  Со звуком (контроль): Ok Settings, Close дипломатии, Info и Storage полосы Realm.
- 📖 Без звука нажатия только по коду (нет `SetSoundSrv` у объекта кнопки), эталоном не сверено: кнопка письма Realm
  (cVOLetterButton), Transportation Panel — pinfo, «выбросить», цены, «есть», «туда/сюда» (FUN_08196c70), TeamHandler —
  строи и шаблоны (FUN_08180230). Окна открываются только в ходе партии (письмо, караван, отряд с командиром) — сценарий
  эталона для них не собирался.
- 📖 Со звуком нажатия по коду (порт не менялся): Ceremony и Sacrifice пирамиды (cVOBldPyramid::vslot6 — `SetSoundSrv` при
  подключении кнопки), кнопки окна дипломатии (cDButton / cTextButton с сервером), Exit Transportation и TeamHandler,
  ящики cVOValueBox, Caravan Command, окна выхода, паузы, итогов боя, миссий, Load/Save, Message History.
