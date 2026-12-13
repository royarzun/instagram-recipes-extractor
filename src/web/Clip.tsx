import { useEffect, useRef } from "react";
import type { Clip as TClip } from "../comun/receta.ts";

/** Reproduce en repetición, y sin sonido, solo un tramo del video. */
export function Clip({ fuente, clip, poster, controles = false }: { fuente: string; clip: TClip | null; poster?: string; controles?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || !clip) return;
    let cuadro = 0;
    const ir = () => { v.currentTime = clip.inicio; v.play().catch(() => { /* ahorro de batería: queda en pausa */ }); };
    const vigilar = () => {
      if (!v.paused && !v.seeking && (v.currentTime >= clip.fin || v.currentTime < clip.inicio - 0.3)) v.currentTime = clip.inicio;
      cuadro = requestAnimationFrame(vigilar);
    };
    // Si el tramo llega al final del video, también se repite.
    v.addEventListener("ended", ir);
    if (v.readyState >= 1) ir(); else v.addEventListener("loadedmetadata", ir, { once: true });
    vigilar();
    return () => { cancelAnimationFrame(cuadro); v.removeEventListener("ended", ir); v.removeEventListener("loadedmetadata", ir); };
  }, [clip, fuente]);
  return <video ref={ref} src={fuente} poster={poster} muted playsInline preload="metadata" controls={controles} />;
}
