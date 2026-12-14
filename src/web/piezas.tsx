import type { ReactNode } from "react";

const TRAZOS = {
  recetas: "M4 5.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-1.5H4zM20 5.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-1.5h6z",
  agregar: "M12 5v14M5 12h14",
  compras: "M3 4.5h2.5l2.3 11h9.7l2-8H6.2M9 20h.01M16.5 20h.01",
  ajustes: "M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5v5M8 13.5v5",
  volver: "M15 5l-7 7 7 7",
  seguir: "M9 5l7 7-7 7",
  cerrar: "M6 6l12 12M18 6L6 18",
  editar: "M5 19l1-4L16 5l3 3L9 18z",
  buscar: "M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4 4",
  filtros: "M4 7h16M7 12h10M10 17h4",
  subir: "M12 19V5M6 11l6-6 6 6",
  bajar: "M12 5v14M6 13l6 6 6-6",
  reloj: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2.5M10 2.5h4",
  compartir: "M12 15V4M8 8l4-4 4 4M5 13v6h14v-6",
  listo: "M5 12.5l4.5 4.5L19 7.5",
  mas: "M5 12h.01M12 12h.01M19 12h.01",
} as const;

export const Icono = ({ de }: { de: keyof typeof TRAZOS }) => (
  <svg className="icono" viewBox="0 0 24 24" aria-hidden="true"><path d={TRAZOS[de]} /></svg>
);

export const Play = () => <svg className="play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>;

/** Marca lo que no venía en el post. */
export const Estimado = () => <span title="No aparece en el post: lo calculó la IA" aria-label="estimado:" role="img">≈ </span>;

/** Una foto que, si falta, deja ver el fondo en vez de un ícono roto. */
export const Foto = ({ src, alt = "", className = "", perezosa = true }: { src: string | null | undefined; alt?: string; className?: string; perezosa?: boolean }) =>
  src ? <img className={`foto ${className}`} src={src} alt={alt} loading={perezosa ? "lazy" : undefined} onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /> : <div className={`foto ${className}`} />;

export const Cabecera = ({ titulo, children }: { titulo: string; children?: ReactNode }) => (
  <header className="cabecera"><div><h1>{titulo}</h1>{children}</div></header>
);

/** Deja una sola foto marcada: es la que se agranda hasta ser la portada de la receta, y al revés. */
export function marcarFoto(el: Element | null | undefined) {
  document.querySelectorAll<HTMLElement>(".viaja").forEach((x) => x.classList.remove("viaja"));
  el?.classList.add("viaja");
}
