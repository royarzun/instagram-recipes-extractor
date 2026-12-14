import { porDia, textoPorciones, tituloFecha, type VezCocinada } from "../comun/cocinadas.ts";
import { useApi } from "./api.ts";
import { enlaceTablero } from "./FilaTableros.tsx";
import { volverA } from "./navegacion.ts";
import { Foto, Icono } from "./piezas.tsx";

const tablero = enlaceTablero("auto:cocinadas");

function Vez({ v }: { v: VezCocinada }) {
  const detalle = <>
    <Foto src={v.miniatura} />
    <span><b>{v.titulo}</b>
      {v.porciones !== null && <small>{textoPorciones(v.porciones)}</small>}
      {v.nota && <span className="nota-cocinada">{v.nota}</span>}
      {v.receta === null && <small>Ya no está en tu biblioteca</small>}</span>
  </>;
  return v.receta === null ? <div>{detalle}</div> : <a href={`#/receta/${v.receta}`}>{detalle}</a>;
}

/** Todo lo cocinado, día por día. Cada vez se corrige en su receta. */
export function Historial() {
  const { datos, error } = useApi<VezCocinada[]>("/cocinadas");
  return (
    <div className="pagina">
      <div className="barra-tablero">
        <a className="redondo plano" href={tablero} aria-label="Volver a Cocinadas" onClick={(e) => { e.preventDefault(); volverA(tablero.slice(1)); }}><Icono de="volver" /></a>
      </div>
      <h1 className="titulo-tablero">Historial</h1>
      {error && !datos && <p className="aviso" role="alert">No pudimos cargar el historial. {error}</p>}
      {datos && !datos.length && <div className="vacio"><p>Todavía no marcas ninguna receta como cocinada.</p><a className="boton" href="#/">Ver tus recetas</a></div>}
      <div className="historial">
        {porDia(datos ?? []).map(({ fecha, veces }) => (
          <section key={fecha}>
            <h2>{tituloFecha(fecha)}</h2>
            <ul>{veces.map((v) => <li key={v.id}><Vez v={v} /></li>)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}
