import { useEffect, useState, type FormEvent } from "react";
import { api, mensajeDe, useApi } from "./api.ts";
import { Personas, TuCuenta } from "./Cuenta.tsx";
import { ResumenCalidad } from "./Evaluar.tsx";
import { Cabecera } from "./piezas.tsx";
import { useSesion } from "./sesion.tsx";

interface Datos { proveedor: string | null; modelo: string | null; proveedores: { id: string; nombre: string; modeloPorDefecto: string | null }[] }

export function Ajustes() {
  const { sesion } = useSesion();
  const persona = sesion.modo === "cuentas" ? sesion.persona : null;
  // El LLM es de toda la instalación: solo quien administra lo cambia.
  const elige = !persona || persona.admin;
  const { datos, error } = useApi<Datos>("/ajustes");
  const [proveedor, setProveedor] = useState("");
  const [modelo, setModelo] = useState("");
  const [modelos, setModelos] = useState<string[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (!datos) return;
    const p = datos.proveedores.find((x) => x.id === datos.proveedor) ?? datos.proveedores[0];
    if (!p) return;
    setProveedor(p.id);
    setModelo((p.id === datos.proveedor && datos.modelo) || p.modeloPorDefecto || "");
  }, [datos]);
  useEffect(() => {
    if (!proveedor || !elige) return;
    let vigente = true;
    setModelos([]);
    setAviso(null);
    api<string[]>(`/modelos/${proveedor}`).then((m) => vigente && setModelos(m), (e) => vigente && setAviso(mensajeDe(e)));
    return () => { vigente = false; };
  }, [proveedor, elige]);

  if (!datos) return <><Cabecera titulo="Ajustes" /><div className="pagina angosto">{error && <p className="aviso" role="alert">{error}</p>}</div></>;
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try { await api("/ajustes", "PUT", { proveedor, modelo }); setAviso("Guardado. Se usará desde el próximo post."); } catch (err) { setAviso(mensajeDe(err)); }
  };
  return (
    <>
    <Cabecera titulo="Ajustes" />
    <div className="pagina angosto">
      {persona && <TuCuenta persona={persona} />}
      {persona?.admin && <Personas />}
      {persona && <h2 className="titulo-seccion">LLM que arma las recetas</h2>}
      {!elige ? (
        <section className="seccion-ajustes">
          <p>{datos.proveedores.find((p) => p.id === proveedor)?.nombre ?? "Sin LLM"}{modelo && ` · ${modelo}`}</p>
          <p className="suave">{sesion.modo === "cuentas" && sesion.administra ? `Lo configura ${sesion.administra}, que administra la app.` : "Lo configura quien administra la app."}</p>
        </section>
      ) : !datos.proveedores.length ? <p className="aviso">No hay ningún LLM configurado. Agrega una API key al archivo <code>.env</code> y reinicia la app.</p> : (
        <form onSubmit={guardar}>
          <label htmlFor="proveedor" className={persona ? "oculto" : undefined}>LLM que arma las recetas</label>
          <select id="proveedor" value={proveedor} onChange={(e) => { setProveedor(e.target.value); setModelo(datos.proveedores.find((p) => p.id === e.target.value)?.modeloPorDefecto ?? ""); }}>
            {datos.proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>
          <label htmlFor="modelo">Modelo</label>
          <input id="modelo" list="modelos" value={modelo} onChange={(e) => setModelo(e.target.value)} required autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          <datalist id="modelos">{modelos.map((m) => <option key={m} value={m} />)}</datalist>
          <p className="suave">Tiene que aceptar imágenes. Las API keys se configuran en el archivo <code>.env</code> y nunca pasan por esta página.</p>
          <button className="fuerte ancho">Guardar</button>
        </form>
      )}
      <p role="status" className={aviso ? "aviso" : "oculto"}>{aviso}</p>
      <ResumenCalidad />
    </div>
    </>
  );
}
