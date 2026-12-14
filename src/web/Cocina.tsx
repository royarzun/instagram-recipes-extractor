import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { mitadDe, nombreFoto } from "../comun/foto.ts";
import { pasosDe, type Temporizador } from "../comun/progreso.ts";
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

/** La alarma se repite hasta que la persona la cierra; pasado el tope queda solo el aviso en pantalla. */
const CADA_CUANTO = 3_000, TOPE_ALARMA = 120_000;

/** Temporizadores que siguen corriendo al cambiar de paso, con sonido y vibración al terminar. */
function useTemporizadores(iniciales: Temporizador[]) {
  const [lista, setLista] = useState(iniciales);
  const [ahora, setAhora] = useState(() => Date.now());
  const audio = useRef<AudioContext | null>(null);
  const [muda, setMuda] = useState(false);
  const corriendo = lista.length > 0;
  useEffect(() => {
    if (!corriendo) return;
    const t = setInterval(() => setAhora(Date.now()), 250);
    return () => clearInterval(t);
  }, [corriendo]);
  // El navegador solo deja sonar audio que se preparó con un toque.
  const preparar = useCallback(() => {
    try {
      const ctx = audio.current ??= new AudioContext();
      ctx.onstatechange = () => setMuda(ctx.state !== "running");
      ctx.onstatechange(new Event("statechange"));
      void ctx.resume().catch(() => {});
    } catch { /* sin audio, queda la vibración */ }
  }, []);
  // Al volver a la página con temporizadores andando, el audio puede quedar mudo hasta el próximo toque.
  useEffect(() => { if (corriendo) preparar(); }, [corriendo, preparar]);
  useEffect(() => {
    if (!muda) return;
    const eventos = ["touchend", "click", "keydown"] as const;
    for (const e of eventos) addEventListener(e, preparar);
    return () => { for (const e of eventos) removeEventListener(e, preparar); };
  }, [muda, preparar]);
  const sonando = lista.filter((x) => x.fin <= ahora && ahora - x.fin < TOPE_ALARMA).map((x) => x.id).join();
  useEffect(() => {
    if (!sonando) return;
    const sonar = () => {
      navigator.vibrate?.([300, 150, 300, 150, 300]);
      const ctx = audio.current;
      // Con el audio en pausa (recién abierta la página, una llamada) los tonos se juntarían todos al reanudar.
      if (ctx?.state !== "running") return void ctx?.resume().catch(() => {});
      for (let i = 0; i < 6; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.2;
        o.type = "triangle";
        o.frequency.value = i % 2 ? 1175 : 880;
        g.gain.setValueAtTime(0.6, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.18);
      }
    };
    sonar();
    const t = setInterval(sonar, CADA_CUANTO);
    return () => clearInterval(t);
  }, [sonando, muda]);
  useEffect(() => () => { if (audio.current) { audio.current.onstatechange = null; void audio.current.close(); } }, []);
  const poner = (paso: number, segundos: number) => {
    preparar();
    setAhora(Date.now());
    setLista((xs) => [...xs, { id: Date.now(), paso, segundos, fin: Date.now() + segundos * 1000 }]);
  };
  const quitar = (...ids: number[]) => setLista((xs) => xs.filter((x) => !ids.includes(x.id)));
  return { lista, ahora, poner, quitar, preparar, muda: muda && corriendo };
}

/** Cuánto queda por ver bajo el borde de la instrucción: `null` si se ve todo; si no, cuántos ingredientes faltan. */
function useOculto(ref: RefObject<HTMLElement | null>, n: number) {
  const [oculto, setOculto] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const medir = () => {
      if (el.scrollHeight - el.scrollTop - el.clientHeight <= 8) return setOculto(null);
      // Falta el ingrediente cuya primera línea no se alcanza a leer: está bajo el borde o detrás del botón «más».
      const borde = el.getBoundingClientRect().bottom - ALTO_MAS - 24;
      setOculto([...el.querySelectorAll(".cantidades li")].filter((x) => x.getBoundingClientRect().top > borde).length);
    };
    medir();
    const o = new ResizeObserver(medir);
    o.observe(el);
    for (const x of el.children) o.observe(x);
    el.addEventListener("scroll", medir, { passive: true });
    return () => { o.disconnect(); el.removeEventListener("scroll", medir); };
  }, [ref, n]);
  return oculto;
}
const ALTO_MAS = 48;

type Props = {
  receta: Receta; factor: number; fuentes: string[]; archivo: (n: string) => string;
  pasoInicial: number; relojesIniciales: Temporizador[]; guardar: (paso: number, relojes: Temporizador[]) => void; salir: () => void; terminar: () => void;
};

export function Cocina({ receta, factor, fuentes, archivo, pasoInicial, relojesIniciales, guardar, salir, terminar }: Props) {
  const [n, setN] = useState(() => Math.min(pasoInicial, receta.pasos.length) - 1);
  const instruccion = useRef<HTMLDivElement>(null);
  const oculto = useOculto(instruccion, n);
  // Al mirar el paso de un temporizador se recuerda de dónde venía la persona: ese sigue siendo su paso.
  const [vuelta, setVuelta] = useState<number | null>(null);
  const mirar = (p: number) => { if (p === n) return; setVuelta(p === vuelta ? null : vuelta ?? n); setN(p); };
  const [abiertos, setAbiertos] = useState(false);
  const encendida = usePantallaEncendida();
  const toque = useRef<{ x: number; y: number } | null>(null);
  const relojes = useTemporizadores(relojesIniciales.filter((t) => t.paso < receta.pasos.length));
  const guardarRef = useRef(guardar);
  guardarRef.current = guardar;
  useEffect(() => guardarRef.current((vuelta ?? n) + 1, relojes.lista), [vuelta, n, relojes.lista]);
  // Un doble toque en «Siguiente» no debe caer en «Terminar», que aparece en el mismo lugar.
  const llegada = useRef(0);
  useEffect(() => { llegada.current = performance.now(); }, [n]);
  const salirRef = useRef(salir);
  salirRef.current = salir;
  const andando = relojes.lista.filter((t) => t.fin > relojes.ahora), terminados = relojes.lista.filter((t) => t.fin <= relojes.ahora);
  const corriendo = andando.length > 0, juntos = pasosDe(terminados);
  useEffect(() => { if (terminados.length < 2) setAbiertos(false); }, [terminados.length]);
  useEffect(() => (corriendo ? cuidarSalida("Hay temporizadores corriendo. Siguen contando, pero fuera de esta pantalla no suenan. ¿Salir igual?") : undefined), [corriendo]);
  const total = receta.pasos.length;
  const paso = receta.pasos[n]!;
  const tiempos = tiemposEn(paso.texto);
  const fuente = paso.clip && fuentes[paso.clip.video - 1];
  const foto = paso.clip && archivo(nombreFoto(mitadDe(paso.clip)));
  const mover = (d: number) => { setVuelta(null); setN((x) => Math.min(Math.max(x + d, 0), total - 1)); };
  const moverRef = useRef(mover);
  moverRef.current = mover;
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") moverRef.current(1);
      if (e.key === "ArrowLeft") moverRef.current(-1);
      if (e.key === "Escape") salirRef.current();
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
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
          <li key={t.id}><button onClick={() => mirar(t.paso)}
            aria-label={`Temporizador del paso ${t.paso + 1}, quedan ${reloj((t.fin - relojes.ahora) / 1000)}. Ir al paso`}>
            <Icono de="reloj" /><span>Paso {t.paso + 1}</span><b>{reloj((t.fin - relojes.ahora) / 1000)}</b></button></li>
        ))}</ul>}
      </div>
      <div className={oculto === null ? "instruccion" : "instruccion sigue"} key={n} ref={instruccion}>
        <p className="grande" aria-live="polite">{paso.texto}</p>
        {paso.estimado && <p className="nota">Paso agregado por la IA: no aparece en el post.</p>}
        {!!tiempos.length && <div className="poner-relojes">{tiempos.map((t) => {
          const ya = andando.find((x) => x.paso === n && x.segundos === t.segundos);
          if (ya) return <div key={t.segundos} className="reloj-puesto"><Icono de="reloj" /><b>{reloj((ya.fin - relojes.ahora) / 1000)}</b>
            <button aria-label={`Cancelar el temporizador de ${textoDuracion(t.segundos)}`} onClick={() => relojes.quitar(ya.id)}>Cancelar</button></div>;
          return <button key={t.segundos} className="poner-reloj" onClick={() => relojes.poner(n, t.segundos)}>
            <Icono de="reloj" />Poner {textoDuracion(t.segundos)}</button>;
        })}</div>}
        {!!paso.ingredientes.length && <ul className="cantidades">{paso.ingredientes.map((i) => receta.ingredientes[i] && <FilaIngrediente key={i} i={receta.ingredientes[i]} factor={factor} />)}</ul>}
        {!encendida && n === 0 && <p className="nota">La pantalla puede apagarse sola: este navegador no permite evitarlo aquí.</p>}
      </div>
      {oculto !== null && <button className="mas" aria-label={oculto ? `Ver ${oculto} ${oculto === 1 ? "ingrediente" : "ingredientes"} más` : "Ver el resto del paso"}
        onClick={() => { const el = instruccion.current!; el.scrollBy({ top: Math.max(el.clientHeight - ALTO_MAS * 1.5, el.clientHeight / 2), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }}>
        {oculto ? `${oculto} más` : "Sigue"}<Icono de="bajar" /></button>}
      <div className="abajo">
        {terminados.map((t) => <span key={t.id} className="oculto" role="alert">Terminó el temporizador de {textoDuracion(t.segundos)} del paso {t.paso + 1}</span>)}
        {relojes.muda && <button className="activar" onClick={relojes.preparar}><Icono de="reloj" />Toca para activar la alarma</button>}
        {!!terminados.length && <ul className="listos" aria-label="Temporizadores terminados">{terminados.length > 1 && !abiertos
          // Varios avisos a la vez taparían los ingredientes: se juntan en uno.
          ? <li><Icono de="reloj" /><p><b>{juntos.varios ? `Pasos ${juntos.texto}: ¡listos!` : `Paso ${juntos.texto}: ¡listo!`}</b></p>
            <button aria-expanded={false} aria-label="Ver cada temporizador" onClick={() => setAbiertos(true)}>Ver</button>
            <button className="redondo" aria-label="Cerrar todos los avisos" onClick={() => relojes.quitar(...terminados.map((t) => t.id))}><Icono de="cerrar" /></button></li>
          : terminados.map((t) => {
            const hace = Math.floor((relojes.ahora - t.fin) / 60_000) * 60;
            return <li key={t.id}><Icono de="reloj" /><p><b>Paso {t.paso + 1}: {hace ? `listo hace ${textoDuracion(hace)}` : "¡listo!"}</b>{!hace && <small>{textoDuracion(t.segundos)}</small>}</p>
              {t.paso !== n && <button aria-label={`Ver el paso ${t.paso + 1}`} onClick={() => { setAbiertos(false); mirar(t.paso); }}>Ver paso</button>}
              <button className="redondo" aria-label={`Cerrar el aviso de ${textoDuracion(t.segundos)} del paso ${t.paso + 1}`} onClick={() => relojes.quitar(t.id)}><Icono de="cerrar" /></button></li>;
          })}</ul>}
        <div className="avance" aria-hidden="true">{receta.pasos.map((_, i) => <i key={i} className={i <= n ? "hecho" : ""} />)}</div>
        <button className="redondo" aria-label="Anterior" disabled={n === 0} onClick={() => mover(-1)}><Icono de="volver" /></button>
        {vuelta !== null ? <button className="fuerte" onClick={() => mirar(vuelta)}>Volver al paso {vuelta + 1}</button>
          : n < total - 1 ? <button className="fuerte" onClick={() => mover(1)}>Siguiente<Icono de="seguir" /></button> : <button className="fuerte" onClick={() => { if (performance.now() - llegada.current > 600) terminar(); }}>Terminar</button>}</div>
    </section>
  );
}
