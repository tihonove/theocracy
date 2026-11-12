// Выгрузка фактов и псевдокода одной программы (для stages/1-code-map/out/dump).
// analyzeHeadless <proj> <name> -process <prog> -noanalysis -readOnly
//   -scriptPath <src/ghidra> -postScript DumpAll.java <ensure_dir> <out_root> <threads> <timeout_s>
// <ensure_dir>/<программа>.ensure — адреса (hex, в адресах Ghidra), где обязаны быть функции
// (цели vtable, __tf, символы). Пишет в <out_root>/<программа>/: functions.tsv, refs.tsv, decomp.c.
// Порядок — по адресу; без дат и путей.
import ghidra.app.script.GhidraScript;
import ghidra.app.decompiler.*;
import ghidra.app.cmd.function.CreateFunctionCmd;
import ghidra.app.cmd.disassemble.DisassembleCommand;
import ghidra.program.model.address.*;
import ghidra.program.model.listing.*;
import ghidra.program.model.symbol.*;
import ghidra.util.task.TaskMonitor;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;

public class DumpAll extends GhidraScript {
  @Override public void run() throws Exception {
    String[] a = getScriptArgs();
    String prog = currentProgram.getName();
    Path ensure = Paths.get(a[0]).resolve(prog + ".ensure");
    Path out = Paths.get(a[1]).resolve(prog);
    int threads = Integer.parseInt(a[2]);
    int timeout = Integer.parseInt(a[3]);
    Files.createDirectories(out);
    Listing listing = currentProgram.getListing();
    FunctionManager fm = currentProgram.getFunctionManager();
    AddressSpace sp = currentProgram.getAddressFactory().getDefaultAddressSpace();

    // 1. Обязательные функции (в порядке адресов).
    int created = 0;
    if (Files.exists(ensure)) {
      List<Long> addrs = new ArrayList<>();
      for (String l : Files.readAllLines(ensure)) {
        l = l.trim();
        if (!l.isEmpty()) addrs.add(Long.parseLong(l, 16));
      }
      Collections.sort(addrs);
      for (long v : addrs) {
        Address ad = sp.getAddress(v);
        if (!currentProgram.getMemory().contains(ad)) continue;
        if (fm.getFunctionAt(ad) != null) continue;
        Function cont = fm.getFunctionContaining(ad);
        if (listing.getInstructionAt(ad) == null) {
          new DisassembleCommand(ad, null, true).applyTo(currentProgram, monitor);
        }
        if (cont != null) {
          // функция внутри чужого тела: отрезаем (Ghidra сама перестроит тела)
        }
        CreateFunctionCmd cmd = new CreateFunctionCmd(ad);
        if (cmd.applyTo(currentProgram, monitor)) created++;
      }
    }
    println("created functions: " + created);

    // 2. Функции и ссылки.
    List<Function> funcs = new ArrayList<>();
    for (Function f : fm.getFunctions(true)) funcs.add(f);
    try (PrintWriter w = pw(out.resolve("functions.tsv"))) {
      for (Function f : funcs) {
        AddressSetView b = f.getBody();
        StringBuilder rs = new StringBuilder();
        for (AddressRange r : b.getAddressRanges()) {
          if (rs.length() > 0) rs.append(',');
          rs.append(hex(r.getMinAddress())).append('-').append(hex(r.getMaxAddress()));
        }
        w.println(hex(f.getEntryPoint()) + "\t" + f.getName(true) + "\t" + (f.isThunk() ? 1 : 0)
            + "\t" + (f.isExternal() ? 1 : 0) + "\t" + rs);
      }
    }
    ReferenceManager rm = currentProgram.getReferenceManager();
    try (PrintWriter w = pw(out.resolve("refs.tsv"))) {
      for (Function f : funcs) {
        if (f.isExternal()) continue;
        TreeSet<String> lines = new TreeSet<>();
        for (Instruction ins : listing.getInstructions(f.getBody(), true)) {
          Address src = ins.getAddress();
          for (Reference r : rm.getReferencesFrom(src)) {
            Address to = r.getToAddress();
            if (to.isStackAddress() || to.isRegisterAddress()) continue;
            String tgt;
            if (to.isExternalAddress()) {
              Symbol s = currentProgram.getSymbolTable().getPrimarySymbol(to);
              tgt = "ext:" + (s == null ? to.toString() : s.getName());
            } else {
              tgt = hex(to);
            }
            String kind = r.getReferenceType().isCall() ? "C"
                : r.getReferenceType().isJump() ? "J"
                : r.getReferenceType().isData() ? "D" : "O";
            lines.add(hex(src) + "\t" + kind + "\t" + tgt);
          }
        }
        for (String l : lines) w.println(hex(f.getEntryPoint()) + "\t" + l);
      }
    }

    // 3. Псевдокод, параллельно, вывод по порядку адресов.
    List<Function> todo = new ArrayList<>();
    for (Function f : funcs) if (!f.isExternal()) todo.add(f);
    String[] res = new String[todo.size()];
    ExecutorService ex = Executors.newFixedThreadPool(threads);
    ThreadLocal<DecompInterface> tl = ThreadLocal.withInitial(() -> {
      DecompInterface d = new DecompInterface();
      DecompileOptions o = new DecompileOptions();
      o.setMaxPayloadMBytes(200);
      d.setOptions(o);
      d.toggleCCode(true);
      d.toggleSyntaxTree(false);
      d.openProgram(currentProgram);
      return d;
    });
    List<DecompInterface> all = Collections.synchronizedList(new ArrayList<>());
    List<Future<?>> fut = new ArrayList<>();
    for (int i = 0; i < todo.size(); i++) {
      final int k = i;
      fut.add(ex.submit(() -> {
        DecompInterface d = tl.get();
        if (!all.contains(d)) all.add(d);
        Function f = todo.get(k);
        DecompileResults r = d.decompileFunction(f, timeout, TaskMonitor.DUMMY);
        if (r.decompileCompleted() && r.getDecompiledFunction() != null) {
          res[k] = r.getDecompiledFunction().getC();
        } else {
          res[k] = "// DECOMPILE FAILED: " + String.valueOf(r.getErrorMessage()).trim().replace('\n', ' ') + "\n";
        }
        return null;
      }));
    }
    int failed = 0;
    for (Future<?> f : fut) f.get();
    ex.shutdown();
    for (DecompInterface d : all) d.dispose();
    try (PrintWriter w = pw(out.resolve("decomp.c"))) {
      for (int i = 0; i < todo.size(); i++) {
        if (res[i].startsWith("// DECOMPILE FAILED")) failed++;
        w.println("//@@FUNC " + hex(todo.get(i).getEntryPoint()));
        w.print(res[i]);
      }
    }
    println("functions: " + todo.size() + " failed: " + failed);
  }

  static String hex(Address a) { return String.format("%08x", a.getOffset()); }

  static PrintWriter pw(Path p) throws IOException {
    return new PrintWriter(new BufferedWriter(new OutputStreamWriter(
        new FileOutputStream(p.toFile()), StandardCharsets.UTF_8)));
  }
}
