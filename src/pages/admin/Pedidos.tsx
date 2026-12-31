import React, { useCallback, useEffect, useState } from 'react';
import { CalendarIcon, MessageCircleIcon, RefreshCwIcon, ShoppingBagIcon } from 'lucide-react';
import { pedidosApi } from '../../api/pedidos';
import { ModalPortal } from '../../components/ui/ModalPortal';
import { Pagination } from '../../components/ui/Pagination';
import { ToastContainer } from '../../components/ui/Toast';
import { useAuth } from '../../contexts/AuthContext';
import { useConfirmDialog } from '../../hooks/useConfirmDialog';
import { useToast } from '../../hooks/useToast';
import { formatFechaLarga, formatHora, formatMoneda } from '../../types';
import type { EstadoPedido, MedioPago, Pedido } from '../../types';

const PAGE_SIZE = 20;

const FILTROS: { valor: EstadoPedido | ''; label: string }[] = [
  { valor: 'Pendiente', label: 'Pendientes' },
  { valor: 'Confirmado', label: 'Confirmados' },
  { valor: 'Cobrado', label: 'Cobrados' },
  { valor: 'Cancelado', label: 'Cancelados' },
  { valor: '', label: 'Todos' },
];

const ESTADO_CLASS: Record<EstadoPedido, string> = {
  Pendiente:  'bg-amber-100 text-amber-800',
  Confirmado: 'bg-blue-100 text-blue-800',
  Cobrado:    'bg-green-100 text-green-800',
  Cancelado:  'bg-gray-100 text-gray-600',
};

const MEDIOS: { valor: MedioPago; label: string }[] = [
  { valor: 'Efectivo', label: 'Efectivo' },
  { valor: 'Transferencia', label: 'Transferencia' },
  { valor: 'MercadoPago', label: 'Mercado Pago' },
  { valor: 'Tarjeta', label: 'Tarjeta' },
  { valor: 'Otro', label: 'Otro' },
];

const BTN = 'px-4 py-2 rounded-button text-sm font-medium transition-colors disabled:opacity-50';
const BTN_PRIMARIO = `${BTN} bg-primary hover:bg-primary-dark text-white`;
const BTN_SECUNDARIO = `${BTN} border border-border text-text-secondary hover:bg-surface-background`;

export function Pedidos() {
  const { user } = useAuth();
  const esAdmin = user?.esOwner || user?.rol === 'Administrativo';
  const { toasts, addToast, dismiss } = useToast();
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const [filtro, setFiltro] = useState<EstadoPedido | ''>('Pendiente');
  const [page, setPage] = useState(1);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [cobrando, setCobrando] = useState<Pedido | null>(null);
  const [medioPago, setMedioPago] = useState<MedioPago>('Efectivo');

  const cargar = useCallback(async () => {
    try {
      const data = await pedidosApi.listar(filtro, page, PAGE_SIZE);
      setPedidos(data.items);
      setTotal(data.total);
      // Al vaciar la última página, volver a la anterior
      if (data.items.length === 0 && page > 1) setPage(page - 1);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'No se pudieron cargar los pedidos.');
    } finally {
      setLoading(false);
    }
  }, [filtro, page, addToast]);

  useEffect(() => { setLoading(true); cargar(); }, [cargar]);

  const ejecutar = async (accion: () => Promise<Pedido>, exito: string): Promise<boolean> => {
    setOcupado(true);
    try {
      await accion();
      addToast('success', exito);
      return true;
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'No se pudo actualizar el pedido.');
      return false;
    } finally {
      await cargar();
      setOcupado(false);
    }
  };

  const cancelar = async (p: Pedido) => {
    const ok = await confirm({
      title: `¿Cancelar el pedido #${p.numero}?`,
      description: p.estado === 'Confirmado' ? 'Los productos vuelven al stock.' : 'El stock no cambia, porque todavía no se había descontado.',
      confirmLabel: 'Sí, cancelar pedido',
    });
    if (ok) ejecutar(() => pedidosApi.cancelar(p.id), `Pedido #${p.numero} cancelado.`);
  };

  const anular = async (p: Pedido) => {
    const ok = await confirm({
      title: `¿Anular el cobro del pedido #${p.numero}?`,
      description: `Se registra un retiro de ${formatMoneda(p.total)} en la caja abierta y el pedido vuelve a Confirmado.`,
      confirmLabel: 'Sí, anular cobro',
    });
    if (ok) ejecutar(() => pedidosApi.anularCobro(p.id), 'Cobro anulado.');
  };

  const cobrar = async () => {
    if (!cobrando) return;
    if (await ejecutar(() => pedidosApi.cobrar(cobrando.id, medioPago), `Pedido #${cobrando.numero} cobrado.`))
      setCobrando(null);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-heading font-bold text-text-primary">Pedidos</h2>
          <p className="text-text-secondary text-sm mt-1">Confirmar descuenta el stock. Cobrar registra el ingreso en Caja.</p>
        </div>
        <button onClick={cargar} aria-label="Actualizar" title="Actualizar" className="p-2 text-text-secondary hover:text-primary hover:bg-primary/10 rounded-md transition-colors">
          <RefreshCwIcon className="w-5 h-5" />
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {FILTROS.map((f) => (
          <button
            key={f.label}
            onClick={() => { setFiltro(f.valor); setPage(1); }}
            aria-pressed={filtro === f.valor}
            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap border transition-colors ${
              filtro === f.valor ? 'bg-primary border-primary text-white' : 'bg-surface border-border text-text-secondary hover:border-primary hover:text-primary'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : pedidos.length === 0 ? (
        <div className="bg-surface rounded-card border border-border p-16 text-center">
          <ShoppingBagIcon className="w-12 h-12 text-text-muted mx-auto mb-4" />
          <p className="text-text-secondary">No hay pedidos {filtro ? `en estado ${filtro.toLowerCase()}` : 'todavía'}.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {pedidos.map((p) => (
            <article key={p.id} className="bg-surface rounded-card border border-border shadow-sm p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3">
                <h3 className="font-heading font-bold text-lg text-text-primary">#{p.numero}</h3>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${ESTADO_CLASS[p.estado]}`}>{p.estado}</span>
                {p.medioPago && <span className="text-xs text-text-secondary">{MEDIOS.find((m) => m.valor === p.medioPago)?.label}</span>}
                <time className="text-sm text-text-secondary sm:ml-auto">
                  {new Date(p.fechaCreacion).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </time>
              </div>

              <div className="grid md:grid-cols-2 gap-4 text-sm">
                <div className="space-y-1.5">
                  <p className="font-medium text-text-primary">{p.clienteNombre}</p>
                  {p.clienteWhatsapp ? (
                    <a href={`https://wa.me/${p.clienteWhatsapp}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-primary hover:underline">
                      <MessageCircleIcon className="w-4 h-4" /> {p.clienteTelefono}
                    </a>
                  ) : <p className="text-text-secondary">{p.clienteTelefono}</p>}
                  {p.turnoFecha && (
                    <p className="flex items-center gap-1.5 text-text-secondary">
                      <CalendarIcon className="w-4 h-4" /> Turno: {formatFechaLarga(p.turnoFecha)}, {formatHora(p.turnoFecha)}
                    </p>
                  )}
                  {p.nota && <p className="text-text-secondary whitespace-pre-line">Nota: {p.nota}</p>}
                </div>
                <ul className="space-y-1">
                  {p.items.map((i) => (
                    <li key={i.productoId} className="flex justify-between gap-4 text-text-secondary">
                      <span>{i.cantidad} x {i.nombreProducto} <span className="text-xs">({i.presentacion})</span></span>
                      <span className="tabular-nums">{formatMoneda(i.cantidad * i.precioUnitario)}</span>
                    </li>
                  ))}
                  <li className="flex justify-between font-bold text-text-primary border-t border-border pt-1.5">
                    <span>Total</span><span className="tabular-nums">{formatMoneda(p.total)}</span>
                  </li>
                </ul>
              </div>

              {p.estado !== 'Cancelado' && (p.estado !== 'Cobrado' || esAdmin) && (
                <div className="flex flex-wrap justify-end gap-2 mt-4 pt-4 border-t border-border">
                  {p.estado === 'Cobrado' ? (
                    <button onClick={() => anular(p)} disabled={ocupado} className={BTN_SECUNDARIO}>Anular cobro</button>
                  ) : (
                    <>
                      <button onClick={() => cancelar(p)} disabled={ocupado} className={BTN_SECUNDARIO}>Cancelar pedido</button>
                      {p.estado === 'Pendiente' ? (
                        <button onClick={() => ejecutar(() => pedidosApi.confirmar(p.id), `Pedido #${p.numero} confirmado. Stock descontado.`)} disabled={ocupado} className={BTN_PRIMARIO}>
                          Confirmar
                        </button>
                      ) : (
                        <button onClick={() => { setMedioPago('Efectivo'); setCobrando(p); }} disabled={ocupado} className={BTN_PRIMARIO}>
                          Registrar cobro
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </article>
          ))}
          <Pagination page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} total={total} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </div>
      )}

      {cobrando && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-text-primary/20 backdrop-blur-sm px-4">
            <div role="dialog" aria-modal="true" aria-label="Registrar cobro" className="bg-surface rounded-card shadow-2xl w-full max-w-sm p-6">
              <h3 className="font-heading font-bold text-xl text-text-primary">Cobrar pedido #{cobrando.numero}</h3>
              <p className="text-2xl font-bold text-primary my-3">{formatMoneda(cobrando.total)}</p>
              <label className="block">
                <span className="block text-sm font-medium text-text-primary mb-1">Medio de pago</span>
                <select value={medioPago} onChange={(e) => setMedioPago(e.target.value as MedioPago)} className="w-full px-3 py-2 rounded-input border border-border bg-surface-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm">
                  {MEDIOS.map((m) => <option key={m.valor} value={m.valor}>{m.label}</option>)}
                </select>
              </label>
              <div className="flex gap-3 mt-6">
                <button onClick={() => setCobrando(null)} className={`${BTN_SECUNDARIO} flex-1`}>Volver</button>
                <button onClick={cobrar} disabled={ocupado} className={`${BTN_PRIMARIO} flex-1`}>Registrar cobro</button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismiss} />
      {ConfirmDialog}
    </div>
  );
}
