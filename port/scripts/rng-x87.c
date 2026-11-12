// Нативная сверка ГСЧ порта (src/core/random.ts) с кодом cRandom из libmvos.so.0.9.
// Тела функций — те же инструкции x87, что в дизассемблере библиотеки (objdump -d, 0x806d0…0x80910),
// выполненные на настоящем FPU (x86_64, x87 с точностью «extended», как в Linux по умолчанию).
// Сборка и запуск: gcc -O0 -o /tmp/rng-x87 scripts/rng-x87.c && /tmp/rng-x87 > tests/data/rng-x87.json
#include <stdint.h>
#include <stdio.h>

static const double C = 4294967295.0; // .rodata 0xa7240 / 0xa7248

typedef struct { int32_t count; uint32_t x; } cRandom;

static void next(cRandom *r) { r->x = r->x * 0xfffffff1u + 0x7fffffffu; r->count++; } // Next @0x808f0: imul A; add C

// Rnd(long,long) @0x80810 → Rnd() @0x807d0
static int32_t rnd_ab(cRandom *r, int32_t a, int32_t b) {
  next(r);
  uint64_t xx = r->x; int32_t n = b - a + 1; int32_t res; uint16_t cw, cw2;
  __asm__ volatile(
    "fldl %[c]\n\t"            // 807d3 fldl 0xa7248
    "fildll %[xx]\n\t"         // 807f9 fildll (%esp)
    ".byte 0xde,0xf1\n\t"      // 80800 de f1: st1 = st0/st1 = x/C, pop
    "fimull %[n]\n\t"          // 8082b
    "fiaddl %[a]\n\t"          // 80832
    "fnstcw %[cw]\n\t"         // 8083b
    "movw %[cw], %%dx\n\t"
    "movb $0x0c, %%dh\n\t"     // 80841 mov $0xc,%dh
    "movw %%dx, %[cw2]\n\t"
    "fldcw %[cw2]\n\t"
    "fistpl %[res]\n\t"        // 80849
    "fldcw %[cw]\n\t"
    : [res] "=m"(res), [cw] "=m"(cw), [cw2] "=m"(cw2)
    : [c] "m"(C), [xx] "m"(xx), [n] "m"(n), [a] "m"(a)
    : "edx", "st", "st(1)");
  return res;
}

// Random(unsigned short) @0x806d0
static uint32_t random_u16(cRandom *r, uint16_t n16) {
  next(r);
  uint64_t xx = r->x; uint64_t n = n16 ? n16 : 0x10000; int64_t res; uint16_t cw, cw2;
  __asm__ volatile(
    "fildll %[xx]\n\t"         // 80707
    "fldl %[c]\n\t"            // 8070d fldl 0xa7240
    ".byte 0xde,0xf9\n\t"      // 80713 de f9: st1 = st1/st0 = x/C, pop
    "fildll %[n]\n\t"          // 8071b
    ".byte 0xde,0xc9\n\t"      // 80724 fmulp
    "fnstcw %[cw]\n\t"
    "movw %[cw], %%bx\n\t"
    "movb $0x0c, %%bh\n\t"     // 8072c mov $0xc,%bh
    "movw %%bx, %[cw2]\n\t"
    "fldcw %[cw2]\n\t"
    "fistpll %[res]\n\t"       // 80734
    "fldcw %[cw]\n\t"
    : [res] "=m"(res), [cw] "=m"(cw), [cw2] "=m"(cw2)
    : [c] "m"(C), [xx] "m"(xx), [n] "m"(n)
    : "ebx", "st", "st(1)");
  return (uint32_t)res & 0xffff;   // 80744 and $0xffff
}

// x, для которых x/C·n попадает ровно на целое (C = 3·5·17·257·65537): худший случай для округления.
int main(void) {
  printf("{\n");
  // 1. Последовательность от зерна 42 (cRandom() / RandomServer) и от Init(u16).
  cRandom r = {0, 0x2a};
  printf("  \"seq42\": [");
  for (int i = 0; i < 64; i++) { next(&r); printf("%s%u", i ? "," : "", r.x); }
  printf("],\n");
  uint16_t seeds[] = {1, 7, 1000, 65535};
  printf("  \"seeds\": [");
  for (int s = 0; s < 4; s++) {
    cRandom q = {0, (uint32_t)seeds[s] * 0xffffu};
    printf("%s[%u,%u", s ? "," : "", seeds[s], q.x);
    for (int i = 0; i < 8; i++) { next(&q); printf(",%u", q.x); }
    printf("]");
  }
  printf("],\n");
  // 2. Rnd(a,b) от зерна 42 на разных диапазонах: [a, b, результат] подряд по одному потоку.
  int32_t ranges[][2] = {{0,1},{0,9},{1,6},{0,99},{-5,5},{-100,-1},{0,0},{10,3},{0,65535},{-2147483647,2147483647},{0,2147483646},{-1000000,1000000}};
  r.count = 0; r.x = 0x2a;
  printf("  \"rndab\": [");
  int first = 1;
  for (int k = 0; k < 40; k++) for (int j = 0; j < 12; j++) {
    int32_t v = rnd_ab(&r, ranges[j][0], ranges[j][1]);
    printf("%s[%d,%d,%d]", first ? "" : ",", ranges[j][0], ranges[j][1], v); first = 0;
  }
  printf("],\n");
  // 3. Точки на границе: x = C·k/n — ровно целое в точной арифметике. [x, a, b, Rnd(a,b)] с подставленным x.
  uint32_t divs[] = {3, 5, 15, 17, 51, 85, 255, 257, 771, 1285, 65537, 196611, 4369, 13107, 21845};
  printf("  \"edges\": [");
  first = 1;
  for (int d = 0; d < 15; d++) for (int k = 1; k < 4 && k < (int)divs[d]; k++) for (int dx = -1; dx <= 1; dx++) {
    uint32_t x = (uint32_t)(4294967295ull / divs[d] * k) + dx;
    int32_t ns[] = {(int32_t)divs[d], (int32_t)divs[d] * 2, (int32_t)divs[d] * 3};
    for (int t = 0; t < 3; t++) for (int a = -1; a <= 0; a++) {
      // подставить x: состояние, у которого следующий шаг даёт x, — обратного шага нет, поэтому зовём тело напрямую
      cRandom z = {0, 0}; // next(z) даст 0x7fffffff; подменяем: z.x = x, затем шаг пропускаем
      uint64_t xx = x; int32_t n = ns[t], aa = a, res; uint16_t cw, cw2;
      __asm__ volatile("fldl %[c]\n\tfildll %[xx]\n\t.byte 0xde,0xf1\n\tfimull %[n]\n\tfiaddl %[a]\n\t"
        "fnstcw %[cw]\n\tmovw %[cw], %%dx\n\tmovb $0x0c, %%dh\n\tmovw %%dx, %[cw2]\n\tfldcw %[cw2]\n\tfistpl %[res]\n\tfldcw %[cw]\n\t"
        : [res] "=m"(res), [cw] "=m"(cw), [cw2] "=m"(cw2) : [c] "m"(C), [xx] "m"(xx), [n] "m"(n), [a] "m"(aa) : "edx", "st", "st(1)");
      (void)z;
      printf("%s[%u,%d,%d,%d]", first ? "" : ",", x, aa, aa + n - 1, res); first = 0;
    }
  }
  printf("],\n");
  // 4. Random(u16) от зерна 42.
  r.count = 0; r.x = 0x2a;
  uint16_t us[] = {0, 1, 2, 6, 100, 1000, 65535, 3, 255};
  printf("  \"u16\": [");
  for (int k = 0; k < 20; k++) for (int j = 0; j < 9; j++) printf("%s[%u,%u]", (k|j) ? "," : "", us[j], random_u16(&r, us[j]));
  printf("],\n  \"count\": %d\n}\n", r.count);
  return 0;
}
