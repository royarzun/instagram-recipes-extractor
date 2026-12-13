import { useState, type FormEvent } from "react";
import { mitadDe, nombreFoto, portadaDe } from "../comun/foto.ts";
import { CLASES, DIFICULTADES, TIPOS_PLATO, type Ingrediente, type Paso, type Receta } from "../comun/receta.ts";
import { mensajeDe } from "./api.ts";
import { Foto, Icono } from "./piezas.tsx";

const NOMBRE_CLASE = { receta: "Completa", incompleta: "Incompleta", no_receta: "No es una receta" } as const;
const oNulo = (s: string) => s.trim() || null;
const numero = (s: string) => { const n = Number(s.replace(",", ".")); return s.trim() && Number.isFinite(n) && n >= 0 ? n : null; };

/** Campo numérico que acepta coma decimal mientras se escribe. */
function Numero({ valor, cambiar, etiqueta }: { valor: number | null; cambiar: (n: number | null) => void; etiqueta: string }) {
  const [t, setT] = useState(valor == null ? "" : String(Math.round(valor * 1000) / 1000).replace(".", ","));
  return <input className="corto" inputMode="decimal" aria-label={etiqueta} placeholder={etiqueta} value={t} onChange={(e) => { setT(e.target.value); cambiar(numero(e.target.value)); }} />;
}

let clave = 0;
const conClave = <T,>(xs: T[]) => xs.map((x) => ({ k: ++clave, x }));

export function Editor({ receta, archivo, guardar, salir }: { receta: Receta; archivo: (n: string) => string; guardar: (r: Receta) => Promise<void>; salir: () => void }) {
  const [r, setR] = useState(receta);
  const [ing, setIng] = useState(() => conClave(receta.ingredientes));
  // Los pasos apuntan a ingredientes por clave mientras se edita, para que quitar uno no desordene el resto.
  const [pasos, setPasos] = useState(() => conClave(receta.pasos).map((p) => ({ ...p, usa: p.x.ingredientes.map((i) => ing[i]?.k) })));
  const [error, setError] = useState<string | null>(null);
  const poner = (c: Partial<Receta>) => setR({ ...r, ...c });
  const ponerIng = (k: number, c: Partial<Ingrediente>) => setIng((xs) => xs.map((i) => (i.k === k ? { k, x: { ...i.x, ...c, estimado: false } } : i)));
  const ponerPaso = (k: number, c: Partial<Paso>) => setPasos((xs) => xs.map((p) => (p.k === k ? { ...p, x: { ...p.x, ...c, estimado: false } } : p)));
  const mover = (i: number, d: number) => setPasos((xs) => { const n = [...xs]; [n[i], n[i + d]] = [n[i + d]!, n[i]!]; return n; });

  const portada = portadaDe(r);
  const fotos = [...new Map([portadaDe({ ...receta, portada: null }), portadaDe(receta), ...receta.pasos.map((p) => p.clip && mitadDe(p.clip))].flatMap((m) => (m ? [[nombreFoto(m), m] as const] : [])))];

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const quedan = ing.filter((i) => i.x.nombre.trim());
    const pos = new Map(quedan.map((i, n) => [i.k, n]));
    try {
      await guardar({ ...r, falta: r.clase === "receta" ? null : r.falta, ingredientes: quedan.map((i) => i.x),
        pasos: pasos.filter((p) => p.x.texto.trim()).map((p) => ({ ...p.x, ingredientes: p.usa.flatMap((k) => (k != null && pos.has(k) ? [pos.get(k)!] : [])) })) });
    } catch (err) { setError(mensajeDe(err)); }
  };
  return (
    <form className="editor pagina angosto" onSubmit={enviar}>
      <h1>Editar receta</h1>
      {fotos.length > 1 && <fieldset className="fotos"><legend>Foto</legend><div>
        {fotos.map(([nombre, m], i) => <label key={nombre}><input type="radio" name="portada" aria-label={`Foto ${i + 1}`} checked={portada != null && nombreFoto(portada) === nombre} onChange={() => poner({ portada: m })} /><Foto src={archivo(nombre)} /></label>)}
      </div></fieldset>}
      <label htmlFor="titulo">Título</label><input id="titulo" value={r.titulo} required onChange={(e) => poner({ titulo: e.target.value })} />
      <div className="dos">
        <div><label>Porciones</label><Numero etiqueta="Porciones" valor={r.porciones.valor} cambiar={(valor) => poner({ porciones: { valor, estimado: false } })} /></div>
        <div><label>Minutos</label><Numero etiqueta="Minutos" valor={r.minutos.valor} cambiar={(valor) => poner({ minutos: { valor, estimado: false } })} /></div>
        <div><label htmlFor="tipo">Tipo de plato</label><select id="tipo" value={r.tipo_plato} onChange={(e) => poner({ tipo_plato: e.target.value as Receta["tipo_plato"] })}>{TIPOS_PLATO.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div><label htmlFor="dif">Dificultad</label><select id="dif" value={r.dificultad} onChange={(e) => poner({ dificultad: e.target.value as Receta["dificultad"] })}>{DIFICULTADES.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div><label htmlFor="principal">Ingrediente principal</label><input id="principal" value={r.ingrediente_principal} onChange={(e) => poner({ ingrediente_principal: e.target.value })} /></div>
        <div><label htmlFor="clase">Estado</label><select id="clase" value={r.clase} onChange={(e) => poner({ clase: e.target.value as Receta["clase"] })}>{CLASES.map((t) => <option key={t} value={t}>{NOMBRE_CLASE[t]}</option>)}</select></div>
      </div>
      <h2>Ingredientes</h2>
      <datalist id="grupos">{[...new Set(ing.map((i) => i.x.grupo).filter(Boolean))].map((g) => <option key={g} value={g!} />)}</datalist>
      {ing.map(({ k, x }) => (
        <fieldset key={k}>
          <div className="fila"><Numero etiqueta="Cantidad" valor={x.cantidad} cambiar={(cantidad) => ponerIng(k, { cantidad })} />
            <input className="corto" aria-label="Unidad" placeholder="Unidad" value={x.unidad ?? ""} onChange={(e) => ponerIng(k, { unidad: oNulo(e.target.value) })} />
            <input aria-label="Ingrediente" placeholder="Ingrediente" value={x.nombre} onChange={(e) => ponerIng(k, { nombre: e.target.value })} /></div>
          <div className="fila"><input aria-label="Grupo" placeholder="Grupo (masa, relleno…)" list="grupos" value={x.grupo ?? ""} onChange={(e) => ponerIng(k, { grupo: e.target.value || null })} />
            <input aria-label="Nota" placeholder="Nota" value={x.nota ?? ""} onChange={(e) => ponerIng(k, { nota: e.target.value || null })} />
            <button type="button" aria-label={`Quitar ${x.nombre || "ingrediente"}`} onClick={() => setIng(ing.filter((i) => i.k !== k))}><Icono de="cerrar" /></button></div>
        </fieldset>
      ))}
      <button type="button" onClick={() => setIng([...ing, ...conClave([{ grupo: ing.at(-1)?.x.grupo ?? null, nombre: "", cantidad: null, unidad: null, nota: null, estimado: false }])])}>Agregar ingrediente</button>
      <h2>Pasos</h2>
      {pasos.map(({ k, x }, i) => (
        <fieldset key={k}>
          <textarea aria-label={`Paso ${i + 1}`} rows={2} value={x.texto} onChange={(e) => ponerPaso(k, { texto: e.target.value })} />
          <div className="fila"><span className="suave">Paso {i + 1}</span>
            <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}><Icono de="subir" /></button>
            <button type="button" aria-label="Bajar" disabled={i === pasos.length - 1} onClick={() => mover(i, 1)}><Icono de="bajar" /></button>
            <button type="button" aria-label={`Quitar paso ${i + 1}`} onClick={() => setPasos(pasos.filter((p) => p.k !== k))}><Icono de="cerrar" /></button></div>
        </fieldset>
      ))}
      <button type="button" onClick={() => setPasos([...pasos, { ...conClave<Paso>([{ texto: "", estimado: false, ingredientes: [], clip: null }])[0]!, usa: [] }])}>Agregar paso</button>
      {error && <p className="aviso" role="alert">{error}</p>}
      <div className="acciones pie"><button className="fuerte ancho">Guardar</button><button type="button" onClick={salir}>Cancelar</button></div>
    </form>
  );
}
