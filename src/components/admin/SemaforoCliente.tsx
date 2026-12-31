import { useState } from 'react';
import { CalendarCheckIcon, CalendarIcon, MessageCircleIcon, Undo2Icon, XIcon } from 'lucide-react';
import { ModalPortal } from '../ui/ModalPortal';
import type { Semaforo } from '../../hooks/useSemaforo';
import type { Cliente, ColorSemaforo, SemaforoCliente } from '../../types';

export const COLORES: Record<ColorSemaforo, { nombre: string; punto: string; badge: string }> = {
  Verde:      { nombre: 'Verde',       punto: 'bg-green-500', badge: 'bg-green-100 text-green-800' },
  Amarillo:   { nombre: 'Amarillo',    punto: 'bg-amber-400', badge: 'bg-amber-100 text-amber-800' },
  Rojo:       { nombre: 'Rojo',        punto: 'bg-red-500',   badge: 'bg-red-100 text-red-700' },
  SinVisitas: { nombre: 'Sin visitas', punto: 'bg-slate-400', badge: 'bg-slate-100 text-slate-600' },
};

const haceDias = (dias: number) => (dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`);

/** Las fechas sin hora se leen como locales: `new Date('2027-01-05')` caería en el día anterior. */
export const formatDia = (fecha: string) =>
  new Date(`${fecha.slice(0, 10)}T00:00:00`).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });

const hoyIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Un verde o alguien con turno no necesita recordatorio. */
export const sePuedeRecordar = (s: SemaforoCliente) => s.color !== 'Verde' && !s.proximoTurno;

export function SemaforoBadge({ estado }: { estado: SemaforoCliente }) {
  const { nombre, punto, badge } = COLORES[estado.color];
  const texto = estado.dias == null ? nombre : `Vino ${haceDias(estado.dias)}`;
  return (
    <span title={`Semáforo: ${nombre}`} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${badge}`}>
      <span className={`w-2 h-2 rounded-full ${punto}`} />
      {texto}
    </span>
  );
}

export function SemaforoNotas({ estado }: { estado: SemaforoCliente }) {
  if (!estado.proximoTurno && !estado.recordatorio) return null;
  return (
    <span className="flex flex-wrap gap-x-2 text-xs text-text-secondary">
      {estado.proximoTurno && (
        <span className="inline-flex items-center gap-1">
          <CalendarIcon className="w-3 h-3" />
          Ya tiene turno: {new Date(estado.proximoTurno).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' })}
        </span>
      )}
      {estado.recordatorio && (
        <span className="inline-flex items-center gap-1">
          <MessageCircleIcon className="w-3 h-3" />
          Recordado {haceDias(estado.recordatorio.dias)}
        </span>
      )}
    </span>
  );
}

/** Bloque del semáforo dentro de la ficha del cliente. */
export function SemaforoPanel({ cliente, semaforo, puedeRecordar, onVisita }: {
  cliente: Cliente;
  semaforo: Semaforo;
  puedeRecordar: boolean;
  onVisita: () => void;
}) {
  const estado = semaforo.estadoDe(cliente.id);
  const { recordatorio, visitaManualId } = estado;
  const deshacerCls = 'inline-flex items-center gap-1 text-primary hover:underline disabled:opacity-50';

  return (
    <section className="rounded-lg border border-border p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SemaforoBadge estado={estado} />
        <SemaforoNotas estado={{ ...estado, recordatorio: undefined }} />
      </div>

      {estado.ultimaVisita && (
        <p className="text-sm text-text-secondary flex flex-wrap gap-x-2">
          <span>Última visita: {formatDia(estado.ultimaVisita)}{visitaManualId && ' (cargada a mano)'}</span>
          {visitaManualId && (
            <button className={deshacerCls} disabled={semaforo.ocupado} onClick={() => semaforo.deshacerVisita(cliente.id, visitaManualId)}>
              <Undo2Icon className="w-3.5 h-3.5" /> Deshacer visita
            </button>
          )}
        </p>
      )}
      {recordatorio && (
        <p className="text-sm text-text-secondary flex flex-wrap gap-x-2">
          <span>Recordado {haceDias(recordatorio.dias)}{recordatorio.usuario && ` por ${recordatorio.usuario}`}</span>
          {puedeRecordar && (
            <button className={deshacerCls} disabled={semaforo.ocupado} onClick={() => semaforo.deshacerRecordatorio(cliente.id, recordatorio.id)}>
              <Undo2Icon className="w-3.5 h-3.5" /> Deshacer recordatorio
            </button>
          )}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          onClick={onVisita}
          className="inline-flex items-center gap-2 px-3 py-2 border border-border rounded-button text-sm font-medium text-text-primary hover:bg-surface-background transition-colors"
        >
          <CalendarCheckIcon className="w-4 h-4" /> Vino hoy
        </button>
        {puedeRecordar && sePuedeRecordar(estado) && (
          <button
            onClick={() => semaforo.recordar(cliente.id)}
            disabled={semaforo.ocupado}
            className="inline-flex items-center gap-2 px-3 py-2 bg-primary hover:bg-primary-dark text-white rounded-button text-sm font-medium transition-colors disabled:opacity-50"
          >
            <MessageCircleIcon className="w-4 h-4" /> Recordar por WhatsApp
          </button>
        )}
      </div>
    </section>
  );
}

export function VisitaModal({ cliente, semaforo, onClose }: { cliente: Cliente; semaforo: Semaforo; onClose: () => void }) {
  const [fecha, setFecha] = useState(hoyIso);
  const esHoy = fecha === hoyIso();

  const guardar = async () => {
    if (await semaforo.registrarVisita(cliente.id, fecha)) onClose();
  };

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-text-primary/20 backdrop-blur-sm px-4">
        <div role="dialog" aria-modal="true" aria-labelledby="visita-titulo" className="bg-surface rounded-card shadow-2xl w-full max-w-sm p-6">
          <div className="flex items-start justify-between gap-3 mb-1">
            <h3 id="visita-titulo" className="font-heading font-bold text-lg text-text-primary">
              Registrar visita de {cliente.nombre} {cliente.apellido}
            </h3>
            <button onClick={onClose} aria-label="Cerrar" className="text-text-muted hover:text-text-primary">
              <XIcon className="w-5 h-5" />
            </button>
          </div>
          <p className="text-sm text-text-secondary mb-4">Actualiza el semáforo. No se registra ningún cobro.</p>
          <label className="block text-sm font-medium text-text-primary mb-1" htmlFor="visita-fecha">¿Qué día vino?</label>
          <input
            id="visita-fecha"
            type="date"
            value={fecha}
            max={hoyIso()}
            onChange={(e) => setFecha(e.target.value)}
            className="w-full px-3 py-2 rounded-input border border-border bg-surface-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm"
          />
          <div className="flex gap-3 mt-6">
            <button onClick={onClose} className="flex-1 py-2.5 border border-border rounded-button text-sm font-medium text-text-secondary hover:bg-surface-background transition-colors">
              Cancelar
            </button>
            <button
              onClick={guardar}
              disabled={!fecha || semaforo.ocupado}
              className="flex-1 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-button text-sm font-medium transition-colors disabled:opacity-50"
            >
              {esHoy ? 'Vino hoy' : 'Registrar visita'}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
