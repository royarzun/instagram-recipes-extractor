import { useEffect, useRef, useState } from "react";
import { mitadDe, nombreFoto } from "../comun/foto.ts";
import type { Receta } from "../comun/receta.ts";
import { reloj, textoDuracion, tiemposEn } from "../comun/tiempos.ts";
import { Clip } from "./Clip.tsx";
import { FilaIngrediente } from "./Ficha.tsx";
import { cuidarSalida } from "./navegacion.ts";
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

type Temporizador = { id: number; paso: number; segundos: number; fin: number; avisado: boolean };

/** Temporizadores que siguen corriendo al cambiar de paso, con un pitido y vibración al terminar. */
function useTemporizadores() {
  const [lista, setLista] = useState<Temporizador[]>([]);
  const [ahora, setAhora] = useState(() => Date.now());
  const audio = useRef<AudioContext | null>(null);
  const corriendo = lista.length > 0;
  useEffect(() => {
    if (!corriendo) return;
    const t = setInterval(() => setAhora(Date.now()), 250);
    return () => clearInterval(t);
  }, [corriendo]);
  useEffect(() => {
    const listos = lista.filter((x) => !x.avisado && x.fin <= ahora);
    if (!listos.length) return;
    navigator.vibrate?.([300, 150, 300, 150, 300]);
    const ctx = audio.current;
    if (ctx) for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, ctx.currentTime + i * 0.4);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.4 + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.4);
      o.stop(ctx.currentTime + i * 0.4 + 0.3);
    }
    setLista((xs) => xs.map((x) => (listos.includes(x) ? { ...x, avisado: true } : x)));
  }, [ahora, lista]);
  const poner = (paso: number, segundos: number) => {
    // El navegador solo deja sonar audio que se preparó con un toque.
    try { audio.current ??= new AudioContext(); void audio.current.resume(); } catch { /* sin audio, queda la vibración */ }
    setAhora(Date.now());
    setLista((xs) => [...xs, { id: Date.now(), paso, segundos, fin: Date.now() + segundos * 1000, avisado: false }]);
  };
  const quitar = (id: number) => setLista((xs) => xs.filter((x) => x.id !== id));
  return { lista, ahora, poner, quitar };
}

export function Cocina({ receta, factor, fuentes, archivo, salir }: { receta: Receta; factor: number; fuentes: string[]; archivo: (n: string) => string; salir: () => void }) {
  const [n, setN] = useState(0);
  const encendida = usePantallaEncendida();
  const toque = useRef<{ x: number; y: number } | null>(null);
  const relojes = useTemporizadores();
  const salirRef = useRef(salir);
  salirRef.current = salir;
  const corriendo = relojes.lista.some((t) => !t.avisado);
  useEffect(() => (corriendo ? cuidarSalida("Hay temporizadores corriendo y se pierden al salir. ¿Salir igual?") : undefined), [corriendo]);
  const andando = relojes.lista.filter((t) => t.fin > relojes.ahora), terminados = relojes.lista.filter((t) => t.fin <= relojes.ahora);
  const total = receta.pasos.length;
  const paso = receta.pasos[n]!;
  const tiempos = tiemposEn(paso.texto);
  const fuente = paso.clip && fuentes[paso.clip.video - 1];
  const foto = paso.clip && archivo(nombreFoto(mitadDe(paso.clip)));
  const mover = (d: number) => setN((x) => Math.min(Math.max(x + d, 0), total - 1));
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setN((x) => Math.min(x + 1, total - 1));
      if (e.key === "ArrowLeft") setN((x) => Math.max(x - 1, 0));
      if (e.key === "Escape") salirRef.current();
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [total]);
  return (
    <section className={foto ? "cocina" : "cocina sin-video"} aria-label={`Cocinar ${receta.titulo}`}
      onTouchStart={(e) => { const t = e.touches[0]!; toque.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }}
      onTouchEnd={(e) => {
        const a = toque.current, b = e.changedTouches[0]!;
        toque.current = null;
        if (a && Math.abs(b.clientX - a.x) > DESLIZ && Math.abs(b.clientX - a.x) > 2 * Math.abs(b.clientY - a.y)) mover(b.clientX < a.x ? 1 : -1);
      }}>
      {foto && <div className="escena viaja" onClick={(e) => {
        // Como en un story: tocar el borde izquierdo vuelve, el derecho avanza.
        const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
        if (x < 1 / 3) mover(-1); else if (x > 2 / 3) mover(1);
      }}>{fuente ? <Clip key={fuente} fuente={fuente} clip={paso.clip} poster={foto} /> : <Foto key={foto} src={foto} perezosa={false} />}</div>}
      <div className="arriba">
        <div><button className="redondo" aria-label="Volver a la receta" onClick={salir}><Icono de="volver" /></button><span className="cuenta">Paso {n + 1} de {total}</span></div>
        {!!andando.length && <ul className="relojes" aria-label="Temporizadores">{andando.map((t) => (
          <li key={t.id}><button onClick={() => relojes.quitar(t.id)}
            aria-label={`Temporizador del paso ${t.paso + 1}, quedan ${reloj((t.fin - relojes.ahora) / 1000)}. Tocar para cancelar`}>
            <Icono de="reloj" /><span>Paso {t.paso + 1}</span><b>{reloj((t.fin - relojes.ahora) / 1000)}</b></button></li>
        ))}</ul>}
      </div>
      <div className="instruccion" key={n}>
        <p className="grande" aria-live="polite">{paso.texto}</p>
        {paso.estimado && <p className="nota">Paso agregado por la IA: no aparece en el post.</p>}
        {!!tiempos.length && <div className="poner-relojes">{tiempos.map((t) => {
          const ya = relojes.lista.some((x) => x.paso === n && x.segundos === t.segundos && x.fin > relojes.ahora);
          return <button key={t.segundos} className="poner-reloj" disabled={ya} onClick={() => relojes.poner(n, t.segundos)}>
            <Icono de="reloj" />{ya ? "Corriendo" : `Poner ${textoDuracion(t.segundos)}`}</button>;
        })}</div>}
        {!!paso.ingredientes.length && <ul className="cantidades">{paso.ingredientes.map((i) => receta.ingredientes[i] && <FilaIngrediente key={i} i={receta.ingredientes[i]} factor={factor} />)}</ul>}
        {!encendida && n === 0 && <p className="nota">La pantalla puede apagarse sola: este navegador no permite evitarlo aquí.</p>}
      </div>
      <div className="abajo">
        {!!terminados.length && <ul className="listos" aria-label="Temporizadores terminados">{terminados.map((t) => (
          <li key={t.id}><Icono de="reloj" /><p role="alert"><b>Paso {t.paso + 1}: ¡listo!</b> <small>{textoDuracion(t.segundos)}</small></p>
            {t.paso !== n && <button onClick={() => setN(t.paso)}>Ver paso</button>}
            <button className="redondo" aria-label={`Cerrar el aviso del paso ${t.paso + 1}`} onClick={() => relojes.quitar(t.id)}><Icono de="cerrar" /></button></li>
        ))}</ul>}
        <div className="avance" aria-hidden="true">{receta.pasos.map((_, i) => <i key={i} className={i <= n ? "hecho" : ""} />)}</div>
        <button className="redondo" aria-label="Anterior" disabled={n === 0} onClick={() => mover(-1)}><Icono de="volver" /></button>
        {n < total - 1 ? <button className="fuerte" onClick={() => mover(1)}>Siguiente<Icono de="seguir" /></button> : <button className="fuerte" onClick={salir}>Terminar</button>}</div>
    </section>
  );
}
