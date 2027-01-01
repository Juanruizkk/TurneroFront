import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircleIcon, Loader2Icon, MinusIcon, PencilIcon, PercentIcon } from 'lucide-react';
import { comisionesApi, type ComisionPersona, type Comisiones as Datos } from '../../api/comisiones';
import { ToastContainer } from '../../components/ui/Toast';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../hooks/useToast';
import { fechaLocal, formatMoneda } from '../../types';

const inicioDeMes = (meses = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + meses, 1); };

const PERIODOS: { label: string; rango: () => [string, string] }[] = [
  { label: 'Semana', rango: () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return [fechaLocal(d), fechaLocal()]; } },
  { label: 'Mes', rango: () => [fechaLocal(inicioDeMes()), fechaLocal()] },
  { label: 'Mes pasado', rango: () => { const fin = inicioDeMes(); fin.setDate(0); return [fechaLocal(inicioDeMes(-1)), fechaLocal(fin)]; } },
];

const INPUT = 'px-3 py-1.5 rounded-input border border-border bg-surface-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary';

/** Un porcentaje suele dejar centavos: van los dos decimales, o ninguno si es redondo. */
const plata = (n: number) => Number.isInteger(n) ? formatMoneda(n) : `$${n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (n: number) => `${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })}%`;
const diaMes = (iso: string) => iso.split('-').reverse().join('/');

/** Porcentaje y desde cuándo rige. Lo anterior a esa fecha conserva el porcentaje que tenía. */
function EditarPorcentaje({ persona, onGuardar, onCancelar }: {
  persona: ComisionPersona; onGuardar: (porcentaje: number, desde: string) => Promise<void>; onCancelar: () => void;
}) {
  const [valor, setValor] = useState(persona.porcentaje === null ? '' : String(persona.porcentaje).replace('.', ','));
  // La primera vez suele querer contarse el mes entero; un cambio, desde hoy
  const [desde, setDesde] = useState(persona.porcentaje === null ? fechaLocal(inicioDeMes()) : fechaLocal());
  const [guardando, setGuardando] = useState(false);

  const limpio = valor.trim().replace(',', '.');
  const porcentaje = /^\d{1,3}(\.\d{1,2})?$/.test(limpio) ? Number(limpio) : NaN;
  const valido = porcentaje >= 0 && porcentaje <= 100 && !!desde && desde <= fechaLocal();

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valido || guardando) return;
    setGuardando(true);
    await onGuardar(porcentaje, desde);
    setGuardando(false);
  };

  return (
    <form onSubmit={guardar} className="mt-4 p-4 bg-surface-background border border-border rounded-lg">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm text-text-secondary">
          Porcentaje
          <span className="relative block mt-1">
            <input autoFocus inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)}
              aria-invalid={valor !== '' && !(porcentaje >= 0 && porcentaje <= 100)} className={`${INPUT} bg-surface w-24 pr-7`} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted">%</span>
          </span>
        </label>
        <label className="text-sm text-text-secondary">
          Rige desde
          <input type="date" value={desde} max={fechaLocal()} onChange={(e) => setDesde(e.target.value)} className={`${INPUT} bg-surface block mt-1`} />
        </label>
        <div className="flex gap-2 ml-auto">
          <button type="button" onClick={onCancelar} className="rounded-button px-4 py-2 text-sm font-semibold text-text-secondary border border-border bg-surface">Cancelar</button>
          <button type="submit" disabled={!valido || guardando} className="flex items-center gap-2 rounded-button px-4 py-2 text-sm font-semibold bg-primary text-white hover:bg-primary/90 disabled:opacity-50">
            {guardando && <Loader2Icon className="w-4 h-4 animate-spin" />}Guardar
          </button>
        </div>
      </div>
      <p className="text-xs text-text-muted mt-3">
        Se aplica a lo cobrado desde ese día en adelante. Lo anterior queda como estaba.
      </p>
    </form>
  );
}

function FilaPersona({ p, esAdmin, editando, onEditar, onCancelar, onGuardar }: {
  p: ComisionPersona; esAdmin: boolean; editando: boolean;
  onEditar: () => void; onCancelar: () => void; onGuardar: (porcentaje: number, desde: string) => Promise<void>;
}) {
  return (
    <li className="p-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex-1 min-w-[170px]">
          <p className="font-semibold text-text-primary">
            {p.nombre}
            {!p.enEquipo && <span className="ml-2 text-xs font-medium text-text-muted">ya no está activo</span>}
          </p>
          <p className="text-sm text-text-muted">{p.turnos} {p.turnos === 1 ? 'turno cobrado' : 'turnos cobrados'}</p>
        </div>

        <div className="flex items-center text-sm">
          {p.porcentaje === null ? (
            <span className="text-amber-700">Sin porcentaje</span>
          ) : (
            <p>
              <span className="font-semibold text-text-primary">{pct(p.porcentaje)}</span>
              {p.porcentajeDesde && <span className="text-text-muted"> desde el {diaMes(p.porcentajeDesde)}</span>}
            </p>
          )}
          {esAdmin && p.enEquipo && !editando && (
            <button type="button" onClick={onEditar} aria-label={`Cambiar el porcentaje de ${p.nombre}`} className="ml-2 inline-flex items-center gap-1 px-2 py-1 rounded-button text-primary font-semibold hover:bg-primary/10">
              <PencilIcon className="w-3.5 h-3.5" />{p.porcentaje === null ? 'Poner' : 'Cambiar'}
            </button>
          )}
        </div>

        <dl className="flex gap-6 w-full sm:w-auto sm:ml-auto text-right">
          <div className="sm:w-28 text-left sm:text-right">
            <dt className="text-xs text-text-muted">Cobrado</dt>
            <dd className="text-sm text-text-primary tabular-nums">{plata(p.cobrado)}</dd>
          </div>
          <div className="sm:w-32 ml-auto">
            <dt className="text-xs text-text-muted">Le toca</dt>
            <dd className="text-lg font-bold text-primary tabular-nums leading-tight">{plata(p.comision)}</dd>
          </div>
        </dl>
      </div>

      {p.tramos.length > 1 && (
        <p className="text-xs text-text-muted mt-2">
          El porcentaje cambió en el período: {p.tramos.map((t) => `${pct(t.porcentaje)} de ${plata(t.cobrado)}`).join(' + ')}.
        </p>
      )}
      {editando && <EditarPorcentaje persona={p} onGuardar={onGuardar} onCancelar={onCancelar} />}
    </li>
  );
}

export function Comisiones() {
  const { user } = useAuth();
  const esAdmin = !!user?.esOwner || user?.rol === 'Administrativo';
  const { toasts, addToast, dismiss } = useToast();

  const [periodo, setPeriodo] = useState<string | null>('Mes');
  const [[desde, hasta], setRango] = useState<[string, string]>(() => PERIODOS[1].rango());
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [editando, setEditando] = useState<string | null>(null);

  const pedido = useRef(0);
  const cargar = useCallback(async () => {
    const n = ++pedido.current;   // si cambia el período antes de la respuesta, vale la última
    if (!desde || !hasta) return;
    setCargando(true);
    setError(null);
    try {
      const d = await comisionesApi.obtener(desde, hasta);
      if (n === pedido.current) setDatos(d);
    } catch (e) {
      if (n === pedido.current) { setDatos(null); setError(e instanceof Error ? e.message : 'No se pudieron cargar las comisiones.'); }
    } finally {
      if (n === pedido.current) setCargando(false);
    }
  }, [desde, hasta]);

  useEffect(() => { cargar(); }, [cargar]);

  const guardar = async (p: ComisionPersona, porcentaje: number, rigeDesde: string) => {
    try {
      await comisionesApi.guardar(p.usuarioId, porcentaje, rigeDesde);
      setEditando(null);
      addToast('success', `${p.nombre}: ${pct(porcentaje)} desde el ${diaMes(rigeDesde)}.`);
      await cargar();
    } catch (e) {
      addToast('error', e instanceof Error ? e.message : 'No se pudo guardar el porcentaje.');
    }
  };

  const propia = datos?.personas[0];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-heading font-bold text-text-primary">{esAdmin ? 'Comisiones' : 'Mis comisiones'}</h2>
        <p className="text-text-secondary text-sm mt-1">
          {esAdmin ? 'Cuánto le toca a cada uno por los turnos cobrados.' : 'Cuánto te toca por tus turnos cobrados.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-4 bg-surface rounded-card border border-border p-4">
        <div role="group" aria-label="Período" className="flex flex-wrap gap-2">
          {PERIODOS.map((p) => (
            <button key={p.label} type="button" aria-pressed={periodo === p.label}
              onClick={() => { setPeriodo(p.label); setRango(p.rango()); }}
              className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                periodo === p.label ? 'bg-primary border-primary text-white' : 'bg-surface border-border text-text-secondary hover:border-primary hover:text-primary'
              }`}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input type="date" aria-label="Desde" value={desde} onChange={(e) => { setPeriodo(null); setRango([e.target.value, hasta]); }} className={`${INPUT} flex-1 min-w-0`} />
          <MinusIcon className="w-4 h-4 flex-shrink-0 text-text-muted" />
          <input type="date" aria-label="Hasta" value={hasta} onChange={(e) => { setPeriodo(null); setRango([desde, e.target.value]); }} className={`${INPUT} flex-1 min-w-0`} />
        </div>
        {cargando && datos && <Loader2Icon className="w-4 h-4 text-primary animate-spin" aria-label="Actualizando" />}
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">
          <AlertCircleIcon className="w-4 h-4 flex-shrink-0" />{error}
        </p>
      )}
      {!datos && cargando && <div className="h-40 bg-surface border border-border rounded-card animate-pulse" />}

      {datos && esAdmin && (
        <div className="bg-surface rounded-card border border-border overflow-hidden">
          <dl className="grid grid-cols-2 divide-x divide-border border-b border-border bg-surface-background">
            <div className="p-4 sm:px-6">
              <dt className="text-sm text-text-secondary">Cobrado por turnos</dt>
              <dd className="text-xl font-heading font-bold text-text-primary tabular-nums">{plata(datos.totalCobrado)}</dd>
            </div>
            <div className="p-4 sm:px-6">
              <dt className="text-sm text-text-secondary">Comisiones</dt>
              <dd className="text-xl font-heading font-bold text-primary tabular-nums">{plata(datos.totalComision)}</dd>
            </div>
          </dl>
          {datos.personas.length === 0 ? (
            <p className="p-8 text-center text-sm text-text-muted">Todavía no hay nadie en el equipo que atienda turnos.</p>
          ) : (
            <ul className="divide-y divide-border">
              {datos.personas.map((p) => (
                <FilaPersona key={p.usuarioId} p={p} esAdmin editando={editando === p.usuarioId}
                  onEditar={() => setEditando(p.usuarioId)} onCancelar={() => setEditando(null)}
                  onGuardar={(porcentaje, d) => guardar(p, porcentaje, d)} />
              ))}
            </ul>
          )}
        </div>
      )}

      {datos && !esAdmin && (
        <div className="bg-surface rounded-card border border-border p-6">
          {!propia || propia.porcentaje === null && propia.comision === 0 ? (
            <div className="text-center py-6">
              <PercentIcon className="w-8 h-8 text-text-muted mx-auto mb-3" />
              <p className="font-semibold text-text-primary">Todavía no tenés un porcentaje</p>
              <p className="text-sm text-text-secondary mt-1">Lo define quien administra el negocio.</p>
            </div>
          ) : (
            <>
              <p className="text-sm text-text-secondary">Te toca</p>
              <p className="text-4xl font-heading font-bold text-primary tabular-nums">{plata(propia.comision)}</p>
              <p className="text-sm text-text-secondary mt-3">
                {propia.tramos.length > 1
                  ? propia.tramos.map((t) => `${pct(t.porcentaje)} de ${plata(t.cobrado)}`).join(' + ')
                  : `${pct(propia.tramos[0]?.porcentaje ?? propia.porcentaje ?? 0)} de ${plata(propia.cobrado)}`}
                {' · '}{propia.turnos} {propia.turnos === 1 ? 'turno cobrado' : 'turnos cobrados'}
              </p>
            </>
          )}
        </div>
      )}

      <p className="text-xs text-text-muted">
        Cuenta lo que entró a la caja por turnos en esas fechas, señas incluidas. No cuenta productos, turnos cancelados ni la seña de quien faltó.
      </p>

      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
