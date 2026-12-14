# Recetas cocinadas

Fecha: 2026-12-14

Issue: [#7](https://github.com/royarzun/instagram-recipes-extractor/issues/7). Está hecha la parte 1, marcar y guardar. Faltan los
tableros «Cocinadas» y «Por probar», la marca sobre las fotos y el historial por fecha.

## Cómo se marca

- **Al terminar:** «Terminar» vuelve a la ficha y abre la hoja «¿La marcas como cocinada?», con la fecha de hoy y las porciones con
  que se cocinó. «Ahora no» la cierra sin guardar. Salir sin terminar no pregunta nada.
- **Desde la ficha:** el botón «Marcar como cocinada» abre la misma hoja. Se puede elegir una fecha anterior, pero no una futura.
- **Lo ya anotado:** la ficha dice «Cocinada 3 veces, la última ayer». Al abrirlo se ve cada vez con su fecha, porciones y nota, y
  tocar una permite corregirla o borrarla.

La hoja ignora los toques durante sus primeros 600 ms: el segundo toque de un doble toque en «Terminar» no debe marcar ni cerrar.
Tampoco enfoca un campo al abrirse, para que no aparezca el teclado.

## Datos

Cada vez es una fila de `cocinadas`: receta, post, título, fecha, porciones y nota.

- **La fecha es un día, sin hora ni zona** (`2026-12-14`), según el reloj de quien la marca. En UTC, algo cocinado de noche en Chile
  quedaría con la fecha del día siguiente. El servidor rechaza solo lo que es futuro en todo el mundo, porque puede estar en otra
  zona que el teléfono.
- **Volver a generar no pierde nada.** Ahí las recetas cambian de `id`, así que cada vez pasa a la receta del mismo título. Si la IA
  cambió el título y el post sigue con la misma cantidad de recetas, pasa a la que quedó en su lugar. Si no se sabe cuál es, queda
  guardada sin receta, en vez de sumarse a otra.
- **Borrar el post tampoco.** Quedan la fecha y el último título, sin receta. Hoy no se ven en ninguna pantalla: se mostrarán en el
  historial.

## API

| Ruta | Qué hace |
|---|---|
| `POST /api/recetas/:id/cocinadas` `{ fecha, porciones, nota }` | Anota una vez |
| `PUT /api/recetas/:id/cocinadas/:vez` | Corrige una vez |
| `DELETE /api/recetas/:id/cocinadas/:vez` | Borra una vez |

Las tres devuelven la receta completa, que incluye `cocinadas`, de la más nueva a la más antigua.
