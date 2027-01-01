import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, tienePermiso } from '../../contexts/AuthContext';
import { publicoApi } from '../../api/publico';
import { turnosApi } from '../../api/turnos';
import { notificacionesApi, type NotificacionDto } from '../../api/notificaciones';
import { pedidosApi } from '../../api/pedidos';
import { PEDIDOS_CAMBIO, PEDIDOS_NUEVO } from '../../utils/eventosPedidos';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboardIcon,
  CalendarDaysIcon,
  UsersIcon,
  Users2Icon,
  ScissorsIcon,
  WalletIcon,
  BarChart3Icon,
  PercentIcon,
  SettingsIcon,
  ClockIcon,
  SearchIcon,
  BellIcon,
  LogOutIcon,
  MenuIcon,
  XIcon,
  CreditCardIcon,
  BookOpenIcon,
  PackageIcon,
  ShoppingBagIcon,
} from 'lucide-react';
import logo from '../../assets/logo.png';
import { useSignalR, type TurnoNotificacion } from '../../hooks/useSignalR';
import DemoBanner from '../demo/DemoBanner';
import ReportarProblema from '../soporte/ReportarProblema';
import { NavPill } from './NavPill';

interface Notificacion {
  id: string;
  tipo: NotificacionDto['tipo'];
  mensaje: string;
  hora: string;
  leida: boolean;
}

const aNotificacion = (n: NotificacionDto): Notificacion => ({
  id: n.id,
  tipo: n.tipo,
  mensaje: n.mensaje,
  hora: new Date(n.fechaCreacion).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
  leida: n.leida,
});

const COLOR_NOTIFICACION: Record<NotificacionDto['tipo'], string> = {
  nuevo: 'bg-success', cancelado: 'bg-error', pedido: 'bg-primary', cuota: 'bg-amber-500',
};

const DESTINO_NOTIFICACION: Partial<Record<NotificacionDto['tipo'], string>> = {
  pedido: '/admin/pedidos',
  cuota:  '/admin/pedidos?filtro=ConSaldo',
};

interface AdminLayoutProps {
  children: React.ReactNode;
}

const navSections = [
  {
    title: 'PRINCIPAL',
    items: [
      { name: 'Dashboard', path: '/admin', icon: LayoutDashboardIcon },
      { name: 'Caja',      path: '/admin/caja', icon: WalletIcon },
    ],
  },
  {
    title: 'GESTIÓN',
    items: [
      { name: 'Turnos',    path: '/admin/turnos',   icon: ClockIcon },
      { name: 'Clientes',  path: '/admin/clientes',  icon: UsersIcon  },
      { name: 'Servicios', path: '/admin/servicios', icon: ScissorsIcon },
      { name: 'Productos', path: '/admin/productos', icon: PackageIcon },
      { name: 'Pedidos',   path: '/admin/pedidos',   icon: ShoppingBagIcon },
      { name: 'Equipo',    path: '/admin/usuarios',  icon: Users2Icon  },
    ],
  },
  {
    title: 'FINANZAS',
    items: [
      { name: 'Reportes', path: '/admin/reportes', icon: BarChart3Icon },
      { name: 'Comisiones', path: '/admin/comisiones', icon: PercentIcon },
    ],
  },
  {
    title: 'CONFIGURACIÓN',
    items: [
      { name: 'Ajustes',      path: '/admin/ajustes',      icon: SettingsIcon   },
      { name: 'Suscripción',  path: '/admin/suscripcion',  icon: CreditCardIcon },
    ],
  },
];

export function AdminLayout({ children }: AdminLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const esAdmin = user?.esOwner || user?.rol === 'Administrativo';
  const [searchQuery, setSearchQuery] = useState('');
  const [sucursalNombre, setSucursalNombre] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendientesCount, setPendientesCount] = useState(0);
  const [alertasPedidos, setAlertasPedidos] = useState({ pendientes: 0, conCuotaParaCobrar: 0 });
  const vePedidos = esAdmin || user?.rol === 'Caja';

  // ── Notificaciones en tiempo real ────────────────────────────────────────
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  const noLeidas = notificaciones.filter((n) => !n.leida).length;

  const agregarNotificacion = useCallback((tipo: 'nuevo' | 'cancelado', turno: TurnoNotificacion) => {
    let mensaje = tipo === 'nuevo'
      ? `Nuevo turno: ${turno.clienteNombre} — ${turno.servicioNombre}`
      : `Turno cancelado: ${turno.clienteNombre} — ${turno.servicioNombre}`;
    if (tipo === 'nuevo' && turno.observaciones) {
      mensaje += ' · Tiene un mensaje del cliente';
    }
    const nueva: Notificacion = {
      id: `${Date.now()}-${turno.id}`,
      tipo,
      mensaje,
      hora: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
      leida: false,
    };
    setNotificaciones((prev) => [nueva, ...prev].slice(0, 50));
  }, []);

  useSignalR({
    token: user?.token,
    onNuevoTurno:    (turno) => agregarNotificacion('nuevo', turno),
    onTurnoCancelado:(turno) => agregarNotificacion('cancelado', turno),
    onNotificacion:  (n) => {
      setNotificaciones((prev) => prev.some((x) => x.id === n.id) ? prev : [aNotificacion(n), ...prev].slice(0, 50));
      window.dispatchEvent(new Event(PEDIDOS_NUEVO));
    },
  });

  // Cargar notificaciones persistidas al montar (las que llegaron con la pestaña cerrada)
  useEffect(() => {
    if (!user?.token) return;
    notificacionesApi.getNoLeidas()
      .then((persistidas) => {
        if (persistidas.length === 0) return;
        const convertidas = persistidas.map(aNotificacion);
        // Agregar al frente del estado actual; deduplicar por id
        setNotificaciones((prev) => {
          const idsExistentes = new Set(prev.map((x) => x.id));
          const nuevas = convertidas.filter((n) => !idsExistentes.has(n.id));
          return [...nuevas, ...prev].slice(0, 50);
        });
      })
      .catch(() => {}); // no-crítico
  }, [user?.token]);

  // Cerrar dropdown al hacer click fuera
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (user?.sucursalId) {
      publicoApi.perfil(user.sucursalId)
        .then((p) => setSucursalNombre(p.nombre))
        .catch(() => {});
    }
  }, [user?.sucursalId]);

  useEffect(() => {
    const sucursalId = user?.sucursalId;
    if (!sucursalId) return;
    const fetchPendientes = () =>
      turnosApi.listar(sucursalId)
        .then((data) => setPendientesCount(data.filter((t) => t.estado === 'Pendiente').length))
        .catch(() => {});
    fetchPendientes();
    const id = setInterval(fetchPendientes, 60_000);
    return () => clearInterval(id);
  }, [user?.sucursalId]);

  // Contador de Pedidos en el menú: al llegar uno, al cambiar algo en la página, y cada minuto
  useEffect(() => {
    if (!user?.sucursalId || !vePedidos) return;
    const actualizar = () => { pedidosApi.alertas().then(setAlertasPedidos).catch(() => undefined); };
    actualizar();
    const id = setInterval(actualizar, 60_000);
    window.addEventListener(PEDIDOS_CAMBIO, actualizar);
    window.addEventListener(PEDIDOS_NUEVO, actualizar);
    return () => {
      clearInterval(id);
      window.removeEventListener(PEDIDOS_CAMBIO, actualizar);
      window.removeEventListener(PEDIDOS_NUEVO, actualizar);
    };
  }, [user?.sucursalId, vePedidos]);

  // Número que se muestra al lado de cada ítem del menú, con su explicación
  const contadores: Record<string, { n: number; titulo: string }> = {
    '/admin/turnos':  { n: pendientesCount, titulo: `${pendientesCount} turnos pendientes` },
    '/admin/pedidos': {
      n: alertasPedidos.pendientes + alertasPedidos.conCuotaParaCobrar,
      titulo: `${alertasPedidos.pendientes} pedidos pendientes, ${alertasPedidos.conCuotaParaCobrar} con cuota para cobrar`,
    },
  };

  const currentPage =
    navSections.flatMap((s) => s.items).find((i) => location.pathname === i.path)?.name ?? 'Panel';

  const esActivo = (path: string) =>
    location.pathname === path || (path !== '/admin' && location.pathname.startsWith(path));
  const activePath = navSections.flatMap((s) => s.items).find((i) => esActivo(i.path))?.path;

  // Se renderiza dos veces (mobile y desktop): cada uno mide su propio contenedor
  const navMobileRef = useRef<HTMLDivElement>(null);
  const navDesktopRef = useRef<HTMLDivElement>(null);

  const renderSidebar = (navRef: React.RefObject<HTMLDivElement>) => (
    <>
      <div className="h-16 flex items-center justify-center px-6 border-b border-border">
        <Link to="/admin" onClick={() => setSidebarOpen(false)}>
          <img src={logo} alt="MetaTurnos" className="h-10 w-auto object-contain" />
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto py-6 px-4 pb-safe-4">
        <div ref={navRef} className="relative">
        <NavPill contenedor={navRef} activo={activePath} />
        {navSections.map((section, idx) => (
          <div key={idx} className="mb-8">
            <h3 className="px-3 text-xs font-semibold text-text-muted tracking-wider mb-3">
              {section.title}
            </h3>
            <ul className="space-y-1">
              {section.items.filter((item) => {
                if (item.path === '/admin/usuarios')    return esAdmin;
                if (item.path === '/admin/productos')   return esAdmin;
                if (item.path === '/admin/pedidos')     return esAdmin || user?.rol === 'Caja';
                if (item.path === '/admin/ajustes')     return esAdmin || tienePermiso(user, 'GestionarAjustes');
                if (item.path === '/admin/comisiones')  return esAdmin || user?.rol === 'Profesional';
                if (item.path === '/admin/suscripcion') return user?.esOwner ?? false;
                if (item.path === '/admin/caja')        return tienePermiso(user, 'CargarCobranzas');
                return true;
              }).map((item) => {
                const isActive = esActivo(item.path);
                const Icon = item.icon;
                return (
                  <li key={item.name}>
                    <Link
                      to={item.path}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2 rounded-button transition-colors relative ${
                        isActive
                          ? 'text-white font-medium'
                          : 'text-text-secondary hover:bg-primary-light/10 hover:text-primary'
                      }`}
                    >
                      <Icon className="w-5 h-5 relative z-10" />
                      <span className="relative z-10">{item.name}</span>
                      {contadores[item.path]?.n > 0 && (
                        <span title={contadores[item.path].titulo} aria-label={contadores[item.path].titulo} className="ml-auto min-w-[18px] h-[18px] px-1 bg-amber-500 rounded-full flex items-center justify-center text-[10px] text-white font-bold leading-none relative z-10">
                          {contadores[item.path].n > 9 ? '9+' : contadores[item.path].n}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        </div>
      </div>

      <div className="px-4 pb-3 space-y-1">
        <a
          href="/manual.html"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 px-3 py-2 rounded-button text-text-secondary hover:bg-primary-light/10 hover:text-primary transition-colors text-sm"
        >
          <BookOpenIcon className="w-5 h-5" />
          <span>Manual de usuario</span>
        </a>
        <ReportarProblema
          triggerClassName="w-full flex items-center gap-3 px-3 py-2 rounded-button text-text-secondary hover:bg-primary-light/10 hover:text-primary transition-colors text-sm"
          triggerIconSize={20}
        />
      </div>

      <div className="p-4 border-t border-border">
        <div className="flex items-center gap-3 px-2 py-2">
          <div className="w-10 h-10 rounded-full bg-primary-light/30 flex items-center justify-center text-primary font-bold text-sm">
            {user ? `${user.nombre.charAt(0)}${user.apellido.charAt(0)}` : 'AD'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-text-primary truncate">
              {user ? `${user.nombre} ${user.apellido}` : 'Administrador'}
            </p>
            <p className="text-xs text-text-muted truncate">
              {user?.esOwner ? 'Owner · ' : ''}{user?.rol ?? ''}
            </p>
          </div>
          <button
            onClick={() => { logout(); navigate('/login'); }}
            className="p-2 text-text-muted hover:text-error transition-colors rounded-lg hover:bg-error/10"
            title="Cerrar sesión"
          >
            <LogOutIcon className="w-4 h-4" />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex h-dvh w-full bg-surface-background overflow-hidden">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar — mobile (overlay) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[260px] bg-surface border-r border-border flex flex-col flex-shrink-0 transition-transform duration-300 md:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {renderSidebar(navMobileRef)}
      </aside>

      {/* Sidebar — desktop (always visible) */}
      <aside className="hidden md:flex w-[260px] bg-surface border-r border-border flex-col flex-shrink-0 z-20">
        {renderSidebar(navDesktopRef)}
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="h-16 bg-surface border-b border-border flex items-center justify-between px-4 md:px-8 flex-shrink-0 relative z-30 gap-3">
          <div className="flex items-center gap-3">
            <button
              className="md:hidden p-2 rounded-md text-text-secondary hover:bg-surface-background transition-colors"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menú"
            >
              <MenuIcon className="w-5 h-5" />
            </button>
            <h1 className="text-xl font-heading font-semibold text-text-primary">{currentPage}</h1>
          </div>

          <div className="flex items-center gap-3 md:gap-6">
            <div className="relative hidden sm:block w-48 md:w-64">
              <SearchIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                placeholder="Buscar cliente, turno..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-surface-background border border-border rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
              />
            </div>

            <div className="relative" ref={bellRef}>
              <button
                className="relative p-2 text-text-secondary hover:text-primary transition-colors"
                onClick={() => {
                  const abriendo = !bellOpen;
                  setBellOpen(abriendo);
                  if (abriendo) {
                    setNotificaciones((prev) => prev.map((n) => ({ ...n, leida: true })));
                    notificacionesApi.marcarLeidas().catch(() => {}); // persistir en DB (no-crítico)
                  }
                }}
                aria-label="Notificaciones"
              >
                <BellIcon className="w-5 h-5" />
                {noLeidas > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 bg-error rounded-full border-2 border-surface flex items-center justify-center text-[10px] text-white font-bold leading-none">
                    {noLeidas > 9 ? '9+' : noLeidas}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {bellOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.96 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-full mt-2 w-80 bg-surface border border-border rounded-xl shadow-lg z-50 overflow-hidden"
                  >
                    <div className="flex items-center justify-between px-4 py-3 border-b border-border">
                      <span className="text-sm font-semibold text-text-primary">Notificaciones</span>
                      <button
                        onClick={() => setBellOpen(false)}
                        className="text-text-muted hover:text-text-primary transition-colors"
                      >
                        <XIcon className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto">
                      {notificaciones.length === 0 ? (
                        <p className="text-sm text-text-muted text-center py-8">
                          Sin notificaciones recientes
                        </p>
                      ) : (
                        notificaciones.map((n) => (
                          <div
                            key={n.id}
                            {...(DESTINO_NOTIFICACION[n.tipo] && {
                              role: 'button',
                              tabIndex: 0,
                              onClick: () => { setBellOpen(false); navigate(DESTINO_NOTIFICACION[n.tipo]!); },
                              onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') (e.currentTarget as HTMLElement).click(); },
                            })}
                            className={`px-4 py-3 border-b border-border/50 last:border-0 ${
                              !n.leida ? 'bg-primary/5' : ''
                            } ${DESTINO_NOTIFICACION[n.tipo] ? 'cursor-pointer hover:bg-surface-background' : ''}`}
                          >
                            <div className="flex items-start gap-2">
                              <span
                                className={`mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ${COLOR_NOTIFICACION[n.tipo]}`}
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-text-primary leading-snug">{n.mensaje}</p>
                                <p className="text-xs text-text-muted mt-0.5">{n.hora}</p>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    {notificaciones.length > 0 && (
                      <button
                        onClick={() => {
                          setNotificaciones([]);
                          notificacionesApi.limpiar().catch(() => {}); // eliminar de DB (no-crítico)
                        }}
                        className="w-full py-2.5 text-xs text-text-muted hover:text-text-primary transition-colors border-t border-border"
                      >
                        Limpiar todo
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Banner demo (solo en sesiones demo) */}
        <DemoBanner />

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-4 md:p-8 pb-safe-8 md:pb-8 relative">{children}</main>
      </div>
    </div>
  );
}
