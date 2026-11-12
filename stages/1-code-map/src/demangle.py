#!/usr/bin/env python3
"""Раскодирование имён gcc 2.x (egcs 1.1, стиль `c++filt -s gnu` из binutils <= 2.x).

Вывод повторяет формат старого c++filt (`cSprite::Draw(int)`, `char const *`, `(void)`,
`virtual table`, `type_info function` и т. п.), чтобы его можно было сверить побайтно.

    demangle(name) -> str | None   (None — имя не C++ / не раскодировано)

Командная строка: `demangle.py < names` печатает раскодированное (или исходное) имя на строку.
"""
import sys

BUILTIN = {
    'v': 'void', 'b': 'bool', 'c': 'char', 's': 'short', 'i': 'int', 'l': 'long',
    'x': 'long long', 'f': 'float', 'd': 'double', 'r': 'long double', 'w': 'wchar_t',
}

OPERATORS = {
    'nw': ' new', 'dl': ' delete', 'vn': ' new []', 'vd': ' delete []',
    'as': '=', 'eq': '==', 'ne': '!=', 'lt': '<', 'gt': '>', 'le': '<=', 'ge': '>=',
    'pl': '+', 'mi': '-', 'ml': '*', 'dv': '/', 'md': '%', 'er': '^', 'ad': '&', 'or': '|',
    'co': '~', 'nt': '!', 'aa': '&&', 'oo': '||', 'ls': '<<', 'rs': '>>',
    'apl': '+=', 'ami': '-=', 'aml': '*=', 'adv': '/=', 'amd': '%=', 'aer': '^=',
    'aad': '&=', 'aor': '|=', 'als': '<<=', 'ars': '>>=',
    'pp': '++', 'mm': '--', 'vc': '[]', 'cl': '()', 'rf': '->', 'rm': '->*', 'cm': ',',
}


class Bad(Exception):
    pass


class P:
    """Разбор одной строки."""

    def __init__(self, s):
        self.s = s
        self.i = 0
        self.typevec = []   # аргументы для обратных ссылок T<n> / N<k><n>

    def peek(self, k=0):
        j = self.i + k
        return self.s[j] if j < len(self.s) else ''

    def eat(self, c):
        if self.peek() != c:
            raise Bad(c)
        self.i += 1

    def number(self):
        j = self.i
        while self.peek().isdigit():
            self.i += 1
        if j == self.i:
            raise Bad('num')
        return int(self.s[j:self.i])

    def count_us(self):
        """Число: одна цифра или `_<число>_` (как get_count в cplus-dem)."""
        if self.peek() == '_':
            self.i += 1
            n = self.number()
            self.eat('_')
            return n
        if not self.peek().isdigit():
            raise Bad('cnt')
        n = int(self.peek())
        self.i += 1
        return n

    def index(self):
        """Номер для T/N: число; если > 9, может завершаться `_`."""
        n = self.number()
        if n > 9 and self.peek() == '_':
            self.i += 1
        return n

    # --- имена классов ---------------------------------------------------
    def simple_name(self):
        n = self.number()
        if self.i + n > len(self.s):
            raise Bad('len')
        name = self.s[self.i:self.i + n]
        self.i += n
        return name

    def template(self):
        """t<имя><n><аргументы>; возвращает (полное, последнее_без_аргументов)."""
        self.eat('t')
        name = self.simple_name()
        n = self.count_us() if self.peek() == '_' else self.number()
        args = []
        for _ in range(n):
            if self.peek() == 'Z':
                self.i += 1
                args.append(self.type_())
            else:
                args.append(self.template_value())
        inner = ', '.join(args)
        if inner.endswith('>'):
            inner += ' '
        return f'{name}<{inner}>', name

    def template_value(self):
        # тип значения, затем значение
        t = self.type_()
        if t in ('int', 'long', 'short', 'char', 'unsigned int', 'unsigned long',
                 'unsigned short', 'unsigned char', 'bool', 'long long'):
            neg = False
            if self.peek() == 'm':
                neg = True
                self.i += 1
            v = self.number()
            if t == 'bool':
                return 'true' if v else 'false'
            return ('-' if neg else '') + str(v)
        if t.endswith('*') or t.endswith('&'):
            # указатель на объект: имя символа длиной с префиксом
            return '&' + self.simple_name()
        raise Bad('tval')

    def class_name(self):
        """Имя класса: число+имя, Q (вложенное), t (шаблон). -> (полное, последнее)."""
        c = self.peek()
        if c.isdigit():
            n = self.simple_name()
            return n, n
        if c == 't':
            return self.template()
        if c == 'Q':
            self.i += 1
            if self.peek() == '_':
                self.i += 1
                k = self.number()
                self.eat('_')
            else:
                k = int(self.peek())
                self.i += 1
            parts = []
            last = ''
            for _ in range(k):
                full, last = self.class_name()
                parts.append(full)
            return '::'.join(parts), last
        raise Bad('class')

    # --- типы ------------------------------------------------------------
    def type_(self):
        """Тип -> строка в стиле c++filt."""
        return self._type()[0]

    def _type(self):
        """-> (строка, тип для декларатора). Строим как c++filt: префикс/суффикс."""
        pre, post = self.decl()
        return (pre + post).rstrip() if False else self._join(pre, post), None

    @staticmethod
    def _join(pre, post):
        if post:
            return pre + post
        return pre

    def decl(self):
        """Возвращает (база_с_префиксом, суффикс) — для указателей на функции/массивы."""
        c = self.peek()
        if c == 'P' or c == 'R':
            self.i += 1
            sym = '*' if c == 'P' else '&'
            pre, post = self.decl()
            if post:
                # указатель на функцию/массив: вставляем внутрь скобок
                return self._wrap(pre, post, sym)
            return pre + ' ' + sym if not pre.endswith(('*', '&')) else pre + sym, ''
        if c == 'C' or c == 'V':
            self.i += 1
            q = 'const' if c == 'C' else 'volatile'
            pre, post = self.decl()
            return pre + ' ' + q if not pre.endswith(('*', '&')) else pre + q, post
        if c == 'A':
            self.i += 1
            n = self.number()
            self.eat('_')
            pre, post = self.decl()
            return pre, f'[{n}]' + post if not post else post + f'[{n}]'
        if c == 'F':
            self.i += 1
            args = self.args_list(own_vec=True)
            self.eat('_')
            ret = self.type_()
            return ret, '(' + args + ')' if False else ('\0FN', ret, args)
        if c == 'M':
            self.i += 1
            cls, _ = self.class_name()
            # M<класс><тип>: тип — обычно функция-член (C?F...)
            const = ''
            if self.peek() == 'C':
                const = ' const'
                self.i += 1
            if self.peek() != 'F':
                t = self.type_()
                return t + ' ' + cls + '::*', ''
            self.i += 1
            args = self.args_list(own_vec=True, skip_this=True)
            self.eat('_')
            ret = self.type_()
            return ret, ('\0MF', cls, args, const)
        return self.base(), ''

    def _wrap(self, pre, post, sym):
        # post — кортеж описания функции или строка массива
        if isinstance(post, tuple):
            if post[0] == '\0FN':
                _, ret, args = post
                return ret + ' (' + sym + ')(' + args + ')', ''
            if post[0] == '\0MF':
                _, cls, args, const = post
                return ret_join(pre) + ' (' + cls + '::' + sym + ')(' + args + ')' + const, ''
        # массив
        sep = '' if pre.endswith(('*', '&')) else ' '
        return pre + sep + '(' + sym + ')' + post, ''

    def base(self):
        c = self.peek()
        if c == 'G':
            self.i += 1
            return self.base()
        if c == 'U':
            self.i += 1
            return 'unsigned ' + self.base()
        if c == 'S':
            self.i += 1
            return 'signed ' + self.base()
        if c in BUILTIN:
            self.i += 1
            return BUILTIN[c]
        if c == 'e':
            self.i += 1
            return '...'
        if c.isdigit() or c in 'Qt':
            return self.class_name()[0]
        raise Bad('type ' + c)

    def finish_decl(self, d):
        pre, post = d
        if isinstance(post, tuple):
            if post[0] == '\0FN':
                return post[1] + ' ()(' + post[2] + ')'
            return pre
        return pre + post

    def one_arg(self):
        return self.finish_decl(self.decl())

    def args_list(self, own_vec=False, skip_this=False):
        """Аргументы до конца строки или до `_`. Обратные ссылки — по self.typevec."""
        saved = None
        if own_vec:
            saved = self.typevec
            self.typevec = []
        out = []
        ellipsis = False
        while self.i < len(self.s) and self.peek() != '_':
            c = self.peek()
            if c == 'T':
                self.i += 1
                k = self.index()
                if k >= len(self.typevec):
                    raise Bad('T')
                out.append(self.typevec[k])
                self.typevec.append(self.typevec[k])
            elif c == 'N':
                self.i += 1
                r = self.count_us()
                k = self.index()
                if k >= len(self.typevec):
                    raise Bad('N')
                out.extend([self.typevec[k]] * r)
                self.typevec.extend([self.typevec[k]] * r)
            elif c == 'e':
                self.i += 1
                ellipsis = True
                break
            else:
                t = self.one_arg()
                self.typevec.append(t)
                out.append(t)
        if own_vec:
            self.typevec = saved
        s = ', '.join(out)
        if ellipsis:
            s = (s + ',...') if out else '...'
        elif not out:
            s = 'void'
        return s


def ret_join(s):
    return s


def _method(p, name, cls_full, cls_last, const):
    """Сигнатура метода после имени класса."""
    p.typevec = [cls_full]
    args = p.args_list()
    if p.i != len(p.s):
        raise Bad('tail')
    if name == '':
        fname = cls_last
    elif name.startswith('__') and _opname(name) is not None:
        fname = _opname(name)
    else:
        fname = name
    return f'{cls_full}::{fname}({args})' + (' const' if const else '')


def _opname(name):
    op = name[2:]
    if op.startswith('op'):
        # оператор приведения: __op<тип>
        p = P(op[2:])
        t = p.type_()
        if p.i != len(p.s):
            return None
        return 'operator ' + t
    if op in OPERATORS:
        o = OPERATORS[op]
        return 'operator' + o
    return None


def _signature(name, rest):
    """rest — то, что после `__`. Возвращает раскодированное или бросает Bad."""
    p = P(rest)
    c = p.peek()
    if c == 'F':
        p.i += 1
        p.typevec = []
        args = p.args_list()
        if p.i != len(p.s):
            raise Bad('tail')
        fname = _opname(name) if name.startswith('__') and _opname(name) else name
        return f'{fname}({args})'
    const = False
    if c == 'C':
        const = True
        p.i += 1
    elif c == 'V':
        p.i += 1
        full, last = p.class_name()
        r = _method(p, name, full, last, False)
        return r + ' volatile'
    full, last = p.class_name()
    return _method(p, name, full, last, const)


def _class_path(s):
    """`7cSprite.t9tMemBlock1ZUc` -> `cSprite::tMemBlock<unsigned char>` (разделители . и $)."""
    parts = []
    p = P(s)
    while p.i < len(s):
        full, _ = p.class_name()
        parts.append(full)
        if p.i < len(s):
            if p.peek() in '.$':
                p.i += 1
            else:
                raise Bad('vt')
    return '::'.join(parts)


def demangle(s):
    try:
        return _demangle(s)
    except (Bad, ValueError, IndexError, RecursionError):
        return None


def _demangle(s):
    # деструктор
    if s.startswith(('_._', '_$_')):
        p = P(s[3:])
        full, last = p.class_name()
        if p.i != len(p.s):
            raise Bad('dtor')
        return f'{full}::~{last}(void)'
    if s.startswith('__vt_'):
        return _class_path(s[5:]) + ' virtual table'
    if s.startswith(('_vt.', '_vt$')):
        return _class_path(s[4:]) + ' virtual table'
    if s.startswith('__thunk_'):
        rest = s[8:]
        j = rest.index('_')
        delta = int(rest[:j])
        inner = demangle(rest[j + 1:])
        if inner is None:
            raise Bad('thunk')
        return f'virtual function thunk (delta:-{delta}) for {inner}'
    if s.startswith(('__ti', '__tf')) and len(s) > 4:
        p = P(s[4:])
        t = p.type_()
        if p.i == len(p.s):
            return t + (' type_info node' if s[3] == 'i' else ' type_info function')
    if s.startswith(('_GLOBAL_.I.', '_GLOBAL_$I$', '_GLOBAL_.D.', '_GLOBAL_$D$')):
        kind = 'constructors' if s[9] == 'I' else 'destructors'
        rest = s[11:]
        inner = demangle(rest) or rest
        return f'global {kind} keyed to {inner}'
    # статический член класса: _<класс>.<имя> / _<класс>$<имя>
    if s.startswith('_') and len(s) > 1 and (s[1].isdigit() or s[1] in 'Qt'):
        p = P(s[1:])
        try:
            full, _ = p.class_name()
            if p.peek() in '.$' and p.i + 1 < len(p.s):
                return full + '::' + p.s[p.i + 1:]
        except Bad:
            pass
    # конструктор: __<класс><аргументы>
    if s.startswith('__') and len(s) > 2 and (s[2].isdigit() or s[2] in 'QtC'):
        try:
            return _signature('', s[2:])
        except Bad:
            pass
    # имя__сигнатура: перебираем вхождения `__`
    start = 1
    if s.startswith('__'):
        # оператор: __xx__...
        j = s.find('__', 2)
        if j > 2 and _opname(s[:j]) is not None:
            try:
                return _signature(s[:j], s[j + 2:])
            except Bad:
                pass
        start = 2
    j = s.find('__', start)
    while j != -1:
        rest = s[j + 2:]
        if rest and (rest[0].isdigit() or rest[0] in 'QtFCV'):
            try:
                return _signature(s[:j], rest)
            except Bad:
                pass
        j = s.find('__', j + 1)
    return None


def main():
    for line in sys.stdin:
        n = line.rstrip('\n')
        d = demangle(n)
        print(d if d is not None else n)


if __name__ == '__main__':
    main()
