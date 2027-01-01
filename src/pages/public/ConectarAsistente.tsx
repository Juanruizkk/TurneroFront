import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircleIcon, CheckIcon, Loader2Icon, MonitorIcon, ShieldCheckIcon } from 'lucide-react';
import logo from '../../assets/logo.png';
import { asistentesApi, type SolicitudConexion, type SolicitudConexionInfo } from '../../api/asistentes';
import { useAuth } from '../../contexts/AuthContext';

const PUEDE = [
  'Buscar clientes y ver horarios libres y productos',
  'Agendar turnos',
  'Registrar pagos de turnos, después de que los confirmes',
  'Ver a quién conviene recordarle y preparar el mensaje',
];

/** Pantalla de permiso: Claude manda acá a la persona, que acepta o cancela y vuelve a Claude. */
export function ConectarAsistente() {
  const [params] = useSearchParams();
  const { user, logout } = useAuth();
  const [info, setInfo] = useState<SolicitudConexionInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const solicitud = useMemo<SolicitudConexion>(() => ({
    clientId: params.get('client_id'),
    redirectUri: params.get('redirect_uri'),
    responseType: params.get('response_type'),
    codeChallenge: params.get('code_challenge'),
    codeChallengeMethod: params.get('code_challenge_method'),
    state: params.get('state'),
    resource: params.get('resource'),
  }), [params]);

  useEffect(() => {
    let vigente = true;
    asistentesApi.verSolicitud(solicitud)
      .then((i) => { if (vigente) setInfo(i); })
      .catch((e) => { if (vigente) setError(e instanceof Error ? e.message : 'No se pudo leer el pedido de conexión.'); });
    return () => { vigente = false; };
  }, [solicitud]);

  const permitir = async () => {
    setEnviando(true);
    setError(null);
    try {
      const { url } = await asistentesApi.autorizar(solicitud);
      window.location.assign(url);   // el botón sigue ocupado hasta que cambia la página
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo conectar. Probá de nuevo.');
      setEnviando(false);
    }
  };

  const nombreUsuario = `${user?.nombre ?? ''} ${user?.apellido ?? ''}`.trim();

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-background p-4">
      <main className="bg-surface rounded-card border border-border shadow-sm p-6 sm:p-8 max-w-md w-full">
        <img src={logo} alt="MetaTurnos" className="w-12 h-12 object-contain mx-auto mb-4" />

        {!info && !error && (
          <div className="flex justify-center py-8" role="status" aria-label="Cargando">
            <Loader2Icon className="w-6 h-6 text-primary animate-spin" />
          </div>
        )}

        {!info && error && (
          <div className="text-center">
            <h1 className="font-heading font-bold text-xl text-text-primary">No se puede conectar</h1>
            <p role="alert" className="text-sm text-text-secondary mt-2">{error}</p>
          </div>
        )}

        {info && !info.habilitado && (
          <div className="text-center">
            <h1 className="font-heading font-bold text-xl text-text-primary">Función no habilitada</h1>
            <p className="text-sm text-text-secondary mt-2">
              Conectar asistentes no está habilitado para {info.sucursalNombre}. Pedilo a MetaTurnos.
            </p>
            <a href={info.urlCancelar} className="inline-block mt-5 text-sm font-semibold text-primary hover:underline">Volver a {info.asistente}</a>
          </div>
        )}

        {info?.habilitado && (
          <>
            <h1 className="font-heading font-bold text-xl text-text-primary text-center">
              ¿Conectar {info.asistente} con {info.sucursalNombre}?
            </h1>
            <p className="text-sm text-text-secondary text-center mt-2">
              Va a actuar como <b className="text-text-primary">{nombreUsuario}</b>, con tus mismos permisos.
            </p>

            <ul className="mt-5 space-y-2">
              {PUEDE.map((t) => (
                <li key={t} className="flex gap-2.5 text-sm text-text-primary">
                  <CheckIcon className="w-4 h-4 text-success flex-shrink-0 mt-0.5" />{t}
                </li>
              ))}
            </ul>

            <p className="flex gap-2.5 mt-5 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-3 text-sm">
              <ShieldCheckIcon className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                Los datos que consultes (nombres de clientes, turnos, montos y, si podés verlos, teléfonos) pasan por el
                proveedor del asistente.
              </span>
            </p>

            {info.enEstaComputadora && (
              <p className="flex gap-2.5 mt-3 bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">
                <MonitorIcon className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>El permiso lo recibe un programa de esta computadora ({info.destino}). Aceptá solo si empezaste la conexión vos.</span>
              </p>
            )}

            {error && (
              <p role="alert" className="flex gap-2 mt-4 text-sm text-error">
                <AlertCircleIcon className="w-4 h-4 flex-shrink-0 mt-0.5" />{error}
              </p>
            )}

            <div className="flex gap-3 mt-6">
              <a href={info.urlCancelar} className="flex-1 text-center rounded-button px-4 py-2.5 text-sm font-semibold border border-border text-text-secondary hover:bg-surface-background">
                Cancelar
              </a>
              <button
                type="button"
                onClick={permitir}
                disabled={enviando}
                className="flex-1 flex items-center justify-center gap-2 rounded-button px-4 py-2.5 text-sm font-semibold bg-primary text-white hover:bg-primary/90 disabled:opacity-60"
              >
                {enviando && <Loader2Icon className="w-4 h-4 animate-spin" />}
                {enviando ? 'Conectando…' : 'Permitir'}
              </button>
            </div>
            <p className="text-xs text-text-muted text-center mt-4">
              Volvés a {info.destino}. Podés desconectarlo cuando quieras en Ajustes → Integraciones.
            </p>
            <button type="button" onClick={logout} className="block mx-auto mt-2 text-xs font-semibold text-primary hover:underline">
              Entrar con otra cuenta
            </button>
          </>
        )}
      </main>
    </div>
  );
}
