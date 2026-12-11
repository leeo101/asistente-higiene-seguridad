import { Link, useNavigate, useLocation } from 'react-router-dom';
import React, { useEffect, useMemo, useState } from 'react';
import {
  X, User, House, GearSix, SignOut, CalendarBlank,
  ChatText, ShieldCheck, ChartPieSlice, DeviceMobile,
  Crown, Image as ImageIconPh, ChartBar,
  CloudSlash, CloudArrowUp, CloudCheck, Moon, Sun } from
'@phosphor-icons/react';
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

// Tipos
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
{ to: '/', icon: <House weight="duotone" size={20} />, label: 'Inicio', always: true },
{ to: '/admin/users', icon: <Crown weight="duotone" size={20} color="#f59e0b" />, label: 'Panel Usuarios & PRO', adminOnly: true },
{ to: '/security-trust', icon: <ShieldCheck weight="duotone" size={20} color="#10b981" />, label: 'Seguridad & Trust Enterprise', always: true },
{ to: '/calendar', icon: <CalendarBlank weight="duotone" size={20} />, label: 'Calendario', always: true },
{ to: '/settings', icon: <GearSix weight="duotone" size={20} />, label: 'Configuración', auth: true },
{ to: '/dashboard', icon: <ChartPieSlice weight="duotone" size={20} color="#10b981" />, label: 'Dashboard', auth: true },
{ to: '/alcohol-drug-control', icon: <ShieldCheck weight="duotone" size={20} color="#059669" />, label: 'Alcoholemia y P.S.A.', auth: true },
{ to: '/client-portals', icon: <ShieldCheck weight="duotone" size={20} color="#0284c7" />, label: 'Carpeta de Clientes', auth: true },
{ to: '/logo-settings', icon: <ImageIconPh weight="duotone" size={20} />, label: 'Logo de Empresa', auth: true },
{ to: '/profile', icon: <User weight="duotone" size={20} />, label: 'Mi Perfil', auth: true },
{ to: '/privacy', icon: <ShieldCheck weight="duotone" size={20} />, label: 'Privacidad', always: true },
{ to: '/management-report', icon: <ChartBar weight="duotone" size={20} color="#8b5cf6" />, label: 'Reporte Mensual', auth: true }];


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

  // Dispara notificaciones nativas del sistema una vez al día
  useNotificationScheduler();

  // Bloqueo de scroll en móvil, tecla Escape y sincronización de tema al abrir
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

  // Auto-expandir categoría del módulo activo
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

  const isUserAdmin = isAdmin || currentUser?.email?.toLowerCase().trim() === 'enzorodriguez31@gmail.com' || currentUser?.email?.toLowerCase().trim() === 'admin@asistentehs.com';

  const visibleItems = navItems.filter((item) => {
    if (item.adminOnly) return isUserAdmin;
    return item.always || (item.auth && currentUser);
  });

  return (
    <>
      {/* Backdrop */}
      {isOpen &&
      <div
        onClick={onClose} className="fixed inset-0 bg-[rgba(0,0,0,0.55)] backdrop-blur-xs z-[999] animate-[fadeIn_0.2s_ease]" />
      }

      <div
        style={{
          transform: isOpen ? 'translateX(0)' : 'translateX(-100%)',
          visibility: isOpen ? 'visible' : 'hidden',
          pointerEvents: isOpen ? 'all' : 'none',
          boxShadow: isOpen ? '20px 0 60px rgba(0,0,0,0.15)' : 'none'
        }} className="fixed top-0 left-0 w-[285px] h-dvh z-[1000] transition-[transform_0.3s_cubic-bezier(0.4,0,0.2,1),_visibility_0.3s] flex flex-col bg-[var(--color-surface)] border-r border-[var(--color-border)] overflow-hidden backdrop-blur-xl">
        
        {/* ── HEADER ── */}
        <div className="p-[1.5rem_1.2rem] relative overflow-hidden shrink-0 border-b border-[var(--color-border)]">
          {/* Top row: Logo + close */}
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-[0.6rem]">
              <img src="/logo.png?v=3" alt="Logo" className="h-[34px] w-auto object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.3)]" />
              <span className="text-[0.95rem] font-[900] text-[var(--color-text)] tracking-wider">{t('app.short_name')}</span>
            </div>
            
            <div className="flex items-center gap-[0.5rem]">
              <button onClick={toggleTheme}
                aria-label="Cambiar tema de color"
                onMouseOver={(e) => {e.currentTarget.style.background = 'var(--color-border)';e.currentTarget.style.color = 'var(--color-text)';}}
                onMouseOut={(e) => {e.currentTarget.style.background = 'var(--color-background)';e.currentTarget.style.color = 'var(--color-text-muted)';}} 
                className="p-0 bg-[var(--color-background)] border border-[var(--color-border)] w-[42px] h-[42px] rounded-[10px] flex items-center justify-center cursor-pointer text-[var(--color-text-muted)] transition-all duration-200">
                  {theme === 'dark' ? <Moon weight="duotone" size={24} /> : <Sun weight="duotone" size={24} />}
              </button>
              <button onClick={onClose}
                aria-label="Cerrar menú lateral"
                onMouseOver={(e) => {e.currentTarget.style.background = 'var(--color-border)';e.currentTarget.style.color = 'var(--color-text)';}}
                onMouseOut={(e) => {e.currentTarget.style.background = 'var(--color-background)';e.currentTarget.style.color = 'var(--color-text-muted)';}} 
                className="p-0 bg-[var(--color-background)] border border-[var(--color-border)] w-[42px] h-[42px] rounded-[10px] flex items-center justify-center cursor-pointer text-[var(--color-text-muted)] transition-all duration-200">
                <X weight="bold" size={28} />
              </button>
            </div>
          </div>
        </div>

        {/* ── SYNC INDICATOR ── */}
        {currentUser &&
        <div style={{
          background: !isOnline ? 'rgba(239,68,68,0.1)' : syncing ? 'rgba(59,130,246,0.1)' : 'rgba(16,185,129,0.08)',



          color: !isOnline ? '#ef4444' : syncing ? '#3b82f6' : '#10b981'

        }} className="border-b border-[var(--color-border)] p-[0.6rem_1rem] flex items-center gap-[0.7rem] text-[0.75rem] font-[700] transition-[all_0.3s_ease]">
            {!isOnline ?
          <>
                <CloudSlash size={16} weight="bold" />
                <span>Modo Offline ({pendingCount} pendientes)</span>
              </> :
          syncing ?
          <>
                <CloudArrowUp size={16} weight="bold" className="animate-pulse" />
                <span>Sincronizando {pendingCount > 0 ? `(${pendingCount} pendientes)` : ''}...</span>
              </> :

          <>
                <CloudCheck size={16} weight="bold" />
                <span>Nube al día {pendingCount > 0 ? `(${pendingCount} listos)` : ''}</span>
              </>
          }
          </div>
        }

        {/* ── NAVIGATION ── */}
        <nav 
          className="flex-[1] overflow-y-auto touch-pan-y p-[1rem_0.8rem] flex flex-col gap-[0.25rem] scrollbar-width-[thin] pb-[2rem]"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >




          
              {visibleItems.map((item, i) => {
            const active = isActive(item.to);
            return (
              <Link key={i} className="stagger-item no-underline" to={item.to} onClick={onClose} style={{ animationDelay: `${0.05 + i * 0.03}s` }}>
                    <div style={{


                  color: active ? 'var(--color-primary)' : 'var(--color-text)',
                  background: active ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                  fontWeight: active ? 700 : 500




                }}
                onMouseOver={(e) => {if (!active) {e.currentTarget.style.background = 'var(--color-surface-hover)';}}}
                onMouseOut={(e) => {if (!active) {e.currentTarget.style.background = 'transparent';}}} className="flex items-center gap-[0.9rem] p-[0.75rem_1rem] rounded-[12px] text-[0.9rem] transition-[all_0.2s_ease] border-[1px_solid_transparent] relative">
                  
                      {active &&
                  <div className="absolute left-[-0.8rem] top-[15%] h-[70%] w-[4px] bg-[var(--color-primary)] rounded-[0_4px_4px_0] shadow-sm" />
                  }
                      <span style={{ color: active ? 'var(--color-primary)' : 'var(--color-text-muted)' }} className="shrink-0">
                        {item.icon}
                      </span>
                      <span>{adaptText(item.label)}</span>
                    </div>
                  </Link>);

          })}

          <div className="h-[1px] bg-[var(--color-border)] m-[0.75rem_0.5rem]" />

          {/* ── MÓDULOS POR CATEGORÍA ── */}
          {currentUser && (
            <div className="px-1.5 mb-2">
              <div className="relative mb-2.5">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                <input
                  type="text"
                  value={sidebarFilter}
                  onChange={(e) => setSidebarFilter(e.target.value)}
                  placeholder="Filtrar módulos o normas..."
                  aria-label="Filtrar módulos en menú lateral"
                  style={{ marginBottom: 0, paddingLeft: '2rem', paddingRight: sidebarFilter ? '2rem' : '0.75rem', paddingTop: '0.45rem', paddingBottom: '0.45rem', fontSize: '0.78rem' }}
                  className="w-full rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)]"
                />
                {sidebarFilter && (
                  <button
                    type="button"
                    onClick={() => setSidebarFilter('')}
                    aria-label="Limpiar filtro"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-0 cursor-pointer flex items-center justify-center"
                  >
                    <X size={13} weight="bold" />
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                {filteredCategories.length === 0 ? (
                  <div className="text-center py-3 px-2 rounded-xl border border-dashed border-[var(--color-border)] text-[0.74rem] text-[var(--color-text-muted)]">
                    Sin coincidencias para "{sidebarFilter.trim()}"
                  </div>
                ) : (
                  filteredCategories.map((cat) => {
                    const isExpanded = sidebarFilter.trim() ? true : Boolean(openCategories[cat.id]);

                    return (
                      <div key={cat.id} className="rounded-xl border border-[var(--color-border)] overflow-hidden bg-[var(--color-background)]/40">
                        <button
                          type="button"
                          onClick={() => toggleCategory(cat.id)}
                          aria-expanded={isExpanded}
                          style={{ marginBottom: 0, padding: '0.55rem 0.75rem' }}
                          className="w-full flex items-center justify-between text-left bg-transparent border-0 cursor-pointer text-[0.76rem] font-extrabold uppercase tracking-wider text-[var(--color-text)]"
                        >
                          <span className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.accent }} />
                            {cat.title}
                          </span>
                          <ChevronDown
                            size={15}
                            className={`transition-transform duration-200 text-[var(--color-text-muted)] ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </button>

                        {isExpanded && (
                          <div className="flex flex-col pb-1.5 px-1.5 gap-0.5">
                            {cat.items.map((mod) => {
                              const active = isActive(mod.to);
                              return (
                                <Link
                                  key={mod.to}
                                  to={mod.to}
                                  onClick={onClose}
                                  className={`no-underline flex items-center justify-between px-2.5 py-2 rounded-lg text-[0.8rem] transition-colors ${
                                    active
                                      ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 font-bold'
                                      : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)] font-medium'
                                  }`}
                                >
                                  <span className="truncate pr-2">{mod.label}</span>
                                  {mod.norm && (
                                    <span className="text-[0.65rem] font-bold px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] shrink-0">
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

          <div className="h-[1px] bg-[var(--color-border)] m-[0.75rem_0.5rem]" />

          <a href="mailto:asistente.hs.soporte@gmail.com?subject=Sugerencia - Asistente HYS" onClick={onClose} className="no-underline p-[0_0.5rem]">
            <div
              onMouseOver={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = '0 6px 16px rgba(59,130,246,0.15)';
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = 'none';
              }} 
              className="flex items-center gap-[0.9rem] p-[0.9rem_1rem] rounded-[12px] text-[var(--color-primary)] text-[0.88rem] font-[700] bg-[rgba(59,130,246,0.08)] border-[1px_solid_rgba(59,130,246,0.2)] transition-[all_0.2s_ease]"
            >
              <div className="w-[32px] h-[32px] rounded-[10px] bg-[var(--color-primary)] text-white flex items-center justify-center shrink-0">
                <ChatText size={18} weight="fill" />
              </div>
              <span>{t('nav.support')}</span>
            </div>
          </a>

          {/* PRO banner */}
          {!isPro &&
          <Link to="/subscribe" onClick={onClose} className="no-underline mb-[0.5rem] mt-[1rem]">
              <div
              onMouseOver={(e) => {
                e.currentTarget.style.background = 'linear-gradient(135deg, rgba(59, 130, 246, 0.15), rgba(139, 92, 246, 0.15))';
                e.currentTarget.style.borderColor = 'rgba(59, 130, 246, 0.3)';
                e.currentTarget.style.transform = 'translateY(-2px)';
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.background = 'linear-gradient(135deg, rgba(59, 130, 246, 0.1), rgba(139, 92, 246, 0.1))';
                e.currentTarget.style.borderColor = 'rgba(59, 130, 246, 0.2)';
                e.currentTarget.style.transform = 'translateY(0)';
              }} className="flex items-center gap-[0.9rem] p-[1rem] rounded-[16px] bg-[linear-gradient(135deg,_rgba(59,_130,_246,_0.1),_rgba(139,_92,_246,_0.1))] border-[1px_solid_rgba(59,_130,_246,_0.2)] cursor-pointer transition-[all_0.3s_ease] relative overflow-[hidden]">
              
                <div className="w-[32px] h-[32px] rounded-[10px] bg-[linear-gradient(135deg,_#f59e0b,_#fbbf24)] flex items-center justify-center shadow-sm shrink-0">
                  <Crown weight="fill" size={20} color="#ffffff" />
                </div>
                <div className="flex flex-col">
                  <span className="font-[800] text-[0.85rem] text-[var(--color-primary)] tracking-wider">{t('nav.activate_pro')}</span>
                  <span className="text-[0.7rem] text-[var(--color-text-muted)]">{t('nav.unlock_all')}</span>
                </div>
              </div>
            </Link>
          }

          <button
            onClick={() => {
              onClose();
              window.dispatchEvent(new CustomEvent('show-pwa-install'));
            }}
            className="w-full mb-3 p-3 rounded-2xl bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-500 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95"
          >
            <DeviceMobile weight="bold" size={18} />
            <span>{t('nav.install_pwa')}</span>
          </button>

          <AdBanner placement="sidebar" />

          {currentUser &&
          <div className="mt-[auto] pt-[2rem]">
            <button
              onClick={handleLogout}
              onMouseOver={(e) => {
                e.currentTarget.style.background = '#ef4444';
                e.currentTarget.style.color = '#ffffff';
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.background = 'rgba(239,68,68,0.08)';
                e.currentTarget.style.color = '#ef4444';
              }} 
              className="flex items-center justify-center gap-[0.7rem] p-[0.85rem_1rem] rounded-[12px] text-[#ef4444] bg-[rgba(239,68,68,0.08)] border-[1px_solid_rgba(239,68,68,0.2)] cursor-pointer w-[100%] font-[700] text-[0.95rem] transition-[all_0.25s_ease]"
            >
              <SignOut weight="bold" size={20} />
              <span>{t('nav.logout')}</span>
            </button>
          </div>
          }
        </nav>
      </div>
    </>);

}