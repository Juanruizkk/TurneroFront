import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { XIcon } from 'lucide-react';
import { ModalPortal } from '../ui/ModalPortal';
import { suscripcionesAdminApi } from '../../api/superadmin';
import { MEDIOS_PAGO, fechaLocal } from '../../types';
import type { MedioPago, PagoRegistrado } from '../../types';

interface RegistrarPagoModalProps {
  sucursalId: string;
  sucursalNombre: string;
  onClose: () => void;
  onRegistrado: (resultado: PagoRegistrado, extendido: boolean) => void;
}

const campo =
  'w-full px-3 py-2 border border-border rounded-button text-sm bg-surface focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary';

export function RegistrarPagoModal({ sucursalId, sucursalNombre, onClose, onRegistrado }: RegistrarPagoModalProps) {
  const [monto, setMonto]         = useState('');
  const [medioPago, setMedioPago] = useState<MedioPago>('Transferencia');
  const [fechaPago, setFechaPago] = useState(() => fechaLocal());
  const [extender, setExtender]   = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError]         = useState('');

  const cerrar = () => { if (!guardando) onClose(); };

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);
    setError('');
    try {
      const resultado = await suscripcionesAdminApi.registrarPago(sucursalId, {
        monto: Number(monto),
        medioPago,
        fechaPago,
        extenderVencimiento: extender,
      });
      onRegistrado(resultado, extender);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el pago.');
      setGuardando(false);
    }
  };

  return (
    <ModalPortal>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        onClick={(e) => { if (e.target === e.currentTarget) cerrar(); }}
        onKeyDown={(e) => { if (e.key === 'Escape') cerrar(); }}
      >
        <motion.form
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          onSubmit={guardar}
          role="dialog"
          aria-modal="true"
          aria-labelledby="registrar-pago-titulo"
          className="bg-surface rounded-card border border-border w-full max-w-sm max-h-full overflow-y-auto shadow-xl"
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-border">
            <h3 id="registrar-pago-titulo" className="font-heading font-semibold text-text-primary">Registrar pago</h3>
            <button
              type="button"
              onClick={cerrar}
              aria-label="Cerrar"
              className="p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-background rounded-lg transition-colors"
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>

          <div className="px-6 py-5 space-y-4">
            <p className="text-sm text-text-secondary">
              Sucursal: <span className="font-medium text-text-primary">{sucursalNombre}</span>
            </p>

            <div>
              <label htmlFor="pago-monto" className="block text-xs font-medium text-text-secondary mb-1">Monto (ARS)</label>
              <input
                id="pago-monto"
                type="number"
                inputMode="decimal"
                min="1"
                max="99999999"
                step="0.01"
                required
                autoFocus
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                placeholder="Ej: 15000"
                className={campo}
              />
            </div>

            <div>
              <label htmlFor="pago-medio" className="block text-xs font-medium text-text-secondary mb-1">Medio de pago</label>
              <select
                id="pago-medio"
                value={medioPago}
                onChange={(e) => setMedioPago(e.target.value as MedioPago)}
                className={campo}
              >
                {MEDIOS_PAGO.map((m) => <option key={m.valor} value={m.valor}>{m.label}</option>)}
              </select>
            </div>

            <div>
              <label htmlFor="pago-fecha" className="block text-xs font-medium text-text-secondary mb-1">Fecha del pago</label>
              <input
                id="pago-fecha"
                type="date"
                required
                min="2020-01-01"
                max={fechaLocal()}
                value={fechaPago}
                onChange={(e) => setFechaPago(e.target.value)}
                className={campo}
              />
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={extender}
                onChange={(e) => setExtender(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-primary"
              />
              <span className="text-sm text-text-primary">
                Extender la suscripción 30 días
                <span className="block text-xs text-text-muted mt-0.5">
                  Desmarcalo si solo querés dejar registrado un pago anterior.
                </span>
              </span>
            </label>

            {error && <p role="alert" className="text-sm text-error">{error}</p>}
          </div>

          <div className="flex justify-end gap-3 px-6 py-4 border-t border-border">
            <button
              type="button"
              onClick={cerrar}
              className="px-4 py-2 text-sm text-text-secondary hover:text-text-primary border border-border rounded-button hover:bg-surface-background transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="px-4 py-2 text-sm font-medium bg-primary hover:bg-primary-dark text-white rounded-button transition-colors disabled:opacity-50"
            >
              {guardando ? 'Guardando…' : 'Registrar pago'}
            </button>
          </div>
        </motion.form>
      </motion.div>
    </ModalPortal>
  );
}
