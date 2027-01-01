import { useRef, useState } from 'react';
import { CheckIcon, Loader2Icon, SaveIcon } from 'lucide-react';
import { semaforoApi } from '../../api/semaforo';
import type { SemaforoConfig } from '../../types';

const VARIABLES = ['{{ClienteNombre}}', '{{Dias}}', '{{Sucursal}}', '{{LinkReserva}}'];
const inputCls =
  'w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all';

export function SemaforoAjustes({ inicial }: { inicial: SemaforoConfig }) {
  const [verde, setVerde]       = useState(String(inicial.diasVerde));
  const [amarillo, setAmarillo] = useState(String(inicial.diasAmarillo));
  const [pausa, setPausa]       = useState(String(inicial.diasPausaRecordatorio));
  const [mensaje, setMensaje]   = useState(inicial.mensaje);
  const [saving, setSaving]     = useState(false);
  const [saved, setSaved]       = useState(false);
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);

  const [v, a, p] = [verde, amarillo, pausa].map(Number);
  const entero = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max;
  const errorForm = !entero(v, 365) || !entero(a, 730) || !entero(p, 365)
    ? 'Los días tienen que ser números enteros, de 1 en adelante.'
    : a <= v ? 'Los días del amarillo tienen que ser más que los del verde.' : null;

  const insertar = (variable: string) => {
    const el = textarea.current;
    if (!el) return;
    const cursor = el.selectionStart + variable.length;
    setMensaje(mensaje.slice(0, el.selectionStart) + variable + mensaje.slice(el.selectionEnd));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(cursor, cursor); });
  };

  const guardar = async () => {
    setSaving(true);
    setErrorApi(null);
    try {
      const config = await semaforoApi.actualizar({ diasVerde: v, diasAmarillo: a, diasPausaRecordatorio: p, mensaje });
      setMensaje(config.mensaje);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setErrorApi(err instanceof Error ? err.message : 'No se pudo guardar el semáforo.');
    } finally {
      setSaving(false);
    }
  };

  // El rojo empieza el día siguiente al último amarillo: son el mismo límite visto de los dos lados.
  const rojo    = amarillo === '' ? '' : String(a + 1);
  const setRojo = (valor: string) => setAmarillo(valor === '' ? '' : String(Number(valor) - 1));

  const campos = [
    { id: 'sem-verde',    punto: 'bg-green-500', label: 'Verde hasta',    valor: verde,    set: setVerde,    max: 365 },
    { id: 'sem-amarillo', punto: 'bg-amber-400', label: 'Amarillo hasta', valor: amarillo, set: setAmarillo, max: 730 },
    { id: 'sem-rojo',     punto: 'bg-red-500',   label: 'Rojo desde',     valor: rojo,     set: setRojo,     max: 731 },
  ];

  return (
    <div className="space-y-5">
      <div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {campos.map((c) => (
            <div key={c.id}>
              <label htmlFor={c.id} className="flex items-center gap-2 text-sm font-medium text-text-secondary mb-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${c.punto}`} /> {c.label} (días)
              </label>
              <input id={c.id} type="number" min={1} max={c.max} value={c.valor} onChange={(e) => c.set(e.target.value)} className={inputCls} />
            </div>
          ))}
        </div>
        <p className="text-xs text-text-secondary mt-1.5">
          Días desde la última visita. Si cambiás el amarillo o el rojo, el otro se ajusta solo.
        </p>
      </div>

      <div>
        <label htmlFor="sem-pausa" className="block text-sm font-medium text-text-secondary mb-1.5">
          Días de espera después de un recordatorio
        </label>
        <input id="sem-pausa" type="number" min={1} max={365} value={pausa} onChange={(e) => setPausa(e.target.value)} className={`${inputCls} sm:max-w-[calc((100%-2rem)/3)]`} />
        <p className="text-xs text-text-secondary mt-1">Durante esos días el cliente no aparece en "Para recordar".</p>
      </div>

      <div>
        <label htmlFor="sem-mensaje" className="block text-sm font-medium text-text-secondary mb-1.5">Mensaje de WhatsApp</label>
        <textarea id="sem-mensaje" ref={textarea} rows={4} maxLength={2000} value={mensaje} onChange={(e) => setMensaje(e.target.value)} className={`${inputCls} resize-none`} />
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {VARIABLES.map((x) => (
            <button key={x} type="button" onClick={() => insertar(x)} className="px-2 py-0.5 border border-primary/20 rounded text-xs font-mono text-primary hover:bg-primary/10 transition-colors">
              {x}
            </button>
          ))}
        </div>
        <p className="text-xs text-text-secondary mt-1.5">
          A los clientes sin visitas les llega una versión corta, sin los días. Si lo dejás vacío, vuelve el texto original.
        </p>
      </div>

      {(errorForm || errorApi) && <p role="alert" className="text-sm text-error">{errorForm ?? errorApi}</p>}

      <button
        type="button"
        onClick={guardar}
        disabled={saving || !!errorForm}
        className="flex items-center gap-2 bg-primary text-white hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed rounded-button px-4 py-2 text-sm font-medium transition-all"
      >
        {saving ? <Loader2Icon className="w-4 h-4 animate-spin" /> : saved ? <CheckIcon className="w-4 h-4" /> : <SaveIcon className="w-4 h-4" />}
        {saving ? 'Guardando…' : saved ? 'Semáforo guardado' : 'Guardar semáforo'}
      </button>
    </div>
  );
}
