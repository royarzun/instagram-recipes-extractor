# Tableros y estilo Pinterest

Fecha: 2026-12-13

Actualizado el 2026-12-14: el modo cocina también usa este estilo
([#3](https://github.com/royarzun/instagram-recipes-extractor/issues/3)). Antes quedaba fuera.

## Objetivo

Que la app se parezca más a Pinterest en dos cosas:

1. **Tableros:** organizar las recetas en colecciones. Hay tableros propios, hechos a mano, y tableros automáticos que la app arma sola.
2. **Estilo visual:** fondo blanco, interfaz casi invisible, buscador arriba y un mosaico de fotos de distinta altura.

## Decisiones

| Tema | Decisión |
|---|---|
| Pantalla de inicio | Mosaico de todas las recetas con una fila deslizable de tableros arriba, que sirve de atajo |
| Estilo | Pinterest puro: fondo blanco, letra del sistema, foto con el título debajo y nada encima de la imagen |
| Alcance del estilo | Toda la app, incluido el modo cocina, que conserva lo que ayuda a cocinar: letra y botones grandes, un paso a la vez |
| Tableros | Mixtos: propios y automáticos |
| Dónde se guarda en un tablero | Botón «Guardar» en la ficha y chips «Guardar en» al agregar. El gesto de mantener presionado queda fuera |
| Tableros automáticos | Por tipo de plato, «Listas en 20 min», «Recién agregadas», «Sin tablero» y «Para revisar» |
| Filtros actuales | Se eliminan: la fila de tipos y la hoja de filtros. El buscador basta |
| Alturas del mosaico | Recortes variados con formato asignado de forma estable a cada post |

Fuera de alcance: mantener presionado en el mosaico, tableros por ingrediente principal o por dieta, filtros combinados y la sección «más como esta».

## 1. Datos y servidor

### Los tableros guardan posts

Al reprocesar un post, sus recetas se borran y se crean de nuevo con otro `id` (`Almacen.guardarRecetas`). Además, al agregar un enlace la receta todavía no existe. Por eso un tablero apunta al **post** y no a la receta. Si un post trae varias recetas, guardarlo las guarda todas, como pasa en Pinterest con una publicación.

```sql
CREATE TABLE IF NOT EXISTS tableros (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE COLLATE NOCASE,
  creado TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS tablero_posts (
  tablero INTEGER NOT NULL REFERENCES tableros(id) ON DELETE CASCADE,
  post TEXT NOT NULL REFERENCES posts(codigo) ON DELETE CASCADE,
  agregado TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tablero, post));
```

Las tablas se crean al arrancar, igual que las demás, así que las bibliotecas existentes no necesitan migración. `PRAGMA foreign_keys = ON` ya está activo en `Almacen`, así que los borrados en cascada funcionan.

### API

| Ruta | Qué hace |
|---|---|
| `GET /api/tableros` | Lista los tableros propios: `{ id, nombre, creado }[]`, del más nuevo al más antiguo |
| `POST /api/tableros` `{ nombre }` | Crea un tablero y lo devuelve |
| `PUT /api/tableros/:id` `{ nombre }` | Renombra un tablero |
| `DELETE /api/tableros/:id` | Elimina el tablero. Las recetas no se borran |
| `PUT /api/posts/:codigo/tableros` `{ tableros: number[] }` | Reemplaza la lista completa de tableros del post |
| `POST /api/posts` | Acepta además `tableros?: number[]`, que se aplica a los posts nuevos y a los repetidos |
| `POST /api/posts/manual` | Acepta los mismos `tableros`, enviados como campos del formulario |

`Resumen` suma `tableros: number[]` (los ids de los tableros propios de su post) y `creado: string`, que es `posts.creado`. Se usa la fecha del post y no la de la receta porque reprocesar crea la receta de nuevo, y entonces una receta antigua aparecería como «recién agregada».

### Validación

- El nombre se recorta, no puede quedar vacío y tiene un máximo de 40 caracteres. Si no cumple, se responde 400.
- Un nombre repetido, sin distinguir mayúsculas, responde 409 con «Ya tienes un tablero con ese nombre».
- Un `id` de tablero que no existe en `PUT /api/posts/:codigo/tableros` o en `POST /api/posts` responde 400 y no guarda nada, porque todo ocurre en una sola transacción.
- Renombrar o eliminar un tablero que no existe responde 404.

### Tableros automáticos

Se calculan en el navegador a partir de la lista de `Resumen`, con una función pura en `src/comun/tableros.ts`:

| Tablero | Clave | Regla |
|---|---|---|
| Uno por tipo de plato | `tipo:<tipo_plato>` | `tipo_plato` igual y `clase !== "no_receta"` |
| Listas en 20 min | `rapidas` | `minutos != null && minutos <= 20` y `clase !== "no_receta"` |
| Recién agregadas | `recientes` | `creado` dentro de los últimos 14 días y `clase !== "no_receta"` |
| Sin tablero | `sin-tablero` | `tableros.length === 0` y `clase !== "no_receta"`. Solo aparece si existe al menos un tablero propio |
| Para revisar | `revisar` | `clase === "incompleta" \|\| clase === "no_receta"` |

- Un tablero automático vacío no aparece.
- La portada de un tablero, propio o automático, es la miniatura de su receta más reciente.
- Las recetas «no son receta» siguen fuera del mosaico principal, como hoy. Solo se ven en «Para revisar».

## 2. Pantallas y componentes

### Estilo

`estilo.css` se reescribe con estos valores base:

- Fondo `#fff`, texto `#111`, secundario `#767676`, superficies grises `#efefef` y acción principal negra: «Guardar» y «Cocinar».
- Letra del sistema (`-apple-system, system-ui, sans-serif`) y bordes de 16 px.
- El modo oscuro se mantiene, con fondo casi negro.
- La cabecera verde desaparece.
- No se carga ninguna letra propia: el modo cocina también usa la del sistema, más grande.

### Pantallas

| Archivo | Cambio |
|---|---|
| `Biblioteca.tsx` → `Inicio.tsx` | Buscador (recuerda el texto en `sessionStorage`), `FilaTableros` y `Mosaico`. Se eliminan la fila de tipos, la hoja de filtros y la cabecera verde |
| `Tablero.tsx` (nuevo) | Ruta `#/tablero/<clave>`: un número para los propios y `auto:<clave>` codificada para los automáticos. Título, cantidad de recetas, menú «⋯» con Renombrar y Eliminar en los propios, etiqueta «Automático» en los demás, y `Mosaico` |
| `Ficha.tsx` | Foto con bordes redondeados y margen. Fila de acciones: editar y compartir a la izquierda, «Guardar» a la derecha. Línea «en Cenas rápidas, Picante» si el post está en tableros. «Cocinar» fijo abajo. Ingredientes, pasos y «¿Salió bien?» se quedan en su lugar |
| `Agregar.tsx` | Chips «Guardar en (opcional)» con «+ Nuevo» al final, en el formulario de enlaces y en la subida a mano |
| `Ajustes.tsx`, `Editor.tsx`, `Evaluar.tsx` | Solo cambia el estilo |
| `Cocina.tsx` | Mismo marco que la ficha: clip con margen y bordes redondeados, flecha «Volver» en la misma esquina y «Paso 2 de 14» donde va «Ver video». El avance va sobre los botones. En los pasos sin video, el texto va centrado sobre el fondo de la app. Respeta el modo claro y el oscuro. Un temporizador que termina se avisa en una barra ancha sobre los botones, con los colores de la acción principal, «Ver paso» y cerrar |
| `main.tsx` | Rutas nuevas. La pestaña «Recetas» pasa a llamarse «Inicio» |

### Componentes nuevos

- **`Mosaico.tsx`:** recibe recetas y las acomoda (ver sección 3). Lo usan Inicio y Tablero.
- **`FilaTableros.tsx`:** fila deslizable con «+» al principio, después los tableros propios (del más nuevo al más antiguo) y al final los automáticos. Cada tablero es una miniatura cuadrada con el nombre debajo.
- **`GuardarEn.tsx`:** hoja (`<dialog>`) con los tableros propios para marcar y «Crear tablero» al final. Un tablero creado desde la hoja queda marcado de inmediato. El «+» de la fila de inicio abre una versión reducida, solo con el campo del nombre.

### Navegación

Se mantienen las tres pestañas de abajo: Inicio, Agregar y Ajustes. La animación en que la foto del mosaico crece hasta la portada de la ficha (`marcarFoto` y View Transitions) se conserva al entrar desde Inicio y desde un tablero. Al volver, Inicio recupera la posición del scroll como hoy.

El modo cocina tiene su propia ruta, `#/receta/<id>/cocinar`, así que «atrás» regresa a la ficha, con el mismo scroll y las
mismas porciones. Si la persona cambió las porciones, van al final de la ruta (`#/receta/<id>/cocinar/4`), para no perderlas
al recargar o al abrirla en otra pestaña. Lo mismo pasa con el paso (`#/receta/<id>/cocinar/4/paso/7`). Además, el equipo
recuerda por 12 horas en qué paso quedó cada receta: la ficha ofrece «Seguir en el paso 7» y «Desde el inicio», hasta que se
toca «Terminar». Si hay temporizadores corriendo, la app pregunta antes de salir, sea con la flecha, «Terminar», Escape,
«atrás» o al cerrar la página. Si la persona decide quedarse, sigue en el mismo paso y con los temporizadores andando. Cada
entrada del historial guarda desde dónde se llegó (`navegacion.ts`), para que «Volver» funcione igual después de cocinar.

Mientras se cocina:

- **Ingredientes:** el clip cede espacio a la lista, hasta un cuarto de la pantalla. Si aun así no cabe, un botón dice cuántos
  faltan («2 más ↓») y baja al tocarlo.
- **Temporizadores:** tocar uno lleva a su paso. Ahí se ve la cuenta regresiva y se cancela con su propio botón. Mientras se mira
  ese paso, el botón principal es «Volver al paso 8», y el paso guardado no cambia.
- **Al cerrar la página:** los temporizadores se guardan con el paso y siguen contando. Al volver, uno que ya terminó dice hace
  cuánto («Paso 5: listo hace 4 min»). Si el navegador deja muda la alarma hasta el próximo toque, la pantalla lo pide.
- **Varios avisos a la vez:** se juntan en uno («Pasos 5 y 7: ¡listos!»), que se abre con «Ver».
- **Alarma:** se repite cada 3 segundos hasta que se cierra el aviso, con un tope de 2 minutos. La página tiene que estar abierta.

## 3. Mosaico

### Formato

Cada receta recibe un formato (ancho/alto) de `[1, 4/5, 3/4, 2/3]`, elegido con un hash simple del código del post. Así es estable aunque se reprocese. La foto se recorta centrada (`object-fit: cover`). Si en algún recorte el plato queda cortado, se arregla eligiendo otra portada en el editor, que ya lo permite.

### Reparto

`src/comun/mosaico.ts` exporta una función pura:

```ts
acomodar(formatos: number[], anchoContenedor: number, opciones?): { columnas: number; ubicaciones: { columna: number; fila: number; filas: number }[] }
```

- **Columnas:** `max(2, floor(ancho / 200))`.
- **Altura de cada tarjeta:** `anchoColumna / formato`, más un espacio fijo para un título de 2 líneas, más el espacio entre tarjetas. Se expresa en filas de 8 px.
- **Orden:** las recetas se recorren en el orden que ya devuelve `GET /api/recetas` (`posts.orden DESC, recetas.id`): primero el post agregado más recientemente. Cada una va a la columna más corta y, si hay empate, gana la de la izquierda.

`Mosaico.tsx` mide el ancho con `ResizeObserver`, llama a `acomodar` y ubica cada `<li>` en una grilla CSS con `grid-column` y `grid-row: <fila> / span <filas>` explícitos (`grid-auto-rows: 8px`). El HTML queda en el orden real, de la más nueva a la más antigua, así que el teclado y los lectores de pantalla las recorren en ese orden.

### Tarjeta

- Foto con bordes redondeados y título debajo, cortado en 2 líneas.
- No muestra minutos ni otros datos.
- En «Para revisar» se agrega una etiqueta gris: «Incompleta» o «No es receta».

### Carga

Mientras llegan los datos se muestran tarjetas grises con brillo, con formatos de la misma lista. Como el tamaño se conoce antes de cargar la imagen, nada salta cuando llegan las fotos (`loading="lazy"`).

## 4. Errores y casos borde

- **Hoja «Guardar en…»:** la marca cambia de inmediato. Si el servidor falla, vuelve a su estado anterior y la hoja muestra el error.
- **Crear o renombrar con un nombre repetido o vacío:** el mensaje del servidor aparece junto al campo.
- **Eliminar un tablero:** se pide confirmación con «¿Eliminar el tablero «X»? Las recetas no se borran.».
- **Tablero que ya no existe:** se muestra «Este tablero ya no existe» con un botón para volver al inicio.
- **Biblioteca vacía:** se muestra la bienvenida actual con el estilo nuevo, sin fila de tableros.
- **Búsqueda:** mientras hay texto, la fila de tableros se oculta y el mosaico muestra los resultados. Si nada coincide, aparece «Ninguna receta coincide» y un botón «Borrar búsqueda».
- **Borrar un post:** sus filas en `tablero_posts` se borran solas.

## 5. Pruebas

Con `node --test`, en los archivos que ya existen:

**`pruebas/comun.test.ts`**
- Cada regla de los tableros automáticos, incluidos que un tablero vacío no aparece, que «Sin tablero» depende de que haya tableros propios y que «no_receta» solo está en «Para revisar».
- El formato a partir del código del post: siempre el mismo y siempre dentro de la lista.
- `acomodar`: número de columnas según el ancho, columna más corta con empate a la izquierda y orden de entrada conservado.

**`pruebas/servidor.test.ts`**
- Crear, listar, renombrar y eliminar tableros, incluidos el 409 por nombre repetido, el 400 por nombre vacío o largo y el 404 por tablero inexistente.
- `PUT /api/posts/:codigo/tableros`: reemplaza la lista completa y rechaza ids inexistentes sin guardar nada.
- `POST /api/posts` con `tableros`, para posts nuevos y repetidos.
- Reprocesar un post mantiene sus tableros.
- Eliminar un tablero no borra recetas. Borrar un post lo saca de sus tableros.
- `GET /api/recetas` incluye `tableros` y `creado`.

**Revisión a mano:** `npm run tipos` y `npm test`. Después, la app real en el navegador, en ancho de teléfono (390 px) y de computador (1280 px), en modo claro y oscuro, comparada con las maquetas aprobadas:

- inicio con la fila de tableros y el mosaico;
- un tablero propio y uno automático;
- la ficha con «Guardar»;
- Agregar con los chips;
- el modo cocina, con y sin video, y volver atrás con y sin temporizadores.
