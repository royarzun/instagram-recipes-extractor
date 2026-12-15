// Mide dónde quedan los elementos clickeables de cada pantalla (en pt, relativos a la captura de 440×868) y escribe
// <carpeta>/zonas.json: { pantalla: [{ dest, x, y, w, h }] }. En Penpot, cada zona va en y + 54 dentro del tablero.
// También genera la captura 07b-receta-ingredientes.png (la receta desplazada hasta los ingredientes).
// Uso: node scripts/penpot/zonas.mjs <carpeta que contiene png/>   (playwright: ver README.md)
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const BASE = "http://127.0.0.1:3299/";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 440, height: 868 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1" });
const p = await ctx.newPage();
p.on("dialog", d => d.dismiss());
const quieto = async () => { await p.waitForLoadState("networkidle"); await p.evaluate(() => document.querySelectorAll("video").forEach(v => v.pause())); await p.waitForTimeout(600); };
const ir = async (h) => { await p.goto(BASE + "#" + h); await p.reload(); await quieto(); };
const tabs = [["nav.pestanas a[href='#/']", "01-inicio"], ["nav.pestanas a[href='#/agregar']", "02-agregar"], ["nav.pestanas a[href='#/compras']", "03-compras"], ["nav.pestanas a[href='#/ajustes']", "04-ajustes"]];
const out = {};
async function zonas(pantalla, prep, lista, foto) {
  await prep();
  if (foto) { await quieto(); await p.screenshot({ path: `${S}/png/${pantalla}.png` }); }
  out[pantalla] = [];
  for (const [sel, dest] of lista) {
    const loc = typeof sel === "string" ? p.locator(sel).first() : sel();
    const bb = await loc.boundingBox().catch(() => null);
    if (!bb || bb.y > 868 || bb.y + bb.height < 0) { console.log("sin zona", pantalla, String(sel), dest); continue; }
    const y0 = Math.max(0, bb.y), y1 = Math.min(868, bb.y + bb.height);
    out[pantalla].push({ dest, x: Math.round(bb.x), y: Math.round(y0), w: Math.round(bb.width), h: Math.round(y1 - y0) });
  }
}
const S = process.argv[2];
await zonas("01-inicio", () => ir("/"), [...tabs, ["a[href='#/receta/8']", "07-receta"], ["a.tablero-mini[href*='tablero/2']", "05-tablero"], [() => p.getByRole("button", { name: "Nuevo" }), "13-crear-tablero"]]);
await zonas("02-agregar", () => ir("/agregar"), [...tabs, ["a[href='#/receta/8']", "07-receta"]]);
await zonas("03-compras", () => ir("/compras"), [...tabs]);
await zonas("04-ajustes", () => ir("/ajustes"), [...tabs]);
await zonas("05-tablero", () => ir("/tablero/2"), [...tabs, ["a[aria-label='Volver al inicio']", "01-inicio"], ["a[href='#/receta/8']", "07-receta"]]);
await zonas("06-cocinadas", () => ir("/cocinadas"), [...tabs, ["a[aria-label='Volver a Cocinadas']", "01-inicio"]]);
await zonas("07-receta", () => ir("/receta/8"), [
  ["a[aria-label='Volver']", "01-inicio"], ["button[aria-label='Editar receta']", "09-editor"],
  [() => p.getByRole("button", { name: "Guardar", exact: true }), "10-guardar-en-tablero"],
  [() => p.getByRole("button", { name: /Marcar (otra vez|como cocinada)/ }), "12-anotar-cocinada"],
  [() => p.getByRole("link", { name: "Rápidas" }), "05-tablero"],
  [() => p.getByRole("heading", { name: "Ingredientes" }), "07b-receta-ingredientes"],
  [() => p.getByRole("link", { name: /Cocinar|Seguir en el paso/ }).first(), "08-modo-cocina"]]);
await zonas("07b-receta-ingredientes", async () => { await ir("/receta/8"); await p.getByRole("heading", { name: "Ingredientes" }).evaluate(e => scrollTo(0, e.getBoundingClientRect().top + scrollY - 70)); await p.waitForTimeout(400); }, [
  [() => p.locator("button[aria-haspopup=dialog]").filter({ hasText: /falta|Tienes todo/ }), "11-que-tienes"],
  [() => p.getByRole("link", { name: /Cocinar|Seguir en el paso/ }).first(), "08-modo-cocina"]], true);
await zonas("08-modo-cocina", () => ir("/receta/8/cocinar/paso/2"), [["button[aria-label='Volver a la receta']", "07-receta"]]);
await zonas("09-editor", async () => { await ir("/receta/8"); await p.getByRole("button", { name: "Editar receta" }).click(); await quieto(); }, [
  [() => p.getByRole("button", { name: "Guardar", exact: true }), "07-receta"], [() => p.getByRole("button", { name: "Cancelar" }), "07-receta"]]);
await zonas("10-guardar-en-tablero", async () => { await ir("/receta/8"); await p.getByRole("button", { name: "Guardar", exact: true }).click(); await quieto(); }, [
  ["dialog[open] button[aria-label*='errar']", "07-receta"]]);
await zonas("11-que-tienes", async () => { await ir("/receta/8"); await p.locator("button[aria-haspopup=dialog]").filter({ hasText: /falta|Tienes todo/ }).first().click(); await quieto(); }, [
  ["dialog[open] button[aria-label*='errar']", "07b-receta-ingredientes"], [() => p.locator("dialog[open]").getByRole("button", { name: /Listo|Agregar/ }), "03-compras"]]);
await zonas("12-anotar-cocinada", async () => { await ir("/receta/8"); await p.getByRole("button", { name: /Marcar (otra vez|como cocinada)/ }).first().click(); await quieto(); }, [
  ["dialog[open] button[aria-label*='errar']", "07-receta"], [() => p.locator("dialog[open]").getByRole("button", { name: /Marcar como cocinada|Guardar/ }), "06-cocinadas"]]);
await zonas("13-crear-tablero", async () => { await ir("/"); await p.getByRole("button", { name: "Nuevo" }).click(); await quieto(); }, [
  ["dialog[open] button[aria-label*='errar']", "01-inicio"], [() => p.locator("dialog[open]").getByRole("button", { name: "Crear" }), "05-tablero"]]);
writeFileSync(`${S}/zonas.json`, JSON.stringify(out, null, 1));
await b.close();
console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.length}`).join("\n"));
