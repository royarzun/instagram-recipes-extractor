import { useEffect, useState } from "react";
import type { Receta } from "../comun/receta.ts";
import { Clip } from "./Clip.tsx";
import { Estimado, LineaIngrediente } from "./Ficha.tsx";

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

export function Cocina({ receta, factor, fuentes, salir }: { receta: Receta; factor: number; fuentes: string[]; salir: () => void }) {
  const [n, setN] = useState(0);
  const encendida = usePantallaEncendida();
  const total = receta.pasos.length;
  const paso = receta.pasos[n]!;
  const fuente = paso.clip && fuentes[paso.clip.video - 1];
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setN((x) => Math.min(x + 1, total - 1));
      if (e.key === "ArrowLeft") setN((x) => Math.max(x - 1, 0));
      if (e.key === "Escape") salir();
    };
    addEventListener("keydown", f);
    document.body.classList.add("cocinando");
    return () => { removeEventListener("keydown", f); document.body.classList.remove("cocinando"); };
  }, [total, salir]);
  return (
    <section className="cocina" aria-label={`Cocinar ${receta.titulo}`}>
      <div className="arriba"><button onClick={salir}>Salir</button><span>Paso {n + 1} de {total}</span></div>
      <progress max={total} value={n + 1} aria-hidden="true" />
      <div className="escena">
        {fuente && <Clip key={fuente} fuente={fuente} clip={paso.clip} />}
        <div>
          <p className="grande" aria-live="polite">{paso.texto} <Estimado si={paso.estimado} /></p>
          {!!paso.ingredientes.length && <ul className="ingredientes">{paso.ingredientes.map((i) => receta.ingredientes[i] && <li key={i}><LineaIngrediente i={receta.ingredientes[i]} factor={factor} /></li>)}</ul>}
          {!encendida && n === 0 && <p className="suave">La pantalla puede apagarse sola: este navegador no permite evitarlo aquí.</p>}
        </div>
      </div>
      <div className="abajo"><button disabled={n === 0} onClick={() => setN(n - 1)}>Anterior</button>
        {n < total - 1 ? <button className="fuerte" onClick={() => setN(n + 1)}>Siguiente</button> : <button className="fuerte" onClick={salir}>Terminar</button>}</div>
    </section>
  );
}
