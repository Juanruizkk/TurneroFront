import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  XIcon,
  PhoneIcon,
  MailIcon,
  StarIcon,
  AlertCircleIcon,
  CalendarIcon,
  CalendarPlusIcon,
  DollarSignIcon,
  ClockIcon,
  FileTextIcon,
  PackageIcon,
  PencilIcon,
} from 'lucide-react';
import { clientesApi } from '../../api/clientes';
import { SemaforoPanel, formatDia } from './SemaforoCliente';
import type { Semaforo } from '../../hooks/useSemaforo';
import { NuevoTurnoDrawer } from './NuevoTurnoDrawer';
import { StatusBadge } from '../ui/StatusBadge';
import type { Cliente, ClienteFicha, EstadoTurno } from '../../types';
import { useAuth, tienePermiso } from '../../contexts/AuthContext';

interface Props {
  cliente: Cliente | null;
  onClose: () => void;
  /** Ausente si la sucursal no tiene habilitado el semáforo. */
  semaforo?: Semaforo;
  onVisita?: (cliente: Cliente) => void;
  /** Avisa las notas nuevas, para que la lista no conserve las viejas. */
  onNotas?: (clienteId: string, notas: string) => void;
}

/** Notas editables en el lugar: las usa quien está atendiendo. */
function Notas({ clienteId, valor, editable, onGuardado }: {
  clienteId: string; valor: string; editable: boolean; onGuardado: (notas: string) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(valor);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    setError(false);
    try {
      await clientesApi.actualizarNotas(clienteId, texto.trim());
      onGuardado(texto.trim());
      setEditando(false);
    } catch {
      setError(true);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-sm">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h3 className="text-xs font-semibold text-amber-900 uppercase tracking-wide">Notas</h3>
        {editable && !editando && (
          <button
            onClick={() => { setTexto(valor); setError(false); setEditando(true); }}
            className="flex items-center gap-1 text-xs font-medium text-amber-900 hover:underline"
          >
            <PencilIcon className="w-3 h-3" />
            {valor ? 'Editar' : 'Agregar'}
          </button>
        )}
      </div>
      {editando ? (
        <>
          <textarea
            aria-label="Notas del cliente" autoFocus rows={3} maxLength={500} value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Ej: alérgico al tinte, máquina al 2 en los costados"
            className="w-full px-3 py-2 rounded-input border border-amber-300 bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-amber-400/40"
          />
          {error && <p role="alert" className="text-xs text-error mt-1">No se pudieron guardar las notas. Probá de nuevo.</p>}
          <div className="flex justify-end gap-2 mt-2">
            <button onClick={() => setEditando(false)} disabled={guardando} className="px-3 py-1.5 text-xs font-medium text-text-secondary">Cancelar</button>
            <button onClick={guardar} disabled={guardando} className="px-3 py-1.5 text-xs font-medium rounded-button bg-primary hover:bg-primary-dark text-white disabled:opacity-50">
              {guardando ? 'Guardando…' : 'Guardar notas'}
            </button>
          </div>
        </>
      ) : (
        <p className={`whitespace-pre-wrap break-words ${valor ? 'text-text-primary' : 'text-amber-900/70'}`}>
          {valor || 'Sin notas.'}
        </p>
      )}
    </section>
  );
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-surface-background rounded-lg px-4 py-3 flex flex-col gap-0.5 border border-border">
      <span className="text-xs text-text-muted font-medium">{label}</span>
      <span className="text-xl font-bold text-text-primary">{value}</span>
      {sub && <span className="text-[11px] text-text-muted">{sub}</span>}
    </div>
  );
}

function FechaCorta({ iso }: { iso: string }) {
  const d = new Date(iso);
  return (
    <span>
      {d.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })}
      {' '}
      <span className="text-text-muted">
        {d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
      </span>
    </span>
  );
}

export function ClienteFichaDrawer({ cliente, onClose, semaforo, onVisita, onNotas }: Props) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const puedeVerTelefono = tienePermiso(user, 'VerTelefonoClientes');
  const open = !!cliente;

  const [ficha, setFicha] = useState<ClienteFicha | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [agendando, setAgendando] = useState(false);
  const [recarga, setRecarga] = useState(0);

  const clienteId = cliente?.id;
  useEffect(() => {
    setFicha(null);
    setAgendando(false);
  }, [clienteId]);

  useEffect(() => {
    if (!clienteId) return;
    let vigente = true;
    setLoading(true);
    setError(false);
    clientesApi
      .getFicha(clienteId)
      .then((f) => { if (vigente) setFicha(f); })
      .catch(() => { if (vigente) setError(true); })
      .finally(() => { if (vigente) setLoading(false); });
    return () => { vigente = false; };
  }, [clienteId, recarga]);

  // Desde un turno solo se conoce el nombre: el resto llega con la ficha
  const datos = ficha ?? cliente;

  const abrirTurno = (turnoId: string) => {
    onClose();
    navigate(`/admin/turno/${turnoId}`);
  };

  const ultima = semaforo && cliente
    ? semaforo.estadoDe(cliente.id).ultimaVisita
    : ficha?.ultimoTurno;

  return (
    <>
    {ReactDOM.createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <motion.div
            className="absolute inset-0 bg-text-primary/20 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          {/* Panel */}
          <motion.div
            initial={{ x: '100%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="relative w-full max-w-lg bg-surface h-full shadow-2xl flex flex-col overflow-hidden"
          >
            {/* ── Header ──────────────────────────────────────────────────── */}
            <div className="flex items-start justify-between px-6 py-5 border-b border-border flex-shrink-0">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-lg flex-shrink-0">
                  {datos!.nombre.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-heading font-bold text-lg text-text-primary leading-tight">
                      {datos!.nombre} {datos!.apellido}
                    </h2>
                    {datos!.esFrecuente && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-700">
                        <StarIcon className="w-2.5 h-2.5" />
                        Frecuente
                      </span>
                    )}
                    {datos!.tieneNoShow && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-100 text-red-600">
                        <AlertCircleIcon className="w-2.5 h-2.5" />
                        No-show
                      </span>
                    )}
                    {!datos!.activo && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-surface-background text-text-muted border border-border">
                        Archivado
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-1 flex-wrap">
                    {puedeVerTelefono ? (
                      <a href={`tel:${datos!.telefono}`} className="flex items-center gap-1 text-sm text-text-secondary hover:text-primary transition-colors">
                        <PhoneIcon className="w-3.5 h-3.5" />
                        {datos!.telefono}
                      </a>
                    ) : (
                      <span className="flex items-center gap-1 text-sm text-text-muted italic">
                        <PhoneIcon className="w-3.5 h-3.5" />
                        ••••••••
                      </span>
                    )}
                    {datos!.email && (
                      <a href={`mailto:${datos!.email}`} className="flex items-center gap-1 text-sm text-text-secondary hover:text-primary transition-colors">
                        <MailIcon className="w-3.5 h-3.5" />
                        {datos!.email}
                      </a>
                    )}
                  </div>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-md hover:bg-surface-background text-text-secondary transition-colors flex-shrink-0"
              >
                <XIcon className="w-5 h-5" />
              </button>
            </div>

            {/* ── Body ────────────────────────────────────────────────────── */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">

              {semaforo && cliente!.activo && (
                <SemaforoPanel
                  cliente={cliente!}
                  semaforo={semaforo}
                  puedeRecordar={puedeVerTelefono}
                  onVisita={() => onVisita?.(cliente!)}
                />
              )}

              {loading && !ficha && (
                <div className="flex justify-center py-12">
                  <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                </div>
              )}

              {error && (
                <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-error/10 border border-error/20 text-sm text-error">
                  <AlertCircleIcon className="w-4 h-4 flex-shrink-0" />
                  No se pudo cargar la ficha del cliente.
                </div>
              )}

              {ficha && (
                <>
                  <Notas
                    key={ficha.id}
                    clienteId={ficha.id}
                    valor={ficha.observaciones ?? ''}
                    editable={ficha.activo}
                    onGuardado={(notas) => {
                      setFicha((f) => f && { ...f, observaciones: notas });
                      onNotas?.(ficha.id, notas);
                    }}
                  />

                  {ficha.activo && tienePermiso(user, 'AgendarTurnos') && (
                    <button
                      onClick={() => setAgendando(true)}
                      className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium rounded-button bg-primary hover:bg-primary-dark text-white transition-colors"
                    >
                      <CalendarPlusIcon className="w-4 h-4" />
                      Agendar turno
                    </button>
                  )}

                  {ficha.servicioHabitual && (
                    <p className="text-sm text-text-secondary">
                      Suele hacerse <strong className="text-text-primary">{ficha.servicioHabitual}</strong> con{' '}
                      <strong className="text-text-primary">{ficha.profesionalHabitual}</strong>
                      {ficha.diasEntreVisitas ? <>, cada <strong className="text-text-primary">{ficha.diasEntreVisitas} días</strong> en promedio</> : null}.
                    </p>
                  )}

                  {/* Stats */}
                  <div className="grid grid-cols-2 gap-3">
                    <StatCard
                      label="Turnos totales"
                      value={ficha.totalTurnos}
                      sub={ultima ? `${semaforo ? 'Última visita' : 'Último'}: ${semaforo ? formatDia(ultima) : new Date(ultima).toLocaleDateString('es-AR', { day: '2-digit', month: 'short' })}` : undefined}
                    />
                    <StatCard
                      label="Total cobrado"
                      value={`$${ficha.totalCobrado.toLocaleString('es-AR')}`}
                    />
                    <StatCard
                      label="No-shows"
                      value={ficha.cantidadNoShow}
                    />
                    <StatCard
                      label="Cancelaciones"
                      value={ficha.cantidadCancelaciones}
                    />
                  </div>

                  {/* Próximos turnos */}
                  {ficha.proximosTurnos.length > 0 && (
                    <section>
                      <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-3 flex items-center gap-1.5">
                        <ClockIcon className="w-3.5 h-3.5" />
                        Próximos turnos ({ficha.proximosTurnos.length})
                      </h3>
                      <div className="space-y-2">
                        {ficha.proximosTurnos.map((t) => (
                          <button key={t.turnoId} onClick={() => abrirTurno(t.turnoId)} className="w-full text-left flex items-start justify-between gap-3 px-4 py-3 rounded-lg border border-primary/20 bg-primary/5 hover:border-primary/40 transition-colors">
                            <div className="flex flex-col gap-0.5 min-w-0">
                              <span className="text-sm font-medium text-text-primary">{t.servicio}</span>
                              <span className="text-xs text-text-muted">{t.profesional}</span>
                            </div>
                            <div className="flex flex-col items-end gap-1 flex-shrink-0">
                              <span className="text-xs font-medium text-text-primary">
                                <FechaCorta iso={t.fecha} />
                              </span>
                              <StatusBadge estado={t.estado as EstadoTurno} />
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {ficha.compras.length > 0 && (
                    <section>
                      <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-3 flex items-center gap-1.5">
                        <PackageIcon className="w-3.5 h-3.5" />
                        Productos comprados
                      </h3>
                      <ul className="rounded-lg border border-border divide-y divide-border text-sm">
                        {ficha.compras.map((c, i) => (
                          <li key={`${c.numeroPedido}-${i}`} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                            <span className="text-text-primary min-w-0">
                              {c.cantidad} x {c.producto} <span className="text-xs text-text-muted">({c.presentacion})</span>
                            </span>
                            <span className="text-xs text-text-muted whitespace-nowrap">
                              {new Date(c.fecha).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {/* Historial */}
                  <section>
                    <h3 className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-3 flex items-center gap-1.5">
                      <CalendarIcon className="w-3.5 h-3.5" />
                      Historial de turnos
                      {ficha.historial.length > 0 && <span className="font-normal normal-case text-text-muted">({ficha.historial.length})</span>}
                    </h3>

                    {ficha.historial.length === 0 ? (
                      <p className="text-sm text-text-muted text-center py-6 bg-surface-background rounded-lg border border-border">
                        Sin turnos anteriores.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {ficha.historial.map((t) => (
                          <div key={t.turnoId} className="rounded-lg border border-border hover:bg-surface-background transition-colors">
                          <button onClick={() => abrirTurno(t.turnoId)} className="w-full text-left flex items-start justify-between gap-3 px-4 py-3">
                            <div className="flex flex-col gap-0.5 min-w-0">
                              <span className="text-sm font-medium text-text-primary">{t.servicio}</span>
                              <span className="text-xs text-text-muted">{t.profesional}</span>
                              <span className="text-xs text-text-muted mt-0.5">
                                <FechaCorta iso={t.fecha} />
                              </span>
                            </div>
                            <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                              <StatusBadge estado={t.estado as EstadoTurno} />
                              {t.totalCobrado > 0 && (
                                <span className="flex items-center gap-0.5 text-xs font-semibold text-emerald-600">
                                  <DollarSignIcon className="w-3 h-3" />
                                  {t.totalCobrado.toLocaleString('es-AR')}
                                </span>
                              )}
                              {t.tuvoSena && (
                                <span className="text-[10px] text-text-muted">Con seña</span>
                              )}
                            </div>
                          </button>
                          {(t.comentarios.length > 0 || t.adjuntos.length > 0) && (
                            <div className="px-4 pb-3 space-y-2">
                              {t.comentarios.map((c, i) => (
                                <p key={i} className="text-sm text-text-secondary break-words">
                                  <span className="font-medium text-text-primary">{c.autor}:</span> {c.texto}
                                </p>
                              ))}
                              {t.adjuntos.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {t.adjuntos.map((a) => (
                                    <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" title={a.nombre}>
                                      {a.esImagen ? (
                                        <img src={a.url} alt={a.nombre} loading="lazy" className="w-16 h-16 object-cover rounded-md border border-border" />
                                      ) : (
                                        <span className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border text-xs text-text-secondary">
                                          <FileTextIcon className="w-3.5 h-3.5" />
                                          {a.nombre}
                                        </span>
                                      )}
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
    )}
    {cliente && (
      <NuevoTurnoDrawer
        open={agendando}
        onClose={() => setAgendando(false)}
        onCreado={() => { setAgendando(false); setRecarga((n) => n + 1); }}
        defaultCliente={cliente}
      />
    )}
    </>
  );
}
