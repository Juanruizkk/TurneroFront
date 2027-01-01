import React from 'react';
import { BanIcon, XIcon } from 'lucide-react';
import { formatHora } from '../../types';
import type { Bloqueo } from '../../types';

const RAYADO = 'repeating-linear-gradient(135deg, rgba(107,114,128,0.16) 0 6px, rgba(107,114,128,0.07) 6px 12px)';

const diaMes = (d: Date) => d.toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' });

/** "5/1", "5/1 al 9/1" o "5/1 13:00–15:00". */
function rango(b: Bloqueo): string {
  const desde = new Date(b.desde);
  const hasta = new Date(b.hasta);
  if (formatHora(b.desde) === '00:00' && formatHora(b.hasta) === '00:00') {
    const ultimo = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate() - 1);
    return diaMes(desde) === diaMes(ultimo) ? diaMes(desde) : `${diaMes(desde)} al ${diaMes(ultimo)}`;
  }
  return `${diaMes(desde)} ${formatHora(b.desde)}–${formatHora(b.hasta)}`;
}

/** Minutos del día que cubre el bloqueo, o null si ese día no lo toca. */
export function minutosBloqueados(b: Bloqueo, dia: Date): { inicio: number; fin: number } | null {
  const base = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate()).getTime();
  const inicio = Math.max((new Date(b.desde).getTime() - base) / 60000, 0);
  const fin = Math.min((new Date(b.hasta).getTime() - base) / 60000, 24 * 60);
  return inicio < fin ? { inicio, fin } : null;
}

interface FranjaProps {
  bloqueo: Bloqueo;
  dia: Date;
  horaInicial: number;
  pxPorMinuto: number;
  alto: number;
}

/** Zona rayada sobre la columna. No captura clics: los turnos que quedaron debajo se siguen abriendo. */
export function FranjaBloqueada({ bloqueo, dia, horaInicial, pxPorMinuto, alto }: FranjaProps) {
  const m = minutosBloqueados(bloqueo, dia);
  if (!m) return null;
  const top = Math.max((m.inicio - horaInicial * 60) * pxPorMinuto, 0);
  const fin = Math.min((m.fin - horaInicial * 60) * pxPorMinuto, alto);
  if (fin <= top) return null;

  return (
    <div
      className="absolute inset-x-0 pointer-events-none border-y border-gray-300/70 px-1.5 py-1 overflow-hidden"
      style={{ top, height: fin - top, background: RAYADO }}
    >
      <span className="block text-[10px] font-semibold text-gray-600 truncate">{bloqueo.motivo || 'Bloqueado'}</span>
    </div>
  );
}

interface ListaProps {
  bloqueos: Bloqueo[];
  puedeQuitar: (b: Bloqueo) => boolean;
  onQuitar: (b: Bloqueo) => void;
}

/** Bloqueos del período a la vista, también los de quienes no tienen columna en la grilla. */
export function ListaBloqueos({ bloqueos, puedeQuitar, onQuitar }: ListaProps) {
  if (bloqueos.length === 0) return null;
  return (
    <ul aria-label="Bloqueos de agenda" className="flex items-center gap-2 px-3 sm:px-5 py-2 border-b border-border bg-surface-background overflow-x-auto no-scrollbar shrink-0">
      {bloqueos.map((b) => {
        const quien = b.usuarioNombre ?? 'Toda la sucursal';
        return (
          <li key={b.id} className="flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full border border-border bg-surface text-xs text-text-secondary whitespace-nowrap">
            <BanIcon className="w-3 h-3 flex-shrink-0" />
            <span className="font-semibold text-text-primary">{quien}</span>
            <span>{rango(b)}{b.motivo && ` · ${b.motivo.length > 40 ? `${b.motivo.slice(0, 40)}…` : b.motivo}`}</span>
            {puedeQuitar(b) ? (
              <button
                onClick={() => onQuitar(b)}
                aria-label={`Quitar bloqueo de ${quien}, ${rango(b)}`}
                className="p-1 rounded-full text-text-muted hover:text-error hover:bg-error/10 transition-colors"
              >
                <XIcon className="w-3 h-3" />
              </button>
            ) : <span className="w-1" />}
          </li>
        );
      })}
    </ul>
  );
}
