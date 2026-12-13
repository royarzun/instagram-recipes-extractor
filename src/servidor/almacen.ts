import { DatabaseSync } from "node:sqlite";
import { nombreFoto, portadaDe } from "../comun/foto.ts";
import { Receta, type Post, type RecetaGuardada, type Resumen } from "../comun/receta.ts";

type Fila = Record<string, any>;
const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export class Almacen {
  #db: DatabaseSync;

  constructor(archivo: string) {
    this.#db = new DatabaseSync(archivo);
    this.#db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS posts (
        codigo TEXT PRIMARY KEY, url TEXT, autor TEXT, texto TEXT, transcripcion TEXT, videos TEXT NOT NULL DEFAULT '[]', miniatura TEXT,
        con_video INTEGER NOT NULL, estado TEXT NOT NULL DEFAULT 'pendiente', mensaje TEXT, orden INTEGER NOT NULL,
        creado TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE IF NOT EXISTS recetas (
        id INTEGER PRIMARY KEY AUTOINCREMENT, post TEXT NOT NULL REFERENCES posts(codigo) ON DELETE CASCADE,
        original TEXT NOT NULL, editada TEXT, creado TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE INDEX IF NOT EXISTS recetas_post ON recetas(post);
      CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);`);
    // Si el servidor se apagó a medio proceso, se retoma.
    this.#db.exec("UPDATE posts SET estado = 'pendiente' WHERE estado = 'procesando'");
  }

  cerrar() { this.#db.close(); }

  #post(f: Fila): Post {
    return { codigo: f.codigo, url: f.url, autor: f.autor, texto: f.texto, transcripcion: f.transcripcion, videos: JSON.parse(f.videos),
      miniatura: f.miniatura, con_video: !!f.con_video, estado: f.estado, mensaje: f.mensaje };
  }

  /** Devuelve false si el post ya estaba. */
  agregarPost(p: { codigo: string; url: string | null; conVideo: boolean; texto?: string; videos?: string[] }): boolean {
    return this.#db.prepare(`INSERT INTO posts (codigo, url, con_video, texto, videos, orden)
      VALUES (?, ?, ?, ?, ?, (SELECT coalesce(max(orden), 0) + 1 FROM posts)) ON CONFLICT DO NOTHING`)
      .run(p.codigo, p.url, p.conVideo ? 1 : 0, p.texto ?? null, JSON.stringify(p.videos ?? [])).changes === 1;
  }

  post(codigo: string): Post | null {
    const f = this.#db.prepare("SELECT * FROM posts WHERE codigo = ?").get(codigo);
    return f ? this.#post(f) : null;
  }

  posts(): Post[] { return this.#db.prepare("SELECT * FROM posts ORDER BY orden DESC").all().map((f) => this.#post(f)); }

  cambiarPost(codigo: string, c: Partial<Omit<Post, "codigo">>) {
    const campos = Object.entries(c).filter(([, v]) => v !== undefined);
    if (!campos.length) return;
    const valores = campos.map(([, v]) => (typeof v === "boolean" ? Number(v) : Array.isArray(v) ? JSON.stringify(v) : v)) as (string | number | null)[];
    this.#db.prepare(`UPDATE posts SET ${campos.map(([k]) => `${k} = ?`).join(", ")} WHERE codigo = ?`).run(...valores, codigo);
  }

  siguientePendiente(): Post | null {
    const f = this.#db.prepare("SELECT * FROM posts WHERE estado = 'pendiente' ORDER BY orden LIMIT 1").get();
    return f ? this.#post(f) : null;
  }

  borrarPost(codigo: string) { this.#db.prepare("DELETE FROM posts WHERE codigo = ?").run(codigo); }

  tieneEdiciones(codigo: string): boolean {
    return !!this.#db.prepare("SELECT 1 FROM recetas WHERE post = ? AND editada IS NOT NULL").get(codigo);
  }

  /** Reemplaza las recetas de un post. Se niega si alguna tiene cambios hechos a mano. */
  guardarRecetas(codigo: string, recetas: Receta[]) {
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      if (this.tieneEdiciones(codigo)) throw new Error("Este post tiene recetas editadas a mano y no se reprocesa.");
      this.#db.prepare("DELETE FROM recetas WHERE post = ?").run(codigo);
      const s = this.#db.prepare("INSERT INTO recetas (post, original) VALUES (?, ?)");
      for (const r of recetas) s.run(codigo, JSON.stringify(r));
      this.#db.exec("COMMIT");
    } catch (e) { this.#db.exec("ROLLBACK"); throw e; }
  }

  receta(id: number): RecetaGuardada | null {
    const f = this.#db.prepare("SELECT * FROM recetas WHERE id = ?").get(id) as Fila | undefined;
    return f ? { id: f.id, editada: f.editada != null, datos: JSON.parse(f.editada ?? f.original), post: this.post(f.post)! } : null;
  }

  recetasDe(codigo: string): Receta[] {
    return (this.#db.prepare("SELECT coalesce(editada, original) datos FROM recetas WHERE post = ?").all(codigo) as Fila[]).map((f) => JSON.parse(f.datos));
  }

  editarReceta(id: number, datos: Receta): boolean {
    return this.#db.prepare("UPDATE recetas SET editada = ? WHERE id = ?").run(JSON.stringify(Receta.parse(datos)), id).changes === 1;
  }

  restaurarReceta(id: number): boolean { return this.#db.prepare("UPDATE recetas SET editada = NULL WHERE id = ?").run(id).changes === 1; }

  resumenes(): Resumen[] {
    return (this.#db.prepare(`SELECT r.id, coalesce(r.editada, r.original) datos, p.autor, p.miniatura, p.codigo FROM recetas r
      JOIN posts p ON p.codigo = r.post ORDER BY p.orden DESC, r.id`).all() as Fila[]).map((f) => {
      const d: Receta = JSON.parse(f.datos);
      const portada = portadaDe(d);
      return {
        id: f.id, codigo: f.codigo, titulo: d.titulo, clase: d.clase, tipo_plato: d.tipo_plato, ingrediente_principal: d.ingrediente_principal, dieta: d.dieta,
        minutos: d.minutos.valor, autor: f.autor, miniatura: f.miniatura ? `/archivos/${f.codigo}/${portada ? nombreFoto(portada) : f.miniatura}` : null,
        busqueda: sinTildes([d.titulo, d.tipo_plato, d.ingrediente_principal, ...d.dieta, f.autor ?? "", ...d.ingredientes.map((i) => i.nombre)].join(" ")),
      };
    });
  }

  ajuste(clave: string): string | null { return (this.#db.prepare("SELECT valor FROM ajustes WHERE clave = ?").get(clave) as Fila | undefined)?.valor ?? null; }
  guardarAjuste(clave: string, valor: string) {
    this.#db.prepare("INSERT INTO ajustes VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor").run(clave, valor);
  }
}
