import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Resumen } from "../comun/receta.ts";
import { tablerosDe, type TableroPropio } from "../comun/tableros.ts";
import { api, enCache, mensajeDe } from "./api.ts";
import { encima } from "./navegacion.ts";
import { Foto, Icono } from "./piezas.tsx";

/** El segundo toque de un doble toque no debe activar lo que queda a la vista al cerrar la hoja. Enter y Espacio no cuentan: no traen `detail`. */
function tragarToques() {
  const tragar = (e: MouseEvent) => { if (e.detail) { e.preventDefault(); e.stopPropagation(); } };
  addEventListener("click", tragar, true);
  setTimeout(() => removeEventListener("click", tragar, true), 500);
}

/**
 * Hoja que se abre al montarse. Avisa con `cerrar` al cerrarse con la X, con Escape, con «atrás», tocando fuera o con `close()`. Vive en <body> para no quedar dentro de otro formulario.
 * `tranquila`: no enfoca un campo (abriría el teclado o el calendario) e ignora los toques de los primeros 600 ms y los de justo después de cerrarla, que pueden ser el segundo de un doble toque.
 * `resumen` queda a la vista bajo el título aunque el contenido se desplace.
 */
export function Hoja({ titulo, resumen, cerrar, tranquila = false, children }: { titulo: string; resumen?: ReactNode; cerrar: () => void; tranquila?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const abierta = useRef(0);
  useEffect(() => { const d = ref.current!; d.showModal(); abierta.current = performance.now(); ((!tranquila && d.querySelector<HTMLElement>("input:not([type=checkbox]), textarea, select")) || d).focus(); return encima(() => d.close()); }, []);
  return createPortal(
    <dialog ref={ref} className="hoja" tabIndex={-1} aria-label={titulo} onClose={() => { if (tranquila) tragarToques(); cerrar(); }}
      onClickCapture={(e) => { if (tranquila && performance.now() - abierta.current < 600) { e.preventDefault(); e.stopPropagation(); } }}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <div className="hoja-cuerpo">
        <div className="cabeza-hoja"><h2>{titulo}</h2><button type="button" className="redondo plano" aria-label="Cerrar" onClick={() => ref.current!.close()}><Icono de="cerrar" /></button>{resumen}</div>
        {children}
      </div>
    </dialog>, document.body);
}

function FormNombre({ inicial = "", boton, enviar }: { inicial?: string; boton: string; enviar: (nombre: string) => Promise<void> }) {
  const [nombre, setNombre] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const alEnviar = async (e: FormEvent) => {
    e.preventDefault();
    // La hoja vive en un portal, pero React igual pasa el evento a los formularios de más arriba.
    e.stopPropagation();
    setOcupado(true);
    try { await enviar(nombre); } catch (err) { setError(mensajeDe(err)); setOcupado(false); }
  };
  return (
    <form className="form-nombre" onSubmit={(e) => void alEnviar(e)}>
      <label htmlFor="nombre-tablero">Nombre</label>
      <input id="nombre-tablero" value={nombre} onChange={(e) => { setNombre(e.target.value); setError(null); }} maxLength={40} required autoFocus
        placeholder="Cenas rápidas" aria-invalid={!!error} aria-describedby="error-tablero" />
      <p id="error-tablero" className="error-campo" role="alert">{error}</p>
      <button className="fuerte ancho" disabled={ocupado}>{boton}</button>
    </form>
  );
}

export function CrearTablero({ cerrar, creado }: { cerrar: () => void; creado: (t: TableroPropio) => void }) {
  return (
    <Hoja titulo="Nuevo tablero" cerrar={cerrar}>
      <FormNombre boton="Crear" enviar={async (nombre) => creado(await api<TableroPropio>("/tableros", "POST", { nombre }))} />
    </Hoja>
  );
}

export function RenombrarTablero({ tablero, cerrar, listo }: { tablero: TableroPropio; cerrar: () => void; listo: () => void }) {
  return (
    <Hoja titulo="Renombrar tablero" cerrar={cerrar}>
      <FormNombre inicial={tablero.nombre} boton="Guardar" enviar={async (nombre) => { await api(`/tableros/${tablero.id}`, "PUT", { nombre }); listo(); }} />
    </Hoja>
  );
}

/** La hoja «Guardar en…»: marca y desmarca al tiro, y si el servidor falla vuelve atrás. */
export function GuardarEn({ codigo, marcados, cambiado, cerrar }: { codigo: string; marcados: number[]; cambiado: (ids: number[]) => void; cerrar: () => void }) {
  const [propios, setPropios] = useState<TableroPropio[] | null>(() => enCache<TableroPropio[]>("/tableros"));
  const [recetas] = useState(() => enCache<Resumen[]>("/recetas") ?? []);
  const [ids, setIds] = useState(marcados);
  const [aviso, setAviso] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  useEffect(() => { api<TableroPropio[]>("/tableros").then(setPropios, (e) => setAviso(mensajeDe(e))); }, []);
  const portadas = new Map(tablerosDe(recetas, propios ?? []).map((t) => [t.clave, t.portada]));

  // Los guardados salen de a uno, en orden. Si uno falla, se vuelve a lo último que el servidor confirmó, salvo que ya haya otro en camino.
  const cola = useRef<Promise<void>>(Promise.resolve());
  const pendientes = useRef(0);
  const confirmado = useRef(marcados);
  const guardar = (nuevos: number[]) => {
    setIds(nuevos);
    setAviso(null);
    pendientes.current++;
    return cola.current = cola.current.then(async () => {
      try { await api(`/posts/${codigo}/tableros`, "PUT", { tableros: nuevos }); confirmado.current = nuevos; cambiado(nuevos); }
      catch (e) { if (pendientes.current === 1) setIds(confirmado.current); setAviso(mensajeDe(e)); }
      finally { pendientes.current--; }
    });
  };

  return (
    <Hoja titulo="Guardar en…" cerrar={cerrar}>
      {!propios && !aviso && <p className="suave centrado">Cargando…</p>}
      <ul className="lista-tableros">
        {propios?.map((t) => {
          const marcado = ids.includes(t.id);
          return (
            <li key={t.id}><button aria-pressed={marcado} onClick={() => void guardar(marcado ? ids.filter((x) => x !== t.id) : [...ids, t.id])}>
              <span className="tapa"><Foto src={portadas.get(String(t.id))} /></span>{t.nombre}<span className="marca" aria-hidden="true">{marcado ? "✓" : ""}</span>
            </button></li>
          );
        })}
      </ul>
      {creando
        ? <FormNombre boton="Crear y guardar" enviar={async (nombre) => {
            const t = await api<TableroPropio>("/tableros", "POST", { nombre });
            setPropios((p) => [t, ...(p ?? [])]);
            setCreando(false);
            await guardar([...ids, t.id]);
          }} />
        : <button className="plano ancho crear" onClick={() => setCreando(true)}><Icono de="agregar" />Crear tablero</button>}
      <p role="status" className={aviso ? "aviso" : "oculto"}>{aviso}</p>
    </Hoja>
  );
}
