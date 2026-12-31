import { api } from './client';
import type { ActualizarSemaforoDto, SemaforoCliente, SemaforoConfig } from '../types';

const cliente = (id: string) => `/semaforo/clientes/${id}`;

export const semaforoApi = {
  obtener: () => api.get<SemaforoConfig>('/semaforo'),
  actualizar: (dto: ActualizarSemaforoDto) => api.put<SemaforoConfig>('/semaforo', dto),
  listar: () => api.get<SemaforoCliente[]>('/semaforo/clientes'),

  /** fecha: AAAA-MM-DD */
  registrarVisita: (clienteId: string, fecha: string) =>
    api.post<SemaforoCliente>(`${cliente(clienteId)}/visitas`, { fecha }),
  deshacerVisita: (clienteId: string, visitaId: string) =>
    api.delete<SemaforoCliente>(`${cliente(clienteId)}/visitas/${visitaId}`),

  recordar: (clienteId: string) =>
    api.post<{ whatsappUrl: string; semaforo: SemaforoCliente }>(`${cliente(clienteId)}/recordatorios`, {}),
  deshacerRecordatorio: (clienteId: string, recordatorioId: string) =>
    api.delete<SemaforoCliente>(`${cliente(clienteId)}/recordatorios/${recordatorioId}`),
};
