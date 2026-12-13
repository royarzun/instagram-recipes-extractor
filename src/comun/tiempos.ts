/** Duraciones que aparecen en el texto de un paso ("hornea 20 minutos"), para ofrecer un temporizador. */
export type Tiempo = { texto: string; segundos: number };

const PALABRAS: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, noventa: 90,
};
const NUMERO = `(\\d+(?:[.,]\\d+)?|${Object.keys(PALABRAS).join("|")})`;
const UNIDAD = "(segundos?|segs?|s|minutos?|mins?|m|horas?|hrs?|h)";
const FIN = "(?![\\p{L}\\d])";
// "1 hora y media", "1 hora y 20 minutos", "10 a 15 minutos", "10-15 min", "media hora".
const PATRON = new RegExp(
  `(?<![\\p{L}\\d])(?:media\\s+hora${FIN}|${NUMERO}\\s*(?:(?:a|-|–|o)\\s*${NUMERO}\\s*)?${UNIDAD}${FIN}(?:\\s+y\\s+(?:media${FIN}|${NUMERO}\\s*${UNIDAD}${FIN}))?)`,
  "giu",
);

const valor = (s: string) => PALABRAS[s.toLowerCase()] ?? Number(s.replace(",", "."));
const factor = (u: string) => (/^h/i.test(u) ? 3600 : /^m/i.test(u) ? 60 : 1);

export function tiemposEn(texto: string): Tiempo[] {
  const vistos = new Set<number>();
  const fuera: Tiempo[] = [];
  for (const m of texto.matchAll(PATRON)) {
    const [entero, a, , unidad, extraNum, extraUnidad] = m;
    let segundos: number;
    if (!a) segundos = 1800;
    else {
      // En un rango se toma el menor: es cuando conviene mirar.
      segundos = valor(a) * factor(unidad!);
      if (/y\s+media/i.test(entero)) segundos += factor(unidad!) / 2;
      else if (extraNum) segundos += valor(extraNum) * factor(extraUnidad!);
    }
    segundos = Math.round(segundos);
    // Menos de 5 s no vale la pena, y más de dos días seguramente no es un tiempo de cocción.
    if (!(segundos >= 5 && segundos <= 172800) || vistos.has(segundos)) continue;
    vistos.add(segundos);
    fuera.push({ texto: entero.trim(), segundos });
  }
  return fuera;
}

/** "20 min", "1 h 30 min", "45 s". */
export function textoDuracion(segundos: number): string {
  const h = Math.floor(segundos / 3600), m = Math.floor((segundos % 3600) / 60), s = segundos % 60;
  return [h && `${h} h`, m && `${m} min`, !h && s && `${s} s`].filter(Boolean).join(" ") || "0 s";
}

/** Cuenta regresiva: "18:42" o "1:05:09". */
export function reloj(segundos: number): string {
  const t = Math.max(0, Math.ceil(segundos));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const dos = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${dos(m)}:${dos(s)}` : `${m}:${dos(s)}`;
}
