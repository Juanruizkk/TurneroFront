import { api } from './client';
import type { AlertasPedidos, CobrarPedidoDto, EstadoPedido, Pedido } from '../types';

/** 'ConSaldo' no es un estado: son los confirmados con pagos parciales o cuotas. */
export type FiltroPedidos = EstadoPedido | 'ConSaldo' | '';

export const pedidosApi = {
  listar: (filtro: FiltroPedidos, page: number, pageSize: number) =>
    api.get<{ items: Pedido[]; total: number }>(
      `/pedidos?page=${page}&pageSize=${pageSize}${filtro === 'ConSaldo' ? '&conSaldo=true' : filtro ? `&estado=${filtro}` : ''}`),

  alertas: () => api.get<AlertasPedidos>('/pedidos/alertas'),

  confirmar:   (id: string) => api.post<Pedido>(`/pedidos/${id}/confirmar`, {}),
  cancelar:    (id: string) => api.post<Pedido>(`/pedidos/${id}/cancelar`, {}),
  cobrar:      (id: string, dto: CobrarPedidoDto) => api.post<Pedido>(`/pedidos/${id}/cobrar`, dto),
  anularCobro: (id: string) => api.post<Pedido>(`/pedidos/${id}/anular-cobro`, {}),
};
