import { mkdirSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import type { Hono } from "hono";
import type { Persona } from "../comun/cuentas.ts";
import type { Almacen } from "./almacen.ts";
import type { Cola } from "./cola.ts";

export interface Biblioteca { almacen: Almacen; cola: Cola; app: Hono }

/**
 * Cada persona tiene su propia carpeta, con su base de datos y sus videos: así no hay forma de ver lo de otra por error.
 * La biblioteca principal es la carpeta de datos misma: es la del admin, y la de siempre cuando la app funciona sin cuentas.
 */
export class Bibliotecas {
  #abiertas = new Map<number | "principal", Biblioteca>();
  #datos: string;
  #abrir: (carpeta: string) => Biblioteca;

  /** `abrir` recibe una carpeta que ya tiene `videos/` y arma la biblioteca. */
  constructor(datos: string, abrir: (carpeta: string) => Biblioteca) {
    this.#datos = datos;
    this.#abrir = abrir;
  }

  #carpeta(id: number) { return path.join(this.#datos, "personas", String(id)); }

  principal(): Biblioteca { return this.#de("principal", this.#datos); }

  de(persona: Pick<Persona, "id" | "admin">): Biblioteca {
    return persona.admin ? this.principal() : this.#de(persona.id, this.#carpeta(persona.id));
  }

  #de(clave: number | "principal", carpeta: string): Biblioteca {
    let b = this.#abiertas.get(clave);
    if (!b) {
      mkdirSync(path.join(carpeta, "videos"), { recursive: true });
      b = this.#abrir(carpeta);
      this.#abiertas.set(clave, b);
    }
    return b;
  }

  /** Para no borrar a mitad de camino: mientras se procesa un post, la cola está escribiendo en su carpeta. */
  ocupada(id: number): boolean { return this.#de(id, this.#carpeta(id)).almacen.posts().some((p) => p.estado === "procesando"); }

  /** Cierra su base y borra su carpeta completa: recetas, tableros, compras, historial y videos. */
  async borrar(id: number) {
    this.#abiertas.get(id)?.almacen.cerrar();
    this.#abiertas.delete(id);
    await rm(this.#carpeta(id), { recursive: true, force: true });
  }
}
