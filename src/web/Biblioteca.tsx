import { useMemo, useRef, useState } from "react";
import type { Resumen } from "../comun/receta.ts";
import { useApi } from "./api.ts";
import { Cabecera, Foto, Icono, marcarFoto } from "./piezas.tsx";

const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const opciones = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, "es")).map((x) => [x, x] as const);
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function recordado() { try { return JSON.parse(sessionStorage.getItem("filtros") ?? "null"); } catch { return null; } }
const VACIO = { texto: "", tipo: "", ingrediente: "", minutos: "", estado: "cocina" };
type Filtros = typeof VACIO;
/** La última receta abierta, para que al volver su foto regrese a su lugar. */
let ultima: number | null = null;

function Grupo({ titulo, clave, valor, opciones, cambiar }: { titulo: string; clave: keyof Filtros; valor: string; opciones: readonly (readonly [string, string])[]; cambiar: (c: Partial<Filtros>) => void }) {
  return (
    <fieldset><legend>{titulo}</legend><div className="fichitas">
      {opciones.map(([v, texto]) => <label key={v} className="fichita"><input type="radio" name={clave} checked={valor === v} onChange={() => cambiar({ [clave]: v })} />{mayuscula(texto)}</label>)}
    </div></fieldset>
  );
}

export function Biblioteca() {
  const { datos, error } = useApi<Resumen[]>("/recetas");
  const [f, setF] = useState<Filtros>({ ...VACIO, ...recordado() });
  const hoja = useRef<HTMLDialogElement>(null);
  const cambiar = (c: Partial<Filtros>) => {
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

  if (error && !datos) return <><Cabecera titulo="Recetas" /><div className="pagina"><p className="aviso" role="alert">{error}</p></div></>;
  if (datos && !datos.length) return (
    <><Cabecera titulo="Aquí van a vivir tus recetas"><p>Pega el enlace de un post de Instagram y la app arma la receta, con un clip del video en cada paso.</p>
      <a className="boton fuerte" href="#/agregar">Agregar la primera</a></Cabecera></>
  );
  const enHoja = [f.ingrediente, f.minutos, f.estado !== "cocina"].filter(Boolean).length;
  const filtrando = !!(f.texto || f.tipo || enHoja);
  return (
    <>
      <Cabecera titulo="¿Qué cocinamos hoy?">
        <label className="buscador"><Icono de="buscar" /><input type="search" enterKeyHint="search" placeholder="Plato o ingrediente" aria-label="Buscar" value={f.texto} onChange={(e) => cambiar({ texto: e.target.value })} /></label>
      </Cabecera>
      <div className="pagina">
        <div className="fichitas corrida">
          <button className="fichita" aria-pressed={enHoja > 0} onClick={() => { hoja.current?.showModal(); hoja.current?.focus(); }}><Icono de="filtros" />Filtros{enHoja > 0 && ` (${enHoja})`}</button>
          {opciones((datos ?? []).map((r) => r.tipo_plato)).map(([t]) => <button key={t} className="fichita" aria-pressed={f.tipo === t} onClick={() => cambiar({ tipo: f.tipo === t ? "" : t })}>{mayuscula(t)}</button>)}
        </div>
        {datos && !visibles.length && <div className="vacio"><p>Ninguna receta coincide.</p><button onClick={() => cambiar(VACIO)}>Quitar filtros</button></div>}
        <ul className={filtrando ? "galeria" : "galeria con-destacada"}>
          {!datos && [1, 2, 3, 4, 5].map((n) => <li key={n}><div className="foto cargando" /></li>)}
          {visibles.map((r) => (
            <li key={r.id}><a href={`#/receta/${r.id}`} onClick={(e) => { ultima = r.id; marcarFoto(e.currentTarget.querySelector(".foto")); }}>
              <div className="marco"><Foto src={r.miniatura} className={ultima === r.id ? "viaja" : ""} />
                {r.minutos && <span className="precio"><b>{r.minutos}</b> min</span>}</div>
              <div className="pie-foto"><strong>{r.titulo}</strong>{r.clase === "incompleta" && <span className="falta">Incompleta</span>}</div>
            </a></li>
          ))}
        </ul>
      </div>
      <dialog ref={hoja} className="hoja" tabIndex={-1} aria-label="Filtros" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <form method="dialog">
          <Grupo titulo="Tiempo" clave="minutos" valor={f.minutos} cambiar={cambiar} opciones={[["", "Todos"], ["20", "Hasta 20 min"], ["45", "Hasta 45 min"], ["90", "Hasta 90 min"]]} />
          <Grupo titulo="Ingrediente principal" clave="ingrediente" valor={f.ingrediente} cambiar={cambiar} opciones={[["", "Todos"], ...opciones((datos ?? []).map((r) => r.ingrediente_principal))]} />
          <Grupo titulo="Estado" clave="estado" valor={f.estado} cambiar={cambiar} opciones={[["cocina", "Todas"], ["receta", "Completas"], ["incompleta", "Incompletas"], ["no_receta", "No son recetas"]]} />
          <div className="acciones"><button className="fuerte ancho">Ver {visibles.length} {visibles.length === 1 ? "receta" : "recetas"}</button>
            {enHoja > 0 && <button type="button" className="plano ancho" onClick={() => cambiar({ ingrediente: "", minutos: "", estado: "cocina" })}>Quitar filtros</button>}</div>
        </form>
      </dialog>
    </>
  );
}
