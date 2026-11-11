# Эталон: оригинальная Linux-версия Theocracy в контейнере

Общая картина и найденное об игре — в `../README.md`. Здесь — как устроен и как пользоваться эталоном.

## Состав
- `rootfs/` — i386-окружение **Debian 3.0 woody** (glibc 2.2.5), экспортировано из `docker.io/debian/eol:woody`.
  Сверху докинуты пакеты woody из archive.debian.org (`debs/`): `xlibs`, `xvfb`, `xserver-common`, `xbase-clients`, `xfonts-base`, `xutils`, `zlib1g`, `gcc-2.95`/`cpp-2.95` (woody1), `binutils`, `libc6-dev`.
  Лежит обычной папкой на ext4, а не образом: на overlay-хранилище старые 32-битные `dpkg`/`stat` падают с «Value too large».
- `rootfs/opt/etch/lib` — `/lib` из **Debian 4.0 etch** (glibc 2.3.6, NPTL в `lib/tls`). Игру грузит загрузчик etch (`/usr/local/bin/theocracy-nptl`): под qemu-user `clone()` из LinuxThreads (glibc 2.2) падает с EINVAL, и без NPTL не стартуют потоки игры, в том числе звуковой.
- `rootfs/usr/games/theocracy_base/` — бинарники и библиотеки с CD2 (`disc2/linux`), симлинки `*.so`, `mvos.cfg` из `install/`. Сюда же игра пишет `.gamesettings`, `gmon.out` (бинарник собран с gprof) и `mvos.log`.
- `rootfs/usr/local/bin/oracle-shot` — внутри контейнера: Xvfb 800x600x16, игра (`$GAME`), N снимков `xwd` в `/out`.
- `rootfs/usr/local/bin/oracle-probe` — то же, плюс `QEMU_STRACE` и дерево окон (для отладки).
- `rootfs/usr/local/lib/dspshim.so` (исходник `shim/dspshim.c`) — `LD_PRELOAD`-подмена:
  - звуковая карта OSS: отвечает «да» на `SNDCTL_DSP_*`, буфер FIFO `/dev/dsp` уменьшает до 8 КБ;
  - `THEO_SPEED=k` делит интервал `ITIMER_REAL` на `k` (такт игры 33 мс → 33/k);
  - CD-audio: на fd от `/dev/cdrom` эмулирует `READTOCHDR`/`READTOCENTRY`/`PLAYTRKIND`/`PLAYMSF`/`SUBCHNL`/`STOP`/`PAUSE`/`RESUME`. Дорожки берутся из `/etc/cdtracks.txt` (сгенерирован `mds2tracks.py` из `.mds`). Звук читается из `$THEO_CDIMAGE` (`.mdf` подключён как `/cdimage/disc2.mdf`) дочерним процессом и пишется в FIFO `/dev/cdaudio`. Если FIFO нет (прогоны без экрана), дорожка «играется» тишиной по времени, чтобы игра видела нормальную смену дорожек.
  Пересборка: `PODMAN_EXTRA="-v $PWD/shim:/shim" ./run.sh /bin/sh -c 'cd /shim && gcc-2.95 -shared -fPIC -O2 -o /usr/local/lib/dspshim.so dspshim.c -ldl'`
- `run.sh` — запуск команды в окружении (без аргументов — игра). Монтирует:
  - `../install/data` → `theocracy_base/data` (ro);
  - `saves/` → `theocracy_base/save` (rw): сюда игра пишет сохранения `save%02d.tsg` и автосохранение `as_save.tsg`;
  - `../disc2` → `/mnt/cdrom` (ro, оттуда `cd.key` и ролики);
  - ISO → `/dev/cdrom`, `.mdf` → `/cdimage/disc2.mdf` (`THEO_CDIMAGE`, источник музыки);
  - `/tmp` — tmpfs (иначе остаётся `/tmp/.X0-lock`).
  Контейнеры называются `theo-<pid>`. Переменные:
  - `NO_MOVIES=1` — прячет ролики (под qemu MPEG почти не идёт, меню не наступает);
  - `PODMAN_EXTRA=...` — свои ключи podman (`--timeout N`, `-v`, `-e QEMU_STRACE=1`, `-e GAME=/usr/local/bin/theocracy-nptl`, `-e LD_PRELOAD=...`).
- `play.sh` — поиграть на экране:
  - Xwayland rootful на весь фокусный монитор, в его пропорциях с высотой 600;
  - внутри — Xephyr 800x600x16, поставленный по центру скриптом `center_window.py` (python-xlib через `uv`);
  - звук: FIFO → `pacat` (22050 Гц, стерео, s16le, latency 60 мс); музыка: второй FIFO `/dev/cdaudio` → `pacat` (44100 Гц);
  - захват мыши: встроенный захват Xephyr (Ctrl+Shift) запирает курсор в окне игры, иначе прокрутка карты краем экрана не работает. На весь экран `center_window.py --grab` включает его сам: даёт окну фокус и жмёт Ctrl+Shift через XTest. Заголовок окна при этом **не меняется**, по нему проверять нельзя. Ctrl+Shift вручную отпускает и запирает снова;
  - по умолчанию `SPEED=0.4`, `NO_MOVIES`;
  - `WINDOW=1` — в окне, `MOVIES=1` — с роликами.
- `xwd2png.py` — XWD → PNG. 16-битный кадр трактует как RGB565: игра пишет пиксели в этой раскладке, не глядя на маски визуала. У woody-Xvfb маски 0x3f/0x7c0/0xf800. `--raw565` — по маскам сервера.
- `runs/` — результаты прогонов: снимки, `game.log` (журнал игры и при `QEMU_STRACE` — системные вызовы).

## Рецепты
```bash
# поиграть
./play.sh

# снять экран без окна (главное меню — примерно через 40 с)
R=$PWD/runs/$(date +%H%M%S); mkdir -p $R
NO_MOVIES=1 PODMAN_EXTRA="--timeout 120 -v $R:/out -e GAME=/usr/local/bin/theocracy-nptl" \
  ./run.sh /usr/local/bin/oracle-shot 45 3 10
python3 xwd2png.py $R/shot0.xwd $R/shot0.png

# шелл внутри окружения
./run.sh /bin/sh
```

## Известные ограничения
- Всё медленно: эмуляция x86 на arm64. Меню появляется примерно через 40 с, ролики почти не работают.
- Громкость музыки из настроек игры (`CDROMVOLCTRL`) не учитывается: подмена отвечает «да» и ничего не делает. Громкость можно крутить в PulseAudio (поток `music`).
- Ввода по сценарию пока нет. Дальше: свой драйвер `libmvos_mouse_x`/`keyboard_x` или XTest.
- Скорость: при честном такте 30 Гц игра на глаз в 2–2.5 раза быстрее Windows-версии. Причина неизвестна, см. `../README.md`.

## Откат
```
rm -rf ~/workspace/theocracy/oracle
podman rmi docker.io/debian/eol:woody docker.io/debian/eol:etch
sudo apt purge qemu-user qemu-user-binfmt binutils-x86-64-linux-gnu
# иксы на хосте (поставлены 11.11.2026 00:01:03, см. /var/log/dpkg.log) — перед purge проверить --simulate:
sudo apt purge xwayland xserver-xephyr xserver-common x11-xkb-utils xfonts-base \
  libei1 liboeffis1 libunwind8 libxcb-xv0 libxcvt0 libxfont2
```
