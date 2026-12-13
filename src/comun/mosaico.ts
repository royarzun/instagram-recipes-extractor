/** Ancho dividido por alto. Las portadas de reels son casi todas 9:16; recortarlas así da el aire de Pinterest. */
export const FORMATOS: readonly number[] = [1, 4 / 5, 3 / 4, 2 / 3];
/** Alto de cada fila de la grilla, en px. */
export const FILA = 8;
/** Separación entre columnas y bajo cada tarjeta, en px. */
export const ESPACIO = 12;
/** Espacio para un título de hasta dos líneas, en px. */
export const TITULO = 44;
export const ANCHO_MINIMO = 200;

/** Depende del código del post y no del número de receta, que cambia al reprocesar. */
export function formatoDe(codigo: string): number {
  let h = 0;
  for (const c of codigo) h = (Math.imul(h, 31) + c.codePointAt(0)!) >>> 0;
  return FORMATOS[h % FORMATOS.length]!;
}

export const columnasPara = (ancho: number) => Math.max(2, Math.floor(ancho / ANCHO_MINIMO));

export interface Ubicacion { columna: number; fila: number; filas: number }

/** Reparte las tarjetas en orden, cada una en la columna más corta, sin esperar a que carguen las fotos. */
export function acomodar(formatos: number[], ancho: number, { espacio = ESPACIO, titulo = TITULO } = {}): { columnas: number; ubicaciones: Ubicacion[] } {
  const columnas = columnasPara(ancho);
  const anchoColumna = (ancho - espacio * (columnas - 1)) / columnas;
  const alturas = Array<number>(columnas).fill(0);
  const ubicaciones = formatos.map((f) => {
    const filas = Math.ceil((anchoColumna / f + titulo + espacio) / FILA);
    let c = 0;
    for (let i = 1; i < columnas; i++) if (alturas[i]! < alturas[c]!) c = i;
    const u = { columna: c + 1, fila: alturas[c]! + 1, filas };
    alturas[c]! += filas;
    return u;
  });
  return { columnas, ubicaciones };
}
