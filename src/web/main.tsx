import "./compartido.ts";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Agregar } from "./Agregar.tsx";
import { Ajustes } from "./Ajustes.tsx";
import { Compras } from "./Compras.tsx";
import { Ficha } from "./Ficha.tsx";
import { Historial } from "./Historial.tsx";
import { Inicio } from "./Inicio.tsx";
import { Tablero } from "./Tablero.tsx";
import { leerRutaReceta } from "../comun/rutaCocinar.ts";
import { llegar, rutaActual } from "./navegacion.ts";
import { Icono } from "./piezas.tsx";
import "./estilo.css";

/** Un enlace mal codificado (p. ej. %E0%A4%A) no debe tumbar la app: se usa tal cual. */
const decodificar = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
const PESTANAS = [["/", "Inicio", "recetas"], ["/agregar", "Agregar", "agregar"], ["/compras", "Compras", "compras"], ["/ajustes", "Ajustes", "ajustes"]] as const;

function App() {
  const [ruta, setRuta] = useState(rutaActual);
  useEffect(() => {
    history.scrollRestoration = "manual";
    // Cada pantalla recuerda dónde quedó, para volver al mismo lugar del mosaico.
    const alturas = new Map<string, number>();
    let yaAnimo = false;
    // El gesto de volver de iOS ya trae su animación; no se suma otra.
    const pop = (e: PopStateEvent) => { yaAnimo = (e as { hasUAVisualTransition?: boolean }).hasUAVisualTransition ?? false; };
    const cambio = () => {
      const anterior = llegar(), nueva = rutaActual();
      if (anterior === null) return;
      alturas.set(anterior, scrollY);
      // Una receta se abre desde arriba, salvo al volver de cocinarla.
      const desdeArriba = nueva.startsWith("/receta/") && !anterior.startsWith(`${nueva}/cocinar`);
      const aplicar = () => { flushSync(() => setRuta(nueva)); scrollTo(0, desdeArriba ? 0 : alturas.get(nueva) ?? 0); };
      if (yaAnimo || !document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return aplicar();
      const t = document.startViewTransition(aplicar);
      t.ready.catch(() => { /* se salta la animación, no el cambio */ });
      t.finished.catch(() => {});
    };
    addEventListener("popstate", pop);
    addEventListener("hashchange", cambio);
    return () => { removeEventListener("popstate", pop); removeEventListener("hashchange", cambio); };
  }, []);
  // Las porciones y el paso van en la ruta de cocinar, para no perderlos al recargar ni al abrirla en otra pestaña.
  const receta = leerRutaReceta(ruta);
  if (receta) return <main><Ficha key={receta.id} {...receta} /></main>;
  const tablero = /^\/tablero\/(.+)$/.exec(ruta)?.[1];
  const actual = (a: string) => ruta === a || (a === "/" && (ruta === "/cocinadas" || ruta.startsWith("/tablero/")));
  return (
    <div className="app">
      <main className="con-pestanas">{tablero ? <Tablero key={tablero} clave={decodificar(tablero)} />
        : ruta === "/cocinadas" ? <Historial /> : ruta === "/agregar" ? <Agregar /> : ruta === "/compras" ? <Compras /> : ruta === "/ajustes" ? <Ajustes /> : <Inicio />}</main>
      <nav className="pestanas">
        {PESTANAS.map(([a, texto, icono]) => <a key={a} href={"#" + a} aria-current={actual(a) ? "page" : undefined}><Icono de={icono} />{texto}</a>)}
      </nav>
    </div>
  );
}

createRoot(document.getElementById("raiz")!).render(<App />);

// Permite abrir la app instalada sin conexión. Solo funciona con HTTPS (o en localhost), y en desarrollo estorbaría a Vite.
if (import.meta.env.PROD && isSecureContext && "serviceWorker" in navigator) {
  addEventListener("load", () => void navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
