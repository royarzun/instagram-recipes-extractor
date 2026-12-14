import { useState, type FormEvent } from "react";
import { diaLocal, resumenCocinadas, textoFecha, type Cocinada, type DatosCocinada } from "../comun/cocinadas.ts";
import type { RecetaGuardada } from "../comun/receta.ts";
import { api, mensajeDe } from "./api.ts";
import { Hoja } from "./GuardarEn.tsx";
import { Icono } from "./piezas.tsx";

/** Lo que muestra la hoja: una vez nueva, desde la ficha o al terminar de cocinar, o una ya anotada. */
export type Anotando = "nueva" | "al-terminar" | Cocinada;

const textoPorciones = (n: number) => `${String(n).replace(".", ",")} ${n === 1 ? "porción" : "porciones"}`;

export function AnotarCocinada({ id, que, porciones, listo, cerrar }: {
  id: string; que: Anotando; porciones: number | null; listo: (r: RecetaGuardada) => void; cerrar: () => void;
}) {
  const vez = typeof que === "object" ? que : null;
  const [hoy] = useState(() => diaLocal());
  const [fecha, setFecha] = useState(vez?.fecha ?? hoy);
  const [cuantas, setCuantas] = useState(String((vez ? vez.porciones : porciones) ?? ""));
  const [nota, setNota] = useState(vez?.nota ?? "");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const ruta = `/recetas/${id}/cocinadas${vez ? `/${vez.id}` : ""}`;
  const enviar = async (metodo: string, cuerpo?: DatosCocinada) => {
    setOcupado(true);
    try { listo(await api<RecetaGuardada>(ruta, metodo, cuerpo)); } catch (e) { setError(mensajeDe(e)); setOcupado(false); }
  };
  const guardar = (e: FormEvent) => {
    e.preventDefault();
    void enviar(vez ? "PUT" : "POST", { fecha, porciones: cuantas ? Number(cuantas) : null, nota });
  };
  return (
    <Hoja titulo={vez ? "Corregir" : que === "al-terminar" ? "¿La marcas como cocinada?" : "Marcar como cocinada"} cerrar={cerrar} tranquila>
      <form className="anotar" onSubmit={guardar}>
        <div className="dos">
          <div><label htmlFor="cocinada-fecha">Fecha</label>
            <input id="cocinada-fecha" type="date" required max={hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
          <div><label htmlFor="cocinada-porciones">Porciones</label>
            <input id="cocinada-porciones" type="number" inputMode="decimal" min={0.5} max={999} step="any" value={cuantas} onChange={(e) => setCuantas(e.target.value)} /></div>
        </div>
        <label htmlFor="cocinada-nota">Nota (opcional)</label>
        <textarea id="cocinada-nota" rows={2} maxLength={500} placeholder="Menos sal, 5 minutos más de horno…" value={nota} onChange={(e) => setNota(e.target.value)} />
        <p className="error-campo" role="alert">{error}</p>
        <button className="fuerte ancho" disabled={ocupado}>{vez ? "Guardar" : "Marcar como cocinada"}</button>
        {que === "al-terminar" && <button type="button" className="plano ancho" onClick={(e) => e.currentTarget.closest("dialog")!.close()}>Ahora no</button>}
        {vez && <button type="button" className="plano ancho peligro" disabled={ocupado}
          onClick={() => { if (confirm("Se borra esta fecha, con sus porciones y su nota. ¿Continuar?")) void enviar("DELETE"); }}>Borrar</button>}
      </form>
    </Hoja>
  );
}

/** Las veces que se cocinó la receta. Tocar una la corrige. */
export function Cocinadas({ veces, anotar }: { veces: Cocinada[]; anotar: (que: Anotando) => void }) {
  const marcar = <button onClick={() => anotar("nueva")}>{veces.length ? "Marcar otra vez" : "Marcar como cocinada"}</button>;
  if (!veces.length) return <div className="cocinadas">{marcar}</div>;
  return (
    <details className="cocinadas">
      <summary>{resumenCocinadas(veces)}</summary>
      <ul>{veces.map((v) => {
        const fecha = textoFecha(v.fecha);
        return (
          <li key={v.id}><button onClick={() => anotar(v)}>
            <span><b>{fecha.replace(/^el /, "").replace(/^./, (l) => l.toUpperCase())}</b>{v.porciones !== null && <small>{textoPorciones(v.porciones)}</small>}
              {v.nota && <span className="nota-cocinada">{v.nota}</span>}</span>
            <Icono de="editar" /><span className="oculto">Corregir</span></button></li>
        );
      })}</ul>
      {marcar}
    </details>
  );
}
