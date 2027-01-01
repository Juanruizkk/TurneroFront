import { api } from './client';

export interface ConexionAsistente {
  id: string;
  asistente: string;
  usuario: string;
  esPropia: boolean;
  conectadaUtc: string;
  ultimoUsoUtc: string | null;
}

export interface AsistentesEstado {
  habilitado: boolean;
  /** Dirección que se pega en el asistente. */
  url: string;
  conexiones: ConexionAsistente[];
}

/** Parámetros con los que el asistente abre la pantalla de permiso. */
export interface SolicitudConexion {
  clientId: string | null;
  redirectUri: string | null;
  responseType: string | null;
  codeChallenge: string | null;
  codeChallengeMethod: string | null;
  state: string | null;
  resource: string | null;
}

export interface SolicitudConexionInfo {
  habilitado: boolean;
  asistente: string;
  destino: string;
  enEstaComputadora: boolean;
  sucursalNombre: string;
  urlCancelar: string;
}

export const asistentesApi = {
  estado: () => api.get<AsistentesEstado>('/asistentes'),
  desconectar: (id: string) => api.delete<void>(`/asistentes/${id}`),
  verSolicitud: (s: SolicitudConexion) => api.post<SolicitudConexionInfo>('/asistentes/solicitud', s),
  autorizar: (s: SolicitudConexion) => api.post<{ url: string }>('/asistentes/autorizar', s),
};
