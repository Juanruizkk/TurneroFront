import React, { useState } from 'react';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import { ModalPortal } from '../ui/ModalPortal';
import { MEDIOS_PAGO, fechaLocal, formatMoneda } from '../../types';
import type { CobrarPedidoDto, MedioPago, Pedido } from '../../types';

type Modo = 'total' | 'parcial' | 'cuotas';

const MODOS: { valor: Modo; label: string }[] = [
  { valor: 'total',   label: 'Todo' },
  { valor: 'parcial', label: 'Una parte' },
  { valor: 'cuotas',  label: 'En cuotas' },
];

const MAX_CUOTAS = 24;
const CAMPO = 'w-full px-3 py-2 rounded-input border border-border bg-surface-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm';

interface FilaCuota { monto: string; vencimiento: string }

/** Centavos enteros, para comparar sumas sin errores de redondeo. */
const centavos = (s: string | number) => Math.round(Number(s || 0) * 100);

/** Hoy + n meses. Si el día no existe (31 → febrero), usa el último del mes. */
function enMeses(n: number): string {
  const hoy = new Date();
  const d = new Date(hoy.getFullYear(), hoy.getMonth() + n, 1);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(hoy.getDate(), ultimo));
  return fechaLocal(d);
}

/** Reparte el saldo en pesos enteros; la diferencia va en la última cuota. */
function repartir(totalCentavos: number, cantidad: number): FilaCuota[] {
  const base = Math.floor(totalCentavos / cantidad / 100) * 100;
  return Array.from({ length: cantidad }, (_, i) => ({
    monto: String((i === cantidad - 1 ? totalCentavos - base * (cantidad - 1) : base) / 100),
    vencimiento: enMeses(i + 1),
  }));
}

interface Props {
  pedido: Pedido;
  ocupado: boolean;
  onCerrar: () => void;
  onCobrar: (dto: CobrarPedidoDto) => void;
}

export function CobrarPedidoModal({ pedido, ocupado, onCerrar, onCobrar }: Props) {
  const saldo = centavos(pedido.saldo);
  const proxima = pedido.cuotas.find((c) => c.pendiente > 0);

  const [modo, setModo] = useState<Modo>(proxima ? 'parcial' : 'total');
  const [medioPago, setMedioPago] = useState<MedioPago>('Efectivo');
  const [fechaPago, setFechaPago] = useState(() => fechaLocal());
  const [monto, setMonto] = useState(proxima ? String(proxima.pendiente) : '');
  const [anticipo, setAnticipo] = useState('');
  const [cuotas, setCuotas] = useState<FilaCuota[]>(() => repartir(saldo, 3));

  const aPagarEnCuotas = saldo - centavos(anticipo);
  const diferencia = aPagarEnCuotas - cuotas.reduce((s, c) => s + centavos(c.monto), 0);
  const cobraAhora = modo === 'total' ? saldo : centavos(modo === 'parcial' ? monto : anticipo);

  const error =
    cobraAhora < 0 ? 'El monto no puede ser negativo.'
    : cobraAhora > saldo ? `El monto supera el saldo de ${formatMoneda(pedido.saldo)}.`
    : modo !== 'cuotas' ? null
    : aPagarEnCuotas === 0 ? 'Con ese anticipo no queda nada para pagar en cuotas.'
    : cuotas.some((c) => centavos(c.monto) <= 0 || !c.vencimiento) ? 'Completá el monto y la fecha de cada cuota.'
    : diferencia !== 0 ? `${diferencia > 0 ? 'Faltan' : 'Sobran'} ${formatMoneda(Math.abs(diferencia) / 100)} para llegar a ${formatMoneda(aPagarEnCuotas / 100)}.`
    : null;

  const editar = (i: number, cambio: Partial<FilaCuota>) =>
    setCuotas((prev) => prev.map((c, j) => (j === i ? { ...c, ...cambio } : c)));

  const cambiarAnticipo = (valor: string) => {
    setAnticipo(valor);
    const resto = saldo - centavos(valor);
    if (resto > 0) setCuotas((prev) => repartir(resto, prev.length).map((c, i) => ({ ...c, vencimiento: prev[i].vencimiento })));
  };

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (ocupado || error || (modo === 'parcial' && cobraAhora === 0)) return;
    onCobrar({
      medioPago,
      monto: cobraAhora / 100,
      fechaPago: cobraAhora > 0 ? fechaPago : undefined,
      cuotas: modo === 'cuotas'
        ? cuotas.map((c) => ({ monto: centavos(c.monto) / 100, vencimiento: c.vencimiento }))
        : undefined,
    });
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-text-primary/20 backdrop-blur-sm p-4"
        onKeyDown={(e) => { if (e.key === 'Escape' && !ocupado) onCerrar(); }}
      >
        <form onSubmit={enviar} role="dialog" aria-modal="true" aria-labelledby="cobrar-titulo"
          className="bg-surface rounded-card shadow-2xl w-full max-w-md max-h-full overflow-y-auto p-6">
          <h3 id="cobrar-titulo" className="font-heading font-bold text-xl text-text-primary">Cobrar pedido #{pedido.numero}</h3>
          <p className="text-2xl font-bold text-primary mt-3">{formatMoneda(pedido.saldo)}</p>
          <p className="text-sm text-text-secondary mb-4">
            {pedido.totalCobrado > 0 ? `Saldo. Ya pagó ${formatMoneda(pedido.totalCobrado)} de ${formatMoneda(pedido.total)}.` : 'Total del pedido'}
          </p>

          <div role="group" aria-label="Cuánto se cobra" className="grid grid-cols-3 gap-1 p-1 mb-4 bg-surface-background border border-border rounded-button">
            {MODOS.map((m) => (
              <button key={m.valor} type="button" aria-pressed={modo === m.valor} onClick={() => setModo(m.valor)}
                className={`py-1.5 rounded-md text-sm font-medium transition-colors ${modo === m.valor ? 'bg-primary text-white' : 'text-text-secondary hover:text-primary'}`}>
                {m.label}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {modo === 'parcial' && (
              <label className="block">
                <span className="block text-sm font-medium text-text-primary mb-1">Cuánto paga ahora</span>
                <input type="number" inputMode="decimal" min="0.01" step="0.01" required autoFocus value={monto}
                  onChange={(e) => setMonto(e.target.value)} className={CAMPO} />
                {proxima && <span className="block text-xs text-text-muted mt-1">Cuota {proxima.numero} de {pedido.cuotas.length}: {formatMoneda(proxima.pendiente)}</span>}
              </label>
            )}

            {modo === 'cuotas' && (
              <>
                {pedido.cuotas.length > 0 && <p className="text-sm text-text-secondary">Este plan reemplaza al anterior.</p>}
                <label className="block">
                  <span className="block text-sm font-medium text-text-primary mb-1">Anticipo (opcional)</span>
                  <input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" value={anticipo}
                    onChange={(e) => cambiarAnticipo(e.target.value)} className={CAMPO} />
                </label>
                <fieldset>
                  <legend className="text-sm font-medium text-text-primary mb-1">Cuotas</legend>
                  <div className="space-y-2">
                    {cuotas.map((c, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="w-5 text-sm text-text-muted tabular-nums">{i + 1}</span>
                        <input type="number" inputMode="decimal" min="0.01" step="0.01" required aria-label={`Monto de la cuota ${i + 1}`}
                          value={c.monto} onChange={(e) => editar(i, { monto: e.target.value })} className={`${CAMPO} min-w-0`} />
                        <input type="date" required min={fechaLocal()} aria-label={`Vencimiento de la cuota ${i + 1}`}
                          value={c.vencimiento} onChange={(e) => editar(i, { vencimiento: e.target.value })} className={`${CAMPO} min-w-0`} />
                        <button type="button" disabled={cuotas.length === 1} aria-label={`Quitar la cuota ${i + 1}`}
                          onClick={() => setCuotas((prev) => prev.filter((_, j) => j !== i))}
                          className="p-2 text-text-muted hover:text-error disabled:opacity-30">
                          <Trash2Icon className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between mt-2 text-sm">
                    <button type="button" disabled={cuotas.length >= MAX_CUOTAS}
                      onClick={() => setCuotas((prev) => [...prev, { monto: diferencia > 0 ? String(diferencia / 100) : '', vencimiento: enMeses(prev.length + 1) }])}
                      className="flex items-center gap-1 text-primary hover:underline disabled:opacity-50">
                      <PlusIcon className="w-4 h-4" /> Agregar cuota
                    </button>
                    <button type="button" disabled={aPagarEnCuotas <= 0}
                      onClick={() => setCuotas((prev) => repartir(aPagarEnCuotas, prev.length).map((c, i) => ({ ...c, vencimiento: prev[i].vencimiento })))}
                      className="text-primary hover:underline disabled:opacity-50">
                      Repartir en partes iguales
                    </button>
                  </div>
                </fieldset>
              </>
            )}

            {(modo !== 'cuotas' || cobraAhora > 0) && (
              <div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block min-w-0">
                    <span className="block text-sm font-medium text-text-primary mb-1">Medio de pago</span>
                    <select value={medioPago} onChange={(e) => setMedioPago(e.target.value as MedioPago)} className={CAMPO}>
                      {MEDIOS_PAGO.map((m) => <option key={m.valor} value={m.valor}>{m.label}</option>)}
                    </select>
                  </label>
                  <label className="block min-w-0">
                    <span className="block text-sm font-medium text-text-primary mb-1">Fecha del cobro</span>
                    <input type="date" required min={fechaLocal(new Date(pedido.fechaCreacion))} max={fechaLocal()}
                      value={fechaPago} onChange={(e) => setFechaPago(e.target.value)} className={CAMPO} />
                  </label>
                </div>
                {fechaPago && fechaPago !== fechaLocal() && (
                  <p className="text-xs text-text-muted mt-1">El pedido guarda esta fecha. La plata se suma a la caja abierta hoy.</p>
                )}
              </div>
            )}

            {error && <p role="alert" className="text-sm text-error">{error}</p>}
          </div>

          <div className="flex gap-3 mt-6">
            <button type="button" onClick={onCerrar} disabled={ocupado}
              className="flex-1 px-4 py-2 rounded-button text-sm font-medium border border-border text-text-secondary hover:bg-surface-background transition-colors disabled:opacity-50">
              Volver
            </button>
            <button type="submit" disabled={ocupado || !!error}
              className="flex-1 px-4 py-2 rounded-button text-sm font-medium bg-primary hover:bg-primary-dark text-white transition-colors disabled:opacity-50">
              {modo === 'cuotas' && cobraAhora === 0 ? 'Guardar cuotas' : `Cobrar ${formatMoneda(Math.max(cobraAhora, 0) / 100)}`}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
