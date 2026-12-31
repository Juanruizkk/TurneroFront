import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftIcon, ImagePlusIcon, Trash2Icon } from 'lucide-react';
import { productosApi } from '../../api/productos';
import type { Producto } from '../../types';
import { miniatura } from '../../utils/imagenes';

export const MAX_IMAGENES = 4;
const MAX_MB = 5;
const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];

interface Props {
  /** Null mientras se da de alta: las imágenes quedan pendientes hasta guardar. */
  producto: Producto | null;
  onProductoChange: (p: Producto) => void;
  pendientes: File[];
  onPendientesChange: (files: File[]) => void;
}

export function ProductoImagenes({ producto, onProductoChange, pendientes, onPendientesChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const previews = useMemo(() => pendientes.map((f) => URL.createObjectURL(f)), [pendientes]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const guardadas = producto?.imagenes ?? [];
  const total = guardadas.length + pendientes.length;

  const agregar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const elegidos = Array.from(e.target.files ?? []);
    e.target.value = '';
    const validos = elegidos.filter((f) => TIPOS.includes(f.type) && f.size <= MAX_MB * 1024 * 1024);
    const entran = validos.slice(0, MAX_IMAGENES - total);
    setError(
      validos.length < elegidos.length ? `Solo se aceptan JPG, PNG o WebP de hasta ${MAX_MB} MB.`
      : entran.length < validos.length ? `Cada producto puede tener hasta ${MAX_IMAGENES} imágenes.`
      : '');
    onPendientesChange([...pendientes, ...entran]);
  };

  const ejecutar = async (accion: () => Promise<Producto>) => {
    setOcupado(true);
    setError('');
    try {
      onProductoChange(await accion());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la imagen.');
    } finally {
      setOcupado(false);
    }
  };

  const moverAntes = (i: number) => {
    if (i < guardadas.length) {
      const ids = guardadas.map((g) => g.id);
      [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
      ejecutar(() => productosApi.ordenarImagenes(producto!.id, ids));
    } else {
      const j = i - guardadas.length;
      const files = [...pendientes];
      [files[j - 1], files[j]] = [files[j], files[j - 1]];
      onPendientesChange(files);
    }
  };

  const quitar = (i: number) => {
    if (i < guardadas.length) ejecutar(() => productosApi.eliminarImagen(producto!.id, guardadas[i].id));
    else onPendientesChange(pendientes.filter((_, j) => j !== i - guardadas.length));
  };

  const fotos = [...guardadas.map((g) => miniatura(g.url, 200)), ...previews];
  const boton = 'p-1.5 text-text-secondary hover:text-primary disabled:opacity-30 transition-colors';

  return (
    <div>
      <p className="text-sm font-medium text-text-primary mb-1">Imágenes ({total}/{MAX_IMAGENES})</p>
      <div className="grid grid-cols-4 gap-2">
        {fotos.map((url, i) => (
          <div key={url} className="rounded-input border border-border overflow-hidden bg-surface-background">
            <div className="relative aspect-square">
              <img src={url} alt={`Imagen ${i + 1}`} className="w-full h-full object-cover" />
              {i === 0 && (
                <span className="absolute bottom-1 left-1 text-[10px] font-bold bg-primary text-white px-1.5 py-0.5 rounded">Portada</span>
              )}
            </div>
            <div className="flex justify-between">
              {/* Las pendientes se suben después de las guardadas: no se pueden cruzar hasta guardar */}
              <button type="button" onClick={() => moverAntes(i)} disabled={ocupado || i === 0 || i === guardadas.length} aria-label={`Mover antes la imagen ${i + 1}`} title="Mover antes" className={boton}>
                <ArrowLeftIcon className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => quitar(i)} disabled={ocupado} aria-label={`Quitar la imagen ${i + 1}`} title="Quitar" className={boton}>
                <Trash2Icon className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
        {total < MAX_IMAGENES && (
          <button
            type="button" onClick={() => inputRef.current?.click()} disabled={ocupado}
            className="aspect-square rounded-input border-2 border-dashed border-border text-text-secondary hover:border-primary hover:text-primary flex flex-col items-center justify-center gap-1 text-xs transition-colors"
          >
            <ImagePlusIcon className="w-5 h-5" /> Agregar
          </button>
        )}
      </div>
      <input ref={inputRef} type="file" accept={TIPOS.join(',')} multiple onChange={agregar} className="hidden" />
      {error && <p role="alert" className="text-xs text-error mt-1.5">{error}</p>}
    </div>
  );
}
