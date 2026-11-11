"""Поставить окно с заданным заголовком в центр экрана X-сервера и (опционально) запереть в нём мышь.
Использование: uv run --with python-xlib center_window.py :50 Theocracy [--grab]

Нужно для play.sh: окно Xephyr 800x600 стоит по центру широкого полноэкранного Xwayland.
--grab: даёт окну фокус и жмёт Ctrl+Shift через XTest — это встроенный захват Xephyr:
он держит курсор внутри своего окна (иначе мышь уезжает в поля и прокрутка карты подведением к краю не работает).
Повторный Ctrl+Shift отпускает мышь.
"""
import sys, time
from Xlib import X, XK, display
from Xlib.ext import xtest

disp = display.Display(sys.argv[1])
title = sys.argv[2]
grab = '--grab' in sys.argv[3:]
root = disp.screen().root
rg = root.get_geometry()


def find():
    for w in root.query_tree().children:
        name = w.get_wm_name()
        if name and title in name:
            return w
    return None


win = None
for _ in range(50):
    win = find()
    if win:
        break
    time.sleep(0.2)
if not win:
    sys.exit("окно не найдено")

g = win.get_geometry()
x, y = (rg.width - g.width) // 2, (rg.height - g.height) // 2
win.configure(x=x, y=y)
disp.sync()

if grab:
    time.sleep(0.3)
    # курсор — в центр окна, фокус — окну, затем Ctrl+Shift
    xtest.fake_input(disp, X.MotionNotify, x=x + g.width // 2, y=y + g.height // 2)
    win.set_input_focus(X.RevertToParent, X.CurrentTime)
    disp.sync()
    time.sleep(0.2)
    ctrl = disp.keysym_to_keycode(XK.string_to_keysym('Control_L'))
    shift = disp.keysym_to_keycode(XK.string_to_keysym('Shift_L'))
    for ev, kc in ((X.KeyPress, ctrl), (X.KeyPress, shift), (X.KeyRelease, shift), (X.KeyRelease, ctrl)):
        xtest.fake_input(disp, ev, kc)
        disp.sync()
        time.sleep(0.05)
