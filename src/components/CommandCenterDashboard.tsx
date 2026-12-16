import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldAlert, ShieldCheck, AlertTriangle, Flame, Lightbulb, Zap,
  Speaker, FileText, HeartPulse, Clock, ArrowRight, Building2, CheckCircle2,
  Calendar, RefreshCw, ChevronRight, ChevronDown, ChevronUp, Filter
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useLanguage } from '../contexts/LanguageContext';

export interface ExpirationItem {
  id: string;
  category: 'extintores' | 'iluminacion' | 'ruido' | 'pat' | 'rgrl' | 'medico' | 'capa' | 'permiso';
  categoryLabel: string;
  title: string;
  subtitle: string;
  empresa: string;
  expirationDate: string;
  daysRemaining: number;
  status: 'expired' | 'warning' | 'ok';
  actionUrl: string;
  actionLabel: string;
}

export default function CommandCenterDashboard(): React.ReactElement {
  const navigate = useNavigate();
  const { activeCompany, isAllCompanies } = useCompany();
  const { t, countryNorms, adaptText } = useLanguage();
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'expired' | 'warning'>('all');
  const [isMobileExpanded, setIsMobileExpanded] = useState<boolean>(false);

  const allExpirations = useMemo(() => {
    const list: ExpirationItem[] = [];
    const now = new Date();
    const safeParse = (key: string) => {
      try {
        return JSON.parse(localStorage.getItem(key) || '[]');
      } catch {
        return [];
      }
    };

    // Filter by activeCompany helper
    const matchesCompany = (empName?: string) => {
      if (isAllCompanies || !activeCompany) return true;
      if (!empName) return true;
      return empName.toLowerCase().includes(activeCompany.name.toLowerCase()) ||
        activeCompany.name.toLowerCase().includes(empName.toLowerCase());
    };

    // 1. Extintores
    const extintores = safeParse('extintores_db');
    extintores.forEach((ext: any) => {
      const emp = ext.empresa || ext.cliente || '';
      if (!matchesCompany(emp)) return;

      const dateStr = ext.vencimientoCarga || ext.fechaVencimiento;
      if (dateStr) {
        const expDate = new Date(dateStr);
        const days = Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 3600 * 24));
        if (days <= 45) {
          list.push({
            id: `ext-${ext.id || ext.nroEquipo}`,
            category: 'extintores',
            categoryLabel: 'Matafuegos / Extintores',
            title: `Extintor Nº ${ext.nroEquipo || ext.identificacion || 'S/N'} (${ext.tipo || 'ABC'})`,
            subtitle: `Ubicación: ${ext.ubicacion || ext.sector || 'Planta'}`,
            empresa: emp || 'General',
            expirationDate: dateStr,
            daysRemaining: days,
            status: days < 0 ? 'expired' : 'warning',
            actionUrl: '/extintores',
            actionLabel: 'Ver Extintores'
          });
        }
      }
    });

    // 2. Protocolos de Puesta a Tierra (Res. 900/15) — Vencimiento anual
    const patList = safeParse('grounding_protocols_db');
    patList.forEach((pat: any) => {
      const emp = pat.razonSocial || pat.empresa || '';
      if (!matchesCompany(emp)) return;

      const dateStr = pat.fechaVencimiento || (() => {
        if (!pat.fechaMedicion) return null;
        const d = new Date(pat.fechaMedicion);
        d.setFullYear(d.getFullYear() + 1);
        return d.toISOString().split('T')[0];
      })();

      if (dateStr) {
        const expDate = new Date(dateStr);
        const days = Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 3600 * 24));
        if (days <= 45) {
          list.push({
            id: `pat-${pat.id}`,
            category: 'pat',
            categoryLabel: 'Puesta a Tierra (Res. 900/15)',
            title: `Protocolo PAT: ${emp || 'Establecimiento'}`,
            subtitle: `${pat.establecimiento || pat.direccion || 'Medición anual'}`,
            empresa: emp || 'General',
            expirationDate: dateStr,
            daysRemaining: days,
            status: days < 0 ? 'expired' : 'warning',
            actionUrl: '/grounding',
            actionLabel: 'Renovar Medición'
          });
        }
      }
    });

    // 3. Protocolos de Iluminación (Res. 84/12) — Vencimiento anual
    const lightingList = safeParse('lighting_history');
    lightingList.forEach((luz: any) => {
      const emp = luz.empresa || luz.company || '';
      if (!matchesCompany(emp)) return;

      const baseDate = luz.fechaMedicion || luz.date || luz.createdAt;
      if (baseDate) {
        const expDate = new Date(baseDate);
        expDate.setFullYear(expDate.getFullYear() + 1);
        const dateStr = expDate.toISOString().split('T')[0];
        const days = Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 3600 * 24));
        if (days <= 45) {
          list.push({
            id: `luz-${luz.id}`,
            category: 'iluminacion',
            categoryLabel: 'Iluminación (Res. 84/12)',
            title: `Protocolo Luxometría: ${luz.establecimiento || emp || 'Planta'}`,
            subtitle: `Puntos ensayados: ${luz.puntos?.length || luz.measurements?.length || 1}`,
            empresa: emp || 'General',
            expirationDate: dateStr,
            daysRemaining: days,
            status: days < 0 ? 'expired' : 'warning',
            actionUrl: '/lighting',
            actionLabel: 'Nueva Medición'
          });
        }
      }
    });

    // 4. Protocolos de Ruido (Res. 85/12) — Vencimiento anual
    const noiseList = safeParse('noise_history') || safeParse('noise_protocols_db');
    noiseList.forEach((ruido: any) => {
      const emp = ruido.empresa || ruido.razonSocial || '';
      if (!matchesCompany(emp)) return;

      const baseDate = ruido.fechaMedicion || ruido.date || ruido.createdAt;
      if (baseDate) {
        const expDate = new Date(baseDate);
        expDate.setFullYear(expDate.getFullYear() + 1);
        const dateStr = expDate.toISOString().split('T')[0];
        const days = Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 3600 * 24));
        if (days <= 45) {
          list.push({
            id: `ruido-${ruido.id}`,
            category: 'ruido',
            categoryLabel: 'Ruido Laboral (Res. 85/12)',
            title: `Protocolo Acústico: ${emp || 'Sector'}`,
            subtitle: `Evaluación de NSCE / Dosis`,
            empresa: emp || 'General',
            expirationDate: dateStr,
            daysRemaining: days,
            status: days < 0 ? 'expired' : 'warning',
            actionUrl: '/noise-assessment',
            actionLabel: 'Actualizar Ruido'
          });
        }
      }
    });

    // 5. Aptitudes Médicas (Periódicos / Apto Calor Res. 30/23)
    const medicalList = safeParse('medical_aptitudes_db');
    medicalList.forEach((med: any) => {
      const emp = med.empresa || '';
      if (!matchesCompany(emp)) return;

      if (med.expirationDate) {
        const expDate = new Date(med.expirationDate);
        const days = Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 3600 * 24));
        if (days <= 45) {
          list.push({
            id: `med-${med.id}`,
            category: 'medico',
            categoryLabel: 'Salud Ocupacional',
            title: `Examen Periódico: ${med.workerName || 'Trabajador'}`,
            subtitle: `DNI: ${med.workerDni || '-'} | Puesto: ${med.jobPosition || '-'}`,
            empresa: emp || 'General',
            expirationDate: med.expirationDate,
            daysRemaining: days,
            status: days < 0 ? 'expired' : 'warning',
            actionUrl: '/medical',
            actionLabel: 'Ver Legajo'
          });
        }
      }
    });

    // 6. Acciones Correctivas CAPA
    const capas = safeParse('capas_db');
    capas.forEach((capa: any) => {
      const emp = capa.empresa || '';
      if (!matchesCompany(emp)) return;

      if (capa.targetDate && capa.status !== 'completed') {
        const expDate = new Date(capa.targetDate);
        const days = Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 3600 * 24));
        if (days <= 30) {
          list.push({
            id: `capa-${capa.id}`,
            category: 'capa',
            categoryLabel: 'Plan CAPA',
            title: `Medida de Adecuación: ${capa.title || 'Desvío pendiente'}`,
            subtitle: `Responsable: ${capa.responsible || 'Asignado'}`,
            empresa: emp || 'General',
            expirationDate: capa.targetDate,
            daysRemaining: days,
            status: days < 0 ? 'expired' : 'warning',
            actionUrl: '/capa',
            actionLabel: 'Gestionar CAPA'
          });
        }
      }
    });

    // Sort by urgency: most expired first
    return list.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [activeCompany, isAllCompanies]);

  const expiredCount = allExpirations.filter(e => e.daysRemaining < 0).length;
  const warningCount = allExpirations.filter(e => e.daysRemaining >= 0).length;

  const filteredItems = useMemo(() => {
    if (selectedFilter === 'expired') return allExpirations.filter(e => e.daysRemaining < 0);
    if (selectedFilter === 'warning') return allExpirations.filter(e => e.daysRemaining >= 0);
    return allExpirations;
  }, [allExpirations, selectedFilter]);

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'extintores': return <Flame size={16} className="text-orange-500" />;
      case 'iluminacion': return <Lightbulb size={16} className="text-yellow-500" />;
      case 'ruido': return <Speaker size={16} className="text-blue-500" />;
      case 'pat': return <Zap size={16} className="text-amber-500" />;
      case 'medico': return <HeartPulse size={16} className="text-emerald-500" />;
      case 'capa': return <AlertTriangle size={16} className="text-rose-500" />;
      default: return <FileText size={16} className="text-slate-500" />;
    }
  };

  const currentMonthIdx = new Date().getMonth();
  const monthsShort = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const monthlyCounts = useMemo(() => {
    const counts = Array.from({ length: 12 }, () => ({ expired: 0, upcoming: 0 }));
    allExpirations.forEach((item) => {
      const parsed = new Date(item.expirationDate);
      const monthIdx = !isNaN(parsed.getTime()) ? parsed.getMonth() : currentMonthIdx;
      if (item.daysRemaining < 0) counts[monthIdx].expired += 1;
      else counts[monthIdx].upcoming += 1;
    });
    return counts;
  }, [allExpirations, currentMonthIdx]);

  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 sm:p-6 relative overflow-hidden mb-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap pb-4 border-b border-[var(--color-border)] relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-center text-[#F59E0B] shrink-0">
            <ShieldAlert size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-extrabold text-[var(--color-text)] m-0 tracking-tight">
                {t('cmd.title')}
              </h2>
              <span className="font-mono px-2 py-0.5 rounded text-[11px] font-bold bg-[var(--color-background)] text-[var(--color-text-muted)] border border-[var(--color-border)] uppercase">
                {countryNorms.name} · {countryNorms.general}
              </span>
              {activeCompany && (
                <span className="font-mono px-2 py-0.5 rounded text-[11px] font-bold bg-[#F59E0B]/10 text-[#D97706] dark:text-[#F59E0B] border border-[#F59E0B]/30 flex items-center gap-1">
                  <Building2 size={12} /> {activeCompany.name}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--color-text-muted)] m-0 mt-0.5">
              {t('cmd.subtitle')} ({countryNorms.lighting}, {countryNorms.noise}, {countryNorms.grounding})
            </p>
          </div>
        </div>

        {/* Global Traffic Light Badges */}
        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto mt-2 sm:mt-0">
          <button
            type="button"
            onClick={() => setSelectedFilter(selectedFilter === 'expired' ? 'all' : 'expired')}
            className={`px-3 py-1.5 rounded-md border font-mono text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              expiredCount > 0
                ? selectedFilter === 'expired'
                  ? 'bg-[#DC2626] text-white border-[#DC2626]'
                  : 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30 hover:border-[#DC2626]'
                : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-[#DC2626]" />
            {expiredCount} {t('cmd.expired')}
          </button>

          <button
            type="button"
            onClick={() => setSelectedFilter(selectedFilter === 'warning' ? 'all' : 'warning')}
            className={`px-3 py-1.5 rounded-md border font-mono text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              warningCount > 0
                ? selectedFilter === 'warning'
                  ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                  : 'bg-[#F59E0B]/10 text-[#D97706] dark:text-[#F59E0B] border-[#F59E0B]/30 hover:border-[#F59E0B]'
                : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
            {warningCount} {t('cmd.upcoming')}
          </button>

          <button
            type="button"
            onClick={() => setSelectedFilter('all')}
            style={selectedFilter === 'all' ? { background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' } : undefined}
            className={`px-3 py-1.5 rounded-md border font-mono text-xs font-bold transition-colors cursor-pointer ${
              selectedFilter === 'all'
                ? ''
                : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'
            }`}
          >
            {t('cmd.all')} ({allExpirations.length})
          </button>
        </div>
      </div>

      {/* Línea de Tiempo Anual de Cumplimiento SRT (12 meses) */}
      <div className="mt-4 p-3.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] relative z-10">
        <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-1.5">
            <Calendar size={13} className="text-[#F59E0B]" /> Cronograma Anual SRT ({new Date().getFullYear()})
          </span>
          <button
            type="button"
            onClick={() => navigate('/calendar')}
            className="font-mono text-[11px] font-bold text-[#D97706] dark:text-[#F59E0B] hover:underline bg-transparent border-0 p-0 cursor-pointer flex items-center gap-1"
          >
            Abrir Calendario <ArrowRight size={12} />
          </button>
        </div>
        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
          {monthsShort.map((m, idx) => {
            const c = monthlyCounts[idx];
            const isNow = idx === currentMonthIdx;
            const hasExpired = c.expired > 0;
            const hasUpcoming = c.upcoming > 0;
            return (
              <div
                key={m}
                title={`${m}: ${c.expired} vencidos, ${c.upcoming} por vencer`}
                className={`rounded-md px-1.5 py-1.5 text-center border transition-colors ${
                  isNow
                    ? 'border-[#F59E0B] bg-[#F59E0B]/10'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)]'
                }`}
              >
                <div className={`font-mono text-[10px] font-bold uppercase ${isNow ? 'text-[#D97706] dark:text-[#F59E0B]' : 'text-[var(--color-text-muted)]'}`}>
                  {m}
                </div>
                <div className="mt-1 flex items-center justify-center gap-1 min-h-[14px]">
                  {hasExpired && (
                    <span className="font-mono px-1 rounded text-[9px] font-bold bg-[#DC2626] text-white">{c.expired}</span>
                  )}
                  {hasUpcoming && (
                    <span className="font-mono px-1 rounded text-[9px] font-bold bg-[#F59E0B] text-[#0B0D10]">{c.upcoming}</span>
                  )}
                  {!hasExpired && !hasUpcoming && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Botón desplegable en celular para ver las tarjetas de vencimientos */}
      <div className="sm:hidden mt-3 relative z-10">
        <button
          type="button"
          onClick={() => setIsMobileExpanded((prev) => !prev)}
          className="w-full py-2 px-3 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] font-mono font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <span>
            {isMobileExpanded
              ? 'Ocultar detalle de vencimientos'
              : `Ver detalle de vencimientos (${filteredItems.length})`}
          </span>
          {isMobileExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>

      {/* Grid of Expiration Cards */}
      <div className={`mt-4 relative z-10 ${!isMobileExpanded ? 'hidden sm:block' : 'block'}`}>
        {filteredItems.length === 0 ? (
          <div className="p-6 text-center bg-[var(--color-background)] rounded-lg border border-[var(--color-border)] flex flex-col items-center justify-center">
            <div className="w-11 h-11 rounded-md bg-[#16A34A]/10 border border-[#16A34A]/30 text-[#16A34A] flex items-center justify-center mb-2">
              <ShieldCheck size={22} />
            </div>
            <h4 className="text-sm font-extrabold text-[var(--color-text)] m-0">{t('cmd.all_good_title')}</h4>
            <p className="text-xs text-[var(--color-text-muted)] mt-1 max-w-md m-0">
              {t('cmd.all_good_sub')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredItems.map(item => {
              const isExpired = item.daysRemaining < 0;
              return (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-lg border transition-colors flex flex-col justify-between bg-[var(--color-background)] ${
                    isExpired
                      ? 'border-[#DC2626]/50 hover:border-[#DC2626]'
                      : 'border-[var(--color-border)] hover:border-[#F59E0B]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1.5">
                        {getCategoryIcon(item.category)}
                        {adaptText(item.categoryLabel)}
                      </span>
                      <span
                        className={`font-mono px-2 py-0.5 text-[10px] font-bold rounded ${
                          isExpired
                            ? 'bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30'
                            : 'bg-[#F59E0B]/10 text-[#D97706] dark:text-[#F59E0B] border border-[#F59E0B]/30'
                        }`}
                      >
                        {isExpired
                          ? `Venció hace ${Math.abs(item.daysRemaining)} d`
                          : `Vence en ${item.daysRemaining} d`}
                      </span>
                    </div>

                    <h4 className="text-xs sm:text-sm font-extrabold text-[var(--color-text)] m-0 line-clamp-1">
                      {item.title}
                    </h4>
                    <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5 m-0 line-clamp-1">
                      {item.subtitle}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-[var(--color-border)] flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-medium text-[var(--color-text-muted)] flex items-center gap-1">
                      <Calendar size={11} /> {item.expirationDate}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate(item.actionUrl)}
                      className="px-2.5 py-1 rounded bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer border border-[var(--color-border)]"
                    >
                      {item.actionLabel}
                      <ArrowRight size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
