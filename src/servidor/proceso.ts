import { spawn } from "node:child_process";

export interface Opciones { entrada?: string | Buffer; cwd?: string; limiteMs?: number }

/** Ejecuta un programa sin shell y devuelve su salida. Falla con las últimas líneas de error. */
export function ejecutar(programa: string, args: string[], { entrada, cwd, limiteMs = 180_000 }: Opciones = {}): Promise<Buffer> {
  return new Promise((ok, mal) => {
    const p = spawn(programa, args, { cwd, stdio: ["pipe", "pipe", "pipe"], timeout: limiteMs, killSignal: "SIGKILL" });
    const salida: Buffer[] = [];
    let error = "";
    p.stdout.on("data", (d: Buffer) => salida.push(d));
    p.stderr.on("data", (d: Buffer) => { error = (error + d).slice(-4000); });
    p.on("error", (e: NodeJS.ErrnoException) =>
      mal(new Error(e.code === "ENOENT" ? `Falta instalar "${programa}". Revisa los requisitos en el README.` : e.message)));
    p.on("close", (codigo, senal) => codigo === 0 ? ok(Buffer.concat(salida))
      : mal(new Error(senal ? `${programa} tardó demasiado y se detuvo.` : error.trim().split("\n").slice(-3).join("\n") || `${programa} terminó con código ${codigo}`)));
    p.stdin.on("error", () => {});
    p.stdin.end(entrada);
  });
}
