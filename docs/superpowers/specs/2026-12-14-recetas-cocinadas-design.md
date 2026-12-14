# Recetas cocinadas

Fecha: 2026-12-14

Issue: [#7](https://github.com/royarzun/instagram-recipes-extractor/issues/7). Está todo hecho, en tres partes:
marcar y guardar, los tableros con la marca sobre las fotos, y el historial.

## Cómo se marca

- **Al terminar:** «Terminar» vuelve a la ficha y abre la hoja «¿La marcas como cocinada?», con la fecha de hoy y las porciones con
  que se cocinó. «Ahora no» la cierra sin guardar. Salir sin terminar no pregunta nada.
- **Desde la ficha:** el botón «Marcar como cocinada» abre la misma hoja. Se puede elegir una fecha anterior, pero no una futura.
- **Lo ya anotado:** la ficha dice «Cocinada 3 veces, la última ayer». Al abrirlo se ve cada vez con su fecha, porciones y nota, y
  tocar una permite corregirla o borrarla.

La hoja ignora los toques durante sus primeros 600 ms: el segundo toque de un doble toque en «Terminar» no debe marcar ni cerrar.
Tampoco enfoca un campo al abrirse, para que no aparezca el teclado.

## Dónde se ve

- **Tablero «Cocinadas»:** la última cocinada primero. Incluye todo lo marcado, también lo que la IA no tomó por receta. Con la misma
  fecha, primero la receta más nueva, porque de cada vez se guarda el día y no la hora.
- **Tablero «Por probar»:** las recetas completas que nunca se han cocinado. Aparece desde que se marca la primera: antes serían
  todas, igual que Inicio. Las incompletas no están, porque ya salen en «Para revisar».
- **Marca en las fotos:** un visto en la esquina, en Inicio y en los tableros. Un lector de pantalla dice «Cocinada» después del título.
- **Historial (`#/cocinadas`):** todo lo cocinado, agrupado por día y de lo más nuevo a lo más antiguo, con las porciones y la nota.
  Cada fila lleva a su receta, y ahí se corrige o se borra. Se entra con «Ver por fecha», en el tablero «Cocinadas».
  Lo que ya no tiene receta aparece sin enlace ni foto, con «Ya no está en tu biblioteca». No se puede corregir ni borrar.
  Si no queda ninguna receta cocinada, el tablero desaparece, y al historial solo se entra por su dirección.

Los dos tableros se calculan en el navegador (`src/comun/tableros.ts`), como los demás automáticos, y no aparecen si están vacíos.
Para eso, el resumen de cada receta lleva `cocinada`, el último día en que se cocinó o `null`.

## Datos

Cada vez es una fila de `cocinadas`: receta, post, título, fecha, porciones y nota.

- **La fecha es un día, sin hora ni zona** (`2026-12-14`), según el reloj de quien la marca. En UTC, algo cocinado de noche en Chile
  quedaría con la fecha del día siguiente. El servidor rechaza solo lo que es futuro en todo el mundo, porque puede estar en otra
  zona que el teléfono.
- **Volver a generar no pierde nada.** Ahí las recetas cambian de `id`, así que cada vez pasa a la receta del mismo título. Si la IA
  cambió el título y el post sigue con la misma cantidad de recetas, pasa a la que quedó en su lugar. Si no se sabe cuál es, queda
  guardada sin receta, en vez de sumarse a otra.
- **Borrar el post tampoco.** Quedan la fecha y el último título, sin receta. Se ven en el historial.

## API

| Ruta | Qué hace |
|---|---|
| `POST /api/recetas/:id/cocinadas` `{ fecha, porciones, nota }` | Anota una vez |
| `PUT /api/recetas/:id/cocinadas/:vez` | Corrige una vez |
| `DELETE /api/recetas/:id/cocinadas/:vez` | Borra una vez |
| `GET /api/cocinadas` | Todo lo cocinado, para el historial |

Las tres primeras devuelven la receta completa, que incluye `cocinadas`, de la más nueva a la más antigua.
