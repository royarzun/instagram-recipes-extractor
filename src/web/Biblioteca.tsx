import { useMemo, useState } from "react";
import type { Resumen } from "../comun/receta.ts";
import { useApi } from "./api.ts";

const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const opciones = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, "es"));

function recordado() { try { return JSON.parse(sessionStorage.getItem("filtros") ?? "null"); } catch { return null; } }
const VACIO = { texto: "", tipo: "", ingrediente: "", minutos: "", estado: "cocina" };

export function Biblioteca() {
  const { datos, error } = useApi<Resumen[]>("/recetas");
  const [f, setF] = useState({ ...VACIO, ...recordado() } as typeof VACIO);
  const cambiar = (c: Partial<typeof VACIO>) => {
    const n = { ...f, ...c };
    setF(n);
    try { sessionStorage.setItem("filtros", JSON.stringify(n)); } catch { /* sin almacenamiento, no se recuerda */ }
  };
  const visibles = useMemo(() => {
    const palabras = sinTildes(f.texto).split(/\s+/).filter(Boolean);
    return (datos ?? []).filter((r) => palabras.every((p) => r.busqueda.includes(p)) && (!f.tipo || r.tipo_plato === f.tipo)
      && (!f.ingrediente || r.ingrediente_principal === f.ingrediente) && (!f.minutos || (r.minutos != null && r.minutos <= Number(f.minutos)))
      && (f.estado === "cocina" ? r.clase !== "no_receta" : r.clase === f.estado));
  }, [datos, f]);

  if (error) return <p className="aviso" role="alert">{error}</p>;
  if (!datos) return <p className="suave">Cargando…</p>;
  if (!datos.length) return (
    <div className="vacio"><h1>Todavía no hay recetas</h1><p>Pega el enlace de un post de Instagram y la app arma la receta con sus pasos.</p>
      <a className="boton fuerte" href="#/agregar">Agregar la primera</a></div>
  );
  const limpio = JSON.stringify(f) === JSON.stringify(VACIO);
  return (
    <>
      <h1 className="oculto">Recetas</h1>
      <div className="filtros">
        <input type="search" placeholder="Busca por plato o ingrediente" aria-label="Buscar" value={f.texto} onChange={(e) => cambiar({ texto: e.target.value })} />
        <select aria-label="Tipo de plato" value={f.tipo} onChange={(e) => cambiar({ tipo: e.target.value })}>
          <option value="">Todo tipo</option>{opciones(datos.map((r) => r.tipo_plato)).map((x) => <option key={x}>{x}</option>)}</select>
        <select aria-label="Ingrediente principal" value={f.ingrediente} onChange={(e) => cambiar({ ingrediente: e.target.value })}>
          <option value="">Todo ingrediente</option>{opciones(datos.map((r) => r.ingrediente_principal)).map((x) => <option key={x}>{x}</option>)}</select>
        <select aria-label="Tiempo" value={f.minutos} onChange={(e) => cambiar({ minutos: e.target.value })}>
          <option value="">Todo tiempo</option><option value="20">Hasta 20 min</option><option value="45">Hasta 45 min</option><option value="90">Hasta 90 min</option></select>
        <select aria-label="Estado" value={f.estado} onChange={(e) => cambiar({ estado: e.target.value })}>
          <option value="cocina">Todas</option><option value="receta">Completas</option><option value="incompleta">Incompletas</option><option value="no_receta">No son recetas</option></select>
      </div>
      {!visibles.length && <div className="vacio"><p>Ninguna receta coincide.</p>{!limpio && <button onClick={() => cambiar(VACIO)}>Quitar filtros</button>}</div>}
      <ul className="tarjetas">
        {visibles.map((r) => (
          <li key={r.id}><a href={`#/receta/${r.id}`}>
            {r.miniatura ? <img src={r.miniatura} alt="" loading="lazy" /> : <div className="sinfoto" aria-hidden="true">{r.titulo[0]}</div>}
            <strong>{r.titulo}</strong>
            <span className="suave">{[r.minutos && `${r.minutos} min`, r.tipo_plato].filter(Boolean).join(" · ")}</span>
            {r.clase === "incompleta" && <span className="marca">incompleta</span>}
          </a></li>
        ))}
      </ul>
    </>
  );
}
