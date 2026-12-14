import { useRef, useState } from "react";
import type { Resumen } from "../comun/receta.ts";
import { tablerosDe, type TableroPropio } from "../comun/tableros.ts";
import { api, mensajeDe, useApi } from "./api.ts";
import { RenombrarTablero } from "./GuardarEn.tsx";
import { Mosaico } from "./Mosaico.tsx";
import { Icono } from "./piezas.tsx";

export function Tablero({ clave }: { clave: string }) {
  const { datos, error } = useApi<Resumen[]>("/recetas");
  const { datos: propios, error: errorPropios, recargar } = useApi<TableroPropio[]>("/tableros");
  const [renombrando, setRenombrando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const volver = <a className="redondo plano" href="#/" aria-label="Volver al inicio"><Icono de="volver" /></a>;

  const fallo = error ?? errorPropios;
  if (fallo && (!datos || !propios)) return <div className="pagina"><div className="barra-tablero">{volver}</div><p className="aviso" role="alert">No pudimos cargar el tablero. {fallo}</p></div>;
  if (!datos || !propios) return <div className="pagina"><div className="barra-tablero">{volver}</div><Mosaico recetas={null} /></div>;
  const t = tablerosDe(datos, propios).find((x) => x.clave === clave);
  if (!t) return <div className="pagina vacio"><p>Este tablero ya no existe.</p><a className="boton" href="#/">Volver al inicio</a></div>;
  const propio = propios.find((p) => String(p.id) === t.clave);

  const eliminar = async () => {
    if (menu.current) menu.current.open = false;
    if (!propio || !confirm(`¿Eliminar el tablero «${propio.nombre}»? Las recetas no se borran.`)) return;
    try { setAviso(null); await api(`/tableros/${propio.id}`, "DELETE"); location.hash = "/"; } catch (e) { setAviso(mensajeDe(e)); }
  };

  return (
    <div className="pagina">
      <div className="barra-tablero">
        {volver}
        {propio
          ? <details className="menu" ref={menu}>
              <summary className="redondo plano" aria-label="Opciones del tablero"><Icono de="mas" /></summary>
              <div>
                <button className="plano" onClick={() => { menu.current!.open = false; setRenombrando(true); }}>Renombrar</button>
                <button className="plano peligro" onClick={() => void eliminar()}>Eliminar</button>
              </div>
            </details>
          : <span className="etiqueta-auto">Automático</span>}
      </div>
      <h1 className="titulo-tablero">{t.nombre}</h1>
      <p className="suave centrado">{t.recetas.length} {t.recetas.length === 1 ? "receta" : "recetas"}</p>
      {t.clave === "auto:cocinadas" && <p className="centrado"><a className="boton" href="#/cocinadas">Ver por fecha</a></p>}
      {aviso && <p className="aviso" role="alert">{aviso}</p>}
      {t.recetas.length
        ? <Mosaico recetas={t.recetas} conEtiquetas={t.clave === "auto:revisar"} />
        : <div className="vacio"><p>Este tablero está vacío. Abre una receta y toca «Guardar» para agregarla.</p></div>}
      {renombrando && propio && <RenombrarTablero tablero={propio} cerrar={() => setRenombrando(false)} listo={() => { setRenombrando(false); void recargar(); }} />}
    </div>
  );
}
