import { useEffect, useRef, useState } from "react";
import { mitadDe, nombreFoto } from "../comun/foto.ts";
import type { Receta } from "../comun/receta.ts";
import { Clip } from "./Clip.tsx";
import { FilaIngrediente } from "./Ficha.tsx";
import { Foto, Icono } from "./piezas.tsx";

/** Mantiene la pantalla encendida. Los navegadores solo lo permiten con HTTPS o en localhost. */
function usePantallaEncendida(): boolean {
  const [activa, setActiva] = useState(false);
  useEffect(() => {
    let bloqueo: WakeLockSentinel | null = null, vigente = true;
    const pedir = async () => {
      if (document.visibilityState !== "visible" || !navigator.wakeLock) return;
      try {
        const b = await navigator.wakeLock.request("screen");
        if (!vigente) return void b.release();
        bloqueo = b;
        setActiva(true);
      } catch { setActiva(false); }
    };
    void pedir();
    document.addEventListener("visibilitychange", pedir);
    return () => { vigente = false; document.removeEventListener("visibilitychange", pedir); void bloqueo?.release(); };
  }, []);
  return activa;
}

const DESLIZ = 60;

export function Cocina({ receta, factor, fuentes, archivo, salir }: { receta: Receta; factor: number; fuentes: string[]; archivo: (n: string) => string; salir: () => void }) {
  const [n, setN] = useState(0);
  const encendida = usePantallaEncendida();
  const toque = useRef<{ x: number; y: number } | null>(null);
  const total = receta.pasos.length;
  const paso = receta.pasos[n]!;
  const fuente = paso.clip && fuentes[paso.clip.video - 1];
  const foto = paso.clip && archivo(nombreFoto(mitadDe(paso.clip)));
  const mover = (d: number) => setN((x) => Math.min(Math.max(x + d, 0), total - 1));
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setN((x) => Math.min(x + 1, total - 1));
      if (e.key === "ArrowLeft") setN((x) => Math.max(x - 1, 0));
      if (e.key === "Escape") salir();
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [total, salir]);
  return (
    <section className={foto ? "cocina" : "cocina sin-video"} aria-label={`Cocinar ${receta.titulo}`}
      onTouchStart={(e) => { const t = e.touches[0]!; toque.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }}
      onTouchEnd={(e) => {
        const a = toque.current, b = e.changedTouches[0]!;
        toque.current = null;
        if (a && Math.abs(b.clientX - a.x) > DESLIZ && Math.abs(b.clientX - a.x) > 2 * Math.abs(b.clientY - a.y)) mover(b.clientX < a.x ? 1 : -1);
      }}>
      {foto && <div className="escena">{fuente ? <Clip key={fuente} fuente={fuente} clip={paso.clip} poster={foto} /> : <Foto key={foto} src={foto} perezosa={false} />}</div>}
      <div className="arriba">
        <div className="avance" aria-hidden="true">{receta.pasos.map((_, i) => <i key={i} className={i <= n ? "hecho" : ""} />)}</div>
        <div><button className="redondo" aria-label="Salir" onClick={salir}><Icono de="cerrar" /></button><span className="cuenta">Paso {n + 1} de {total}</span></div>
      </div>
      <div className="instruccion" key={n}>
        <p className="grande" aria-live="polite">{paso.texto}</p>
        {paso.estimado && <p className="nota">Paso agregado por la IA: no aparece en el post.</p>}
        {!!paso.ingredientes.length && <ul className="cantidades">{paso.ingredientes.map((i) => receta.ingredientes[i] && <FilaIngrediente key={i} i={receta.ingredientes[i]} factor={factor} />)}</ul>}
        {!encendida && n === 0 && <p className="nota">La pantalla puede apagarse sola: este navegador no permite evitarlo aquí.</p>}
      </div>
      <div className="abajo"><button className="redondo" aria-label="Anterior" disabled={n === 0} onClick={() => mover(-1)}><Icono de="volver" /></button>
        {n < total - 1 ? <button className="fuerte" onClick={() => mover(1)}>Siguiente<Icono de="seguir" /></button> : <button className="fuerte" onClick={salir}>Terminar</button>}</div>
    </section>
  );
}
