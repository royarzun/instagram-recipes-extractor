// Capturas de cada pantalla para el prototipo de Penpot (iPhone Pro Max: pantalla 440×956 pt; se captura 440×868, sin las
// franjas seguras de arriba (54) y abajo (34), que dibuja el marco en Penpot). Resolución @2x.
// Uso: levantar la app con la biblioteca de demostración en el puerto 3299 (ver README.md de esta carpeta) y luego
//   node scripts/penpot/capturar.mjs <carpeta de salida>   (playwright: ver README.md)
// Al agregar una pantalla o una hoja nueva, sumar aquí su `intentar(...)` y en zonas.mjs sus zonas clickeables.
import { chromium } from "playwright";
import { anaTemporal, BASE, entrar, entrarComoAna } from "./sesion.mjs";
const OUT = process.argv[2];
const b = await chromium.launch();
const contexto = () => b.newContext({
  viewport: { width: 440, height: 868 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "light", reducedMotion: "reduce",
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1",
});
// El admin ve su biblioteca (la de demostración) y la sección Personas; sin sesión se ven la landing y el inicio de sesión.
const ctx = await contexto(), anonimo = await contexto();
await entrar(ctx);
await anaTemporal(ctx);
let p = await ctx.newPage();
const admin = p, sinSesion = await anonimo.newPage();
for (const x of [admin, sinSesion]) x.on("dialog", d => d.dismiss());
const quieto = async () => { await p.waitForLoadState("networkidle"); await p.evaluate(() => document.querySelectorAll("video").forEach(v => v.pause())); await p.waitForTimeout(700); };
const ir = async (h) => { await p.goto(BASE + "#" + h); await p.reload(); await quieto(); };
const foto = async (n) => { await quieto(); await p.screenshot({ path: `${OUT}/${n}.png` }); console.log("ok", n); };
const intentar = async (n, f) => { try { await f(); await foto(n); } catch (e) { console.log("FALLO", n, e.message.split("\n")[0]); } };

const PEGADOS = ["https://www.instagram.com/reel/DemoPegado1/", "https://www.tiktok.com/@cocina.demo/video/7000000000000000099",
  "https://youtu.be/DemoPegado1", "https://www.cocinademo.cl/videos/shakshuka"].join("\n");
await intentar("01-inicio", () => ir("/"));
await intentar("02-agregar", () => ir("/agregar"));
await intentar("02b-agregar-enlaces", async () => { await ir("/agregar"); await p.fill("#enlaces", PEGADOS); await p.locator("#enlaces").blur(); });
await intentar("03-compras", () => ir("/compras"));
await intentar("04-ajustes", () => ir("/ajustes"));
await intentar("05-tablero", () => ir("/tablero/2"));
await intentar("06-cocinadas", () => ir("/cocinadas"));
await intentar("07-receta", () => ir("/receta/8"));
await intentar("08-modo-cocina", () => ir("/receta/8/cocinar/paso/2"));
await intentar("09-editor", async () => { await ir("/receta/8"); await p.getByRole("button", { name: "Editar receta" }).click(); });
await intentar("10-guardar-en-tablero", async () => { await ir("/receta/8"); await p.getByRole("button", { name: "Guardar", exact: true }).click(); });
await intentar("11-que-tienes", async () => { await ir("/receta/8"); await p.locator("button[aria-haspopup=dialog]").filter({ hasText: /falta|Tienes todo/ }).first().click(); });
await intentar("12-anotar-cocinada", async () => { await ir("/receta/8"); await p.getByRole("button", { name: /Marcar (otra vez|como cocinada)/ }).first().click(); });
await intentar("13-crear-tablero", async () => { await ir("/"); await p.getByRole("button", { name: "Nuevo" }).click(); });
await intentar("17-agregar-persona", async () => { await ir("/ajustes"); await p.getByRole("button", { name: "Agregar persona" }).click(); await p.fill("#nombre-persona", "Tomás"); });
await intentar("18-persona", async () => { await ir("/ajustes"); await p.locator(".lista-personas button").first().click(); });
// Ana, que no administra: ve el LLM sin poder cambiarlo y puede cambiar su contraseña.
const ctxAna = await contexto();
await entrarComoAna(ctx, ctxAna);
p = await ctxAna.newPage();
await intentar("19-ajustes-persona", () => ir("/ajustes"));
await intentar("20-cambiar-contrasena", async () => { await ir("/ajustes"); await p.getByRole("button", { name: "Cambiar contraseña" }).click(); });
// Al final: restablecer le cierra la sesión a Ana.
p = admin;
await intentar("21-contrasena-temporal", async () => {
  await ir("/ajustes"); await p.locator(".lista-personas button").first().click(); await p.waitForTimeout(700);
  await p.getByRole("button", { name: "Restablecer contraseña" }).click(); await p.locator(".clave-temporal").waitFor();
});
p = sinSesion;
await intentar("14-landing", () => ir("/"));
await intentar("15-iniciar-sesion", async () => { await ir("/"); await p.getByRole("button", { name: "Iniciar sesión" }).click(); });
// Se pide aquí: los pasos de arriba le cambian la contraseña a Ana.
const temporal = await anaTemporal(ctx);
await intentar("16-crear-contrasena", async () => {
  await ir("/"); await p.getByRole("button", { name: "Iniciar sesión" }).click();
  await p.fill("#usuario", "ana"); await p.fill("#contrasena", temporal); await p.getByRole("button", { name: "Entrar" }).click();
  await p.getByRole("heading", { name: "Crea tu contraseña" }).waitFor();
});
await b.close();
