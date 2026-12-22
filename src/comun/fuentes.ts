/** De dónde viene un post: la red que se reconoce en su enlace, o cualquier otro sitio con video. */
export type Red = "instagram" | "tiktok" | "youtube" | "otro";

export const NOMBRE_RED: Record<Red, string> = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", otro: "Otro sitio" };

export interface Fuente {
  red: Red;
  /** Identifica el post en la biblioteca: el mismo enlace siempre da el mismo código. */
  codigo: string;
  /** El enlace al original, limpio de parámetros de seguimiento. */
  url: string;
}

/** Hosts de las redes conocidas: sus enlaces se reconocen aunque vengan sin https://. */
const SIN_ESQUEMA = /(?<![\w.@/-])(?:(?:www|m)\.)?(?:instagram\.com|(?:vm\.|vt\.)?tiktok\.com|youtube\.com|youtu\.be)\//i;
const ENLACE = new RegExp(`(?:https?://|${SIN_ESQUEMA.source})[^\\s<>"'«»]+`, "gi");

const YT_ID = /^[\w-]{11}$/;

/** El enlace que se guarda y se abre: el de la red, sin `igsh`, `si`, `t` y otros parámetros. */
function reconocer(u: URL): Fuente | null {
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, "");
  const partes = u.pathname.split("/").filter(Boolean);

  if (host === "instagram.com") {
    // /p/X, /reel/X, /reels/X, /tv/X, y lo mismo con el usuario delante.
    const i = partes.findIndex((p) => /^(p|reels?|tv)$/i.test(p));
    const codigo = i >= 0 && i <= 1 ? partes[i + 1] : undefined;
    return codigo && /^[\w-]{5,40}$/.test(codigo) ? { red: "instagram", codigo, url: `https://www.instagram.com/p/${codigo}/` } : null;
  }

  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    const video = u.pathname.match(/^\/@([\w.-]+)\/video\/(\d{8,25})/);
    if (video) return { red: "tiktok", codigo: `tt-${video[2]}`, url: `https://www.tiktok.com/@${video[1]}/video/${video[2]}` };
    // Enlaces cortos de la app: vm.tiktok.com/X, vt.tiktok.com/X y tiktok.com/t/X. yt-dlp los sigue hasta el video.
    const corto = /^(vm|vt)\./.test(host) ? partes[0] : partes[0] === "t" ? partes[1] : undefined;
    return corto && /^[\w-]{5,30}$/.test(corto) ? { red: "tiktok", codigo: `tt-${corto}`, url: `https://${host}/${partes[0] === "t" ? "t/" : ""}${corto}/` } : null;
  }

  if (host === "youtu.be" || host === "youtube.com" || host === "music.youtube.com") {
    const corto = host === "youtu.be" ? partes[0] : undefined;
    const enRuta = ["shorts", "live", "embed"].includes(partes[0] ?? "") ? partes[1] : undefined;
    const id = corto ?? enRuta ?? (partes[0] === "watch" ? u.searchParams.get("v") ?? undefined : undefined);
    if (!id || !YT_ID.test(id)) return null;
    const url = partes[0] === "shorts" ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`;
    return { red: "youtube", codigo: `yt-${id}`, url };
  }

  if (!sitioPublico(host)) return null;
  u.hash = "";
  return { red: "otro", codigo: `web-${huella(u.href)}`, url: u.href };
}

/** Solo nombres de dominio públicos: nada de IPs, localhost ni nombres de la red de la casa. */
function sitioPublico(host: string) {
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(host) && !/\.(local|lan|home|internal|localhost|arpa|test|invalid)$/.test(host);
}

/** cyrb53: 53 bits bastan para que dos enlaces de una biblioteca no choquen, y no necesita node:crypto en el navegador. */
function huella(s: string) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}

function aUrl(enlace: string): URL | null {
  const limpio = enlace.replace(/[.,;:!?)\]}]+$/, "");
  try {
    const u = new URL(/^https?:\/\//i.test(limpio) ? limpio : `https://${limpio}`);
    return u.protocol === "https:" || u.protocol === "http:" ? u : null;
  } catch { return null; }
}

/**
 * Los posts que aparecen en un texto cualquiera, sin repetir y en orden.
 * Un enlace de una red conocida que no es un post (un perfil, la portada) se ignora; uno de otro sitio se acepta tal cual.
 */
export function fuentesEn(texto: string): Fuente[] {
  const vistas = new Map<string, Fuente>();
  for (const [m] of texto.matchAll(ENLACE)) {
    const u = aUrl(m);
    const f = u && reconocer(u);
    if (f && !vistas.has(f.codigo)) vistas.set(f.codigo, f);
  }
  return [...vistas.values()];
}

/** La fuente de un enlace ya guardado, para mostrarla. */
export function fuenteDe(url: string | null): Fuente | null {
  if (!url) return null;
  const u = aUrl(url);
  return u && reconocer(u);
}

/** El sitio, como se le muestra a la persona: «cocinademo.cl». */
export function sitioDe(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

/** El autor como se escribe en esa red: @usuario en Instagram y TikTok; el nombre del canal en YouTube. */
export function autorComoSeEscribe(red: Red, autor: string) {
  return red === "instagram" || red === "tiktok" ? `@${autor.replace(/^@/, "")}` : autor;
}
