import { useEffect, useState, type FormEvent } from "react";
import type { Post } from "../comun/receta.ts";
import { api, mensajeDe, useApi } from "./api.ts";

const ESTADOS = { pendiente: "En espera", procesando: "Procesando…", listo: "Lista", error: "Con problema" } as const;

export function Agregar() {
  const [enlaces, setEnlaces] = useState("");
  const [conVideo, setConVideo] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const { datos: posts, error, recargar } = useApi<Post[]>("/posts");
  const activos = posts?.some((p) => p.estado === "pendiente" || p.estado === "procesando") ?? false;
  useEffect(() => {
    if (!activos) return;
    const t = setInterval(() => void recargar(), 2500);
    return () => clearInterval(t);
  }, [activos, recargar]);

  async function hacer(f: () => Promise<string | null>) {
    setOcupado(true);
    try { setAviso(await f()); } catch (e) { setAviso(mensajeDe(e)); }
    setOcupado(false);
    await recargar();
  }
  const contar = (r: { nuevos: number; repetidos: number }) =>
    [r.nuevos && `${r.nuevos} ${r.nuevos === 1 ? "post agregado" : "posts agregados"}.`, r.repetidos && `${r.repetidos} ya ${r.repetidos === 1 ? "estaba" : "estaban"} en tu biblioteca.`].filter(Boolean).join(" ");

  const enviar = (e: FormEvent) => { e.preventDefault(); void hacer(async () => {
    const r = await api<{ nuevos: number; repetidos: number }>("/posts", "POST", { enlaces, conVideo });
    setEnlaces("");
    return contar(r);
  }); };
  const enviarManual = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const form = e.currentTarget; void hacer(async () => {
    await api("/posts/manual", "POST", new FormData(form));
    form.reset();
    return "Agregado.";
  }); };

  return (
    <div className="angosto">
      <h1>Agregar recetas</h1>
      <form onSubmit={enviar}>
        <label htmlFor="enlaces">Enlaces de Instagram</label>
        <textarea id="enlaces" rows={4} value={enlaces} onChange={(e) => setEnlaces(e.target.value)} placeholder="https://www.instagram.com/reel/…" required />
        <p className="suave">Puedes pegar varios a la vez.</p>
        <label className="casilla"><input type="checkbox" checked={conVideo} onChange={(e) => setConVideo(e.target.checked)} />
          <span>Analizar siempre el video<small>Agrega un clip a cada paso. Sin esto, el video solo se usa si el texto no alcanza: es más rápido y gasta menos.</small></span></label>
        <button className="fuerte" disabled={ocupado}>Agregar</button>
      </form>
      <details>
        <summary>Subir a mano</summary>
        <p className="suave">Para posts privados o que Instagram no deja leer.</p>
        <form onSubmit={enviarManual}>
          <label htmlFor="texto">Texto del post</label><textarea id="texto" name="texto" rows={5} />
          <label htmlFor="video">Video</label><input id="video" name="video" type="file" accept="video/*" />
          <label htmlFor="enlace">Enlace original (opcional)</label><input id="enlace" name="enlace" inputMode="url" />
          <button disabled={ocupado}>Subir</button>
        </form>
      </details>
      <p role="status" className={aviso ? "aviso" : "oculto"}>{aviso}</p>
      {error && <p className="aviso" role="alert">{error}</p>}
      {!!posts?.length && <h2>Posts</h2>}
      <ul className="lista">
        {posts?.map((p) => (
          <li key={p.codigo}>
            <div><strong>{p.autor ? `@${p.autor}` : p.codigo}</strong> <span className={p.estado === "error" ? "marca" : "suave"}>{ESTADOS[p.estado]}</span>
              <p className="suave recorte">{p.texto?.slice(0, 90)}</p>{p.mensaje && <p>{p.mensaje}</p>}</div>
            {(p.estado === "error" || p.mensaje) && p.estado !== "procesando" &&
              <button disabled={ocupado} onClick={() => void hacer(async () => { await api(`/posts/${p.codigo}/procesar`, "POST", { conVideo: p.con_video }); return null; })}>Reintentar</button>}
            {p.estado === "error" && <button className="peligro" disabled={ocupado} onClick={() => void hacer(async () => { await api(`/posts/${p.codigo}`, "DELETE"); return "Post quitado."; })}>Quitar</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
