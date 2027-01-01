import { api } from './client';

export interface ComisionTramo {
  porcentaje: number;
  cobrado: number;
  comision: number;
}

export interface ComisionPersona {
  usuarioId: string;
  nombre: string;
  /** False si ya no está activo en el equipo: figura porque cobró en el período. */
  enEquipo: boolean;
  /** El que rige hoy. Null si nunca se le puso uno. */
  porcentaje: number | null;
  porcentajeDesde: string | null;
  turnos: number;
  cobrado: number;
  comision: number;
  /** Más de uno si el porcentaje cambió dentro del período. */
  tramos: ComisionTramo[];
}

export interface Comisiones {
  desde: string;
  hasta: string;
  totalCobrado: number;
  totalComision: number;
  personas: ComisionPersona[];
}

export const comisionesApi = {
  /** Quien no administra recibe solo lo suyo. */
  obtener: (desde: string, hasta: string) =>
    api.get<Comisiones>(`/comisiones?desde=${desde}&hasta=${hasta}`),

  guardar: (usuarioId: string, porcentaje: number, desde: string) =>
    api.put<void>(`/comisiones/${usuarioId}`, { porcentaje, desde }),
};
