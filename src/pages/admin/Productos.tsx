import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangleIcon, BoxesIcon, EditIcon, EyeIcon, EyeOffIcon, PackageIcon, PlusIcon, SearchIcon, XIcon,
} from 'lucide-react';
import { productosApi } from '../../api/productos';
import { ProductoImagenes } from '../../components/admin/ProductoImagenes';
import { ModalPortal } from '../../components/ui/ModalPortal';
import { Pagination } from '../../components/ui/Pagination';
import { ToastContainer } from '../../components/ui/Toast';
import { usePagination } from '../../hooks/usePagination';
import { useToast } from '../../hooks/useToast';
import { formatMoneda } from '../../types';
import type { EstadoTienda, Producto, ProductoDto, TipoPresentacion } from '../../types';
import { miniatura } from '../../utils/imagenes';

const PRESENTACIONES: TipoPresentacion[] = ['Unidad', 'Frasco', 'Pomo', 'Pote', 'Caja', 'Pack', 'Par', 'Kit'];

interface Form {
  nombre: string;
  descripcion: string;
  precio: string;
  presentacion: TipoPresentacion;
  contenido: string;
  stock: string;
  stockMinimo: string;
  categoria: string;
}

const FORM_VACIO: Form = {
  nombre: '', descripcion: '', precio: '', presentacion: 'Unidad', contenido: '', stock: '0', stockMinimo: '', categoria: '',
};

const INPUT = 'w-full px-3 py-2 rounded-input border border-border bg-surface-background focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm';

function aDto(p: Producto): ProductoDto {
  const { nombre, descripcion, precio, presentacion, contenido, stockMinimo, categoria, activo } = p;
  return { nombre, descripcion, precio, presentacion, contenido, stockMinimo, categoria, activo };
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-text-primary mb-1">{label}</span>
      {children}
    </label>
  );
}

function Modal({ titulo, onClose, children, ancho = 'max-w-lg' }: {
  titulo: string; onClose: () => void; children: React.ReactNode; ancho?: string;
}) {
  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-start justify-center bg-text-primary/20 backdrop-blur-sm px-4 py-8 overflow-y-auto">
        <div role="dialog" aria-modal="true" aria-label={titulo} className={`bg-surface rounded-card shadow-2xl w-full ${ancho} p-6 my-auto`}>
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-heading font-bold text-xl text-text-primary">{titulo}</h3>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="text-text-muted hover:text-text-primary">
              <XIcon className="w-5 h-5" />
            </button>
          </div>
          {children}
        </div>
      </div>
    </ModalPortal>
  );
}

export function Productos() {
  const { toasts, addToast, dismiss } = useToast();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [tienda, setTienda] = useState<EstadoTienda | null>(null);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Producto | null>(null);
  const [form, setForm] = useState<Form>(FORM_VACIO);
  const [pendientes, setPendientes] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  const [stockDe, setStockDe] = useState<Producto | null>(null);
  const [cantidad, setCantidad] = useState('');

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return q ? productos.filter((p) => `${p.nombre} ${p.categoria ?? ''}`.toLowerCase().includes(q)) : productos;
  }, [productos, busqueda]);
  const { page, setPage, totalPages, paginated, total, pageSize } = usePagination(filtrados, 10);

  const categorias = Array.from(new Set(productos.flatMap((p) => p.categoria ?? []))).sort();
  const activos = productos.filter((p) => p.activo).length;
  const conStockBajo = productos.filter((p) => p.activo && p.stockBajo).length;

  const cargarTienda = () => { productosApi.estadoTienda().then(setTienda).catch(() => {}); };

  useEffect(() => {
    productosApi.listar()
      .then(setProductos)
      .catch((err) => addToast('error', err instanceof Error ? err.message : 'No se pudieron cargar los productos.'))
      .finally(() => setLoading(false));
    cargarTienda();
  }, [addToast]);

  const guardarEnLista = (p: Producto) =>
    setProductos((prev) => prev.some((x) => x.id === p.id) ? prev.map((x) => (x.id === p.id ? p : x)) : [p, ...prev]);

  const abrir = (p: Producto | null) => {
    setEditing(p);
    setPendientes([]);
    setForm(p ? {
      nombre: p.nombre, descripcion: p.descripcion, precio: String(p.precio), presentacion: p.presentacion,
      contenido: p.contenido ?? '', stock: String(p.stock), stockMinimo: p.stockMinimo?.toString() ?? '', categoria: p.categoria ?? '',
    } : FORM_VACIO);
    setModalOpen(true);
  };

  const setField = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    let guardado: Producto | null = null;
    try {
      const dto: ProductoDto = {
        nombre: form.nombre.trim(),
        descripcion: form.descripcion.trim(),
        precio: Number(form.precio),
        presentacion: form.presentacion,
        contenido: form.contenido.trim() || null,
        stockMinimo: form.stockMinimo === '' ? null : Number(form.stockMinimo),
        categoria: form.categoria.trim() || null,
        activo: editing?.activo ?? true,
      };
      guardado = editing
        ? await productosApi.actualizar(editing.id, dto)
        : await productosApi.crear({ ...dto, stock: Number(form.stock) });

      const porSubir = [...pendientes];
      while (porSubir.length > 0) {
        guardado = await productosApi.subirImagen(guardado.id, porSubir[0]);
        porSubir.shift();
        setPendientes([...porSubir]);
      }
      addToast('success', editing ? 'Producto actualizado.' : 'Producto creado.');
      setModalOpen(false);
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : 'Error al guardar.';
      // Si falló una imagen el producto ya existe: queda en edición para no crearlo dos veces.
      if (guardado) setEditing(guardado);
      addToast('error', guardado ? `El producto se guardó, pero falló una imagen: ${mensaje}` : mensaje);
    } finally {
      if (guardado) { guardarEnLista(guardado); cargarTienda(); }
      setSaving(false);
    }
  };

  const alternarActivo = async (p: Producto) => {
    try {
      guardarEnLista(await productosApi.actualizar(p.id, { ...aDto(p), activo: !p.activo }));
      addToast('success', p.activo ? 'Producto oculto de la tienda.' : 'Producto visible en la tienda.');
      cargarTienda();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'No se pudo actualizar el producto.');
    }
  };

  const ajustarStock = async (signo: 1 | -1) => {
    if (!stockDe) return;
    setSaving(true);
    try {
      guardarEnLista(await productosApi.ajustarStock(stockDe.id, signo * Number(cantidad)));
      addToast('success', 'Stock actualizado.');
      setStockDe(null);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'No se pudo actualizar el stock.');
    } finally {
      setSaving(false);
    }
  };

  const cantidadValida = Number.isInteger(Number(cantidad)) && Number(cantidad) > 0;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-heading font-bold text-text-primary">Productos</h2>
          <p className="text-text-secondary text-sm mt-1">
            {activos} activos · {productos.length - activos} inactivos{conStockBajo > 0 && ` · ${conStockBajo} con stock bajo`}
          </p>
        </div>
        <button onClick={() => abrir(null)} className="bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-button text-sm font-medium transition-colors flex items-center gap-2 self-start">
          <PlusIcon className="w-4 h-4" /> Nuevo producto
        </button>
      </div>

      {tienda && !tienda.publicada && productos.length > 0 && (
        <div className="flex items-start gap-3 rounded-card border border-warning/40 bg-warning/10 p-4 text-sm text-text-primary">
          <AlertTriangleIcon className="w-5 h-5 text-warning flex-shrink-0" />
          <p>
            <strong>Tus clientes todavía no ven la tienda.</strong> {tienda.motivo}{' '}
            {tienda.motivo?.includes('Ajustes') && <Link to="/admin/ajustes" className="text-primary font-medium underline">Ir a Ajustes</Link>}
          </p>
        </div>
      )}

      {productos.length > 0 && (
        <div className="relative max-w-sm">
          <SearchIcon className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPage(1); }}
            placeholder="Buscar por nombre o categoría" aria-label="Buscar productos"
            className={`${INPUT} pl-9 bg-surface`}
          />
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : productos.length === 0 ? (
        <div className="bg-surface rounded-card border border-border p-16 text-center">
          <PackageIcon className="w-12 h-12 text-text-muted mx-auto mb-4" />
          <h3 className="font-heading font-bold text-text-primary mb-2">Sin productos</h3>
          <p className="text-text-secondary text-sm mb-6">Cargá el primero y aparecerá en tu página para que lo pidan por WhatsApp.</p>
          <button onClick={() => abrir(null)} className="bg-primary text-white px-6 py-2.5 rounded-button text-sm font-medium hover:bg-primary-dark transition-colors">
            Crear producto
          </button>
        </div>
      ) : filtrados.length === 0 ? (
        <p className="text-center text-text-secondary py-12">Ningún producto coincide con la búsqueda.</p>
      ) : (
        <div className="space-y-3">
          {paginated.map((p) => (
            <div key={p.id} className="bg-surface rounded-card border border-border shadow-sm p-4 flex flex-wrap sm:flex-nowrap items-center gap-4">
              <div className={`w-16 h-16 rounded-input overflow-hidden bg-surface-soft flex items-center justify-center flex-shrink-0 ${p.activo ? '' : 'grayscale opacity-60'}`}>
                {p.imagenes[0]
                  ? <img src={miniatura(p.imagenes[0].url, 150)} alt="" className="w-full h-full object-cover" />
                  : <PackageIcon className="w-7 h-7 text-text-muted" />}
              </div>

              <div className="flex-1 min-w-[10rem]">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-text-primary">{p.nombre}</h3>
                  {!p.activo && <span className="text-xs bg-surface-background border border-border text-text-secondary px-2 py-0.5 rounded-full">Inactivo</span>}
                  {p.categoria && <span className="text-xs bg-accent/10 text-accent-dark px-2 py-0.5 rounded-full font-medium">{p.categoria}</span>}
                </div>
                <p className="text-sm text-text-secondary">{p.presentacion}{p.contenido && ` ${p.contenido}`}</p>
                <p className="font-bold text-primary">{formatMoneda(p.precio)}</p>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-sm text-text-primary">Stock: <strong className="tabular-nums">{p.stock}</strong></p>
                {p.stock === 0
                  ? <span className="text-xs font-medium text-error">Sin stock</span>
                  : p.stockBajo && <span className="text-xs font-medium text-amber-700">Stock bajo</span>}
              </div>

              <div className="flex items-center gap-1">
                <button onClick={() => { setStockDe(p); setCantidad(''); }} className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-primary hover:bg-primary/10 rounded-md transition-colors">
                  <BoxesIcon className="w-4 h-4" /> Stock
                </button>
                <button onClick={() => abrir(p)} title="Editar" aria-label={`Editar ${p.nombre}`} className="p-2 text-text-secondary hover:text-primary hover:bg-primary/10 rounded-md transition-colors">
                  <EditIcon className="w-4 h-4" />
                </button>
                <button
                  onClick={() => alternarActivo(p)}
                  title={p.activo ? 'Desactivar' : 'Activar'} aria-label={`${p.activo ? 'Desactivar' : 'Activar'} ${p.nombre}`}
                  className="p-2 text-text-secondary hover:text-primary hover:bg-primary/10 rounded-md transition-colors"
                >
                  {p.activo ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                </button>
              </div>
            </div>
          ))}
          <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={setPage} />
        </div>
      )}

      {modalOpen && (
        <Modal titulo={editing ? 'Editar producto' : 'Nuevo producto'} onClose={() => setModalOpen(false)}>
          <form onSubmit={handleSave} className="space-y-4">
            <Campo label="Nombre">
              <input required maxLength={200} value={form.nombre} onChange={(e) => setField('nombre', e.target.value)} className={INPUT} placeholder="Shampoo hidratante" />
            </Campo>
            <Campo label="Descripción (opcional)">
              <textarea rows={2} maxLength={1000} value={form.descripcion} onChange={(e) => setField('descripcion', e.target.value)} className={`${INPUT} resize-none`} />
            </Campo>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Campo label="Precio">
                <input required type="number" min="0.01" max="99999999" step="0.01" value={form.precio} onChange={(e) => setField('precio', e.target.value)} className={INPUT} placeholder="8000" />
              </Campo>
              <Campo label="Categoría (opcional)">
                <input list="categorias-producto" maxLength={80} value={form.categoria} onChange={(e) => setField('categoria', e.target.value)} className={INPUT} placeholder="Cabello" />
              </Campo>
              <datalist id="categorias-producto">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
              <Campo label="Presentación">
                <select value={form.presentacion} onChange={(e) => setField('presentacion', e.target.value as TipoPresentacion)} className={INPUT}>
                  {PRESENTACIONES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </Campo>
              <Campo label="Contenido (opcional)">
                <input maxLength={50} value={form.contenido} onChange={(e) => setField('contenido', e.target.value)} className={INPUT} placeholder="500 ml" />
              </Campo>
              {!editing && (
                <Campo label="Stock inicial">
                  <input required type="number" min={0} max={1000000} step={1} value={form.stock} onChange={(e) => setField('stock', e.target.value)} className={INPUT} />
                </Campo>
              )}
              <Campo label="Avisar con stock de (opcional)">
                <input type="number" min={0} max={1000000} step={1} value={form.stockMinimo} onChange={(e) => setField('stockMinimo', e.target.value)} className={INPUT} placeholder="3" />
              </Campo>
            </div>

            <ProductoImagenes
              producto={editing}
              onProductoChange={(p) => { setEditing(p); guardarEnLista(p); }}
              pendientes={pendientes}
              onPendientesChange={setPendientes}
            />

            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="flex-1 py-2.5 border border-border rounded-button text-sm font-medium text-text-secondary hover:bg-surface-background transition-colors">
                Cancelar
              </button>
              <button type="submit" disabled={saving} className="flex-1 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-button text-sm font-medium transition-colors disabled:opacity-50">
                {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Crear producto'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {stockDe && (
        <Modal titulo="Ajustar stock" onClose={() => setStockDe(null)} ancho="max-w-sm">
          <p className="text-sm text-text-secondary mb-4">
            {stockDe.nombre}: hay <strong className="text-text-primary">{stockDe.stock}</strong> en stock.
          </p>
          <Campo label="Unidades">
            <input autoFocus type="number" min={1} max={1000000} step={1} value={cantidad} onChange={(e) => setCantidad(e.target.value)} className={INPUT} placeholder="10" />
          </Campo>
          <div className="flex gap-3 mt-6">
            <button onClick={() => ajustarStock(-1)} disabled={saving || !cantidadValida} className="flex-1 py-2.5 border border-border rounded-button text-sm font-medium text-text-primary hover:bg-surface-background transition-colors disabled:opacity-50">
              Restar
            </button>
            <button onClick={() => ajustarStock(1)} disabled={saving || !cantidadValida} className="flex-1 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-button text-sm font-medium transition-colors disabled:opacity-50">
              Sumar
            </button>
          </div>
        </Modal>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
