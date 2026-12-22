<div align="center">

<sub>[English](README.en.md) · Español</sub>

<img src="src/web/public/icono.svg" width="128" alt="Logo de Recetas guardadas: una olla negra destapándose, con un play, sobre fondo amarillo">

# Recetas guardadas

**De los videos de cocina que guardas en Instagram, TikTok o YouTube a recetas que de verdad puedes cocinar.**

Ingredientes ordenados, pasos cortos y el momento del video en que se hace cada uno.<br>
Corre en tu equipo, con el LLM que elijas.

[![Pruebas](https://github.com/royarzun/instagram-recipes-extractor/actions/workflows/pruebas.yml/badge.svg)](https://github.com/royarzun/instagram-recipes-extractor/actions/workflows/pruebas.yml)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)

[Empezar](#empezar) · [En el celular](#en-el-celular) · [Configuración](#configuración) · [Cómo funciona](#cómo-funciona) · [Desarrollo](#desarrollo)

</div>

<p align="center">
  <img src="docs/img/demo.gif" width="300" alt="Recorrido por la app: la biblioteca, la receta de shakshuka, el modo cocina con el clip de cada paso y un temporizador, y la lista de compra con dos productos marcados">
</p>

| Tu biblioteca | La receta | Modo cocina | Compras |
|:---:|:---:|:---:|:---:|
| <img src="docs/img/inicio.png" width="200" alt="Mosaico con las fotos de las recetas, un buscador y los tableros arriba"> | <img src="docs/img/receta.png" width="200" alt="Receta de shakshuka con su foto, 30 minutos, 4 pasos y el botón Cocinar"> | <img src="docs/img/cocinar.png" width="200" alt="Paso 2 de 4 con el clip, el texto en letra grande, un temporizador de 12 minutos y los ingredientes del paso"> | <img src="docs/img/compras.png" width="200" alt="Lista de compra con las cantidades de dos recetas sumadas"> |

<sub>Capturas de la app con recetas e ilustraciones de demostración.</sub>

## Qué hace

- **Arma la receta por ti.** Pegas el enlace y lee el texto, el video y la voz. Entrega todo en español y con medidas métricas.
- **Muestra cada paso.** Si la acción se ve en el video, el paso trae ese clip.
- **Te acompaña al cocinar.** Un paso a la vez, letra grande, temporizadores y cantidades según las porciones.
- **Prepara la compra.** Marcas lo que tienes en casa y junta lo que falta de varias recetas en una sola lista.
- **Estima la nutrición.** Calorías y nutrientes aproximados por porción.
- **Ordena tu biblioteca.** Buscador, tableros y un historial de lo que has cocinado.
- **No te encierra.** Todo se puede corregir, y cada receta se exporta como [`schema.org/Recipe`](https://schema.org/Recipe).

Lo que no estaba en el post y calculó la IA se marca con **≈**, para que sepas qué revisar.

> [!NOTE]
> Es un prototipo para uso personal o de tu casa. Sin configurar nada es una sola biblioteca; con una cuenta de admin,
> cada persona tiene su cuenta y su biblioteca. Ver [Cuentas](#cuentas).

## Empezar

Necesitas la API key de al menos un LLM que acepte imágenes:
[Gemini](https://aistudio.google.com/apikey), [OpenAI](https://platform.openai.com/api-keys),
[Claude](https://platform.claude.com/settings/keys) u [OpenRouter](https://openrouter.ai/keys).
También puedes usar [Ollama](https://ollama.com) en tu equipo, de forma experimental.

```sh
git clone https://github.com/royarzun/instagram-recipes-extractor.git
cd instagram-recipes-extractor
cp .env.example .env    # ábrelo y pega tu API key
```

Después elige una de las dos formas.

### Con Docker

Solo necesitas [Docker](https://docs.docker.com/get-started/get-docker/).

```sh
docker compose up -d
```

<details>
<summary>Sin clonar el repositorio, con la imagen publicada</summary>

Cada versión publica una imagen para Intel y Apple Silicon. Basta un archivo `.env` como
[`.env.example`](.env.example) en la carpeta donde estés:

```sh
docker run -d --name recetas --restart unless-stopped \
  -p 127.0.0.1:3210:3210 --env-file .env -v recetas:/datos \
  ghcr.io/royarzun/instagram-recipes-extractor:latest
```

</details>

### Sin Docker

Necesitas [Node](https://nodejs.org) 24 o superior, [ffmpeg](https://ffmpeg.org) y
[uv](https://docs.astral.sh/uv/getting-started/installation/), que se encarga de `yt-dlp` y de Whisper.

```sh
npm install
npm start
```

### Tu primera receta

1. Abre <http://localhost:3210> y entra a **Agregar**.
2. Pega uno o varios enlaces de Instagram, TikTok o YouTube y toca **Agregar**. Un enlace de otro sitio con video se intenta
   leer igual. Cada receta muestra de dónde salió, con el enlace al original.
3. Espera a que diga «Lista». La primera vez tarda más, porque se descarga el modelo que transcribe el audio.

Si un post es privado o la red no deja leerlo, usa **Subir a mano** con el texto, el video o ambos.

## En el celular

**Con [Tailscale](https://tailscale.com/kb/1312/serve) (recomendado).** Funciona también fuera de casa y usa HTTPS, que el
navegador exige para mantener la pantalla encendida mientras cocinas. Con Tailscale en el equipo y en el teléfono:

```sh
tailscale serve --bg 3210
```

El comando muestra la dirección que debes abrir en el teléfono.

**Por la red de tu casa.** Agrega esto a `.env`, reinicia y abre `http://IP-DE-TU-EQUIPO:3210`:

```sh
RECETAS_HOST=0.0.0.0
RECETAS_ADMIN_USUARIO=tu-nombre
RECETAS_ADMIN_CONTRASENA=elige-una-larga
```

La app mostrará su portada y pedirá iniciar sesión.

Instálala como app: en iPhone, **Compartir → Agregar a inicio**; en Android, **⋮ → Instalar app**. Así se abre a
pantalla completa, con su ícono, y muestra las recetas que ya viste aunque el equipo esté apagado. Para eso necesita HTTPS:
entra por Tailscale. En Android, además, aparece al **compartir** un post desde Instagram, TikTok o YouTube, y lo deja listo para agregar.

> [!WARNING]
> No publiques la app directamente en internet. Está pensada para tu equipo, tu red o una red privada como Tailscale.

## Cuentas

Con `RECETAS_ADMIN_USUARIO` y `RECETAS_ADMIN_CONTRASENA` en `.env`, la app pide iniciar sesión. Quien administra entra con
esos datos y, en **Ajustes → Personas**, crea las cuentas de los demás. Cada persona tiene su propia biblioteca: recetas,
tableros, compras, historial y videos.

- Al crear una cuenta, o al restablecer su contraseña, la app da una contraseña temporal para entregársela. La persona elige
  una propia la primera vez que entra.
- El LLM y su modelo son de toda la instalación: solo quien administra los cambia.
- La contraseña del admin manda desde `.env`: para cambiarla, edítala ahí y reinicia. Eso cierra sus sesiones abiertas.
- La sesión dura 30 días desde la última vez que se usó. Tras 5 intentos fallidos hay que esperar un minuto.
- Las recetas que tenías antes de activar las cuentas quedan en la biblioteca del admin.
- Sin cuenta de admin, la app funciona como siempre: sin inicio de sesión y con una sola biblioteca.

Si venías usando `RECETAS_CONTRASENA`, sigue funcionando: entra con el usuario `admin` y esa contraseña. Cámbiala por las
variables nuevas cuando puedas.

## Configuración

Todo va en el archivo `.env`. Reinicia la app para aplicar los cambios; con Docker, repite `docker compose up -d`.

| Variable | Para qué sirve | Valor inicial |
|---|---|---|
| `GEMINI_API_KEY` | Usar Gemini | |
| `OPENAI_API_KEY` | Usar OpenAI | |
| `ANTHROPIC_API_KEY` | Usar Claude | |
| `OPENROUTER_API_KEY` | Usar OpenRouter | |
| `OLLAMA_URL` | Usar Ollama. Con Docker: `http://host.docker.internal:11434` | |
| `RECETAS_HOST` | Desde dónde se puede entrar. `0.0.0.0` abre la app a tu red | `127.0.0.1` |
| `RECETAS_PUERTO` | Puerto | `3210` |
| `RECETAS_ADMIN_USUARIO` | Usuario de quien administra. Ver [Cuentas](#cuentas) | `admin` |
| `RECETAS_ADMIN_CONTRASENA` | Su contraseña. Sin ella, la app no pide iniciar sesión | Sin cuentas |
| `WHISPER_MODELO` | Modelo que transcribe el audio. Uno más grande es más preciso y más lento | `small` |
| `YTDLP` | Ruta a tu propio `yt-dlp` | La última versión, con `uvx` |
| `RECETAS_DATOS` | Carpeta de los datos. Solo sin Docker | `datos/` |

El LLM y el modelo se eligen en **Ajustes**. Gemini y Claude ya traen uno sugerido; con los demás tienes que elegirlo.

> [!IMPORTANT]
> Las conexiones por API key todavía no se han probado con una clave real. Si una falla, abre un
> [issue](https://github.com/royarzun/instagram-recipes-extractor/issues) con el mensaje de error, sin incluir tu clave.

### Ollama en tu equipo

Sirve para probar gratis y sin que nada salga de tu equipo. Los modelos que caben en un computador personal arman recetas
bastante peores que los grandes, así que para el uso diario conviene una API key.

1. Instala [Ollama](https://ollama.com) y baja un modelo de visión. Elige uno *instruct*, que no gasta tiempo «pensando»:

   ```sh
   ollama pull qwen2.5vl:7b
   ```

2. Arranca Ollama con más contexto que el de fábrica, porque cada receta lleva varias imágenes grandes:

   ```sh
   OLLAMA_CONTEXT_LENGTH=32768 OLLAMA_FLASH_ATTENTION=1 OLLAMA_KV_CACHE_TYPE=q8_0 ollama serve
   ```

3. Agrega `OLLAMA_URL=http://localhost:11434` a `.env` (con Docker, `http://host.docker.internal:11434`), reinicia y elige el
   modelo en **Ajustes**.

Medido con `qwen2.5vl:7b` en un Mac M1 Max de 32 GB, sobre 13 posts que ya había armado un modelo grande: unos 2,5 minutos por
post; 8 de 13 con una receta válida (los demás se repiten sin terminar), y en esos encontró el 59 % de los ingredientes y marcó
todos como estimados, así que la mayoría queda «incompleta». Para medir otro modelo, usa `scripts/comparar.ts` (ver
[Desarrollo](#desarrollo)).

## Cómo funciona

```mermaid
flowchart LR
    A[Enlace de Instagram, TikTok o YouTube] --> B[yt-dlp<br>texto y video]
    B --> C[ffmpeg<br>capturas numeradas]
    B --> D[Whisper<br>transcripción]
    B -->|texto| E[LLM]
    C --> E
    D --> E
    E --> F[Receta<br>con un clip por paso]
    subgraph equipo [En tu equipo]
        B
        C
        D
        F
    end
```

El LLM no recibe el video: recibe hasta dos capturas por segundo, cada una con su número. Para cada paso responde en qué
capturas se ve la acción, y la app convierte esos números en un clip.

Si desmarcas **Analizar siempre el video**, primero prueba solo con el texto y usa el video si faltan datos. Es más rápido y
gasta menos.

Las decisiones detrás de esto, lo medido y lo aprendido están en el [caso de estudio](docs/caso-de-estudio.md).

### Qué sale de tu equipo

| | Se envía al LLM que elegiste |
|---|---|
| Texto del post, capturas del video y transcripción | Sí, para armar la receta |
| Ingredientes y pasos | Sí, para estimar la nutrición |
| Archivo de video y audio | No |
| Tus tableros, tu historial con sus notas y tus compras | No |

Si usas Ollama en tu propio equipo, nada de esto sale.

## Tus datos

Las recetas, las fotos y los videos quedan en tu equipo: en la carpeta `datos/` o, con Docker, en el volumen `recetas`. Con
[cuentas](#cuentas), la biblioteca del admin está ahí mismo, la de cada persona en `personas/<número>/` y las cuentas en
`cuentas.db`.

**Respaldar.** Sin Docker, detén la app y copia la carpeta `datos/`. Con Docker:

```sh
docker compose stop
docker compose cp recetas:/datos ./respaldo
docker compose start
```

**Actualizar.** Haz un respaldo y después:

```sh
git pull
docker compose up -d --build    # con Docker
npm install && npm start        # sin Docker
```

> [!CAUTION]
> `docker compose down -v` borra el volumen, y con él todas tus recetas.

## Problemas comunes

| Qué pasa | Qué hacer |
|---|---|
| «Instagram no dejó leer este post sin iniciar sesión» (o TikTok, YouTube, el sitio) | Puede ser privado o un bloqueo temporal. Prueba más tarde o usa **Subir a mano** |
| «Falta instalar "uvx"», «"uv"» o «"ffmpeg"» | Instala los requisitos de [Sin Docker](#sin-docker) y vuelve a abrir la terminal |
| «No hay ningún LLM configurado» | Agrega una API key a `.env` y reinicia |
| «No respetó el formato de receta» | Elige otro modelo en **Ajustes**. Debe aceptar imágenes |
| Con Ollama, la respuesta sale mal, cortada o «se repitió sin terminar» | Arranca Ollama con más contexto, como en [Ollama en tu equipo](#ollama-en-tu-equipo), o prueba otro modelo |
| La pantalla del teléfono se apaga al cocinar | Entra por HTTPS, por ejemplo con [Tailscale](#en-el-celular) |
| Docker avisa «abierta a la red y sin inicio de sesión» | Es normal: lo dice desde dentro del contenedor. Solo se abre a tu red si cambias `RECETAS_HOST` |
| Nadie recuerda la contraseña de una persona | Quien administra la restablece en **Ajustes → Personas** |
| Quien administra olvidó su contraseña | Cámbiala en `.env` y reinicia |

## Uso responsable

- La app lee posts públicos sin iniciar sesión y nunca pide tu contraseña ni tus cookies de ninguna red. Aun así, los
  términos de [Instagram](https://help.instagram.com/581066165581870), TikTok y YouTube prohíben la recolección automatizada. Úsala bajo tu responsabilidad,
  con posts que guardaste para ti.
- Las recetas, fotos y videos son de quienes los publicaron. No los redistribuyas sin permiso.
- La IA se equivoca. Revisa lo marcado con ≈, sobre todo si hay alergias. La información nutricional es una estimación teórica
  y no reemplaza la indicación de un profesional.

## Desarrollo

Está hecha en TypeScript: React y Vite en la interfaz, Hono en el servidor y el SQLite que trae Node.

```sh
npm install
npm run dev        # servidor, en el puerto 3210
npm run dev:web    # interfaz con recarga, en otra terminal
npm test
npm run tipos
```

```text
src/
├── comun/       lógica compartida: porciones, compras, nutrición
├── servidor/    API, base de datos, cola de posts y conexión con los LLM
└── web/         interfaz
pruebas/         pruebas, sin red ni LLM; necesitan ffmpeg
scripts/         transcripción y datos de desarrollo
docs/            decisiones de diseño
```

**Datos para desarrollar.** `npm run dev` usa tu carpeta `datos/`. Para no tocar tus recetas, trabaja sobre una copia:

```sh
npm run semilla:guardar   # copia datos/ a semilla/; sirve con la app abierta
npm run dev:semilla       # abre el servidor sobre datos-dev/
npm run semilla:cargar    # devuelve datos-dev/ al estado de la semilla
```

Git ignora `datos/`, `semilla/` y `datos-dev/`, porque traen contenido de terceros.

**Datos de demostración.** `npm run demo` crea `datos-demo/` con ocho recetas, ilustraciones y videos propios, y abre la app
sobre esa carpeta. No necesita LLM ni Instagram, y es lo que se usa para las capturas y el GIF de este README.

**Producción local.** Para usar la app a diario mientras la desarrollas, deja una copia estable en Docker, separada de esta
carpeta: corre lo que está en `main`, con su propio `.env.produccion`, su propio volumen de datos y el puerto 3200.

```sh
cp .env.example .env.produccion   # tus API keys y la cuenta del admin: queda abierta a tu red
npm run publicar                  # construye origin/main y la deja corriendo en http://localhost:3200
npm run publicar -- v0.2.0        # u otra referencia
```

Publicar arma la imagen con `git archive`, así que lo que no esté en esa referencia no entra, y tus datos de producción
siguen intactos. Si existe `proveedores-locales/Dockerfile`, se agrega encima de la imagen. Para llevar tus recetas actuales
a producción la primera vez, con la app de desarrollo detenida y antes de `npm run publicar`:

```sh
docker compose -f docker-compose.produccion.yml run --rm --no-deps --user root -v "$PWD/datos:/origen:ro" \
  --entrypoint sh recetas -c 'cp -a /origen/. /datos/ && chown -R node:node /datos'
```

Para verla desde el celular, abre `http://IP-DE-TU-EQUIPO:3200` o publícala en Tailscale. Tailscale solo da HTTPS en los
puertos 443, 8443 y 10000, así que conviene repartirlos así (el 443 suele estar ocupado por otro servicio del equipo):

```sh
tailscale serve --bg --https=8443 http://127.0.0.1:3200    # producción: la que se usa y se instala en el celular
tailscale serve --bg --https=10000 http://127.0.0.1:3210   # desarrollo, para probar cambios en el teléfono
tailscale serve status                                     # muestra las direcciones
```

Quedan en `https://TU-EQUIPO.TU-TAILNET.ts.net:8443` y `:10000`, solo dentro de tu tailnet, y se mantienen aunque reinicies
el equipo. Para quitar una: `tailscale serve --https=8443 off`. Para respaldarla, usa los comandos de
[Tus datos](#tus-datos) agregando `-f docker-compose.produccion.yml` a cada `docker compose`.

**Agregar un LLM.** Si usa la API de *chat completions* de OpenAI, basta una línea en
[`src/servidor/llm/index.ts`](src/servidor/llm/index.ts). Si no, implementa la interfaz de
[`proveedor.ts`](src/servidor/llm/proveedor.ts).

**Comparar modelos.** Antes de cambiar de LLM en **Ajustes**, puedes ver cómo le va con los posts que ya tienes. El script los
vuelve a procesar con otro modelo, sin tocar la base, y los compara con lo guardado: formato, tiempo, clase, ingredientes en
común, pasos y solape de los clips. Úsalo sobre una copia:

```sh
cp -R datos /tmp/datos-comparar
RECETAS_DATOS=/tmp/datos-comparar node scripts/comparar.ts --proveedor ollama --modelo qwen2.5vl:7b --json resultado.json
```

Coincidir con la referencia no garantiza que la receta esté bien; para eso está «¿Salió bien?» en cada receta.

Antes de proponer un cambio, revisa las [decisiones de diseño](docs/diseno.md) y comprueba que pasen `npm test` y
`npm run tipos`.

## Licencia

[MIT](LICENSE) para el código. No cubre las recetas, fotos ni videos que importes.
