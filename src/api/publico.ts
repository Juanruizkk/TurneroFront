import { api } from './client';
import type { CrearPedidoDto, PedidoCreado, PerfilPublico, ProductoPublico, Servicio, SlotDisponible, Turno } from '../types';

export interface ReservarTurnoDto {
  nombre: string;
  apellido?: string;
  telefono: string;
  email?: string;
  servicioId: string;
  profesionalId: string;
  fechaHoraInicio: string;
  observaciones?: string;
}

export const publicoApi = {
  // Slug-based (para páginas públicas /s/:slug)
  perfilBySlug: (slug: string) =>
    api.get<PerfilPublico>(`/publico/${slug}/perfil`),

  serviciosBySlug: (slug: string) =>
    api.get<Servicio[]>(`/publico/${slug}/servicios`),

  slotsBySlug: (slug: string, fecha: string, servicioId: string) =>
    api.get<SlotDisponible[]>(`/publico/${slug}/slots?fecha=${fecha}&servicioId=${servicioId}`),

  reservarBySlug: (slug: string, dto: ReservarTurnoDto) =>
    api.post<Turno>(`/publico/${slug}/reservar`, dto),

  // Tienda: lista vacía si la sucursal no tiene productos o no la publicó
  productosBySlug: (slug: string) =>
    api.get<ProductoPublico[]>(`/publico/${slug}/productos`),

  crearPedido: (slug: string, dto: CrearPedidoDto) =>
    api.post<PedidoCreado>(`/publico/${slug}/pedidos`, dto),

  // Legacy (para BookingFlow con VITE_SUCURSAL_ID — endpoints públicos por ID)
  perfil: (sucursalId: string) =>
    api.get<PerfilPublico>(`/publico/perfil?sucursalId=${sucursalId}`),

  serviciosBySucursalId: (sucursalId: string) =>
    api.get<Servicio[]>(`/publico/servicios?sucursalId=${sucursalId}`),

  slots: (sucursalId: string, fecha: string, servicioId: string) =>
    api.get<SlotDisponible[]>(
      `/publico/slots?sucursalId=${sucursalId}&fecha=${fecha}&servicioId=${servicioId}`
    ),

  reservar: (sucursalId: string, dto: ReservarTurnoDto) =>
    api.post<Turno>(`/publico/reservar?sucursalId=${sucursalId}`, dto),
};
