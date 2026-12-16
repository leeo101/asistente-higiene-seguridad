import { Link, useNavigate, useLocation } from 'react-router-dom';
import React, { useEffect, useMemo, useState } from 'react';
import {
  X, User, House, GearSix, SignOut, CalendarBlank,
  ChatText, ShieldCheck, ChartPieSlice, DeviceMobile,
  Crown, Image as ImageIconPh, ChartBar,
  CloudSlash, CloudArrowUp, CloudCheck, Moon, Sun
} from '@phosphor-icons/react';
import { useNotificationScheduler } from '../hooks/useNotificationScheduler';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useLanguage } from '../contexts/LanguageContext';
import { usePaywall } from '../hooks/usePaywall';
import AdBanner from './AdBanner';
import {
  MODULE_NAVIGATION_CATEGORIES,
  filterNavigationCategories,
  findCategoryIdForPath,
  isSidebarRouteActive
} from '../data/navigationCatalog';
import { ChevronDown, Search } from 'lucide-react';

interface NavItem {
  to: string;
  icon: React.ReactElement;
  label: string;
  always?: boolean;
  auth?: boolean;
  adminOnly?: boolean;
}

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

const navItems: NavItem[] = [
  { to: '/', icon: <House weight="regular" size={18} />, label: 'Inicio', always: true },
  { to: '/admin/users', icon: <Crown weight="regular" size={18} />, label: 'Panel Usuarios & PRO', adminOnly: true },
  { to: '/dashboard', icon: <ChartPieSlice weight="regular" size={18} />, label: 'Dashboard', auth: true },
  { to: '/calendar', icon: <CalendarBlank weight="regular" size={18} />, label: 'Calendario', always: true },
  { to: '/client-portals', icon: <ShieldCheck weight="regular" size={18} />, label: 'Carpeta de Clientes', auth: true },
  { to: '/management-report', icon: <ChartBar weight="regular" size={18} />, label: 'Reporte Mensual', auth: true },
  { to: '/logo-settings', icon: <ImageIconPh weight="regular" size={18} />, label: 'Logo de Empresa', auth: true },
  { to: '/profile', icon: <User weight="regular" size={18} />, label: 'Mi Perfil', auth: true },
  { to: '/settings', icon: <GearSix weight="regular" size={18} />, label: 'Configuración', auth: true },
  { to: '/security-trust', icon: <ShieldCheck weight="regular" size={18} />, label: 'Seguridad & Trust', always: true },
  { to: '/privacy', icon: <ShieldCheck weight="regular" size={18} />, label: 'Privacidad', always: true }
];

export default function Sidebar({ isOpen, onClose }: SidebarProps): React.ReactElement {
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser, logout } = useAuth();
  const { isPro, isAdmin } = usePaywall();
  const { isOnline, syncing, pendingCount } = useSync();
  const { t, adaptText } = useLanguage();

  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
  const [sidebarFilter, setSidebarFilter] = useState('');
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({ srt: true });

  const toggleCategory = (id: string) => {
    setOpenCategories((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
    localStorage.setItem('fieldMode', 'false');
    document.documentElement.classList.remove('field-mode', 'high-contrast');
    document.documentElement.classList.toggle('dark', newTheme === 'dark');
  };

  useNotificationScheduler();

  useEffect(() => {
    if (isOpen) {
      document.body.classList.add('sidebar-open-lock');
      const currentTheme = document.documentElement.classList.contains('dark')
        ? 'dark'
        : localStorage.getItem('theme') || 'light';
      setTheme(currentTheme);
    } else {
      document.body.classList.remove('sidebar-open-lock');
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.classList.remove('sidebar-open-lock');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    const activeCatId = findCategoryIdForPath(MODULE_NAVIGATION_CATEGORIES, location.pathname);
    if (activeCatId) {
      setOpenCategories((prev) => (prev[activeCatId] ? prev : { ...prev, [activeCatId]: true }));
    }
  }, [location.pathname]);

  const filteredCategories = useMemo(
    () => filterNavigationCategories(MODULE_NAVIGATION_CATEGORIES, sidebarFilter),
    [sidebarFilter]
  );

  const handleLogout = async (): Promise<void> => {
    try {
      await logout();
      onClose();
      navigate('/login');
    } catch (error) {
      console.error('Failed to log out', error);
    }
  };

  const isActive = (path: string): boolean => isSidebarRouteActive(location.pathname, path);

  const isUserAdmin =
    isAdmin ||
    currentUser?.email?.toLowerCase().trim() === 'enzorodriguez31@gmail.com' ||
    currentUser?.email?.toLowerCase().trim() === 'admin@asistentehs.com';

  const visibleItems = navItems.filter((item) => {
    if (item.adminOnly) return isUserAdmin;
    return item.always || (item.auth && currentUser);
  });

  return (
    <>
      {/* Backdrop mate */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-black/60 z-[999]"
        />
      )}

      <aside
        style={{
          transform: isOpen ? 'translateX(0)' : 'translateX(-100%)',
          visibility: isOpen ? 'visible' : 'hidden',
          pointerEvents: isOpen ? 'auto' : 'none',
          boxShadow: isOpen ? '12px 0 32px rgba(0,0,0,0.22)' : 'none'
        }}
        className="fixed top-0 left-0 w-[285px] h-dvh z-[1000] transition-[transform_0.25s_cubic-bezier(0.4,0,0.2,1),_visibility_0.25s] flex flex-col bg-[var(--color-surface)] border-r border-[var(--color-border)] overflow-hidden"
      >
        {/* ── HEADER ── */}
        <div className="px-4 py-3.5 shrink-0 border-b border-[var(--color-border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/logo.png?v=3" alt="Logo" className="h-7 w-auto object-contain shrink-0" />
            <span className="text-sm font-bold text-[var(--color-text)] tracking-tight truncate">
              {t('app.short_name')}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Cambiar tema de color"
              style={{ boxShadow: 'none', padding: 0, width: '34px', height: '34px' }}
              className="bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] rounded-md flex items-center justify-center cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors"
            >
              {theme === 'dark' ? <Moon weight="regular" size={17} /> : <Sun weight="regular" size={17} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar menú lateral"
              style={{ boxShadow: 'none', padding: 0, width: '34px', height: '34px' }}
              className="bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] rounded-md flex items-center justify-center cursor-pointer text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors"
            >
              <X weight="bold" size={17} />
            </button>
          </div>
        </div>

        {/* ── SYNC INDICATOR ── */}
        {currentUser && (
          <div
            style={{
              color: !isOnline ? '#dc2626' : syncing ? '#d97706' : '#16a34a'
            }}
            className="border-b border-[var(--color-border)] bg-[var(--color-background)] px-4 py-2 flex items-center gap-2 font-mono text-[11px] font-semibold"
          >
            {!isOnline ? (
              <>
                <CloudSlash size={14} weight="bold" />
                <span>OFFLINE ({pendingCount} pend.)</span>
              </>
            ) : syncing ? (
              <>
                <CloudArrowUp size={14} weight="bold" className="animate-pulse" />
                <span>SINCRONIZANDO{pendingCount > 0 ? ` (${pendingCount})` : '...'}</span>
              </>
            ) : (
              <>
                <CloudCheck size={14} weight="bold" />
                <span>NUBE AL DÍA{pendingCount > 0 ? ` (${pendingCount})` : ''}</span>
              </>
            )}
          </div>
        )}

        {/* ── NAVIGATION ── */}
        <nav
          className="flex-1 overflow-y-auto touch-pan-y px-3 py-3 flex flex-col gap-1 pb-6"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {visibleItems.map((item) => {
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={onClose}
                className="no-underline"
              >
                <div
                  style={{
                    borderLeft: active ? '3px solid #F59E0B' : '3px solid transparent',
                    backgroundColor: active ? 'rgba(245, 158, 11, 0.1)' : 'transparent',
                    color: active ? 'var(--color-text)' : 'var(--color-text-muted)',
                    fontWeight: active ? 700 : 500
                  }}
                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs hover:bg-[var(--color-background)] hover:text-[var(--color-text)] transition-colors"
                >
                  <span style={{ color: active ? '#F59E0B' : 'var(--color-text-muted)' }} className="shrink-0">
                    {item.icon}
                  </span>
                  <span className="truncate">{adaptText(item.label)}</span>
                </div>
              </Link>
            );
          })}

          <div className="h-[1px] bg-[var(--color-border)] my-2.5" />

          {/* ── MÓDULOS POR CATEGORÍA ── */}
          {currentUser && (
            <div className="mb-2">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] px-1 mb-2">
                Módulos por categoría
              </div>
              <div className="relative mb-2.5">
                <Search
                  size={14}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none"
                />
                <input
                  type="text"
                  value={sidebarFilter}
                  onChange={(e) => setSidebarFilter(e.target.value)}
                  placeholder="Filtrar módulos o normas..."
                  aria-label="Filtrar módulos en menú lateral"
                  style={{
                    marginBottom: 0,
                    paddingLeft: '2rem',
                    paddingRight: sidebarFilter ? '2rem' : '0.75rem',
                    height: '34px',
                    fontSize: '0.75rem'
                  }}
                  className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] outline-none focus:border-[#F59E0B] transition-colors"
                />
                {sidebarFilter && (
                  <button
                    type="button"
                    onClick={() => setSidebarFilter('')}
                    aria-label="Limpiar filtro"
                    style={{ boxShadow: 'none', padding: '0.2rem' }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-0 cursor-pointer flex items-center justify-center"
                  >
                    <X size={13} weight="bold" />
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                {filteredCategories.length === 0 ? (
                  <div className="text-center py-3 px-2 rounded-md border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-muted)]">
                    Sin coincidencias para "{sidebarFilter.trim()}"
                  </div>
                ) : (
                  filteredCategories.map((cat) => {
                    const isExpanded = sidebarFilter.trim() ? true : Boolean(openCategories[cat.id]);

                    return (
                      <div key={cat.id} className="rounded-md border border-[var(--color-border)] overflow-hidden bg-[var(--color-background)]">
                        <button
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          aria-expanded={isExpanded}
                          style={{ marginBottom: 0, padding: '0.5rem 0.65rem', boxShadow: 'none' }}
                          className="w-full flex items-center justify-between text-left bg-transparent border-0 cursor-pointer font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text)]"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: '#F59E0B' }} />
                            <span className="truncate">{cat.title}</span>
                          </span>
                          <ChevronDown
                            size={14}
                            className={`transition-transform duration-200 text-[var(--color-text-muted)] shrink-0 ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </button>

                        {isExpanded && (
                          <div className="flex flex-col pb-1.5 px-1.5 gap-0.5 border-t border-[var(--color-border)] pt-1">
                            {cat.items.map((mod) => {
                              const active = isActive(mod.to);
                              return (
                                <Link
                                  key={mod.to}
                                  to={mod.to}
                                  onClick={onClose}
                                  style={{
                                    backgroundColor: active ? 'rgba(245, 158, 11, 0.12)' : 'transparent',
                                    color: active ? 'var(--color-text)' : 'var(--color-text-muted)',
                                    fontWeight: active ? 700 : 500
                                  }}
                                  className="no-underline flex items-center justify-between px-2 py-1.5 rounded text-xs hover:bg-[var(--color-surface)] hover:text-[var(--color-text)] transition-colors"
                                >
                                  <span className="truncate pr-2">{mod.label}</span>
                                  {mod.norm && (
                                    <span className="font-mono text-[9px] font-semibold px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] shrink-0">
                                      {mod.norm}
                                    </span>
                                  )}
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          <div className="h-[1px] bg-[var(--color-border)] my-2.5" />

          {/* Soporte */}
          <a
            href="mailto:asistente.hs.soporte@gmail.com?subject=Sugerencia - Asistente HYS"
            onClick={onClose}
            className="no-underline mb-2"
          >
            <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-md text-xs font-semibold text-[var(--color-text)] bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] transition-colors">
              <ChatText size={16} weight="regular" className="text-[var(--color-text-muted)] shrink-0" />
              <span>{t('nav.support')}</span>
            </div>
          </a>

          {/* PRO banner */}
          {!isPro && (
            <Link to="/subscribe" onClick={onClose} className="no-underline mb-2">
              <div className="flex items-center gap-2.5 p-3 rounded-md bg-[#F59E0B]/10 border border-[#F59E0B]/40 hover:border-[#F59E0B] cursor-pointer transition-colors">
                <div className="w-8 h-8 rounded bg-[#F59E0B] text-[#0B0D10] flex items-center justify-center shrink-0">
                  <Crown weight="fill" size={17} />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-xs text-[var(--color-text)] truncate">{t('nav.activate_pro')}</span>
                  <span className="text-[11px] text-[var(--color-text-muted)] truncate">{t('nav.unlock_all')}</span>
                </div>
              </div>
            </Link>
          )}

          {/* Instalar PWA */}
          <button
            type="button"
            onClick={() => {
              onClose();
              window.dispatchEvent(new CustomEvent('show-pwa-install'));
            }}
            style={{ boxShadow: 'none' }}
            className="w-full mb-2 py-2.5 px-3 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <DeviceMobile weight="regular" size={16} />
            <span>{t('nav.install_pwa')}</span>
          </button>

          <AdBanner placement="sidebar" />

          {currentUser && (
            <div className="mt-auto pt-4">
              <button
                type="button"
                onClick={handleLogout}
                style={{ boxShadow: 'none' }}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-md text-red-600 dark:text-red-400 bg-transparent hover:bg-red-500/10 border border-[var(--color-border)] hover:border-red-500/40 cursor-pointer w-full font-semibold text-xs transition-colors"
              >
                <SignOut weight="bold" size={16} />
                <span>{t('nav.logout')}</span>
              </button>
            </div>
          )}
        </nav>
      </aside>
    </>
  );
}
