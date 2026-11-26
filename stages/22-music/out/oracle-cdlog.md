# Журнал CD эталона

Коротко: `stages/0-oracle/out/run … --cdlog` → `cd.log` в каталоге прогона: строка на каждый ioctl привода CD (после эмуляции
`dspshim`, с её ответом) и на смену режима/флажка `cCDPlayer`, замеченную в начале кадра. Снимать с `--env THEO_CD_TIMEEND=1`
(иначе эмуляция не сообщает конец дорожки — см. ниже). Записи этапа — [`records/`](records/), скрипт —
[`../src/cdlog.py`](../src/cdlog.py), разбор музыки — [`music-code.md`](music-code.md).

## Как устроено

CD-audio эталону эмулирует `dspshim` (этап 0, `stages/0-oracle/src/env/shim/dspshim.c`): игра открывает `/dev/cdrom`, ioctl на этом
дескрипторе отвечает подмена (таблица дорожек `/etc/cdtracks.txt` из `.mds`; звук — дочерний процесс, без `/dev/cdaudio` — тишина по
времени). Правки этапа 22 (обратно совместимые, во «Входящих» этапа 0):

| что | где | без переменной |
|---|---|---|
| `THEO_CDLOG=путь` — журнал: `cdlog_ioctl` в `cd_ioctl` (каждый ioctl CD) и `cdlog_frame` в перехвате `cScreen::BeginRefresh` | `dspshim.c`, конец файла | не пишет ничего |
| `--cdlog` у `out/run`: `THEO_CDLOG=/tmp/cd.log`, файл → `cd.log` прогона | `src/oracle/run.py` | — |
| `THEO_CD_TIMEEND=1` — `poll_player` завершает дорожку и по времени (`nsec·1000/75` мс с поправкой на паузы) | `dspshim.c`, `poll_player` | как было |

Почему нужен `THEO_CD_TIMEEND` ✅ (прогон `s22-probe-loop`, меню 150 с): PLAY зовёт главный поток игры — он и родитель процесса-
проигрывателя; SUBCHNL зовёт поток `cCDPlayer` (LinuxThreads — отдельный процесс), его `waitpid` чужого ребёнка не видит, и статус
«играет» не кончался никогда — дорожка 3 (127 с) «играла» 150 с. Настоящий привод сообщает COMPLETED — с переменной так и есть.

## Формат строки

`ключ=значение` через пробел. Заголовок: `# dspshim cd log v1 …`, `# tracks N:audio|data:секторов …` (таблица диска; 75 секторов = 1 с).
Записи `records/*.cd.log` начинаются ещё с `# record`, `# steps` (шаги сценария для сверки с портом), `# run` (команда).

| поле | что |
|---|---|
| `f`, `pf`, `ms` | как у журнала звуков (этап 21): вызовы `cScreen::BeginRefresh`, кадр провинции `0x84ca135`, мс от старта процесса |
| `th` | `main` — главный поток (getpid = процесс из конструктора подмены), `cd` — другой (поток опроса `cCDPlayer::vslot9`) |
| `cat` | режим `cCDPlayer` `*(DAT_084c9764)+0x18` (0 меню, 1 Realm, 2 бой/брифинг, 3 провинция, 4 стоп); −1 — объекта ещё нет |
| `on` | CD Tracks `+0x90` |
| `rnd` | счётчик ГСЧ `cCDPlayer` (`+0x7c`) — сколько Rnd взято на выбор дорожки |
| `ev` | `play` (`t0 i0 t1 i1` — `cdrom_ti`), `stop`, `pause`, `resume`, `volctrl` (`c0…c3`), `volread`, `subchnl` (`st` — статус ответа, `trk`, `act` — что вернёт `GetActualTrack`: дорожка при 0x11/0x12, иначе 0), `tochdr`, `playmsf`, `ioctl req=` (прочее), `cat` (смена `cat`/`on` к началу кадра) |
| `r` | код возврата ioctl |

`READTOCENTRY` не пишется (таблица диска при старте, для музыки не нужна).

Пример (`records/menu.cd.log`): конструктор, первый кадр меню, опросы потока:
```
f=0 pf=0 ms=55 th=main cat=-1 on=-1 rnd=0 ev=stop r=0
f=1 pf=0 ms=64 th=main cat=4 on=1 rnd=0 ev=cat
f=1 pf=0 ms=67 th=main cat=0 on=1 rnd=0 ev=subchnl st=0x15 trk=1 act=0 r=0
f=1 pf=0 ms=67 th=main cat=0 on=1 rnd=1 ev=tochdr r=0
f=1 pf=0 ms=68 th=main cat=0 on=1 rnd=1 ev=play t0=3 i0=0 t1=3 i1=0 r=0
f=1923 pf=0 ms=5070 th=cd cat=0 on=1 rnd=1 ev=subchnl st=0x11 trk=3 act=3 r=0
```

## Записи (`records/`)

Пересоздать: `python3 stages/22-music/src/cdlog.py record` (≈ 6 мин без очереди; эталон под блокировкой; стоп-файл проверяется
перед каждым прогоном). Сырые каталоги — `work/22-music/cdlog/<имя>/`, sha256 — `records/manifest.sha256`. Список и что видно —
`cdlog.py list` и [`scenarios.md`](scenarios.md).

## Ограничения

- `cat`/`on` читаются из памяти игры (адрес объекта — `theocracy.real` Linux 1.0); строка `ev=cat` — к началу кадра, т. е. после ioctl,
  которые смена вызвала.
- Время опроса — реальное (`ms`), от прогона к прогону сдвигается; конец дорожки при `THEO_CD_TIMEEND` — по часам подмены, а не по
  звуку (с `/dev/cdaudio` звук и часы могут разойтись на размер буфера FIFO, ≈ 90 мс ❓).
