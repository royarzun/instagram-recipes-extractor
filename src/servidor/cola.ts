import { mkdir } from "node:fs/promises";
import path from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import type { Post, Receta } from "../comun/receta.ts";
import type { Almacen } from "./almacen.ts";
import { extraerRecetas, necesitaVideo } from "./extraer.ts";
import { descargarVideos, leerPost } from "./instagram.ts";
import type { Proveedor } from "./llm/proveedor.ts";
import { transcribir } from "./transcripcion.ts";
import { capturar, crearMiniatura, type Capturas } from "./video.ts";

const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Lo que la cola necesita del mundo exterior; las pruebas lo reemplazan. */
export interface Herramientas {
  leerPost: typeof leerPost;
  descargarVideos: typeof descargarVideos;
  capturar: typeof capturar;
  transcribir: typeof transcribir;
  crearMiniatura: typeof crearMiniatura;
  pausaMs: number;
}
const REALES: Herramientas = { leerPost, descargarVideos, capturar, transcribir, crearMiniatura, pausaMs: 6_000 };

/** Procesa los posts de a uno, con pausas entre visitas a Instagram. */
export class Cola {
  #activa: Promise<void> | null = null;
  #ultimaVisita = 0;
  #almacen: Almacen;
  #carpeta: string;
  #elegido: () => { proveedor: Proveedor; modelo: string };
  #h: Herramientas;

  constructor(almacen: Almacen, carpeta: string, elegido: () => { proveedor: Proveedor; modelo: string }, herramientas: Partial<Herramientas> = {}) {
    this.#almacen = almacen;
    this.#carpeta = carpeta;
    this.#elegido = elegido;
    this.#h = { ...REALES, ...herramientas };
  }

  /** Empieza a trabajar si estaba detenida. La promesa termina cuando no queda nada pendiente. */
  avisar(): Promise<void> {
    return (this.#activa ??= this.#trabajar().finally(() => {
      this.#activa = null;
      if (this.#almacen.siguientePendiente()) void this.avisar();
    }));
  }

  async #trabajar() {
    for (let post; (post = this.#almacen.siguientePendiente()); ) {
      this.#almacen.cambiarPost(post.codigo, { estado: "procesando", mensaje: null });
      try {
        const aviso = await this.#procesar(post);
        this.#almacen.cambiarPost(post.codigo, { estado: "listo", mensaje: aviso });
      } catch (e) {
        this.#almacen.cambiarPost(post.codigo, { estado: "error", mensaje: mensajeDe(e) });
      }
    }
  }

  async #visitar<T>(f: () => Promise<T>): Promise<T> {
    await esperar(Math.max(0, this.#ultimaVisita + this.#h.pausaMs - Date.now()));
    try { return await f(); } finally { this.#ultimaVisita = Date.now(); }
  }

  /** Devuelve una advertencia si quedó listo, pero no como se pidió. */
  async #procesar(post: Post): Promise<string | null> {
    const { proveedor, modelo } = this.#elegido();
    const hechaCon = `${proveedor.nombre} · ${modelo}`;
    const carpeta = path.join(this.#carpeta, post.codigo);
    await mkdir(carpeta, { recursive: true });

    let { texto, videos } = post;
    let tieneVideo = true;
    if (texto == null) {
      const leido = await this.#visitar(() => this.#h.leerPost(post.codigo));
      ({ texto, tieneVideo } = leido);
      this.#almacen.cambiarPost(post.codigo, { texto, autor: leido.autor });
    }

    let soloTexto: Receta[] | null = null;
    if (!post.con_video && texto.trim()) {
      soloTexto = await extraerRecetas(proveedor, modelo, { texto, transcripcion: "", capturas: [] });
      if (!necesitaVideo(soloTexto)) { this.#almacen.guardarRecetas(post.codigo, soloTexto, hechaCon); return null; }
    }

    try {
      if (!videos.length) {
        if (!tieneVideo) throw new Error("El post no tiene video, solo fotos.");
        videos = await this.#visitar(() => this.#h.descargarVideos(post.codigo, carpeta));
        if (!videos.length) throw new Error("No se encontró ningún video en el post.");
        this.#almacen.cambiarPost(post.codigo, { videos });
      }
      const rutas = videos.map((v) => path.join(carpeta, v));
      if (!post.miniatura) {
        for (const r of rutas) await this.#h.crearMiniatura(r, r.replace(/\.mp4$/, ".jpg"));
        this.#almacen.cambiarPost(post.codigo, { miniatura: "01.jpg" });
      }
      const { transcripcion, aviso } = post.transcripcion != null ? { transcripcion: post.transcripcion, aviso: null } : await this.#transcribir(rutas);
      if (!aviso) this.#almacen.cambiarPost(post.codigo, { transcripcion });
      const capturas: Capturas[] = [];
      for (const [i, r] of rutas.entries()) capturas.push(await this.#h.capturar(r, i + 1));
      this.#almacen.guardarRecetas(post.codigo, await extraerRecetas(proveedor, modelo, { texto, transcripcion, capturas }), hechaCon);
      return aviso;
    } catch (e) {
      // Sin video, igual sirve lo que diga el texto.
      if (!texto.trim()) throw e;
      soloTexto ??= await extraerRecetas(proveedor, modelo, { texto, transcripcion: "", capturas: [] });
      this.#almacen.guardarRecetas(post.codigo, soloTexto, hechaCon);
      return `Se usó solo el texto, sin clips. ${mensajeDe(e)}`;
    }
  }

  async #transcribir(rutas: string[]): Promise<{ transcripcion: string; aviso: string | null }> {
    try {
      const partes: string[] = [];
      for (const [i, r] of rutas.entries()) {
        const t = await this.#h.transcribir(r);
        if (t) partes.push(rutas.length > 1 ? `Video ${i + 1}:\n${t}` : t);
      }
      return { transcripcion: partes.join("\n"), aviso: null };
    } catch (e) { return { transcripcion: "", aviso: `No se pudo transcribir el audio: ${mensajeDe(e)}` }; }
  }
}
