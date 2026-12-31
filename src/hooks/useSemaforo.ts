import { useCallback, useEffect, useState } from 'react';
import { semaforoApi } from '../api/semaforo';
import type { ToastType } from '../components/ui/Toast';
import type { SemaforoCliente } from '../types';

const sinVisitas = (clienteId: string): SemaforoCliente => ({ clienteId, color: 'SinVisitas', paraRecordar: false });

/** Estado del semáforo de los clientes y sus acciones. Con la función apagada, `habilitado` es false y no pide nada más. */
export function useSemaforo(addToast: (type: ToastType, message: string) => void) {
  const [habilitado, setHabilitado] = useState(false);
  const [estados, setEstados] = useState<Record<string, SemaforoCliente>>({});
  const [ocupado, setOcupado] = useState(false);

  const recargar = useCallback(async () => {
    try {
      const config = await semaforoApi.obtener();
      if (config.habilitado) {
        const lista = await semaforoApi.listar();
        setEstados(Object.fromEntries(lista.map((s) => [s.clienteId, s])));
      }
      setHabilitado(config.habilitado);
    } catch {
      addToast('error', 'No se pudo cargar el semáforo de clientes.');
    }
  }, [addToast]);

  useEffect(() => { recargar(); }, [recargar]);

  const ejecutar = async (accion: () => Promise<SemaforoCliente>, exito: string): Promise<boolean> => {
    setOcupado(true);
    try {
      const estado = await accion();
      setEstados((prev) => ({ ...prev, [estado.clienteId]: estado }));
      addToast('success', exito);
      return true;
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'No se pudo completar la acción.');
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const recordar = (clienteId: string) => {
    // La pestaña se abre con el clic: si se abriera después de la respuesta, el navegador la bloquearía.
    const pestana = window.open('', '_blank');
    return ejecutar(async () => {
      try {
        const { whatsappUrl, semaforo } = await semaforoApi.recordar(clienteId);
        if (pestana) {
          pestana.opener = null;
          pestana.location.href = whatsappUrl;
        } else {
          window.location.href = whatsappUrl;
        }
        return semaforo;
      } catch (err) {
        pestana?.close();
        throw err;
      }
    }, 'Recordatorio registrado.');
  };

  return {
    habilitado,
    ocupado,
    recargar,
    estadoDe: (clienteId: string) => estados[clienteId] ?? sinVisitas(clienteId),
    recordar,
    registrarVisita: (clienteId: string, fecha: string) =>
      ejecutar(() => semaforoApi.registrarVisita(clienteId, fecha), 'Visita registrada.'),
    deshacerVisita: (clienteId: string, visitaId: string) =>
      ejecutar(() => semaforoApi.deshacerVisita(clienteId, visitaId), 'Visita deshecha.'),
    deshacerRecordatorio: (clienteId: string, recordatorioId: string) =>
      ejecutar(() => semaforoApi.deshacerRecordatorio(clienteId, recordatorioId), 'Recordatorio deshecho.'),
  };
}

export type Semaforo = ReturnType<typeof useSemaforo>;
