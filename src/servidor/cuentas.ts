import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { Persona } from "../comun/cuentas.ts";

type Fila = Record<string, any>;

/** Cuánto dura una sesión sin usarla. Se renueva, como mucho una vez al día, cada vez que se usa. */
export const DIAS_SESION = 30;
const INTENTOS = 5, ESPERA_MS = 60_000;

/** El primer mensaje no dice cuál de los dos está mal: así no se puede averiguar qué usuarios existen. */
export class IngresoFallido extends Error {
  readonly bloqueado: boolean;
  constructor(bloqueado: boolean) {
    super(bloqueado ? "Demasiados intentos. Espera un minuto y vuelve a probar." : "Usuario o contraseña incorrectos.");
    this.bloqueado = bloqueado;
  }
}
export class UsuarioRepetido extends Error {
  constructor(usuario: string) { super(`Ya existe alguien con el usuario «${usuario}».`); }
}

export function cifrar(contrasena: string): string {
  const sal = randomBytes(16);
  return `scrypt:${sal.toString("base64")}:${scryptSync(contrasena, sal, 64).toString("base64")}`;
}
export function coincide(contrasena: string, guardada: string): boolean {
  const [tipo, sal, hash] = guardada.split(":");
  if (tipo !== "scrypt" || !sal || !hash) return false;
  const esperado = Buffer.from(hash, "base64");
  return timingSafeEqual(scryptSync(contrasena, Buffer.from(sal, "base64"), esperado.length), esperado);
}

const PALABRAS = ["tomate", "albahaca", "comino", "pimienta", "nuez", "limon", "canela", "oregano", "laurel", "cebolla", "ajo", "perejil",
  "cilantro", "menta", "paprika", "romero", "tomillo", "vainilla", "mango", "palta", "quinoa", "arroz", "lenteja", "garbanzo", "zapallo",
  "choclo", "pepino", "rabano", "apio", "jengibre", "curry", "azafran", "aceituna", "almendra", "avena", "miel", "cacao", "frutilla", "durazno", "pera"];
/** Fácil de dictar o copiar: dos palabras y un número, como «tomate-canela-427». */
export const contrasenaTemporal = () => `${PALABRAS[randomInt(PALABRAS.length)]}-${PALABRAS[randomInt(PALABRAS.length)]}-${randomInt(100, 1000)}`;

/** Para comparar contra algo cuando el usuario no existe. */
const RELLENO = cifrar(randomBytes(12).toString("hex"));
const huella = (token: string) => createHash("sha256").update(token).digest("hex");
const nombreDe = (usuario: string) => usuario.charAt(0).toUpperCase() + usuario.slice(1);

/** Las personas que pueden entrar y sus sesiones abiertas. La sesión se guarda solo como huella: con la base no se puede entrar. */
export class Cuentas {
  #db: DatabaseSync;
  #fallas = new Map<string, { veces: number; hasta: number }>();
  #ahora: () => number;

  constructor(archivo: string, ahora = Date.now) {
    this.#ahora = ahora;
    this.#db = new DatabaseSync(archivo);
    this.#db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS personas (
        id INTEGER PRIMARY KEY AUTOINCREMENT, usuario TEXT NOT NULL UNIQUE, nombre TEXT NOT NULL, contrasena TEXT NOT NULL,
        admin INTEGER NOT NULL DEFAULT 0, temporal INTEGER NOT NULL DEFAULT 1, creado TEXT NOT NULL DEFAULT (datetime('now')), ingreso TEXT);
      CREATE TABLE IF NOT EXISTS sesiones (
        huella TEXT PRIMARY KEY, persona INTEGER NOT NULL REFERENCES personas(id) ON DELETE CASCADE, vence INTEGER NOT NULL, renovada INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS sesiones_persona ON sesiones(persona);`);
  }

  cerrar() { this.#db.close(); }

  #persona(f: Fila): Persona { return { id: f.id, usuario: f.usuario, nombre: f.nombre, admin: !!f.admin, temporal: !!f.temporal }; }

  persona(id: number): Persona | null {
    const f = this.#db.prepare("SELECT * FROM personas WHERE id = ?").get(id);
    return f ? this.#persona(f) : null;
  }

  /** El admin primero, después el resto por orden de creación. */
  personas(): (Persona & { creado: string; ingreso: string | null })[] {
    return (this.#db.prepare("SELECT * FROM personas ORDER BY admin DESC, id").all() as Fila[]).map((f) => ({ ...this.#persona(f), creado: f.creado, ingreso: f.ingreso }));
  }

  hayPersonas(): boolean { return !!this.#db.prepare("SELECT 1 FROM personas WHERE admin = 0").get(); }

  /**
   * Deja el admin como dice el .env: lo crea, le cambia el usuario o la contraseña. Si la contraseña cambió, se cierran sus sesiones.
   * Devuelve qué cambió, para avisarlo en la consola.
   */
  sincronizarAdmin(usuario: string, contrasena: string): "creado" | "actualizado" | "igual" {
    const actual = this.#db.prepare("SELECT * FROM personas WHERE admin = 1").get() as Fila | undefined;
    const otro = this.#db.prepare("SELECT 1 FROM personas WHERE usuario = ? AND admin = 0").get(usuario);
    if (otro) throw new Error(`Ya hay una persona con el usuario «${usuario}». Elige otro en RECETAS_ADMIN_USUARIO.`);
    if (!actual) {
      this.#db.prepare("INSERT INTO personas (usuario, nombre, contrasena, admin, temporal) VALUES (?, ?, ?, 1, 0)").run(usuario, nombreDe(usuario), cifrar(contrasena));
      return "creado";
    }
    let cambio = false;
    if (actual.usuario !== usuario) {
      this.#db.prepare("UPDATE personas SET usuario = ?, nombre = ? WHERE id = ?").run(usuario, nombreDe(usuario), actual.id);
      cambio = true;
    }
    if (!coincide(contrasena, actual.contrasena)) {
      this.#db.prepare("UPDATE personas SET contrasena = ? WHERE id = ?").run(cifrar(contrasena), actual.id);
      this.#db.prepare("DELETE FROM sesiones WHERE persona = ?").run(actual.id);
      cambio = true;
    }
    return cambio ? "actualizado" : "igual";
  }

  /** Devuelve la persona y la contraseña temporal, que se muestra una sola vez. */
  crearPersona(nombre: string, usuario: string): { persona: Persona; contrasena: string } {
    if (this.#db.prepare("SELECT 1 FROM personas WHERE usuario = ?").get(usuario)) throw new UsuarioRepetido(usuario);
    const contrasena = contrasenaTemporal();
    const f = this.#db.prepare("INSERT INTO personas (usuario, nombre, contrasena) VALUES (?, ?, ?) RETURNING *").get(usuario, nombre, cifrar(contrasena)) as Fila;
    return { persona: this.#persona(f), contrasena };
  }

  /** Le da una contraseña temporal nueva y cierra todas sus sesiones. No sirve para el admin: la suya está en el .env. */
  restablecer(id: number): string | null {
    const contrasena = contrasenaTemporal();
    if (!this.#db.prepare("UPDATE personas SET contrasena = ?, temporal = 1 WHERE id = ? AND admin = 0").run(cifrar(contrasena), id).changes) return null;
    this.#db.prepare("DELETE FROM sesiones WHERE persona = ?").run(id);
    return contrasena;
  }

  /** Con sus sesiones. El admin no se puede borrar. */
  borrarPersona(id: number): boolean { return this.#db.prepare("DELETE FROM personas WHERE id = ? AND admin = 0").run(id).changes === 1; }

  /** Cambia la contraseña y cierra las demás sesiones de esa persona; la que hizo el cambio sigue abierta. */
  cambiarContrasena(id: number, nueva: string, salvo: string) {
    this.#db.prepare("UPDATE personas SET contrasena = ?, temporal = 0 WHERE id = ?").run(cifrar(nueva), id);
    this.#db.prepare("DELETE FROM sesiones WHERE persona = ? AND huella <> ?").run(id, huella(salvo));
  }

  confirmar(id: number, contrasena: string): boolean {
    const f = this.#db.prepare("SELECT contrasena FROM personas WHERE id = ?").get(id) as Fila | undefined;
    return !!f && coincide(contrasena, f.contrasena);
  }

  /** Devuelve el token de la sesión nueva. Tras 5 fallas seguidas con un usuario, hay que esperar un minuto. */
  entrar(usuario: string, contrasena: string): { token: string; persona: Persona } {
    const ahora = this.#ahora(), falla = this.#fallas.get(usuario);
    if (falla && falla.hasta > ahora) throw new IngresoFallido(true);
    const f = this.#db.prepare("SELECT * FROM personas WHERE usuario = ?").get(usuario) as Fila | undefined;
    // Sin usuario se calcula igual, para tardar lo mismo y no delatar si existe.
    const bien = coincide(contrasena, f?.contrasena ?? RELLENO) && !!f;
    if (!bien) {
      const veces = (falla?.veces ?? 0) + 1;
      this.#fallas.set(usuario, veces >= INTENTOS ? { veces: 0, hasta: ahora + ESPERA_MS } : { veces, hasta: 0 });
      throw new IngresoFallido(false);
    }
    this.#fallas.delete(usuario);
    const token = randomBytes(32).toString("base64url");
    this.#db.prepare("INSERT INTO sesiones (huella, persona, vence, renovada) VALUES (?, ?, ?, ?)").run(huella(token), f.id, ahora + DIAS_SESION * 86_400_000, ahora);
    this.#db.prepare("UPDATE personas SET ingreso = datetime('now') WHERE id = ?").run(f.id);
    return { token, persona: this.#persona(f) };
  }

  /** La persona de esa sesión, o null si no existe o venció. */
  sesion(token: string | undefined): Persona | null {
    if (!token) return null;
    const ahora = this.#ahora();
    const f = this.#db.prepare("SELECT p.*, s.huella, s.vence, s.renovada FROM sesiones s JOIN personas p ON p.id = s.persona WHERE s.huella = ?").get(huella(token)) as Fila | undefined;
    if (!f) return null;
    if (f.vence <= ahora) { this.#db.prepare("DELETE FROM sesiones WHERE huella = ?").run(f.huella); return null; }
    if (ahora - f.renovada > 86_400_000) this.#db.prepare("UPDATE sesiones SET vence = ?, renovada = ? WHERE huella = ?").run(ahora + DIAS_SESION * 86_400_000, ahora, f.huella);
    return this.#persona(f);
  }

  salir(token: string) { this.#db.prepare("DELETE FROM sesiones WHERE huella = ?").run(huella(token)); }
}
