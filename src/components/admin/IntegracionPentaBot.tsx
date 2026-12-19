import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircleIcon, CheckIcon, CopyIcon, Loader2Icon } from 'lucide-react';
import { integracionesApi, type ClaveIntegracionEstado } from '../../api/integraciones';

/** Mientras la clave está a la vista, cada cuánto se revisa si PentaBot ya la usó. */
const POLL_MS = 5000;

/** "hace 3 min", "hace 2 h", "el 18/12". */
function haceCuanto(iso: string): string {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  if (min < 24 * 60) return `hace ${Math.round(min / 60)} h`;
  return `el ${new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })}`;
}

type Paso = 'hecho' | 'actual' | 'pendiente';

function PasoItem({ n, titulo, estado, children, ultimo }: {
  n: number; titulo: string; estado: Paso; children?: React.ReactNode; ultimo?: boolean;
}) {
  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        {estado === 'pendiente' ? (
          <span className="w-7 h-7 rounded-full border-2 border-border text-text-muted grid place-items-center text-sm font-bold">{n}</span>
        ) : (
          <span className="w-7 h-7 rounded-full bg-primary text-white grid place-items-center text-sm font-bold">
            {estado === 'hecho' ? <CheckIcon className="w-4 h-4" /> : n}
          </span>
        )}
        {!ultimo && <span className="w-px flex-1 bg-border my-1" />}
      </div>
      <div className={ultimo ? 'flex-1 min-w-0' : 'flex-1 min-w-0 pb-5'}>
        <p className={`font-heading font-semibold text-sm ${estado === 'pendiente' ? 'text-text-muted' : 'text-text-primary'}`}>{titulo}</p>
        {children && <div className="mt-2">{children}</div>}
      </div>
    </div>
  );
}

/**
 * Conectar el turnero con PentaBot en tres pasos: generar la clave, pegarla en PentaBot y listo.
 * La clave se ve una sola vez. Solo el dueño o un administrativo puede generarla o desconectar.
 */
export function IntegracionPentaBot({ sucursalId, puedeGestionar }: { sucursalId: string; puedeGestionar: boolean }) {
  const [estado, setEstado] = useState<ClaveIntegracionEstado | null>(null);
  const [clave, setClave] = useState<string | null>(null);   // solo justo después de generarla
  const [copiada, setCopiada] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState<'desconectar' | 'regenerar' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setEstado(await integracionesApi.estado(sucursalId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo consultar la conexión.');
    }
  }, [sucursalId]);

  useEffect(() => { cargar(); }, [cargar]);

  // Con la clave a la vista, se espera a que PentaBot la use para pasar a "conectado"
  const esperandoUso = !!estado?.conectada && !estado.ultimoUsoUtc;
  useEffect(() => {
    if (!esperandoUso) return;
    const t = setInterval(cargar, POLL_MS);
    return () => clearInterval(t);
  }, [esperandoUso, cargar]);

  useEffect(() => {
    if (estado?.ultimoUsoUtc) setClave(null);   // ya la usó: no hace falta seguir mostrándola
  }, [estado?.ultimoUsoUtc]);

  const generar = async () => {
    setOcupado(true); setError(null); setConfirmar(null); setCopiada(false);
    try {
      const g = await integracionesApi.generar(sucursalId);
      setClave(g.clave);
      setEstado({ conectada: true, ultimos4: g.ultimos4, fechaCreacionUtc: g.fechaCreacionUtc, ultimoUsoUtc: null });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo generar la clave.');
    } finally {
      setOcupado(false);
    }
  };

  const desconectar = async () => {
    setOcupado(true); setError(null); setConfirmar(null);
    try {
      await integracionesApi.revocar(sucursalId);
      setClave(null);
      setEstado({ conectada: false, ultimos4: null, fechaCreacionUtc: null, ultimoUsoUtc: null });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo desconectar.');
    } finally {
      setOcupado(false);
    }
  };

  const copiar = async () => {
    if (!clave) return;
    await navigator.clipboard.writeText(clave);
    setCopiada(true);
  };

  if (!estado) {
    return error
      ? <p className="text-sm text-error flex items-center gap-2"><AlertCircleIcon className="w-4 h-4" />{error}</p>
      : <div className="h-24 bg-surface-background rounded-lg animate-pulse" />;
  }

  const conectado = estado.conectada && !!estado.ultimoUsoUtc;
  const enPentaBot = 'En PentaBot: Configuración → Integraciones → Turnero.';

  const Confirmacion = ({ texto, accion }: { texto: string; accion: () => void }) => (
    <div className="mt-3 flex flex-wrap items-center gap-2 bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
      <span className="flex-1 min-w-[200px]">{texto}</span>
      <button type="button" onClick={() => setConfirmar(null)} className="rounded-button px-3 py-1.5 font-semibold text-text-secondary bg-white border border-border">Cancelar</button>
      <button type="button" onClick={accion} disabled={ocupado} className="rounded-button px-3 py-1.5 font-semibold text-white bg-error disabled:opacity-60">Sí, seguir</button>
    </div>
  );

  return (
    <div>
      {conectado ? (
        <>
          <div className="flex flex-wrap items-center gap-3 bg-green-50 border border-green-200 rounded-lg p-4">
            <span className="w-9 h-9 rounded-full bg-success text-white grid place-items-center flex-shrink-0"><CheckIcon className="w-5 h-5" /></span>
            <div className="flex-1 min-w-[180px]">
              <p className="font-heading font-semibold text-green-800">PentaBot está conectado</p>
              <p className="text-sm text-green-700">Clave tk_••••{estado.ultimos4} · último uso {haceCuanto(estado.ultimoUsoUtc ?? "")}</p>
            </div>
            {puedeGestionar && (
              <button type="button" onClick={() => setConfirmar('desconectar')} className="rounded-button px-4 py-2 text-sm font-semibold text-error bg-white border border-red-200 hover:bg-red-50">
                Desconectar
              </button>
            )}
          </div>
          {confirmar === 'desconectar' && (
            <Confirmacion texto="El bot de PentaBot va a dejar de ofrecer y gestionar turnos." accion={desconectar} />
          )}
        </>
      ) : (
        <>
          <PasoItem n={1} titulo="Generá la clave" estado={estado.conectada ? 'hecho' : 'actual'}>
            {clave ? (
              <>
                <div className="flex items-center gap-2 bg-surface-soft border border-border rounded-lg p-2 pl-3">
                  <code className="font-mono text-[13px] text-text-primary flex-1 truncate">{clave}</code>
                  <button type="button" onClick={copiar} className="flex items-center gap-1.5 bg-primary text-white rounded-button px-3 py-1.5 text-sm font-semibold hover:bg-primary/90 flex-shrink-0">
                    {copiada ? <CheckIcon className="w-4 h-4" /> : <CopyIcon className="w-4 h-4" />}
                    {copiada ? 'Copiada' : 'Copiar'}
                  </button>
                </div>
                <p className="flex gap-2 mt-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-3 text-sm">
                  <AlertCircleIcon className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>Copiala ahora y pegala en PentaBot. Por seguridad <b>no la vamos a volver a mostrar</b>.</span>
                </p>
              </>
            ) : estado.conectada ? (
              <p className="text-sm text-text-secondary">
                Clave tk_••••{estado.ultimos4}, generada {haceCuanto(estado.fechaCreacionUtc ?? "")}. Si no la guardaste, generá otra.
              </p>
            ) : puedeGestionar ? (
              <button type="button" onClick={generar} disabled={ocupado} className="flex items-center gap-2 bg-primary text-white hover:bg-primary/90 disabled:opacity-60 rounded-button px-4 py-2 text-sm font-semibold">
                {ocupado && <Loader2Icon className="w-4 h-4 animate-spin" />}
                Generar clave
              </button>
            ) : (
              <p className="text-sm text-text-muted">Solo el dueño o un administrativo puede generar la clave.</p>
            )}
          </PasoItem>
          <PasoItem n={2} titulo="Pegala en PentaBot" estado={estado.conectada ? 'actual' : 'pendiente'}>
            <p className={`text-sm ${estado.conectada ? 'text-text-secondary' : 'text-text-muted'}`}>
              {estado.conectada ? `${enPentaBot} Pegá la clave y tocá "Conectar".` : enPentaBot}
            </p>
          </PasoItem>
          <PasoItem n={3} titulo="Listo" estado="pendiente" ultimo>
            <p className="text-sm text-text-muted flex items-center gap-2">
              {estado.conectada && <Loader2Icon className="w-3.5 h-3.5 animate-spin" />}
              {estado.conectada ? 'Esperando que PentaBot use la clave…' : 'Acá vas a ver que la conexión está activa.'}
            </p>
          </PasoItem>
        </>
      )}

      {puedeGestionar && estado.conectada && !clave && (
        <button type="button" onClick={() => setConfirmar('regenerar')} className="mt-4 text-sm text-primary font-semibold hover:underline">
          Generar otra clave
        </button>
      )}
      {confirmar === 'regenerar' && (
        <Confirmacion texto="La clave actual deja de funcionar: vas a tener que pegar la nueva en PentaBot." accion={generar} />
      )}

      {error && (
        <p className="mt-3 text-sm text-error flex items-center gap-2"><AlertCircleIcon className="w-4 h-4 flex-shrink-0" />{error}</p>
      )}
    </div>
  );
}
