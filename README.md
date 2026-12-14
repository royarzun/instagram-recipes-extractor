# Recetas guardadas

Convierte posts de cocina de Instagram en recetas ordenadas: ingredientes separados por propósito, pasos cortos y el
momento exacto del video donde se ve cada uno. Corre en tu equipo, con el LLM que elijas.

## Instalación

Copia `.env.example` como `.env` y agrega la API key de al menos un LLM.

**Con Docker**

```
docker compose up -d
```

**Sin Docker:** necesitas [Node](https://nodejs.org) 24 o superior, [ffmpeg](https://ffmpeg.org) y
[uv](https://docs.astral.sh/uv/).

```
npm install
npm start
```

Abre <http://localhost:3210>. El primer post tarda más, porque se descargan `yt-dlp` y el modelo que transcribe el audio.

## LLM

| LLM | Variable | Probado |
|---|---|---|
| Gemini | `GEMINI_API_KEY` | No |
| OpenAI | `OPENAI_API_KEY` | No |
| Claude | `ANTHROPIC_API_KEY` | No |
| OpenRouter | `OPENROUTER_API_KEY` | No |
| Ollama (experimental) | `OLLAMA_URL` | No |

El proveedor y el modelo se eligen en Ajustes. El modelo tiene que aceptar imágenes. Al LLM se le envían el texto del post,
capturas del video y la transcripción; el video nunca sale de tu equipo. Con Ollama, sube el contexto del modelo: un video
de un minuto son unas siete imágenes grandes.

## Desde el celular

Define `RECETAS_HOST=0.0.0.0` y `RECETAS_CONTRASENA` en `.env`, reinicia y abre `http://IP-DE-TU-EQUIPO:3210` desde la misma
red. En iPhone, "Agregar a inicio" la deja como una app.

Para que la pantalla no se apague mientras cocinas, el navegador exige HTTPS. Una forma es
[Tailscale](https://tailscale.com/kb/1312/serve) con `tailscale serve 3210`, que además permite entrar desde fuera de casa.

## Antes de usarla

- La app lee posts públicos sin iniciar sesión, y nunca pide tu contraseña ni tus cookies. Aun así, los
  [términos de Instagram](https://help.instagram.com/581066165581870) prohíben la recolección automatizada. Úsala bajo tu
  responsabilidad, con posts que guardaste para ti.
- Puede dejar de funcionar cuando Instagram cambie. En ese caso, o si un post es privado, usa "Subir a mano".
- Revisa lo marcado como "estimado": no estaba en el post, lo calculó la IA.

## Datos

Sin Docker, todo queda en la carpeta `datos/`: para respaldar, detén la app y cópiala. Con Docker está en el volumen `recetas`.

## Desarrollo

```
npm run dev       # servidor
npm run dev:web   # interfaz, con recarga
npm test
npm run tipos
```

Para desarrollar con tus recetas sin tocar `datos/`, guarda una semilla y trabaja sobre una copia en `datos-dev/`:

```
npm run semilla:guardar   # copia datos/ a semilla/ (sirve con la app corriendo)
npm run dev:semilla       # servidor sobre datos-dev/; la llena con la semilla si está vacía
npm run semilla:cargar    # vuelve datos-dev/ al estado de la semilla
```

`semilla/` y `datos-dev/` no se suben al repo.

Las decisiones de diseño están en [docs/diseno.md](docs/diseno.md).
