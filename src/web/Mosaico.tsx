import { useLayoutEffect, useRef, useState } from "react";
import { acomodar, ESPACIO, FILA, formatoDe, TITULO } from "../comun/mosaico.ts";
import type { Resumen } from "../comun/receta.ts";
import { Foto, Icono, marcarFoto } from "./piezas.tsx";

/** La última receta abierta, para que al volver su foto regrese a su lugar. */
let ultima: number | null = null;
const CARGANDO = [3 / 4, 1, 2 / 3, 4 / 5, 1, 3 / 4];
const ALTO_ETIQUETA = 26;
const ETIQUETAS = { incompleta: "Incompleta", no_receta: "No es receta" } as const;

export function Mosaico({ recetas, conEtiquetas = false }: { recetas: Resumen[] | null; conEtiquetas?: boolean }) {
  const ref = useRef<HTMLUListElement>(null);
  const [ancho, setAncho] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    setAncho(el.clientWidth);
    const o = new ResizeObserver(([e]) => setAncho(e!.contentRect.width));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const formatos = recetas ? recetas.map((r) => formatoDe(r.codigo)) : CARGANDO;
  const { columnas, ubicaciones } = acomodar(formatos, ancho || 360, { titulo: TITULO + (conEtiquetas ? ALTO_ETIQUETA : 0) });
  return (
    <ul ref={ref} className="mosaico" style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))`, columnGap: ESPACIO, gridAutoRows: FILA }}>
      {formatos.map((f, i) => {
        const u = ubicaciones[i]!;
        const estilo = { gridColumn: u.columna, gridRow: `${u.fila} / span ${u.filas}` };
        const r = recetas?.[i];
        if (!r) return <li key={i} style={estilo}><div className="marco cargando" style={{ aspectRatio: f }} /></li>;
        return (
          <li key={r.id} style={estilo}>
            <a href={`#/receta/${r.id}`} onClick={(e) => { ultima = r.id; marcarFoto(e.currentTarget.querySelector(".foto")); }}>
              <div className="marco" style={{ aspectRatio: f }}><Foto src={r.miniatura} className={ultima === r.id ? "viaja" : ""} />
                {r.cocinada && <span className="ya-cocinada"><Icono de="listo" /></span>}</div>
              <strong className="nombre">{r.titulo}</strong>
              {r.cocinada && <span className="oculto">Cocinada</span>}
              {conEtiquetas && r.clase !== "receta" && <span className="etiqueta">{ETIQUETAS[r.clase]}</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
