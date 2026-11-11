// Выгрузка псевдокода функций, чьё имя (с пространством имён) содержит подстроку.
// analyzeHeadless <proj> <name> -process <file> -noanalysis -postScript DumpDecomp.java <подстрока> <out.c>
import ghidra.app.script.GhidraScript;
import ghidra.app.decompiler.*;
import ghidra.program.model.listing.*;
import java.io.*;

public class DumpDecomp extends GhidraScript {
  @Override public void run() throws Exception {
    String[] a = getScriptArgs();
    String needle = a[0];
    DecompInterface d = new DecompInterface();
    d.openProgram(currentProgram);
    int n = 0;
    try (PrintWriter w = new PrintWriter(new FileWriter(a[1]))) {
      for (Function f : currentProgram.getFunctionManager().getFunctions(true)) {
        String full = f.getName(true);
        if (!full.contains(needle)) continue;
        DecompileResults r = d.decompileFunction(f, 60, monitor);
        w.println("// " + full + " @ " + f.getEntryPoint());
        w.println(r.decompileCompleted() ? r.getDecompiledFunction().getC() : "// FAILED: " + r.getErrorMessage());
        n++;
      }
    }
    println("dumped " + n + " functions");
  }
}
