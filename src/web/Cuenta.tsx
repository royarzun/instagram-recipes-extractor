import { useState, type FormEvent } from "react";
import type { Persona, PersonaListada } from "../comun/cuentas.ts";
import { api, mensajeDe, useApi } from "./api.ts";
import { Hoja } from "./GuardarEn.tsx";
import { CamposNueva, revisarNueva, salir, useSesion } from "./sesion.tsx";

function Avatar({ nombre }: { nombre: string }) {
  return <span className="avatar" aria-hidden="true">{nombre.charAt(0).toUpperCase()}</span>;
}

const fecha = (sql: string) => new Date(sql.replace(" ", "T") + "Z").toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" });

/** Tu cuenta: quién eres, cambiar la contraseña y salir. La del admin está en el .env. */
export function TuCuenta({ persona }: { persona: Persona }) {
  const { cambiar } = useSesion();
  const [cambiando, setCambiando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  return (
    <section className="seccion-ajustes">
      <h2>Tu cuenta</h2>
      <div className="fila-persona">
        <Avatar nombre={persona.nombre} />
        <div><b>{persona.nombre}</b><small>@{persona.usuario}{persona.admin && " · Administrador"}</small></div>
      </div>
      {persona.admin ? <p className="suave">Tu contraseña está en el archivo <code>.env</code>.</p>
        : <button className="ancho" onClick={() => setCambiando(true)}>Cambiar contraseña</button>}
      <button className="ancho plano peligro" onClick={() => void salir(cambiar)}>Cerrar sesión</button>
      <p role="status" className={aviso ? "aviso" : "oculto"}>{aviso}</p>
      {cambiando && <CambiarContrasena cerrar={() => setCambiando(false)} listo={() => { setCambiando(false); setAviso("Contraseña cambiada. Se cerraron tus otras sesiones."); }} />}
    </section>
  );
}

function CambiarContrasena({ cerrar, listo }: { cerrar: () => void; listo: () => void }) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetida, setRepetida] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const malo = revisarNueva(nueva, repetida);
    if (malo) return setError(malo);
    setOcupado(true);
    try { await api("/sesion/contrasena", "PUT", { actual, nueva }); listo(); } catch (err) { setError(mensajeDe(err)); setOcupado(false); }
  };
  return (
    <Hoja titulo="Cambiar contraseña" cerrar={cerrar}>
      <form onSubmit={(e) => void enviar(e)}>
        <label htmlFor="actual">Contraseña actual</label>
        <input id="actual" type="password" autoComplete="current-password" required value={actual} onChange={(e) => { setActual(e.target.value); setError(null); }} />
        <CamposNueva nueva={nueva} repetida={repetida} error={error} ayuda="Al menos 8 caracteres. Se cierran tus otras sesiones abiertas."
          cambiar={(n, r) => { setNueva(n); setRepetida(r); setError(null); }} />
        <button className="fuerte ancho" disabled={ocupado}>Guardar</button>
      </form>
    </Hoja>
  );
}

/** La contraseña temporal se muestra en la misma hoja: abrir otra al cerrar una se cruza con el «atrás» de la primera. */
type Abierta = { tipo: "agregar" } | { tipo: "persona"; persona: PersonaListada };

/** Solo el admin: quiénes pueden entrar, cada uno con su biblioteca. */
export function Personas() {
  const { datos, error, recargar } = useApi<PersonaListada[]>("/personas");
  const [abierta, setAbierta] = useState<Abierta | null>(null);
  const cerrar = () => setAbierta(null);
  return (
    <section className="seccion-ajustes">
      <h2>Personas</h2>
      <p className="suave">Cada persona entra con su usuario y tiene su propia biblioteca: recetas, tableros, compras e historial.</p>
      {error && <p className="aviso" role="alert">{error}</p>}
      <ul className="lista-personas">
        {datos?.filter((p) => !p.admin).map((p) => (
          <li key={p.id}><button className="fila-persona" onClick={() => setAbierta({ tipo: "persona", persona: p })}>
            <Avatar nombre={p.nombre} />
            <div><b>{p.nombre}</b><small>@{p.usuario} · {p.ingreso ? `${p.recetas} ${p.recetas === 1 ? "receta" : "recetas"}` : "Aún no entra"}</small></div>
          </button></li>
        ))}
      </ul>
      <button className="ancho" onClick={() => setAbierta({ tipo: "agregar" })}>Agregar persona</button>
      {abierta?.tipo === "agregar" && <AgregarPersona cerrar={cerrar} creada={() => void recargar()} />}
      {abierta?.tipo === "persona" && <HojaPersona persona={abierta.persona} cerrar={cerrar} eliminada={() => { cerrar(); void recargar(); }} />}
    </section>
  );
}

function AgregarPersona({ cerrar, creada }: { cerrar: () => void; creada: () => void }) {
  const [hecha, setHecha] = useState<{ nombre: string; contrasena: string } | null>(null);
  const [nombre, setNombre] = useState("");
  const [usuario, setUsuario] = useState("");
  const [tocado, setTocado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // El usuario se sugiere del nombre hasta que se escriba a mano.
  const sugerido = (n: string) => n.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().split(/\s+/)[0]!.replace(/[^a-z0-9-]/g, "").slice(0, 30);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOcupado(true);
    try {
      const r = await api<{ persona: Persona; contrasena: string }>("/personas", "POST", { nombre, usuario });
      setHecha({ nombre: r.persona.nombre, contrasena: r.contrasena });
      creada();
    } catch (err) { setError(mensajeDe(err)); setOcupado(false); }
  };
  return (
    <Hoja titulo={hecha ? `Cuenta creada para ${hecha.nombre}` : "Agregar persona"} cerrar={cerrar}>
      {hecha ? <ContrasenaTemporal {...hecha} nueva cerrar={cerrar} /> : <form onSubmit={(e) => void enviar(e)}>
        <label htmlFor="nombre-persona">Nombre</label>
        <input id="nombre-persona" required maxLength={40} value={nombre} placeholder="Ana" autoComplete="off"
          onChange={(e) => { setNombre(e.target.value); if (!tocado) setUsuario(sugerido(e.target.value)); setError(null); }} />
        <label htmlFor="usuario-persona">Usuario</label>
        <input id="usuario-persona" required maxLength={30} value={usuario} placeholder="ana" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off"
          onChange={(e) => { setUsuario(e.target.value.toLowerCase()); setTocado(true); setError(null); }} aria-describedby="ayuda-usuario error-persona" aria-invalid={!!error} />
        <p id="ayuda-usuario" className="suave">Con esto entra. Minúsculas, números y guiones.</p>
        <p id="error-persona" className="error-campo" role="alert">{error}</p>
        <p className="suave">Te daremos una contraseña temporal para dársela: la cambia la primera vez que entra. Su biblioteca parte vacía.</p>
        <button className="fuerte ancho" disabled={ocupado}>Crear cuenta</button>
      </form>}
    </Hoja>
  );
}

function HojaPersona({ persona, cerrar, eliminada }: { persona: PersonaListada; cerrar: () => void; eliminada: () => void }) {
  const [clave, setClave] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const hacer = async (f: () => Promise<void>) => {
    setOcupado(true);
    try { await f(); } catch (err) { setError(mensajeDe(err)); setOcupado(false); }
  };
  const recetas = `${persona.recetas} ${persona.recetas === 1 ? "receta" : "recetas"}`;
  return (
    <Hoja titulo={clave ? `Contraseña nueva para ${persona.nombre}` : persona.nombre} cerrar={cerrar} tranquila>
      {clave ? <ContrasenaTemporal nombre={persona.nombre} contrasena={clave} nueva={false} cerrar={cerrar} /> : <>
      <p className="suave centrado">@{persona.usuario} · {recetas} · desde el {fecha(persona.creado).replaceAll("/", "-")}</p>
      {!confirmando ? (
        <div className="opciones-persona">
          <button className="ancho" disabled={ocupado} onClick={() => void hacer(async () => { setClave((await api<{ contrasena: string }>(`/personas/${persona.id}/restablecer`, "POST")).contrasena); setOcupado(false); })}>Restablecer contraseña</button>
          <p className="suave">Te damos una contraseña temporal para dársela. Se cierran sus sesiones abiertas.</p>
          <button className="ancho peligro" disabled={ocupado} onClick={() => setConfirmando(true)}>Eliminar cuenta</button>
          <p className="suave">Borra sus recetas, tableros, compras, historial y videos. No se puede deshacer.</p>
        </div>
      ) : (
        <div className="opciones-persona">
          <p><b>¿Eliminar la cuenta de {persona.nombre}?</b> Se borran {recetas}, sus tableros, compras, historial y videos. No se puede deshacer.</p>
          <button className="ancho fuerte peligro-fuerte" disabled={ocupado} onClick={() => void hacer(async () => { await api(`/personas/${persona.id}`, "DELETE"); eliminada(); })}>Sí, eliminar</button>
          <button className="ancho plano" disabled={ocupado} onClick={() => setConfirmando(false)}>Cancelar</button>
        </div>
      )}
      <p className="error-campo" role="alert">{error}</p>
      </>}
    </Hoja>
  );
}

/** Se muestra una sola vez: después solo se puede restablecer otra. */
function ContrasenaTemporal({ nombre, contrasena, nueva, cerrar }: { nombre: string; contrasena: string; nueva: boolean; cerrar: () => void }) {
  const [copiada, setCopiada] = useState(false);
  return (
    <>
      <div className="clave-temporal">
        <code>{contrasena}</code>
        <button onClick={() => void navigator.clipboard?.writeText(contrasena).then(() => setCopiada(true), () => {})}>{copiada ? "Copiada" : "Copiar"}</button>
      </div>
      <p className="suave centrado">{nueva ? `Dásela a ${nombre}: la cambia la primera vez que entra. Su biblioteca parte vacía.`
        : `${nombre} tendrá que cambiarla al entrar. Ya cerramos sus sesiones abiertas.`}</p>
      <button className="fuerte ancho" onClick={cerrar}>Listo</button>
    </>
  );
}
