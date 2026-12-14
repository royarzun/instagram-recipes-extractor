import { useEffect, useState } from "react";
import { textoPorciones } from "../comun/cocinadas.ts";
import { claveDe, comprar, cuantoFalta, juntar, seCompra, textoLista, type CambioCompra, type RecetaEnLista } from "../comun/compras.ts";
import { textoCantidad } from "../comun/porciones.ts";
import type { Ingrediente, RecetaGuardada } from "../comun/receta.ts";
import { api, mensajeDe, useAlTiro, useApi } from "./api.ts";
import { Cabecera, Estimado, Foto, Icono } from "./piezas.tsx";

/** Un ingrediente de la ficha que se marca si ya se tiene. El agua va sin casilla: no se compra. */
export function IngredienteMarcable({ i, factor, tengo, marcar }: { i: Ingrediente; factor: number; tengo: boolean; marcar: (clave: string, tengo: boolean) => void }) {
  const cantidad = textoCantidad(i, factor), conCasilla = seCompra(i);
  const detalle = <>{cantidad && <b>{i.estimado && <Estimado />}{cantidad}</b>}<span className="que">{i.nombre}{i.nota && <small>{i.nota}</small>}</span></>;
  return <li className={cantidad ? "" : "sin-cantidad"}>{conCasilla
    ? <label><input type="checkbox" checked={tengo} onChange={(e) => marcar(claveDe(i.nombre), e.target.checked)} />{detalle}</label>
    : <div><span />{detalle}</div>}</li>;
}

/** Lo que falta de una receta, y el paso a la lista de compra. Va bajo los ingredientes. */
export function FaltaComprar({ receta: r, porciones, cambiar }: { receta: RecetaGuardada; porciones: number | null; cambiar: (c: CambioCompra) => void }) {
  const { faltan, total } = cuantoFalta(r.datos.ingredientes, r.compra.marcas);
  if (!total) return null;
  const { enLista, porciones: pedidas } = r.compra;
  return (
    <div className="falta">
      {enLista ? <>
        <p>Está en tu <a href="#/compras">lista de compra</a>{pedidas !== null && `, para ${textoPorciones(pedidas)}`}.</p>
        <div className="acciones">
          {porciones !== null && porciones !== pedidas && <button onClick={() => cambiar({ porciones })}>Cambiar a {textoPorciones(porciones)}</button>}
          <button onClick={() => cambiar({ enLista: false })}>Quitar de la lista</button>
        </div>
      </> : faltan > 0 && <button onClick={() => cambiar({ enLista: true, porciones })}><Icono de="compras" />{faltan === 1 ? "Agregar el que falta a Compras" : `Agregar los ${faltan} que faltan a Compras`}</button>}
    </div>
  );
}

/** «Te faltan 5 de 13», o cómo empezar si todavía no se marca nada. */
export function CuantoFalta({ receta: r, cambiar }: { receta: RecetaGuardada; cambiar: (c: CambioCompra) => void }) {
  const { faltan, total } = cuantoFalta(r.datos.ingredientes, r.compra.marcas);
  if (!total) return null;
  return (
    <div className="cuanto-falta">
      <p aria-live="polite">{faltan === total ? "Marca lo que ya tienes." : faltan ? <>{faltan === 1 ? "Te falta" : "Te faltan"} <b>{faltan}</b> de {total}</> : <b>Tienes todo</b>}</p>
      {faltan < total && <button className="plano" onClick={() => cambiar({ marcas: Object.fromEntries(Object.keys(r.compra.marcas).map((c) => [c, null])) })}>Desmarcar todo</button>}
    </div>
  );
}

// Sin HTTPS el navegador no deja compartir ni copiar.
const puedeCompartir = "share" in navigator, compartir = puedeCompartir ? "Compartir" : "clipboard" in navigator ? "Copiar" : null;

/** Todo lo que falta para las recetas elegidas, sumado. Marcar algo aquí también lo marca en sus recetas. */
export function Compras() {
  const { datos, setDatos, error, recargar } = useApi<RecetaEnLista[]>("/compras");
  const { error: aviso, alTiro } = useAlTiro(datos, setDatos);
  const [copiado, setCopiado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  // Se arma en un equipo y se usa en otro: al volver a la app en el teléfono, que esté al día.
  useEffect(() => {
    const ver = () => { if (!document.hidden) void recargar(); };
    document.addEventListener("visibilitychange", ver);
    return () => document.removeEventListener("visibilitychange", ver);
  }, [recargar]);
  if (!datos) return <><Cabecera titulo="Compras" /><div className="pagina angosto">{error && <p className="aviso" role="alert">No pudimos cargar tu lista. {error}</p>}</div></>;
  if (!datos.length) return (
    <><Cabecera titulo="Compras" />
      <div className="pagina angosto"><div className="vacio"><p>Tu lista está vacía. Abre una receta, marca los ingredientes que ya tienes y agrega los que faltan.</p><a className="boton" href="#/">Ver tus recetas</a></div></div>
    </>
  );
  const lineas = juntar(datos), faltan = lineas.filter((l) => !l.comprado).length;
  const mandar = async () => {
    const text = textoLista(lineas);
    setFallo(null);
    try {
      if (puedeCompartir) return await navigator.share({ title: "Lista de compra", text });
      await navigator.clipboard.writeText(text);
      setCopiado(true); setTimeout(() => setCopiado(false), 2000);
    } catch (e) { if ((e as Error).name !== "AbortError") setFallo("No se pudo compartir la lista. " + mensajeDe(e)); }
  };
  return (
    <>
      <Cabecera titulo="Compras">
        <div className="cuanto-falta">
          <p aria-live="polite">{!lineas.length ? "No te falta nada para estas recetas." : !faltan ? <b>Compraste todo</b> : <>{faltan === 1 ? "Falta" : "Faltan"} <b>{faltan}</b> de {lineas.length}</>}</p>
          {compartir && faltan > 0 && <button onClick={() => void mandar()}>{copiado ? "Copiada" : compartir}</button>}
        </div>
      </Cabecera>
      <div className="pagina angosto compras">
      {(aviso ?? fallo) && <p className="aviso" role="alert">{aviso ?? fallo}</p>}
      <ul className="cantidades marcables">{lineas.map((l) => (
        <li key={l.clave} className={l.cantidad ? "" : "sin-cantidad"}><label>
          <input type="checkbox" checked={l.comprado} onChange={(e) => { const comprado = e.target.checked;
            void alTiro((d) => comprar(d, l.clave, comprado), () => api<RecetaEnLista[]>("/compras", "PUT", { clave: l.clave, comprado })); }} />
          {l.cantidad && <b>{l.estimado && <Estimado />}{l.cantidad}</b>}
          <span className="que"><span className="nombre">{l.nombre}</span>{l.notas.length > 0 && <small>{l.notas.join(" · ")}</small>}{l.recetas.length > 1 && <small>Para {l.recetas.length} recetas</small>}</span>
        </label></li>
      ))}</ul>
      {lineas.some((l) => l.estimado) && <p className="leyenda">≈ No aparece en el post: lo calculó la IA.</p>}
      <section className="para-recetas">
        <h2>{datos.length === 1 ? "Para esta receta" : "Para estas recetas"}</h2>
        <ul>{datos.map((r) => (
          <li key={r.id}><a href={`#/receta/${r.id}`}><Foto src={r.miniatura} /><span><b>{r.titulo}</b>{r.compra.porciones !== null && <small>{textoPorciones(r.compra.porciones)}</small>}</span></a>
            <button className="redondo plano" aria-label={`Quitar ${r.titulo} de la lista`} onClick={() => void alTiro((d) => d.filter((x) => x.id !== r.id),
              async () => { await api(`/recetas/${r.id}/compra`, "PUT", { enLista: false }); return api<RecetaEnLista[]>("/compras"); })}><Icono de="cerrar" /></button></li>
        ))}</ul>
        <button onClick={() => { if (confirm("Se quitan todas las recetas de la lista. Cada receta recuerda lo que ya tienes. ¿Continuar?")) void alTiro(() => [], () => api<RecetaEnLista[]>("/compras", "DELETE")); }}>Vaciar lista</button>
      </section>
      </div>
    </>
  );
}
