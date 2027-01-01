import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  MessageCircleIcon,
  MinusIcon,
  PackageIcon,
  PlusIcon,
  ShoppingCartIcon,
  XIcon,
} from 'lucide-react';
import { publicoApi } from '../../api/publico';
import { ApiError } from '../../api/client';
import { ModalPortal } from '../ui/ModalPortal';
import { formatMoneda } from '../../types';
import type { PedidoCreado, ProductoPublico, Turno } from '../../types';
import { miniatura } from '../../utils/imagenes';

interface TiendaProps {
  slug: string;
  onClose: () => void;
  /** Turno recién reservado: completa los datos del cliente y queda vinculado al pedido. */
  turno?: Turno | null;
}

/** productoId → cantidad */
type Carrito = Record<string, number>;

const claveCarrito = (slug: string) => `turnero_carrito_${slug}`;

function leerCarrito(slug: string): Carrito {
  try {
    return JSON.parse(localStorage.getItem(claveCarrito(slug)) ?? '{}') as Carrito;
  } catch {
    return {};
  }
}

/** Quita lo que ya no existe y baja las cantidades que superan el tope actual. */
function ajustarAlCatalogo(carrito: Carrito, productos: ProductoPublico[]): Carrito {
  const ajustado: Carrito = {};
  for (const p of productos) {
    const cantidad = Math.min(Number(carrito[p.id]) || 0, p.maximoPorPedido);
    if (cantidad > 0) ajustado[p.id] = cantidad;
  }
  return ajustado;
}

function Foto({ url, nombre, lado, className = '' }: { url?: string; nombre: string; lado: number; className?: string }) {
  return url ? (
    <img src={miniatura(url, lado)} alt={nombre} loading="lazy" className={`object-cover ${className}`} />
  ) : (
    <div className={`flex items-center justify-center bg-white/5 ${className}`}>
      <PackageIcon className="w-1/3 h-1/3 text-white/25" />
    </div>
  );
}

function Cantidad({ producto, cantidad, onChange }: {
  producto: ProductoPublico;
  cantidad: number;
  onChange: (cantidad: number) => void;
}) {
  if (producto.maximoPorPedido === 0)
    return <p className="h-10 flex items-center justify-center text-sm font-medium text-white/50">Sin stock</p>;

  if (cantidad === 0)
    return (
      <button
        onClick={() => onChange(1)}
        aria-label={`Agregar ${producto.nombre}`}
        className="w-full h-10 px-4 rounded-button bg-primary hover:bg-primary-dark text-white text-sm font-medium transition-colors"
      >
        Agregar
      </button>
    );

  const boton = 'w-10 h-10 flex items-center justify-center text-white hover:bg-white/15 disabled:opacity-30 transition-colors';
  return (
    <div className="flex items-center justify-between h-10 rounded-button border border-white/20 bg-white/10 overflow-hidden">
      <button onClick={() => onChange(cantidad - 1)} aria-label={`Quitar una unidad de ${producto.nombre}`} className={boton}>
        <MinusIcon className="w-4 h-4" />
      </button>
      <span aria-live="polite" className="min-w-[2rem] text-center text-sm font-bold text-white tabular-nums">{cantidad}</span>
      <button
        onClick={() => onChange(cantidad + 1)}
        disabled={cantidad >= producto.maximoPorPedido}
        aria-label={`Agregar una unidad de ${producto.nombre}`}
        className={boton}
      >
        <PlusIcon className="w-4 h-4" />
      </button>
    </div>
  );
}

export function Tienda({ slug, onClose, turno }: TiendaProps) {
  const [productos, setProductos] = useState<ProductoPublico[] | null>(null);
  const [errorCarga, setErrorCarga] = useState(false);
  const [carrito, setCarrito] = useState<Carrito>(() => leerCarrito(slug));
  const [vista, setVista] = useState<'catalogo' | 'carrito'>('catalogo');
  const [categoria, setCategoria] = useState('');
  const [detalle, setDetalle] = useState<ProductoPublico | null>(null);
  const [fotoActiva, setFotoActiva] = useState(0);

  const [nombre, setNombre] = useState(turno?.clienteNombre ?? '');
  const [telefono, setTelefono] = useState(turno?.clienteTelefono ?? '');
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [pedido, setPedido] = useState<PedidoCreado | null>(null);

  const guardarCarrito = useCallback((nuevo: Carrito) => {
    setCarrito(nuevo);
    try { localStorage.setItem(claveCarrito(slug), JSON.stringify(nuevo)); } catch { /* modo privado: solo en memoria */ }
  }, [slug]);

  const cargar = useCallback(async () => {
    setErrorCarga(false);
    try {
      const data = await publicoApi.productosBySlug(slug);
      setProductos(data);
      guardarCarrito(ajustarAlCatalogo(leerCarrito(slug), data));
    } catch {
      setErrorCarga(true);
    }
  }, [slug, guardarCarrito]);

  useEffect(() => { cargar(); }, [cargar]);

  // La página de atrás no debe scrollear mientras la tienda está abierta
  useEffect(() => {
    const previo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previo; };
  }, []);

  const cambiarCantidad = (id: string, cantidad: number) => {
    const nuevo = { ...carrito };
    if (cantidad > 0) nuevo[id] = cantidad; else delete nuevo[id];
    guardarCarrito(nuevo);
  };

  const enCarrito = (productos ?? []).filter((p) => carrito[p.id]);
  const unidades  = enCarrito.reduce((s, p) => s + carrito[p.id], 0);
  const total     = enCarrito.reduce((s, p) => s + carrito[p.id] * p.precio, 0);

  const categorias = Array.from(new Set((productos ?? []).flatMap((p) => p.categoria ?? [])));
  const visibles   = (productos ?? []).filter((p) => !categoria || p.categoria === categoria);

  // Cada vista empieza desde arriba, sin heredar el scroll de la anterior
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => { scroll.current?.scrollTo(0, 0); }, [vista, pedido]);

  const volver = () => {
    if (vista === 'carrito' && !pedido) setVista('catalogo');
    else onClose();
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setError('');
    try {
      const creado = await publicoApi.crearPedido(slug, {
        nombre: nombre.trim(),
        telefono: telefono.trim(),
        nota: nota.trim() || undefined,
        turnoId: turno?.id,
        items: enCarrito.map((p) => ({ productoId: p.id, cantidad: carrito[p.id] })),
      });
      guardarCarrito({});
      setPedido(creado);
      window.location.assign(creado.whatsappUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el pedido.');
      // 409: cambió el stock o el catálogo. Se recarga para que el carrito muestre lo que hay ahora.
      if (err instanceof ApiError && err.status === 409) await cargar();
    } finally {
      setEnviando(false);
    }
  };

  const input = 'w-full px-4 py-3 rounded-xl border border-white/20 bg-white/10 text-white placeholder-white/35 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/60 transition-all text-base';

  return (
    <ModalPortal>
      <div role="dialog" aria-modal="true" aria-label="Productos" className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-xl font-body">
        {/* El scroll va adentro: con backdrop-blur, los elementos fixed se ubican respecto de este diálogo y se moverían con el contenido */}
        <div ref={scroll} className="h-full overflow-y-auto">
        <header className="sticky top-0 z-10 border-b border-white/15 bg-black/60 backdrop-blur-md px-4 sm:px-6 py-4">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <button onClick={volver} aria-label="Volver" className="p-2 -ml-2 text-white/70 hover:text-white transition-colors">
              <ArrowLeftIcon className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
            <h2 className="font-heading font-bold text-base sm:text-lg text-white">
              {pedido ? 'Pedido' : vista === 'carrito' ? 'Tu carrito' : 'Productos'}
            </h2>
            <button
              onClick={() => setVista('carrito')}
              disabled={unidades === 0 || vista === 'carrito'}
              aria-label={`Ver carrito, ${unidades} unidades`}
              className="relative p-2 -mr-2 text-white disabled:text-white/40 transition-colors"
            >
              <ShoppingCartIcon className="w-5 h-5 sm:w-6 sm:h-6" />
              {unidades > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-[10px] font-bold text-white flex items-center justify-center">
                  {unidades}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 pb-28">
          {pedido ? (
            /* ── Pedido enviado ── */
            <div className="text-center py-10 max-w-md mx-auto">
              <CheckCircleIcon className="w-16 h-16 text-green-400 mx-auto mb-5" />
              <h3 className="text-2xl font-heading font-bold text-white mb-2">Pedido #{pedido.numero} listo</h3>
              <p className="text-white/70 mb-8">
                Falta un paso: enviá el mensaje en WhatsApp para coordinar el pago y la entrega con el negocio.
              </p>
              <a
                href={pedido.whatsappUrl}
                className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary-dark text-white px-6 py-3.5 rounded-button font-medium transition-colors mb-3"
              >
                <MessageCircleIcon className="w-5 h-5" /> Abrir WhatsApp
              </a>
              <button onClick={onClose} className="w-full border border-white/20 bg-white/10 hover:bg-white/20 text-white px-6 py-3.5 rounded-button font-medium transition-colors">
                Cerrar
              </button>
            </div>
          ) : errorCarga && !productos ? (
            <div className="text-center py-16">
              <p className="text-white/70 mb-4">No pudimos cargar los productos.</p>
              <button onClick={cargar} className="px-6 py-2.5 rounded-button bg-primary hover:bg-primary-dark text-white font-medium">Reintentar</button>
            </div>
          ) : !productos ? (
            <div className="flex justify-center py-16" role="status" aria-label="Cargando productos">
              <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : vista === 'catalogo' ? (
            /* ── Catálogo ── */
            <>
              {categorias.length >= 2 && (
                <div className="flex gap-2 mb-5 overflow-x-auto no-scrollbar pb-1">
                  {['', ...categorias].map((c) => (
                    <button
                      key={c || 'todos'}
                      onClick={() => setCategoria(c)}
                      aria-pressed={categoria === c}
                      className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap flex-shrink-0 border transition-colors ${
                        categoria === c ? 'bg-primary border-primary text-white' : 'bg-white/10 border-white/15 text-white/70 hover:bg-white/20'
                      }`}
                    >
                      {c || 'Todos'}
                    </button>
                  ))}
                </div>
              )}

              {visibles.length === 0 && (
                <p className="text-center text-white/60 py-16">No hay productos para mostrar.</p>
              )}

              <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
                {visibles.map((p) => {
                  const agotado = p.maximoPorPedido === 0;
                  return (
                    <li key={p.id} className="flex flex-col rounded-2xl border border-white/15 bg-white/10 overflow-hidden">
                      <button
                        onClick={() => { setDetalle(p); setFotoActiva(0); }}
                        className={`text-left flex-1 flex flex-col ${agotado ? 'grayscale opacity-60' : ''}`}
                      >
                        <span className="relative block w-full aspect-square">
                          <Foto url={p.imagenes[0]} nombre={p.nombre} lado={500} className="absolute inset-0 w-full h-full" />
                          {p.ultimasUnidades && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-amber-400 text-black text-[11px] font-bold">
                              Últimas unidades
                            </span>
                          )}
                        </span>
                        <span className="block p-3 pb-2">
                          <span className="block font-bold text-white text-sm sm:text-base leading-tight line-clamp-2">{p.nombre}</span>
                          <span className="block text-xs text-white/60 mt-0.5 first-letter:uppercase">{p.presentacion}</span>
                          <span className="block font-bold text-white mt-1.5">{formatMoneda(p.precio)}</span>
                        </span>
                      </button>
                      <div className="p-3 pt-0">
                        <Cantidad producto={p} cantidad={carrito[p.id] ?? 0} onChange={(c) => cambiarCantidad(p.id, c)} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : enCarrito.length === 0 ? (
            <div className="text-center py-16">
              {error && <p role="alert" className="mb-6 text-sm text-red-300">{error}</p>}
              <ShoppingCartIcon className="w-12 h-12 text-white/25 mx-auto mb-4" />
              <p className="text-white/70 mb-5">Tu carrito está vacío.</p>
              <button onClick={() => { setError(''); setVista('catalogo'); }} className="px-6 py-2.5 rounded-button bg-primary hover:bg-primary-dark text-white font-medium">
                Ver productos
              </button>
            </div>
          ) : (
            /* ── Carrito y datos ── */
            <form onSubmit={enviar} className="max-w-xl mx-auto space-y-6">
              <ul className="rounded-2xl border border-white/15 bg-white/10 divide-y divide-white/10">
                {enCarrito.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 p-3">
                    <Foto url={p.imagenes[0]} nombre="" lado={120} className="w-14 h-14 rounded-lg flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-white leading-tight">{p.nombre}</p>
                      <p className="text-xs text-white/60 first-letter:uppercase">{p.presentacion}</p>
                      <p className="text-sm text-white mt-0.5">{formatMoneda(p.precio * carrito[p.id])}</p>
                    </div>
                    <div className="w-28 flex-shrink-0">
                      <Cantidad producto={p} cantidad={carrito[p.id]} onChange={(c) => cambiarCantidad(p.id, c)} />
                    </div>
                  </li>
                ))}
                <li className="flex justify-between p-4 font-bold text-white">
                  <span>Total</span><span>{formatMoneda(total)}</span>
                </li>
              </ul>

              <div className="space-y-4">
                <label className="block">
                  <span className="block text-sm font-medium text-white/80 mb-1.5">Nombre</span>
                  <input required maxLength={200} value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" className={input} />
                </label>
                <label className="block">
                  <span className="block text-sm font-medium text-white/80 mb-1.5">Teléfono</span>
                  <input
                    required type="tel" maxLength={50} value={telefono} autoComplete="tel"
                    onChange={(e) => setTelefono(e.target.value.replace(/[^0-9\s\-+()]/g, ''))}
                    className={input}
                  />
                </label>
                <label className="block">
                  <span className="block text-sm font-medium text-white/80 mb-1.5">Nota (opcional)</span>
                  <textarea rows={2} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} className={`${input} resize-none`} />
                </label>
              </div>

              {error && (
                <p role="alert" className="text-sm text-red-300 bg-red-500/15 border border-red-400/25 rounded-lg px-4 py-3">{error}</p>
              )}

              <div>
                <button
                  type="submit"
                  disabled={enviando || !nombre.trim() || !telefono.trim()}
                  className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed text-white px-6 py-3.5 rounded-button font-medium transition-colors"
                >
                  <MessageCircleIcon className="w-5 h-5" />
                  {enviando ? 'Preparando pedido...' : 'Enviar pedido por WhatsApp'}
                </button>
                <p className="text-center text-xs text-white/60 mt-3">El pago y la entrega se coordinan por WhatsApp.</p>
              </div>
            </form>
          )}
        </main>
        </div>

        {/* ── Barra del carrito ── */}
        {vista === 'catalogo' && !pedido && unidades > 0 && (
          <div className="fixed bottom-0 inset-x-0 p-4 pb-safe-4 bg-gradient-to-t from-black to-transparent">
            <button
              onClick={() => setVista('carrito')}
              className="max-w-xl w-full mx-auto flex items-center justify-between bg-primary hover:bg-primary-dark text-white px-5 py-3.5 rounded-button font-medium shadow-lg transition-colors"
            >
              <span>Ver carrito ({unidades})</span>
              <span className="font-bold">{formatMoneda(total)}</span>
            </button>
          </div>
        )}

        {/* ── Detalle del producto ── */}
        {detalle && (
          <div className="fixed inset-0 z-20 flex items-end sm:items-center justify-center bg-black/70 sm:p-6" onClick={() => setDetalle(null)}>
            <div
              role="dialog" aria-modal="true" aria-label={detalle.nombre}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[92vh] overflow-y-auto bg-[#17211e] border border-white/15 rounded-t-2xl sm:rounded-2xl"
            >
              <div className="relative">
                <Foto url={detalle.imagenes[fotoActiva]} nombre={detalle.nombre} lado={900} className="w-full aspect-square" />
                <button onClick={() => setDetalle(null)} aria-label="Cerrar detalle" className="absolute top-3 right-3 p-2 rounded-full bg-black/60 text-white">
                  <XIcon className="w-5 h-5" />
                </button>
              </div>
              {detalle.imagenes.length > 1 && (
                <div className="flex gap-2 px-4 pt-3">
                  {detalle.imagenes.map((url, i) => (
                    <button
                      key={url} onClick={() => setFotoActiva(i)}
                      aria-label={`Ver foto ${i + 1}`} aria-pressed={fotoActiva === i}
                      className={`rounded-lg overflow-hidden border-2 ${fotoActiva === i ? 'border-primary-light' : 'border-transparent opacity-60'}`}
                    >
                      <Foto url={url} nombre="" lado={120} className="w-14 h-14" />
                    </button>
                  ))}
                </div>
              )}
              <div className="p-4 pb-safe-4">
                <h3 className="font-heading font-bold text-xl text-white">{detalle.nombre}</h3>
                <p className="text-sm text-white/60 first-letter:uppercase">{detalle.presentacion}</p>
                <p className="font-bold text-lg text-white mt-2">{formatMoneda(detalle.precio)}</p>
                {detalle.descripcion && (
                  <p className="text-sm text-white/75 mt-3 whitespace-pre-line">{detalle.descripcion}</p>
                )}
                <div className="mt-5">
                  <Cantidad producto={detalle} cantidad={carrito[detalle.id] ?? 0} onChange={(c) => cambiarCantidad(detalle.id, c)} />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalPortal>
  );
}
