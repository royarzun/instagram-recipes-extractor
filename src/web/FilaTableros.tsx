import { useState } from "react";
import type { TableroVista } from "../comun/tableros.ts";
import { CrearTablero } from "./GuardarEn.tsx";
import { Foto, Icono } from "./piezas.tsx";

export const enlaceTablero = (clave: string) => `#/tablero/${encodeURIComponent(clave)}`;

export function FilaTableros({ tableros, creado }: { tableros: TableroVista[]; creado: () => void }) {
  const [creando, setCreando] = useState(false);
  return (
    <>
      <ul className="fila-tableros" aria-label="Tableros">
        <li><button className="tablero-mini" onClick={() => setCreando(true)}>
          <span className="tapa"><Icono de="agregar" /></span><span className="nombre-mini">Nuevo</span></button></li>
        {tableros.map((t) => (
          <li key={t.clave}><a className="tablero-mini" href={enlaceTablero(t.clave)}>
            <span className="tapa"><Foto src={t.portada} /></span><span className="nombre-mini">{t.nombre}</span></a></li>
        ))}
      </ul>
      {creando && <CrearTablero cerrar={() => setCreando(false)} creado={() => { setCreando(false); creado(); }} />}
    </>
  );
}
