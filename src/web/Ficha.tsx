import { useState } from "react";
import { mitadDe, nombreFoto, portadaDe } from "../comun/foto.ts";
import { cambiarCompra, type CambioCompra } from "../comun/compras.ts";
import { agrupar, textoCantidad } from "../comun/porciones.ts";
import { leerRutaReceta, rutaCocinar, type RutaReceta } from "../comun/rutaCocinar.ts";
import type { Ingrediente, RecetaGuardada, Resumen } from "../comun/receta.ts";
import type { TableroPropio } from "../comun/tableros.ts";
import { api, enCache, mensajeDe, useAlTiro, useApi } from "./api.ts";
import { Clip } from "./Clip.tsx";
import { Cocina } from "./Cocina.tsx";
import { AnotarCocinada, Cocinadas, type Anotando } from "./Cocinadas.tsx";
import { BotonQueFalta, QueFalta } from "./Compras.tsx";
import { Editor } from "./Editor.tsx";
import { Evaluar } from "./Evaluar.tsx";
import { enlaceTablero } from "./FilaTableros.tsx";
import { GuardarEn } from "./GuardarEn.tsx";
import { precisarRuta, puedeSalir, rutaActual, rutaPrevia, volverA } from "./navegacion.ts";
import { Nutricional } from "./Nutricional.tsx";
import { Estimado, Foto, Icono, Play } from "./piezas.tsx";
import { guardarProgreso, olvidarProgreso, progresoDe } from "./progreso.ts";

/** Una fila de ingrediente: la cantidad en su columna, y "≈" si la calculó la IA. */
export function FilaIngrediente({ i, factor }: { i: Ingrediente; factor: number }) {
  const cantidad = textoCantidad(i, factor);
  return (
    <li className={cantidad ? "" : "sin-cantidad"}><b>{i.estimado && <Estimado />}{cantidad}</b>
      <span>{i.nombre}{i.nota && <small>{i.nota}</small>}</span></li>
  );
}

/** Si la persona llegó desde Inicio o desde un tablero, vuelve ahí con el mismo scroll; si no, va a Inicio. */
const Volver = () => (
  <a className="redondo" href="#/" aria-label="Volver" onClick={(e) => {
    const previa = rutaPrevia();
    if (previa === "/" || previa === "/cocinadas" || previa === "/compras" || previa?.startsWith("/tablero/")) { e.preventDefault(); history.back(); }
  }}><Icono de="volver" /></a>
);

export function Ficha({ id, cocinando, porciones: porcionesRuta, paso: pasoRuta }: RutaReceta) {
  const { datos: r, setDatos, error, recargar } = useApi<RecetaGuardada>(`/recetas/${id}`);
  // Si quedó a medio cocinar, la ficha parte con las mismas porciones.
  const { error: errorCompra, alTiro, olvidarError } = useAlTiro(r, setDatos);
  const [porciones, setPorciones] = useState(() => (cocinando ? porcionesRuta : progresoDe(id)?.porciones ?? null));
  // Al llegar a cocinar con «adelante», mandan las porciones de la ruta.
  if (cocinando && porciones !== porcionesRuta) setPorciones(porcionesRuta);
  const [paso, setPaso] = useState<number | null>(null);
  const [completo, setCompleto] = useState<string | null>(null);
  const [modo, setModo] = useState<"ver" | "editar">("ver");
  const [aviso, setAviso] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [viendoFalta, setViendoFalta] = useState(false);
  const [anotando, setAnotando] = useState<Anotando | null>(null);
  const { datos: propios, error: errorTableros, recargar: recargarTableros } = useApi<TableroPropio[]>("/tableros");
  if (!r) {
    // Mientras carga se muestra lo que ya se sabe desde la biblioteca, para que la foto no parpadee.
    const previa = enCache<Resumen[]>("/recetas")?.find((x) => String(x.id) === id);
    return <article className="ficha"><div className="presentacion"><div className="portada"><Foto src={previa?.miniatura} className="viaja" perezosa={false} /><div className="sobre"><Volver /></div></div>
      <div className="cuerpo"><h1>{previa?.titulo}</h1>{error && <p className="aviso" role="alert">{error}</p>}</div></div></article>;
  }

  const { datos: d, post } = r;
  const archivo = (n: string) => `/archivos/${post.codigo}/${n}`;
  const base = d.porciones.valor;
  // Si está en la lista de compra, la ficha parte con esas porciones, para no mostrar otras cantidades. Al cocinar mandan las de la ruta.
  const elegidas = porciones ?? (!cocinando && r.compra.enLista ? r.compra.porciones : null);
  const actual = elegidas ?? base;
  const factor = base && actual ? actual / base : 1;
  const fuentes = post.videos.map(archivo);
  const momento = portadaDe(d);
  const portada = momento ? archivo(nombreFoto(momento)) : post.miniatura && archivo(post.miniatura);
  const video = fuentes[(momento?.video ?? 1) - 1];

  if (cocinando && d.pasos.length > 0) return <Cocina receta={d} factor={factor} archivo={archivo} fuentes={fuentes} pasoInicial={pasoRuta}
    relojesIniciales={progresoDe(id)?.relojes ?? []}
    guardar={(n, relojes) => { if (leerRutaReceta(rutaActual())?.cocinando) precisarRuta(rutaCocinar(id, porciones, n)); guardarProgreso(id, { paso: n, porciones, relojes }); }}
    salir={() => volverA(`/receta/${id}`)} terminar={() => { if (!puedeSalir()) return; olvidarProgreso(id); setAnotando("al-terminar"); volverA(`/receta/${id}`); }} />;
  if (modo === "editar") return <Editor receta={d} archivo={archivo} salir={() => setModo("ver")} guardar={async (n) => { setDatos(await api<RecetaGuardada>(`/recetas/${id}`, "PUT", n)); setPorciones(null); setPaso(null); setModo("ver"); scrollTo(0, 0); }} />;

  const hacer = async (pregunta: string | null, f: () => Promise<unknown>, despues?: () => void) => {
    if (pregunta && !confirm(pregunta)) return;
    try { await f(); setAviso(null); despues?.(); } catch (e) { setAviso(mensajeDe(e)); }
  };
  const procesar = (conVideo: boolean) => hacer("Se volverá a generar la receta, y el resultado puede cambiar. ¿Continuar?",
    () => api(`/posts/${post.codigo}/procesar`, "POST", { conVideo }), () => { location.hash = "/agregar"; });
  const cambiar = (c: CambioCompra) => void alTiro((x) => ({ ...x, compra: cambiarCompra(x.compra, c) }), () => api<RecetaGuardada>(`/recetas/${id}/compra`, "PUT", c));
  const estimados = d.ingredientes.some((i) => i.estimado) || (d.porciones.valor && d.porciones.estimado) || (d.minutos.valor && d.minutos.estimado);

  const pendiente = progresoDe(id)?.paso ?? 1;
  const seguirEn = pendiente <= d.pasos.length ? pendiente : 1;
  const enTableros = (propios ?? []).filter((t) => r.tableros.includes(t.id));

  return (
    <article className="ficha">
      <div className="presentacion">
      <div className="portada">
        {completo ? <video src={completo} poster={portada || undefined} controls autoPlay playsInline /> : <Foto src={portada} className="viaja" perezosa={false} />}
        <div className="sobre"><Volver />{video && !completo && <button className="ver-video" onClick={() => { setPaso(null); setCompleto(video); }}><Play />Ver video</button>}</div>
      </div>
      <div className="cuerpo">
        <div className="acciones-ficha">
          <div>
            <button className="redondo plano" aria-label="Editar receta" onClick={() => { setModo("editar"); scrollTo(0, 0); }}><Icono de="editar" /></button>
            {post.url && "share" in navigator && <button className="redondo plano" aria-label="Compartir"
              onClick={() => void navigator.share({ title: d.titulo, url: post.url! }).catch(() => {})}><Icono de="compartir" /></button>}
          </div>
          <button className="fuerte" aria-haspopup="dialog" onClick={() => setGuardando(true)}>Guardar</button>
        </div>
        <h1>{d.titulo}</h1>
        {post.url && <p className="autor">Receta de <a href={post.url} target="_blank" rel="noreferrer">{post.autor ? `@${post.autor}` : "Instagram"}</a></p>}
        {errorTableros ? <p className="aviso" role="alert">No pudimos cargar tus tableros. {errorTableros}</p>
          : enTableros.length > 0 && <p className="autor en-tableros">En {enTableros.map((t, i) => <span key={t.id}>{i > 0 && ", "}<a href={enlaceTablero(String(t.id))}>{t.nombre}</a></span>)}</p>}
        <ul className="datos">
          {d.minutos.valor && <li><b>{d.minutos.estimado && "≈ "}{d.minutos.valor}</b> minutos</li>}
          {d.pasos.length > 0 && <li><b>{d.pasos.length}</b> {d.pasos.length === 1 ? "paso" : "pasos"}</li>}
          <li><b>{d.dificultad.charAt(0).toUpperCase() + d.dificultad.slice(1)}</b> dificultad</li>
        </ul>
        {d.dieta.length > 0 && <p className="autor">{d.dieta.join(", ")}</p>}
        {d.falta && d.clase !== "receta" && <p className="aviso"><b>Incompleta.</b> {d.falta}</p>}
        {aviso && <p className="aviso" role="alert">{aviso}</p>}
        {d.pasos.length > 0 && <div className="cocinar-ya">
          <a className="boton fuerte ancho" href={"#" + rutaCocinar(id, elegidas, seguirEn)}>{seguirEn > 1 ? `Seguir en el paso ${seguirEn}` : "Cocinar"}</a>
          {seguirEn > 1 && <a className="boton" href={"#" + rutaCocinar(id, elegidas)}>Desde el inicio</a>}</div>}
        {(d.clase !== "no_receta" || d.pasos.length > 0) && <Cocinadas veces={r.cocinadas} anotar={setAnotando} />}
        <section className="ingredientes">
          <div className="titular"><h2>Ingredientes</h2>
            {actual && <div className="porciones"><button aria-label="Una porción menos" disabled={actual <= 1} onClick={() => setPorciones(actual - 1)}>−</button>
              <span aria-live="polite"><b>{actual}</b> {actual === 1 ? "porción" : "porciones"}</span>
              <button aria-label="Una porción más" onClick={() => setPorciones(actual + 1)}>+</button></div>}</div>
          {d.clase !== "no_receta" && <BotonQueFalta receta={r} error={viendoFalta ? null : errorCompra} abrir={() => { olvidarError(); setViendoFalta(true); }} />}
          {agrupar(d.ingredientes).map(({ grupo, items }, n, todos) => (
            <div key={n} className="grupo">{(grupo || todos.length > 1) && <h3>{grupo ?? "Otros"}</h3>}
              <ul className="cantidades">{items.map((i, k) => <FilaIngrediente key={k} i={i} factor={factor} />)}</ul></div>
          ))}
          {estimados && <p className="leyenda">≈ No aparece en el post: lo calculó la IA.{d.porciones.valor && d.porciones.estimado ? " Las porciones también." : ""}</p>}
        </section>
        <Nutricional receta={r} cambiada={setDatos} />
      </div>
      </div>
      <section className="preparacion">
        <h2>Preparación</h2>
        {!d.pasos.length && <p className="autor">El post no explica los pasos.</p>}
        <ol className="tira">
          {d.pasos.map((p, i) => {
            const fuente = p.clip && fuentes[p.clip.video - 1];
            const foto = p.clip && archivo(nombreFoto(mitadDe(p.clip)));
            const activo = paso === i && !!fuente;
            const texto = <span className="texto"><b>{i + 1}</b><span>{p.texto}{p.estimado && <small>Paso agregado por la IA</small>}</span></span>;
            return (
              <li key={i} className={activo ? "activo" : foto ? "" : "sin-foto"}>
                {fuente ? <button aria-expanded={activo} onClick={() => { setCompleto(null); setPaso(activo ? null : i); }}>
                  <span className="marco">{activo ? <Clip fuente={fuente} clip={p.clip} poster={foto!} /> : <><Foto src={foto} /><Play /></>}</span>{texto}</button>
                  : <div>{foto && <span className="marco"><Foto src={foto} /></span>}{texto}</div>}
              </li>
            );
          })}
        </ol>
        <details><summary>Texto original del post</summary><p className="original">{post.texto || "El post no tiene texto."}</p>{post.transcripcion && <><h3>Audio</h3><p className="original">{post.transcripcion}</p></>}</details>
        <Evaluar receta={r} cambiada={setDatos} />
        <details><summary>Más opciones</summary>
          <div className="acciones">
            {r.editada ? <button onClick={() => void hacer("¿Descartar tus cambios y volver a la versión original?", () => api(`/recetas/${id}/restaurar`, "POST"), () => void recargar())}>Restaurar versión original</button>
              : <button onClick={() => void procesar(true)}>{d.pasos.some((p) => p.clip) ? "Volver a generar" : "Agregar clips del video"}</button>}
            <a className="boton" href={`/api/recetas/${id}/schema.json`} download={`${d.titulo}.json`}>Exportar</a>
            {fuentes.length > 0 && <button onClick={() => void hacer("Se borra el video de este equipo. La receta se conserva, con fotos en vez de clips. ¿Continuar?", () => api(`/posts/${post.codigo}/videos`, "DELETE"), () => { setPaso(null); setCompleto(null); void recargar(); })}>Borrar video</button>}
            <button className="peligro" onClick={() => void hacer("Se borra el post con todas sus recetas y videos. No se puede deshacer. ¿Borrar?", () => api(`/posts/${post.codigo}`, "DELETE"), () => { location.hash = "/"; })}>Borrar</button>
          </div>
        </details>
      </section>
      {anotando && <AnotarCocinada id={id} que={anotando} porciones={actual} cerrar={() => setAnotando(null)} listo={(n) => { setDatos(n); setAnotando(null); }} />}
      {viendoFalta && <QueFalta receta={r} porciones={actual} error={errorCompra} cambiar={cambiar} cerrar={() => { olvidarError(); setViendoFalta(false); }} />}
      {guardando && <GuardarEn codigo={post.codigo} marcados={r.tableros} cerrar={() => setGuardando(false)}
        cambiado={(tableros) => { setDatos((d) => d && { ...d, tableros }); void recargarTableros(); }} />}
    </article>
  );
}
