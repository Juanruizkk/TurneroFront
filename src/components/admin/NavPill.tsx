import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';

const MAX_REBOTE = 7; // px que se pasa del destino, sin importar la distancia
const DURACION = 0.4; // segundos hasta quedar quieta (a menos de 1px del destino)
const MAX_ESTIRAMIENTO = 72; // px extra de alto durante el viaje

/**
 * Spring que se asienta en `duracion` y cuyo rebote queda acotado a MAX_REBOTE,
 * tanto en saltos cortos como largos.
 */
function resorte(duracion: number, distancia: number) {
  const d = Math.max(Math.abs(distancia), MAX_REBOTE);
  const l = Math.log(d / MAX_REBOTE);
  const ratio = Math.max(l / Math.hypot(Math.PI, l), 0.42);
  // Frecuencia con la que la oscilación decae hasta 1px justo en `duracion`
  const w = Math.log(d / Math.sqrt(1 - ratio * ratio)) / (ratio * duracion);
  return { type: 'spring' as const, stiffness: w * w, damping: 2 * ratio * w };
}

interface NavPillProps {
  /** Contenedor posicionado (`relative`) que envuelve los links. */
  contenedor: RefObject<HTMLElement>;
  /** Ruta del ítem activo; undefined si ninguno lo está. */
  activo?: string;
}

/**
 * Fondo del ítem activo con efecto gelatina: el borde que va adelante sale rápido,
 * el de atrás lo alcanza después, y ambos rebotan al llegar.
 */
export function NavPill({ contenedor, activo }: NavPillProps) {
  const sinMovimiento = useReducedMotion();
  const arriba = useMotionValue(0);
  const abajo = useMotionValue(0);
  const opacity = useMotionValue(0);
  const base = useRef(0);
  const bajando = useRef(true);
  const destino = useRef<number | null>(null);

  const height = useTransform([arriba, abajo], ([a, b]: number[]) =>
    Math.min(Math.max(b - a, base.current * 0.8), base.current + MAX_ESTIRAMIENTO));
  // El borde delantero manda; el alto se acomoda hacia atrás
  const y = useTransform([arriba, abajo, height], ([a, b, h]: number[]) =>
    bajando.current ? b - h : a);
  // Conserva el "volumen": más angosta al estirarse, más ancha al aplastarse
  const scaleX = useTransform(height, (h) =>
    base.current ? Math.min(Math.max(1 - (h - base.current) / 600, 0.88), 1.03) : 1);

  useLayoutEffect(() => {
    const nodo = contenedor.current;
    if (!nodo) return;

    const ubicar = (animar: boolean) => {
      const link = nodo.querySelector<HTMLElement>('a[aria-current="page"]');
      // Sin ítem activo, o sidebar oculto (display: none)
      if (!link || link.offsetHeight === 0) {
        destino.current = null;
        opacity.set(0);
        return;
      }
      const top = link.offsetTop;
      const alto = link.offsetHeight;
      if (destino.current === top && base.current === alto) return;

      const saltar = !animar || sinMovimiento || destino.current === null;
      base.current = alto;
      destino.current = top;
      opacity.set(1);

      if (saltar) {
        arriba.jump(top);
        abajo.jump(top + alto);
        return;
      }
      const distancia = top - arriba.get();
      bajando.current = distancia > 0;
      const adelante = resorte(DURACION / 1.5, distancia);
      const atras = resorte(DURACION, distancia);
      animate(arriba, top, bajando.current ? atras : adelante);
      animate(abajo, top + alto, bajando.current ? adelante : atras);
    };

    ubicar(true);
    // Cambios de tamaño o de ítems visibles: reubicar sin animar
    const observer = new ResizeObserver(() => ubicar(false));
    observer.observe(nodo);
    return () => observer.disconnect();
  }, [activo, contenedor, sinMovimiento, arriba, abajo, opacity]);

  useEffect(() => () => { arriba.stop(); abajo.stop(); }, [arriba, abajo]);

  return (
    <motion.div
      aria-hidden
      data-nav-pill
      style={{ y, height, scaleX, opacity }}
      className="absolute top-0 inset-x-0 bg-primary rounded-button pointer-events-none"
    />
  );
}
