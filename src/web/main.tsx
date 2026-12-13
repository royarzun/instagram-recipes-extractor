import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Agregar } from "./Agregar.tsx";
import { Ajustes } from "./Ajustes.tsx";
import { Biblioteca } from "./Biblioteca.tsx";
import { Ficha } from "./Ficha.tsx";
import "./estilo.css";

function App() {
  const [ruta, setRuta] = useState(location.hash.slice(1) || "/");
  useEffect(() => {
    const f = () => { setRuta(location.hash.slice(1) || "/"); scrollTo(0, 0); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  const id = /^\/receta\/(\d+)$/.exec(ruta)?.[1];
  const enlace = (a: string, texto: string) => <a href={"#" + a} aria-current={ruta === a ? "page" : undefined}>{texto}</a>;
  return (
    <>
      <header className="barra"><nav>{enlace("/", "Recetas")}{enlace("/agregar", "Agregar")}{enlace("/ajustes", "Ajustes")}</nav></header>
      <main>{id ? <Ficha key={id} id={id} /> : ruta === "/agregar" ? <Agregar /> : ruta === "/ajustes" ? <Ajustes /> : <Biblioteca />}</main>
    </>
  );
}

createRoot(document.getElementById("raiz")!).render(<App />);
