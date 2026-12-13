import { useState } from "react";
import { agrupar, textoCantidad } from "../comun/porciones.ts";
import type { Ingrediente, RecetaGuardada } from "../comun/receta.ts";
import { api, mensajeDe, useApi } from "./api.ts";
import { Clip } from "./Clip.tsx";
import { Cocina } from "./Cocina.tsx";
import { Editor } from "./Editor.tsx";

const minuto = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const Estimado = ({ si }: { si: boolean | 0 | null }) => (si ? <span className="marca" title="No aparece en el post: lo calculó la IA">estimado</span> : null);

export function LineaIngrediente({ i, factor }: { i: Ingrediente; factor: number }) {
  const cantidad = textoCantidad(i, factor);
  return <>{cantidad && <b>{cantidad} </b>}{i.nombre} {i.nota && <span className="suave">({i.nota}) </span>}<Estimado si={i.estimado} /></>;
}

export function Ficha({ id }: { id: string }) {
  const { datos: r, setDatos, error, recargar } = useApi<RecetaGuardada>(`/recetas/${id}`);
  const [porciones, setPorciones] = useState<number | null>(null);
  const [paso, setPaso] = useState<number | null>(null);
  const [modo, setModo] = useState<"ver" | "cocinar" | "editar">("ver");
  const [aviso, setAviso] = useState<string | null>(null);
  if (error) return <p className="aviso" role="alert">{error}</p>;
  if (!r) return <p className="suave">Cargando…</p>;

  const { datos: d, post } = r;
  const base = d.porciones.valor;
  const actual = porciones ?? base;
  const factor = base && actual ? actual / base : 1;
  const fuentes = post.videos.map((v) => `/archivos/${post.codigo}/${v}`);
  const clip = (paso != null && d.pasos[paso]?.clip) || null;
  const primero = d.pasos.find((p) => p.clip)?.clip?.video ?? 1;
  const fuente = fuentes[(clip?.video ?? primero) - 1];

  if (modo === "cocinar") return <Cocina receta={d} factor={factor} fuentes={fuentes} salir={() => setModo("ver")} />;
  if (modo === "editar") return <Editor receta={d} salir={() => setModo("ver")} guardar={async (n) => { setDatos(await api<RecetaGuardada>(`/recetas/${id}`, "PUT", n)); setPorciones(null); setModo("ver"); }} />;

  const hacer = async (pregunta: string | null, f: () => Promise<unknown>, despues?: () => void) => {
    if (pregunta && !confirm(pregunta)) return;
    try { await f(); setAviso(null); despues?.(); } catch (e) { setAviso(mensajeDe(e)); }
  };
  const procesar = (conVideo: boolean) => hacer("Se volverá a generar la receta, y el resultado puede cambiar. ¿Continuar?",
    () => api(`/posts/${post.codigo}/procesar`, "POST", { conVideo }), () => { location.hash = "/agregar"; });

  return (
    <article>
      <h1>{d.titulo}</h1>
      <p className="suave">
        {post.autor && post.url ? <a href={post.url} target="_blank" rel="noreferrer">@{post.autor}</a> : post.url && <a href={post.url} target="_blank" rel="noreferrer">Ver en Instagram</a>}
        {post.url && " · "}{d.minutos.valor && <>{d.minutos.valor} min <Estimado si={d.minutos.estimado} /> · </>}{[d.dificultad, d.tipo_plato, ...d.dieta].join(" · ")}
      </p>
      {d.falta && d.clase !== "receta" && <p className="aviso"><b>Incompleta.</b> {d.falta}</p>}
      {aviso && <p className="aviso" role="alert">{aviso}</p>}
      <div className="acciones">
        {!!d.pasos.length && <button className="fuerte" onClick={() => setModo("cocinar")}>Cocinar</button>}
        <button onClick={() => setModo("editar")}>Editar</button>
      </div>
      <div className={fuente ? "ficha" : "angosto"}>
        {fuente && <div className="visor"><Clip fuente={fuente} clip={clip} poster={post.miniatura ? `/archivos/${post.codigo}/${post.miniatura}` : undefined} controles /></div>}
        <div>
          <h2>Ingredientes</h2>
          {actual && (
            <div className="porciones"><button aria-label="Una porción menos" disabled={actual <= 1} onClick={() => setPorciones(actual - 1)}>−</button>
              <span aria-live="polite">{actual} {actual === 1 ? "porción" : "porciones"}</span>
              <button aria-label="Una porción más" onClick={() => setPorciones(actual + 1)}>+</button> <Estimado si={d.porciones.estimado} /></div>
          )}
          {agrupar(d.ingredientes).map(({ grupo, items }, n, todos) => (
            <section key={n}>{(grupo || todos.length > 1) && <h3>{grupo ?? "Otros"}</h3>}
              <ul className="ingredientes">{items.map((i, k) => <li key={k}><LineaIngrediente i={i} factor={factor} /></li>)}</ul></section>
          ))}
          <h2>Pasos</h2>
          {!d.pasos.length && <p className="suave">El post no explica la preparación.</p>}
          <ol className="pasos">
            {d.pasos.map((p, i) => {
              const contenido = <><span>{p.texto} <Estimado si={p.estimado} /></span>{p.clip && fuentes.length > 0 && <span className="suave tiempo">▶ {minuto(p.clip.inicio)}</span>}</>;
              return <li key={i}>{p.clip && fuentes.length > 0 ? <button aria-pressed={paso === i} onClick={() => setPaso(i)}>{contenido}</button> : <div>{contenido}</div>}</li>;
            })}
          </ol>
          <details><summary>Texto original</summary><p className="original">{post.texto || "El post no tiene texto."}</p>{post.transcripcion && <><h3>Audio</h3><p className="original">{post.transcripcion}</p></>}</details>
          <details><summary>Más opciones</summary>
            <div className="acciones">
              {r.editada ? <button onClick={() => void hacer("¿Descartar tus cambios y volver a la versión original?", () => api(`/recetas/${id}/restaurar`, "POST"), () => void recargar())}>Restaurar versión original</button>
                : <button onClick={() => void procesar(true)}>{d.pasos.some((p) => p.clip) ? "Volver a generar" : "Agregar clips del video"}</button>}
              <a className="boton" href={`/api/recetas/${id}/schema.json`} download={`${d.titulo}.json`}>Exportar</a>
              {fuentes.length > 0 && <button onClick={() => void hacer("Se borra el video de este equipo y los pasos quedan sin clip. La receta se conserva. ¿Continuar?", () => api(`/posts/${post.codigo}/videos`, "DELETE"), () => void recargar())}>Borrar video</button>}
              <button className="peligro" onClick={() => void hacer("Se borra el post con todas sus recetas y videos. No se puede deshacer. ¿Borrar?", () => api(`/posts/${post.codigo}`, "DELETE"), () => { location.hash = "/"; })}>Borrar</button>
            </div>
          </details>
        </div>
      </div>
    </article>
  );
}
