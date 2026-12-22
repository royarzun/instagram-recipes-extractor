import { createContext, useContext, useState, type FormEvent } from "react";
import type { Persona, Sesion } from "../comun/cuentas.ts";
import { api, mensajeDe, olvidarTodo } from "./api.ts";
import { Icono } from "./piezas.tsx";

/** Quién entró. En una instalación sin cuentas no hay nadie: Ajustes no muestra la cuenta ni las personas. */
export const SesionActual = createContext<{ sesion: Sesion; cambiar: (s: Sesion) => void } | null>(null);
export function useSesion() { return useContext(SesionActual)!; }

/** Cierra la sesión y borra lo guardado de esta persona, para que quien entre después no lo vea. */
export async function salir(cambiar: (s: Sesion) => void) {
  await api("/sesion", "DELETE").catch(() => {});
  await olvidarTodo();
  cambiar({ modo: "cuentas", persona: null });
}

function Logo() {
  return <span className="logo" aria-hidden="true"><Icono de="recetas" /></span>;
}

const RASGOS = [
  ["Fichas claras", "Ingredientes por grupo, porciones que se ajustan y nutrición."],
  ["Modo cocina", "Un paso a la vez, con su clip y temporizadores."],
  ["Lista de compras", "Junta lo que te falta de varias recetas."],
] as const;

/** Lo primero que ve quien no ha entrado, en cualquier ruta. La ruta se conserva: al entrar se llega a ella. */
export function Landing({ entrar }: { entrar: () => void }) {
  return (
    <main className="landing">
      <header className="barra-landing"><span className="marca-app"><Logo />Tus recetas</span><button className="fuerte" onClick={entrar}>Entrar</button></header>
      <div className="portada-landing" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => <img key={n} src={`/portada/${n}.jpg`} alt="" />)}
      </div>
      <div className="texto-landing">
        <h1>Tus recetas de Instagram, TikTok y YouTube, listas para cocinar.</h1>
        <p className="suave">Pega el link de un post de cocina y recibe una ficha ordenada, con un clip del video en cada paso.</p>
        <ul className="rasgos">{RASGOS.map(([t, d]) => <li key={t}><b>{t}</b><span className="suave">{d}</span></li>)}</ul>
        <button className="fuerte ancho" onClick={entrar}>Iniciar sesión</button>
        <p className="suave centrado">Las cuentas las crea quien administra esta app.</p>
      </div>
    </main>
  );
}

export function Ingresar({ volver, listo }: { volver: () => void; listo: (p: Persona) => void }) {
  const [usuario, setUsuario] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    try {
      const p = await api<Persona>("/sesion", "POST", { usuario, contrasena });
      await olvidarTodo();
      listo(p);
    } catch (err) { setError(mensajeDe(err)); setContrasena(""); setOcupado(false); }
  };
  return (
    <main className="acceso">
      <button className="redondo plano" aria-label="Volver" onClick={volver}><Icono de="volver" /></button>
      <form onSubmit={(e) => void enviar(e)}>
        <Logo />
        <h1>Tus recetas</h1>
        <p className="suave">Entra con tu usuario para ver tu biblioteca.</p>
        <label htmlFor="usuario">Usuario</label>
        <input id="usuario" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required autoFocus
          value={usuario} onChange={(e) => { setUsuario(e.target.value); setError(null); }} />
        <label htmlFor="contrasena">Contraseña</label>
        <input id="contrasena" name="password" type="password" autoComplete="current-password" required placeholder="Tu contraseña"
          value={contrasena} onChange={(e) => { setContrasena(e.target.value); setError(null); }} aria-invalid={!!error} aria-describedby="error-ingreso" />
        <p id="error-ingreso" className="error-campo" role="alert">{error}</p>
        <button className="fuerte ancho" disabled={ocupado}>Entrar</button>
        <p className="suave centrado">¿Olvidaste tu contraseña? Pídele a quien administra la app que la restablezca.</p>
      </form>
    </main>
  );
}

/** Los dos campos de una contraseña nueva. Devuelve el error si no sirven. */
export function revisarNueva(nueva: string, repetida: string) {
  if (nueva.length < 8) return "La contraseña necesita al menos 8 caracteres.";
  if (nueva !== repetida) return "Las dos contraseñas no son iguales.";
  return null;
}

export function CamposNueva({ nueva, repetida, cambiar, error, ayuda }: { nueva: string; repetida: string; cambiar: (nueva: string, repetida: string) => void; error: string | null; ayuda: string }) {
  return (
    <>
      <label htmlFor="nueva">Nueva contraseña</label>
      <input id="nueva" type="password" autoComplete="new-password" minLength={8} required value={nueva} onChange={(e) => cambiar(e.target.value, repetida)} aria-describedby="ayuda-nueva" />
      <label htmlFor="repetida">Repítela</label>
      <input id="repetida" type="password" autoComplete="new-password" required placeholder="La misma de arriba" value={repetida} onChange={(e) => cambiar(nueva, e.target.value)}
        aria-invalid={!!error} aria-describedby="ayuda-nueva error-nueva" />
      <p id="ayuda-nueva" className="suave">{ayuda}</p>
      <p id="error-nueva" className="error-campo" role="alert">{error}</p>
    </>
  );
}

/** Quien entró con una contraseña temporal elige una propia antes de ver nada. */
export function CrearContrasena({ persona, listo }: { persona: Persona; listo: (p: Persona) => void }) {
  const { cambiar } = useSesion();
  const [nueva, setNueva] = useState("");
  const [repetida, setRepetida] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const malo = revisarNueva(nueva, repetida);
    if (malo) return setError(malo);
    setOcupado(true);
    try { listo(await api<Persona>("/sesion/contrasena", "PUT", { nueva })); } catch (err) { setError(mensajeDe(err)); setOcupado(false); }
  };
  return (
    <main className="acceso">
      <button className="plano" onClick={() => void salir(cambiar)}>Salir</button>
      <form onSubmit={(e) => void enviar(e)}>
        <Logo />
        <h1>Crea tu contraseña</h1>
        <p className="suave">{persona.nombre}, entraste con una contraseña temporal. Elige una propia para seguir.</p>
        <CamposNueva nueva={nueva} repetida={repetida} error={error} ayuda="Al menos 8 caracteres."
          cambiar={(n, r) => { setNueva(n); setRepetida(r); setError(null); }} />
        <button className="fuerte ancho" disabled={ocupado}>Guardar y entrar</button>
      </form>
    </main>
  );
}
