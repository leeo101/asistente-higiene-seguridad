import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Crown,
  ShieldCheck,
  Users,
  Search,
  RefreshCw,
  Clock,
  Calendar,
  LogIn,
  CheckCircle2,
  XCircle,
  Sparkles,
  ArrowLeft,
  Mail,
  UserCheck,
  UserX,
  Zap,
  TrendingUp,
  AlertTriangle
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePaywall } from '../hooks/usePaywall';
import { apiFetch } from '../services/apiClient';
import toast from 'react-hot-toast';
import ModuleHeader from '../components/ModuleHeader';

interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  isPro: boolean;
  isAdminUser: boolean;
  daysRemaining: number;
  expiryDate: string | null;
  provider: string;
  lastSignIn: string | null;
  createdAt: string | null;
}

interface Stats {
  total: number;
  proCount: number;
  freeCount: number;
  activeThisWeek: number;
}

export default function AdminUsers(): React.ReactElement {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { isAdmin } = usePaywall();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState<Stats>({ total: 0, proCount: 0, freeCount: 0, activeThisWeek: 0 });
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState<'all' | 'pro' | 'free'>('all');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Redirigir si no es administrador (validado por Custom Claim JWT isAdmin)
  useEffect(() => {
    if (!currentUser) return;
    if (!isAdmin) {
      toast.error('Acceso exclusivo para administradores');
      navigate('/');
    }
  }, [currentUser, isAdmin, navigate]);

  const fetchUsers = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      if (!currentUser) return;
      const res = await apiFetch('/api/admin/users');

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Error ${res.status}`);
      }

      const data = await res.json();
      setUsers(data.users || []);
      setStats(data.stats || { total: 0, proCount: 0, freeCount: 0, activeThisWeek: 0 });
    } catch (err: any) {
      console.error('Error fetching admin users:', err);
      toast.error(err.message || 'Error al cargar usuarios');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchUsers();
    }
  }, [currentUser]);

  const handleGrantPro = async (targetUid: string, email: string, days = 30) => {
    setActionLoading(targetUid);
    try {
      const res = await apiFetch('/api/admin/users', {
        method: 'POST',
        body: {
          targetUid,
          action: 'grant_pro',
          days
        }
      });

      if (!res.ok) throw new Error('No se pudo activar PRO');
      toast.success(`¡Acceso PRO activado por ${days} días para ${email}!`);
      await fetchUsers(true);
    } catch (e: any) {
      toast.error(e.message || 'Error al otorgar PRO');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevokePro = async (targetUid: string, email: string) => {
    if (!window.confirm(`¿Quitar suscripción PRO a ${email}?`)) return;

    setActionLoading(targetUid);
    try {
      const res = await apiFetch('/api/admin/users', {
        method: 'POST',
        body: {
          targetUid,
          action: 'revoke_pro'
        }
      });

      if (!res.ok) throw new Error('No se pudo revocar PRO');
      toast.success(`Acceso PRO revocado para ${email}`);
      await fetchUsers(true);
    } catch (e: any) {
      toast.error(e.message || 'Error al revocar PRO');
    } finally {
      setActionLoading(null);
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const matchesSearch =
        u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        u.displayName.toLowerCase().includes(searchTerm.toLowerCase());
      if (!matchesSearch) return false;
      if (filter === 'pro') return u.isPro;
      if (filter === 'free') return !u.isPro;
      return true;
    });
  }, [users, searchTerm, filter]);

  const formatDate = (isoString: string | null) => {
    if (!isoString) return 'Nunca';
    const date = new Date(isoString);
    return date.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatRelative = (isoString: string | null) => {
    if (!isoString) return 'Nunca';
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffHours < 1) return 'Hace instantes';
    if (diffHours < 24) return `Hace ${diffHours}h`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Ayer';
    if (diffDays < 30) return `Hace ${diffDays} días`;
    return `Hace ${Math.floor(diffDays / 30)} meses`;
  };

  return (
    <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
      <ModuleHeader
        title="Panel de Suscriptores & Actividad"
        subtitle="Control exclusivo de usuarios registrados, estado PRO y accesos en vivo"
        onBack={() => navigate('/')}
        action={
          <button
            onClick={() => fetchUsers(true)}
            disabled={loading || refreshing}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-black uppercase tracking-wider cursor-pointer border-none transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Actualizando...' : 'Refrescar'}</span>
          </button>
        }
      />

      <div>
        {/* Métricas / KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Registrados</span>
              <Users size={16} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-mono font-black text-[var(--color-text)]">{stats.total}</div>
            <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Cuentas en Firebase Auth</div>
          </div>

          <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[#16A34A]/30">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#16A34A]">Usuarios PRO</span>
              <Crown size={16} className="text-[#16A34A]" />
            </div>
            <div className="text-2xl font-mono font-black text-[#16A34A]">{stats.proCount}</div>
            <div className="text-[11px] font-mono text-[var(--color-text-muted)] mt-0.5">
              {stats.total > 0 ? `${Math.round((stats.proCount / stats.total) * 100)}% conversión` : 'Activos'}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Gratuitos</span>
              <Users size={16} className="text-[var(--color-text-muted)]" />
            </div>
            <div className="text-2xl font-mono font-black text-[var(--color-text)]">{stats.freeCount}</div>
            <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Objetivos para ofertas</div>
          </div>

          <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[#F59E0B]/30">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#F59E0B]">Activos 7 Días</span>
              <TrendingUp size={16} className="text-[#F59E0B]" />
            </div>
            <div className="text-2xl font-mono font-black text-[#F59E0B]">{stats.activeThisWeek}</div>
            <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Ingresaron esta semana</div>
          </div>
        </div>

        {/* Barra de Filtros y Búsqueda */}
        <div className="flex flex-col sm:flex-row gap-3 mb-5 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="text"
              placeholder="Buscar por correo o nombre..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-10 pl-10 pr-4 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-sm text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] self-start sm:self-auto">
            <button
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer border-none transition-colors ${
                filter === 'all'
                  ? 'bg-[#F59E0B] text-[#0B0D10]'
                  : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              Todos ({users.length})
            </button>
            <button
              onClick={() => setFilter('pro')}
              className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer border-none transition-colors ${
                filter === 'pro'
                  ? 'bg-[#16A34A] text-white'
                  : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              PRO ({stats.proCount})
            </button>
            <button
              onClick={() => setFilter('free')}
              className={`px-3 py-1.5 rounded text-xs font-bold cursor-pointer border-none transition-colors ${
                filter === 'free'
                  ? 'bg-[#0B0D10] text-white'
                  : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              Gratis ({stats.freeCount})
            </button>
          </div>
        </div>

        {/* Vista Móvil / Desktop */}
        {loading ? (
          <div className="p-12 text-center rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
            <RefreshCw size={28} className="animate-spin mx-auto text-[#F59E0B] mb-3" />
            <div className="font-bold text-sm">Cargando base de datos de usuarios...</div>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-12 text-center rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
            <Users size={32} className="mx-auto text-[var(--color-text-muted)] opacity-50 mb-3" />
            <div className="font-bold text-sm">No se encontraron usuarios</div>
            <div className="text-xs text-[var(--color-text-muted)] mt-1">Probá con otro término de búsqueda.</div>
          </div>
        ) : (
          <>
            {/* CARDS PARA PANTALLAS MÓVILES (sm:hidden) */}
            <div className="grid grid-cols-1 gap-3 sm:hidden">
              {filteredUsers.map((u) => {
                const isLoadingThis = actionLoading === u.uid;
                return (
                  <div
                    key={u.uid}
                    className={`p-4 rounded-lg bg-[var(--color-surface)] border transition-colors ${
                      u.isPro ? 'border-[#16A34A]/40' : 'border-[var(--color-border)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{u.displayName}</div>
                        <div className="text-xs font-mono text-[var(--color-text-muted)] truncate flex items-center gap-1 mt-0.5">
                          <Mail size={12} />
                          <span>{u.email}</span>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase tracking-wider shrink-0 flex items-center gap-1 border ${
                          u.isPro
                            ? 'bg-[#16A34A]/15 text-[#16A34A] border-[#16A34A]/30'
                            : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                        }`}
                      >
                        {u.isPro ? <Crown size={11} /> : null}
                        {u.isAdminUser ? 'Admin' : u.isPro ? 'PRO' : 'Gratis'}
                      </span>
                    </div>

                    <div className="bg-[var(--color-background)] p-2.5 rounded-md border border-[var(--color-border)] text-xs flex flex-col gap-1.5 mb-3">
                      <div className="flex justify-between items-center">
                        <span className="text-[var(--color-text-muted)]">Días Restantes:</span>
                        <span className="font-mono font-bold">
                          {u.isPro ? (
                            u.daysRemaining >= 3000 ? (
                              <span className="text-[#F59E0B]">Vitalicio</span>
                            ) : (
                              <span className={u.daysRemaining <= 5 ? 'text-[#D97706]' : 'text-[#16A34A]'}>
                                {u.daysRemaining} días
                              </span>
                            )
                          ) : (
                            <span className="text-[var(--color-text-muted)]">Sin plan</span>
                          )}
                        </span>
                      </div>

                      {u.isPro && u.expiryDate && u.daysRemaining < 3000 && (
                        <div className="flex justify-between items-center text-[11px] font-mono">
                          <span className="text-[var(--color-text-muted)]">Vencimiento:</span>
                          <span>{new Date(u.expiryDate).toLocaleDateString('es-AR')}</span>
                        </div>
                      )}

                      <div className="flex justify-between items-center text-[11px]">
                        <span className="text-[var(--color-text-muted)]">Último ingreso:</span>
                        <span className="font-mono text-[#F59E0B]" title={formatDate(u.lastSignIn)}>
                          {formatRelative(u.lastSignIn)}
                        </span>
                      </div>
                    </div>

                    {!u.isAdminUser && (
                      <div className="flex items-center gap-2 pt-2 border-t border-[var(--color-border)]">
                        {u.isPro ? (
                          <button
                            onClick={() => handleRevokePro(u.uid, u.email)}
                            disabled={isLoadingThis}
                            className="flex-1 py-1.5 px-3 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <UserX size={13} />
                            <span>Quitar PRO</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => handleGrantPro(u.uid, u.email, 30)}
                            disabled={isLoadingThis}
                            className="flex-1 py-1.5 px-3 rounded-md bg-[#16A34A]/10 hover:bg-[#16A34A]/20 text-[#16A34A] border border-[#16A34A]/30 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Zap size={13} />
                            <span>Dar 30 Días PRO</span>
                          </button>
                        )}
                        <button
                          onClick={() => handleGrantPro(u.uid, u.email, 365)}
                          disabled={isLoadingThis}
                          className="py-1.5 px-3 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-black cursor-pointer"
                          title="Dar 1 Año Completo"
                        >
                          +1 Año
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* TABLA COMPLETA PARA DESKTOP Y TABLET (hidden sm:block) */}
            <div className="hidden sm:block rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[rgba(255,255,255,0.02)] text-xs uppercase tracking-wider text-[var(--color-text-muted)]">
                      <th className="py-3.5 px-4 font-bold">Usuario / Correo</th>
                      <th className="py-3.5 px-4 font-bold">Estado PRO</th>
                      <th className="py-3.5 px-4 font-bold">Días Restantes</th>
                      <th className="py-3.5 px-4 font-bold">Último Ingreso</th>
                      <th className="py-3.5 px-4 font-bold">Fecha Registro</th>
                      <th className="py-3.5 px-4 font-bold text-right">Acciones Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {filteredUsers.map((u) => {
                      const isLoadingThis = actionLoading === u.uid;
                      return (
                        <tr
                          key={u.uid}
                          className={`hover:bg-[rgba(255,255,255,0.02)] transition-colors ${
                            u.isPro ? 'bg-emerald-500/[0.02]' : ''
                          }`}
                        >
                          {/* Usuario */}
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-[var(--color-text)] flex items-center gap-1.5">
                              {u.displayName}
                              {u.isAdminUser && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-extrabold uppercase">
                                  Tú (Admin)
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[var(--color-text-muted)] flex items-center gap-1 mt-0.5 font-mono">
                              <Mail size={12} />
                              {u.email}
                            </div>
                          </td>

                          {/* Estado */}
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider ${
                                u.isPro
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-gray-500/10 text-[var(--color-text-muted)] border border-gray-500/20'
                              }`}
                            >
                              {u.isPro ? <Crown size={13} /> : null}
                              {u.isAdminUser ? 'Admin' : u.isPro ? 'PRO Activo' : 'Gratis'}
                            </span>
                          </td>

                          {/* Días restantes */}
                          <td className="py-3.5 px-4">
                            {u.isPro ? (
                              u.daysRemaining >= 3000 ? (
                                <span className="text-purple-400 font-extrabold text-xs">Vitalicio / Admin</span>
                              ) : (
                                <div>
                                  <span
                                    className={`font-black text-sm ${
                                      u.daysRemaining <= 7 ? 'text-amber-400' : 'text-emerald-400'
                                    }`}
                                  >
                                    {u.daysRemaining} días
                                  </span>
                                  {u.expiryDate && (
                                    <div className="text-[11px] text-[var(--color-text-muted)]">
                                      Vence: {new Date(u.expiryDate).toLocaleDateString('es-AR')}
                                    </div>
                                  )}
                                </div>
                              )
                            ) : (
                              <span className="text-xs text-[var(--color-text-muted)]">—</span>
                            )}
                          </td>

                          {/* Último Ingreso */}
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-xs text-blue-400" title={formatDate(u.lastSignIn)}>
                              {formatRelative(u.lastSignIn)}
                            </div>
                            <div className="text-[11px] text-[var(--color-text-muted)]">{formatDate(u.lastSignIn)}</div>
                          </td>

                          {/* Fecha Registro */}
                          <td className="py-3.5 px-4 text-xs text-[var(--color-text-muted)]">
                            {u.createdAt ? new Date(u.createdAt).toLocaleDateString('es-AR') : '—'}
                          </td>

                          {/* Acciones */}
                          <td className="py-3.5 px-4 text-right">
                            {u.isAdminUser ? (
                              <span className="text-xs text-[var(--color-text-muted)] italic">Protegido</span>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5">
                                {u.isPro ? (
                                  <button
                                    onClick={() => handleRevokePro(u.uid, u.email)}
                                    disabled={isLoadingThis}
                                    className="px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                                    title="Quitar membresía PRO"
                                  >
                                    Quitar PRO
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleGrantPro(u.uid, u.email, 30)}
                                    disabled={isLoadingThis}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-bold transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1"
                                    title="Activar 30 días gratis"
                                  >
                                    <Zap size={12} />
                                    Dar 30 Días
                                  </button>
                                )}

                                <button
                                  onClick={() => handleGrantPro(u.uid, u.email, 365)}
                                  disabled={isLoadingThis}
                                  className="px-2 py-1.5 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/30 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                                  title="Dar 1 Año PRO"
                                >
                                  +1 Año
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

      </div>
    </div>
  );
}
