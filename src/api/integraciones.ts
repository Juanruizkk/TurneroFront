import { api } from './client';

/** Estado de la clave de PentaBot de la sucursal. Nunca incluye la clave. */
export interface ClaveIntegracionEstado {
  conectada: boolean;
  ultimos4: string | null;
  fechaCreacionUtc: string | null;
  ultimoUsoUtc: string | null;
}

/** Clave recién generada: es la única vez que se recibe legible. */
export interface ClaveIntegracionGenerada {
  clave: string;
  ultimos4: string;
  fechaCreacionUtc: string;
}

export const integracionesApi = {
  estado: (sucursalId: string) =>
    api.get<ClaveIntegracionEstado>(`/integraciones/pentabot?sucursalId=${sucursalId}`),

  /** Genera una clave nueva y deja sin efecto la anterior. */
  generar: (sucursalId: string) =>
    api.post<ClaveIntegracionGenerada>(`/integraciones/pentabot/clave?sucursalId=${sucursalId}`, null),

  revocar: (sucursalId: string) =>
    api.delete<void>(`/integraciones/pentabot/clave?sucursalId=${sucursalId}`),
};
