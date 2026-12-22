import { useMemo, useState } from "react";
import type { Resumen } from "../comun/receta.ts";
import { enInicio, tablerosDe, type TableroPropio } from "../comun/tableros.ts";
import { useApi } from "./api.ts";
import { FilaTableros, enlaceTablero } from "./FilaTableros.tsx";
import { Mosaico } from "./Mosaico.tsx";
import { Icono } from "./piezas.tsx";

const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function recordada() { try { return sessionStorage.getItem("busqueda") ?? ""; } catch { return ""; } }

export function Inicio() {
  const { datos, error } = useApi<Resumen[]>("/recetas");
  const { datos: propios, error: errorPropios, recargar: recargarPropios } = useApi<TableroPropio[]>("/tableros");
  const [texto, setTexto] = useState(recordada);
  const buscar = (t: string) => {
    setTexto(t);
    try { sessionStorage.setItem("busqueda", t); } catch { /* sin almacenamiento, no se recuerda */ }
  };
  const listas = useMemo(() => enInicio(datos ?? []), [datos]);
  const visibles = useMemo(() => {
    const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
    return listas.filter((r) => palabras.every((p) => r.busqueda.includes(p)));
  }, [listas, texto]);
  const tableros = useMemo(() => tablerosDe(datos ?? [], propios ?? []), [datos, propios]);

  if (error && !datos) return <div className="pagina"><p className="aviso" role="alert">{error}</p></div>;
  if (datos && !datos.length) return (
    <div className="pagina bienvenida">
      <h1>Aquí van a vivir tus recetas</h1>
      <p className="suave">Pega el enlace de un video de Instagram, TikTok o YouTube y la app arma la receta, con un clip del video en cada paso.</p>
      <a className="boton fuerte" href="#/agregar">Agregar la primera</a>
    </div>
  );
  return (
    <div className="pagina">
      <label className="buscador"><Icono de="buscar" />
        <input type="search" enterKeyHint="search" placeholder="Buscar en tus recetas" aria-label="Buscar" value={texto} onChange={(e) => buscar(e.target.value)} /></label>
      {errorPropios && <p className="aviso" role="alert">No pudimos cargar tus tableros. {errorPropios}</p>}
      {!texto && datos && <FilaTableros tableros={tableros} creado={() => void recargarPropios()} />}
      {datos && texto && !visibles.length
        ? <div className="vacio"><p>Ninguna receta coincide.</p><button onClick={() => buscar("")}>Borrar búsqueda</button></div>
        : datos && !listas.length
        ? <div className="vacio"><p>Todavía no hay recetas listas. Revisa lo que agregaste en «Para revisar».</p><a className="boton" href={enlaceTablero("auto:revisar")}>Ir a Para revisar</a></div>
        : <Mosaico recetas={datos ? visibles : null} />}
    </div>
  );
}
