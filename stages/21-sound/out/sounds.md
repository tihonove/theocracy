# Звуки Prophecy: файл → событие

Сгенерировано `stages/21-sound/src/extract.ts` из `out/sound-table.json` — руками не править. Устройство звука и формулы —
[sound-code.md](sound-code.md), сопоставление с событиями порта — [events-gap.md](events-gap.md), допущения — [assumptions.md](assumptions.md).

Итого: 140 wav; звучат 123; не звучат 17 (объект сэмпла создаётся, но
проиграть его некому — файл и не открывается: загрузка ленивая, `cSystemMemory::Use` при Play); не загружаются кодом — 0.
Столбец «эталон»: ✅ — файл открыт игрой в партии эталона (`stages/0-oracle/out/prophecy-files.txt`, звук реально играл); пусто — в той партии не звучал.
Столбец «в записи»: ✅ — play/loop файла есть в журнале звуков эталона (`out/records/*.sound.log`, сценарии — [scenarios.md](scenarios.md)); имена записей.
Метки: все места вызова — 📖 (по коду, адреса theocracy.real); «событие порта» — ручная подпись (`src/annotations.tsv`), NEW: — события нет, UI: — точка вида/ввода.

## ambient

| файл | эталон | в записи | статус | как звучит (по коду) | где | событие порта |
|---|---|---|---|---|---|---|
| `ambient/erdo.wav` | ✅ | ✅ build-1, enter-31-1, march-work-1 (+4) | звучит | фон: петля местности 3 | 0x081d5310 FUN_081d5310 (cProvince.c:26343) | UI:provinceFrame |
| `ambient/mocsar2.wav` |  | ✅ scroll-1 | звучит | фон: петля местности 6 | 0x081d5310 FUN_081d5310 (cProvince.c:26343) | UI:provinceFrame |
| `ambient/opart.wav` |  | ✅ enter-22-1, scroll-1 | звучит | фон: петля местности 4 | 0x081d5310 FUN_081d5310 (cProvince.c:26343) | UI:provinceFrame |
| `ambient/rnd_for/bagoy1.wav` |  |  | **не звучит** | группа sequence 0x084c9fbc — обнулена в cProvince (FUN_081c80b0), не звучит | 0x081ed820 FUN_081ed430 (cProvince.c:40377) |  |
| `ambient/rnd_for/bagoy2.wav` |  |  | **не звучит** | группа sequence 0x084c9fbc — обнулена в cProvince (FUN_081c80b0), не звучит | 0x081ed820 FUN_081ed430 (cProvince.c:40377) |  |
| `ambient/rnd_pla/madar1.wav` |  |  | **не звучит** | группа sequence 0x084c9fa4 — обнулена в cProvince (FUN_081c80b0), не звучит<br>группа sequence 0x084c9fcc — обнулена в cProvince (FUN_081c80b0), не звучит | 0x081ed7f6 FUN_081ed430 (cProvince.c:40377)<br>0x081ed889 FUN_081ed430 (cProvince.c:40377) |  |
| `ambient/rnd_pla/madar2.wav` |  |  | **не звучит** | группа sequence 0x084c9fa4 — обнулена в cProvince (FUN_081c80b0), не звучит<br>группа sequence 0x084c9fcc — обнулена в cProvince (FUN_081c80b0), не звучит | 0x081ed7f6 FUN_081ed430 (cProvince.c:40377)<br>0x081ed889 FUN_081ed430 (cProvince.c:40377) |  |
| `ambient/rnd_pla/madar3.wav` |  |  | **не звучит** | группа sequence 0x084c9fa4 — обнулена в cProvince (FUN_081c80b0), не звучит<br>группа sequence 0x084c9fbc — обнулена в cProvince (FUN_081c80b0), не звучит<br>группа sequence 0x084c9fcc — обнулена в cProvince (FUN_081c80b0), не звучит | 0x081ed7f6 FUN_081ed430 (cProvince.c:40377)<br>0x081ed820 FUN_081ed430 (cProvince.c:40377)<br>0x081ed889 FUN_081ed430 (cProvince.c:40377) |  |
| `ambient/rnd_swa/mocsarr.wav` |  |  | **не звучит** | группа sequence 0x084c9fcc — обнулена в cProvince (FUN_081c80b0), не звучит | 0x081ed889 FUN_081ed430 (cProvince.c:40377) |  |
| `ambient/rnd_wat/tengerrnd.wav` |  |  | **не звучит** | группа sequence 0x084c9fb4 — обнулена в cProvince (FUN_081c80b0), не звучит | 0x081ed850 FUN_081ed430 (cProvince.c:40377) |  |
| `ambient/siksag2.wav` | ✅ | ✅ build-1, combat-1, dragon-1 (+13) | звучит | фон: петля местности 2 | 0x081d5310 FUN_081d5310 (cProvince.c:26343) | UI:provinceFrame |
| `ambient/wind1.wav` | ✅ | ✅ build-1, combat-1, dragon-1 (+12) | звучит | фон: петля местности 5 | 0x081d5310 FUN_081d5310 (cProvince.c:26343) | UI:provinceFrame |
| `ambient/wind2.wav` | ✅ | ✅ build-1, combat-1, dragon-1 (+10) | звучит | фон: петля местности 1<br>фон: петля местности 7<br>cBld_Vampire: звук работы (петля) | 0x081d5310 FUN_081d5310 (cProvince.c:26343)<br>0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | UI:provinceFrame, NEW:buildingSound |

## builds

| файл | эталон | в записи | статус | как звучит (по коду) | где | событие порта |
|---|---|---|---|---|---|---|
| `builds/banya.wav` |  |  | звучит | cBld_Quarry: звук работы (петля)<br>cBld_JadeMine: звук работы (петля)<br>cBld_GoldMine: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/barmuk2.wav` |  |  | звучит | cBld_Barrack1: звук работы (петля)<br>cBld_Barrackb2: звук работы (петля)<br>cBld_Barrackb1: звук работы (петля)<br>cBld_Barrackb3: звук работы (петля)<br>cBld_Barracka1: звук работы (петля)<br>cBld_Barracka2: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/boath.wav` |  |  | звучит | cBld_Boathouse: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/diszno.wav` |  |  | звучит | cBld_Ranch: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/epites2.wav` |  | ✅ build-1 | звучит | стройка любой постройки (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/fureszel.wav` | ✅ | ✅ work-loops-1 | звучит | cBld_Hut: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/harmor.wav` |  |  | звучит | cBld_Armourer: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/hosp.wav` |  |  | звучит | cBld_Hosp1: звук работы (петля)<br>cBld_Hosp2: звук работы (петля)<br>cBld_Hosp3: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/jaglair.wav` |  |  | звучит | группа sequence 0x084cec90<br>группа sequence 0x084cec90 | 0x08281271 cBld_Jaguarlair::ctorAt(?) (cBld_Jaguarlair.c:76)<br>0x0828141f cBld_Jaguarlair::ctorLoad(?) (cBld_Jaguarlair.c:127) | UI:provinceFrame |
| `builds/kovacs.wav` |  |  | звучит | cBld_Goldsmith1: звук работы (петля)<br>cBld_Blacksmith: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/moraj2.wav` |  |  | звучит | cBld_Bossbld: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/p1muk.wav` |  |  | звучит | cBld_PyramidA1: звук работы (петля)<br>cBld_Pyrama2: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/p2muk.wav` |  |  | звучит | cBld_Pyramb1: звук работы (петля)<br>cBld_Pyramb2: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/p3muk.wav` |  |  | звучит | cBld_Pyramc2: звук работы (петля)<br>cBld_Pyramc1: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/p4muk.wav` |  |  | звучит | cBld_Pyramd2: звук работы (петля)<br>cBld_Pyramd1: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/p5muk.wav` |  |  | звучит | cBld_Pyrame1: звук работы (петля)<br>cBld_Pyrame2: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |
| `builds/store.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+3) | звучит | cBld_Store1: звук работы (петля)<br>cBld_Mstore: звук работы (петля)<br>cBld_Store2: звук работы (петля)<br>cBld_Store3: звук работы (петля) | 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501) | NEW:buildingSound |

## events

| файл | эталон | в записи | статус | как звучит (по коду) | где | событие порта |
|---|---|---|---|---|---|---|
| `events/button1.wav` | ✅ | ✅ build-1, combat-1, dragon-1 (+15) | звучит | событие 9 (play)<br>событие 9 (play)<br>событие 9 (play)<br>событие 9 (play)<br>событие 9 (play)<br>интерфейс: 66 мест (кнопки/ползунки) | 0x081de7d1 FUN_081de5d0 (cProvince.c:32122)<br>0x081de85b FUN_081de5d0 (cProvince.c:32122)<br>0x081de8b6 FUN_081de5d0 (cProvince.c:32122)<br>0x081df69c FUN_081de5d0 (cProvince.c:32122)<br>0x081df6dd FUN_081de5d0 (cProvince.c:32122)<br>0x08066970 FUN_08066970 (cApplication.c:953); 0x08067640 FUN_08067640 (cApplication.c:1323); 0x0807f8b0 cVOExitButton::cVOExitButton(?) (cVOExitButton.c:14) | UI:select, UI:buttonPress |
| `events/button2.wav` |  |  | звучит | событие 6 (play)<br>событие 6 (play) | 0x081e018b FUN_081dfdb0 (cProvince.c:33036)<br>0x081e3897 FUN_081e2330 (cProvince.c:34432) | formation, UI:debugKeyN |
| `events/button3.wav` | ✅ | ✅ combat-1, enter-22-1, enter-31-1 (+3) | звучит | событие 7 (play)<br>событие 7 (play) | 0x081a954a FUN_081a9500 (cBigMap.c:1234)<br>0x081c1d57 FUN_081c1c30 (cProvince.c:15491) | UI:realmClick, NEW:orderAck |
| `events/cannot.wav` |  | ✅ build-1 | звучит | событие 11 (play) | 0x081e1738 FUN_081e0510 (cProvince.c:33443) | buildRefused |
| `events/dattack.wav` |  | ✅ dragon-1 | звучит | событие 29 (playVolume)<br>событие 29 (playVolume) | 0x081789a1 cDragon::vslot2() (cDragon.c:700)<br>0x08178bc8 cDragon::vslot2() (cDragon.c:700) | dragon:show, dragon:hide |
| `events/ddeath.wav` |  |  | звучит | событие 31 (playVolume) | 0x08178875 cDragon::vslot2() (cDragon.c:700) | dragon:die |
| `events/demolish.wav` |  |  | звучит | событие 12 (play) | 0x080fab76 cVOBldPanel::Notify(sVOMessage const &) (cVOBldPanel.c:2558) | demolish |
| `events/dragon.wav` |  | ✅ dragon-1 | звучит | событие 30 (playVolume) | 0x08178b64 cDragon::vslot2() (cDragon.c:700) | dragon:attack |
| `events/fopap.wav` |  |  | звучит | событие 25 (play) | 0x080f12bc cVOBldPyramid::Notify(sVOMessage const &) (cVOBldPyramid.c:653) | highPriest\|ceremony |
| `events/gbullet.wav` |  |  | звучит | событие 14 (playVolume)<br>событие 14 (playVolume) | 0x0825873f cBullet::vslot2() (cBullet.c:50)<br>0x08258ff0 cBullet::vslot2() (cBullet.c:50) | NEW:missileHit |
| `events/governor.wav` |  |  | звучит | событие 26 (play)<br>событие 26 (play) | 0x080edefe cVOBldPalace::Notify(sVOMessage const &) (cVOBldPalace.c:610)<br>0x080edf2d cVOBldPalace::Notify(sVOMessage const &) (cVOBldPalace.c:610) | UI:buttonPress+buyGovernor, UI:buttonPress+upgradePalace |
| `events/gun.wav` |  |  | **не звучит** | загружается (0x086482b4 0x081a3d30 FUN_081a3d30 (cCDPlayer.c:361)), но ни одного обращения к сэмплу/ячейке, кроме загрузки и деструктора |  |  |
| `events/karavan.wav` |  |  | **не звучит** | загружается (0x08648290 0x081a3d30 FUN_081a3d30 (cCDPlayer.c:361)), но ни одного обращения к сэмплу/ячейке, кроме загрузки и деструктора |  |  |
| `events/level1.wav` |  |  | **не звучит** | загружается (0x08648288 0x081a3d30 FUN_081a3d30 (cCDPlayer.c:361)), но ни одного обращения к сэмплу/ячейке, кроме загрузки и деструктора |  |  |
| `events/message1.wav` | ✅ |  | звучит | сообщение 2 message_build_complette → событие 1<br>сообщение 3 message_starving → событие 1<br>сообщение 4 message_storefull → событие 1<br>сообщение 5 message_manrest → событие 1<br>сообщение 6 message_noresource → событие 1<br>сообщение 7 message_notenoughresource → событие 1<br>сообщение 8 message_noslaveresource → событие 1<br>сообщение 9 message_noworkerbuild → событие 1<br>сообщение 10 message_chnatural → событие 1<br>сообщение 11 message_unitarrive → событие 1<br>сообщение 12 message_unitnofood → событие 1<br>сообщение 13 message_unitstarving → событие 1<br>сообщение 14 message_unitwait → событие 1<br>сообщение 15 message_unitdie → событие 1<br>сообщение 16 message_unitnores → событие 1<br>сообщение 17 message_mineempty → событие 1 | 0x08069f40 FUN_08069f40 (_other/08060000-0806ffff.c:2381) | realmMessage\|economyMessage |
| `events/parancs1.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | событие 20 (playVolume)<br>группа random 0x085bfe60 | 0x081e0408 FUN_081dfdb0 (cProvince.c:33036)<br>0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | formation, NEW:orderAck |
| `events/parancs10.wav` | ✅ | ✅ march-work-1, march-work-2 | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs11.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs12.wav` | ✅ | ✅ march-work-1, march-work-2 | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs13.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs14.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs15.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs16.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs17.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs18.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs19.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs2.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs20.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs3.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | событие 21 (playVolume)<br>группа random 0x085bfe60 | 0x081e0162 FUN_081dfdb0 (cProvince.c:33036)<br>0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | formation, NEW:orderAck |
| `events/parancs4.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | событие 19 (playVolume)<br>группа random 0x085bfe60 | 0x081e0408 FUN_081dfdb0 (cProvince.c:33036)<br>0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | formation, NEW:orderAck |
| `events/parancs5.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/parancs6.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | событие 22 (playVolume)<br>группа random 0x085bfe60 | 0x081e0162 FUN_081dfdb0 (cProvince.c:33036)<br>0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | formation, NEW:orderAck |
| `events/parancs7.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | событие 23 (playVolume)<br>группа random 0x085bfe60 | 0x081e0162 FUN_081dfdb0 (cProvince.c:33036)<br>0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | formation, NEW:orderAck |
| `events/parancs8.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | событие 24 (playVolume)<br>группа random 0x085bfe60 | 0x081e0162 FUN_081dfdb0 (cProvince.c:33036)<br>0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | formation, NEW:orderAck |
| `events/parancs9.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 (+1) | звучит | группа random 0x085bfe60 | 0x080ab7ec FUN_080ab6f0 (cMan.c:16595) | NEW:orderAck |
| `events/place.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 | звучит | событие 10 (play) | 0x081e13c5 FUN_081e0510 (cProvince.c:33443) | build |
| `events/tamadas.wav` |  |  | звучит | сообщение 0 message_attack → событие 3<br>сообщение 1 message_unitattack → событие 3 | 0x08069f40 FUN_08069f40 (_other/08060000-0806ffff.c:2381) | realmMessage\|economyMessage |
| `events/tilt3.wav` |  |  | **не звучит** | загружается (0x086482a0 0x081a3d30 FUN_081a3d30 (cCDPlayer.c:361)), но ни одного обращения к сэмплу/ячейке, кроме загрузки и деструктора |  |  |
| `events/timestop1.wav` |  |  | звучит | сообщение 2 message_build_complette → событие 5<br>сообщение 3 message_starving → событие 5<br>сообщение 4 message_storefull → событие 5<br>сообщение 5 message_manrest → событие 5<br>сообщение 6 message_noresource → событие 5<br>сообщение 7 message_notenoughresource → событие 5<br>сообщение 8 message_noslaveresource → событие 5<br>сообщение 9 message_noworkerbuild → событие 5<br>сообщение 10 message_chnatural → событие 5<br>сообщение 11 message_unitarrive → событие 5<br>сообщение 12 message_unitnofood → событие 5<br>сообщение 13 message_unitstarving → событие 5<br>сообщение 14 message_unitwait → событие 5<br>сообщение 15 message_unitdie → событие 5<br>сообщение 16 message_unitnores → событие 5<br>сообщение 17 message_mineempty → событие 5 | 0x08069f40 FUN_08069f40 (_other/08060000-0806ffff.c:2381) | realmMessage\|economyMessage |
| `events/walldest.wav` |  |  | звучит | событие 28 (play) | 0x082156c2 cWallDestruct::cWallDestruct(?) (cWallDestruct.c:14) | wallDestroyed |

## gadgets

| файл | эталон | в записи | статус | как звучит (по коду) | где | событие порта |
|---|---|---|---|---|---|---|
| `gadgets/click.wav` |  |  | **не звучит** | загружается (0x085bd640 0x08130ec0 FUN_08130ec0 (cVOMainBitmap.c:292)), но ни одного обращения к сэмплу/ячейке, кроме загрузки и деструктора |  |  |
| `gadgets/slider3.wav` | ✅ | ✅ build-1, march-work-1, march-work-2 | звучит | событие 15 (playLoopVolume)<br>событие 15 (playLoopVolume)<br>событие 15 (playLoopVolume)<br>интерфейс: 3 мест (кнопки/ползунки) | 0x080fd2e7 cVOSidePanel::vslot2() (cVOSidePanel.c:983)<br>0x080fd320 cVOSidePanel::vslot2() (cVOSidePanel.c:983)<br>0x080fd374 cVOSidePanel::vslot2() (cVOSidePanel.c:983)<br>0x08166950 FUN_08166950 (cRealmMenu.c:82); 0x081a3d30 FUN_081a3d30 (cCDPlayer.c:361); 0x081ae4d0 FUN_081ae4d0 (cVOTime.c:16) | UI:sidePanel, UI:sliderDrag |

## men

| файл | эталон | в записи | статус | как звучит (по коду) | где | событие порта |
|---|---|---|---|---|---|---|
| `men/archer/die24.wav` |  | ✅ dragon-1 | звучит | cMan_Governor (каста 7) группа 1: mananim/governor_die.idx#0<br>cMan_Builder (каста 8) группа 1: mananim/builder_die.idx#0<br>cMan_ChPriest (каста 27) группа 2: mananim/chpriest_die.idx#0<br>cMan_Kezmuves (каста 14) группа 1: mananim/craftsman_die.idx#0<br>cMan_LamaDriver (каста 30) группа 1: mananim/lamadriver_die.idx#0<br>cMan_Farmer (каста 15) группа 1: mananim/farmer_die.idx#0<br>cMan_Agyus (каста 16) группа 2: mananim/gun_die.idx#0<br>cMan_Musketas (каста 18) группа 2: mananim/musketeer_die.idx#0<br>cMan_MainMusketeer (каста 37) группа 2: mananim/bigmusketeer_die.idx#0<br>cMan_Woodc (каста 19) группа 1: mananim/woodc_die.idx#0<br>cMan_Miner (каста 20) группа 1: mananim/miner_die.idx#0<br>cMan_Slave (каста 25) группа 1: mananim/slave_die.idx#0, mananim/slavecorn_die.idx#0, mananim/slavefish_die.idx#0, mananim/slavegold_die.idx#0, mananim/slavejade_die.idx#0, mananim/slavemeat_die.idx#0, mananim/slavestone_die.idx#0, mananim/slavewood_die.idx#0<br>cMan_Trader (каста 32) группа 1: mananim/trader_die.idx#0<br>cMan_Archer_Hero (каста 35) группа 2: mananim/heroar_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/archer/ijpend3.wav` |  |  | звучит | cMan_Archer (каста 6) группа 1: mananim/archer_shoot.idx#18<br>cMan_Archer_Hero (каста 35) группа 1: mananim/heroar_shoot.idx#19 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/chpriest/papcsoda.wav` |  |  | звучит | cMan_ChPriest (каста 27) группа 1: mananim/chpriest_cast.idx#4 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/cmdr/cmdrdie.wav` |  |  | **не звучит** | загружается (0x085c04c0 0x08141f30 FUN_08141f30 (_other/08140000-0814ffff.c:5)), но ни одного обращения к сэмплу/ячейке, кроме загрузки и деструктора |  |  |
| `men/death/death11.wav` |  | ✅ dragon-1 | звучит | cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/death/death12.wav` |  | ✅ dragon-1 | звучит | cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/death/death13.wav` |  | ✅ dragon-1 | звучит | cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/death/death14.wav` |  | ✅ dragon-1 | звучит | cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/death/death15.wav` |  | ✅ combat-1, dragon-1 | звучит | cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/death/death16.wav` |  | ✅ dragon-1 | звучит | cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/death/death17.wav` |  | ✅ dragon-1 | звучит | cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/death/death18.wav` |  | ✅ dragon-1 | звучит | cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/death/death19.wav` |  | ✅ dragon-1 | звучит | cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/death/die22.wav` |  | ✅ dragon-1 | звучит | cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/dkiller/dkdie.wav` |  |  | звучит | cMan_Dragonkiller (каста 40) группа 2: mananim/dragonkiller_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/dkiller/katapult.wav` |  |  | звучит | cMan_Dragonkiller (каста 40) группа 1: mananim/dragonkiller_shoot.idx#21 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/gun/gun3.wav` |  |  | звучит | cMan_Agyus (каста 16) группа 1: mananim/gun_shoot.idx#16 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/jaguar/animal3.wav` |  |  | звучит | cMan_Jaguar (каста 2) группа 2: mananim/jaguar_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/jaguar/jagatt.wav` |  |  | звучит | cMan_Jaguar (каста 2) группа 1: mananim/jaguar_hit.idx#4 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/lama/ldie.wav` |  |  | звучит | cMan_Lama (каста 28) группа 1: mananim/lamaempty_die.idx#0, mananim/lamaloaded_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/musket/gun1.wav` |  |  | звучит | cMan_MainMusketeer (каста 37) группа 1: mananim/bigmusketeer_shoot.idx#9 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/musket/gun2.wav` |  |  | звучит | cMan_Musketas (каста 18) группа 1: mananim/musketeer_shoot.idx#9 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/para.wav` |  |  | звучит | человек ослеплён/парализован (blindTimer), петля по таймеру | cMan::ctorNew 0x8093df0 (this->aoSample=&DAT_085c0280, aoPriority=500); играет cMan::Process 0x80a0c60 @0x80a129d (blindTimer) | NEW:manBlind |
| `men/shadow/shadow.wav` |  | ✅ combat-1, spell-moon1-1, spell-sun1-1 | звучит | cMan_Shadow (каста 3) группа 1: mananim/shadow_hit.idx#5<br>cMan_Stonewarrior (каста 4) группа 1: mananim/stone_hit.idx#8<br>cMan_Stonewarrior (каста 4) группа 1: mananim/stone_hit.idx#8<br>cMan_Swordsman (каста 26) группа 1: mananim/swordsman_hit.idx#9<br>cMan_Swordsman (каста 26) группа 1: mananim/swordsman_hit.idx#9 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/spearman/darda2.wav` |  |  | звучит | cMan_Spearman (каста 1) группа 1: mananim/spearman_hit.idx#6, mananim/spearman_shoot.idx#15<br>cMan_Comm1 (каста 10) группа 1: mananim/commander_hit.idx#7<br>cMan_MoJaguar (каста 29) группа 1: mananim/moj_hit.idx#0<br>cMan_Spearman_Hero (каста 34) группа 1: mananim/herosp_hit.idx#5, mananim/herosp_shoot.idx#6 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/spearman/die23.wav` |  | ✅ dragon-1 | звучит | cMan_JudasPriest (каста 0) группа 1: mananim/sunpriest_die.idx#0<br>cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Comm1 (каста 10) группа 2: mananim/commander_die.idx#0<br>cMan_MoJaguar (каста 29) группа 2: mananim/moj_die.idx#0<br>cMan_JudasPriest2 (каста 21) группа 1: mananim/moonpriest_die.idx#0<br>cMan_JudasPriest3 (каста 22) группа 1: mananim/starpriest_die.idx#0<br>cMan_JudasPriest4 (каста 23) группа 1: mananim/naturepriest_die.idx#0<br>cMan_JudasPriest5 (каста 24) группа 1: mananim/soulpriest_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0<br>cMan_Spearman_Hero (каста 34) группа 2: mananim/herosp_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/stone/stone.wav` |  |  | **не звучит** | загружается (0x085c0340 0x08141f30 FUN_08141f30 (_other/08140000-0814ffff.c:5)), но ни одного обращения к сэмплу/ячейке, кроме загрузки и деструктора |  |  |
| `men/swordsm/die21.wav` |  | ✅ dragon-1, spell-moon1-1, spell-sun1-1 | звучит | cMan_Spearman (каста 1) группа 2: mananim/spearman_die.idx#0<br>cMan_Shadow (каста 3) группа 2: mananim/shadow_die.idx#0<br>cMan_Stonewarrior (каста 4) группа 2: mananim/stone_die.idx#0<br>cMan_Archer (каста 6) группа 2: mananim/archer_die.idx#0<br>cMan_Cortes (каста 13) группа 2: mananim/cortes_die.idx#0<br>cMan_Lovas (каста 17) группа 2: mananim/knight_die.idx#0<br>cMan_MainKnight (каста 36) группа 2: mananim/bigknight_die.idx#0<br>cMan_Spy (каста 31) группа 1: mananim/spy_die.idx#0<br>cMan_Swordsman (каста 26) группа 2: mananim/swordsman_die.idx#0<br>cMan_Swordsman_Hero (каста 33) группа 2: mananim/herosw_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/swordsm/suhint2.wav` |  | ✅ spell-moon1-1, spell-sun1-1 | звучит | cMan_Stonewarrior (каста 4) группа 1: mananim/stone_hit.idx#8<br>cMan_Cortes (каста 13) группа 1: mananim/cortes_hit.idx#5<br>cMan_Lovas (каста 17) группа 1: mananim/knight_hit.idx#12<br>cMan_MainKnight (каста 36) группа 1: mananim/bigknight_hit.idx#12<br>cMan_Swordsman (каста 26) группа 1: mananim/swordsman_hit.idx#9<br>cMan_Swordsman_Hero (каста 33) группа 1: mananim/herosw_hit.idx#7 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/swordsm/suhint3.wav` |  | ✅ spell-moon1-1, spell-sun1-1 | звучит | cMan_Stonewarrior (каста 4) группа 1: mananim/stone_hit.idx#8<br>cMan_Swordsman (каста 26) группа 1: mananim/swordsman_hit.idx#9 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/swordsm/suhint4.wav` |  | ✅ combat-1, spell-moon1-1, spell-sun1-1 | звучит | cMan_Stonewarrior (каста 4) группа 1: mananim/stone_hit.idx#8<br>cMan_Swordsman (каста 26) группа 1: mananim/swordsman_hit.idx#9 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/swordsm/suhint5.wav` |  | ✅ combat-1, spell-moon1-1, spell-sun1-1 | звучит | cMan_Stonewarrior (каста 4) группа 1: mananim/stone_hit.idx#8<br>cMan_Swordsman (каста 26) группа 1: mananim/swordsman_hit.idx#9 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/vampir/vampatt.wav` |  |  | звучит | cMan_Vampire (каста 38) группа 1: mananim/vampire_cast.idx#6<br>cMan_BigVampire (каста 39) группа 1: mananim/bigvampire_cast.idx#6 | FUN_0809fec0 PlayManSound | NEW:manSound |
| `men/vampir/vampdie.wav` |  |  | звучит | cMan_Vampire (каста 38) группа 2: mananim/vampire_die.idx#0<br>cMan_BigVampire (каста 39) группа 2: mananim/bigvampire_die.idx#0 | FUN_0809fec0 PlayManSound | NEW:manSound |

## spells

| файл | эталон | в записи | статус | как звучит (по коду) | где | событие порта |
|---|---|---|---|---|---|---|
| `spells/mo0conc.wav` |  | ✅ spell-moon1-1 | звучит | cSpell_Moon1 фаза 0<br>cSpell_Moon2 фаза 0<br>cSpell_Moon3 фаза 0<br>cSpell_Moon4 фаза 0<br>cSpell_Moon5 фаза 0<br>cSpell_Moon6 фаза 0 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/mo1/mo1end.wav` |  | ✅ spell-moon1-1 | звучит | cSpell_Moon1 фаза 3 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/mo2/mo2alive.wav` |  |  | звучит | cSpell_Moon2 фаза 2 (петля)<br>cSpell_Moon2 фаза 3 (петля)<br>cSpell_Moon2 фаза 4<br>cSpell_Moon4 фаза 3 (петля)<br>cSpell_Stars4 ячейка 2 — фаза 2 классом не ставится<br>cSpell_Stars4 фаза 3 (петля)<br>cSpell_Stars4 фаза 4<br>cSpell_Nature2 ячейка 2 — фаза 2 классом не ставится<br>cSpell_Nature2 фаза 3 (петля)<br>cSpell_Nature2 фаза 4 | FUN_08158d30 SetPhase → FUN_08159430<br>0x0826a240 cSpell_Stars4::cSpell_Stars4(?) (cSpell_Stars4.c:24)<br>0x0826d2b0 cSpell_Nature2::cSpell_Nature2(?) (cSpell_Nature2.c:24) | NEW:spellPhase |
| `spells/mo3/mo3alive.wav` |  |  | звучит | cSpell_Moon3 фаза 2 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/mo5/mo5alive.wav` |  |  | звучит | cSpell_Moon5 фаза 3 (петля)<br>cSpell_Stars6 фаза 3 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/mo6/mo6fly.wav` |  |  | звучит | cSpell_Moon6 фаза 3 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/na0conc.wav` |  |  | звучит | cSpell_Nature1 фаза 0<br>cSpell_Nature2 фаза 0<br>cSpell_Nature3 фаза 0<br>cSpell_Nature4 фаза 0<br>cSpell_Nature5 фаза 0<br>cSpell_Nature6 фаза 0 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/na1/na1fly.wav` |  |  | звучит | cSpell_Nature1 фаза 3 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/na3/na3fly.wav` |  |  | звучит | cSpell_Nature3 фаза 3 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/na4/na4fly.wav` |  |  | **не звучит** | cSpell_Nature4 ячейка 3 — фаза 3 классом не ставится | 0x0826ede0 cSpell_Nature4::cSpell_Nature4(?) (cSpell_Nature4.c:24) |  |
| `spells/na5/na5alive.wav` |  |  | звучит | cSpell_Nature5 фаза 3 (петля)<br>cSpell_Soul2 фаза 3 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/na6/na6fly.wav` |  |  | звучит | cSpell_Nature6 фаза 3 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/so0conc.wav` |  |  | звучит | cSpell_Soul1 фаза 0<br>cSpell_Soul2 фаза 0<br>cSpell_Soul3 фаза 0<br>cSpell_Soul4 фаза 0<br>cSpell_Soul5 фаза 0<br>cSpell_Soul6 фаза 0 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/so1/so1aliv.wav` |  |  | звучит | cSpell_Soul1 фаза 2 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/so1/so1fly.wav` |  |  | звучит | cSpell_Soul1 фаза 1<br>cSpell_Soul6 ячейка 3 — фаза 3 классом не ставится | FUN_08158d30 SetPhase → FUN_08159430<br>0x08278fe0 cSpell_Soul6::cSpell_Soul6(?) (cSpell_Soul6.c:24) | NEW:spellPhase |
| `spells/so3/so3alive.wav` |  |  | звучит | cSpell_Soul3 фаза 3 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/so4/so4fly.wav` |  |  | звучит | cSpell_Soul4 фаза 2 (петля)<br>cSpell_Soul4 фаза 3 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/so5/so5fly.wav` |  |  | звучит | cSpell_Nature6 фаза 2 (петля)<br>cSpell_Soul5 фаза 3 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/st0conc.wav` |  |  | звучит | cSpell_Stars1 фаза 0<br>cSpell_Stars2 фаза 0<br>cSpell_Stars3 фаза 0<br>cSpell_Stars4 фаза 0<br>cSpell_Stars5 фаза 0<br>cSpell_Stars6 фаза 0 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/st1/st1fly.wav` |  |  | звучит | cSpell_Stars1 фаза 3 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/st2/st2alive.wav` |  |  | звучит | cSpell_Stars2 фаза 3 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/st3/st3alive.wav` |  |  | звучит | cSpell_Stars3 фаза 2 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/st5/st5alive.wav` |  |  | звучит | cSpell_Stars5 фаза 3 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/su0conc.wav` |  | ✅ spell-sun1-1 | звучит | cSpell_Sun1 фаза 0<br>cSpell_Sun2 фаза 0<br>cSpell_Sun3 фаза 0<br>cSpell_Sun4 фаза 0<br>cSpell_Sun5 фаза 0<br>cSpell_Sun6 фаза 0 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/su1/su1end.wav` |  | ✅ spell-sun1-1 | звучит | cSpell_Sun1 фаза 3 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/su1/su1fly.wav` |  | ✅ spell-sun1-1 | звучит | cSpell_Sun1 фаза 2 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/su2/su2alive.wav` |  |  | звучит | cSpell_Sun2 фаза 2 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/su2/su2fly.wav` |  |  | звучит | cSpell_Sun2 фаза 3 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/su3/su3alive.wav` |  |  | звучит | cSpell_Sun3 фаза 2 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/su3/su3end.wav` |  |  | **не звучит** | cSpell_Sun3 ячейка 4 — фаза 4 классом не ставится | 0x0825e700 cSpell_Sun3::cSpell_Sun3(?) (cSpell_Sun3.c:24) |  |
| `spells/su4/su4alive.wav` |  |  | звучит | cSpell_Sun4 фаза 3 (петля) | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/su4/su4fly.wav` |  |  | **не звучит** | cSpell_Sun4 ячейка 2 — фаза 2 классом не ставится | 0x0825f2b0 cSpell_Sun4::cSpell_Sun4(?) (cSpell_Sun4.c:24) |  |
| `spells/su5/su5end.wav` |  |  | звучит | cSpell_Sun5 фаза 3 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
| `spells/su6/su6end.wav` |  |  | звучит | cSpell_Sun6 фаза 3 | FUN_08158d30 SetPhase → FUN_08159430 | NEW:spellPhase |
