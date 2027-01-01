import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangleIcon } from 'lucide-react';
import { ModalPortal } from '../ui/ModalPortal';
import { bloqueosApi } from '../../api/bloqueos';
import { usuariosApi } from '../../api/usuarios';
import { useAuth } from '../../contexts/AuthContext';
import { fechaLocal, formatHora } from '../../types';
import type { Bloqueo, TurnoAfectado, Usuario } from '../../types';

const CAMPO = 'w-full px-3 py-2 rounded-input border border-border bg-surface-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm';
const ETIQUETA = 'block text-sm font-medium text-text-primary mb-1.5';

/** Día siguiente a 'yyyy-MM-dd': un bloqueo de día completo termina a las 00:00 del otro día. */
function diaSiguiente(fecha: string): string {
  const [y, m, d] = fecha.split('-').map(Number);
  return fechaLocal(new Date(y, m - 1, d + 1));
}

interface Props {
  fecha: Date;
  onCerrar: () => void;
  onCreado: (bloqueo: Bloqueo) => void;
}

export function BloqueoModal({ fecha, onCerrar, onCreado }: Props) {
  const { user } = useAuth();
  const esAdmin = !!user?.esOwner || user?.rol === 'Administrativo';
  const hoy = fechaLocal();
  const inicial = fechaLocal(fecha) < hoy ? hoy : fechaLocal(fecha);

  const [equipo, setEquipo] = useState<Usuario[]>([]);
  // '' = toda la sucursal. Quien no administra solo puede bloquear su agenda.
  const [usuarioId, setUsuarioId] = useState(esAdmin ? '' : user?.userId ?? '');
  const [todoElDia, setTodoElDia] = useState(true);
  const [dia, setDia] = useState(inicial);
  const [diaFin, setDiaFin] = useState(inicial);
  const [horaDesde, setHoraDesde] = useState('13:00');
  const [horaHasta, setHoraHasta] = useState('15:00');
  const [motivo, setMotivo] = useState('');
  const [afectados, setAfectados] = useState<TurnoAfectado[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const completo = !!dia && (todoElDia ? !!diaFin : !!horaDesde && !!horaHasta);
  const desde = todoElDia ? `${dia}T00:00:00` : `${dia}T${horaDesde}:00`;
  const hasta = completo && todoElDia ? `${diaSiguiente(diaFin)}T00:00:00` : `${dia}T${horaHasta}:00`;
  const valido = completo && desde < hasta;

  useEffect(() => {
    if (!esAdmin || !user?.sucursalId) return;
    usuariosApi.listar(user.sucursalId)
      .then((us) => setEquipo(us.filter((u) => u.estado === 'Activo' && u.rol !== 'Caja')))
      .catch(() => setError('No se pudo cargar el equipo. Solo podés bloquear toda la sucursal.'));
  }, [esAdmin, user?.sucursalId]);

  useEffect(() => {
    setAfectados([]);
    if (!valido) return;
    let vigente = true;
    const espera = setTimeout(() => {
      bloqueosApi.turnosAfectados({ usuarioId: usuarioId || undefined, desde, hasta })
        .then((t) => { if (vigente) setAfectados(t); })
        .catch(() => { /* el aviso es informativo: no impide bloquear */ });
    }, 250);
    return () => { vigente = false; clearTimeout(espera); };
  }, [usuarioId, desde, hasta, valido]);

  const cerrar = () => { if (!guardando) onCerrar(); };

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando || !valido) return;
    setGuardando(true);
    setError('');
    try {
      onCreado(await bloqueosApi.crear({
        usuarioId: usuarioId || undefined, desde, hasta, motivo: motivo.trim() || undefined,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo bloquear la agenda.');
      setGuardando(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-text-primary/30 backdrop-blur-sm"
        onClick={(e) => { if (e.target === e.currentTarget) cerrar(); }}
        onKeyDown={(e) => { if (e.key === 'Escape') cerrar(); }}
      >
        <form
          onSubmit={guardar}
          role="dialog"
          aria-modal="true"
          aria-labelledby="bloqueo-titulo"
          className="bg-surface rounded-card shadow-2xl w-full max-w-md max-h-full overflow-y-auto p-6 space-y-4"
        >
          <div>
            <h2 id="bloqueo-titulo" className="font-heading font-bold text-lg text-text-primary">Bloquear agenda</h2>
            <p className="text-sm text-text-secondary mt-0.5">En ese tiempo nadie puede reservar un turno.</p>
          </div>

          {esAdmin && (
            <div>
              <label htmlFor="bloqueo-quien" className={ETIQUETA}>¿De quién?</label>
              <select id="bloqueo-quien" value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)} className={CAMPO}>
                <option value="">Toda la sucursal</option>
                {equipo.map((u) => <option key={u.id} value={u.usuarioId}>{u.nombre} {u.apellido}</option>)}
              </select>
            </div>
          )}

          <div role="group" aria-label="Duración" className="flex p-1 rounded-button border border-border bg-surface-background">
            {[{ valor: true, label: 'Días completos' }, { valor: false, label: 'Unas horas' }].map((o) => (
              <button
                key={o.label}
                type="button"
                aria-pressed={todoElDia === o.valor}
                onClick={() => setTodoElDia(o.valor)}
                className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  todoElDia === o.valor ? 'bg-primary text-white' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className={todoElDia ? '' : 'col-span-2'}>
              <label htmlFor="bloqueo-dia" className={ETIQUETA}>{todoElDia ? 'Desde' : 'Día'}</label>
              <input
                id="bloqueo-dia" type="date" required min={hoy} value={dia} className={CAMPO}
                onChange={(e) => {
                  setDia(e.target.value);
                  if (diaFin < e.target.value) setDiaFin(e.target.value);
                }}
              />
            </div>
            {todoElDia ? (
              <div>
                <label htmlFor="bloqueo-fin" className={ETIQUETA}>Hasta (inclusive)</label>
                <input id="bloqueo-fin" type="date" required min={dia || hoy} value={diaFin} onChange={(e) => setDiaFin(e.target.value)} className={CAMPO} />
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="bloqueo-hora-desde" className={ETIQUETA}>Desde</label>
                  <input id="bloqueo-hora-desde" type="time" required value={horaDesde} onChange={(e) => setHoraDesde(e.target.value)} className={CAMPO} />
                </div>
                <div>
                  <label htmlFor="bloqueo-hora-hasta" className={ETIQUETA}>Hasta</label>
                  <input id="bloqueo-hora-hasta" type="time" required value={horaHasta} onChange={(e) => setHoraHasta(e.target.value)} className={CAMPO} />
                </div>
              </>
            )}
          </div>
          {completo && !valido && (
            <p className="text-sm text-error">El final tiene que ser posterior al inicio.</p>
          )}

          <div>
            <label htmlFor="bloqueo-motivo" className={ETIQUETA}>Motivo (opcional)</label>
            <input
              id="bloqueo-motivo" type="text" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ej: Vacaciones, feriado" className={CAMPO}
            />
            <p className="text-xs text-text-muted mt-1">
              {!usuarioId ? 'Lo ve todo el equipo. Los clientes no.' : esAdmin ? 'Lo ven esa persona y quienes administran. Los clientes no.' : 'Solo lo ves vos y quienes administran.'}
            </p>
          </div>

          {afectados.length > 0 && (
            <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="flex items-center gap-2 font-semibold">
                <AlertTriangleIcon className="w-4 h-4 flex-shrink-0" />
                {afectados.length === 1 ? 'Hay 1 turno ya dado' : `Hay ${afectados.length} turnos ya dados`}
              </p>
              <p className="mt-1">No se cancelan solos: avisale a cada cliente.</p>
              <ul className="mt-2 space-y-1 max-h-32 overflow-y-auto">
                {afectados.map((t) => (
                  <li key={t.id}>
                    {/* rel=opener: la pestaña nueva hereda la sesión, que vive en sessionStorage */}
                    <Link to={`/admin/turno/${t.id}`} target="_blank" rel="opener" className="underline underline-offset-2 hover:text-amber-700">
                      {new Date(t.fechaHoraInicio).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })}{' '}
                      {formatHora(t.fechaHoraInicio)} · {t.clienteNombre}
                    </Link>
                    {!usuarioId && <span> con {t.profesionalNombre}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && <p role="alert" className="text-sm text-error">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={cerrar} className="flex-1 py-2 text-sm font-medium border border-border rounded-button text-text-secondary hover:bg-surface-background transition-colors">
              Volver
            </button>
            <button type="submit" disabled={guardando || !valido} className="flex-1 py-2 text-sm font-medium bg-primary hover:bg-primary-dark text-white rounded-button transition-colors disabled:opacity-50">
              {guardando ? 'Bloqueando…' : 'Bloquear'}
            </button>
          </div>
        </form>
      </div>
    </ModalPortal>
  );
}
