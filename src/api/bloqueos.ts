import { api } from './client';
import type { Bloqueo, CrearBloqueoDto, TurnoAfectado } from '../types';

export const bloqueosApi = {
  /** Fechas locales: 'yyyy-MM-dd' o 'yyyy-MM-ddTHH:mm:ss'. `hasta` no se incluye. */
  listar: (desde: string, hasta: string) =>
    api.get<Bloqueo[]>(`/bloqueos?desde=${desde}&hasta=${hasta}`),

  turnosAfectados: ({ usuarioId, desde, hasta }: Omit<CrearBloqueoDto, 'motivo'>) =>
    api.get<TurnoAfectado[]>(
      `/bloqueos/turnos-afectados?desde=${desde}&hasta=${hasta}${usuarioId ? `&usuarioId=${usuarioId}` : ''}`),

  crear: (dto: CrearBloqueoDto) => api.post<Bloqueo>('/bloqueos', dto),

  eliminar: (id: string) => api.delete<void>(`/bloqueos/${id}`),
};
