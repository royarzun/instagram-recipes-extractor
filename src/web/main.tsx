import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import { Agregar } from "./Agregar.tsx";
import { Ajustes } from "./Ajustes.tsx";
import { Biblioteca } from "./Biblioteca.tsx";
import { Ficha } from "./Ficha.tsx";
import { Icono } from "./piezas.tsx";
import "./estilo.css";

const rutaActual = () => location.hash.slice(1) || "/";
const PESTANAS = [["/", "Recetas", "recetas"], ["/agregar", "Agregar", "agregar"], ["/ajustes", "Ajustes", "ajustes"]] as const;

function App() {
  const [ruta, setRuta] = useState(rutaActual);
  useEffect(() => {
    history.scrollRestoration = "manual";
    let anterior = rutaActual(), alturaBiblioteca = 0, yaAnimo = false;
    // El gesto de volver de iOS ya trae su animación; no se suma otra.
    const pop = (e: PopStateEvent) => { yaAnimo = (e as { hasUAVisualTransition?: boolean }).hasUAVisualTransition ?? false; };
    const cambio = () => {
      const nueva = rutaActual();
      if (anterior === "/") alturaBiblioteca = scrollY;
      anterior = nueva;
      const aplicar = () => { flushSync(() => setRuta(nueva)); scrollTo(0, nueva === "/" ? alturaBiblioteca : 0); };
      if (yaAnimo || !document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return aplicar();
      const t = document.startViewTransition(aplicar);
      t.ready.catch(() => { /* se salta la animación, no el cambio */ });
      t.finished.catch(() => {});
    };
    addEventListener("popstate", pop);
    addEventListener("hashchange", cambio);
    return () => { removeEventListener("popstate", pop); removeEventListener("hashchange", cambio); };
  }, []);
  const id = /^\/receta\/(\d+)$/.exec(ruta)?.[1];
  if (id) return <main><Ficha key={id} id={id} /></main>;
  return (
    <>
      <main className="con-pestanas">{ruta === "/agregar" ? <Agregar /> : ruta === "/ajustes" ? <Ajustes /> : <Biblioteca />}</main>
      <nav className="pestanas">
        {PESTANAS.map(([a, texto, icono]) => <a key={a} href={"#" + a} aria-current={ruta === a ? "page" : undefined}><Icono de={icono} />{texto}</a>)}
      </nav>
    </>
  );
}

createRoot(document.getElementById("raiz")!).render(<App />);
