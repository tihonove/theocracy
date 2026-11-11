#!/bin/sh
# Поиграть в оригинал на экране: Xwayland -> Xephyr 16 бит -> игра в контейнере, звук -> PulseAudio.
# Использование: ./play.sh            — на весь экран (800x600 по центру, поля по бокам), без роликов
#                WINDOW=1 ./play.sh   — в окне
#                MOVIES=1 ./play.sh   — с роликами (под эмуляцией очень медленно)
#                SPEED=1 ./play.sh    — множитель игрового такта; по умолчанию 0.4 (на глаз совпадает с Windows-версией)
# Мышь сама запирается в окне игры (нужно для прокрутки карты краем экрана); Ctrl+Shift — отпустить/запереть снова.
# Выход: Exit в меню игры (или Ctrl+C здесь) — Xephyr, Xwayland и звук гаснут сами.
O=$(dirname "$(realpath "$0")")
XW=:50; XE=:51
: "${WAYLAND_DISPLAY:=wayland-1}"; export WAYLAND_DISPLAY
: "${XDG_RUNTIME_DIR:=/run/user/$(id -u)}"; export XDG_RUNTIME_DIR

# --- звук: /dev/dsp в контейнере = FIFO, снаружи его читает pacat (формат игры: 22050 Гц, стерео, s16le)
SND=$(mktemp -d "$XDG_RUNTIME_DIR/theo-snd.XXXXXX")
mkfifo "$SND/dsp"
( while :; do pacat --raw --format=s16le --rate=22050 --channels=2 --latency-msec=60 \
      --client-name=Theocracy --stream-name=game < "$SND/dsp" || sleep 1; done ) &
SNDPID=$!
# --- музыка: эмуляция CD-audio в dspshim пишет дорожки из .mdf в FIFO /dev/cdaudio (CD-DA: 44100 Гц, стерео, s16le)
mkfifo "$SND/cdaudio"
( while :; do pacat --raw --format=s16le --rate=44100 --channels=2 --latency-msec=100 \
      --client-name=Theocracy --stream-name=music < "$SND/cdaudio" || sleep 1; done ) &
CDPID=$!

# --- экран
# На весь экран: Xwayland в пропорциях монитора (высота 600), игра 800x600 по центру, по бокам поля.
if [ -n "$WINDOW" ]; then
  XWOPTS="-geometry 800x600 -decorate"
else
  set -- $(swaymsg -t get_outputs 2>/dev/null | python3 -I -c "import json,sys
o=[o for o in json.load(sys.stdin) if o.get('active') and o.get('focused')] or [None]
o=o[0]
print(o['name'], max(800, round(600*o['current_mode']['width']/o['current_mode']['height']))) if o else print('', 800)")
  XWOPTS="-geometry ${2}x600 -fullscreen ${1:+-output $1}"
fi
Xwayland $XW $XWOPTS -nolisten tcp >/dev/null 2>&1 &
XWPID=$!
cleanup() {
  kill $XEPID $XWPID 2>/dev/null
  kill $SNDPID $CDPID 2>/dev/null; pkill -P $SNDPID 2>/dev/null; pkill -P $CDPID 2>/dev/null
  rm -f "$SND/dsp" "$SND/cdaudio"; rmdir "$SND" 2>/dev/null
}
trap cleanup EXIT INT TERM
for i in 1 2 3 4 5 6 7 8 9 10; do [ -S /tmp/.X11-unix/X50 ] && break; sleep 0.5; done

# Захват Xephyr (Ctrl+Shift) запирает курсор в окне игры — иначе мышь уезжает в поля,
# и прокрутка карты подведением к краю не срабатывает. На весь экран center_window.py --grab
# включает его сам (фокус окну + Ctrl+Shift через XTest). Заголовок окна при этом не меняется.
DISPLAY=$XW Xephyr $XE -screen 800x600x16 -ac -nolisten tcp -title Theocracy >/dev/null 2>&1 &
XEPID=$!
for i in 1 2 3 4 5 6 7 8 9 10; do [ -S /tmp/.X11-unix/X51 ] && break; sleep 0.5; done
[ -n "$WINDOW" ] || uv run -q --with python-xlib python -I "$O/center_window.py" $XW Theocracy --grab

[ -n "$MOVIES" ] || export NO_MOVIES=1
: "${SPEED:=0.4}"
PODMAN_EXTRA="--ipc host -v /tmp/.X11-unix/X51:/tmp/.X11-unix/X0 -e DISPLAY=:0 \
  -v $SND/dsp:/dev/dsp -v $SND/cdaudio:/dev/cdaudio -e LD_PRELOAD=/usr/local/lib/dspshim.so ${SPEED:+-e THEO_SPEED=$SPEED}" \
  "$O/run.sh" /usr/local/bin/theocracy-nptl   # glibc etch (NPTL): иначе под qemu не стартуют потоки, в т.ч. звук
