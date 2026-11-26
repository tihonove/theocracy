/* Подмены железа для Theocracy (LD_PRELOAD). Собирается в woody-окружении:
 *   gcc-2.95 -shared -fPIC -O2 -o /usr/local/lib/dspshim.so dspshim.c -ldl
 * Сообщения пишет в stderr с префиксом "dspshim:".
 *
 * 1. Звуковая карта OSS. /dev/dsp в контейнере — это FIFO, снаружи его читает pacat.
 *    На FIFO ioctl-и звуковой карты не работают, и игра выключает звук; здесь
 *    SNDCTL_DSP_* отвечают «успехом», а буфер FIFO уменьшается до 8 КБ (≈90 мс).
 * 2. Скорость: THEO_SPEED=k делит интервал ITIMER_REAL (игровой такт 33 мс) на k.
 *    ITIMER_PROF не трогаем — это профилировщик gprof (бинарник собран с -pg).
 * 3. CD-audio (музыка игры — аудиодорожки компакт-диска). /dev/cdrom в контейнере — ISO,
 *    ioctl-и привода на нём не работают. Здесь эмулируются READTOCHDR, READTOCENTRY,
 *    PLAYTRKIND, PLAYMSF, SUBCHNL, STOP, PAUSE, RESUME: таблица дорожек — /etc/cdtracks.txt
 *    (из .mds, см. mds2tracks.py), звук читается из образа $THEO_CDIMAGE (сырой .mdf,
 *    сектора 2352 байта = CD-DA 44100/стерео/s16le) дочерним процессом и пишется в FIFO
 *    /dev/cdaudio (снаружи — второй pacat). Нет /dev/cdaudio — дочерний процесс просто
 *    «играет» тишину по времени, чтобы игра видела нормальную смену дорожек.
 * 4. Консоль разработчика: SIGURG → cVOConsole::Edit в начале кадра; ответы консоли дублируются в stderr
 *    строками «console| …» (см. ниже и out/console.md).
 * 5. Падения: SIGSEGV/SIGBUS/… — печать адреса и цепочки кадров с именами (dladdr) строками «dspshim: CRASH».
 * 6. Журнал звуков (этап 21): THEO_SOUNDLOG=путь — каждый запуск/остановка сэмпла строкой в файл (см. внизу).
 *    Без переменной перехваты звука только зовут настоящие функции, поведение не меняется.
 * 7. Журнал CD (этап 22): THEO_CDLOG=путь — каждый ioctl привода CD и смена режима cCDPlayer строкой в файл (см. внизу).
 *    Без переменной ничего не пишется, поведение не меняется.
 */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/ioctl.h>
#include <sys/soundcard.h>
#include <sys/time.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <ucontext.h>
#include <sched.h>
#include <linux/cdrom.h>

static int (*real_open)(const char *, int, ...);
static int (*real_ioctl)(int, unsigned long, ...);
static int (*real_close)(int);
static int (*real_setitimer)(__itimer_which_t, const struct itimerval *, struct itimerval *);

static void init(void)
{
    if (!real_open) {
        real_open = dlsym(RTLD_NEXT, "open");
        real_ioctl = dlsym(RTLD_NEXT, "ioctl");
        real_close = dlsym(RTLD_NEXT, "close");
        real_setitimer = dlsym(RTLD_NEXT, "setitimer");
    }
}

/* ------------------------------------------------------------------ звук OSS */
static int dsp_fd = -1;
static int mix_go[2] = {-1, -1}, mix_done[2] = {-1, -1};   /* см. «затвор микшера» внизу */
static int rate = 8000, channels = 1, fmt = AFMT_U8;

static void report(const char *what)
{
    fprintf(stderr, "dspshim: %s rate=%d channels=%d fmt=%s\n", what, rate, channels,
            fmt == AFMT_S16_LE ? "s16le" : fmt == AFMT_U8 ? "u8" : "other");
}

static int dsp_ioctl(unsigned long req, void *arg)
{
    int *ip = (int *)arg;
    switch (req) {
    case SNDCTL_DSP_SPEED:    rate = *ip; report("speed"); return 0;
    case SNDCTL_DSP_STEREO:   channels = *ip ? 2 : 1; report("stereo"); return 0;
    case SNDCTL_DSP_CHANNELS: channels = *ip; report("channels"); return 0;
    case SNDCTL_DSP_SETFMT:   if (*ip != AFMT_QUERY) fmt = *ip; else *ip = fmt; report("setfmt"); return 0;
    case SNDCTL_DSP_GETFMTS:  *ip = AFMT_U8 | AFMT_S16_LE; return 0;
    case SNDCTL_DSP_GETCAPS:  *ip = DSP_CAP_TRIGGER; return 0;
    case SNDCTL_DSP_GETBLKSIZE: *ip = 4096; return 0;
    case SNDCTL_DSP_GETOSPACE: {
        audio_buf_info *b = (audio_buf_info *)arg;
        b->fragments = 4; b->fragstotal = 4; b->fragsize = 4096; b->bytes = 16384;
        return 0;
    }
    default:
        return 0; /* SETFRAGMENT, RESET, SYNC, POST, SETTRIGGER и прочее — просто «да» */
    }
}

/* ------------------------------------------------------------------ CD-audio */
#define MAXTRK 99
#define MAXCDFD 16
struct track { int audio; long lba; long long off; long nsec; };
static struct track trk[MAXTRK + 1];
static int ntrk = 0;               /* номера дорожек 1..ntrk */
static int cd_fds[MAXCDFD];
static int n_cd_fds = 0;

static pid_t player = 0;           /* дочерний процесс-проигрыватель */
static int play_first = 0, play_last = 0;
static long play_lba0 = 0, play_lba_end = 0;   /* диапазон LBA текущего проигрывания */
static struct timeval play_t0;     /* когда начали (с поправкой на паузы) */
static struct timeval pause_t0;
static int cd_status = CDROM_AUDIO_NO_STATUS;

static void load_tracks(void)
{
    FILE *f;
    int n; char kind[16]; long lba, nsec; long long off;
    if (ntrk) return;
    f = fopen("/etc/cdtracks.txt", "r");
    if (!f) { fprintf(stderr, "dspshim: нет /etc/cdtracks.txt — CD-audio выключен\n"); return; }
    while (fscanf(f, "%d %15s %ld %lld %ld", &n, kind, &lba, &off, &nsec) == 5) {
        if (n < 1 || n > MAXTRK) continue;
        trk[n].audio = strcmp(kind, "audio") == 0;
        trk[n].lba = lba; trk[n].off = off; trk[n].nsec = nsec;
        if (n > ntrk) ntrk = n;
    }
    fclose(f);
    fprintf(stderr, "dspshim: CD: %d дорожек\n", ntrk);
}

static int is_cd_fd(int fd)
{
    int i;
    for (i = 0; i < n_cd_fds; i++) if (cd_fds[i] == fd) return 1;
    return 0;
}

static void lba_to_msf(long lba, struct cdrom_msf0 *m)
{
    lba += CD_MSF_OFFSET;
    m->minute = lba / (CD_SECS * CD_FRAMES);
    m->second = (lba / CD_FRAMES) % CD_SECS;
    m->frame = lba % CD_FRAMES;
}

static long msf_to_lba(int mi, int s, int fr) { return (mi * CD_SECS + s) * CD_FRAMES + fr - CD_MSF_OFFSET; }

static int track_of_lba(long lba)
{
    int t;
    for (t = ntrk; t >= 1; t--) if (lba >= trk[t].lba) return t;
    return 1;
}

/* LBA -> смещение в .mdf (аудио лежит подряд, сектор = 2352 байта) */
static long long lba_to_off(long lba)
{
    int t = track_of_lba(lba);
    return trk[t].off + (long long)(lba - trk[t].lba) * 2352;
}

static long track_end_lba(int t) { return trk[t].lba + trk[t].nsec; }

static void stop_player(void)
{
    if (player > 0) {
        kill(player, SIGKILL);
        waitpid(player, NULL, 0);
        player = 0;
    }
}

static long elapsed_ms(void)
{
    struct timeval now;
    gettimeofday(&now, NULL);
    return (now.tv_sec - play_t0.tv_sec) * 1000L + (now.tv_usec - play_t0.tv_usec) / 1000L;
}

/* проверить, не доиграл ли проигрыватель.
 * Дочерний процесс запускает тот поток игры, что позвал PLAY (главный), а SUBCHNL чаще зовёт поток cCDPlayer: в LinuxThreads
 * чужого ребёнка waitpid не видит (ECHILD), и «завершено» не наступало никогда (этап 22, журнал CD). THEO_CD_TIMEEND=1 —
 * завершать ещё и по времени: длина диапазона nsec/75 с с поправкой на паузы, как настоящий привод. Без переменной — как было. */
static void poll_player(void)
{
    static int timeend = -1;
    if (timeend < 0) timeend = getenv("THEO_CD_TIMEEND") != 0;
    if (player > 0 && cd_status == CDROM_AUDIO_PLAY) {
        if (waitpid(player, NULL, WNOHANG) == player) {
            player = 0;
            cd_status = CDROM_AUDIO_COMPLETED;
        } else if (timeend && elapsed_ms() >= (play_lba_end - play_lba0) * 1000L / 75) {
            kill(player, SIGKILL);
            waitpid(player, NULL, WNOHANG);
            player = 0;
            cd_status = CDROM_AUDIO_COMPLETED;
        }
    }
}

static void child_play(long long off, long nsec)
{
    const char *img = getenv("THEO_CDIMAGE");
    char buf[2352 * 32];
    int in, out, i;
    struct itimerval zero;
    long left = nsec, n;
    memset(&zero, 0, sizeof zero);
    real_setitimer(ITIMER_REAL, &zero, NULL);
    real_setitimer(ITIMER_PROF, &zero, NULL);
    for (i = 0; i < 32; i++) signal(i, SIG_DFL);
    out = real_open("/dev/cdaudio", O_WRONLY);
    in = img ? real_open(img, O_RDONLY) : -1;
    if (out >= 0) fcntl(out, 1031, 16384);   /* F_SETPIPE_SZ: ≈90 мс при 44100/стерео/16 */
    if (out < 0 || in < 0) {
        /* нечем играть — просто выждать длительность, как настоящий привод */
        usleep(1);
        sleep((unsigned)(nsec / 75));
        _exit(0);
    }
    lseek64(in, off, SEEK_SET);
    while (left > 0) {
        n = left > 32 ? 32 : left;
        if (read(in, buf, n * 2352) != n * 2352) break;
        if (write(out, buf, n * 2352) != n * 2352) break;
        left -= n;
    }
    _exit(0);
}

static int start_play(long lba0, long lba_end, int t0, int t1)
{
    pid_t p;
    stop_player();
    if (lba_end <= lba0) return -1;
    p = fork();
    if (p < 0) return -1;
    if (p == 0) child_play(lba_to_off(lba0), lba_end - lba0);
    player = p;
    play_first = t0; play_last = t1;
    play_lba0 = lba0; play_lba_end = lba_end;
    gettimeofday(&play_t0, NULL);
    cd_status = CDROM_AUDIO_PLAY;
    fprintf(stderr, "dspshim: CD play tracks %d..%d (LBA %ld..%ld)\n", t0, t1, lba0, lba_end);
    return 0;
}

static int cd_debug = -1;
static int cd_ioctl2(unsigned long req, void *arg);
static void cdlog_ioctl(unsigned long req, void *arg, int r);   /* журнал CD (этап 22), внизу */
static void cdlog_frame(void);
static long cdl_main_pid;   /* главный поток (shim_ctor) — для поля th журнала CD */
static int cd_ioctl(unsigned long req, void *arg)
{
    int r;
    if (cd_debug < 0) cd_debug = getenv("THEO_SHIM_DEBUG") != 0;
    r = cd_ioctl2(req, arg);
    if (cd_debug) fprintf(stderr, "dspshim: cd ioctl 0x%lx -> %d\n", req, r);
    cdlog_ioctl(req, arg, r);
    return r;
}

static int cd_ioctl2(unsigned long req, void *arg)
{
    load_tracks();
    poll_player();
    switch (req) {
    case CDROMREADTOCHDR: {
        struct cdrom_tochdr *h = arg;
        if (!ntrk) return -1;
        h->cdth_trk0 = 1; h->cdth_trk1 = ntrk;
        return 0;
    }
    case CDROMREADTOCENTRY: {
        struct cdrom_tocentry *e = arg;
        int t = e->cdte_track;
        long lba;
        if (t == CDROM_LEADOUT) lba = track_end_lba(ntrk);
        else if (t >= 1 && t <= ntrk) lba = trk[t].lba;
        else { errno = EINVAL; return -1; }
        e->cdte_adr = 1;
        e->cdte_ctrl = (t != CDROM_LEADOUT && !trk[t].audio) ? CDROM_DATA_TRACK : 0;
        if (e->cdte_format == CDROM_MSF) lba_to_msf(lba, &e->cdte_addr.msf);
        else e->cdte_addr.lba = lba;
        e->cdte_datamode = 0;
        return 0;
    }
    case CDROMPLAYTRKIND: {
        struct cdrom_ti *ti = arg;
        int t0 = ti->cdti_trk0, t1 = ti->cdti_trk1;
        if (t1 > ntrk) t1 = ntrk;
        if (t0 < 1 || t0 > ntrk || t1 < t0 || !trk[t0].audio) { errno = EINVAL; return -1; }
        return start_play(trk[t0].lba, track_end_lba(t1), t0, t1);
    }
    case CDROMPLAYMSF: {
        struct cdrom_msf *m = arg;
        long a = msf_to_lba(m->cdmsf_min0, m->cdmsf_sec0, m->cdmsf_frame0);
        long b = msf_to_lba(m->cdmsf_min1, m->cdmsf_sec1, m->cdmsf_frame1);
        return start_play(a, b, track_of_lba(a), track_of_lba(b - 1));
    }
    case CDROMSUBCHNL: {
        struct cdrom_subchnl *sc = arg;
        long lba = play_lba0, rel;
        int t;
        if (cd_status == CDROM_AUDIO_PLAY) lba = play_lba0 + elapsed_ms() * 75 / 1000;
        else if (cd_status == CDROM_AUDIO_PAUSED) {
            lba = play_lba0 + ((pause_t0.tv_sec - play_t0.tv_sec) * 1000L + (pause_t0.tv_usec - play_t0.tv_usec) / 1000L) * 75 / 1000;
        } else if (cd_status == CDROM_AUDIO_COMPLETED) lba = play_lba_end - 1;
        if (lba >= play_lba_end) lba = play_lba_end - 1;
        if (lba < 0) lba = 0;
        t = ntrk ? track_of_lba(lba) : 1;
        rel = lba - trk[t].lba;
        sc->cdsc_audiostatus = cd_status;
        sc->cdsc_adr = 1;
        sc->cdsc_ctrl = trk[t].audio ? 0 : CDROM_DATA_TRACK;
        sc->cdsc_trk = t;
        sc->cdsc_ind = 1;
        if (sc->cdsc_format == CDROM_MSF) {
            lba_to_msf(lba, &sc->cdsc_absaddr.msf);
            sc->cdsc_reladdr.msf.minute = rel / (CD_SECS * CD_FRAMES);
            sc->cdsc_reladdr.msf.second = (rel / CD_FRAMES) % CD_SECS;
            sc->cdsc_reladdr.msf.frame = rel % CD_FRAMES;
        } else {
            sc->cdsc_absaddr.lba = lba;
            sc->cdsc_reladdr.lba = rel;
        }
        /* как у настоящих приводов: «завершено» сообщается один раз */
        if (cd_status == CDROM_AUDIO_COMPLETED) cd_status = CDROM_AUDIO_NO_STATUS;
        return 0;
    }
    case CDROMSTOP:
        stop_player();
        cd_status = CDROM_AUDIO_NO_STATUS;
        return 0;
    case CDROMPAUSE:
        if (player > 0 && cd_status == CDROM_AUDIO_PLAY) {
            kill(player, SIGSTOP);
            gettimeofday(&pause_t0, NULL);
            cd_status = CDROM_AUDIO_PAUSED;
        }
        return 0;
    case CDROMRESUME:
        if (player > 0 && cd_status == CDROM_AUDIO_PAUSED) {
            struct timeval now;
            gettimeofday(&now, NULL);
            play_t0.tv_sec += now.tv_sec - pause_t0.tv_sec;
            play_t0.tv_usec += now.tv_usec - pause_t0.tv_usec;
            kill(player, SIGCONT);
            cd_status = CDROM_AUDIO_PLAY;
        }
        return 0;
    default:
        return 0; /* START, EJECT, VOLCTRL, VOLREAD, RESET и прочее — «да» */
    }
}

/* ------------------------------------------------------------------ выход по SIGTERM
 * THEO_TERM_EXIT=1: SIGTERM → корректный выход с записью gmon.out (профиль gprof).
 * Обычный exit(0) не годится: глобальные деструкторы игры (_fini → __do_global_dtors_aux) часто падают
 * (SIGSEGV, переход по адресу 0 — объект из уже выгруженной библиотеки), и до записи gmon.out дело не доходит.
 * Поэтому: fflush, _mcleanup() из libc (он и пишет gmon.out — то же, что делает atexit gcrt), затем _exit(0).
 * Первый SIGTERM только поднимает флаг — выходим в начале следующего кадра (перехват cScreen::BeginRefresh ниже),
 * когда главный поток не посреди работы; второй SIGTERM (кадров нет — загрузка и т. п.) — выход сразу.
 * В журнале «dspshim: SIGTERM -> exit(0)». */
static volatile sig_atomic_t want_exit;
static void clean_exit(const char *how)
{
    void (*mcleanup)(void) = (void (*)(void))dlsym(RTLD_DEFAULT, "_mcleanup");
    fflush(NULL);
    if (mcleanup) mcleanup();
    fprintf(stderr, "dspshim: SIGTERM -> exit(0) %s, gmon.out %s\n", how, mcleanup ? "written" : "NOT written (no _mcleanup)");
    _exit(0);
}
static void on_term(int sig)
{
    if (!want_exit) { want_exit = 1; return; }
    clean_exit("(second SIGTERM)");
}

/* ------------------------------------------------------------------ консоль разработчика
 * В одиночной игре клавиши, открывающей консоль, нет (📖 по коду: единственный вызов cVOConsole::Edit в игре —
 * чат-консоль по клавише V и только в сетевой игре; консоль разработчика по адресу 0x85c0fe0 настраивается
 * (Setup, SetExitKey Alt+C, ChangeShell на текущий экран), но не открывается). Обход: по SIGURG поднимаем флаг,
 * и в начале следующего кадра (перехват cScreen::BeginRefresh, его зовёт главный цикл игры) вызываем
 * cVOConsole::Edit(консоль) — так же, как игра открывает чат. Дальше ввод идёт обычными клавишами,
 * Return выполняет команду (cConsole::Process → разбор команд экрана), Alt+C закрывает.
 * Адрес объекта консоли — THEO_CONSOLE_OBJ (по умолчанию 0x85c0fe0 для theocracy.real Linux 1.0). */
static volatile sig_atomic_t want_console;
static void on_urg(int sig) { want_console = 1; }

static void mix_window(void);
static void slog_frame(void);
static struct timeval shim_t0;     /* старт процесса (журнал звуков: ms=) */
static unsigned long shim_frame;   /* число вызовов cScreen::BeginRefresh с запуска (журнал звуков: f=) */

void BeginRefresh__7cScreen(void *screen)
{
    static void (*real)(void *);
    static void (*edit)(void *);
    shim_frame++;
    if (!real) {
        real = dlsym(RTLD_NEXT, "BeginRefresh__7cScreen");
        edit = dlsym(RTLD_NEXT, "Edit__10cVOConsole");
    }
    if (want_exit) clean_exit("(at frame start)");
    if (want_console) {
        const char *s = getenv("THEO_CONSOLE_OBJ");
        void *obj = (void *)strtoul(s ? s : "0x85c0fe0", 0, 0);
        want_console = 0;
        fprintf(stderr, "dspshim: console: Edit__10cVOConsole(%p)\n", obj);
        if (edit) edit(obj);
    }
    slog_frame();
    cdlog_frame();
    mix_window();
    if (real) real(screen);
}

/* Ответы консоли игра пишет только в окно консоли (cConsole::Print), не в stdout. Перехват Print из игры:
 * каждая строка дублируется в stderr как «console| …», чтобы ответ был в журнале прогона (game.log).
 * Печать изнутри libmvos (например «Unknown command») перехватом не видна — она идёт мимо PLT игры. */
void Print__8cConsolePCce(void *con, const char *fmt, ...)
{
    static void (*real)(void *, const char *, ...);
    char buf[4096], *p, *e;
    va_list ap;
    if (!real) real = dlsym(RTLD_NEXT, "Print__8cConsolePCce");
    va_start(ap, fmt);
    vsnprintf(buf, sizeof buf, fmt ? fmt : "", ap);
    va_end(ap);
    for (p = buf; *p; p = e) {
        e = strchr(p, '\n');
        if (!e) e = p + strlen(p);
        fprintf(stderr, "console| %.*s\n", (int)(e - p), p);
        if (*e) e++;
    }
    if (real) real(con, "%s", buf);
}

/* Падение (SIGSEGV/SIGBUS/SIGILL/SIGFPE): напечатать адрес команды, адрес обращения и 16 слов стека
 * (адреса возврата — для поиска по дизассемблеру), потом упасть как обычно. */
static void crash_where(unsigned long a)
{
    Dl_info di;
    if (dladdr((void *)a, &di) && di.dli_fname)
        fprintf(stderr, "dspshim: CRASH   0x%08lx = %s+0x%lx (%s+0x%lx)\n", a, di.dli_fname,
                a - (unsigned long)di.dli_fbase, di.dli_sname ? di.dli_sname : "?",
                di.dli_saddr ? a - (unsigned long)di.dli_saddr : 0);
    else
        fprintf(stderr, "dspshim: CRASH   0x%08lx = ?\n", a);
}

static void on_crash(int sig, siginfo_t *si, void *uc_)
{
    ucontext_t *uc = uc_;
    unsigned long *sp = (unsigned long *)uc->uc_mcontext.gregs[REG_ESP];
    unsigned long *bp = (unsigned long *)uc->uc_mcontext.gregs[REG_EBP];
    int i;
    fprintf(stderr, "dspshim: CRASH sig %d pid %d eip 0x%lx addr %p esp %p ebp %p\n", sig, getpid(),
            (unsigned long)uc->uc_mcontext.gregs[REG_EIP], si->si_addr, (void *)sp, (void *)bp);
    fprintf(stderr, "dspshim: CRASH stack:");
    for (i = 0; i < 16; i++) fprintf(stderr, " %08lx", sp[i]);
    fprintf(stderr, "\ndspshim: CRASH frames:");
    for (i = 0; i < 12 && bp && (unsigned long)bp > (unsigned long)sp && (unsigned long)bp - (unsigned long)sp < 0x100000; i++) {
        fprintf(stderr, " %08lx", bp[1]);
        bp = (unsigned long *)bp[0];
    }
    fprintf(stderr, "\n");
    crash_where((unsigned long)uc->uc_mcontext.gregs[REG_EIP]);
    {   /* отображения памяти рядом с адресом обращения (±4 МБ): что там было/есть */
        FILE *m = fopen("/proc/self/maps", "r");
        char ln[256];
        unsigned long a = (unsigned long)si->si_addr, lo, hi;
        while (m && fgets(ln, sizeof ln, m))
            if (sscanf(ln, "%lx-%lx", &lo, &hi) == 2 && hi + 0x400000 > a && lo < a + 0x400000)
                fprintf(stderr, "dspshim: CRASH map %s", ln);
        if (m) fclose(m);
    }
    bp = (unsigned long *)uc->uc_mcontext.gregs[REG_EBP];
    for (i = 0; i < 12 && bp && (unsigned long)bp > (unsigned long)sp && (unsigned long)bp - (unsigned long)sp < 0x100000; i++) {
        crash_where(bp[1]);
        bp = (unsigned long *)bp[0];
    }
    signal(sig, SIG_DFL);
    raise(sig);
}

static void shim_ctor(void) __attribute__((constructor));
static void shim_ctor(void)
{
    struct sigaction sa;
    gettimeofday(&shim_t0, NULL);
    cdl_main_pid = syscall(20);
    memset(&sa, 0, sizeof sa);
    sa.sa_sigaction = on_crash;
    sa.sa_flags = SA_SIGINFO | SA_ONSTACK;
    sigaction(SIGSEGV, &sa, 0);
    sigaction(SIGBUS, &sa, 0);
    sigaction(SIGILL, &sa, 0);
    sigaction(SIGFPE, &sa, 0);
    if (getenv("THEO_TERM_EXIT")) signal(SIGTERM, on_term);
    signal(SIGURG, on_urg);
}

/* ------------------------------------------------------------------ перехваты */
int open(const char *path, int flags, ...)
{
    va_list ap;
    int mode, fd;
    init();
    va_start(ap, flags);
    mode = va_arg(ap, int);
    va_end(ap);
    fd = real_open(path, flags, mode);
    if (fd >= 0 && path && strcmp(path, "/dev/dsp") == 0) {
        dsp_fd = fd;
        if (mix_go[0] < 0 && !getenv("THEO_NO_MIX_GATE") && pipe(mix_go) == 0 && pipe(mix_done) == 0) {
            fcntl(mix_done[0], F_SETFL, O_NONBLOCK);
            fprintf(stderr, "dspshim: mixer gate on (mixing only at frame start)\n");
        }
        /* F_SETPIPE_SZ = 1031: буфер FIFO 8 КБ ≈ 90 мс при 22050/стерео/16 (по умолчанию 64 КБ ≈ 0.7 с) */
        fprintf(stderr, "dspshim: /dev/dsp opened as fd %d, pipe size -> %d\n", fd, fcntl(fd, 1031, 8192));
    }
    if (fd >= 0 && path && strcmp(path, "/dev/cdrom") == 0 && n_cd_fds < MAXCDFD)
        cd_fds[n_cd_fds++] = fd;
    return fd;
}

int close(int fd)
{
    int i;
    init();
    if (fd == dsp_fd) dsp_fd = -1;
    for (i = 0; i < n_cd_fds; i++)
        if (cd_fds[i] == fd) { cd_fds[i] = cd_fds[--n_cd_fds]; break; }
    return real_close(fd);
}

int setitimer(__itimer_which_t which, const struct itimerval *nv, struct itimerval *ov)
{
    struct itimerval t;
    const char *s = getenv("THEO_SPEED");
    double k;
    long us;
    init();
    if (which != ITIMER_REAL || !nv || !s || (k = atof(s)) <= 0)
        return real_setitimer(which, nv, ov);
    t = *nv;
    us = (long)((t.it_interval.tv_sec * 1000000L + t.it_interval.tv_usec) / k);
    t.it_interval.tv_sec = us / 1000000; t.it_interval.tv_usec = us % 1000000;
    us = (long)((t.it_value.tv_sec * 1000000L + t.it_value.tv_usec) / k);
    t.it_value.tv_sec = us / 1000000; t.it_value.tv_usec = us % 1000000;
    fprintf(stderr, "dspshim: THEO_SPEED=%s, tick %ld us\n", s, t.it_interval.tv_sec * 1000000L + t.it_interval.tv_usec);
    return real_setitimer(which, &t, ov);
}

int ioctl(int fd, unsigned long req, ...)
{
    va_list ap;
    void *arg;
    init();
    va_start(ap, req);
    arg = va_arg(ap, void *);
    va_end(ap);
    if (fd >= 0 && fd == dsp_fd) return dsp_ioctl(req, arg);
    if (fd >= 0 && is_cd_fd(fd)) return cd_ioctl(req, arg);
    return real_ioctl(fd, req, arg);
}


/* ------------------------------------------------------------------ затвор микшера
 * Поток микшера libmvos (cSoundCard_Linux::Main: cMixer::Do → Fill/Mix → FillSWM_LE/MixSWM_LE, затем write в
 * /dev/dsp) читает каналы (указатель на сэмпл + позиция) без блокировок, а главный поток их меняет (запуск,
 * остановка, смена сэмпла, выгрузка звуков при выходе из провинции). Попав между изменениями, микшер читает за
 * концом сэмпла → SIGSEGV/SIGBUS (≈1 из 4 выходов из провинции; с нулевой громкостью реже, но тоже — см. журнал).
 * Отложенное освобождение памяти не помогло: дело не в free, а в несогласованных полях канала.
 * Обход: микшер смешивает только пока главный поток стоит в начале кадра (перехват cScreen::BeginRefresh):
 * главный поток открывает затвор (mix_go) и ждёт, пока микшер допишет кусок в /dev/dsp (mix_done, до 200 мс);
 * микшер после каждой записи ждёт затвор. Если кадров нет дольше 5 с (загрузка), микшер идёт сам — с записью
 * в журнал. Звук при этом идёт по куску на кадр (для эталона не важно). THEO_NO_MIX_GATE=1 — выключить. */
static void mix_window(void)
{
    static int outstanding;   /* затвор открыт, а микшер ещё не отчитался (прошлый раз не дождались) */
    char c = 1;
    struct timeval tv;
    fd_set r;
    if (mix_go[0] < 0) return;
    if (!outstanding) { write(mix_go[1], &c, 1); outstanding = 1; }
    FD_ZERO(&r); FD_SET(mix_done[0], &r);
    tv.tv_sec = 0; tv.tv_usec = 200000;
    if (select(mix_done[0] + 1, &r, 0, 0, &tv) > 0) {
        while (read(mix_done[0], &c, 1) == 1) ;   /* O_NONBLOCK: забрать все отчёты */
        outstanding = 0;
    }
}

ssize_t write(int fd, const void *buf, size_t n)
{
    static ssize_t (*real_write)(int, const void *, size_t);
    ssize_t r;
    if (!real_write) real_write = dlsym(RTLD_NEXT, "write");
    r = real_write(fd, buf, n);
    if (fd >= 0 && fd == dsp_fd && mix_go[0] >= 0) {
        char c = 1;
        struct timeval tv;
        fd_set rs;
        real_write(mix_done[1], &c, 1);
        FD_ZERO(&rs); FD_SET(mix_go[0], &rs);
        tv.tv_sec = 5; tv.tv_usec = 0;
        if (select(mix_go[0] + 1, &rs, 0, 0, &tv) > 0) read(mix_go[0], &c, 1);
        else fprintf(stderr, "dspshim: mixer gate: no frame for 5 s, mixing without gate\n");
    }
    return r;
}

/* ------------------------------------------------------------------ журнал звуков (этап 21)
 * THEO_SOUNDLOG=путь: каждый запуск сэмпла — строка в файл (write без буфера: kill не теряет хвост).
 * Перехват — экспортные функции libmvos.so.0.9, которые игра (и кнопки самой libmvos — вызовы через перемещения
 * R_386_PC32, LD_PRELOAD их тоже перехватывает) зовёт по имени:
 *   __12cData_SamplePCc        cData_Sample::cData_Sample(const char *файл)  (libmvos 0x50640; имя → +0x30)
 *   Play__12cSoundServerR3cAO  cSoundServer::Play(cAO&)                     (0x82b40)
 *   PlayLoop__12cSoundServerR3cAO  cSoundServer::PlayLoop(cAO&)             (0x82ba0)
 *   SetVolume__3cAORC7cVolume  cAO::SetVolume(const cVolume&)               (0x82840)
 *   Stop__3cAO                 cAO::Stop()                                  (0x82820)
 *   StopAll__12cSoundServer    cSoundServer::StopAll()                      (0x82c00)
 * Раскладка (по дизассемблеру libmvos): cAO {+0 cSample*, +4 cSoundServerChannel* (0 — не играет), +8 u16 L,
 * +0xa u16 R, +0xc short приоритет}; cSoundServer {+0 u32 число каналов, +4 cSoundServerChannel[] по 12 байт:
 * +4 cSoundChannel*, +8 cAO*}. Канал выбирает GetFreeChannel: свободный, иначе с наименьшим ключом
 * (приоритет<<16)+(L+R)/2, если он меньше ключа нового звука; нет такого — звук не играет (ch=-1).
 * Счётчики (см. stages/0-oracle/out/README.md): f — вызовы cScreen::BeginRefresh с запуска; pf — счётчик кадров
 * провинции *(int*)0x84ca135; day — дата Realm (год·365+месяц·20+день, realm 0x85c0b74 +0x83c), -1 — нет Realm;
 * rnd — RandomServer.count *(u32*)0x8598718; ms — мс от старта процесса. */
static int slog_fd = -2;           /* -2 — не открыт, -1 — выключен */
static int safe_pipe[2] = {-1, -1};

/* прочитать память, не падая на неотображённой: write в канал даёт EFAULT */
static int safe_read(unsigned long a, void *dst, int n)
{
    if (safe_pipe[0] < 0) {
        if (pipe(safe_pipe) != 0) return 0;
        fcntl(safe_pipe[0], F_SETFL, O_NONBLOCK);
        fcntl(safe_pipe[1], F_SETFL, O_NONBLOCK);
    }
    if (a < 0x1000 || write(safe_pipe[1], (void *)a, n) != n) return 0;
    return read(safe_pipe[0], dst, n) == n;
}

static int slog_on(void)
{
    if (slog_fd == -2) {
        const char *p = getenv("THEO_SOUNDLOG");
        init();
        slog_fd = p && *p ? real_open(p, O_WRONLY | O_CREAT | O_TRUNC | O_APPEND, 0644) : -1;
        if (p && *p) {
            struct timeval now;
            gettimeofday(&now, NULL); /* ms= — та же шкала, что у строк журнала: сверка с временем game.tlog/events.log */
            fprintf(stderr, "dspshim: sound log -> %s (fd %d) ms=%ld\n", p, slog_fd,
                    (now.tv_sec - shim_t0.tv_sec) * 1000L + (now.tv_usec - shim_t0.tv_usec) / 1000L);
        }
        if (slog_fd >= 0) {
            static const char hdr[] = "# dspshim sound log v1: f pf day rnd ms ev ... (stages/0-oracle/out/README.md)\n";
            write(slog_fd, hdr, sizeof hdr - 1);
        }
    }
    return slog_fd >= 0;
}

static void slog(const char *fmt, ...)
{
    char buf[1024];
    int n, day = -1;
    unsigned long realm = *(unsigned long *)0x85c0b74, ymd[3];
    struct timeval now;
    va_list ap;
    if (realm && safe_read(realm + 0x83c, ymd, sizeof ymd)) day = ymd[0] * 365 + ymd[1] * 20 + ymd[2];
    gettimeofday(&now, NULL);
    n = snprintf(buf, sizeof buf, "f=%lu pf=%d day=%d rnd=%lu ms=%ld ", shim_frame, *(int *)0x84ca135, day,
                 *(unsigned long *)0x8598718,
                 (now.tv_sec - shim_t0.tv_sec) * 1000L + (now.tv_usec - shim_t0.tv_usec) / 1000L);
    va_start(ap, fmt);
    n += vsnprintf(buf + n, sizeof buf - n - 1, fmt, ap);
    va_end(ap);
    if (n > (int)sizeof buf - 2) n = sizeof buf - 2;
    buf[n++] = '\n';
    write(slog_fd, buf, n);
}

/* cData_Sample* → имя файла (копия строки из конструктора) */
#define NSAMP 4096
static struct { unsigned long obj; char name[72]; } samp[NSAMP];

static const char *sample_name(unsigned long s)
{
    static char tmp[80];
    unsigned i = (s >> 3) % NSAMP, k;
    for (k = 0; k < NSAMP && samp[i].obj; k++, i = (i + 1) % NSAMP)
        if (samp[i].obj == s) return samp[i].name;
    sprintf(tmp, "?%08lx", s);
    return tmp;
}

void *__12cData_SamplePCc(void *self, const char *name)
{
    static void *(*real)(void *, const char *);
    void *r;
    unsigned i, k;
    if (!real) real = dlsym(RTLD_NEXT, "__12cData_SamplePCc");
    r = real(self, name);
    if (slog_on()) {
        i = ((unsigned long)self >> 3) % NSAMP;
        for (k = 0; k < NSAMP && samp[i].obj && samp[i].obj != (unsigned long)self; k++) i = (i + 1) % NSAMP;
        if (k < NSAMP) {
            const char *b = name ? name : "?";
            samp[i].obj = (unsigned long)self;
            strncpy(samp[i].name, b, sizeof samp[i].name - 1);
            samp[i].name[sizeof samp[i].name - 1] = 0;
        }
        slog("ev=load obj=%08lx file=%s", (unsigned long)self, name ? name : "?");
    }
    return r;
}

/* серверы звука: номер по порядку появления; что, по нашим сведениям, играет на каждом канале (для ev=end) */
#define NSRV 4
#define NCH 64
static unsigned long srv_ptr[NSRV];
static unsigned long srv_ao[NSRV][NCH];
static int nsrv;

static int srv_id(unsigned long s)
{
    int i;
    for (i = 0; i < nsrv; i++) if (srv_ptr[i] == s) return i;
    if (nsrv < NSRV) {
        unsigned long n = 0;
        safe_read(s, &n, 4);
        srv_ptr[nsrv] = s; memset(srv_ao[nsrv], 0, sizeof srv_ao[nsrv]);
        slog("ev=srv srv=%d n=%lu obj=%08lx", nsrv, n, s);   /* новый сервер звука: число каналов */
        return nsrv++;
    }
    return -1;
}

static const char *where(unsigned long a)
{
    static char buf[96];
    Dl_info di;
    const char *b;
    if (a >= 0x8048000 && a < 0x9000000) { sprintf(buf, "0x%08lx", a); return buf; }
    if (dladdr((void *)a, &di) && di.dli_fname) {
        b = strrchr(di.dli_fname, '/');
        sprintf(buf, "%.40s+0x%lx", b ? b + 1 : di.dli_fname, a - (unsigned long)di.dli_fbase);
    } else sprintf(buf, "0x%08lx", a);
    return buf;
}

static int ao_where(unsigned long ao, unsigned long chan);

static void play_common(const char *ev, const char *sym, unsigned long srv, unsigned long ao, unsigned long ret)
{
    static void (*real[2])(unsigned long, unsigned long);
    int k = ev[0] == 'l', id, ch = -1, was;
    unsigned long n = 0, base = 0, before[NCH], chan, ev_ao = 0, ev_s;
    unsigned short l, r;
    short pri;
    char evict[96];
    if (!real[k]) real[k] = dlsym(RTLD_NEXT, sym);
    if (!slog_on()) { real[k](srv, ao); return; }
    srv_id(srv);
    n = ((unsigned long *)srv)[0];
    base = ((unsigned long *)srv)[1];
    if (n > NCH) n = NCH;
    memset(before, 0, sizeof before);
    if (base) { unsigned long i; for (i = 0; i < n; i++) safe_read(base + i * 12 + 8, &before[i], 4); }
    /* этот cAO уже звучит: Play сначала снимет его с прежнего канала (cAO::Stop внутри libmvos — мимо перехвата) */
    was = ((unsigned long *)ao)[1] ? ao_where(ao, ((unsigned long *)ao)[1]) : -1;
    if (was >= 0) srv_ao[was / 256][was % 256] = 0;
    real[k](srv, ao);
    l = *(unsigned short *)(ao + 8); r = *(unsigned short *)(ao + 0xa); pri = *(short *)(ao + 0xc);
    chan = ((unsigned long *)ao)[1];
    if (chan && base && chan >= base && (chan - base) % 12 == 0 && (chan - base) / 12 < n) ch = (chan - base) / 12;
    strcpy(evict, "-");
    if (ch >= 0) {
        ev_ao = before[ch];
        if (ev_ao && ev_ao != ao && safe_read(ev_ao, &ev_s, 4)) sprintf(evict, "%.80s", sample_name(ev_s));
        else if (ev_ao == ao) strcpy(evict, "self");
    }
    id = srv_id(srv);
    if (id >= 0 && ch >= 0 && ch < NCH) srv_ao[id][ch] = ao;
    slog("ev=%s srv=%d ch=%d file=%s L=%u R=%u pri=%d key=%ld ao=%08lx evict=%s was=%d ret=%s", ev, id, ch,
         sample_name(((unsigned long *)ao)[0]), l, r, pri, ((long)pri << 16) + ((l + r) >> 1), ao, evict,
         was < 0 ? -1 : was % 256, where(ret));
}

void Play__12cSoundServerR3cAO(void *srv, void *ao)
{
    play_common("play", "Play__12cSoundServerR3cAO", (unsigned long)srv, (unsigned long)ao,
                (unsigned long)__builtin_return_address(0));
}

void PlayLoop__12cSoundServerR3cAO(void *srv, void *ao)
{
    play_common("loop", "PlayLoop__12cSoundServerR3cAO", (unsigned long)srv, (unsigned long)ao,
                (unsigned long)__builtin_return_address(0));
}

/* канал этого cAO на известном сервере: srv*256+ch, -1 — не нашли */
static int ao_where(unsigned long ao, unsigned long chan)
{
    int i;
    unsigned long base, n;
    for (i = 0; i < nsrv; i++) {
        if (!safe_read(srv_ptr[i], &n, 4) || !safe_read(srv_ptr[i] + 4, &base, 4)) continue;
        if (chan >= base && (chan - base) % 12 == 0 && (chan - base) / 12 < n) return i * 256 + (chan - base) / 12;
    }
    return -1;
}

void SetVolume__3cAORC7cVolume(void *ao_, const unsigned short *vol)
{
    static void (*real)(void *, const unsigned short *);
    unsigned long ao = (unsigned long)ao_, chan = ((unsigned long *)ao)[1];
    unsigned short l0 = *(unsigned short *)(ao + 8), r0 = *(unsigned short *)(ao + 0xa);
    int w;
    if (!real) real = dlsym(RTLD_NEXT, "SetVolume__3cAORC7cVolume");
    real(ao_, vol);
    /* только громкость звучащего сэмпла, и только если поменялась (перед Play игра ставит громкость всегда) */
    if (chan && slog_on() && (vol[0] != l0 || vol[1] != r0)) {
        w = ao_where(ao, chan);
        slog("ev=vol srv=%d ch=%d file=%s L=%u R=%u ao=%08lx ret=%s", w < 0 ? -1 : w / 256, w < 0 ? -1 : w % 256,
             sample_name(((unsigned long *)ao)[0]), vol[0], vol[1], ao, where((unsigned long)__builtin_return_address(0)));
    }
}

void Stop__3cAO(void *ao_)
{
    static void (*real)(void *);
    unsigned long ao = (unsigned long)ao_, chan = ((unsigned long *)ao)[1];
    int w;
    if (!real) real = dlsym(RTLD_NEXT, "Stop__3cAO");
    if (chan && slog_on()) {
        w = ao_where(ao, chan);
        if (w >= 0) srv_ao[w / 256][w % 256] = 0;
        slog("ev=stop srv=%d ch=%d file=%s ao=%08lx ret=%s", w < 0 ? -1 : w / 256, w < 0 ? -1 : w % 256,
             sample_name(((unsigned long *)ao)[0]), ao, where((unsigned long)__builtin_return_address(0)));
    }
    real(ao_);
}

void StopAll__12cSoundServer(void *srv)
{
    static void (*real)(void *);
    int id;
    if (!real) real = dlsym(RTLD_NEXT, "StopAll__12cSoundServer");
    if (slog_on()) {
        id = srv_id((unsigned long)srv);
        if (id >= 0) memset(srv_ao[id], 0, sizeof srv_ao[id]);
        slog("ev=stopall srv=%d ret=%s", id, where((unsigned long)__builtin_return_address(0)));
    }
    real(srv);
}

/* в начале кадра: каналы, где наш сэмпл больше не стоит (доиграл — микшер снял, или его сняли мимо перехватов) */
static void slog_frame(void)
{
    int i, c;
    unsigned long n, base, cur, s;
    if (slog_fd < 0) return;
    slog("ev=tick"); /* начало кадра f: счётчики f/pf/ms — шкала времени, по ней ввод сценария (events.log) кладётся на кадр */
    for (i = 0; i < nsrv; i++) {
        if (!safe_read(srv_ptr[i], &n, 4) || !safe_read(srv_ptr[i] + 4, &base, 4)) continue;
        if (n > NCH) n = NCH;
        for (c = 0; c < (int)n; c++) {
            if (!srv_ao[i][c]) continue;
            if (safe_read(base + c * 12 + 8, &cur, 4) && cur == srv_ao[i][c]) continue;
            s = 0;
            safe_read(srv_ao[i][c], &s, 4);
            slog("ev=end srv=%d ch=%d file=%s ao=%08lx", i, c, sample_name(s), srv_ao[i][c]);
            srv_ao[i][c] = 0;
        }
    }
    /* камера провинции (слушатель звука, этап 21): curProvince 0x865aa80 → вид +0x40b30, viewX/Y +0x40dc0/4, окно карты
     * +0x40dc8 → ширина/высота +0x30/+0x34; строка ev=cam — при смене. Снята в начале кадра f: действует с кадра провинции pf+1. */
    {
        static long last[5] = {-1, -1, -1, -1, -1};
        unsigned long p = *(unsigned long *)0x865aa80, win = 0;
        long v[5];
        int ok = p && safe_read(p + 0x40b30, &v[0], 4) && safe_read(p + 0x40dc0, &v[1], 4) && safe_read(p + 0x40dc4, &v[2], 4)
                 && safe_read(p + 0x40dc8, &win, 4) && win && safe_read(win + 0x30, &v[3], 4) && safe_read(win + 0x34, &v[4], 4);
        if (ok && memcmp(v, last, sizeof v)) {
            memcpy(last, v, sizeof v);
            slog("ev=cam view=%ld x=%ld y=%ld w=%ld h=%ld", v[0], v[1], v[2], v[3], v[4]);
        }
    }
}

/* ------------------------------------------------------------------ журнал CD (этап 22)
 * THEO_CDLOG=путь: строка на каждый ioctl привода CD (после эмуляции выше: с результатом) и на смену режима cCDPlayer,
 * замеченную в начале кадра. Формат и смысл — stages/22-music/out/oracle-cdlog.md. Поля счётчиков:
 *   f, pf, ms — как у журнала звуков; th — поток: main (главный) или cd (поток cCDPlayer::vslot9 и прочие);
 *   cat — режим cCDPlayer +0x18 (0 меню, 1 Realm, 2 бой/брифинг, 3 провинция, 4 стоп), on — +0x90 (CD Tracks),
 *   rnd — счётчик ГСЧ cCDPlayer (cRandom +0x7c, зерно 0x7b9f846 в +0x80). Объект — *(u32*)0x84c9764 (theocracy.real Linux 1.0). */
static int cdl_fd = -2;

static int cdl_on(void)
{
    if (cdl_fd == -2) {
        const char *p = getenv("THEO_CDLOG");
        init();
        cdl_fd = p && *p ? real_open(p, O_WRONLY | O_CREAT | O_TRUNC | O_APPEND, 0644) : -1;
        if (cdl_fd >= 0) {
            char hdr[512];
            int n, t;
            load_tracks();
            n = snprintf(hdr, sizeof hdr, "# dspshim cd log v1: f pf ms th cat on rnd ev ... (stages/22-music/out/oracle-cdlog.md)\n# tracks");
            for (t = 1; t <= ntrk && n < (int)sizeof hdr - 40; t++)
                n += snprintf(hdr + n, sizeof hdr - n, " %d:%s:%ld", t, trk[t].audio ? "audio" : "data", trk[t].nsec);
            hdr[n++] = '\n';
            write(cdl_fd, hdr, n);
            fprintf(stderr, "dspshim: cd log -> %s (fd %d)\n", p, cdl_fd);
        }
    }
    return cdl_fd >= 0;
}

static void cdl(const char *fmt, ...)
{
    char buf[512];
    int n, cat = -1, on = -1;
    unsigned long p = *(unsigned long *)0x84c9764, cnt = 0;
    unsigned char b = 0;
    long pid = syscall(20);   /* getpid: в LinuxThreads у каждого потока свой */
    struct timeval now;
    va_list ap;
    if (p) {
        if (!safe_read(p + 0x18, &cat, 4)) cat = -1;
        if (safe_read(p + 0x90, &b, 1)) on = b;
        safe_read(p + 0x7c, &cnt, 4);
    }
    gettimeofday(&now, NULL);
    n = snprintf(buf, sizeof buf, "f=%lu pf=%d ms=%ld th=%s cat=%d on=%d rnd=%lu ", shim_frame, *(int *)0x84ca135,
                 (now.tv_sec - shim_t0.tv_sec) * 1000L + (now.tv_usec - shim_t0.tv_usec) / 1000L,
                 pid == cdl_main_pid ? "main" : "cd", cat, on, cnt);
    va_start(ap, fmt);
    n += vsnprintf(buf + n, sizeof buf - n - 1, fmt, ap);
    va_end(ap);
    if (n > (int)sizeof buf - 2) n = sizeof buf - 2;
    buf[n++] = '\n';
    write(cdl_fd, buf, n);
}

static void cdlog_ioctl(unsigned long req, void *arg, int r)
{
    if (!cdl_on()) return;
    switch (req) {
    case CDROMPLAYTRKIND: {
        struct cdrom_ti *ti = arg;
        cdl("ev=play t0=%d i0=%d t1=%d i1=%d r=%d", ti->cdti_trk0, ti->cdti_ind0, ti->cdti_trk1, ti->cdti_ind1, r);
        break;
    }
    case CDROMSTOP:   cdl("ev=stop r=%d", r); break;
    case CDROMPAUSE:  cdl("ev=pause r=%d", r); break;
    case CDROMRESUME: cdl("ev=resume r=%d", r); break;
    case CDROMVOLCTRL: {
        struct cdrom_volctrl *v = arg;
        cdl("ev=volctrl c0=%d c1=%d c2=%d c3=%d r=%d", v->channel0, v->channel1, v->channel2, v->channel3, r);
        break;
    }
    case CDROMVOLREAD: cdl("ev=volread r=%d", r); break;
    case CDROMSUBCHNL: {
        struct cdrom_subchnl *sc = arg;
        int st = sc->cdsc_audiostatus;
        /* act — что вернёт cCD_Linux::GetActualTrack: дорожка при PLAY/PAUSED, иначе 0 */
        cdl("ev=subchnl st=0x%x trk=%d act=%d r=%d", st, sc->cdsc_trk,
            st == CDROM_AUDIO_PLAY || st == CDROM_AUDIO_PAUSED ? sc->cdsc_trk : 0, r);
        break;
    }
    case CDROMREADTOCHDR: cdl("ev=tochdr r=%d", r); break;
    case CDROMREADTOCENTRY: break;   /* таблица дорожек: игра читает её при старте, для музыки не нужна */
    case CDROMPLAYMSF: {
        struct cdrom_msf *m = arg;
        cdl("ev=playmsf from=%d:%d:%d to=%d:%d:%d r=%d", m->cdmsf_min0, m->cdmsf_sec0, m->cdmsf_frame0,
            m->cdmsf_min1, m->cdmsf_sec1, m->cdmsf_frame1, r);
        break;
    }
    default: cdl("ev=ioctl req=0x%lx r=%d", req, r); break;
    }
}

/* начало кадра (главный поток): смена режима/включения cCDPlayer */
static void cdlog_frame(void)
{
    static int last_cat = -2, last_on = -2;
    unsigned long p;
    int cat = -1, on = -1;
    unsigned char b;
    if (!cdl_on()) return;
    p = *(unsigned long *)0x84c9764;
    if (!p) return;
    if (!safe_read(p + 0x18, &cat, 4)) return;
    if (safe_read(p + 0x90, &b, 1)) on = b;
    if (cat != last_cat || on != last_on) {
        last_cat = cat; last_on = on;
        cdl("ev=cat");
    }
}
