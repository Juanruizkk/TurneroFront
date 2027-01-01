import { useState } from 'react';
import { AlertCircleIcon, CheckIcon, CopyIcon } from 'lucide-react';
import { asistentesApi, type AsistentesEstado, type ConexionAsistente } from '../../api/asistentes';

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });

const EJEMPLOS = [
  '«Agendale un corte a Juan Pérez mañana a las 10»',
  '«Registrá el pago de Ana, en efectivo»',
  '«¿A quién le recuerdo de los amarillos?»',
];

/** La dirección para conectar Claude, los pasos y las conexiones activas. */
export function AsistentesConectados({ inicial }: { inicial: AsistentesEstado }) {
  const [conexiones, setConexiones] = useState(inicial.conexiones);
  const [copiada, setCopiada] = useState(false);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(inicial.url);
      setCopiada(true);
      setTimeout(() => setCopiada(false), 2000);
    } catch {
      setError('No se pudo copiar. Seleccioná la dirección y copiala a mano.');
    }
  };

  const desconectar = async (c: ConexionAsistente) => {
    setOcupado(true);
    setError(null);
    try {
      await asistentesApi.desconectar(c.id);
      setConexiones((prev) => prev.filter((x) => x.id !== c.id));
      setConfirmar(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo desconectar.');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div>
      <ol className="space-y-3 text-sm text-text-secondary list-decimal pl-5">
        <li>
          Copiá esta dirección:
          <div className="flex items-center gap-2 bg-surface-soft border border-border rounded-lg p-2 pl-3 mt-2">
            <code className="font-mono text-[13px] text-text-primary flex-1 min-w-0 truncate select-all">{inicial.url}</code>
            <button type="button" onClick={copiar} className="flex items-center gap-1.5 bg-primary text-white rounded-button px-3 py-1.5 text-sm font-semibold hover:bg-primary/90 flex-shrink-0">
              {copiada ? <CheckIcon className="w-4 h-4" /> : <CopyIcon className="w-4 h-4" />}
              {copiada ? 'Copiada' : 'Copiar'}
            </button>
          </div>
        </li>
        <li>En <b className="text-text-primary">claude.ai</b>, desde la computadora, abrí los conectores en la configuración, agregá un conector personalizado y pegala.</li>
        <li>Entrá con tu cuenta de MetaTurnos y tocá <b className="text-text-primary">Permitir</b>. Después también te sirve en el celular.</li>
      </ol>

      <p className="text-sm text-text-secondary mt-5">Cada persona conecta su propia cuenta y el asistente solo puede hacer lo que ella puede. Por ejemplo:</p>
      <ul className="mt-2 space-y-1 text-sm text-text-primary">
        {EJEMPLOS.map((e) => <li key={e}>{e}</li>)}
      </ul>

      <h3 className="text-sm font-semibold text-text-primary mt-6 mb-2">Conexiones activas</h3>
      {conexiones.length === 0 ? (
        <p className="text-sm text-text-muted">Todavía no hay ninguna.</p>
      ) : (
        <ul className="divide-y divide-border border border-border rounded-lg">
          {conexiones.map((c) => (
            <li key={c.id} className="p-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[180px]">
                  <p className="text-sm font-semibold text-text-primary">{c.asistente} · {c.esPropia ? 'vos' : c.usuario}</p>
                  <p className="text-xs text-text-muted mt-0.5">
                    Conectado el {fecha(c.conectadaUtc)} · {c.ultimoUsoUtc ? `último uso el ${fecha(c.ultimoUsoUtc)}` : 'sin uso todavía'}
                  </p>
                </div>
                {confirmar !== c.id && (
                  <button type="button" onClick={() => setConfirmar(c.id)} aria-label={`Desconectar ${c.asistente} de ${c.usuario}`} className="rounded-button px-3 py-1.5 text-sm font-semibold text-error border border-red-200 hover:bg-red-50">
                    Desconectar
                  </button>
                )}
              </div>
              {confirmar === c.id && (
                <div className="mt-3 flex flex-wrap items-center gap-2 bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
                  <span className="flex-1 min-w-[180px]">{c.asistente} deja de tener acceso en el momento.</span>
                  <button type="button" onClick={() => setConfirmar(null)} className="rounded-button px-3 py-1.5 font-semibold text-text-secondary bg-white border border-border">Cancelar</button>
                  <button type="button" onClick={() => desconectar(c)} disabled={ocupado} className="rounded-button px-3 py-1.5 font-semibold text-white bg-error disabled:opacity-60">Sí, desconectar</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-error flex items-center gap-2"><AlertCircleIcon className="w-4 h-4 flex-shrink-0" />{error}</p>
      )}
    </div>
  );
}
