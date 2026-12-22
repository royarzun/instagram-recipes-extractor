import { DatabaseSync } from "node:sqlite";
import type { Cocinada, DatosCocinada, VezCocinada } from "../comun/cocinadas.ts";
import { cambiarCompra, comprar, type CambioCompra, type Compra, type RecetaEnLista } from "../comun/compras.ts";
import { nombreFoto, portadaDe } from "../comun/foto.ts";
import { fuenteDe, NOMBRE_RED, sitioDe } from "../comun/fuentes.ts";
import { firmaDe, type Nutricion } from "../comun/nutricion.ts";
import { Receta, type Calidad, type CambioEvaluacion, type Evaluacion, type Post, type RecetaGuardada, type Resumen } from "../comun/receta.ts";
import type { TableroPropio } from "../comun/tableros.ts";

type Fila = Record<string, any>;
/** Para que buscar «tiktok», «youtube» o el sitio encuentre lo que vino de ahí. */
const redBuscable = (url: string | null) => {
  const f = fuenteDe(url);
  return !f ? "" : f.red === "otro" ? sitioDe(f.url) : NOMBRE_RED[f.red];
};
/** La foto de la receta: el momento elegido del video o, si no hay, la del post. */
const miniaturaDe = (codigo: string, delPost: string | null, d: Receta) => {
  const portada = portadaDe(d);
  return delPost ? `/archivos/${codigo}/${portada ? nombreFoto(portada) : delPost}` : null;
};
const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export class NombreRepetido extends Error {
  constructor() { super("Ya tienes un tablero con ese nombre."); }
}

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
      CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS evaluaciones (
        receta INTEGER UNIQUE REFERENCES recetas(id) ON DELETE SET NULL, modelo TEXT, cocinable INTEGER, clips TEXT NOT NULL DEFAULT '{}',
        actualizado TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE IF NOT EXISTS tableros (
        id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL UNIQUE COLLATE NOCASE, creado TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE IF NOT EXISTS tablero_posts (
        tablero INTEGER NOT NULL REFERENCES tableros(id) ON DELETE CASCADE, post TEXT NOT NULL REFERENCES posts(codigo) ON DELETE CASCADE,
        agregado TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (tablero, post));
      CREATE INDEX IF NOT EXISTS tablero_posts_post ON tablero_posts(post);
      -- «post» y «titulo» no son referencias a propósito: lo cocinado se conserva aunque se borre el post.
      CREATE TABLE IF NOT EXISTS cocinadas (
        id INTEGER PRIMARY KEY AUTOINCREMENT, receta INTEGER REFERENCES recetas(id) ON DELETE SET NULL, post TEXT NOT NULL, titulo TEXT NOT NULL,
        fecha TEXT NOT NULL, porciones REAL, nota TEXT, creado TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE INDEX IF NOT EXISTS cocinadas_receta ON cocinadas(receta);
      CREATE INDEX IF NOT EXISTS cocinadas_post ON cocinadas(post);
      -- «lista» es el lugar que ocupa en la lista de compra, o NULL si no está.
      CREATE TABLE IF NOT EXISTS compras (
        receta INTEGER PRIMARY KEY REFERENCES recetas(id) ON DELETE CASCADE, lista INTEGER, porciones REAL, marcas TEXT NOT NULL DEFAULT '{}',
        actualizado TEXT NOT NULL DEFAULT (datetime('now')));`);
    // Bibliotecas creadas antes de registrar el modelo.
    if (!this.#db.prepare("SELECT 1 FROM pragma_table_info('recetas') WHERE name = 'modelo'").get()) this.#db.exec("ALTER TABLE recetas ADD COLUMN modelo TEXT");
    if (!this.#db.prepare("SELECT 1 FROM pragma_table_info('recetas') WHERE name = 'nutricion'").get()) this.#db.exec("ALTER TABLE recetas ADD COLUMN nutricion TEXT");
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

  /** Lo cocinado se conserva, con el último título que tuvo la receta. */
  borrarPost(codigo: string) {
    this.#enTransaccion(() => { this.#anotarTitulos(codigo); this.#db.prepare("DELETE FROM posts WHERE codigo = ?").run(codigo); });
  }

  #enTransaccion(f: () => void) {
    this.#db.exec("BEGIN IMMEDIATE");
    try { f(); this.#db.exec("COMMIT"); } catch (e) { this.#db.exec("ROLLBACK"); throw e; }
  }

  tieneEdiciones(codigo: string): boolean {
    return !!this.#db.prepare("SELECT 1 FROM recetas WHERE post = ? AND editada IS NOT NULL").get(codigo);
  }

  /** Reemplaza las recetas de un post. Se niega si alguna tiene cambios hechos a mano. */
  guardarRecetas(codigo: string, recetas: Receta[], modelo: string | null = null) {
    this.#enTransaccion(() => {
      if (this.tieneEdiciones(codigo)) throw new Error("Este post tiene recetas editadas a mano y no se reprocesa.");
      this.#anotarTitulos(codigo);
      const antes = (this.#db.prepare("SELECT id, json_extract(original, '$.titulo') titulo FROM recetas WHERE post = ? ORDER BY id").all(codigo) as Fila[]);
      const veces = this.#db.prepare("SELECT id, receta, titulo FROM cocinadas WHERE post = ?").all(codigo) as Fila[];
      const compras = this.#db.prepare("SELECT c.* FROM compras c JOIN recetas r ON r.id = c.receta WHERE r.post = ?").all(codigo) as Fila[];
      this.#db.prepare("DELETE FROM recetas WHERE post = ?").run(codigo);
      const s = this.#db.prepare("INSERT INTO recetas (post, original, modelo) VALUES (?, ?, ?)");
      const nuevas = recetas.map((r) => ({ id: s.run(codigo, JSON.stringify(r), modelo).lastInsertRowid, titulo: r.titulo }));
      const mover = this.#db.prepare("UPDATE cocinadas SET receta = ? WHERE id = ?");
      for (const v of veces) { const d = this.#destino(v.receta, v.titulo, antes, nuevas); if (d) mover.run(d, v.id); }
      const copiar = this.#db.prepare("INSERT INTO compras (receta, lista, porciones, marcas, actualizado) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING");
      for (const c of compras) { const d = this.#destino(c.receta, antes.find((r) => r.id === c.receta)!.titulo, antes, nuevas); if (d) copiar.run(d, c.lista, c.porciones, c.marcas, c.actualizado); }
    });
  }

  /** Copia en lo cocinado el título que hoy tienen las recetas del post, para no perderlo cuando se borren. */
  #anotarTitulos(codigo: string) {
    this.#db.prepare(`UPDATE cocinadas SET titulo = (SELECT json_extract(coalesce(r.editada, r.original), '$.titulo') FROM recetas r WHERE r.id = receta)
      WHERE receta IN (SELECT id FROM recetas WHERE post = ?)`).run(codigo);
  }

  /**
   * Al volver a generar, las recetas cambian de `id`. Lo cocinado y lo comprado pasan a la receta del mismo título; si la IA le cambió
   * el nombre, a la que quedó en su lugar. Si no se sabe cuál es, queda sin receta: es mejor que sumarlo a otra.
   */
  #destino(receta: number | null, titulo: string, antes: Fila[], nuevas: { id: number | bigint; titulo: string }[]): number | bigint | undefined {
    const clave = (t: string) => sinTildes(t).trim();
    const conocidos = new Set(antes.map((r) => clave(r.titulo)));
    const enSuLugar = antes.length === nuevas.length ? nuevas[antes.findIndex((r) => r.id === receta)] : undefined;
    return (nuevas.find((r) => clave(r.titulo) === clave(titulo)) ?? (enSuLugar && !conocidos.has(clave(enSuLugar.titulo)) ? enSuLugar : undefined))?.id;
  }

  receta(id: number): RecetaGuardada | null {
    const f = this.#db.prepare("SELECT * FROM recetas WHERE id = ?").get(id) as Fila | undefined;
    if (!f) return null;
    const datos: Receta = JSON.parse(f.editada ?? f.original);
    const { firma, ...nutricion } = JSON.parse(f.nutricion ?? "{}") as Nutricion & { firma?: string };
    return { id: f.id, editada: f.editada != null, datos, post: this.post(f.post)!, modelo: f.modelo, evaluacion: this.#evaluacion(f.id),
      tableros: this.#tablerosDe(f.post), cocinadas: this.#cocinadasDe(f.id), nutricion: firma === firmaDe(datos.ingredientes) ? nutricion : null, compra: this.#compra(f.id) };
  }

  /** `calculada` es la receta con que se hizo el cálculo: si mientras tanto la editaron, no se muestra. */
  guardarNutricion(id: number, calculada: Receta, n: Nutricion) {
    this.#db.prepare("UPDATE recetas SET nutricion = ? WHERE id = ?").run(JSON.stringify({ firma: firmaDe(calculada.ingredientes), ...n }), id);
  }

  idsDe(codigo: string): number[] { return (this.#db.prepare("SELECT id FROM recetas WHERE post = ? ORDER BY id").all(codigo) as Fila[]).map((f) => f.id); }

  #cocinadasDe(receta: number): Cocinada[] {
    return this.#db.prepare("SELECT id, fecha, porciones, nota FROM cocinadas WHERE receta = ? ORDER BY fecha DESC, id DESC").all(receta) as unknown as Cocinada[];
  }

  /** Todo lo cocinado, de lo más nuevo a lo más antiguo, también lo que ya no tiene receta. */
  cocinadas(): VezCocinada[] {
    return (this.#db.prepare(`SELECT c.*, coalesce(r.editada, r.original) datos, p.codigo, p.miniatura FROM cocinadas c
      LEFT JOIN recetas r ON r.id = c.receta LEFT JOIN posts p ON p.codigo = r.post ORDER BY c.fecha DESC, c.id DESC`).all() as Fila[]).map((f) => {
      const d: Receta | null = f.datos && JSON.parse(f.datos);
      return { id: f.id, fecha: f.fecha, porciones: f.porciones, nota: f.nota, receta: f.receta, titulo: d?.titulo ?? f.titulo, miniatura: d && miniaturaDe(f.codigo, f.miniatura, d) };
    });
  }

  #compra(receta: number): Compra {
    const f = this.#db.prepare("SELECT lista, porciones, marcas FROM compras WHERE receta = ?").get(receta) as Fila | undefined;
    return { enLista: !!f?.lista, porciones: f?.porciones ?? null, marcas: f ? JSON.parse(f.marcas) : {} };
  }
  #guardarCompra(receta: number, c: Compra) {
    this.#db.prepare(`INSERT INTO compras (receta, lista, porciones, marcas) VALUES (?, iif(?, (SELECT coalesce(max(lista), 0) + 1 FROM compras), NULL), ?, ?) ON CONFLICT (receta) DO UPDATE
      SET lista = iif(excluded.lista IS NULL, NULL, coalesce(lista, excluded.lista)), porciones = excluded.porciones, marcas = excluded.marcas, actualizado = datetime('now')`)
      .run(receta, Number(c.enLista), c.porciones, JSON.stringify(c.marcas));
  }
  cambiarCompra(receta: number, cambio: CambioCompra) { this.#guardarCompra(receta, cambiarCompra(this.#compra(receta), cambio)); }

  /** Las recetas de la lista de compra, en el orden en que se sumaron. */
  compras(): RecetaEnLista[] {
    return (this.#db.prepare(`SELECT r.id, coalesce(r.editada, r.original) datos, p.codigo, p.miniatura FROM compras c
      JOIN recetas r ON r.id = c.receta JOIN posts p ON p.codigo = r.post WHERE c.lista IS NOT NULL ORDER BY c.lista`).all() as Fila[]).map((f) => {
      const d: Receta = JSON.parse(f.datos);
      return { id: f.id, titulo: d.titulo, miniatura: miniaturaDe(f.codigo, f.miniatura, d), base: d.porciones.valor, ingredientes: d.ingredientes, compra: this.#compra(f.id) };
    });
  }
  comprar(clave: string, comprado: boolean) {
    const antes = this.compras();
    this.#enTransaccion(() => comprar(antes, clave, comprado).forEach((r, n) => { if (r !== antes[n]) this.#guardarCompra(r.id, r.compra); }));
  }
  /** Lo marcado no se pierde: cada receta sigue sabiendo qué tiene. */
  vaciarCompras() { this.#enTransaccion(() => { for (const r of this.compras()) this.cambiarCompra(r.id, { enLista: false }); }); }

  /**
   * Anota que se cocinó. Devuelve false si la receta no existe. Al cocinarla se gastó lo que había, así que sus marcas se borran y sale
   * de la lista; salvo que la fecha sea anterior a las marcas, porque entonces son para la próxima vez. El día de margen es por la zona horaria.
   */
  marcarCocinada(receta: number, c: DatosCocinada): boolean {
    this.#db.prepare("DELETE FROM compras WHERE receta = ? AND ? >= date(actualizado, '-1 day')").run(receta, c.fecha);
    return this.#db.prepare(`INSERT INTO cocinadas (receta, post, titulo, fecha, porciones, nota)
      SELECT id, post, json_extract(coalesce(editada, original), '$.titulo'), ?, ?, ? FROM recetas WHERE id = ?`).run(c.fecha, c.porciones, c.nota, receta).changes === 1;
  }

  /** Devuelven false si esa vez no existe o es de otra receta. */
  corregirCocinada(receta: number, id: number, c: DatosCocinada): boolean {
    return this.#db.prepare("UPDATE cocinadas SET fecha = ?, porciones = ?, nota = ? WHERE id = ? AND receta = ?").run(c.fecha, c.porciones, c.nota, id, receta).changes === 1;
  }
  borrarCocinada(receta: number, id: number): boolean {
    return this.#db.prepare("DELETE FROM cocinadas WHERE id = ? AND receta = ?").run(id, receta).changes === 1;
  }

  #evaluacion(id: number): Evaluacion {
    const f = this.#db.prepare("SELECT cocinable, clips FROM evaluaciones WHERE receta = ?").get(id) as Fila | undefined;
    return { cocinable: f?.cocinable == null ? null : !!f.cocinable, clips: f ? JSON.parse(f.clips) : {} };
  }

  /** Guarda lo que el usuario marcó. Un clip solo se puede marcar en un paso que tenga clip. */
  evaluar(id: number, cambio: CambioEvaluacion) {
    const r = this.receta(id);
    if (!r) throw new Error("Esa receta no existe.");
    const e = r.evaluacion;
    if (cambio.cocinable !== undefined) e.cocinable = cambio.cocinable;
    for (const [n, v] of Object.entries(cambio.clips ?? {})) {
      const i = Number(n);
      if (v === null) delete e.clips[i];
      else if (r.datos.pasos[i]?.clip) e.clips[i] = v;
      else throw new RangeError(`El paso ${i + 1} no tiene clip.`);
    }
    if (e.cocinable === null && !Object.keys(e.clips).length) this.#db.prepare("DELETE FROM evaluaciones WHERE receta = ?").run(id);
    else this.#db.prepare(`INSERT INTO evaluaciones (receta, modelo, cocinable, clips) VALUES (?, ?, ?, ?) ON CONFLICT (receta) DO UPDATE
      SET cocinable = excluded.cocinable, clips = excluded.clips, actualizado = datetime('now')`)
      .run(id, r.modelo, e.cocinable === null ? null : Number(e.cocinable), JSON.stringify(e.clips));
  }

  /** Totales por modelo, con lo medido en recetas que ya se reprocesaron o borraron. */
  calidad(): Calidad[] {
    const porModelo = new Map<string | null, Calidad>();
    for (const f of this.#db.prepare("SELECT modelo, cocinable, clips FROM evaluaciones ORDER BY rowid").all() as Fila[]) {
      const c = porModelo.get(f.modelo) ?? { modelo: f.modelo, recetas: { evaluadas: 0, buenas: 0 }, clips: { evaluados: 0, buenos: 0 } };
      porModelo.set(f.modelo, c);
      if (f.cocinable != null) { c.recetas.evaluadas++; c.recetas.buenas += f.cocinable; }
      for (const v of Object.values(JSON.parse(f.clips) as Record<string, boolean>)) { c.clips.evaluados++; c.clips.buenos += Number(v); }
    }
    return [...porModelo.values()];
  }

  borrarCalidad() { this.#db.exec("DELETE FROM evaluaciones"); }

  recetasDe(codigo: string): Receta[] {
    return (this.#db.prepare("SELECT coalesce(editada, original) datos FROM recetas WHERE post = ?").all(codigo) as Fila[]).map((f) => JSON.parse(f.datos));
  }

  editarReceta(id: number, datos: Receta): boolean {
    return this.#db.prepare("UPDATE recetas SET editada = ? WHERE id = ?").run(JSON.stringify(Receta.parse(datos)), id).changes === 1;
  }

  restaurarReceta(id: number): boolean { return this.#db.prepare("UPDATE recetas SET editada = NULL WHERE id = ?").run(id).changes === 1; }

  resumenes(): Resumen[] {
    return (this.#db.prepare(`SELECT r.id, coalesce(r.editada, r.original) datos, p.autor, p.url, p.miniatura, p.codigo, p.creado,
      (SELECT json_group_array(tablero) FROM tablero_posts WHERE post = p.codigo) tableros,
      (SELECT max(fecha) FROM cocinadas WHERE receta = r.id) cocinada FROM recetas r
      JOIN posts p ON p.codigo = r.post ORDER BY p.orden DESC, r.id`).all() as Fila[]).map((f) => {
      const d: Receta = JSON.parse(f.datos);
      return {
        id: f.id, codigo: f.codigo, titulo: d.titulo, clase: d.clase, tipo_plato: d.tipo_plato, ingrediente_principal: d.ingrediente_principal, dieta: d.dieta,
        minutos: d.minutos.valor, autor: f.autor, miniatura: miniaturaDe(f.codigo, f.miniatura, d),
        busqueda: sinTildes([d.titulo, d.tipo_plato, d.ingrediente_principal, ...d.dieta, f.autor ?? "", redBuscable(f.url), ...d.ingredientes.map((i) => i.nombre)].join(" ")),
        tableros: JSON.parse(f.tableros), creado: f.creado, cocinada: f.cocinada,
      };
    });
  }

  tableros(): TableroPropio[] {
    return this.#db.prepare("SELECT id, nombre, creado FROM tableros ORDER BY id DESC").all() as unknown as TableroPropio[];
  }

  /** Compara en JS: el NOCASE de SQLite no pliega tildes (Á/á). */
  #nombreLibre(nombre: string, salvo = 0) {
    const clave = nombre.toLowerCase();
    if (this.tableros().some((t) => t.id !== salvo && t.nombre.toLowerCase() === clave)) throw new NombreRepetido();
  }

  crearTablero(nombre: string): TableroPropio {
    this.#nombreLibre(nombre);
    return this.#db.prepare("INSERT INTO tableros (nombre) VALUES (?) RETURNING id, nombre, creado").get(nombre) as unknown as TableroPropio;
  }

  /** Devuelve false si el tablero no existe. */
  renombrarTablero(id: number, nombre: string): boolean {
    this.#nombreLibre(nombre, id);
    return this.#db.prepare("UPDATE tableros SET nombre = ? WHERE id = ?").run(nombre, id).changes === 1;
  }

  /** Las recetas no se tocan: solo se van del tablero. */
  borrarTablero(id: number): boolean { return this.#db.prepare("DELETE FROM tableros WHERE id = ?").run(id).changes === 1; }

  existenTableros(ids: number[]): boolean {
    const unicos = [...new Set(ids)];
    if (!unicos.length) return true;
    const f = this.#db.prepare(`SELECT count(*) n FROM tableros WHERE id IN (${unicos.map(() => "?").join(",")})`).get(...unicos) as Fila;
    return f.n === unicos.length;
  }

  #tablerosDe(codigo: string): number[] {
    return (this.#db.prepare("SELECT tablero FROM tablero_posts WHERE post = ? ORDER BY tablero").all(codigo) as Fila[]).map((f) => f.tablero);
  }

  /** Deja el post exactamente en estos tableros. */
  ponerTableros(codigo: string, ids: number[]) {
    if (!this.existenTableros(ids)) throw new RangeError("Ese tablero ya no existe.");
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      this.#db.prepare("DELETE FROM tablero_posts WHERE post = ?").run(codigo);
      const s = this.#db.prepare("INSERT INTO tablero_posts (tablero, post) VALUES (?, ?)");
      for (const id of new Set(ids)) s.run(id, codigo);
      this.#db.exec("COMMIT");
    } catch (e) { this.#db.exec("ROLLBACK"); throw e; }
  }

  /** Suma estos posts a estos tableros, sin quitarlos de otros. */
  agregarATableros(codigos: string[], ids: number[]) {
    const s = this.#db.prepare("INSERT INTO tablero_posts (tablero, post) VALUES (?, ?) ON CONFLICT DO NOTHING");
    for (const codigo of codigos) for (const id of new Set(ids)) s.run(id, codigo);
  }

  ajuste(clave: string): string | null { return (this.#db.prepare("SELECT valor FROM ajustes WHERE clave = ?").get(clave) as Fila | undefined)?.valor ?? null; }
  guardarAjuste(clave: string, valor: string) {
    this.#db.prepare("INSERT INTO ajustes VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor").run(clave, valor);
  }
}
