# Tableros y estilo Pinterest: plan de implementación

> **Para agentes:** SUB-SKILL REQUERIDA: usa superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`) para llevar el avance.

**Objetivo:** organizar las recetas en tableros (propios y automáticos) y dar a la app un estilo tipo Pinterest, con un mosaico de alturas variadas. El modo cocina no cambia.

**Arquitectura:**
- Los tableros propios viven en SQLite (`tableros` y `tablero_posts`) y guardan posts, no recetas, porque reprocesar cambia los `id` de las recetas.
- Los tableros automáticos y el reparto del mosaico son funciones puras en `src/comun/`, que se prueban con `node --test`.
- La interfaz es React sin librerías nuevas. El mosaico usa una grilla CSS con ubicaciones explícitas calculadas en JS.

**Tecnologías:** Node 24 (TypeScript sin compilar, con `node --test`), Hono, `node:sqlite`, zod, React 19 y Vite.

**Diseño aprobado:** `docs/superpowers/specs/2026-12-13-tableros-estilo-pinterest-design.md`

## Restricciones globales

- Node ≥ 24. En esta máquina el Node por defecto es 22: antes de cualquier comando `npm` o `node`, ejecuta `export PATH="$HOME/.nvm/versions/node/v24.14.1/bin:$PATH"`.
- No se agregan dependencias nuevas.
- Todo el texto visible va en español de Chile, tuteando, con frases cortas. El código usa nombres en español, igual que el resto del proyecto.
- Nombre de tablero: se recorta, no puede quedar vacío y tiene un máximo de **40** caracteres. Es único sin distinguir mayúsculas.
- Un nombre repetido responde **409** con el mensaje exacto «Ya tienes un tablero con ese nombre.».
- «Recién agregadas» abarca los últimos **14 días**, contados desde `posts.creado`. «Listas en 20 min» incluye las recetas con `minutos <= 20`.
- Formatos del mosaico (ancho/alto): `[1, 4/5, 3/4, 2/3]`. Columnas: `max(2, floor(ancho / 200))`. Filas de **8 px**.
- `Cocina.tsx` no se modifica.
- Las pruebas se corren con `npm test` (todas) o `node --test pruebas/<archivo>.test.ts` (una).
- Cada tarea termina en un commit en la rama `tableros-estilo-pinterest`. Los mensajes de commit van en español y terminan con:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/comun/receta.ts` | Agrega `tableros` y `creado` a `Resumen`, y `tableros` a `RecetaGuardada` |
| `src/comun/tableros.ts` (nuevo) | Tipos `TableroPropio` y `TableroVista`, `tablerosDe()`, `enInicio()` y `fechaDe()` |
| `src/comun/mosaico.ts` (nuevo) | `formatoDe()`, `columnasPara()`, `acomodar()` y sus constantes |
| `src/servidor/almacen.ts` | Tablas nuevas y métodos de tableros |
| `src/servidor/rutas.ts` | Rutas `/api/tableros` y `/api/posts/:codigo/tableros`, y `tableros` en `POST /api/posts` y `POST /api/posts/manual` |
| `src/web/estilo.css` | Se reescribe completo con el estilo nuevo |
| `src/web/piezas.tsx` | Íconos nuevos: `compartir` y `mas` |
| `src/web/main.tsx` | Rutas `#/tablero/…`, contenedor `.app` y scroll recordado por ruta |
| `src/web/Biblioteca.tsx` → `src/web/Inicio.tsx` | Buscador, fila de tableros y mosaico |
| `src/web/Mosaico.tsx` (nuevo) | Grilla del mosaico |
| `src/web/FilaTableros.tsx` (nuevo) | Fila deslizable de tableros y `enlaceTablero()` |
| `src/web/GuardarEn.tsx` (nuevo) | `Hoja`, `CrearTablero`, `RenombrarTablero` y `GuardarEn` |
| `src/web/Tablero.tsx` (nuevo) | Pantalla de un tablero |
| `src/web/Ficha.tsx` | Fila de acciones, «Guardar», línea de tableros y «Cocinar» fijo |
| `src/web/Agregar.tsx` | Chips «Guardar en (opcional)» |
| `scripts/sembrar-prueba.ts` (nuevo) | Crea una biblioteca de prueba con fotos, para revisar la interfaz |
| `pruebas/servidor.test.ts`, `pruebas/comun.test.ts` | Pruebas nuevas |

---

### Tarea 1: Tableros en el almacén

**Archivos:**
- Modificar: `src/comun/receta.ts:91-97`
- Crear: `src/comun/tableros.ts` (solo el tipo `TableroPropio` por ahora; la tarea 3 agrega el resto)
- Modificar: `src/servidor/almacen.ts`
- Pruebas: `pruebas/servidor.test.ts`

**Interfaces:**
- Produce en `src/comun/tableros.ts`: `export interface TableroPropio { id: number; nombre: string; creado: string }`
- Produce en `Resumen`: `tableros: number[]; creado: string`. En `RecetaGuardada`: `tableros: number[]`
- Produce en `src/servidor/almacen.ts`:
  - `export class NombreRepetido extends Error`
  - `tableros(): TableroPropio[]`
  - `crearTablero(nombre: string): TableroPropio`, que lanza `NombreRepetido`
  - `renombrarTablero(id: number, nombre: string): boolean`, que lanza `NombreRepetido` y devuelve `false` si el tablero no existe
  - `borrarTablero(id: number): boolean`
  - `existenTableros(ids: number[]): boolean`
  - `ponerTableros(codigo: string, ids: number[]): void`, que lanza `RangeError` si algún id no existe
  - `agregarATableros(codigos: string[], ids: number[]): void`

- [ ] **Paso 1: Escribir las pruebas que fallan**

Agrega al final de `pruebas/servidor.test.ts`:

```ts
test("tableros: crear, renombrar y borrar, sin repetir nombres", () => {
  const a = new Almacen(":memory:");
  const cenas = a.crearTablero("Cenas rápidas");
  const fiesta = a.crearTablero("Fiesta");
  assert.deepEqual(a.tableros().map((t) => t.nombre), ["Fiesta", "Cenas rápidas"]);
  assert.throws(() => a.crearTablero("cenas RÁPIDAS"), NombreRepetido);
  assert.throws(() => a.renombrarTablero(fiesta.id, "Cenas rápidas"), NombreRepetido);
  assert.equal(a.renombrarTablero(fiesta.id, "Para invitados"), true);
  assert.equal(a.renombrarTablero(999, "Otro"), false);
  assert.equal(a.borrarTablero(cenas.id), true);
  assert.equal(a.borrarTablero(cenas.id), false);
  assert.deepEqual(a.tableros().map((t) => t.nombre), ["Para invitados"]);
  a.cerrar();
});

test("tableros: guardan posts, sobreviven al reprocesar y se van con el post", () => {
  const a = new Almacen(":memory:");
  const t1 = a.crearTablero("Uno"), t2 = a.crearTablero("Dos");
  a.agregarPost({ codigo: AAA, url: null, conVideo: false });
  a.agregarPost({ codigo: BBB, url: null, conVideo: false });
  a.guardarRecetas(AAA, [normalizar(recetaIA(), []), normalizar(recetaIA({ titulo: "Sopa" }), [])]);
  a.guardarRecetas(BBB, [normalizar(recetaIA({ titulo: "Queque" }), [])]);

  a.ponerTableros(AAA, [t1.id, t2.id]);
  const tablerosDe = (titulo: string) => a.resumenes().find((r) => r.titulo === titulo)!.tableros.sort();
  assert.deepEqual(tablerosDe("Tortilla"), [t1.id, t2.id].sort());
  assert.deepEqual(tablerosDe("Sopa"), [t1.id, t2.id].sort(), "las dos recetas del post quedan guardadas");
  assert.deepEqual(tablerosDe("Queque"), []);
  assert.match(a.resumenes()[0]!.creado, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);

  a.ponerTableros(AAA, [t2.id]);
  assert.deepEqual(tablerosDe("Tortilla"), [t2.id]);
  assert.throws(() => a.ponerTableros(AAA, [t1.id, 999]), RangeError);
  assert.deepEqual(tablerosDe("Tortilla"), [t2.id], "si un tablero no existe, no cambia nada");

  a.guardarRecetas(AAA, [normalizar(recetaIA({ titulo: "Tortilla nueva" }), [])]);
  assert.deepEqual(tablerosDe("Tortilla nueva"), [t2.id], "reprocesar no pierde los tableros");
  assert.deepEqual(a.receta(a.resumenes().find((r) => r.titulo === "Tortilla nueva")!.id)!.tableros, [t2.id]);

  a.agregarATableros([AAA, BBB], [t1.id]);
  a.agregarATableros([AAA], [t1.id]);
  assert.deepEqual(tablerosDe("Queque"), [t1.id]);
  assert.deepEqual(tablerosDe("Tortilla nueva"), [t1.id, t2.id].sort());
  assert.equal(a.existenTableros([t1.id, t2.id]), true);
  assert.equal(a.existenTableros([t1.id, 999]), false);

  a.borrarTablero(t1.id);
  assert.equal(a.resumenes().length, 2, "borrar un tablero no borra recetas");
  a.borrarPost(AAA);
  assert.equal(a.resumenes().length, 1);
  a.cerrar();
});
```

Y cambia el import de `Almacen` en la línea 9:

```ts
import { Almacen, NombreRepetido } from "../src/servidor/almacen.ts";
```

- [ ] **Paso 2: Correr las pruebas y confirmar que fallan**

Ejecuta: `node --test pruebas/servidor.test.ts`
Resultado esperado: FALLA con un error de exportación (`NombreRepetido` no existe).

- [ ] **Paso 3: Agregar los tipos**

Crea `src/comun/tableros.ts`:

```ts
/** Un tablero hecho a mano. Los automáticos no se guardan: se calculan con `tablerosDe`. */
export interface TableroPropio { id: number; nombre: string; creado: string }
```

En `src/comun/receta.ts`, reemplaza las líneas de `RecetaGuardada` y `Resumen`:

```ts
export interface RecetaGuardada { id: number; editada: boolean; datos: Receta; post: Post; modelo: string | null; evaluacion: Evaluacion; tableros: number[] }

/** Versión corta para la biblioteca. */
export interface Resumen {
  id: number; codigo: string; titulo: string; clase: Receta["clase"]; tipo_plato: string; ingrediente_principal: string;
  dieta: string[]; minutos: number | null; miniatura: string | null; autor: string | null; busqueda: string;
  /** Tableros propios donde está su post. */
  tableros: number[];
  /** Cuándo se agregó el post, en UTC ("2026-12-13 15:04:05"). */
  creado: string;
}
```

- [ ] **Paso 4: Implementar en el almacén**

En `src/servidor/almacen.ts`:

1. Agrega el import junto a los demás:

```ts
import type { TableroPropio } from "../comun/tableros.ts";
```

2. Agrega la clase de error antes de `export class Almacen`:

```ts
export class NombreRepetido extends Error {
  constructor() { super("Ya tienes un tablero con ese nombre."); }
}
```

3. Dentro del `exec` del constructor, después de la tabla `evaluaciones`, agrega:

```sql
      CREATE TABLE IF NOT EXISTS tableros (
        id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL UNIQUE COLLATE NOCASE, creado TEXT NOT NULL DEFAULT (datetime('now')));
      CREATE TABLE IF NOT EXISTS tablero_posts (
        tablero INTEGER NOT NULL REFERENCES tableros(id) ON DELETE CASCADE, post TEXT NOT NULL REFERENCES posts(codigo) ON DELETE CASCADE,
        agregado TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (tablero, post));
```

(El cierre `` `); `` sigue después de estas líneas.)

4. En `receta(id)`, agrega `tableros` al objeto devuelto:

```ts
    return f ? { id: f.id, editada: f.editada != null, datos: JSON.parse(f.editada ?? f.original), post: this.post(f.post)!, modelo: f.modelo,
      evaluacion: this.#evaluacion(f.id), tableros: this.#tablerosDe(f.post) } : null;
```

5. En `resumenes()`, cambia la consulta y agrega los dos campos:

```ts
  resumenes(): Resumen[] {
    return (this.#db.prepare(`SELECT r.id, coalesce(r.editada, r.original) datos, p.autor, p.miniatura, p.codigo, p.creado,
      (SELECT json_group_array(tablero) FROM tablero_posts WHERE post = p.codigo) tableros FROM recetas r
      JOIN posts p ON p.codigo = r.post ORDER BY p.orden DESC, r.id`).all() as Fila[]).map((f) => {
      const d: Receta = JSON.parse(f.datos);
      const portada = portadaDe(d);
      return {
        id: f.id, codigo: f.codigo, titulo: d.titulo, clase: d.clase, tipo_plato: d.tipo_plato, ingrediente_principal: d.ingrediente_principal, dieta: d.dieta,
        minutos: d.minutos.valor, autor: f.autor, miniatura: f.miniatura ? `/archivos/${f.codigo}/${portada ? nombreFoto(portada) : f.miniatura}` : null,
        busqueda: sinTildes([d.titulo, d.tipo_plato, d.ingrediente_principal, ...d.dieta, f.autor ?? "", ...d.ingredientes.map((i) => i.nombre)].join(" ")),
        tableros: JSON.parse(f.tableros), creado: f.creado,
      };
    });
  }
```

6. Agrega estos métodos antes de `ajuste(clave)`:

```ts
  tableros(): TableroPropio[] {
    return this.#db.prepare("SELECT id, nombre, creado FROM tableros ORDER BY id DESC").all() as unknown as TableroPropio[];
  }

  #nombreLibre(nombre: string, salvo = 0) {
    if (this.#db.prepare("SELECT 1 FROM tableros WHERE nombre = ? AND id != ?").get(nombre, salvo)) throw new NombreRepetido();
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
```

- [ ] **Paso 5: Correr las pruebas y confirmar que pasan**

Ejecuta: `node --test pruebas/servidor.test.ts`
Resultado esperado: PASA, con las pruebas anteriores también en verde.

Ejecuta: `npm run tipos`
Resultado esperado: termina sin errores. Si aparecen errores en `src/web/*` porque faltan `tableros` o `creado` en datos armados a mano, corrígelos en ese mismo lugar.

- [ ] **Paso 6: Commit**

```bash
git add src/comun/receta.ts src/comun/tableros.ts src/servidor/almacen.ts pruebas/servidor.test.ts
git commit -m "Tableros en el almacén: guardan posts y sobreviven al reprocesar

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 2: API de tableros

**Archivos:**
- Modificar: `src/servidor/rutas.ts`
- Pruebas: `pruebas/servidor.test.ts`

**Interfaces:**
- Consume de la tarea 1: los métodos de tableros de `Almacen` y `NombreRepetido`
- Produce:
  - `GET /api/tableros` → `TableroPropio[]`
  - `POST /api/tableros {nombre}` → `TableroPropio`
  - `PUT /api/tableros/:id {nombre}` → `{ok: true}`
  - `DELETE /api/tableros/:id` → `{ok: true}`
  - `PUT /api/posts/:codigo/tableros {tableros: number[]}` → `{ok: true}`
  - `POST /api/posts {enlaces, conVideo, tableros?}`
  - `POST /api/posts/manual` acepta campos repetidos `tableros` en el FormData

- [ ] **Paso 1: Escribir las pruebas que fallan**

Agrega al final de `pruebas/servidor.test.ts`:

```ts
test("API de tableros: validar, crear, renombrar, borrar y guardar posts", async () => {
  const { almacen, pedir } = montar(proveedorFalso({ recetas: [recetaIA()] }).proveedor);
  const crear = (nombre: unknown) => pedir("/api/tableros", "POST", { nombre });

  assert.equal((await crear("   ")).status, 400);
  assert.equal((await crear("x".repeat(41))).status, 400);
  const r = await crear("  Cenas rápidas ");
  assert.equal(r.status, 200);
  const cenas = await r.json();
  assert.equal(cenas.nombre, "Cenas rápidas");
  const repetido = await crear("CENAS RÁPIDAS");
  assert.equal(repetido.status, 409);
  assert.equal((await repetido.json()).error, "Ya tienes un tablero con ese nombre.");
  assert.deepEqual((await (await pedir("/api/tableros")).json()).map((t: { nombre: string }) => t.nombre), ["Cenas rápidas"]);

  assert.equal((await pedir(`/api/tableros/${cenas.id}`, "PUT", { nombre: "Rápidas" })).status, 200);
  assert.equal((await pedir("/api/tableros/999", "PUT", { nombre: "Otro" })).status, 404);

  almacen.agregarPost({ codigo: AAA, url: null, conVideo: false });
  almacen.guardarRecetas(AAA, [normalizar(recetaIA(), [])]);
  assert.equal((await pedir(`/api/posts/${AAA}/tableros`, "PUT", { tableros: [cenas.id, 999] })).status, 400);
  assert.equal((await pedir(`/api/posts/${AAA}/tableros`, "PUT", { tableros: [cenas.id] })).status, 200);
  assert.equal((await pedir(`/api/posts/ZZZZZ/tableros`, "PUT", { tableros: [] })).status, 404);
  const [resumen] = await (await pedir("/api/recetas")).json();
  assert.deepEqual(resumen.tableros, [cenas.id]);
  assert.equal(typeof resumen.creado, "string");
  assert.deepEqual((await (await pedir(`/api/recetas/${resumen.id}`)).json()).tableros, [cenas.id]);

  assert.equal((await pedir(`/api/tableros/${cenas.id}`, "DELETE")).status, 200);
  assert.equal((await pedir(`/api/tableros/${cenas.id}`, "DELETE")).status, 404);
  assert.equal((await (await pedir("/api/recetas")).json()).length, 1);
});

test("al agregar enlaces se pueden elegir tableros, también para posts repetidos", async () => {
  const { almacen, pedir } = montar(proveedorFalso({ recetas: [recetaIA()] }).proveedor, { leerPost: () => new Promise(() => {}) });
  const t = almacen.crearTablero("Fiesta");
  almacen.agregarPost({ codigo: BBB, url: null, conVideo: false });
  const enlaces = `https://www.instagram.com/p/${AAA}/ https://www.instagram.com/p/${BBB}/`;

  assert.equal((await pedir("/api/posts", "POST", { enlaces, conVideo: false, tableros: [999] })).status, 400);
  assert.equal(almacen.post(AAA), null, "si un tablero no existe, no se agrega nada");
  const r = await (await pedir("/api/posts", "POST", { enlaces, conVideo: false, tableros: [t.id] })).json();
  assert.deepEqual(r, { nuevos: 1, repetidos: 1 });
  almacen.guardarRecetas(AAA, [normalizar(recetaIA(), [])]);
  almacen.guardarRecetas(BBB, [normalizar(recetaIA({ titulo: "Sopa" }), [])]);
  assert.deepEqual(almacen.resumenes().map((x) => x.tableros), [[t.id], [t.id]]);
});

test("la subida a mano también acepta tableros", async () => {
  const { almacen, app } = montar(proveedorFalso({ recetas: [recetaIA()] }).proveedor, { leerPost: () => new Promise(() => {}) });
  const t = almacen.crearTablero("Fiesta");
  const enviar = (ids: string[]) => {
    const f = new FormData();
    f.set("texto", "Tortilla: 2 huevos");
    for (const id of ids) f.append("tableros", id);
    return app.request("http://localhost/api/posts/manual", { method: "POST", headers: { host: "localhost" }, body: f });
  };
  assert.equal((await enviar(["999"])).status, 400);
  assert.equal((await enviar([String(t.id)])).status, 200);
  const codigo = almacen.posts()[0]!.codigo;
  almacen.guardarRecetas(codigo, [normalizar(recetaIA(), [])]);
  assert.deepEqual(almacen.resumenes()[0]!.tableros, [t.id]);
});
```

- [ ] **Paso 2: Correr las pruebas y confirmar que fallan**

Ejecuta: `node --test pruebas/servidor.test.ts`
Resultado esperado: FALLA. `/api/tableros` responde con el `index.html` o 404 en vez de JSON, y los posts no quedan en tableros.

- [ ] **Paso 3: Implementar las rutas**

En `src/servidor/rutas.ts`:

1. Cambia el import del almacén:

```ts
import { NombreRepetido, type Almacen } from "./almacen.ts";
```

2. Después de la función `receta` (antes de `app.get("/api/recetas", …)`), agrega:

```ts
  const nombreTablero = async (c: { req: { json(): Promise<unknown> } }) => {
    const nombre = z.object({ nombre: z.string() }).parse(await c.req.json()).nombre.trim();
    if (!nombre) throw falla(400, "Ponle un nombre al tablero.");
    if (nombre.length > 40) throw falla(400, "El nombre puede tener hasta 40 letras.");
    return nombre;
  };
  const sinRepetir = <T,>(f: () => T): T => {
    try { return f(); } catch (e) { if (e instanceof NombreRepetido) throw falla(409, e.message); throw e; }
  };
  const tablerosValidos = (ids: number[]) => {
    if (!ids.every(Number.isSafeInteger) || !almacen.existenTableros(ids)) throw falla(400, "Ese tablero ya no existe.");
    return ids;
  };

  app.get("/api/tableros", (c) => c.json(almacen.tableros()));
  app.post("/api/tableros", async (c) => { const nombre = await nombreTablero(c); return c.json(sinRepetir(() => almacen.crearTablero(nombre))); });
  app.put("/api/tableros/:id", async (c) => {
    const nombre = await nombreTablero(c);
    if (!sinRepetir(() => almacen.renombrarTablero(Number(c.req.param("id")), nombre))) throw falla(404, "Ese tablero no existe.");
    return c.json({ ok: true });
  });
  app.delete("/api/tableros/:id", (c) => {
    if (!almacen.borrarTablero(Number(c.req.param("id")))) throw falla(404, "Ese tablero no existe.");
    return c.json({ ok: true });
  });
  app.put("/api/posts/:codigo/tableros", async (c) => {
    const x = codigo(c);
    const { tableros } = z.object({ tableros: z.array(z.number()) }).parse(await c.req.json());
    almacen.ponerTableros(x, tablerosValidos(tableros));
    return c.json({ ok: true });
  });
```

3. Reemplaza el manejador de `app.post("/api/posts", …)` por:

```ts
  app.post("/api/posts", async (c) => {
    const { enlaces, conVideo, tableros } = z.object({ enlaces: z.string().max(200_000), conVideo: z.boolean(), tableros: z.array(z.number()).default([]) }).parse(await c.req.json());
    const codigos = codigosEn(enlaces);
    if (!codigos.length) throw falla(400, "No encontré ningún enlace de Instagram. Debe verse como instagram.com/p/… o instagram.com/reel/…");
    tablerosValidos(tableros);
    const nuevos = codigos.filter((x) => almacen.agregarPost({ codigo: x, url: urlDe(x), conVideo }));
    almacen.agregarATableros(codigos, tableros);
    void cola.avisar();
    return c.json({ nuevos: nuevos.length, repetidos: codigos.length - nuevos.length });
  });
```

4. En `app.post("/api/posts/manual", …)`:

- Justo después de `const deInstagram = codigosEn(enlace)[0];`, agrega:

```ts
    const tableros = tablerosValidos(f.getAll("tableros").map(Number));
```

- Justo antes de `void cola.avisar();` en ese mismo manejador, agrega:

```ts
    almacen.agregarATableros([id], tableros);
```

- [ ] **Paso 4: Correr las pruebas y confirmar que pasan**

Ejecuta: `npm test`
Resultado esperado: PASAN todas.

Ejecuta: `npm run tipos`
Resultado esperado: termina sin errores.

- [ ] **Paso 5: Commit**

```bash
git add src/servidor/rutas.ts pruebas/servidor.test.ts
git commit -m "API de tableros, y tableros al agregar posts

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 3: Tableros automáticos

**Archivos:**
- Modificar: `src/comun/tableros.ts`
- Pruebas: `pruebas/comun.test.ts`

**Interfaces:**
- Consume de la tarea 1: `Resumen` con `tableros` y `creado`, y `TableroPropio`
- Produce en `src/comun/tableros.ts`:
  - `export interface TableroVista { clave: string; nombre: string; automatico: boolean; recetas: Resumen[]; portada: string | null }`
  - `export function tablerosDe(recetas: Resumen[], propios: TableroPropio[], ahora?: Date): TableroVista[]`
  - `export const enInicio: (recetas: Resumen[]) => Resumen[]`
  - `export const fechaDe: (creado: string) => Date`
  - Claves: `String(id)` para los propios, y `auto:recientes`, `auto:rapidas`, `auto:tipo:<tipo_plato>`, `auto:sin-tablero` y `auto:revisar` para los automáticos

- [ ] **Paso 1: Escribir las pruebas que fallan**

Agrega a `pruebas/comun.test.ts` estos imports junto a los demás:

```ts
import type { Resumen } from "../src/comun/receta.ts";
import { enInicio, tablerosDe } from "../src/comun/tableros.ts";
```

Y estas pruebas al final:

```ts
const resumen = (id: number, mas: Partial<Resumen> = {}): Resumen => ({
  id, codigo: `C${id}`, titulo: `Receta ${id}`, clase: "receta", tipo_plato: "plato principal", ingrediente_principal: "pollo", dieta: [],
  minutos: 30, miniatura: `/archivos/C${id}/01.jpg`, autor: null, busqueda: "", tableros: [], creado: "2026-01-01 12:00:00", ...mas,
});
const AHORA = new Date("2026-12-13T12:00:00Z");

test("tableros automáticos: cada regla, y vacíos fuera", () => {
  const recetas = [
    resumen(1, { tipo_plato: "postre", minutos: 15, creado: "2026-12-10 08:00:00" }),
    resumen(2, { tipo_plato: "postre", minutos: 20 }),
    resumen(3, { minutos: null, clase: "incompleta" }),
    resumen(4, { clase: "no_receta", tipo_plato: "otro", minutos: 5, creado: "2026-12-12 08:00:00" }),
    resumen(5, { creado: "2026-11-29 11:59:00" }),
  ];
  const t = tablerosDe(recetas, [], AHORA);
  const ids = (clave: string) => t.find((x) => x.clave === clave)?.recetas.map((r) => r.id);
  assert.deepEqual(t.map((x) => x.clave), ["auto:recientes", "auto:rapidas", "auto:tipo:plato principal", "auto:tipo:postre", "auto:revisar"]);
  assert.deepEqual(ids("auto:recientes"), [1], "14 días exactos; las que no son receta no cuentan");
  assert.deepEqual(ids("auto:rapidas"), [1, 2]);
  assert.deepEqual(ids("auto:tipo:postre"), [1, 2]);
  assert.equal(t.find((x) => x.clave === "auto:tipo:postre")!.nombre, "Postre");
  assert.equal(ids("auto:tipo:otro"), undefined, "un tipo que solo tiene no-recetas no aparece");
  assert.deepEqual(ids("auto:revisar"), [3, 4]);
  assert.equal(t.find((x) => x.clave === "auto:sin-tablero"), undefined, "sin tableros propios no hay «Sin tablero»");
  assert.ok(t.every((x) => x.automatico));
});

test("tableros propios: van primero, aunque estén vacíos, y activan «Sin tablero»", () => {
  const recetas = [resumen(1, { tableros: [7], miniatura: null }), resumen(2, { tableros: [7] }), resumen(3)];
  const t = tablerosDe(recetas, [{ id: 8, nombre: "Vacío", creado: "" }, { id: 7, nombre: "Fiesta", creado: "" }], AHORA);
  assert.deepEqual(t.slice(0, 2).map((x) => [x.clave, x.nombre, x.automatico]), [["8", "Vacío", false], ["7", "Fiesta", false]]);
  assert.deepEqual(t[1]!.recetas.map((r) => r.id), [1, 2]);
  assert.equal(t[1]!.portada, "/archivos/C2/01.jpg", "la portada es la receta más reciente que tiene foto");
  assert.equal(t[0]!.portada, null);
  assert.deepEqual(t.find((x) => x.clave === "auto:sin-tablero")!.recetas.map((r) => r.id), [3]);
});

test("el inicio deja fuera lo que no es receta", () => {
  assert.deepEqual(enInicio([resumen(1), resumen(2, { clase: "no_receta" }), resumen(3, { clase: "incompleta" })]).map((r) => r.id), [1, 3]);
});
```

- [ ] **Paso 2: Correr las pruebas y confirmar que fallan**

Ejecuta: `node --test pruebas/comun.test.ts`
Resultado esperado: FALLA porque `tablerosDe` no está exportado.

- [ ] **Paso 3: Implementar**

Reemplaza todo `src/comun/tableros.ts` por:

```ts
import type { Resumen } from "./receta.ts";

/** Un tablero hecho a mano. Los automáticos no se guardan: se calculan con `tablerosDe`. */
export interface TableroPropio { id: number; nombre: string; creado: string }

export interface TableroVista {
  /** `String(id)` en los propios; `auto:…` en los automáticos. */
  clave: string;
  nombre: string;
  automatico: boolean;
  recetas: Resumen[];
  portada: string | null;
}

const DIAS_RECIENTES = 14;
const MINUTOS_RAPIDAS = 20;

/** SQLite guarda "2026-12-13 15:04:05" en UTC. */
export const fechaDe = (creado: string) => new Date(creado.replace(" ", "T") + "Z");

/** Lo que no es receta solo se ve en «Para revisar». */
export const enInicio = (recetas: Resumen[]) => recetas.filter((r) => r.clase !== "no_receta");

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function vista(clave: string, nombre: string, automatico: boolean, recetas: Resumen[]): TableroVista {
  return { clave, nombre, automatico, recetas, portada: recetas.find((r) => r.miniatura)?.miniatura ?? null };
}

/**
 * Los propios primero, aunque estén vacíos, y después los automáticos que tengan algo.
 * `recetas` llega de la más nueva a la más antigua, y ese orden se conserva en cada tablero.
 */
export function tablerosDe(recetas: Resumen[], propios: TableroPropio[], ahora = new Date()): TableroVista[] {
  const cocina = enInicio(recetas);
  const limite = ahora.getTime() - DIAS_RECIENTES * 86_400_000;
  const tipos = [...new Set(cocina.map((r) => r.tipo_plato.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  const automaticos = [
    vista("auto:recientes", "Recién agregadas", true, cocina.filter((r) => fechaDe(r.creado).getTime() >= limite)),
    vista("auto:rapidas", `Listas en ${MINUTOS_RAPIDAS} min`, true, cocina.filter((r) => r.minutos != null && r.minutos <= MINUTOS_RAPIDAS)),
    ...tipos.map((t) => vista(`auto:tipo:${t}`, mayuscula(t), true, cocina.filter((r) => r.tipo_plato.trim() === t))),
    ...(propios.length ? [vista("auto:sin-tablero", "Sin tablero", true, cocina.filter((r) => !r.tableros.length))] : []),
    vista("auto:revisar", "Para revisar", true, recetas.filter((r) => r.clase !== "receta")),
  ].filter((t) => t.recetas.length);
  return [...propios.map((p) => vista(String(p.id), p.nombre, false, recetas.filter((r) => r.tableros.includes(p.id)))), ...automaticos];
}
```

- [ ] **Paso 4: Correr las pruebas y confirmar que pasan**

Ejecuta: `node --test pruebas/comun.test.ts`
Resultado esperado: PASA.

- [ ] **Paso 5: Commit**

```bash
git add src/comun/tableros.ts pruebas/comun.test.ts
git commit -m "Tableros automáticos: recientes, rápidas, por tipo, sin tablero y para revisar

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 4: Reparto del mosaico

**Archivos:**
- Crear: `src/comun/mosaico.ts`
- Pruebas: `pruebas/comun.test.ts`

**Interfaces:**
- Produce en `src/comun/mosaico.ts`:
  - `export const FORMATOS: readonly number[]`
  - `export const FILA = 8, ESPACIO = 12, TITULO = 44, ANCHO_MINIMO = 200`
  - `export function formatoDe(codigo: string): number`
  - `export function columnasPara(ancho: number): number`
  - `export interface Ubicacion { columna: number; fila: number; filas: number }` (columna y fila parten en 1, como en CSS grid)
  - `export function acomodar(formatos: number[], ancho: number, opciones?: { espacio?: number; titulo?: number }): { columnas: number; ubicaciones: Ubicacion[] }`

- [ ] **Paso 1: Escribir las pruebas que fallan**

Agrega a `pruebas/comun.test.ts` este import:

```ts
import { acomodar, columnasPara, formatoDe, FORMATOS } from "../src/comun/mosaico.ts";
```

Y estas pruebas al final:

```ts
test("cada post tiene siempre el mismo formato, y aparecen todos", () => {
  assert.equal(formatoDe("Inventado01"), formatoDe("Inventado01"));
  const vistos = new Set(Array.from({ length: 200 }, (_, i) => formatoDe(`post${i}`)));
  assert.deepEqual([...vistos].sort(), [...FORMATOS].sort());
});

test("las columnas dependen del ancho, con un mínimo de dos", () => {
  assert.deepEqual([150, 390, 599, 600, 1000, 1280].map(columnasPara), [2, 2, 2, 3, 5, 6]);
});

test("el mosaico pone cada tarjeta en la columna más corta, con empate a la izquierda", () => {
  // 412 px y 12 de espacio: dos columnas de 200. Cuadrada: (200 + 44 + 12) / 8 = 32 filas. 2/3: (300 + 56) / 8 = 44,5 → 45.
  const { columnas, ubicaciones } = acomodar([2 / 3, 1, 1, 1], 412);
  assert.equal(columnas, 2);
  assert.deepEqual(ubicaciones, [
    { columna: 1, fila: 1, filas: 45 },
    { columna: 2, fila: 1, filas: 32 },
    { columna: 2, fila: 33, filas: 32 },
    { columna: 1, fila: 46, filas: 32 },
  ]);
  assert.deepEqual(acomodar([1, 1], 412).ubicaciones.map((u) => u.columna), [1, 2]);
  assert.equal(acomodar([1], 412, { titulo: 64 }).ubicaciones[0]!.filas, 35, "un título más alto pide más filas");
});
```

- [ ] **Paso 2: Correr las pruebas y confirmar que fallan**

Ejecuta: `node --test pruebas/comun.test.ts`
Resultado esperado: FALLA porque el módulo `mosaico.ts` no existe.

- [ ] **Paso 3: Implementar**

Crea `src/comun/mosaico.ts`:

```ts
/** Ancho dividido por alto. Las portadas de reels son casi todas 9:16; recortarlas así da el aire de Pinterest. */
export const FORMATOS: readonly number[] = [1, 4 / 5, 3 / 4, 2 / 3];
/** Alto de cada fila de la grilla, en px. */
export const FILA = 8;
/** Separación entre columnas y bajo cada tarjeta, en px. */
export const ESPACIO = 12;
/** Espacio para un título de hasta dos líneas, en px. */
export const TITULO = 44;
export const ANCHO_MINIMO = 200;

/** Depende del código del post y no del número de receta, que cambia al reprocesar. */
export function formatoDe(codigo: string): number {
  let h = 0;
  for (const c of codigo) h = (Math.imul(h, 31) + c.codePointAt(0)!) >>> 0;
  return FORMATOS[h % FORMATOS.length]!;
}

export const columnasPara = (ancho: number) => Math.max(2, Math.floor(ancho / ANCHO_MINIMO));

export interface Ubicacion { columna: number; fila: number; filas: number }

/** Reparte las tarjetas en orden, cada una en la columna más corta, sin esperar a que carguen las fotos. */
export function acomodar(formatos: number[], ancho: number, { espacio = ESPACIO, titulo = TITULO } = {}): { columnas: number; ubicaciones: Ubicacion[] } {
  const columnas = columnasPara(ancho);
  const anchoColumna = (ancho - espacio * (columnas - 1)) / columnas;
  const alturas = Array<number>(columnas).fill(0);
  const ubicaciones = formatos.map((f) => {
    const filas = Math.ceil((anchoColumna / f + titulo + espacio) / FILA);
    let c = 0;
    for (let i = 1; i < columnas; i++) if (alturas[i]! < alturas[c]!) c = i;
    const u = { columna: c + 1, fila: alturas[c]! + 1, filas };
    alturas[c]! += filas;
    return u;
  });
  return { columnas, ubicaciones };
}
```

- [ ] **Paso 4: Correr las pruebas y confirmar que pasan**

Ejecuta: `npm test`
Resultado esperado: PASAN todas.

- [ ] **Paso 5: Commit**

```bash
git add src/comun/mosaico.ts pruebas/comun.test.ts
git commit -m "Reparto del mosaico: formato estable por post y columna más corta

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 5: Estilo nuevo, inicio con mosaico y fila de tableros

**Archivos:**
- Reescribir: `src/web/estilo.css`
- Modificar: `src/web/piezas.tsx`
- Modificar: `src/web/main.tsx`
- Borrar: `src/web/Biblioteca.tsx`
- Crear: `src/web/Inicio.tsx`, `src/web/Mosaico.tsx`, `src/web/FilaTableros.tsx`, `src/web/GuardarEn.tsx`
- Crear: `scripts/sembrar-prueba.ts`

**Interfaces:**
- Consume de las tareas 3 y 4: `tablerosDe`, `enInicio`, `TableroPropio`, `TableroVista`, `acomodar`, `formatoDe`, `FORMATOS`, `FILA`, `ESPACIO` y `TITULO`
- Produce (los usan las tareas 6 a 8):
  - `Mosaico({ recetas: Resumen[] | null; conEtiquetas?: boolean })`
  - `enlaceTablero(clave: string): string`
  - `Hoja({ titulo, cerrar, children })`
  - `CrearTablero({ cerrar, creado: (t: TableroPropio) => void })`
  - `RenombrarTablero({ tablero, cerrar, listo })`
  - `GuardarEn({ codigo, marcados, cambiado, cerrar })`
  - Los íconos `compartir` y `mas`
  - Las clases CSS de todas las pantallas nuevas, de modo que las tareas 6 a 8 no tocan el CSS

- [ ] **Paso 1: Crear la biblioteca de prueba**

Crea `scripts/sembrar-prueba.ts`. Sirve para revisar la interfaz con datos y fotos sin gastar un LLM:

```ts
// Uso: RECETAS_DATOS=/ruta/vacía node scripts/sembrar-prueba.ts
// Crea 16 posts con recetas y portadas de colores en proporción de reel (9:16).
import { mkdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { Almacen } from "../src/servidor/almacen.ts";
import { DATOS } from "../src/servidor/config.ts";
import { normalizar } from "../src/servidor/extraer.ts";

const PLATOS: [string, string, number | null, "receta" | "incompleta" | "no_receta", string][] = [
  ["Pollo tikka masala", "plato principal", 25, "receta", "#c8641e"], ["Panqueques de avena", "desayuno", 15, "receta", "#e3c07a"],
  ["Pesto de albahaca", "salsa", 10, "receta", "#6f9a4c"], ["Shakshuka", "plato principal", 30, "receta", "#b8402f"],
  ["Cheesecake vasco con una costra bien tostada", "postre", 60, "receta", "#d9a066"], ["Brownies", "postre", 40, "receta", "#5a3a2a"],
  ["Empanadas de pino", "plato principal", 90, "receta", "#c9933f"], ["Ensalada de quínoa", "ensalada", 20, "receta", "#8fb27e"],
  ["Curry rojo", "plato principal", null, "incompleta", "#a8322a"], ["Sopa de zapallo", "sopa", 35, "receta", "#e08a2c"],
  ["Tiramisú", "postre", 30, "receta", "#8a6248"], ["Hummus", "entrada", 10, "receta", "#d8c49a"],
  ["Lasaña", "plato principal", 80, "receta", "#b5532c"], ["Galletas de avena", "postre", 25, "receta", "#c49a5c"],
  ["Tour por mi cocina", "otro", null, "no_receta", "#777777"], ["Ceviche", "entrada", 20, "receta", "#e7d7a8"],
];

const almacen = new Almacen(path.join(DATOS, "recetas.db"));
for (const [i, [titulo, tipo, minutos, clase, color]] of PLATOS.entries()) {
  const codigo = `Demo${String(i).padStart(4, "0")}xyz`;
  almacen.agregarPost({ codigo, url: null, conVideo: false, texto: titulo });
  const carpeta = path.join(DATOS, "videos", codigo);
  mkdirSync(carpeta, { recursive: true });
  await sharp({ create: { width: 540, height: 960, channels: 3, background: color } }).jpeg().toFile(path.join(carpeta, "01.jpg"));
  almacen.cambiarPost(codigo, { estado: "listo", miniatura: "01.jpg", autor: "cocina.demo" });
  almacen.guardarRecetas(codigo, [normalizar({
    titulo, clase, falta: clase === "incompleta" ? "Faltan las cantidades." : null, porciones: { valor: 4, estimado: false },
    minutos: { valor: minutos, estimado: false }, dificultad: "fácil", tipo_plato: tipo, ingrediente_principal: "varios", dieta: [],
    ingredientes: [{ grupo: null, nombre: "sal", cantidad: 1, unidad: "pizca", nota: null, estimado: false }],
    pasos: [{ texto: "Mezclar todo.", estimado: false, ingredientes: [0], video: null, desde: null, hasta: null }],
  }, [])]);
}
almacen.cerrar();
console.log(`Listo: ${PLATOS.length} posts en ${DATOS}`);
```

Pruébalo:

```bash
export PATH="$HOME/.nvm/versions/node/v24.14.1/bin:$PATH"
export RECETAS_DATOS="$(mktemp -d)/recetas-prueba"
node scripts/sembrar-prueba.ts
```

Resultado esperado: `Listo: 16 posts en …/recetas-prueba`. Si `normalizar` se queja de algún campo, ajusta el objeto según `recetaIA()` en `pruebas/ayuda.ts`, que tiene la forma válida.

- [ ] **Paso 2: Agregar los íconos**

En `src/web/piezas.tsx`, dentro de `TRAZOS` y después de `reloj`, agrega:

```ts
  compartir: "M12 15V4M8 8l4-4 4 4M5 13v6h14v-6",
  mas: "M5 12h.01M12 12h.01M19 12h.01",
```

- [ ] **Paso 3: Reescribir `src/web/estilo.css`**

Reemplaza todo el archivo por este contenido. Las secciones «Cocinar», «Temporizadores» y «Medir la calidad» se conservan casi iguales. El modo cocina mantiene su letra y sus colores gracias a `.cocina { font-family … }` y a las variables `--verde`, `--aji` y `--sobre-aji`.

```css
/* Pinterest puro: blanco, letra del sistema, la comida al frente. El modo cocina conserva su propio estilo. */
:root {
  color-scheme: light dark;
  --fondo: #fff; --carta: #fff; --gris: #efefef; --tinta: #111; --suave: #767676; --linea: #e5e5e5;
  --accion: #111; --sobre-accion: #fff; --tomate: #c0291b;
  --verde: #0f3d2a; --sobre-verde: #eef6ea; --aji: #ffcb2e; --sobre-aji: #1d1a05;
  --curva: 16px;
}
@media (prefers-color-scheme: dark) {
  :root { --fondo: #111; --carta: #1c1c1c; --gris: #262626; --tinta: #f2f2f2; --suave: #a3a3a3; --linea: #2e2e2e; --accion: #f2f2f2; --sobre-accion: #111; --tomate: #ff8f75; }
}
* { box-sizing: border-box; }
html { background: var(--fondo); }
body { margin: 0; color: var(--tinta); font: 400 1rem/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; -webkit-text-size-adjust: 100%; overflow-wrap: break-word; -webkit-tap-highlight-color: transparent; }
h1 { font-weight: 700; font-size: 1.75rem; line-height: 1.15; letter-spacing: -.02em; margin: 0; text-wrap: balance; }
h2 { font-weight: 700; font-size: 1.25rem; line-height: 1.2; margin: 0; }
h3 { font-weight: 600; font-size: 1rem; margin: 0; }
p { margin: 8px 0; }
a { color: inherit; text-underline-offset: .18em; text-decoration-thickness: 1px; }
ul, ol { list-style: none; margin: 0; padding: 0; }
fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
legend { padding: 0; }
:focus-visible { outline: 3px solid #0074e8; outline-offset: 2px; }

button, .boton { font: inherit; font-weight: 600; color: inherit; background: var(--gris); border: 0; border-radius: 99px; min-height: 44px; padding: 8px 18px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 8px; text-decoration: none; touch-action: manipulation; transition: scale .12s, background-color .15s; }
button:active, .boton:active { scale: .97; }
button:disabled { opacity: .4; cursor: default; scale: none; }
.fuerte { background: var(--accion); color: var(--sobre-accion); font-weight: 700; }
.plano { background: none; }
.peligro { color: var(--tomate); }
.ancho { width: 100%; }
.redondo { width: 44px; height: 44px; padding: 0; border-radius: 50%; flex: none; display: inline-grid; place-items: center; }
.icono { width: 22px; height: 22px; flex: none; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.play { width: 22px; height: 22px; fill: currentColor; flex: none; }

input, select, textarea { font: inherit; color: inherit; background: var(--carta); border: 1.5px solid var(--linea); border-radius: 12px; padding: 9px 14px; min-height: 48px; width: 100%; min-width: 0; }
input::placeholder, textarea::placeholder { color: var(--suave); opacity: 1; }
select { appearance: none; padding-right: 36px; text-overflow: ellipsis; background: var(--carta) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%23767676' stroke-width='2'/%3E%3C/svg%3E") no-repeat right 14px center / 11px; }
input[type="checkbox"] { width: 22px; min-height: 22px; flex: none; accent-color: var(--accion); }
label { display: block; font-weight: 600; margin: 16px 0 6px; }

.pagina { max-width: 1400px; margin: auto; padding: calc(12px + env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 40px max(12px, env(safe-area-inset-left)); }
.pagina.angosto { max-width: 640px; padding-inline: max(16px, env(safe-area-inset-right)); }
.suave, .autor { color: var(--suave); }
.centrado { text-align: center; }
.aviso { background: #fff3c4; color: #3b2d00; padding: 12px 16px; border-radius: 12px; }
.oculto { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.vacio { text-align: center; padding: 56px 16px; color: var(--suave); }
.vacio p { max-width: 36ch; margin: 0 auto 16px; }
.acciones { display: flex; flex-wrap: wrap; gap: 10px; margin: 14px 0; }
details { border-top: 1px solid var(--linea); }
summary { cursor: pointer; padding: 16px 0; font-weight: 600; }
.original { white-space: pre-wrap; color: var(--suave); max-width: 68ch; }

.foto { display: block; width: 100%; height: 100%; object-fit: cover; background: var(--gris); }
.cargando { background: linear-gradient(100deg, var(--gris) 35%, var(--linea) 50%, var(--gris) 65%) 0 / 250% 100%; animation: brillo 1.4s linear infinite; }
@keyframes brillo { from { background-position: 120% 0; } to { background-position: -30% 0; } }

/* Cabecera de Agregar y Ajustes */
.cabecera { padding: calc(20px + env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 4px max(16px, env(safe-area-inset-left)); }
.cabecera > div { max-width: 608px; margin: auto; display: grid; gap: 12px; }
.bienvenida { max-width: 560px; text-align: center; padding-top: 18vh; display: grid; justify-items: center; gap: 12px; }

/* Pestañas */
.pestanas { position: fixed; inset: auto 0 0; z-index: 5; display: flex; justify-content: center; background: color-mix(in srgb, var(--fondo) 94%, transparent); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); border-top: 1px solid var(--linea); padding-bottom: env(safe-area-inset-bottom); view-transition-name: pestanas; }
.pestanas a { flex: 1; max-width: 160px; display: grid; justify-items: center; gap: 2px; padding: 8px 0 7px; font-size: .75rem; font-weight: 600; color: var(--suave); text-decoration: none; }
.pestanas a[aria-current] { color: var(--tinta); }
.pestanas .icono { width: 26px; height: 26px; }
.pestanas a[aria-current] .icono { stroke-width: 2.8; }
.con-pestanas { padding-bottom: calc(68px + env(safe-area-inset-bottom)); }

/* Buscador */
.buscador { position: relative; display: block; margin: 0 0 14px; }
.buscador .icono { position: absolute; left: 16px; top: 13px; width: 20px; height: 20px; color: var(--suave); }
.buscador input { min-height: 46px; padding-left: 46px; border: 0; border-radius: 99px; background: var(--gris); }

/* Fila de tableros */
.fila-tableros { display: flex; gap: 10px; overflow-x: auto; margin: 0 -12px 16px; padding: 2px 12px 4px; scrollbar-width: none; }
.tablero-mini { flex: none; width: 76px; display: grid; gap: 5px; justify-items: start; padding: 0; min-height: 0; background: none; border-radius: 0; font-size: .75rem; font-weight: 600; text-align: left; text-decoration: none; line-height: 1.2; }
.tablero-mini .tapa { width: 76px; height: 76px; border-radius: 16px; overflow: hidden; display: grid; place-items: center; background: var(--gris); }
.tablero-mini .nombre-mini { width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* Mosaico */
.mosaico { display: grid; align-items: start; }
.mosaico li { min-width: 0; }
.mosaico a { display: block; text-decoration: none; }
.mosaico .marco { position: relative; overflow: hidden; border-radius: var(--curva); background: var(--gris); }
.mosaico .nombre { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 6px 4px 0; font-size: .875rem; font-weight: 600; line-height: 1.25; }
.mosaico .etiqueta { display: inline-block; margin: 4px 4px 0; font-size: .75rem; font-weight: 600; color: var(--suave); background: var(--gris); border-radius: 99px; padding: 1px 8px; }

/* Tablero */
.barra-tablero { display: flex; justify-content: space-between; align-items: center; min-height: 44px; }
.titulo-tablero { text-align: center; font-size: 2rem; margin-top: 4px; }
.etiqueta-auto { font-size: .8rem; font-weight: 600; color: var(--suave); background: var(--gris); border-radius: 99px; padding: 4px 12px; }
.menu { position: relative; border: 0; }
.menu summary { list-style: none; padding: 0; }
.menu summary::-webkit-details-marker { display: none; }
.menu .icono { stroke-width: 3.6; }
.menu > div { position: absolute; right: 0; top: 48px; z-index: 6; display: grid; min-width: 180px; padding: 6px; background: var(--carta); border-radius: 16px; box-shadow: 0 6px 24px rgb(0 0 0 / .18); }
.menu > div button { justify-content: flex-start; border-radius: 10px; }

/* Hojas */
.hoja { border: 0; padding: 0; width: 100%; max-width: 480px; margin: auto auto 0; max-height: 88dvh; color: var(--tinta); background: var(--fondo); border-radius: 24px 24px 0 0; }
.hoja::backdrop { background: rgb(0 0 0 / .5); }
.hoja[open] { animation: sube .28s cubic-bezier(.2, .9, .3, 1); }
@keyframes sube { from { translate: 0 60px; opacity: 0; } }
.hoja:focus { outline: none; }
.hoja-cuerpo { padding: 20px 16px calc(16px + env(safe-area-inset-bottom)); display: grid; gap: 8px; }
.hoja-cuerpo > h2 { text-align: center; font-size: 1rem; margin-bottom: 6px; }
.lista-tableros { display: grid; gap: 2px; }
.lista-tableros button { width: 100%; justify-content: flex-start; gap: 12px; padding: 6px; border-radius: 12px; background: none; min-height: 56px; text-align: left; }
.lista-tableros .tapa { width: 44px; height: 44px; border-radius: 10px; overflow: hidden; flex: none; background: var(--gris); }
.lista-tableros .marca { margin-left: auto; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; border: 1.5px solid var(--linea); font-size: .8rem; }
.lista-tableros [aria-pressed="true"] .marca { background: var(--accion); color: var(--sobre-accion); border-color: var(--accion); }
.crear { justify-content: flex-start; padding-left: 6px; }
.form-nombre label { margin-top: 0; }
.error-campo { color: var(--tomate); font-size: .9rem; min-height: 1.3em; margin: 4px 0 8px; }

/* Fichitas (Agregar y ¿Salió bien?) */
.fichitas { display: flex; flex-wrap: wrap; gap: 8px; }
.fichita { display: inline-flex; align-items: center; gap: 6px; flex: none; margin: 0; min-height: 40px; padding: 6px 14px; border-radius: 99px; background: var(--gris); font-weight: 600; font-size: .9rem; cursor: pointer; position: relative; white-space: nowrap; }
.fichita .icono { width: 18px; height: 18px; }
.fichita[aria-pressed="true"], .fichita:has(:checked) { background: var(--accion); color: var(--sobre-accion); }
.elegir-tableros { margin: 18px 0 4px; }
.elegir-tableros legend { font-weight: 600; margin-bottom: 8px; }

/* Receta */
.portada { position: relative; height: min(56svh, 120vw); margin: calc(8px + env(safe-area-inset-top)) 8px 0; border-radius: 24px; overflow: hidden; background: var(--gris); }
.portada video { width: 100%; height: 100%; object-fit: contain; background: #000; display: block; }
.sobre { position: absolute; inset: 12px 12px auto; display: flex; justify-content: space-between; pointer-events: none; }
.sobre > * { pointer-events: auto; }
.sobre .redondo { background: #fff; color: #111; }
.ver-video { background: rgb(0 0 0 / .6); color: #fff; min-height: 40px; font-size: .9rem; }
.cuerpo { padding: 8px 16px 0; }
.acciones-ficha { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.acciones-ficha > div { display: flex; gap: 4px; }
.ficha { padding-bottom: calc(88px + env(safe-area-inset-bottom)); }
.ficha h1 { font-size: 1.6rem; }
.autor { margin: 6px 0 0; font-size: .9rem; }
.en-tableros a { font-weight: 600; color: var(--tinta); }
.datos { display: flex; gap: 24px; margin: 16px 0; font-size: .85rem; color: var(--suave); }
.datos b { display: block; font-size: 1.3rem; line-height: 1.15; font-weight: 700; color: var(--tinta); }
.cocinar-ya { position: fixed; z-index: 4; inset: auto 0 0; padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); background: linear-gradient(transparent, var(--fondo) 35%); }
.cocinar-ya button { min-height: 52px; font-size: 1.05rem; }
.ingredientes { margin-top: 28px; }
.titular { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.porciones { display: flex; align-items: center; background: var(--gris); border-radius: 99px; }
.porciones button { width: 44px; min-height: 44px; padding: 0; background: none; font-size: 1.4rem; }
.porciones span { min-width: 92px; text-align: center; }
.grupo { margin-top: 20px; }
.grupo h3 { font-size: .8rem; text-transform: none; color: var(--suave); margin-bottom: 2px; }
.cantidades li { display: grid; grid-template-columns: minmax(6.4em, 34%) 1fr; gap: 14px; padding: 10px 0; border-bottom: 1px solid var(--linea); align-items: baseline; line-height: 1.3; }
.cantidades li:last-child { border: 0; }
.cantidades .sin-cantidad { grid-template-columns: auto 1fr; gap: 0; }
.cantidades b { font-weight: 700; }
.cantidades small, .texto small { display: block; font-size: .85rem; color: var(--suave); margin-top: 2px; }
.leyenda { color: var(--suave); font-size: .875rem; margin-top: 16px; }

.preparacion { padding: 36px 16px 0; }
.tira { margin: 16px 0 32px; display: grid; gap: 14px; }
.tira button, .tira li > div { display: grid; grid-template-columns: 104px 1fr; gap: 14px; width: 100%; padding: 0; border-radius: var(--curva); background: none; text-align: left; align-items: center; font-weight: 400; }
.tira button:active { scale: none; }
.tira .marco { position: relative; display: block; overflow: hidden; border-radius: 14px; aspect-ratio: 4 / 5; }
.tira .marco .play { position: absolute; left: 8px; bottom: 8px; width: 28px; height: 28px; padding: 6px; background: rgb(0 0 0 / .6); color: #fff; border-radius: 50%; }
.texto { display: block; line-height: 1.35; }
.texto > b { display: block; font-size: 1.25rem; line-height: 1; font-weight: 700; margin-bottom: 4px; }
.tira .sin-foto > div { grid-template-columns: 1fr; background: var(--gris); padding: 16px; }
.tira .activo button { grid-template-columns: 1fr; gap: 12px; }
.tira .activo .marco { border-radius: 20px; }
.tira video { display: block; width: 100%; height: 100%; object-fit: cover; background: var(--gris); }
.tira .activo .texto { font-size: 1.1rem; padding-bottom: 12px; }

/* Cocinar: conserva su letra y sus colores */
.cocina { position: fixed; inset: 0; z-index: 10; background: #08130d; color: #eef6ea; display: grid; grid-template: minmax(0, 1fr) auto auto / 100%; --suave: #a9bdb0; --linea: #26392e; overscroll-behavior: none; touch-action: pan-y; font-family: "Bricolage Grotesque Variable", system-ui, sans-serif; font-size: 1.0625rem; }
.cocina .fuerte { background: var(--aji); color: var(--sobre-aji); font-weight: 700; font-size: 1.125rem; }
.cocina .escena { min-height: 0; position: relative; cursor: pointer; }
.cocina .escena > * { width: 100%; height: 100%; object-fit: cover; display: block; background: #08130d; }
.cocina .escena::after { content: ""; position: absolute; inset: 0; background: linear-gradient(rgb(8 19 13 / .6), transparent 24%, transparent 76%, #08130d); height: auto; pointer-events: none; }
.cocina .arriba { position: absolute; inset: 0 0 auto; padding: calc(10px + env(safe-area-inset-top)) 16px 0; display: grid; gap: 10px; }
.cocina .arriba > div:last-child { display: flex; align-items: center; justify-content: space-between; }
.avance { display: flex; gap: 3px; }
.avance i { flex: 1; height: 4px; border-radius: 4px; background: rgb(255 255 255 / .35); }
.avance .hecho { background: var(--aji); }
.cocina .redondo { width: 48px; height: 48px; background: rgb(8 19 13 / .72); color: #fff; border: 0; }
.cuenta { font-weight: 600; background: rgb(8 19 13 / .72); padding: 5px 14px; border-radius: 99px; }
.instruccion { padding: 14px 20px 8px; max-height: 46dvh; overflow: auto; animation: entra .3s cubic-bezier(.2, .8, .2, 1); }
@keyframes entra { from { opacity: 0; translate: 24px 0; } }
.grande { font-weight: 750; font-stretch: 84%; font-size: clamp(1.65rem, 7.4vw, 2.9rem); line-height: 1.08; letter-spacing: -.012em; margin: 0; text-wrap: pretty; }
.instruccion .cantidades { margin-top: 12px; font-size: 1.125rem; }
.instruccion .cantidades b { color: var(--aji); font-weight: 750; font-stretch: 90%; }
.instruccion .cantidades li { padding: 8px 0; border-bottom: 1.5px solid var(--linea); }
.nota { color: var(--suave); font-size: .95rem; }
.cocina .abajo { display: flex; gap: 12px; padding: 10px 16px calc(14px + env(safe-area-inset-bottom)); }
.cocina .abajo > * { min-height: 64px; }
.cocina .abajo .redondo { width: 64px; height: 64px; background: #1b2e23; }
.cocina .abajo .fuerte { flex: 1; font-size: 1.3rem; }
.sin-video { background: var(--verde); --suave: #b5cbbd; --linea: #2c5a45; }
.sin-video .instruccion { grid-row: 1; max-height: none; align-self: center; width: 100%; max-height: 100%; padding-top: 120px; }
.sin-video .grande { font-size: clamp(2.3rem, 10.5vw, 4rem); line-height: 1; }
.sin-video .abajo { grid-row: 3; }
.sin-video .abajo .redondo { background: #1d5a40; }

/* Agregar y editar */
.casilla { display: flex; gap: 14px; align-items: flex-start; margin: 18px 0; }
.casilla small { display: block; color: var(--suave); font-weight: 400; font-size: .9rem; line-height: 1.4; }
.angosto details { margin: 28px 0; border-bottom: 1px solid var(--linea); }
.lista { margin-top: 12px; }
.lista li { display: grid; grid-template-columns: 56px 1fr; gap: 6px 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--linea); }
.lista .foto { width: 56px; height: 72px; border-radius: 12px; }
.lista li > div:not(.foto) { min-width: 0; display: grid; gap: 2px; line-height: 1.3; }
.lista li > button { grid-column: 2; justify-self: start; }
.lista a { font-weight: 600; text-decoration: none; padding: 3px 0; }
.lista p { margin: 0; }
.estado { font-size: .85rem; color: var(--suave); }
.estado.error { color: var(--tomate); font-weight: 600; }
.estado.procesando { color: var(--tinta); font-weight: 600; }
.recorte { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.editor { padding-top: calc(24px + env(safe-area-inset-top)); }
.editor h2 { margin: 32px 0 12px; }
.editor > fieldset:not(.fotos) { border-bottom: 1px solid var(--linea); margin-bottom: 12px; padding-bottom: 12px; display: grid; gap: 6px; }
.editor .fila { display: flex; gap: 6px; align-items: center; }
.editor .fila > * { flex: 1; }
.editor .fila > .corto { flex: 0 0 24%; padding-inline: 10px; }
.editor .fila > button { flex: none; width: 44px; padding: 0; }
.editor .dos { display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; }
.editor .pie { position: sticky; bottom: 0; z-index: 2; flex-wrap: nowrap; background: var(--fondo); padding: 12px 0 calc(12px + env(safe-area-inset-bottom)); margin-bottom: 0; }
.fotos { margin-top: 20px; }
.fotos legend { font-weight: 600; margin-bottom: 6px; }
.fotos > div { display: flex; gap: 8px; overflow-x: auto; margin: 0 -16px; padding: 4px 16px 8px; }
.fotos label { position: relative; flex: none; width: 84px; height: 112px; margin: 0; border-radius: 12px; overflow: hidden; }
.fotos input { position: absolute; inset: 0; width: 100%; height: 100%; min-height: 0; margin: 0; opacity: 0; cursor: pointer; }
.fotos label:has(:checked)::after { content: ""; position: absolute; inset: 0; border: 4px solid var(--accion); border-radius: 12px; pointer-events: none; }
.fotos label:has(:focus-visible) { outline: 3px solid #0074e8; outline-offset: 1px; }

/* La foto de la tarjeta crece hasta ser la portada. */
.viaja { view-transition-name: portada; }
::view-transition-group(portada) { animation-duration: .38s; animation-timing-function: cubic-bezier(.2, .8, .2, 1); }
::view-transition-old(portada), ::view-transition-new(portada) { height: 100%; width: 100%; object-fit: cover; }
::view-transition-old(root), ::view-transition-new(root) { animation-duration: .2s; }

@media (hover: hover) {
  .mosaico a:hover .foto { filter: brightness(.88); }
  .tablero-mini:hover .tapa { filter: brightness(.9); }
  button:hover:not(:disabled, .fuerte, .tira button, .ver-video, .cocina button), .boton:hover:not(.fuerte) { background: color-mix(in srgb, var(--gris) 80%, var(--tinta) 8%); }
  .fuerte:hover { background: color-mix(in srgb, var(--accion) 85%, var(--fondo)); }
  .cocina .fuerte:hover { background: #ffd95f; }
  .tira button:hover .play { background: var(--accion); color: var(--sobre-accion); }
}

@media (min-width: 800px) {
  .app { display: flex; flex-direction: column; }
  .pestanas { order: -1; position: sticky; top: 0; inset: auto; justify-content: flex-end; gap: 4px; border: 0; padding: 12px 24px; }
  .pestanas a { flex: none; display: flex; align-items: center; gap: 8px; font-size: .95rem; padding: 8px 16px; border-radius: 99px; }
  .pestanas .icono { width: 20px; height: 20px; }
  .pestanas a[aria-current] { background: var(--accion); color: var(--sobre-accion); }
  .con-pestanas { padding-bottom: 40px; }
  .pagina { padding-inline: 24px; padding-top: 0; }
  .fila-tableros { margin-inline: 0; padding-inline: 0; }
  .tablero-mini { width: 96px; font-size: .8rem; }
  .tablero-mini .tapa { width: 96px; height: 96px; }
  .hoja { margin: auto; border-radius: 24px; }

  .ficha { max-width: 1100px; margin: auto; padding: 24px 24px 40px; }
  .presentacion { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 48px; }
  .portada { position: sticky; top: 24px; height: min(calc(100vh - 48px), 720px); margin: 0; align-self: start; }
  .cuerpo { padding: 8px 0 0; }
  .cocinar-ya { position: static; background: none; padding: 0; margin-top: 8px; }
  .cocinar-ya .ancho { width: auto; padding-inline: 44px; }
  .preparacion { padding: 56px 0 0; }
  .tira { grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 28px 20px; margin-top: 20px; }
  .tira button, .tira li > div, .tira .activo button { grid-template-columns: 1fr; gap: 10px; align-items: start; }
  .tira .activo .marco { border-radius: 14px; outline: 3px solid var(--accion); }
  .tira .activo .texto { font-size: inherit; padding: 0; }

  .cocina { grid-template: minmax(0, 1fr) auto / minmax(0, 46%) 1fr; }
  .cocina .escena { grid-row: 1 / -1; }
  .cocina .escena::after { background: linear-gradient(rgb(8 19 13 / .6), transparent 24%); }
  .cocina .instruccion { grid-area: 1 / 2; align-self: center; max-height: 100%; padding: 96px 56px 24px; }
  .cocina .abajo { grid-area: 2 / 2; padding: 20px 56px 40px; }
  .cocina .arriba { padding: 20px 24px 0; }
  .grande { font-size: clamp(2.2rem, 4vw, 3.6rem); }
  .sin-video { grid-template: minmax(0, 1fr) auto / 1fr; }
  .sin-video .instruccion, .sin-video .abajo { grid-column: 1; max-width: 960px; width: 100%; margin: auto; }
  .sin-video .abajo { grid-row: 2; }
}

@media (prefers-reduced-motion: reduce) {
  *, ::view-transition-group(*) { animation: none !important; transition: none !important; }
}

/* Medir la calidad */
.evaluar h3 { font-size: 1rem; margin: 18px 0 10px; }
.evaluar-clips { list-style: none; padding: 0; margin: 0; display: grid; gap: 14px; }
.evaluar-clips li { display: grid; gap: 8px; }
.calidad { list-style: none; padding: 0; margin: 0 0 16px; display: grid; gap: 14px; }
.calidad li { background: var(--gris); border-radius: 16px; padding: 14px 16px; }
.calidad h3 { font-size: 1rem; margin: 0 0 6px; }
.calidad p { margin: 4px 0; }
.angosto > section { margin-top: 40px; }
.angosto > section h2 { margin-bottom: 10px; }

/* Temporizadores del modo cocina */
.relojes { display: flex; flex-wrap: wrap; gap: 8px; }
.cocina .relojes button { min-height: 40px; padding: 4px 14px 4px 10px; gap: 6px; border: 0; background: rgb(8 19 13 / .78); color: #fff; font-weight: 600; font-size: .95rem; }
.relojes button .icono { width: 18px; height: 18px; }
.relojes b { font-variant-numeric: tabular-nums; font-weight: 800; }
.cocina .relojes .listo { background: var(--aji); color: var(--sobre-aji); animation: late 1s ease-in-out infinite; }
@keyframes late { 50% { scale: 1.06; } }
.poner-relojes { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.cocina .poner-reloj { min-height: 44px; background: transparent; color: inherit; border: 1.5px solid var(--aji); }
.poner-reloj .icono { width: 20px; height: 20px; color: var(--aji); }
.poner-reloj:disabled { opacity: .55; }
```

- [ ] **Paso 4: Crear `src/web/GuardarEn.tsx` (hojas y crear tablero)**

```tsx
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Resumen } from "../comun/receta.ts";
import { tablerosDe, type TableroPropio } from "../comun/tableros.ts";
import { api, enCache, mensajeDe } from "./api.ts";
import { Foto, Icono } from "./piezas.tsx";

/** Hoja que se abre al montarse. Avisa con `cerrar` al cerrarse con Escape, tocando fuera o con `close()`. Vive en <body> para no quedar dentro de otro formulario. */
export function Hoja({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; d.showModal(); d.focus(); }, []);
  return createPortal(
    <dialog ref={ref} className="hoja" tabIndex={-1} aria-label={titulo} onClose={cerrar} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <div className="hoja-cuerpo"><h2>{titulo}</h2>{children}</div>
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
  // Guardar limpia el caché de la API: las portadas se toman una sola vez al abrir.
  const [recetas] = useState(() => enCache<Resumen[]>("/recetas") ?? []);
  const [ids, setIds] = useState(marcados);
  const [aviso, setAviso] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  useEffect(() => { api<TableroPropio[]>("/tableros").then(setPropios, (e) => setAviso(mensajeDe(e))); }, []);
  const portadas = new Map(tablerosDe(recetas, propios ?? []).map((t) => [t.clave, t.portada]));

  const guardar = async (nuevos: number[]) => {
    const antes = ids;
    setIds(nuevos);
    setAviso(null);
    try { await api(`/posts/${codigo}/tableros`, "PUT", { tableros: nuevos }); cambiado(nuevos); } catch (e) { setIds(antes); setAviso(mensajeDe(e)); }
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
```

- [ ] **Paso 5: Crear `src/web/Mosaico.tsx`**

```tsx
import { useLayoutEffect, useRef, useState } from "react";
import { acomodar, ESPACIO, FILA, formatoDe, TITULO } from "../comun/mosaico.ts";
import type { Resumen } from "../comun/receta.ts";
import { Foto, marcarFoto } from "./piezas.tsx";

/** La última receta abierta, para que al volver su foto regrese a su lugar. */
let ultima: number | null = null;
const CARGANDO = [3 / 4, 1, 2 / 3, 4 / 5, 1, 3 / 4];
const ALTO_ETIQUETA = 26;
const ETIQUETAS = { incompleta: "Incompleta", no_receta: "No es receta" } as const;

export function Mosaico({ recetas, conEtiquetas = false }: { recetas: Resumen[] | null; conEtiquetas?: boolean }) {
  const ref = useRef<HTMLUListElement>(null);
  const [ancho, setAncho] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    setAncho(el.clientWidth);
    const o = new ResizeObserver(([e]) => setAncho(e!.contentRect.width));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const formatos = recetas ? recetas.map((r) => formatoDe(r.codigo)) : CARGANDO;
  const { columnas, ubicaciones } = acomodar(formatos, ancho || 360, { titulo: TITULO + (conEtiquetas ? ALTO_ETIQUETA : 0) });
  return (
    <ul ref={ref} className="mosaico" style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))`, columnGap: ESPACIO, gridAutoRows: FILA }}>
      {formatos.map((f, i) => {
        const u = ubicaciones[i]!;
        const estilo = { gridColumn: u.columna, gridRow: `${u.fila} / span ${u.filas}` };
        const r = recetas?.[i];
        if (!r) return <li key={i} style={estilo}><div className="marco cargando" style={{ aspectRatio: f }} /></li>;
        return (
          <li key={r.id} style={estilo}>
            <a href={`#/receta/${r.id}`} onClick={(e) => { ultima = r.id; marcarFoto(e.currentTarget.querySelector(".foto")); }}>
              <div className="marco" style={{ aspectRatio: f }}><Foto src={r.miniatura} className={ultima === r.id ? "viaja" : ""} /></div>
              <strong className="nombre">{r.titulo}</strong>
              {conEtiquetas && r.clase !== "receta" && <span className="etiqueta">{ETIQUETAS[r.clase]}</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
```

- [ ] **Paso 6: Crear `src/web/FilaTableros.tsx`**

```tsx
import { useState } from "react";
import type { TableroVista } from "../comun/tableros.ts";
import { CrearTablero } from "./GuardarEn.tsx";
import { Foto, Icono } from "./piezas.tsx";

export const enlaceTablero = (clave: string) => `#/tablero/${encodeURIComponent(clave)}`;

export function FilaTableros({ tableros, creado }: { tableros: TableroVista[]; creado: () => void }) {
  const [creando, setCreando] = useState(false);
  return (
    <>
      <ul className="fila-tableros" aria-label="Tableros">
        <li><button className="tablero-mini" onClick={() => setCreando(true)}>
          <span className="tapa"><Icono de="agregar" /></span><span className="nombre-mini">Nuevo</span></button></li>
        {tableros.map((t) => (
          <li key={t.clave}><a className="tablero-mini" href={enlaceTablero(t.clave)}>
            <span className="tapa"><Foto src={t.portada} /></span><span className="nombre-mini">{t.nombre}</span></a></li>
        ))}
      </ul>
      {creando && <CrearTablero cerrar={() => setCreando(false)} creado={() => { setCreando(false); creado(); }} />}
    </>
  );
}
```

- [ ] **Paso 7: Crear `src/web/Inicio.tsx` y borrar `Biblioteca.tsx`**

```tsx
import { useMemo, useState } from "react";
import type { Resumen } from "../comun/receta.ts";
import { enInicio, tablerosDe, type TableroPropio } from "../comun/tableros.ts";
import { useApi } from "./api.ts";
import { FilaTableros } from "./FilaTableros.tsx";
import { Mosaico } from "./Mosaico.tsx";
import { Icono } from "./piezas.tsx";

const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function recordada() { try { return sessionStorage.getItem("busqueda") ?? ""; } catch { return ""; } }

export function Inicio() {
  const { datos, error } = useApi<Resumen[]>("/recetas");
  const { datos: propios, recargar: recargarPropios } = useApi<TableroPropio[]>("/tableros");
  const [texto, setTexto] = useState(recordada);
  const buscar = (t: string) => {
    setTexto(t);
    try { sessionStorage.setItem("busqueda", t); } catch { /* sin almacenamiento, no se recuerda */ }
  };
  const visibles = useMemo(() => {
    const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
    return enInicio(datos ?? []).filter((r) => palabras.every((p) => r.busqueda.includes(p)));
  }, [datos, texto]);
  const tableros = useMemo(() => tablerosDe(datos ?? [], propios ?? []), [datos, propios]);

  if (error && !datos) return <div className="pagina"><p className="aviso" role="alert">{error}</p></div>;
  if (datos && !datos.length) return (
    <div className="pagina bienvenida">
      <h1>Aquí van a vivir tus recetas</h1>
      <p className="suave">Pega el enlace de un post de Instagram y la app arma la receta, con un clip del video en cada paso.</p>
      <a className="boton fuerte" href="#/agregar">Agregar la primera</a>
    </div>
  );
  return (
    <div className="pagina">
      <label className="buscador"><Icono de="buscar" />
        <input type="search" enterKeyHint="search" placeholder="Buscar en tus recetas" aria-label="Buscar" value={texto} onChange={(e) => buscar(e.target.value)} /></label>
      {!texto && datos && <FilaTableros tableros={tableros} creado={() => void recargarPropios()} />}
      {datos && texto && !visibles.length
        ? <div className="vacio"><p>Ninguna receta coincide.</p><button onClick={() => buscar("")}>Borrar búsqueda</button></div>
        : <Mosaico recetas={datos ? visibles : null} />}
    </div>
  );
}
```

Ejecuta: `git rm src/web/Biblioteca.tsx`

- [ ] **Paso 8: Actualizar `src/web/main.tsx`**

Reemplaza todo el archivo por el siguiente. Cambia tres cosas: el contenedor `.app`, la pestaña «Inicio» y el scroll recordado por ruta. La ruta `#/tablero/…` muestra por ahora el inicio; la tarea 6 la conecta a `Tablero`.

```tsx
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/bricolage-grotesque/standard.css";
import { Agregar } from "./Agregar.tsx";
import { Ajustes } from "./Ajustes.tsx";
import { Ficha } from "./Ficha.tsx";
import { Inicio } from "./Inicio.tsx";
import { Icono } from "./piezas.tsx";
import "./estilo.css";

const rutaActual = () => location.hash.slice(1) || "/";
const PESTANAS = [["/", "Inicio", "recetas"], ["/agregar", "Agregar", "agregar"], ["/ajustes", "Ajustes", "ajustes"]] as const;

function App() {
  const [ruta, setRuta] = useState(rutaActual);
  useEffect(() => {
    history.scrollRestoration = "manual";
    // Cada pantalla recuerda dónde quedó, para volver al mismo lugar del mosaico.
    const alturas = new Map<string, number>();
    let anterior = rutaActual(), yaAnimo = false;
    // El gesto de volver de iOS ya trae su animación; no se suma otra.
    const pop = (e: PopStateEvent) => { yaAnimo = (e as { hasUAVisualTransition?: boolean }).hasUAVisualTransition ?? false; };
    const cambio = () => {
      const nueva = rutaActual();
      alturas.set(anterior, scrollY);
      anterior = nueva;
      const aplicar = () => { flushSync(() => setRuta(nueva)); scrollTo(0, nueva.startsWith("/receta/") ? 0 : alturas.get(nueva) ?? 0); };
      if (yaAnimo || !document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return aplicar();
      const t = document.startViewTransition(aplicar);
      t.ready.catch(() => { /* se salta la animación, no el cambio */ });
      t.finished.catch(() => {});
    };
    addEventListener("popstate", pop);
    addEventListener("hashchange", cambio);
    return () => { removeEventListener("popstate", pop); removeEventListener("hashchange", cambio); };
  }, []);
  const id = /^\/receta\/(\d+)$/.exec(ruta)?.[1];
  if (id) return <main><Ficha key={id} id={id} /></main>;
  const actual = (a: string) => ruta === a || (a === "/" && ruta.startsWith("/tablero/"));
  return (
    <div className="app">
      <main className="con-pestanas">{ruta === "/agregar" ? <Agregar /> : ruta === "/ajustes" ? <Ajustes /> : <Inicio />}</main>
      <nav className="pestanas">
        {PESTANAS.map(([a, texto, icono]) => <a key={a} href={"#" + a} aria-current={actual(a) ? "page" : undefined}><Icono de={icono} />{texto}</a>)}
      </nav>
    </div>
  );
}

createRoot(document.getElementById("raiz")!).render(<App />);
```

- [ ] **Paso 9: Revisar tipos y compilación**

Ejecuta: `npm run tipos && npm run build`
Resultado esperado: termina sin errores.

- [ ] **Paso 10: Revisar en el navegador**

Levanta el servidor con la biblioteca de prueba del paso 1, en otro puerto para no chocar con el servidor normal:

```bash
export PATH="$HOME/.nvm/versions/node/v24.14.1/bin:$PATH"
RECETAS_DATOS="<la carpeta del paso 1>" RECETAS_PUERTO=3211 node src/servidor/index.ts
```

Abre `http://127.0.0.1:3211` con las herramientas de Chrome (`mcp__chrome-devtools__new_page`, `resize_page` y `take_screenshot`) y revisa lo siguiente:

- [ ] A 390×844: fondo blanco, buscador gris arriba, fila con «Nuevo», «Recién agregadas», «Listas en 20 min», los tipos de plato y «Para revisar».
- [ ] Mosaico de 2 columnas con alturas distintas, sin huecos grandes ni tarjetas superpuestas. La primera receta es «Ceviche», el último post sembrado.
- [ ] «Tour por mi cocina» no aparece en el mosaico.
- [ ] Al escribir «postre», la fila se oculta y quedan 4 recetas. Al escribir «zzz», aparece «Ninguna receta coincide».
- [ ] «Nuevo» abre la hoja; crear «Fiesta» la agrega a la fila; volver a crear «fiesta» muestra «Ya tienes un tablero con ese nombre.» junto al campo.
- [ ] A 1280×800: las pestañas quedan arriba a la derecha y el mosaico tiene 6 columnas.
- [ ] Con modo oscuro emulado (`emulate` con `prefers-color-scheme: dark`): fondo casi negro y texto claro.
- [ ] Al abrir una receta y volver, el mosaico conserva la posición del scroll.

Detén el servidor de prueba cuando termines.

- [ ] **Paso 11: Commit**

```bash
git add scripts/sembrar-prueba.ts src/web/estilo.css src/web/piezas.tsx src/web/main.tsx src/web/Inicio.tsx src/web/Mosaico.tsx src/web/FilaTableros.tsx src/web/GuardarEn.tsx
git commit -m "Estilo Pinterest: inicio con mosaico y fila de tableros

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 6: Pantalla de tablero

**Archivos:**
- Crear: `src/web/Tablero.tsx`
- Modificar: `src/web/main.tsx`

**Interfaces:**
- Consume: `tablerosDe` y `TableroPropio` (tarea 3); `Mosaico`, `RenombrarTablero` e íconos (tarea 5); las rutas `PUT` y `DELETE /api/tableros/:id` (tarea 2)
- Produce: `Tablero({ clave: string })`

- [ ] **Paso 1: Crear `src/web/Tablero.tsx`**

```tsx
import { useRef, useState } from "react";
import type { Resumen } from "../comun/receta.ts";
import { tablerosDe, type TableroPropio } from "../comun/tableros.ts";
import { api, mensajeDe, useApi } from "./api.ts";
import { RenombrarTablero } from "./GuardarEn.tsx";
import { Mosaico } from "./Mosaico.tsx";
import { Icono } from "./piezas.tsx";

export function Tablero({ clave }: { clave: string }) {
  const { datos, error } = useApi<Resumen[]>("/recetas");
  const { datos: propios, recargar } = useApi<TableroPropio[]>("/tableros");
  const [renombrando, setRenombrando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const volver = <a className="redondo plano" href="#/" aria-label="Volver al inicio"><Icono de="volver" /></a>;

  if (error && !datos) return <div className="pagina"><p className="aviso" role="alert">{error}</p></div>;
  if (!datos || !propios) return <div className="pagina"><div className="barra-tablero">{volver}</div><Mosaico recetas={null} /></div>;
  const t = tablerosDe(datos, propios).find((x) => x.clave === clave);
  if (!t) return <div className="pagina vacio"><p>Este tablero ya no existe.</p><a className="boton" href="#/">Volver al inicio</a></div>;
  const propio = propios.find((p) => String(p.id) === t.clave);

  const eliminar = async () => {
    if (menu.current) menu.current.open = false;
    if (!propio || !confirm(`¿Eliminar el tablero «${propio.nombre}»? Las recetas no se borran.`)) return;
    try { await api(`/tableros/${propio.id}`, "DELETE"); location.hash = "/"; } catch (e) { setAviso(mensajeDe(e)); }
  };

  return (
    <div className="pagina">
      <div className="barra-tablero">
        {volver}
        {propio
          ? <details className="menu" ref={menu}>
              <summary className="redondo plano" aria-label="Opciones del tablero"><Icono de="mas" /></summary>
              <div>
                <button className="plano" onClick={() => { menu.current!.open = false; setRenombrando(true); }}>Renombrar</button>
                <button className="plano peligro" onClick={() => void eliminar()}>Eliminar</button>
              </div>
            </details>
          : <span className="etiqueta-auto">Automático</span>}
      </div>
      <h1 className="titulo-tablero">{t.nombre}</h1>
      <p className="suave centrado">{t.recetas.length} {t.recetas.length === 1 ? "receta" : "recetas"}</p>
      {aviso && <p className="aviso" role="alert">{aviso}</p>}
      {t.recetas.length
        ? <Mosaico recetas={t.recetas} conEtiquetas={t.clave === "auto:revisar"} />
        : <div className="vacio"><p>Este tablero está vacío. Abre una receta y toca «Guardar» para agregarla.</p></div>}
      {renombrando && propio && <RenombrarTablero tablero={propio} cerrar={() => setRenombrando(false)} listo={() => { setRenombrando(false); void recargar(); }} />}
    </div>
  );
}
```

- [ ] **Paso 2: Conectar la ruta en `src/web/main.tsx`**

Agrega el import:

```tsx
import { Tablero } from "./Tablero.tsx";
```

Después de `const id = …` agrega:

```tsx
  const tablero = /^\/tablero\/(.+)$/.exec(ruta)?.[1];
```

Y cambia el contenido de `<main className="con-pestanas">` por:

```tsx
      <main className="con-pestanas">{tablero ? <Tablero key={tablero} clave={decodeURIComponent(tablero)} />
        : ruta === "/agregar" ? <Agregar /> : ruta === "/ajustes" ? <Ajustes /> : <Inicio />}</main>
```

- [ ] **Paso 3: Revisar tipos y compilación**

Ejecuta: `npm run tipos && npm run build`
Resultado esperado: termina sin errores.

- [ ] **Paso 4: Revisar en el navegador**

Con el servidor de prueba en el puerto 3211, a 390×844:

- [ ] Tocar «Postre» abre el tablero con el título «Postre», «4 recetas», la etiqueta «Automático» y el mosaico. La pestaña «Inicio» queda marcada.
- [ ] «Para revisar» muestra «Curry rojo» con la etiqueta «Incompleta» y «Tour por mi cocina» con «No es receta», sin superponerse.
- [ ] El tablero propio «Fiesta», creado en la tarea 5, muestra «0 recetas», el mensaje de tablero vacío y el menú «⋯».
- [ ] «⋯ → Renombrar» a «Para invitados» cambia el título. «⋯ → Eliminar» pide confirmación, vuelve al inicio y el tablero desaparece de la fila. Antes de eliminarlo, puedes renombrarlo y crear otro para seguir probando.
- [ ] Abrir `http://127.0.0.1:3211/#/tablero/999` muestra «Este tablero ya no existe.».
- [ ] El botón de volver del tablero lleva al inicio.

- [ ] **Paso 5: Commit**

```bash
git add src/web/Tablero.tsx src/web/main.tsx
git commit -m "Pantalla de tablero: mosaico, renombrar y eliminar

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 7: «Guardar» en la ficha

**Archivos:**
- Modificar: `src/web/Ficha.tsx`

**Interfaces:**
- Consume: `GuardarEn` (tarea 5), `enlaceTablero` (tarea 5), `RecetaGuardada.tableros` (tarea 1) y `TableroPropio` (tarea 1)

- [ ] **Paso 1: Agregar imports y estado**

En `src/web/Ficha.tsx`:

1. Agrega los imports:

```tsx
import type { TableroPropio } from "../comun/tableros.ts";
import { enlaceTablero } from "./FilaTableros.tsx";
import { GuardarEn } from "./GuardarEn.tsx";
```

2. Dentro de `Ficha`, después de `const [aviso, setAviso] = useState<string | null>(null);`, agrega:

```tsx
  const [guardando, setGuardando] = useState(false);
  const { datos: propios } = useApi<TableroPropio[]>("/tableros");
```

- [ ] **Paso 2: Reemplazar el bloque de presentación**

Reemplaza desde `<div className="cuerpo">` hasta el cierre de `<div className="cocinar-ya">…</div>`, ambos incluidos, por:

```tsx
      <div className="cuerpo">
        <div className="acciones-ficha">
          <div>
            <button className="redondo plano" aria-label="Editar receta" onClick={() => abrir("editar")}><Icono de="editar" /></button>
            {post.url && "share" in navigator && <button className="redondo plano" aria-label="Compartir"
              onClick={() => void navigator.share({ title: d.titulo, url: post.url! }).catch(() => {})}><Icono de="compartir" /></button>}
          </div>
          <button className="fuerte" onClick={() => setGuardando(true)}>Guardar</button>
        </div>
        <h1>{d.titulo}</h1>
        {post.url && <p className="autor">Receta de <a href={post.url} target="_blank" rel="noreferrer">{post.autor ? `@${post.autor}` : "Instagram"}</a></p>}
        {enTableros.length > 0 && <p className="autor en-tableros">En {enTableros.map((t, i) => <span key={t.id}>{i > 0 && ", "}<a href={enlaceTablero(String(t.id))}>{t.nombre}</a></span>)}</p>}
        <ul className="datos">
          {d.minutos.valor && <li><b>{d.minutos.estimado && "≈ "}{d.minutos.valor}</b> minutos</li>}
          {d.pasos.length > 0 && <li><b>{d.pasos.length}</b> {d.pasos.length === 1 ? "paso" : "pasos"}</li>}
          <li><b>{d.dificultad.charAt(0).toUpperCase() + d.dificultad.slice(1)}</b> dificultad</li>
        </ul>
        {d.dieta.length > 0 && <p className="autor">{d.dieta.join(", ")}</p>}
        {d.falta && d.clase !== "receta" && <p className="aviso"><b>Incompleta.</b> {d.falta}</p>}
        {aviso && <p className="aviso" role="alert">{aviso}</p>}
        {d.pasos.length > 0 && <div className="cocinar-ya"><button className="fuerte ancho" onClick={() => abrir("cocinar")}>Cocinar</button></div>}
```

- [ ] **Paso 3: Calcular `enTableros` y montar la hoja**

Justo antes del `return (` final de `Ficha` (después de `const estimados = …`), agrega:

```tsx
  const enTableros = (propios ?? []).filter((t) => r.tableros.includes(t.id));
```

Y justo antes del `</article>` final, agrega:

```tsx
      {guardando && <GuardarEn codigo={post.codigo} marcados={r.tableros} cerrar={() => setGuardando(false)}
        cambiado={(tableros) => setDatos({ ...r, tableros })} />}
```

- [ ] **Paso 4: Revisar tipos y compilación**

Ejecuta: `npm run tipos && npm run build`
Resultado esperado: termina sin errores.

- [ ] **Paso 5: Revisar en el navegador**

Con el servidor de prueba en el puerto 3211, a 390×844:

- [ ] Una receta muestra la foto con bordes redondeados y margen, el botón de volver blanco, la fila con el lápiz a la izquierda y «Guardar» negro a la derecha, y «Cocinar» fijo abajo en negro.
- [ ] «Guardar» abre la hoja con tus tableros. Marcar uno muestra ✓ y, al cerrar, la ficha dice «En <tablero>», con un enlace que lleva al tablero.
- [ ] «Crear tablero» dentro de la hoja crea uno y lo deja marcado.
- [ ] Con el servidor detenido, marcar un tablero quita la marca y muestra «No hay conexión con el servidor…» en la hoja. Vuelve a levantar el servidor después de probarlo.
- [ ] El tablero propio en el que guardaste muestra la receta. «Sin tablero» ya no la incluye.
- [ ] Al tocar «Cocinar», el modo cocina se ve igual que antes: fondo verde oscuro, letra Bricolage y botón amarillo.
- [ ] A 1280×800: foto a la izquierda, fija al hacer scroll, y el contenido a la derecha.

- [ ] **Paso 6: Commit**

```bash
git add src/web/Ficha.tsx
git commit -m "Ficha: botón Guardar en tableros y nueva fila de acciones

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 8: «Guardar en» al agregar

**Archivos:**
- Modificar: `src/web/Agregar.tsx`

**Interfaces:**
- Consume: `CrearTablero` (tarea 5), `TableroPropio` (tarea 1), y `tableros` en `POST /api/posts` y `POST /api/posts/manual` (tarea 2)

- [ ] **Paso 1: Agregar el componente de chips**

En `src/web/Agregar.tsx`:

1. Agrega los imports:

```tsx
import type { TableroPropio } from "../comun/tableros.ts";
import { CrearTablero } from "./GuardarEn.tsx";
```

y cambia `import { Cabecera, Foto } from "./piezas.tsx";` por:

```tsx
import { Cabecera, Foto, Icono } from "./piezas.tsx";
```

2. Agrega este componente antes de `export function Agregar()`:

```tsx
function ElegirTableros({ elegidos, cambiar }: { elegidos: number[]; cambiar: (ids: number[]) => void }) {
  const { datos: propios, recargar } = useApi<TableroPropio[]>("/tableros");
  const [creando, setCreando] = useState(false);
  return (
    <fieldset className="elegir-tableros">
      <legend>Guardar en (opcional)</legend>
      <div className="fichitas">
        {propios?.map((t) => {
          const marcado = elegidos.includes(t.id);
          return <button key={t.id} type="button" className="fichita" aria-pressed={marcado}
            onClick={() => cambiar(marcado ? elegidos.filter((x) => x !== t.id) : [...elegidos, t.id])}>{t.nombre}</button>;
        })}
        <button type="button" className="fichita" onClick={() => setCreando(true)}><Icono de="agregar" />Nuevo</button>
      </div>
      {creando && <CrearTablero cerrar={() => setCreando(false)} creado={(t) => { setCreando(false); cambiar([...elegidos, t.id]); void recargar(); }} />}
    </fieldset>
  );
}
```

- [ ] **Paso 2: Usarlo en los dos formularios**

Dentro de `Agregar`:

1. Después de `const [ocupado, setOcupado] = useState(false);`, agrega:

```tsx
  const [tableros, setTableros] = useState<number[]>([]);
  const [tablerosManual, setTablerosManual] = useState<number[]>([]);
```

2. En `enviar`, cambia la llamada y la limpieza:

```tsx
    const r = await api<{ nuevos: number; repetidos: number }>("/posts", "POST", { enlaces, conVideo, tableros });
    setEnlaces("");
    setTableros([]);
```

3. En `enviarManual`, reemplaza `await api("/posts/manual", "POST", new FormData(form));` por:

```tsx
    const datos = new FormData(form);
    for (const id of tablerosManual) datos.append("tableros", String(id));
    await api("/posts/manual", "POST", datos);
    setTablerosManual([]);
```

4. En el formulario de enlaces, justo antes de `<button className="fuerte ancho" disabled={ocupado}>Agregar</button>`, agrega:

```tsx
        <ElegirTableros elegidos={tableros} cambiar={setTableros} />
```

5. En el formulario de subida a mano, justo antes de `<button disabled={ocupado}>Subir</button>`, agrega:

```tsx
          <ElegirTableros elegidos={tablerosManual} cambiar={setTablerosManual} />
```

- [ ] **Paso 3: Revisar tipos y compilación**

Ejecuta: `npm run tipos && npm run build`
Resultado esperado: termina sin errores.

- [ ] **Paso 4: Revisar en el navegador**

Con el servidor de prueba en el puerto 3211, a 390×844, en «Agregar»:

- [ ] Bajo el campo de enlaces aparecen «Guardar en (opcional)», tus tableros como chips y «+ Nuevo».
- [ ] «+ Nuevo» crea un tablero, lo deja marcado en negro, y el formulario de enlaces **no** se envía al crear el tablero.
- [ ] Pegar `https://www.instagram.com/p/Demo0000xyz/`, un post que ya existe, con un tablero marcado, responde «1 ya estaba en tu biblioteca.» y el chip se desmarca. En el inicio, ese tablero ahora incluye «Pollo tikka masala».
- [ ] En «Subir a mano», los chips funcionan igual. Subir solo texto con un tablero marcado agrega el post a ese tablero. Sin LLM configurado, el post queda en la lista con estado de error; es lo esperado.

- [ ] **Paso 5: Commit**

```bash
git add src/web/Agregar.tsx
git commit -m "Agregar: elegir tableros al pegar enlaces o subir a mano

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 9: Revisión final contra el diseño

**Archivos:** ninguno, salvo los arreglos que salgan de esta revisión.

- [ ] **Paso 1: Pruebas y tipos**

Ejecuta: `npm test && npm run tipos && npm run build`
Resultado esperado: todo en verde.

- [ ] **Paso 2: Recorrido completo en el navegador**

Siembra una biblioteca nueva (tarea 5, paso 1) y levanta el servidor en el puerto 3211. Recorre la app a 390×844 y a 1280×800, en modo claro y oscuro, y compara con las maquetas aprobadas en `.superpowers/brainstorm/*/content/tablero-y-ficha.html`:

- [ ] Inicio: buscador, fila de tableros y mosaico de alturas variadas.
- [ ] Un tablero propio y uno automático.
- [ ] La ficha con «Guardar» y la línea de tableros.
- [ ] Agregar con chips.
- [ ] Ajustes con el estilo nuevo y sin cabecera verde.
- [ ] El modo cocina idéntico al de `main`: compara capturas de la misma receta en las dos ramas.

- [ ] **Paso 3: Arreglar y commitear lo que aparezca**

Por cada diferencia con el diseño, arréglala y haz un commit aparte con un mensaje que diga qué se corrigió.
