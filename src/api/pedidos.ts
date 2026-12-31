import { api } from './client';
import type { EstadoPedido, MedioPago, Pedido } from '../types';

export const pedidosApi = {
  listar: (estado: EstadoPedido | '', page: number, pageSize: number) =>
    api.get<{ items: Pedido[]; total: number }>(
      `/pedidos?page=${page}&pageSize=${pageSize}${estado ? `&estado=${estado}` : ''}`),

  confirmar:   (id: string) => api.post<Pedido>(`/pedidos/${id}/confirmar`, {}),
  cancelar:    (id: string) => api.post<Pedido>(`/pedidos/${id}/cancelar`, {}),
  cobrar:      (id: string, medioPago: MedioPago) => api.post<Pedido>(`/pedidos/${id}/cobrar`, { medioPago }),
  anularCobro: (id: string) => api.post<Pedido>(`/pedidos/${id}/anular-cobro`, {}),
};
