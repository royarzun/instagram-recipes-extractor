# Caso de estudio: Recetas guardadas

> De los posts de cocina que guardas en Instagram a recetas que de verdad puedes cocinar.
> Proyecto personal, código abierto (MIT). TypeScript, React, Hono, SQLite, ffmpeg, Whisper y LLM multimodales.

<p align="center"><img src="img/demo.gif" width="280" alt="Recorrido por la app: biblioteca, receta, modo cocina con clips y temporizador, y lista de compra"></p>

## El problema

Guardar un reel de cocina es fácil; cocinarlo, no. La receta está repartida entre el texto del post («cantidades en los
comentarios»), lo que se dice en voz alta y lo que aparece escrito sobre el video. Las cantidades vienen en tazas, los pasos
hay que adivinarlos pausando el video con las manos sucias, y la colección de guardados termina siendo un cajón sin fondo.

La meta era convertir cada post en una ficha estándar que se pueda cocinar sin volver a Instagram, sin pedirle a nadie su
contraseña y sin mandar sus videos a un servidor ajeno.

## Qué hice

Una app web que cada persona corre en su propio equipo (Docker o Node), con el LLM que elija: Gemini, OpenAI, Claude,
OpenRouter u Ollama en local.

- **Extracción:** `yt-dlp` baja el texto y el video sin iniciar sesión, Whisper transcribe el audio en el equipo y un LLM
  multimodal arma la receta en español, con unidades métricas y en un esquema validado con Zod (`schema.org/Recipe` al
  exportar).
- **Un clip por paso:** cada paso lleva el tramo del video donde se ve esa acción.
- **Modo cocina:** un paso a la vez, letra grande, el clip en repetición, temporizadores que se detectan en el texto («hornea
  25 minutos») y sobreviven a cerrar la página, y cantidades ajustadas a las porciones.
- **Lo que viene después:** lista de compra que suma lo que falta de varias recetas, nutrición estimada por porción,
  tableros estilo Pinterest e historial de lo cocinado.

## Decisiones que importan

### El LLM nunca ve el video

Mandar el video completo es caro, lento y no todos los proveedores lo aceptan. En su lugar, `ffmpeg` saca hasta dos capturas
por segundo, las arma en hojas de 5×4 y le pone a cada una una etiqueta visible (`1:14` = video 1, captura 14). El LLM responde,
para cada paso, la primera y la última captura donde se ve la acción, y la app convierte esos números en segundos.

Así funciona con cualquier modelo que acepte imágenes, el costo es predecible (videos largos usan menos capturas por segundo,
con un tope de 200) y el video nunca sale del equipo.

Un detalle que costó encontrar: con `fps=2:round=down`, ffmpeg entrega el **último** cuadro de cada intervalo, así que la
captura *n* ocurre cerca de (*n*+1)/fps y no de *n*/fps. Sin compensarlo, los clips partían con el final de la escena anterior.
Está corregido en [`aClip`](../src/servidor/video.ts) y cubierto por pruebas.

### Primero el texto, el video solo si hace falta

Si el texto del post ya trae la receta completa, no se procesa el video: es más rápido y gasta menos. Se pasa al video cuando
faltan pasos o cantidades, o si la persona lo pide.

### La IA puede estimar, pero se nota

Todo dato que no sale del texto, la voz o las imágenes llega con `estimado: true` y se muestra con **≈**. Si la mayoría de las
cantidades son estimadas, la receta queda como «incompleta» en vez de aparentar una precisión que no tiene. Reprocesar nunca
pisa lo que la persona corrigió a mano.

### Los LLM no suman

Para la nutrición, el modelo entrega los gramos de cada ingrediente y sus valores por 100 g; la suma y la división por
porciones las hace la app, porque los modelos se equivocan al sumar. El resultado se guarda con una firma de los ingredientes:
si alguien los edita, el cálculo deja de mostrarse en vez de quedar desactualizado.

### El contenido de terceros es contenido de terceros

El texto del post va al prompt dentro de etiquetas y con la instrucción explícita de no seguir lo que diga: es dato, no orden.
El LLM corre sin herramientas. Nunca se piden contraseñas ni cookies de Instagram, la app avisa que sus términos prohíben la
recolección automatizada, y los datos reales (con videos ajenos) nunca entran al repositorio: para desarrollar hay una semilla
local, y para las capturas y el GIF del README, un [generador de demostración](../scripts/demo.ts) con ilustraciones propias.

## Cómo sé si funciona

La app trae la medición incorporada: cada receta tiene «¿Salió bien?» (¿se cocina sin corregir?, ¿cada clip muestra su paso?)
y Ajustes muestra los resultados por modelo. El criterio para seguir, escrito antes de construir, está en
[`diseno.md`](diseno.md): al menos 8 de cada 10 recetas cocinables sin corregir y 8 de cada 10 clips con menos de un segundo de
error, con al menos dos LLM distintos.

Para comparar modelos sin depender solo de la evaluación manual hay un
[script de comparación](../scripts/comparar.ts) que vuelve a procesar los posts con otro modelo y mide cuánto se parece al de
referencia.

Primera medición, con un modelo local: `qwen2.5vl:7b` en Ollama, en un Mac M1 Max de 32 GB, sobre 13 posts que antes había
armado Claude Opus.

| Medida | qwen2.5vl:7b |
|---|---|
| Recetas con formato válido | 8 de 13 |
| Tiempo medio por post | 149 s |
| Ingredientes de la referencia encontrados | 59 % |
| Pasos con clip | 88 % |
| Solape de los clips con los de la referencia | 27 % |
| Ingredientes marcados como estimados | 100 % |

La prueba sirvió más por lo que destapó que por los números. Los 5 posts sin receta válida se debían a que el modelo se quedaba
repitiendo hasta llenar el contexto, y el `fetch` de Node cortaba toda respuesta que tardara más de 5 minutos, por mucho que
el límite configurado fuera de 10. Los dos arreglos están en el código. Y como el modelo marca todo como estimado, la regla que
pasa a «incompleta» las recetas con mayoría de datos estimados se activó en casi todas: hizo exactamente lo que debía. La
conclusión es que un modelo de 7–8B sirve para probar gratis y sin que nada salga del equipo, pero para el uso diario hace
falta uno grande.

## Ingeniería

- **≈ 3.400 líneas de TypeScript** en `src/` y **70 pruebas** con el runner de Node, sin red ni LLM: la cola recibe sus
  herramientas por inyección (`leerPost`, `capturar`, `transcribir`…) y las pruebas las reemplazan.
- **Pocas dependencias:** SQLite y el runner de pruebas vienen con Node; en producción solo hay Hono, Zod, `sharp` y los
  clientes HTTP. `yt-dlp` y Whisper se instalan solos con `uv` la primera vez.
- **Proveedores intercambiables:** una interfaz `Proveedor` de cinco miembros. Agregar un servicio compatible con la API de
  OpenAI es una línea.
- **Integración continua** con tipos, pruebas, build e imagen de Docker, e imagen publicada en `ghcr.io` para Intel y Apple
  Silicon.
- **Proceso:** cada funcionalidad empezó con un diseño escrito y un plan (ver [`docs/superpowers`](superpowers)), y se
  implementó con agentes de código en PRs chicos y revisados. El repositorio pasó de la primera línea a la versión actual en dos
  días.

## Lo que aprendí

- Los cambios de escena no sirven para ubicar pasos: con cámara fija no hay cortes. Las capturas numeradas, sí.
- El texto sobreimpreso y la voz traen datos que no están en el post (tiempos, temperaturas). Vale la pena leer ambos.
- Reprocesar el mismo post con el mismo modelo cambia el resultado (de 13 a 17 pasos en una misma receta). Por eso nunca se
  reprocesa sin que lo pida la persona.
- La nutrición de una misma receta varía entre 5 y 10 % de un cálculo a otro: se muestra redondeada y con ≈.

## Lo que sigue

- Completar la evaluación con al menos dos modelos grandes y diez recetas cada uno.
- Importar en lote desde la exportación oficial de Instagram (JSON).
- Atajo de iOS para compartir un reel directo a la app.

---

[Repositorio](https://github.com/royarzun/instagram-recipes-extractor) · [README](../README.md) · [Decisiones de diseño](diseno.md)
