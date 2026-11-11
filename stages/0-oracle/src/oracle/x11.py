"""Минимальный клиент X11 на чистом Python: ввод через XTEST и снимки экрана (GetImage → PNG).
Без xdotool/xlib: на хосте их нет, а протокол нужен крошечный.

    d = Display('/path/to/chroot/tmp/.X11-unix/X37')
    d.move(100, 200); d.click(100, 200); d.key('Return'); d.type('stat')
    d.png('shot.png')
"""
import array, socket, struct, zlib

# имена клавиш → keysym (остальное: один символ → его код latin-1, или «0x…»)
KEYSYMS = {
    'Return': 0xff0d, 'Enter': 0xff0d, 'Escape': 0xff1b, 'Esc': 0xff1b, 'Tab': 0xff09, 'BackSpace': 0xff08,
    'Delete': 0xffff, 'Insert': 0xff63, 'Home': 0xff50, 'End': 0xff57, 'Prior': 0xff55, 'PageUp': 0xff55,
    'Next': 0xff56, 'PageDown': 0xff56, 'Left': 0xff51, 'Up': 0xff52, 'Right': 0xff53, 'Down': 0xff54,
    'Shift_L': 0xffe1, 'Shift': 0xffe1, 'Shift_R': 0xffe2, 'Control_L': 0xffe3, 'Ctrl': 0xffe3, 'Control_R': 0xffe4,
    'Alt_L': 0xffe9, 'Alt': 0xffe9, 'Alt_R': 0xffea, 'Meta_L': 0xffe7, 'Caps_Lock': 0xffe5, 'Pause': 0xff13,
    'Print': 0xff61, 'Scroll_Lock': 0xff14, 'Num_Lock': 0xff7f, 'space': 0x20, 'Space': 0x20,
    'grave': 0x60, 'asciitilde': 0x7e, 'minus': 0x2d, 'equal': 0x3d, 'plus': 0x2b, 'comma': 0x2c,
    'period': 0x2e, 'slash': 0x2f, 'backslash': 0x5c, 'semicolon': 0x3b, 'apostrophe': 0x27,
    'bracketleft': 0x5b, 'bracketright': 0x5d,
    'KP_Enter': 0xff8d, 'KP_Add': 0xffab, 'KP_Subtract': 0xffad, 'KP_Multiply': 0xffaa, 'KP_Divide': 0xffaf,
}
KEYSYMS.update({f'F{i}': 0xffbe + i - 1 for i in range(1, 13)})
KEYSYMS.update({f'KP_{i}': 0xffb0 + i for i in range(10)})

KEY_PRESS, KEY_RELEASE, BUTTON_PRESS, BUTTON_RELEASE, MOTION = 2, 3, 4, 5, 6


def keysym(name):
    if name in KEYSYMS:
        return KEYSYMS[name]
    if name.startswith('0x'):
        return int(name, 16)
    if len(name) == 1:
        return ord(name)
    raise ValueError(f'неизвестная клавиша: {name}')


class XError(Exception):
    pass


class Display:
    def __init__(self, path, timeout=10):
        self.s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.s.settimeout(timeout)
        self.s.connect(path)
        self.s.sendall(struct.pack('<BxHHHHxx', 0x6c, 11, 0, 0, 0))
        head = self._recv(8)
        extra = self._recv(struct.unpack_from('<H', head, 6)[0] * 4)
        if head[0] != 1:
            raise XError('X отказал в подключении: ' + extra[:head[1]].decode('latin-1', 'replace'))
        (self.release, self.rid_base, self.rid_mask, _, vlen, _, nscreens, nformats,
         self.byte_order, _, _, _, self.min_kc, self.max_kc) = struct.unpack_from('<IIIIHHBBBBBBBB', extra, 0)
        off = 32 + (vlen + 3) // 4 * 4 + 8 * nformats
        (self.root, _, _, _, _, self.width, self.height, _, _, _, _, self.visual, _, _,
         self.depth, _) = struct.unpack_from('<IIIIIHHHHHHIBBBB', extra, off)
        self.seq = 0
        self.xtest = self.query_extension('XTEST')
        if self.xtest is None:
            raise XError('в X-сервере нет расширения XTEST')
        self._load_keymap()

    def _recv(self, n):
        b = bytearray()
        while len(b) < n:
            c = self.s.recv(n - len(b))
            if not c:
                raise XError('X-сервер закрыл соединение')
            b += c
        return bytes(b)

    def _req(self, data):
        self.s.sendall(data)
        self.seq = (self.seq + 1) & 0xffff

    def _reply(self):
        while True:
            h = self._recv(32)
            if h[0] == 0:
                raise XError(f'ошибка X: код {h[1]}, запрос {h[10]}.{struct.unpack_from("<H", h, 8)[0]}')
            if h[0] == 1:
                return h, self._recv(struct.unpack_from('<I', h, 4)[0] * 4)
            # событие — пропускаем

    def query_extension(self, name):
        n = name.encode()
        pad = (4 - len(n) % 4) % 4
        self._req(struct.pack('<BxHH2x', 98, (8 + len(n) + pad) // 4, len(n)) + n + b'\0' * pad)
        h, _ = self._reply()
        return h[9] if h[8] else None

    def sync(self):
        self._req(struct.pack('<BxH', 43, 1))   # GetInputFocus — круг до сервера
        self._reply()

    def _load_keymap(self):
        cnt = self.max_kc - self.min_kc + 1
        self._req(struct.pack('<BxHBB2x', 101, 2, self.min_kc, cnt))
        h, body = self._reply()
        per = h[1]
        syms = struct.unpack(f'<{len(body) // 4}I', body)
        self.keymap = {}
        for i in range(cnt):
            for j in range(min(per, 2)):   # 0 — без Shift, 1 — с Shift
                s = syms[i * per + j]
                if s and s not in self.keymap:
                    self.keymap[s] = (self.min_kc + i, j == 1)

    def fake(self, typ, detail=0, x=0, y=0):
        self._req(struct.pack('<BBHBBHIIIIhhIHBB', self.xtest, 2, 9, typ, detail, 0, 0,
                              self.root if typ == MOTION else 0, 0, 0, x, y, 0, 0, 0, 0))

    # ---- мышь
    def move(self, x, y):
        self.fake(MOTION, 0, x, y); self.sync()

    def button(self, b, down):
        self.fake(BUTTON_PRESS if down else BUTTON_RELEASE, b); self.sync()

    def click(self, x, y, b=1, hold=0.05):
        import time
        self.move(x, y); time.sleep(0.05)
        self.button(b, True); time.sleep(hold)
        self.button(b, False)

    # ---- клавиатура
    def keycode(self, name):
        s = keysym(name)
        if s not in self.keymap:
            self._load_keymap()   # раскладку могли поменять (xmodmap в oracle-start)
        # в раскладке woody-Xvfb у букв только заглавный keysym (без Shift): строчная — эта клавиша без Shift,
        # заглавная — с Shift
        if 0x61 <= s <= 0x7a and s not in self.keymap and s - 0x20 in self.keymap:
            return self.keymap[s - 0x20][0], False
        if 0x41 <= s <= 0x5a and s + 0x20 not in self.keymap and s in self.keymap:
            return self.keymap[s][0], True
        if s not in self.keymap and 0x41 <= s <= 0x5a:
            s += 0x20
        if s not in self.keymap:
            raise ValueError(f'клавиши {name} (keysym 0x{s:x}) нет в раскладке X-сервера')
        return self.keymap[s]

    def key_event(self, name, down):
        kc, shift = self.keycode(name)
        self.fake(KEY_PRESS if down else KEY_RELEASE, kc); self.sync()
        return shift

    def key(self, name, hold=0.05):
        import time
        kc, shift = self.keycode(name)
        sh = self.keycode('Shift_L')[0]
        if shift: self.fake(KEY_PRESS, sh)
        self.fake(KEY_PRESS, kc); self.sync(); time.sleep(hold)
        self.fake(KEY_RELEASE, kc)
        if shift: self.fake(KEY_RELEASE, sh)
        self.sync()

    def type(self, text, gap=0.05):
        import time
        for c in text:
            self.key({' ': 'space', '\n': 'Return'}.get(c, c))
            time.sleep(gap)

    # ---- кадр
    def image565(self):
        """кадр всего экрана: (ширина, высота, array('H') пикселей в RGB565).
        Игра пишет RGB565, не глядя на маски визуала (у woody-Xvfb они другие), поэтому маски не применяем."""
        if self.depth != 16:
            raise XError(f'ожидалась глубина 16, у сервера {self.depth}')
        self._req(struct.pack('<BBHIhhHHI', 73, 2, 5, self.root, 0, 0, self.width, self.height, 0xffffffff))
        h, body = self._reply()
        bpl = len(body) // self.height
        a = array.array('H')
        for y in range(self.height):
            a.frombytes(body[y * bpl:y * bpl + self.width * 2])
        if self.byte_order == 1:   # MSBFirst
            a.byteswap()
        return self.width, self.height, a

    def png(self, path):
        w, h, a = self.image565()
        write_png(path, w, h, rgb565_to_rgb(a))
        return path


_LUT = None


def rgb565_to_rgb(a):
    global _LUT
    if _LUT is None:
        _LUT = [bytes((((v >> 11) & 31) * 255 // 31, ((v >> 5) & 63) * 255 // 63, (v & 31) * 255 // 31))
                for v in range(65536)]
    lut = _LUT
    return b''.join(map(lut.__getitem__, a))


def write_png(path, w, h, rgb):
    def chunk(t, c):
        return struct.pack('>I', len(c)) + t + c + struct.pack('>I', zlib.crc32(t + c))
    stride = w * 3
    raw = b''.join(b'\0' + rgb[y * stride:(y + 1) * stride] for y in range(h))
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))


def read_png(path):
    """PNG 8 бит RGB/RGBA без чересстрочности → (w, h, bytes RGB)"""
    d = open(path, 'rb').read()
    assert d[:8] == b'\x89PNG\r\n\x1a\n', path
    pos, idat = 8, b''
    while pos < len(d):
        n, t = struct.unpack_from('>I4s', d, pos)
        c = d[pos + 8:pos + 8 + n]
        if t == b'IHDR':
            w, h, bd, ct, _, _, il = struct.unpack('>IIBBBBB', c)
            assert bd == 8 and ct in (2, 6) and il == 0, f'{path}: неподдержанный PNG'
        elif t == b'IDAT':
            idat += c
        pos += 12 + n
    bpp = 3 if ct == 2 else 4
    raw = zlib.decompress(idat)
    stride = w * bpp
    out = bytearray()
    prev = bytearray(stride)
    for y in range(h):
        f = raw[y * (stride + 1)]
        line = bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        if f == 1:
            for i in range(bpp, stride): line[i] = (line[i] + line[i - bpp]) & 255
        elif f == 2:
            for i in range(stride): line[i] = (line[i] + prev[i]) & 255
        elif f == 3:
            for i in range(stride): line[i] = (line[i] + ((line[i - bpp] if i >= bpp else 0) + prev[i]) // 2) & 255
        elif f == 4:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0; b = prev[i]; c = prev[i - bpp] if i >= bpp else 0
                p = a + b - c; pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[i] = (line[i] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        out += line if bpp == 3 else bytes(v for i, v in enumerate(line) if i % 4 != 3)
        prev = line
    return w, h, bytes(out)


def diff(rgb_a, rgb_b, tol=24):
    """доля пикселей (0..1), у которых хоть один канал отличается больше чем на tol"""
    n = len(rgb_a) // 3
    if len(rgb_b) != len(rgb_a):
        return 1.0
    bad = 0
    # быстро: сначала сравнить строки целиком, по пикселям — только отличающиеся
    step = 2400  # 800 пикселей
    for o in range(0, len(rgb_a), step):
        a, b = rgb_a[o:o + step], rgb_b[o:o + step]
        if a == b:
            continue
        for i in range(0, len(a), 3):
            if abs(a[i] - b[i]) > tol or abs(a[i + 1] - b[i + 1]) > tol or abs(a[i + 2] - b[i + 2]) > tol:
                bad += 1
    return bad / n
