import { api } from './client';
import type { Producto, ProductoDto, EstadoTienda } from '../types';

export const productosApi = {
  listar: () => api.get<Producto[]>('/productos'),

  estadoTienda: () => api.get<EstadoTienda>('/productos/tienda'),

  crear: (dto: ProductoDto & { stock: number }) => api.post<Producto>('/productos', dto),

  actualizar: (id: string, dto: ProductoDto) => api.put<Producto>(`/productos/${id}`, dto),

  /** Suma (positivo) o resta (negativo) unidades al stock actual. */
  ajustarStock: (id: string, cantidad: number) =>
    api.post<Producto>(`/productos/${id}/stock`, { cantidad }),

  subirImagen: (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return api.postForm<Producto>(`/productos/${id}/imagenes`, form);
  },

  ordenarImagenes: (id: string, imagenIds: string[]) =>
    api.put<Producto>(`/productos/${id}/imagenes/orden`, imagenIds),

  eliminarImagen: (id: string, imagenId: string) =>
    api.delete<Producto>(`/productos/${id}/imagenes/${imagenId}`),
};
