import type { ReactNode } from "react";
import { autorComoSeEscribe, fuenteDe, NOMBRE_RED, sitioDe, type Red } from "../comun/fuentes.ts";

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
  afuera: "M8 16L16 8M9.5 8H16v6.5",
} as const;

export const Icono = ({ de }: { de: keyof typeof TRAZOS }) => (
  <svg className="icono" viewBox="0 0 24 24" aria-hidden="true"><path d={TRAZOS[de]} /></svg>
);

/** Íconos de cada red, del color del texto como los demás. */
const REDES: Record<Red, ReactNode> = {
  instagram: <><rect x="3" y="3" width="18" height="18" rx="5.5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.4" cy="6.6" r="1.3" className="relleno" /></>,
  tiktok: <path d="M14.2 2.5v13a4.3 4.3 0 1 1-4.3-4.3M14.2 2.8c.6 3.1 2.7 5 5.8 5.2" />,
  youtube: <><path className="relleno" d="M2.6 8.1c.2-1.7 1.3-2.8 3-3C7.8 4.9 10 4.8 12 4.8s4.2.1 6.4.3c1.7.2 2.8 1.3 3 3 .2 1.3.2 2.6.2 3.9s0 2.6-.2 3.9c-.2 1.7-1.3 2.8-3 3-2.2.2-4.4.3-6.4.3s-4.2-.1-6.4-.3c-1.7-.2-2.8-1.3-3-3-.2-1.3-.2-2.6-.2-3.9s0-2.6.2-3.9z" /><path className="hueco" d="M10 8.8v6.4l5.4-3.2z" /></>,
  otro: <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" />,
};
export const IconoRed = ({ red }: { red: Red }) => <svg className="icono icono-red" viewBox="0 0 24 24" aria-hidden="true">{REDES[red]}</svg>;

/** «@autor en Instagram ↗»: de dónde salió la receta, con el enlace al original. */
export function LineaFuente({ url, autor }: { url: string; autor: string | null }) {
  const f = fuenteDe(url);
  const red = f?.red ?? "otro", sitio = sitioDe(url);
  const quien = red === "otro" ? sitio : autor ? autorComoSeEscribe(red, autor) : null;
  return (
    <p className="autor fuente">
      <a href={url} target="_blank" rel="noreferrer">
        <IconoRed red={red} />
        {quien ? <><b>{quien}</b>{red !== "otro" && ` en ${NOMBRE_RED[red]}`}</> : <b>Ver en {NOMBRE_RED[red]}</b>}
        <svg className="icono afuera" viewBox="0 0 24 24" aria-hidden="true"><path d={TRAZOS.afuera} /></svg>
      </a>
    </p>
  );
}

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
