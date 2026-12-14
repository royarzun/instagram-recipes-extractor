import { useEffect, useState, type MouseEvent } from "react";
import { textoPorciones } from "../comun/cocinadas.ts";
import { comprar, cuantoFalta, juntar, textoLista, type CambioCompra, type Linea, type RecetaEnLista } from "../comun/compras.ts";
import type { RecetaGuardada } from "../comun/receta.ts";
import { api, mensajeDe, useAlTiro, useApi } from "./api.ts";
import { Hoja } from "./GuardarEn.tsx";
import { Cabecera, Estimado, Foto, Icono } from "./piezas.tsx";

/** Una línea que se marca: en la hoja, porque ya se tiene; en la lista, porque ya se compró. */
function LineaMarcable({ l, marcada, marcar }: { l: Linea; marcada: boolean; marcar: (marcada: boolean) => void }) {
  return (
    <li className={l.cantidad ? "" : "sin-cantidad"}><label>
      <input type="checkbox" checked={marcada} onChange={(e) => marcar(e.target.checked)} />
      {l.cantidad && <b>{l.estimado && <Estimado />}{l.cantidad}</b>}
      <span className="que"><span className="nombre">{l.nombre}</span>{l.notas.length > 0 && <small>{l.notas.join(" · ")}</small>}{l.recetas.length > 1 && <small>Para {l.recetas.length} recetas</small>}</span>
    </label></li>
  );
}

/** En la ficha: abre la hoja y resume cómo va. Si un cambio no se guardó con la hoja ya cerrada, se avisa aquí. */
export function BotonQueFalta({ receta: r, error, abrir }: { receta: RecetaGuardada; error: string | null; abrir: () => void }) {
  const { faltan, total } = cuantoFalta(r.datos.ingredientes, r.compra.marcas);
  if (!total) return null;
  const { enLista, porciones } = r.compra;
  const texto = !faltan ? "Tienes todo" : faltan === total && !enLista ? "Ver qué me falta" : `${faltan === 1 ? "Te falta" : "Te faltan"} ${faltan} de ${total}`;
  return (
    <div className="que-falta">
      <button className="ancho" aria-haspopup="dialog" onClick={abrir}><Icono de="compras" /><span>{texto}</span><Icono de="seguir" /></button>
      <p role="status">{enLista && <>En <a href="#/compras">Compras</a>{porciones !== null && `, para ${textoPorciones(porciones)}`}</>}</p>
      {error && <p className="aviso" role="alert">{error}</p>}
    </div>
  );
}

/**
 * La hoja donde se marca lo que ya se tiene y se manda el resto a Compras. Cada ingrediente sale una vez, con lo que suman sus grupos.
 * Los botones de abajo la cierran: así nunca aparece lo contrario de lo que se tocó en el mismo lugar.
 */
export function QueFalta({ receta: r, porciones, error, cambiar, cerrar }: {
  receta: RecetaGuardada; porciones: number | null; error: string | null; cambiar: (c: CambioCompra) => void; cerrar: () => void;
}) {
  const { datos: d, compra: { enLista, porciones: pedidas, marcas } } = r;
  const [borradas, setBorradas] = useState<{ marcas: typeof marcas; cuando: number } | null>(null);
  const { faltan, total } = cuantoFalta(d.ingredientes, marcas);
  const lineas = juntar([{ id: r.id, titulo: d.titulo, miniatura: null, base: d.porciones.valor, ingredientes: d.ingredientes, compra: { enLista, porciones, marcas: {} } }]);
  const desmarcar = () => { setBorradas({ marcas, cuando: performance.now() }); cambiar({ marcas: Object.fromEntries(Object.keys(marcas).map((c) => [c, null])) }); };
  // El segundo toque de un doble toque en «Desmarcar todo» no lo deshace.
  const deshacer = () => { if (performance.now() - borradas!.cuando > 500) { cambiar({ marcas: borradas!.marcas }); setBorradas(null); } };
  const alFinal = (cambio?: CambioCompra) => (e: MouseEvent<HTMLElement>) => { if (cambio) cambiar(cambio); e.currentTarget.closest("dialog")!.close(); };
  const otras = enLista && porciones !== null && porciones !== pedidas;
  return (
    <Hoja titulo="¿Qué tienes en casa?" cerrar={cerrar} tranquila resumen={
      <div className="cuanto-falta">
        <p aria-live="polite">{faltan === total ? "Marca lo que ya tienes" : faltan ? <>{faltan === 1 ? "Te falta" : "Te faltan"} <b>{faltan}</b> de {total}</> : <b>Tienes todo</b>}{porciones !== null && <small>Para {textoPorciones(porciones)}</small>}</p>
        {(faltan < total || borradas) && <button className="plano" onClick={borradas ? deshacer : desmarcar}>{borradas ? "Deshacer" : "Desmarcar todo"}</button>}
      </div>}>
      <ul className="cantidades marcables">{lineas.map((l) => <LineaMarcable key={l.clave} l={l} marcada={!!marcas[l.clave]}
        marcar={(m) => { setBorradas(null); cambiar({ marcas: { [l.clave]: m ? "tengo" : null } }); }} />)}</ul>
      {lineas.some((l) => l.estimado) && <LeyendaEstimado />}
      <div className="pie-hoja">
        {error && <p className="aviso" role="alert">{error}</p>}
        {enLista && <button onClick={alFinal({ enLista: false })}>Quitar de Compras</button>}
        {otras ? <button className="fuerte" onClick={alFinal({ porciones })}>Cambiar a {textoPorciones(porciones)}</button>
          : enLista || !faltan ? <button className="fuerte" onClick={alFinal()}>Listo</button>
          : <button className="fuerte" onClick={alFinal({ enLista: true, porciones })}>{faltan === 1 ? "Agregar el que falta a Compras" : `Agregar los ${faltan} que faltan a Compras`}</button>}
      </div>
    </Hoja>
  );
}

const LeyendaEstimado = () => <p className="leyenda">≈ No aparece en el post: lo calculó la IA.</p>;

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
      {(aviso ?? fallo) && <p className="aviso flotante" role="alert">{aviso ?? fallo}</p>}
      <ul className="cantidades marcables">{lineas.map((l) => (
        <LineaMarcable key={l.clave} l={l} marcada={l.comprado} marcar={(comprado) =>
          void alTiro((d) => comprar(d, l.clave, comprado), () => api<RecetaEnLista[]>("/compras", "PUT", { clave: l.clave, comprado }))} />
      ))}</ul>
      {lineas.some((l) => l.estimado) && <LeyendaEstimado />}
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
