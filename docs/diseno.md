# Diseño: recetas de Instagram, fáciles de cocinar

Acordado el 2026-12-13. Estado: prototipo hecho, pendiente de evaluación.

## Qué es
App web gratuita y de código abierto que cada hogar levanta en su propio equipo. Convierte posts de cocina guardados en
Instagram en fichas estándar, con un clip del video por paso. Público: personas con conocimiento técnico moderado.

## Decisiones
| Tema | Decisión |
|---|---|
| Instalación | Docker para quien usa API key. Ejecución directa (`npm start`) para quien usa la sesión de Claude Code, porque en macOS vive en el llavero y un contenedor no la lee |
| Usuarios | Sin admin en `.env`, una biblioteca sin inicio de sesión. Con admin, cuentas: él crea las demás (no hay registro abierto) y cada persona tiene su propia biblioteca, en su propia carpeta. El LLM es de la instalación y lo elige el admin. Sesión por cookie de 30 días. Diseños en Penpot, página «Diseño — Cuentas» (2026-12-15) |
| Entrada | Carga masiva con la exportación oficial (JSON); link pegado para las nuevas; Atajo de iOS si funciona al probarlo |
| Instagram | Nunca se piden contraseña ni cookies. Descarga anónima con `yt-dlp`, subida manual si falla. Avisar que los términos prohíben la recolección automatizada |
| LLM | El usuario elige: Gemini, OpenAI, Claude, OpenRouter; Ollama experimental. Debe aceptar imágenes |
| Video | Nunca se envía el video: se mandan texto, capturas numeradas (2 por segundo) y transcripción local con Whisper |
| Cuándo usar video | Primero el texto; el video si faltan pasos o si se pide |
| Ficha | Español, unidades métricas, compatible con `schema.org/Recipe`. Conserva el texto original |
| Grupos de ingredientes | Separados por propósito (masa, relleno, adobo, salsa, para servir), en orden de uso. Se respetan los grupos del post. Un ingrediente con cantidades distintas en dos partes se repite en cada una; si hay un solo total, no se reparte. Los platos de una sola parte van sin grupos |
| Datos faltantes | La IA puede estimar, siempre marcado y editable. Si la mayoría de las cantidades son estimadas, queda "incompleta" |
| Información nutricional | Teórica y por porción. El LLM da los gramos de cada ingrediente y sus valores por 100 g; la app suma y divide, porque los LLM se equivocan al sumar. Se calcula sola en las recetas completas nuevas y con un botón en las demás. Se guarda la de toda la receta: corregir las porciones solo la reparte de nuevo, y cambiar un ingrediente la invalida. Siempre dice qué cantidades supuso y qué dejó sin contar |
| Lista de compra | En cada receta se marca lo que ya se tiene, en una hoja aparte para que los ingredientes se lean limpios; vale solo para esa receta, porque una despensa común deja de ser cierta si nadie la mantiene. «Compras» junta lo que falta para las recetas elegidas y suma las cantidades de lo que se llama igual y se mide igual. Es una vista de esas marcas, no una copia: lo comprado queda marcado en su receta. Cocinarla borra sus marcas. El agua no cuenta |
| Clasificación | Receta, incompleta, no es receta. Corregible; nada se borra en silencio |
| Varias recetas por post | Una ficha por receta, enlazadas al mismo post |
| Ediciones | Se guarda sin aprobación previa; reprocesar nunca pisa lo editado a mano |
| Videos | Se conservan en el equipo (unos 11 MB cada uno), con opción de borrarlos |
| Modo cocina | Un paso a la vez, letra grande, clip en repetición sin sonido, ajuste de porciones, pantalla encendida (requiere HTTPS) |
| Tecnología | TypeScript, SQLite, `yt-dlp` y `ffmpeg` |

## Sesión de Claude Code
La app solo ejecuta `claude -p`, sin herramientas y sin leer ni guardar credenciales. Los
[términos de Anthropic](https://code.claude.com/docs/en/legal-and-compliance) no permiten que terceros canalicen
solicitudes de sus usuarios por planes de suscripción, y este caso no queda claro. Por eso **no va en la versión pública
hasta que Anthropic confirme**.

## Fuera de la primera versión
Planificación semanal, despensa, TikTok, YouTube y entrar con la cuenta de ChatGPT.

## Aprendido en el prototipo
- Los cambios de escena no bastan para ubicar pasos: con cámara fija se pierden cortes.
- `fps=2:round=down` de ffmpeg entrega cada captura 0,47 s después de lo que indica su número. Hay que compensarlo.
- El texto en pantalla y la voz traen datos que no están en el post.
- Reprocesar el mismo post cambia las estimaciones y el número de pasos (chicken tikka: de 6 a 5 porciones, de 13 a 17 pasos).
  No reprocesar sin que lo pida el usuario.
- La información nutricional de una misma receta varía entre 5 y 10 % de un cálculo a otro. Por eso se muestra redondeada y con «≈».
- El texto del post es contenido de terceros: el LLM debe correr sin herramientas.

## Criterio para seguir
- Al menos 8 de cada 10 recetas cocinables sin corregir.
- Al menos 8 de cada 10 clips muestran la acción correcta, con 1 segundo de error como máximo.
- El método funciona con al menos dos LLM distintos.

Se mide en la app: cada receta tiene "¿Salió bien?" y los resultados por modelo están en Ajustes. Cuenta desde 10 recetas y
10 clips evaluados por modelo. Las respuestas se conservan aunque se reprocese o se borre el post, para comparar modelos con
los mismos posts.

## Interfaz

- La comida es la interfaz: fotos y clips grandes sobre fondo blanco, o casi negro en modo oscuro, y negro (o blanco) para lo
  que hay que tocar primero. El modo cocina usa el mismo estilo, con letra y botones más grandes.
- La foto de una receta es el final de su último clip: suele mostrar el plato listo y sin el título encima. Se puede cambiar
  al editar.
- Cada paso lleva una foto del momento en que ocurre, y se reproduce ahí mismo al tocarla. Las fotos se conservan aunque se
  borre el video.
- Lo que calculó la IA se marca con "≈" y una leyenda, en vez de repetir "estimado" en cada línea.
