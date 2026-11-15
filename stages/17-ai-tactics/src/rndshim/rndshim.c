/* rndshim — LD_PRELOAD-перехват cRandom::Rnd() (libmvos.so.0.9, Rnd__7cRandom) у theocracy.real: этап 17.
 * Собирается в woody-окружении chroot эталона (build.sh): gcc-2.95 -shared -fPIC -O2 -o rndshim.so rndshim.c -ldl
 *
 * Каждый вызов настоящего Rnd (dlsym RTLD_NEXT) пишет запись 48 байт (little-endian, u32) в файл $RNDSHIM_OUT
 * (по умолчанию /usr/games/theocracy_base/save/rnd.bin):
 *   0 seq      — номер вызова с запуска (с 0, по всем объектам cRandom)
 *   1 self     — адрес объекта cRandom (0x8598718 — RandomServer игры; иное — звуковой DAT_0864826c и пр.)
 *   2 count    — self->count ПОСЛЕ вызова
 *   3 x        — self->x ПОСЛЕ вызова (значение Rnd = x / 4294967295)
 *   4 pframe   — счётчик кадров провинции *(int*)0x84ca135
 *   5 ret0     — адрес возврата из Rnd (место вызова в theocracy.real / libmvos)
 *   6..10 ret1..ret5 — адреса возврата выше по цепочке ebp (0 — цепочка кончилась/вышла за стек)
 *   11 magic   — 0x524e4431 ('RND1')
 * Значение ГСЧ не меняется: шим только читает. Запись — write(2) на каждый вызов (без буфера: падение/kill не теряет).
 */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <fcntl.h>
#include <stdlib.h>
#include <unistd.h>

typedef long double (*rnd_fn)(void *);
static rnd_fn real_rnd;
static int fd = -1;
static unsigned long seq;

static void open_out(void)
{
    const char *p = getenv("RNDSHIM_OUT");
    if (!p) p = "/usr/games/theocracy_base/save/rnd.bin";
    fd = open(p, O_WRONLY | O_CREAT | O_TRUNC | O_APPEND, 0644);
}

long double Rnd__7cRandom(void *self)
{
    unsigned long rec[12];
    unsigned long *bp, *nb;
    long double v;
    int i;
    if (!real_rnd) real_rnd = (rnd_fn)dlsym(RTLD_NEXT, "Rnd__7cRandom");
    if (fd < 0) open_out();
    v = real_rnd(self);
    rec[0] = seq++;
    rec[1] = (unsigned long)self;
    rec[2] = ((unsigned long *)self)[0];
    rec[3] = ((unsigned long *)self)[1];
    rec[4] = *(unsigned long *)0x84ca135;
    rec[5] = (unsigned long)__builtin_return_address(0);
    bp = (unsigned long *)__builtin_frame_address(0);
    bp = (unsigned long *)bp[0];               /* кадр вызывающего */
    for (i = 6; i <= 10; i++) {
        rec[i] = 0;
        if (!bp) continue;
        rec[i] = bp[1];
        nb = (unsigned long *)bp[0];
        if (nb <= bp || (unsigned long)nb - (unsigned long)bp > 0x100000) bp = 0; else bp = nb;
    }
    rec[11] = 0x524e4431;
    if (fd >= 0) write(fd, rec, sizeof rec);
    return v;
}
