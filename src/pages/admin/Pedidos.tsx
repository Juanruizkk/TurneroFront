import React, { useCallback, useEffect, useState } from 'react';
import { CalendarIcon, MessageCircleIcon, RefreshCwIcon, ShoppingBagIcon } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { pedidosApi, type FiltroPedidos } from '../../api/pedidos';
import { CobrarPedidoModal } from '../../components/admin/CobrarPedidoModal';
import { Pagination } from '../../components/ui/Pagination';
import { ToastContainer } from '../../components/ui/Toast';
import { useAuth } from '../../contexts/AuthContext';
import { useConfirmDialog } from '../../hooks/useConfirmDialog';
import { useToast } from '../../hooks/useToast';
import { formatFechaCorta, formatFechaLarga, formatHora, formatMoneda, labelMedioPago } from '../../types';
import type { CobrarPedidoDto, EstadoPedido, Pedido } from '../../types';
import { PEDIDOS_CAMBIO, PEDIDOS_NUEVO } from '../../utils/eventosPedidos';

const PAGE_SIZE = 20;

const FILTROS: { valor: FiltroPedidos; label: string }[] = [
  { valor: 'Pendiente', label: 'Pendientes' },
  { valor: 'Confirmado', label: 'Confirmados' },
  { valor: 'ConSaldo', label: 'Con saldo' },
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

const BTN = 'px-4 py-2 rounded-button text-sm font-medium transition-colors disabled:opacity-50';
const BTN_PRIMARIO = `${BTN} bg-primary hover:bg-primary-dark text-white`;
const BTN_SECUNDARIO = `${BTN} border border-border text-text-secondary hover:bg-surface-background`;

export function Pedidos() {
  const { user } = useAuth();
  const esAdmin = user?.esOwner || user?.rol === 'Administrativo';
  const { toasts, addToast, dismiss } = useToast();
  const { confirm, ConfirmDialog } = useConfirmDialog();

  // En la URL, para que los avisos de la campanita abran el filtro que corresponde
  const [params, setParams] = useSearchParams();
  const enUrl = params.get('filtro');
  const filtro = FILTROS.find((f) => (f.valor || 'Todos') === enUrl)?.valor ?? 'Pendiente';
  const [page, setPage] = useState(1);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [cobrando, setCobrando] = useState<Pedido | null>(null);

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
  useEffect(() => { setPage(1); }, [filtro]);

  useEffect(() => {
    window.addEventListener(PEDIDOS_NUEVO, cargar);
    return () => window.removeEventListener(PEDIDOS_NUEVO, cargar);
  }, [cargar]);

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
      window.dispatchEvent(new Event(PEDIDOS_CAMBIO));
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
      description: [
        p.totalCobrado > 0 && `Se registra un retiro de ${formatMoneda(p.totalCobrado)} en la caja abierta.`,
        p.cuotas.length > 0 && 'Se borran las cuotas pactadas.',
        'El pedido queda Confirmado y sin pagos.',
      ].filter(Boolean).join(' '),
      confirmLabel: 'Sí, anular cobro',
    });
    if (ok) ejecutar(() => pedidosApi.anularCobro(p.id), 'Cobro anulado.');
  };

  const cobrar = async (dto: CobrarPedidoDto) => {
    if (!cobrando) return;
    const resto = Math.round((cobrando.saldo - dto.monto) * 100) / 100;
    const exito = resto === 0 ? `Pedido #${cobrando.numero} cobrado.`
      : dto.monto === 0 ? `Cuotas del pedido #${cobrando.numero} guardadas.`
      : `Pago registrado. Quedan ${formatMoneda(resto)} del pedido #${cobrando.numero}.`;
    if (await ejecutar(() => pedidosApi.cobrar(cobrando.id, dto), exito))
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
            onClick={() => setParams({ filtro: f.valor || 'Todos' }, { replace: true })}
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
          <p className="text-text-secondary">No hay pedidos {filtro === 'ConSaldo' ? 'con saldo por cobrar' : filtro ? `en estado ${filtro.toLowerCase()}` : 'todavía'}.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {pedidos.map((p) => (
            <article key={p.id} className="bg-surface rounded-card border border-border shadow-sm p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3">
                <h3 className="font-heading font-bold text-lg text-text-primary">#{p.numero}</h3>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${ESTADO_CLASS[p.estado]}`}>{p.estado}</span>
                {p.estado === 'Confirmado' && p.totalCobrado > 0 && <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">Pago parcial</span>}
                {p.cuotas.some((c) => c.paraCobrar) && <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-red-100 text-red-700">Cuota para cobrar</span>}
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
                  {p.pagos.map((pago, i) => (
                    <li key={i} className="flex justify-between gap-4 text-text-secondary">
                      <span>Pagó el {formatFechaCorta(pago.fecha)} <span className="text-xs">({labelMedioPago(pago.medioPago)})</span></span>
                      <span className="tabular-nums">-{formatMoneda(pago.monto)}</span>
                    </li>
                  ))}
                  {p.estado === 'Confirmado' && p.totalCobrado > 0 && (
                    <li className="flex justify-between font-bold text-text-primary">
                      <span>Saldo</span><span className="tabular-nums">{formatMoneda(p.saldo)}</span>
                    </li>
                  )}
                </ul>
              </div>

              {p.cuotas.length > 0 && p.estado === 'Confirmado' && (
                <div className="mt-4 pt-4 border-t border-border">
                  <h4 className="text-sm font-medium text-text-primary mb-2">Cuotas</h4>
                  <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 text-sm">
                    {p.cuotas.map((c) => (
                      <li key={c.numero} className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg border ${c.paraCobrar ? 'border-red-200 bg-red-50' : 'border-border'}`}>
                        <span className="text-text-secondary">{c.numero}. {formatFechaCorta(c.vencimiento)}</span>
                        <span className="text-right">
                          <span className={`tabular-nums font-medium ${c.pendiente === 0 ? 'text-text-muted line-through' : 'text-text-primary'}`}>{formatMoneda(c.pendiente || c.monto)}</span>
                          <span className={`block text-xs ${c.pendiente === 0 ? 'text-success' : c.paraCobrar ? 'text-red-700' : 'text-text-muted'}`}>
                            {c.pendiente === 0 ? `Pagada${c.pagadaEl ? ` el ${formatFechaCorta(c.pagadaEl)}` : ''}` : c.paraCobrar ? 'Para cobrar' : c.pendiente < c.monto ? 'Resta pagar' : 'Pendiente'}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {p.estado !== 'Cancelado' && (p.estado !== 'Cobrado' || esAdmin) && (
                <div className="flex flex-wrap justify-end gap-2 mt-4 pt-4 border-t border-border">
                  {p.estado === 'Cobrado' ? (
                    <button onClick={() => anular(p)} disabled={ocupado} className={BTN_SECUNDARIO}>Anular cobro</button>
                  ) : (
                    <>
                      {p.totalCobrado > 0 || p.cuotas.length > 0 ? (
                        esAdmin && <button onClick={() => anular(p)} disabled={ocupado} className={BTN_SECUNDARIO}>{p.totalCobrado > 0 ? 'Anular cobro' : 'Anular cuotas'}</button>
                      ) : (
                        <button onClick={() => cancelar(p)} disabled={ocupado} className={BTN_SECUNDARIO}>Cancelar pedido</button>
                      )}
                      {p.estado === 'Pendiente' ? (
                        <button onClick={() => ejecutar(() => pedidosApi.confirmar(p.id), `Pedido #${p.numero} confirmado. Stock descontado.`)} disabled={ocupado} className={BTN_PRIMARIO}>
                          Confirmar
                        </button>
                      ) : (
                        <button onClick={() => setCobrando(p)} disabled={ocupado} className={BTN_PRIMARIO}>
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
        <CobrarPedidoModal key={cobrando.id} pedido={cobrando} ocupado={ocupado} onCerrar={() => setCobrando(null)} onCobrar={cobrar} />
      )}

      <ToastContainer toasts={toasts} onDismiss={dismiss} />
      {ConfirmDialog}
    </div>
  );
}
