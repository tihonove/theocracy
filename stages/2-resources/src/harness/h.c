/* Уровень 2 (этап 2-resources): харнесс — родные загрузчики Theocracy в процессе самой игры.
 *
 * Библиотека подгружается в theocracy.real через LD_PRELOAD (внутри chroot эталона, gcc-2.95, тот же ABI).
 * Она подменяет main (main у игры — неопределённый символ, его даёт libmvos.so): глобальные конструкторы
 * игры и движка уже отработали (файловая система cFile и т. п. готовы), а видео/звук/меню не запускаются.
 * Дальше харнесс вызывает родные функции: экспортируемые libmvos — по манглированным именам,
 * функции theocracy.real (без символов) — по абсолютным адресам (исполняемый файл не PIE, 0x08048000).
 *
 * Запуск: LD_PRELOAD=/tmp/level2/h.so ./theocracy.real JOBS OUTDIR
 *   JOBS — строки «формат путь [аргументы…]»; на каждую строку — свой fork (падение одного файла не мешает другим);
 *   результат — OUTDIR/<формат>/<путь>.bin: записи [u32 длина имени][имя][u32 длина][данные];
 *   OUTDIR/status.txt — «формат путь код» (0 — ок, иначе код выхода или 128+сигнал).
 * Подмена open("/dev/dsp") → /dev/null: иначе глобальный конструктор звука ждёт на FIFO эталона.
 * Обёртки sscanf/strtok/__strtol_internal/ReadLine/OpenR пишут трассу (запись "trace"), когда trace_on;
 * L2_PRETRACE=1 — трасса глобальных конструкторов (до main).
 */
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>
#include <dlfcn.h>
#include <unistd.h>
#include <fcntl.h>
#include <errno.h>
#include <signal.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <ucontext.h>
#include <setjmp.h>
#include <sys/mman.h>

typedef unsigned char u8;
typedef unsigned short u16;
typedef unsigned int u32;
#define AT(o, off, T) (*(T *)((char *)(o) + (off)))

/* ---------- libmvos (экспорт) ---------- */
extern void *__9cTextFilePCc(void *, const char *);
extern u32 Read__9cTextFilePvUl(void *, void *, u32);
extern int IsEnd__C5cFile(void *);
extern int CountLines__9cTextFilePi(void *, int *);
extern void Close__5cFile(void *);
extern void *__12cData_BitmapPCcb(void *, const char *, int);
extern void Load__12cData_Bitmap(void *);
extern void *__16cData_AnimBitmapPCcb(void *, const char *, int);
extern void Load__16cData_AnimBitmap(void *);
extern void *__10cData_FontPCcb(void *, const char *, int);
extern void Load__10cData_Font(void *);
extern void *__12cData_SamplePCc(void *, const char *);
extern void Load__12cData_Sample(void *);
extern void *__15cLocaleDataBase(void *);
extern int Load__15cLocaleDataBasePCcb(void *, const char *, int);
extern void *__t5tList1Z9cEnvClass(void *);
extern void ProcIniFile__10cEnvSystemPCcUl(void *, const char *, u32);
extern void Lock__10cMemBlock_(void *);
extern void LFB16_PutBitmap8C1_AMask(const void *src, void *dst, u32 skip, const u16 *pal, u32 w, u32 h, u32 rowskip, u32 dstpad);
extern void *VM_GetLocaleDataBase__Fv(void);

/* ---------- theocracy.real (по адресам; см. out/level2.md) ---------- */
typedef void (*fn_idx_t)(void *self, const char *name, const char *path);           /* 0x814ba70 */
typedef void (*fn_void_t)(void);                                                     /* 0x80788d0 */
typedef void (*fn_self_t)(void *self);                                               /* 0x8050610, 0x8077ad0 */
typedef struct { long x, y; } pt_t;
typedef pt_t (*fn_menu_t)(void *textfile, const char *name);                         /* 0x812e750 */
typedef void (*fn_mapanim_t)(void *self, const char *path);                          /* 0x814e3d0 */

/* gcc -fPIC делает call по константному адресу относительным — зовём через переменную */
static volatile u32 A_IDX = 0x814ba70, A_TDANIM = 0x80788d0, A_DSC = 0x8050610, A_MENU = 0x812e750,
                    A_MAPANIM = 0x814e3d0, A_SETUPMAP = 0x8077ad0;

/* ---------- вывод ---------- */
static FILE *out;
static void rec(const char *name, const void *p, u32 n)
{
  u32 l = strlen(name);
  fwrite(&l, 4, 1, out); fwrite(name, 1, l, out);
  fwrite(&n, 4, 1, out); if (n) fwrite(p, 1, n, out);
}
static void rec32(const char *name, u32 v) { rec(name, &v, 4); }

/* ---------- трасса ---------- */
static int trace_on;
static char *tbuf; static u32 tlen, tcap;
static int tracefd = -1;
static void tput(const char *s, u32 n)
{
  if (!trace_on) return;
  if (tracefd >= 0) { write(tracefd, s, n); return; }
  if (tlen + n + 1 > tcap) { tcap = (tlen + n + 1) * 2 + 4096; tbuf = (char *)realloc(tbuf, tcap); }
  memcpy(tbuf + tlen, s, n); tlen += n;
}
static void tprintf(const char *fmt, ...)
{
  char b[8192]; int n; va_list ap;
  if (!trace_on) return;
  va_start(ap, fmt); n = vsnprintf(b, sizeof b, fmt, ap); va_end(ap);
  if (n < 0 || n >= (int)sizeof b) n = sizeof b - 1;
  tput(b, n);
}
static void tstr(const char *tag, const char *s)
{
  /* строка как есть (байты); записи разделены \n, внутри строки \n и \\ экранируются */
  const char *p;
  if (!trace_on) return;
  tput(tag, strlen(tag)); tput(" ", 1);
  if (!s) { tput("(null)\n", 7); return; }
  for (p = s; *p; p++) {
    if (*p == '\n') tput("\\n", 2); else if (*p == '\\') tput("\\\\", 2); else tput(p, 1);
  }
  tput("\n", 1);
}

int open(const char *path, int flags, ...)
{
  static int (*real)(const char *, int, ...);
  va_list ap; int mode;
  va_start(ap, flags); mode = va_arg(ap, int); va_end(ap);
  if (!real) real = (int (*)(const char *, int, ...))dlsym(RTLD_NEXT, "open");
  if (path && strcmp(path, "/dev/dsp") == 0 && getenv("L2_HARNESS")) path = "/dev/null";
  return real(path, flags, mode);
}

int sscanf(const char *s, const char *fmt, ...)
{
  va_list ap, ap2; int r, i, k = 0; const char *f; void *ptrs[16];
  va_start(ap, fmt);
  for (f = fmt; *f && k < 16; f++) if (*f == '%') { if (f[1] == '%') { f++; continue; } if (f[1] != '*') ptrs[k++] = va_arg(ap, void *); }
  va_end(ap);
  va_start(ap2, fmt); r = vsscanf(s, fmt, ap2); va_end(ap2);
  if (trace_on) {
    tstr("SIN", s); tstr("SFMT", fmt); tprintf("SRET %d", r);
    for (i = 0; i < r && i < k; i++) tprintf(" %d", *(int *)ptrs[i]);   /* все форматы игры здесь — %d */
    tput("\n", 1);
  }
  return r;
}

char *strtok(char *s, const char *d)
{
  static char *(*real)(char *, const char *);
  char *r;
  if (!real) real = (char *(*)(char *, const char *))dlsym(RTLD_NEXT, "strtok");
  r = real(s, d);
  if (trace_on) tstr("TOK", r);
  return r;
}

long __strtol_internal(const char *s, char **e, int base, int group)
{
  static long (*real)(const char *, char **, int, int);
  long r;
  if (!real) real = (long (*)(const char *, char **, int, int))dlsym(RTLD_NEXT, "__strtol_internal");
  r = real(s, e, base, group);
  if (trace_on) tprintf("LONG %ld\n", r);
  return r;
}

int OpenR__9cTextFileb(void *self, int b)
{
  static int (*real)(void *, int);
  if (!real) real = (int (*)(void *, int))dlsym(RTLD_NEXT, "OpenR__9cTextFileb");
  if (trace_on) tstr("OPEN", AT(self, 0x14, const char *));
  return real(self, b);
}

int OpenR__5cFileb(void *self, int b)
{
  static int (*real)(void *, int);
  int r;
  if (!real) real = (int (*)(void *, int))dlsym(RTLD_NEXT, "OpenR__5cFileb");
  r = real(self, b);
  if (trace_on) tprintf("FOPEN %d %s\n", r & 0xff, AT(self, 0x14, const char *) ? AT(self, 0x14, const char *) : "(null)");
  return r;
}

int ReadLine__9cTextFilePci(void *self, char *buf, int max)
{
  static int (*real)(void *, char *, int);
  int r;
  if (!real) real = (int (*)(void *, char *, int))dlsym(RTLD_NEXT, "ReadLine__9cTextFilePci");
  r = real(self, buf, max);
  if (trace_on) tstr("LINE", buf);
  return r;
}

/* cFile::Read — для файлов, чьё имя содержит одну из подстрок L2_READ_MATCH (через запятую), — двоичная запись в reads_fd:
   [u32 длина имени][имя][u32 позиция до чтения][u32 запрошено][u32 прочитано][u32 адрес возврата][прочитанные байты] */
extern long GetPosition__5cFile(void *);
static char *read_match; static int reads_fd = -1;
static int read_matches(const char *name)
{
  char *m, *p, *q; int ok = 0;
  if (!read_match || !name) return 0;
  m = strdup(read_match);
  for (p = m; p && *p && !ok; p = q) { q = strchr(p, ','); if (q) *q++ = 0; if (*p && strstr(name, p)) ok = 1; }
  free(m);
  return ok;
}
/* снимок памяти после загрузки (L2_SNAP): адреса назначения всех трассированных чтений */
struct snaprec { void *dst; u32 n; };
static struct snaprec *snaps; static u32 nsnap, capsnap; static int snap_fd = -1;

u32 Read__5cFilePvUl(void *self, void *buf, u32 n)
{
  static u32 (*real)(void *, void *, u32);
  u32 r, pos = 0, hdr[5], l; const char *name; int hit;
  if (!real) real = (u32 (*)(void *, void *, u32))dlsym(RTLD_NEXT, "Read__5cFilePvUl");
  name = AT(self, 0x14, const char *);
  hit = reads_fd >= 0 && read_matches(name);
  if (hit) pos = (u32)GetPosition__5cFile(self);
  r = real(self, buf, n);
  if (hit) {
    l = strlen(name); write(reads_fd, &l, 4); write(reads_fd, name, l);
    hdr[0] = pos; hdr[1] = n; hdr[2] = r; hdr[3] = (u32)__builtin_return_address(0); hdr[4] = 0;   /* адрес назначения — только в снимке (snap.bin): он меняется от прогона к прогону */
    write(reads_fd, hdr, 20); if (r && r != (u32)-1) write(reads_fd, buf, r);
    if (snap_fd >= 0 && r && r != (u32)-1) {
      if (nsnap == capsnap) { capsnap = capsnap ? capsnap * 2 : 65536; snaps = (struct snaprec *)realloc(snaps, capsnap * sizeof *snaps); }
      snaps[nsnap].dst = buf; snaps[nsnap].n = r; nsnap++;
    }
  }
  return r;
}

/* ---------- безопасное чтение памяти и слежение за буфером карты (единый обработчик SIGSEGV/SIGTRAP) ---------- */
static sigjmp_buf safe_jmp; static volatile int in_safe;
struct watch { char *buf, *lo, *hi; u32 size; };          /* lo..hi — защищённые страницы, buf..buf+size — сам файл */
static struct watch watches[4]; static int nwatch, acc_fd = -1, stepping;
static struct sigaction old_segv;
static void protect_all(int prot) { int i; for (i = 0; i < nwatch; i++) mprotect(watches[i].lo, watches[i].hi - watches[i].lo, prot); }
static void on_segv(int sig, siginfo_t *si, void *ctx)
{
  ucontext_t *uc = (ucontext_t *)ctx; char *a = (char *)si->si_addr; int i, ours = 0;
  if (in_safe) siglongjmp(safe_jmp, 1);
  for (i = 0; i < nwatch; i++) if (a >= watches[i].lo && a < watches[i].hi) {
    ours = 1;
    if (a >= watches[i].buf && a < watches[i].buf + watches[i].size && acc_fd >= 0) {
      u32 rec[2]; rec[0] = a - watches[i].buf; rec[1] = (u32)uc->uc_mcontext.gregs[REG_EIP]; write(acc_fd, rec, 8);
    }
  }
  if (!ours) {                                              /* не наше — прежний обработчик (dspshim) */
    sigaction(SIGSEGV, &old_segv, 0); return;
  }
  protect_all(PROT_READ | PROT_WRITE);
  uc->uc_mcontext.gregs[REG_EFL] |= 0x100; stepping = 1;    /* один шаг — и снова закрыть */
}
static void on_trap(int sig, siginfo_t *si, void *ctx)
{
  ucontext_t *uc = (ucontext_t *)ctx;
  uc->uc_mcontext.gregs[REG_EFL] &= ~0x100; stepping = 0;
  protect_all(PROT_NONE);
}
static void install_handlers(void)
{
  static int done; struct sigaction sa;
  if (done) return; done = 1;
  memset(&sa, 0, sizeof sa); sa.sa_sigaction = on_segv; sa.sa_flags = SA_SIGINFO | SA_NODEFER; sigaction(SIGSEGV, &sa, &old_segv);
  memset(&sa, 0, sizeof sa); sa.sa_sigaction = on_trap; sa.sa_flags = SA_SIGINFO; sigaction(SIGTRAP, &sa, 0);
}
static int safe_copy(void *dst, const void *src, u32 n)
{
  volatile int ok = 1;
  install_handlers();
  in_safe = 1;
  if (sigsetjmp(safe_jmp, 1) == 0) memcpy(dst, src, n); else ok = 0;
  in_safe = 0;
  return ok;
}

/* puts("Loading OK") — конец LoadGame: снять память по адресам назначения всех чтений сохранения */
int puts(const char *str)
{
  static int (*real)(const char *);
  if (!real) real = (int (*)(const char *))dlsym(RTLD_NEXT, "puts");
  if (reads_fd >= 0 && str && strcmp(str, "Loading OK") == 0) {
    /* мир после загрузки: Realm — глобальный указатель 0x85c0b74; коллекции cArray, число элементов — +8:
       провинции +0x1468, отряды на карте +0x1f398, дороги +0x147c, перекрёстки/города +0x1490 (Realm::Load 0x81fbf8e…) */
    char *realm = 0; u32 c[4] = { 0, 0, 0, 0 }; int ok;
    ok = safe_copy(&realm, (void *)0x85c0b74, 4) && realm
      && safe_copy(&c[0], realm + 0x1470, 4) && safe_copy(&c[1], realm + 0x1f3a0, 4)
      && safe_copy(&c[2], realm + 0x1484, 4) && safe_copy(&c[3], realm + 0x1498, 4);
    fprintf(stderr, "level2: realm %s provinces=%u realmUnits=%u roads=%u crosses=%u\n", ok ? "ok" : "unreadable", c[0], c[1], c[2], c[3]);
  }
  if (snap_fd >= 0 && str && strcmp(str, "Loading OK") == 0) {
    u32 i; char *tmp = (char *)malloc(1 << 16);
    for (i = 0; i < nsnap; i++) {
      u32 h[3]; char *b = snaps[i].n <= (1 << 16) ? tmp : (char *)malloc(snaps[i].n);
      h[0] = (u32)snaps[i].dst; h[1] = snaps[i].n; h[2] = safe_copy(b, snaps[i].dst, snaps[i].n);
      write(snap_fd, h, 12); if (h[2]) write(snap_fd, b, snaps[i].n);
      if (b != tmp) free(b);
    }
    free(tmp);
    close(snap_fd); snap_fd = -1;
  }
  return real(str);
}

/* cFile::Load — для каждого .map (адрес возврата пишется: 0x81d6aee — cProvince::LoadFull, 0x8077b2b — cMap::SetupMap): закрыть страницы от offExtra до конца
   и писать каждое обращение родного кода к буферу (смещение в файле, EIP) — L2_MAPACC */
typedef struct { void *p; } PTR_t;
PTR_t Load__5cFileb(void *file, int b)
{
  static PTR_t (*real)(void *, int);
  PTR_t r; const char *name; u32 ra = (u32)__builtin_return_address(0);
  if (!real) real = (PTR_t (*)(void *, int))dlsym(RTLD_NEXT, "Load__5cFileb");
  r = real(file, b);
  name = AT(file, 0x14, const char *);
  if (acc_fd >= 0 && r.p && name && strstr(name, ".map") && nwatch < 4) {
    struct stat st; u32 l, m = 0xffffffff, ps = getpagesize();
    if (stat(name, &st) == 0 && st.st_size > 0x14) {
      struct watch *w = &watches[nwatch];
      w->buf = (char *)r.p; w->size = st.st_size;
      w->lo = (char *)(((u32)(w->buf + AT(w->buf, 8, u32))) & ~(ps - 1));
      w->hi = (char *)(((u32)(w->buf + w->size) + ps - 1) & ~(ps - 1));
      l = strlen(name); write(acc_fd, &m, 4); write(acc_fd, &l, 4); write(acc_fd, name, l); write(acc_fd, &w->size, 4); write(acc_fd, &ra, 4);
      install_handlers();
      nwatch++;
      mprotect(w->lo, w->hi - w->lo, PROT_NONE);
    }
  }
  return r;
}

void free(void *p)
{
  extern void __libc_free(void *);
  int i;
  for (i = 0; i < nwatch; i++) if ((char *)p == watches[i].buf) {
    mprotect(watches[i].lo, watches[i].hi - watches[i].lo, PROT_READ | PROT_WRITE);
    watches[i] = watches[--nwatch];
    break;
  }
  __libc_free(p);
}

void Fatal__FPc(char *msg)
{
  static void (*real)(char *);
  if (!real) real = (void (*)(char *))dlsym(RTLD_NEXT, "Fatal__FPc");
  if (trace_on) tstr("FATAL", msg);
  real(msg);
}

#undef strcpy
char *strcpy(char *d, const char *src)
{
  char *r = d;
  if (trace_on) tstr("CPY", src);
  while ((*d++ = *src++)) ;
  return r;
}

static int malloc_track; static u32 malloc_last;
void *malloc(size_t n)
{
  extern void *__libc_malloc(size_t);
  if (malloc_track) malloc_last = n;
  return __libc_malloc(n);
}

/* ---------- общие помощники ---------- */
static void rec_memblock(const char *name, void *mb)      /* cMemBlock_: +0 данные, +4 размер */
{
  char n2[64];
  sprintf(n2, "%s.size", name);
  rec32(n2, AT(mb, 4, u32));
  rec(name, AT(mb, 0, void *), AT(mb, 0, void *) ? AT(mb, 4, u32) : 0);
}
static void rec_palette(const char *name, void *pal)       /* cPalette: cMemBlock_ +0xc, число цветов +0x20 */
{
  u32 n;
  if (!pal) return;
  n = AT(pal, 0x20, u32);
  rec(name, AT(pal, 0xc, void *), AT(pal, 0xc, void *) ? n * 3 : 0);
}
static void rec_anim(void *o)                              /* cAnimBitmap */
{
  u32 n = AT(o, 0x38, u32);
  rec32("bmtype", AT(o, 0x34, u32));
  rec32("frames", n);
  rec("offsets", AT(o, 0x3c, void *), AT(o, 0x3c, void *) ? n * 4 : 0);
  rec("rects", AT(o, 0x40, void *), AT(o, 0x40, void *) ? n * 16 : 0);
  rec_memblock("data", (char *)o + 0xc);
}

/* ---------- обработчики ---------- */
static void h_text(char *path, char **a)
{
  static char buf[4 << 20], line[65536];
  char obj[0x100]; u32 n;
  memset(obj, 0, sizeof obj);
  __9cTextFilePCc(obj, path);
  n = Read__9cTextFilePvUl(obj, buf, sizeof buf);
  rec("data", buf, n);
  /* строки — как их читает игра: CountLines, затем столько же ReadLine (так делают 0x80788d0, 0x8050610, 0x812e750…) */
  memset(obj, 0, sizeof obj);
  __9cTextFilePCc(obj, path);
  if (OpenR__9cTextFileb(obj, 1)) {
    char *lines = (char *)malloc(n * 2 + 1024); u32 ln = 0; int cnt, i;
    cnt = CountLines__9cTextFilePi(obj, 0);
    for (i = 0; i < cnt && ln < n * 2; i++) {
      int l = ReadLine__9cTextFilePci(obj, line, sizeof line);
      memcpy(lines + ln, line, l + 1); ln += l + 1;
    }
    rec32("eof", IsEnd__C5cFile(obj));
    Close__5cFile(obj);
    rec32("lines.count", cnt);
    rec("lines", lines, ln);
  }
}

static void h_mhwanh(char *path, char **a)
{
  char obj[0x100]; void *pal;
  memset(obj, 0, sizeof obj);
  __12cData_BitmapPCcb(obj, path, 1);
  Lock__10cMemBlock_(obj + 0xc);   /* как в игре: Lock → _Validate → Load__12cData_Bitmap */
  rec32("width", AT(obj, 0x20, u32));
  rec32("height", AT(obj, 0x24, u32));
  rec_memblock("pixels", obj + 0xc);
  pal = AT(obj, 0x48, void *);
  if (pal) { rec32("palette.count", AT(pal, 0x20, u32)); rec_palette("palette", pal); }
}

static void h_sprite(char *path, char **a)
{
  char obj[0x100]; u32 i, np = 0; void **pals;
  memset(obj, 0, sizeof obj);
  __16cData_AnimBitmapPCcb(obj, path, 1);
  Lock__10cMemBlock_(obj + 0xc);   /* как в игре: Lock → _Validate → Load__16cData_AnimBitmap */
  rec_anim(obj);
  /* сжатые кадры (C1): родной блиттер LFB16_PutBitmap8C1_AMask в буфер памяти; палитра — тождественная (u16 = индекс),
     прозрачные пиксели блиттер не пишет — остаются 0; результат — по байту индекса на пиксель, кадры подряд */
  if (AT(obj, 0x34, u32) == 8) {
    u32 i, n = AT(obj, 0x38, u32), tot = 0; u16 pal[256]; u8 *outp; u32 *offs = AT(obj, 0x3c, u32 *); int *rc = AT(obj, 0x40, int *);
    for (i = 0; i < 256; i++) pal[i] = (u16)i;
    for (i = 0; i < n; i++) tot += (u32)rc[4 * i + 2] * (u32)rc[4 * i + 3];
    outp = (u8 *)malloc(tot + 1);
    tot = 0;
    for (i = 0; i < n; i++) {
      u32 w = rc[4 * i + 2], h = rc[4 * i + 3], k; u16 *dst = (u16 *)calloc(w * h + 1, 2);
      if (w && h) LFB16_PutBitmap8C1_AMask(AT(obj, 0xc, u8 *) + offs[i], dst, 0, pal, w, h, 0, 0);
      for (k = 0; k < w * h; k++) outp[tot + k] = (u8)dst[k];
      tot += w * h; free(dst);
    }
    rec("blit", outp, tot);
  }
  pals = AT(obj, 0x58, void **);
  if (pals && AT(obj, 0x48, u32 *)) np = AT(obj, 0x48, u32 *)[-1];   /* SPN: P палитр (длина массива +0x48) */
  else if (pals) np = 1;                                              /* SPR3: одна палитра (MakePalette в +0x58[0]) */
  rec32("palettes", np);
  for (i = 0; i < np; i++) { char nm[32]; sprintf(nm, "palette.%u", i); rec_palette(nm, pals[i]); }
}

static void h_mft(char *path, char **a)
{
  char obj[0x100]; u32 i, np; void **pals;
  memset(obj, 0, sizeof obj);
  __10cData_FontPCcb(obj, path, 1);
  Lock__10cMemBlock_(obj + 0xc);   /* как в игре: Lock → _Validate → Load__10cData_Font */
  rec_anim(obj);
  pals = AT(obj, 0x58, void **);
  np = pals ? (AT(obj, 0x4c, u32) ? AT(obj, 0x4c, u32) : 1) : 0;
  rec32("palettes", np);
  for (i = 0; i < np; i++) { char nm[32]; sprintf(nm, "palette.%u", i); rec_palette(nm, pals[i]); }
}

static void h_wav(char *path, char **a)
{
  char obj[0x100];
  memset(obj, 0, sizeof obj);
  __12cData_SamplePCc(obj, path);
  Lock__10cMemBlock_(obj + 0xc);   /* как в игре: Lock → _Validate → Load__12cData_Sample */
  rec32("format", AT(obj, 0x20, u8));
  rec32("stereo", AT(obj, 0x21, u8));
  rec32("rate", AT(obj, 0x22, u32));
  rec32("frames", AT(obj, 0x26, u32));
  rec_memblock("data", obj + 0xc);
}

static void h_sdb_entries(char *path, char **a);
static void h_sdb(char *path, char **a)
{
  char obj[0x200]; int rc;
  memset(obj, 0, sizeof obj);
  __15cLocaleDataBase(obj);
  malloc_track = 1; malloc_last = 0;
  rc = Load__15cLocaleDataBasePCcb(obj, path, 0);
  malloc_track = 0;
  rec32("rc", rc);
  /* буфер «ключ\0текст\0…» — последнее выделение в Read (__builtin_vec_new → malloc) */
  rec("buffer", AT(obj, 0x98, void *), malloc_last);
  h_sdb_entries(path, a);
}

/* .sdb по записям: глобальная база строк игры (VM_GetLocaleDataBase) — её список cLocaleEntry (ключи, которые
   использует код) после Load: +0xc ключ, +0x10 текст (или 0), +0x14 флаги. Запись: [u32 len][ключ][u32 флаги][u32 есть текст][u32 len][текст] */
static void h_sdb_entries(char *path, char **a)
{
  void *db = VM_GetLocaleDataBase__Fv(), *e; int rc; char *t = (char *)malloc(1 << 22); u32 n = 0, l, cnt = 0;
  rc = Load__15cLocaleDataBasePCcb(db, path, 0);
  rec32("entries.rc", rc);
  for (e = AT(db, 0, void *); e && AT(e, 0, void *); e = AT(e, 0, void *)) {
    const char *k = AT(e, 0xc, const char *), *x = AT(e, 0x10, const char *); u32 f = AT(e, 0x14, u8), has = x != 0;
    l = k ? strlen(k) : 0; memcpy(t + n, &l, 4); n += 4; memcpy(t + n, k, l); n += l;
    memcpy(t + n, &f, 4); n += 4; memcpy(t + n, &has, 4); n += 4;
    l = has ? strlen(x) : 0; memcpy(t + n, &l, 4); n += 4; memcpy(t + n, x, l); n += l; cnt++;
  }
  rec32("entries", cnt);
  rec("list", t, n);
}

static void dump_env(void *list)
{
  char *t = (char *)malloc(1 << 20); u32 n = 0; void *c, *v;
  for (c = AT(list, 0, void *); AT(c, 0, void *); c = AT(c, 0, void *)) {
    n += sprintf(t + n, "[%s]\n", AT(c, 0xc, char *));
    for (v = AT(c, 0x14, void *); AT(v, 0, void *); v = AT(v, 0, void *)) {
      int cnt = AT(v, 0xc, int), i, nv = cnt ? cnt : 1; char **arr = AT(v, 0x24, char **);
      n += sprintf(t + n, "%s\t%d", AT(v, 0x14, char *), cnt);
      for (i = 0; i < nv; i++) n += sprintf(t + n, "\t%s", arr[2 * i] ? arr[2 * i] : "(null)");
      n += sprintf(t + n, "\n");
    }
  }
  rec("tree", t, n);
}

static void h_ini(char *path, char **a)
{
  static char buf[100000]; char list[0x40], tf[0x100]; u32 n;
  memset(list, 0, sizeof list); memset(tf, 0, sizeof tf);
  __t5tList1Z9cEnvClass(list);
  if (a[0] && strcmp(a[0], "plain") == 0) {          /* mvos.cfg: движок читает cFile целиком (libmvos 0x94640) */
    FILE *f = fopen(path, "rb"); n = fread(buf, 1, sizeof buf, f); fclose(f);
  } else {                                           /* selap.txt: как theocracy.real 0x80b3e70 */
    __9cTextFilePCc(tf, path);
    n = Read__9cTextFilePvUl(tf, buf, 100000);
  }
  rec32("bytes", n);
  ProcIniFile__10cEnvSystemPCcUl(list, buf, n);
  dump_env(list);
}

static void h_idx(char *path, char **a)
{
  char obj[0x40]; u32 cnt;
  memset(obj, 0, sizeof obj);
  ((fn_idx_t)A_IDX)(obj, "level2", path);
  cnt = AT(obj, 0xc, u32 *)[0];
  rec("a", AT(obj, 0xc, void *), (cnt + 1) * 4);
  rec("b", AT(obj, 0x10, void *), (cnt + 1) * 4);
  rec("c", AT(obj, 0x14, void *), (cnt + 1) * 4);
}

static void h_tdanim(char *path, char **a)
{
  u32 i; void **rows = (void **)0x85a06e0; u8 rowbuf[32 * 9];
  ((fn_void_t)A_TDANIM)();
  rec("map", (void *)0x85a0760, 2000);
  for (i = 0; i < 32; i++) { rowbuf[i * 9] = rows[i] != 0; if (rows[i]) memcpy(rowbuf + i * 9 + 1, rows[i], 8); else memset(rowbuf + i * 9 + 1, 0, 8); }
  rec("rows", rowbuf, sizeof rowbuf);
}

static void h_dsc(char *path, char **a)
{
  /* путь строит сама функция: sprintf("data/descr/tribe/tribe%d.dsc", this[1]); объект — заглушка:
     this+0x28 — {u8 ?, u8 число параметров, …, +4 → int[]} (индекс проверяется по числу — ставим 0xff) */
  char obj[0x200]; int *arr = (int *)calloc(0x100, 4); int num = 0;
  sscanf(path, "data/descr/tribe/tribe%d.dsc", &num);
  memset(obj, 0, sizeof obj);
  obj[1] = (char)num; obj[0x29] = (char)0xff; AT(obj, 0x2c, int *) = arr;
  tlen = 0; trace_on = 1;
  ((fn_self_t)A_DSC)(obj);
  trace_on = 0;
  rec("obj", obj, 0x28);
  rec("arr", arr, 0x100 * 4);
  rec("trace", tbuf, tlen);
}

static void h_menucfg(char *path, char **a)
{
  char tf[0x100]; pt_t r; char *t = (char *)malloc(65536); u32 n = 0; int i;
  for (i = 0; a[i]; i++) {
    memset(tf, 0, sizeof tf);
    __9cTextFilePCc(tf, path);
    OpenR__9cTextFileb(tf, 1);
    r = ((fn_menu_t)A_MENU)(tf, a[i]);
    Close__5cFile(tf);
    n += sprintf(t + n, "%s %ld %ld\n", a[i], r.x, r.y);
  }
  rec("lookup", t, n);
}

static void h_mapanim(char *path, char **a)
{
  char obj[0x40]; void *node; char *t = (char *)malloc(1 << 20); u32 n = 0; char **ex;
  memset(obj, 0, sizeof obj);
  AT(obj, 0x8, void *) = obj + 0xc; AT(obj, 0xc, void *) = 0; AT(obj, 0x10, void *) = obj + 0x8;   /* пустой список */
  ((fn_mapanim_t)A_MAPANIM)(obj, path);
  for (node = AT(obj, 0x8, void *); AT(node, 0, void *); node = AT(node, 0, void *))
    n += sprintf(t + n, "%s %d %d %u %u %u\n", AT(node, 0x10, char *), AT(node, 0x14, int), AT(node, 0x18, int),
                 AT(node, 0x1c, u32), AT(node, 0x20, u32), AT(node, 0x29, u32));
  rec("anims", t, n);
  n = 0;
  for (ex = (char **)0x84c9480; *ex; ex++) n += sprintf(t + n, "%s\n", *ex);
  rec("excluded", t, n);
}

static void h_map(char *path, char **a)
{
  /* cMap: +0x14 имя файла; SetupMap (0x8077ad0) → клетки по 15 байт в cMemBlock (+0x40020+0xc), указатель +0x40040,
     размеры +0x40044 / +0x40048 */
  char *obj = (char *)calloc(0x41000, 1);
  AT(obj, 0x14, const char *) = path;
  ((fn_self_t)A_SETUPMAP)(obj);
  rec32("w", AT(obj, 0x40044, u32));
  rec32("h", AT(obj, 0x40048, u32));
  rec_memblock("cells", obj + 0x40020 + 0xc);
}

static void h_rolldemo(char *path, char **a)
{
  /* rd.txt разбирает глобальный конструктор cRDFrameCounter до main — трасса снята там (L2_PRETRACE=1);
     в дамп — только кусок от открытия rd.txt до следующего открытия cTextFile */
  char *b, *e, key[512];
  if (!tbuf) { rec("trace", "", 0); return; }
  tbuf[tlen] = 0;
  sprintf(key, "OPEN %s\n", path);
  b = strstr(tbuf, key);
  if (!b) { rec("trace", "", 0); return; }
  e = strstr(b + 1, "\nOPEN ");
  rec("trace", b, e ? (u32)(e + 1 - b) : (u32)(tbuf + tlen - b));
}

static volatile u32 A_LOADGAME = 0x81a07f0;
typedef int (*fn_load_t)(const char *path, int flag);
static void h_savestate(char *path, char **a)
{
  /* LoadGame (0x81a07f0): читает 0x48 байт заголовка, сверяет «theosg42» (иначе Fatal «header check failed»),
     дальше грузит мир. Трасса пишется в файл сразу (процесс может упасть дальше в загрузке мира). */
  char tp[4096]; int r;
  extern char *l2_outpath;
  sprintf(tp, "%s.trace", l2_outpath);
  tracefd = open(tp, O_WRONLY | O_CREAT | O_TRUNC, 0644);
  sprintf(tp, "%s.reads", l2_outpath);
  reads_fd = open(tp, O_WRONLY | O_CREAT | O_TRUNC, 0644);
  read_match = path; trace_on = 1;
  r = ((fn_load_t)A_LOADGAME)(path, 0);
  tprintf("RET %d\n", r);
  trace_on = 0;
  rec32("ret", r);
}

/* .man: конструктор 0x82143f0 (cTextFile на путь) + разбор 0x8214ac0: CountLines, ReadLine, strtok " " + strtol ×5
   → +0x28 число записей, +0x2c записи по 14 байт: +0 u32, +4 u32, +8 u8, +9 u32, +0xd u8 */
static volatile u32 A_MAN_CTOR = 0x82143f0, A_MAN_PARSE = 0x8214ac0, A_FORMS = 0x8054bb0,
                    A_MITEM_CTOR = 0x8214d60, A_MITEM_PARSE = 0x8214ef0, A_HERO_CTOR = 0x8215130, A_HERO_PARSE = 0x8215300;
typedef void (*fn_ctor_t)(void *self, const char *path);
static void h_man(char *path, char **a)
{
  char obj[0x40]; u32 n;
  memset(obj, 0, sizeof obj);
  ((fn_ctor_t)A_MAN_CTOR)(obj, path);
  ((fn_self_t)A_MAN_PARSE)(obj);
  n = AT(obj, 0x28, u32);
  rec32("count", n);
  rec("records", AT(obj, 0x2c, void *), n * 14);
}

/* hero.cfg / mitem.cfg: те же «конструктор + разбор» (0x8215130/0x8215300, 0x8214d60/0x8214ef0) через cTextFile —
   файлы открытым текстом, родной разбор кончается Fatal; трасса — в файл (процесс падает) */
static void h_cfgtable(char *path, char **a)
{
  char obj[0x40], tp[4096]; extern char *l2_outpath; int hero = strstr(path, "hero") != 0;
  sprintf(tp, "%s.trace", l2_outpath);
  tracefd = open(tp, O_WRONLY | O_CREAT | O_TRUNC, 0644);
  trace_on = 1;
  memset(obj, 0, sizeof obj);
  ((fn_ctor_t)(hero ? A_HERO_CTOR : A_MITEM_CTOR))(obj, path);
  ((fn_self_t)(hero ? A_HERO_PARSE : A_MITEM_PARSE))(obj);
  trace_on = 0;
  rec32("count", AT(obj, 0x28, u32));
}

/* descr/forms: cBattleFormations::cBattleFormations 0x8054bb0(this, путь): «>id» (≤12), 11 строк по 11 символов → this[id*121 + row*11 + col], «<» */
static void h_forms(char *path, char **a)
{
  static char obj[13 * 121 + 64];
  memset(obj, 0, sizeof obj);
  ((fn_ctor_t)A_FORMS)(obj, path);
  rec("grid", obj, 13 * 121);
}

struct handler { const char *fmt; void (*fn)(char *, char **); };
static struct handler handlers[] = {
  { "text", h_text }, { "mhwanh", h_mhwanh }, { "sprite", h_sprite }, { "mft", h_mft }, { "wav", h_wav },
  { "sdb", h_sdb }, { "ini", h_ini }, { "idx", h_idx }, { "tdanim", h_tdanim }, { "dsc-tribe", h_dsc },
  { "menucfg", h_menucfg }, { "mapanim", h_mapanim }, { "map", h_map }, { "rolldemo", h_rolldemo }, { "savestate", h_savestate },
  { "numtable", h_man }, { "numtable-cfg", h_cfgtable }, { "dsc-forms", h_forms },
  { 0, 0 }
};

static void crash(int sig, siginfo_t *si, void *ctx)
{
  ucontext_t *uc = (ucontext_t *)ctx;
  fprintf(stderr, "level2: signal %d addr %p eip %08x\n", sig, si->si_addr, (u32)uc->uc_mcontext.gregs[REG_EIP]);
  _exit(128 + sig);
}

char *l2_outpath;
static void __attribute__((constructor)) pre(void)
{
  if (getenv("L2_PRETRACE")) trace_on = 1;
  if (getenv("L2_TRACE")) {                     /* живой прогон игры: трасса в файл с самого начала */
    tracefd = open(getenv("L2_TRACE"), O_WRONLY | O_CREAT | O_TRUNC, 0644);
    trace_on = 1;
  }
  if (getenv("L2_READS")) {                     /* живой прогон: двоичная трасса cFile::Read для файлов L2_READ_MATCH */
    reads_fd = open(getenv("L2_READS"), O_WRONLY | O_CREAT | O_TRUNC, 0644);
    read_match = getenv("L2_READ_MATCH");
  }
  if (getenv("L2_SNAP")) snap_fd = open(getenv("L2_SNAP"), O_WRONLY | O_CREAT | O_TRUNC, 0644);
  if (getenv("L2_MAPACC")) acc_fd = open(getenv("L2_MAPACC"), O_WRONLY | O_CREAT | O_TRUNC, 0644);
}

static void mkdirs(char *p)
{
  char *s;
  for (s = p + 1; *s; s++) if (*s == '/') { *s = 0; mkdir(p, 0755); *s = '/'; }
}

int main(int argc, char **argv, char **envp)
{
  FILE *jobs, *st; char line[4096], outp[4096];
  if (!getenv("L2_HARNESS")) {                   /* не харнесс — обычная игра (живой прогон с трассой) */
    int (*real)(int, char **, char **) = (int (*)(int, char **, char **))dlsym(RTLD_NEXT, "main");
    return real(argc, argv, envp);
  }
  trace_on = 0;   /* трасса до main (L2_PRETRACE) остаётся в tbuf для rolldemo */
  if (argc < 3) { fprintf(stderr, "usage: theocracy.real JOBS OUTDIR\n"); return 2; }
  jobs = fopen(argv[1], "r");
  if (!jobs) { perror(argv[1]); return 2; }
  sprintf(outp, "%s/status.txt", argv[2]); mkdirs(outp);
  st = fopen(outp, "w");
  setvbuf(st, 0, _IOLBF, 0);
  while (fgets(line, sizeof line, jobs)) {
    char *w[64]; int nw = 0; char *s; struct handler *h; pid_t pid; int status, code;
    for (s = strtok(line, " \t\r\n"); s && nw < 63; s = strtok(0, " \t\r\n")) w[nw++] = s;
    w[nw] = 0;
    if (nw < 2 || w[0][0] == '#') continue;
    for (h = handlers; h->fmt && strcmp(h->fmt, w[0]); h++) ;
    if (!h->fmt) { fprintf(st, "%s %s nohandler\n", w[0], w[1]); continue; }
    fflush(0);
    pid = fork();
    if (pid == 0) {
      sprintf(outp, "%s/%s/%s.bin", argv[2], w[0], w[1]); mkdirs(outp); l2_outpath = outp;
      out = fopen(outp, "wb");
      setvbuf(stdout, 0, _IONBF, 0);
      printf("level2: %s %s\n", w[0], w[1]);
      { struct sigaction sa; memset(&sa, 0, sizeof sa); sa.sa_sigaction = crash; sa.sa_flags = SA_SIGINFO; sigaction(SIGSEGV, &sa, 0); sigaction(SIGBUS, &sa, 0); }
      alarm(60);
      h->fn(w[1], w + 2);
      fclose(out);
      _exit(0);
    }
    waitpid(pid, &status, 0);
    code = WIFEXITED(status) ? WEXITSTATUS(status) : 128 + WTERMSIG(status);
    fprintf(st, "%s %s %d\n", w[0], w[1], code);
  }
  fclose(st);
  return 0;
}
