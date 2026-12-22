<div align="center">

<sub>English · [Español](README.md)</sub>

<img src="src/web/public/icono.svg" width="128" alt="Recetas guardadas logo: a black pot with its lid lifting off and a play button, on a yellow background">

# Recetas guardadas

**From the cooking videos you save on Instagram, TikTok or YouTube to recipes you can actually cook.**

Tidy ingredients, short steps, and the moment in the video where each one happens.<br>
Runs on your own machine, with the LLM of your choice.

[![Tests](https://github.com/royarzun/instagram-recipes-extractor/actions/workflows/pruebas.yml/badge.svg)](https://github.com/royarzun/instagram-recipes-extractor/actions/workflows/pruebas.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Getting started](#getting-started) · [On your phone](#on-your-phone) · [Configuration](#configuration) · [How it works](#how-it-works) · [Development](#development)

</div>

| Your library | The recipe | Cooking mode | Shopping |
|:---:|:---:|:---:|:---:|
| <img src="docs/img/inicio.png" width="200" alt="Grid of recipe photos, with a search box and boards at the top"> | <img src="docs/img/receta.png" width="200" alt="Shakshuka recipe with its photo, 30 minutes, 4 steps and the Cook button"> | <img src="docs/img/cocinar.png" width="200" alt="Step 2 of 4 with its clip, large text, a 12-minute timer and the ingredients for that step"> | <img src="docs/img/compras.png" width="200" alt="Shopping list adding up the quantities from two recipes"> |

<sub>Screenshots of the app with demo recipes and illustrations. The interface is in Spanish.</sub>

## What it does

- **Builds the recipe for you.** Paste the link and it reads the caption, the video and the voiceover. The output is in
  Spanish, with metric units.
- **Shows every step.** If the action is visible in the video, the step comes with that clip.
- **Keeps you company while you cook.** One step at a time, large text, timers, and quantities scaled to your servings.
- **Gets the shopping ready.** Tick what you already have at home and it gathers what's missing from several recipes into
  a single list.
- **Estimates nutrition.** Approximate calories and nutrients per serving.
- **Organizes your library.** Search, boards, and a log of what you've cooked.
- **Doesn't lock you in.** Everything is editable, and every recipe exports as [`schema.org/Recipe`](https://schema.org/Recipe).

Anything that wasn't in the post and was filled in by the AI is marked with **≈**, so you know what to double-check.

> [!NOTE]
> This is a prototype for personal or household use. Out of the box it's a single library; with an admin account, each
> person gets their own account and library. See [Accounts](#accounts).

## Getting started

You need an API key for at least one LLM that accepts images:
[Gemini](https://aistudio.google.com/apikey), [OpenAI](https://platform.openai.com/api-keys),
[Claude](https://platform.claude.com/settings/keys) or [OpenRouter](https://openrouter.ai/keys).
You can also use [Ollama](https://ollama.com) on your machine, as an experimental option.

```sh
git clone https://github.com/royarzun/instagram-recipes-extractor.git
cd instagram-recipes-extractor
cp .env.example .env    # open it and paste your API key
```

Then pick one of the two ways below.

### With Docker

All you need is [Docker](https://docs.docker.com/get-started/get-docker/).

```sh
docker compose up -d
```

<details>
<summary>Without cloning the repository, using the published image</summary>

Every release publishes an image for Intel and Apple Silicon. All you need is a `.env` file like
[`.env.example`](.env.example) in your current folder:

```sh
docker run -d --name recetas --restart unless-stopped \
  -p 127.0.0.1:3210:3210 --env-file .env -v recetas:/datos \
  ghcr.io/royarzun/instagram-recipes-extractor:latest
```

</details>

### Without Docker

You need [Node](https://nodejs.org) 24 or later, [ffmpeg](https://ffmpeg.org) and
[uv](https://docs.astral.sh/uv/getting-started/installation/), which takes care of `yt-dlp` and Whisper.

```sh
npm install
npm start
```

### Your first recipe

1. Open <http://localhost:3210> and go to **Agregar** (Add).
2. Paste one or more Instagram, TikTok or YouTube links and tap **Agregar**. A link from another site with a video is
   tried anyway. Each recipe shows where it came from, linking to the original.
3. Wait until it says «Lista» (Ready). The first time takes longer, because it downloads the model that transcribes the audio.

If a post is private or the network won't let it be read, use **Subir a mano** (Upload manually) with the caption, the video,
or both.

## On your phone

**With [Tailscale](https://tailscale.com/kb/1312/serve) (recommended).** It also works away from home and uses HTTPS, which
the browser requires to keep the screen on while you cook. With Tailscale on both your computer and your phone:

```sh
tailscale serve --bg 3210
```

The command prints the address to open on your phone.

**Over your home network.** Add this to `.env`, restart, and open `http://YOUR-COMPUTER-IP:3210`:

```sh
RECETAS_HOST=0.0.0.0
RECETAS_ADMIN_USUARIO=your-name
RECETAS_ADMIN_CONTRASENA=pick-a-long-one
```

The app will show its landing page and ask you to sign in.

On iPhone, **Share → Add to Home Screen** turns it into an app.

> [!WARNING]
> Don't expose the app directly to the internet. It's meant for your computer, your network, or a private network such as
> Tailscale.

## Accounts

With `RECETAS_ADMIN_USUARIO` and `RECETAS_ADMIN_CONTRASENA` in `.env`, the app asks you to sign in. The admin signs in with
those credentials and creates everyone else's accounts in **Ajustes → Personas** (Settings → People). Each person gets
their own library: recipes, boards, shopping list, history and videos.

- When an account is created, or its password is reset, the app shows a temporary password to hand over. The person picks
  their own the first time they sign in.
- The LLM and its model belong to the whole installation: only the admin changes them.
- The admin's password lives in `.env`: to change it, edit it there and restart. That ends their open sessions.
- A session lasts 30 days since it was last used. After 5 failed attempts you have to wait a minute.
- The recipes you had before turning accounts on stay in the admin's library.
- Without an admin account, the app works as always: no sign-in and a single library.

If you were using `RECETAS_CONTRASENA`, it still works: sign in as `admin` with that password. Switch to the new variables
when you can.

## Configuration

Everything goes in the `.env` file. Restart the app to apply changes; with Docker, run `docker compose up -d` again.

| Variable | What it's for | Default |
|---|---|---|
| `GEMINI_API_KEY` | Use Gemini | |
| `OPENAI_API_KEY` | Use OpenAI | |
| `ANTHROPIC_API_KEY` | Use Claude | |
| `OPENROUTER_API_KEY` | Use OpenRouter | |
| `OLLAMA_URL` | Use Ollama. With Docker: `http://host.docker.internal:11434` | |
| `RECETAS_HOST` | Where the app can be reached from. `0.0.0.0` opens it to your network | `127.0.0.1` |
| `RECETAS_PUERTO` | Port | `3210` |
| `RECETAS_ADMIN_USUARIO` | Admin username. See [Accounts](#accounts) | `admin` |
| `RECETAS_ADMIN_CONTRASENA` | Admin password. Without it, the app doesn't ask you to sign in | No accounts |
| `WHISPER_MODELO` | Model that transcribes the audio. A bigger one is more accurate and slower | `small` |
| `YTDLP` | Path to your own `yt-dlp` | Latest version, via `uvx` |
| `RECETAS_DATOS` | Data folder. Only without Docker | `datos/` |

The LLM and model are chosen in **Ajustes** (Settings). Gemini and Claude come with a suggested model; for the others you
have to pick one.

> [!IMPORTANT]
> The API key connections haven't been tested with a real key yet. If one fails, open an
> [issue](https://github.com/royarzun/instagram-recipes-extractor/issues) with the error message, without your key.

## How it works

```mermaid
flowchart LR
    A[Instagram, TikTok or YouTube link] --> B[yt-dlp<br>caption and video]
    B --> C[ffmpeg<br>numbered frames]
    B --> D[Whisper<br>transcript]
    B -->|caption| E[LLM]
    C --> E
    D --> E
    E --> F[Recipe<br>with a clip per step]
    subgraph equipo [On your machine]
        B
        C
        D
        F
    end
```

The LLM never gets the video: it gets up to two frames per second, each one labeled with its number. For every step it
answers which frames show the action, and the app turns those numbers into a clip.

If you untick **Analizar siempre el video** (Always analyze the video), it first tries with the caption alone and only uses
the video when something is missing. That's faster and cheaper.

### What leaves your machine

| | Sent to the LLM you chose |
|---|---|
| Post caption, video frames and transcript | Yes, to build the recipe |
| Ingredients and steps | Yes, to estimate nutrition |
| Video and audio files | No |
| Your boards, your cooking log with its notes, and your shopping | No |

If you run Ollama on your own machine, none of this leaves it.

## Your data

Recipes, photos and videos stay on your machine: in the `datos/` folder or, with Docker, in the `recetas` volume. With
[accounts](#accounts), the admin's library lives right there, each person's in `personas/<number>/` and the accounts in
`cuentas.db`.

**Backing up.** Without Docker, stop the app and copy the `datos/` folder. With Docker:

```sh
docker compose stop
docker compose cp recetas:/datos ./backup
docker compose start
```

**Updating.** Make a backup, then:

```sh
git pull
docker compose up -d --build    # with Docker
npm install && npm start        # without Docker
```

> [!CAUTION]
> `docker compose down -v` deletes the volume, and all your recipes with it.

## Troubleshooting

| What happens | What to do |
|---|---|
| «Instagram no dejó leer este post sin iniciar sesión» (Instagram wouldn't let this post be read without logging in) | It may be private or temporarily blocked. Try later or use **Subir a mano** |
| «Falta instalar "uvx"», «"uv"» or «"ffmpeg"» (missing tool) | Install the requirements from [Without Docker](#without-docker) and reopen the terminal |
| «No hay ningún LLM configurado» (no LLM configured) | Add an API key to `.env` and restart |
| «No respetó el formato de receta» (didn't follow the recipe format) | Pick another model in **Ajustes**. It must accept images |
| With Ollama, the answer comes out wrong or cut off | Increase the model's context: a one-minute video is about seven large images |
| The phone screen turns off while cooking | Connect over HTTPS, for example with [Tailscale](#on-your-phone) |
| Docker warns «abierta a la red y sin contraseña» (open to the network, no password) | That's expected: it says so from inside the container. It's only open to your network if you change `RECETAS_HOST` |

## Responsible use

- The app reads public posts without logging in and never asks for your password or cookies on any network. Even so, the terms of
  [Instagram](https://help.instagram.com/581066165581870), TikTok and YouTube prohibit automated collection. Use it at your own risk, with posts
  you saved for yourself.
- Recipes, photos and videos belong to the people who posted them. Don't redistribute them without permission.
- AI makes mistakes. Check whatever is marked with ≈, especially if allergies are involved. Nutrition information is a
  theoretical estimate and doesn't replace advice from a professional.

## Development

Built with TypeScript: React and Vite for the interface, Hono for the server, and the SQLite that ships with Node.

```sh
npm install
npm run dev        # server, on port 3210
npm run dev:web    # interface with hot reload, in another terminal
npm test
npm run tipos      # type check
```

```text
src/
├── comun/       shared logic: servings, shopping, nutrition
├── servidor/    API, database, post queue and LLM connections
└── web/         interface
pruebas/         tests, no network or LLM; they need ffmpeg
scripts/         transcription and development data
docs/            design decisions
```

The code, comments and docs are in Spanish.

**Development data.** `npm run dev` uses your `datos/` folder. To leave your recipes alone, work on a copy:

```sh
npm run semilla:guardar   # copies datos/ to semilla/; works with the app running
npm run dev:semilla       # starts the server on datos-dev/
npm run semilla:cargar    # resets datos-dev/ to the seed
```

Git ignores `datos/`, `semilla/` and `datos-dev/`, because they contain third-party content.

**Adding an LLM.** If it speaks OpenAI's *chat completions* API, one line in
[`src/servidor/llm/index.ts`](src/servidor/llm/index.ts) is enough. Otherwise, implement the interface in
[`proveedor.ts`](src/servidor/llm/proveedor.ts).

Before proposing a change, read the [design decisions](docs/diseno.md) (in Spanish) and make sure `npm test` and
`npm run tipos` pass.

## License

[MIT](LICENSE) for the code. It doesn't cover the recipes, photos or videos you import.
