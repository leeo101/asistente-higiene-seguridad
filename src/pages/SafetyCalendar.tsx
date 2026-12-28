import React, { useState, useEffect, useMemo } from 'react';
import { safeJsonParse } from '../utils/storageHelper';
import { getLocalTodayIso } from '../utils/dateHelper';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar as CalendarIcon,
  Bell,
  Trash2,
  Clock,
  CheckCircle2,
  CalendarDays,
  Award,
  Construction,
  Scale,
  X,
  BellDot,
  AlertTriangle,
  List,
  CalendarPlus,
  Filter,
  Info,
  Search,
  Pencil,
  FileSpreadsheet
} from 'lucide-react';
import {
  initializeSchedules,
  scheduleReminder,
  cancelReminder
} from '../services/notificationService';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useSync } from '../contexts/SyncContext';
import AnimatedPage from '../components/AnimatedPage';
import ModuleHeader from '../components/ModuleHeader';
import { toast } from 'react-hot-toast';

const MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre'
];
const DAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DAYS_MIN = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  type: 'Inspection' | 'Training' | 'Legal' | 'SystemAuto' | 'Commemorative' | 'Other';
  description?: string;
  isAuto?: boolean;
  modulePath?: string;
}

const EVENT_TYPES: Record<
  string,
  { color: string; bg: string; border: string; label: string; icon: React.ReactNode }
> = {
  Inspection: {
    color: '#2563eb',
    bg: 'rgba(37, 99, 235, 0.14)',
    border: 'rgba(37, 99, 235, 0.35)',
    label: 'Inspección',
    icon: <Construction size={14} />
  },
  Training: {
    color: '#059669',
    bg: 'rgba(5, 150, 105, 0.14)',
    border: 'rgba(5, 150, 105, 0.35)',
    label: 'Capacitación',
    icon: <Award size={14} />
  },
  Legal: {
    color: '#dc2626',
    bg: 'rgba(220, 38, 38, 0.14)',
    border: 'rgba(220, 38, 38, 0.35)',
    label: 'Vencimiento Legal',
    icon: <Scale size={14} />
  },
  SystemAuto: {
    color: '#d97706',
    bg: 'rgba(217, 119, 6, 0.14)',
    border: 'rgba(217, 119, 6, 0.35)',
    label: 'Vencimiento Automático',
    icon: <BellDot size={14} />
  },
  Commemorative: {
    color: '#7c3aed',
    bg: 'rgba(124, 58, 237, 0.14)',
    border: 'rgba(124, 58, 237, 0.35)',
    label: 'Efeméride HYS',
    icon: <CalendarDays size={14} />
  },
  Other: {
    color: '#475569',
    bg: 'rgba(71, 85, 105, 0.14)',
    border: 'rgba(71, 85, 105, 0.35)',
    label: 'Otro',
    icon: <CalendarIcon size={14} />
  }
};

function getCountryEvents(country: string, year: number): CalendarEvent[] {
  const base: CalendarEvent[] = [
    {
      id: `comm-oit-${year}`,
      title: 'Día Mundial de la Seguridad y Salud en el Trabajo',
      date: `${year}-04-28`,
      time: '09:00',
      type: 'Commemorative',
      description: 'Efeméride oficial OIT — Prevención de accidentes y enfermedades profesionales'
    }
  ];

  const extra: Record<string, CalendarEvent[]> = {
    argentina: [
      {
        id: `comm-arg-${year}`,
        title: 'Día de la Higiene y Seguridad en el Trabajo (Argentina)',
        date: `${year}-04-21`,
        time: '09:00',
        type: 'Commemorative',
        description: 'Sanción de la Ley Nacional N° 19.587'
      },
      {
        id: `leg-rgrl-${year}`,
        title: 'Renovación Anual R.G.R.L. (Relevamiento Gral. de Riesgos Laborales)',
        date: `${year}-03-31`,
        time: '10:00',
        type: 'Legal',
        description: 'Resolución SRT N° 463/09 — Presentación ante A.R.T.'
      },
      {
        id: `leg-rar-${year}`,
        title: 'Presentación Anual R.A.R. y Nómina de Expuestos (ESOP)',
        date: `${year}-04-15`,
        time: '10:00',
        type: 'Legal',
        description: 'Resolución SRT N° 37/10 y Res. SRT N° 81/19'
      }
    ],
    chile: [
      {
        id: `comm-chl-${year}`,
        title: 'Día del Experto en Prevención de Riesgos',
        date: `${year}-03-07`,
        time: '09:00',
        type: 'Commemorative',
        description: 'Reconocimiento Nacional de Prevención de Riesgos'
      }
    ]
  };
  return [...base, ...(extra[country] || [])];
}

// Sincronización automática con los demás módulos de la plataforma
function loadAutoSyncEvents(): CalendarEvent[] {
  const auto: CalendarEvent[] = [];

  try {
    // 1. Extintores
    const rawExt = safeJsonParse<any[]>(localStorage.getItem('extinguishers_inventory'), []);
    const extintores = Array.isArray(rawExt) ? rawExt : [];
    extintores.forEach((ex: any) => {
      const num = ex.numero || ex.number || ex.id || '?';
      const loc = ex.ubicacion || ex.location || 'Sector General';
      const recDate = ex.nextRecharge || ex.vencimientoRecarga;
      if (recDate) {
        auto.push({
          id: `ext-rcg-${ex.id || num}`,
          title: `Vto. Recarga Extintor #${num}`,
          date: String(recDate).slice(0, 10),
          time: '09:00',
          type: 'SystemAuto',
          description: `Ubicación: ${loc} • Agente: ${ex.tipo || ex.agente || 'ABC'}`,
          isAuto: true,
          modulePath: '/extintores'
        });
      }
      const phDate = ex.nextHydraulic || ex.vencimientoPH;
      if (phDate) {
        auto.push({
          id: `ext-ph-${ex.id || num}`,
          title: `Prueba Hidráulica Extintor #${num}`,
          date: String(phDate).slice(0, 10),
          time: '09:00',
          type: 'SystemAuto',
          description: `Ubicación: ${loc}`,
          isAuto: true,
          modulePath: '/extintores'
        });
      }
    });

    // 2. Capacitaciones (unifica training_history y training_sessions_db)
    const rawTrHistory = safeJsonParse<any[]>(localStorage.getItem('training_history'), []);
    const rawTrSessions = safeJsonParse<any[]>(localStorage.getItem('training_sessions_db'), []);
    const trainings = [
      ...(Array.isArray(rawTrHistory) ? rawTrHistory : []),
      ...(Array.isArray(rawTrSessions) ? rawTrSessions : [])
    ];
    const seenTrainIds = new Set<string>();
    trainings.forEach((tr: any, idx: number) => {
      const tDate = tr.date || tr.fecha;
      const tId = String(tr.id || `${tDate}-${tr.tema || tr.topic || idx}`);
      if (tDate && !seenTrainIds.has(tId)) {
        seenTrainIds.add(tId);
        auto.push({
          id: `train-${tId}`,
          title: `Capacitación: ${tr.tema || tr.topic || tr.title || 'Seguridad'}`,
          date: String(tDate).slice(0, 10),
          time: tr.hora || tr.time || '10:00',
          type: 'Training',
          description: `Lugar: ${tr.lugar || tr.ubicacion || tr.location || '-'} | Instructor: ${tr.expositor || tr.instructor || tr.trainer || '-'}`,
          isAuto: true,
          modulePath: '/training-management'
        });
      }
    });

    // 3. Simulacros
    const drills = safeJsonParse<any[]>(localStorage.getItem('drills_history'), []);
    drills.forEach((dr: any) => {
      const dDate = dr.date || dr.fecha;
      if (dDate) {
        auto.push({
          id: `drill-${dr.id}`,
          title: `Simulacro: ${dr.type || dr.hipotesis || 'Evacuación'}`,
          date: String(dDate).slice(0, 10),
          time: dr.time || '11:00',
          type: 'Inspection',
          description: `Ubicación: ${dr.location || dr.empresa || '-'}`,
          isAuto: true,
          modulePath: '/drills'
        });
      }
    });

    // 4. Auditorías
    const audits = safeJsonParse<any[]>(localStorage.getItem('ehs_audits_db'), []);
    audits.forEach((au: any) => {
      const aDate = au.date || au.scheduledDate || au.fecha;
      if (aDate) {
        auto.push({
          id: `aud-${au.id}`,
          title: `Auditoría: ${au.title || au.type || 'General'}`,
          date: String(aDate).slice(0, 10),
          time: '09:00',
          type: 'Inspection',
          description: `Sector: ${au.location || au.area || '-'}`,
          isAuto: true,
          modulePath: '/audit'
        });
      }
    });

    // 5. Aptitudes Médicas (Res. SRT 37/10)
    const medical = safeJsonParse<any[]>(localStorage.getItem('ehs_medical_db'), []);
    medical.forEach((med: any) => {
      if (med.expirationDate) {
        auto.push({
          id: `med-${med.id}`,
          title: `Vto. Aptitud Médica: ${med.workerName || 'Trabajador'}`,
          date: String(med.expirationDate).slice(0, 10),
          time: '08:30',
          type: 'Legal',
          description: `DNI: ${med.dni || '-'} • Empresa: ${med.company || '-'}`,
          isAuto: true,
          modulePath: '/medical'
        });
      }
    });

    // 6. Acciones Correctivas CAPA
    const capas = safeJsonParse<any[]>(localStorage.getItem('ehs_capa_db'), []);
    (Array.isArray(capas) ? capas : []).forEach((cp: any) => {
      const target = cp.dueDate || cp.targetDate || cp.vencimiento || cp.fechaLimite;
      const st = String(cp.status || '').toLowerCase();
      const isClosed = st === 'cerrada' || st === 'closed' || st === 'completed' || st === 'completada';
      if (target && !isClosed) {
        auto.push({
          id: `capa-${cp.id}`,
          title: `Vto. Acción CAPA: ${cp.title || cp.titulo || 'Mejora'}`,
          date: String(target).slice(0, 10),
          time: '10:00',
          type: 'SystemAuto',
          description: `Responsable: ${cp.responsible || cp.responsable || '-'}`,
          isAuto: true,
          modulePath: '/capa'
        });
      }
    });
    // 7. Tablero Hidrogrúas, Tanques, Izaje y Calibraciones
    const opsTanks = safeJsonParse<any[]>(localStorage.getItem('ops_tanks_hydros_db'), []);
    opsTanks.forEach((t: any) => {
      if (t.expiryDate) {
        auto.push({
          id: `ops-th-${t.id}`,
          title: `Vto. Cert. ${t.assetCategory === 'hidrogrua' ? 'Hidrogrúa' : 'Tanque'} ${t.internalCode} (${t.plateOrSerial})`,
          date: String(t.expiryDate).slice(0, 10),
          time: '08:30',
          type: 'Legal',
          description: `${t.brandModel} • Ente: ${t.certifyingEntity || '-'}`,
          isAuto: true,
          modulePath: '/operations-control'
        });
      }
    });
    const opsRigging = safeJsonParse<any[]>(localStorage.getItem('ops_rigging_gear_db'), []);
    opsRigging.forEach((r: any) => {
      if (r.expiryDate) {
        auto.push({
          id: `ops-rig-${r.id}`,
          title: `Vto. Izaje ${r.tagCode} (WLL ${r.wllTons} Tn)`,
          date: String(r.expiryDate).slice(0, 10),
          time: '09:00',
          type: 'Inspection',
          description: `Asignado: ${r.assignedUnit || '-'} • Serie: ${r.serialNumber || '-'}`,
          isAuto: true,
          modulePath: '/operations-control'
        });
      }
    });
    const opsDrivers = safeJsonParse<any[]>(localStorage.getItem('ops_hydro_drivers_db'), []);
    opsDrivers.forEach((d: any) => {
      if (d.hydroExpiryDate) {
        auto.push({
          id: `ops-drv-${d.id}`,
          title: `Vto. Carnet Hidrogrúa: ${d.fullName}`,
          date: String(d.hydroExpiryDate).slice(0, 10),
          time: '08:30',
          type: 'Legal',
          description: `Credencial ${d.credentialNumber || '-'} • Unidad: ${d.assignedVehiclePlate || '-'}`,
          isAuto: true,
          modulePath: '/operations-control'
        });
      }
    });
    const opsInst = safeJsonParse<any[]>(localStorage.getItem('ops_calibration_eq_db'), []);
    opsInst.forEach((ins: any) => {
      if (ins.expiryDate) {
        auto.push({
          id: `ops-cal-${ins.id}`,
          title: `Vto. Calibración ${ins.internalCode} (${ins.brandModel})`,
          date: String(ins.expiryDate).slice(0, 10),
          time: '09:00',
          type: 'Inspection',
          description: `Lab: ${ins.calibrationLab || '-'} • Cert: ${ins.certificateNumber || '-'}`,
          isAuto: true,
          modulePath: '/operations-control'
        });
      }
    });
  } catch (e) {
    console.error('Failed to sync auto events', e);
  }

  return auto;
}

export function diffDays(dateStr: string, referenceDate: Date = new Date()): number {
  const ev = new Date(dateStr + 'T12:00:00');
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  return Math.round((ev.getTime() - ref.getTime()) / 86400000);
}

function urgencyBadge(days: number) {
  if (days < 0)
    return {
      color: '#dc2626',
      bg: 'rgba(220, 38, 38, 0.15)',
      border: 'rgba(220, 38, 38, 0.4)',
      label: `VENCIDO (${Math.abs(days)}d)`
    };
  if (days === 0)
    return {
      color: '#dc2626',
      bg: 'rgba(220, 38, 38, 0.18)',
      border: 'rgba(220, 38, 38, 0.45)',
      label: 'HOY'
    };
  if (days <= 3)
    return {
      color: '#d97706',
      bg: 'rgba(217, 119, 6, 0.16)',
      border: 'rgba(217, 119, 6, 0.4)',
      label: `EN ${days} DÍAS`
    };
  if (days <= 7)
    return {
      color: '#ca8a04',
      bg: 'rgba(202, 138, 4, 0.15)',
      border: 'rgba(202, 138, 4, 0.4)',
      label: `EN ${days} DÍAS`
    };
  return {
    color: '#059669',
    bg: 'rgba(5, 150, 105, 0.15)',
    border: 'rgba(5, 150, 105, 0.4)',
    label: `EN ${days} DÍAS`
  };
}

export default function SafetyCalendar(): React.ReactElement | null {
  useDocumentTitle('Calendario Anual y Agenda HYS');
  const navigate = useNavigate();
  const { syncCollection, syncPulse } = useSync();
  const today = new Date();
  const todayStr = getLocalTodayIso();

  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());

  const [manualEvents, setManualEvents] = useState<CalendarEvent[]>([]);
  const [autoEvents, setAutoEvents] = useState<CalendarEvent[]>([]);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(todayStr);
  const [view, setView] = useState<'month' | 'list'>('month');

  const [formData, setFormData] = useState({
    title: '',
    date: todayStr,
    time: '09:00',
    type: 'Inspection' as CalendarEvent['type'],
    description: ''
  });

  let userCountry = 'argentina';
  try {
    const savedData = localStorage.getItem('personalData');
    if (savedData && !savedData.startsWith('data:')) {
      userCountry = JSON.parse(savedData).country || 'argentina';
    }
  } catch {}

  useEffect(() => {
    const loadCalendarData = () => {
      let loaded = getCountryEvents(userCountry, today.getFullYear());
      try {
        const saved = localStorage.getItem('safety_calendar_events');
        if (saved && !saved.startsWith('data:')) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            loaded = parsed;
          }
        } else if (!saved) {
          localStorage.setItem('safety_calendar_events', JSON.stringify(loaded));
        }
      } catch {}

      const auto = loadAutoSyncEvents();
      setManualEvents(loaded);
      setAutoEvents(auto);
      initializeSchedules(loaded);
    };

    loadCalendarData();
    window.addEventListener('storage', loadCalendarData);
    return () => window.removeEventListener('storage', loadCalendarData);
  }, [syncPulse, userCountry]);

  const saveManualEvents = async (ev: CalendarEvent[]) => {
    setManualEvents(ev);
    localStorage.setItem('safety_calendar_events', JSON.stringify(ev));
    await syncCollection('safety_calendar_events', ev);
  };

  const openCreateModal = (defaultDate?: string) => {
    setEditingEventId(null);
    setFormData({
      title: '',
      date: defaultDate || selectedDay || todayStr,
      time: '09:00',
      type: 'Inspection',
      description: ''
    });
    setIsModalOpen(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    if (ev.isAuto) {
      toast('Evento sincronizado automáticamente desde su módulo de origen.', { icon: 'ℹ️' });
      if (ev.modulePath) navigate(ev.modulePath);
      return;
    }
    setEditingEventId(ev.id || `${ev.date}-${ev.title}`);
    setFormData({
      title: ev.title,
      date: ev.date,
      time: ev.time || '09:00',
      type: ev.type || 'Inspection',
      description: ev.description || ''
    });
    setIsModalOpen(true);
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Ingresá un título para el evento');
      return;
    }

    if (editingEventId) {
      let updatedId = editingEventId;
      const updated = manualEvents.map((ev) => {
        const currentKey = ev.id || `${ev.date}-${ev.title}`;
        if (currentKey === editingEventId) {
          updatedId = ev.id || `ev-${Date.now()}`;
          return {
            ...ev,
            id: updatedId,
            title: formData.title.trim(),
            date: formData.date,
            time: formData.time,
            type: formData.type,
            description: formData.description.trim(),
            isAuto: false
          };
        }
        return ev;
      });
      saveManualEvents(updated);
      cancelReminder(editingEventId);
      cancelReminder(updatedId);
      scheduleReminder(updatedId, formData.date, formData.time, formData.title.trim());
      setSelectedDay(formData.date);
      toast.success('Evento actualizado en el calendario');
    } else {
      const id = `ev-${Date.now()}`;
      const item: CalendarEvent = {
        id,
        title: formData.title.trim(),
        date: formData.date,
        time: formData.time,
        type: formData.type,
        description: formData.description.trim(),
        isAuto: false
      };
      const updated = [...manualEvents, item];
      saveManualEvents(updated);
      scheduleReminder(id, item.date, item.time, item.title);
      setSelectedDay(item.date);
      toast.success('¡Evento agendado correctamente!');
    }

    setIsModalOpen(false);
    setEditingEventId(null);
  };

  const deleteEvent = (ev: CalendarEvent) => {
    if (ev.isAuto) {
      toast.error('Este vencimiento proviene de otro módulo. Modificalo desde su módulo de origen.');
      return;
    }
    if (!window.confirm(`¿Deseás eliminar el evento "${ev.title}" de la agenda?`)) return;
    const id = ev.id || `${ev.date}-${ev.time}-${ev.title}`;
    cancelReminder(id);
    saveManualEvents(manualEvents.filter((e) => e !== ev && (e.id ? e.id !== ev.id : true)));
    toast.success('Evento eliminado de la agenda');
  };

  const exportToGoogleCalendar = (ev: CalendarEvent) => {
    const timePart = ev.time && ev.time.includes(':') ? ev.time : '09:00';
    const startObj = new Date(`${ev.date}T${timePart}:00`);
    const validStart = isNaN(startObj.getTime()) ? new Date() : startObj;
    const endObj = new Date(validStart.getTime() + 60 * 60 * 1000);

    const start = validStart.toISOString().replace(/-|:|\.\d\d\d/g, '');
    const end = endObj.toISOString().replace(/-|:|\.\d\d\d/g, '');
    const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(
      ev.title
    )}&dates=${start}/${end}&details=${encodeURIComponent(ev.description || 'Agendado desde Asistente HYS')}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleExportCSV = () => {
    if (!allEvents.length) {
      toast.error('No hay eventos en el calendario para exportar');
      return;
    }
    const headers = ['Fecha', 'Hora', 'Título del Evento', 'Categoría', 'Origen', 'Descripción / Detalle'];
    const sorted = [...allEvents].sort((a, b) => a.date.localeCompare(b.date));
    const rows = sorted.map((ev) =>
      [
        `"${ev.date}"`,
        `"${ev.time || '09:00'}"`,
        `"${(ev.title || '').replace(/"/g, '""')}"`,
        `"${EVENT_TYPES[ev.type]?.label || ev.type}"`,
        `"${ev.isAuto ? 'Sincronización Automática' : 'Manual / Agenda'}"`,
        `"${(ev.description || '').replace(/"/g, '""')}"`
      ].join(';')
    );
    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Agenda_Anual_HyS_${currentYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Agenda anual exportada en formato CSV');
  };

  // Navegación de meses
  const prevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };
  const nextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };
  const goToday = () => {
    setCurrentMonth(today.getMonth());
    setCurrentYear(today.getFullYear());
    setSelectedDay(todayStr);
  };

  const rawCombinedEvents = useMemo(() => [...manualEvents, ...autoEvents], [manualEvents, autoEvents]);

  // Eventos combinados y filtrados
  const allEvents = useMemo(() => {
    return rawCombinedEvents.filter((e) => {
      if (activeFilter && e.type !== activeFilter) return false;
      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;
      return (
        (e.title || '').toLowerCase().includes(q) ||
        (e.description || '').toLowerCase().includes(q) ||
        (EVENT_TYPES[e.type]?.label || '').toLowerCase().includes(q) ||
        (e.date || '').includes(q)
      );
    });
  }, [rawCombinedEvents, activeFilter, searchQuery]);

  // Métricas KPI
  const metrics = useMemo(() => {
    const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
    const total = rawCombinedEvents.length;
    const thisMonth = rawCombinedEvents.filter((e) => e.date.startsWith(monthPrefix)).length;
    let urgent7Days = 0;
    let overdue = 0;

    rawCombinedEvents.forEach((e) => {
      const d = diffDays(e.date);
      if (d < 0 && (e.type === 'Legal' || e.type === 'SystemAuto' || e.type === 'Inspection')) {
        overdue++;
      } else if (d >= 0 && d <= 7) {
        urgent7Days++;
      }
    });

    return { total, thisMonth, urgent7Days, overdue };
  }, [rawCombinedEvents, currentYear, currentMonth]);

  // Eventos indexados por fecha
  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    allEvents.forEach((e) => {
      if (!map[e.date]) map[e.date] = [];
      map[e.date].push(e);
    });
    return map;
  }, [allEvents]);

  // Próximos eventos vigentes
  const upcoming = useMemo(
    () =>
      allEvents
        .filter((e) => diffDays(e.date) >= -3)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 7),
    [allEvents]
  );

  const selectedEvents = selectedDay ? eventsByDate[selectedDay] || [] : [];

  const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();
  const startDay = new Date(currentYear, currentMonth, 1).getDay();

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto min-h-[100vh] flex flex-col px-4 sm:px-6 pt-2 pb-24">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Calendario H&S' }
          ]}
          title="Calendario Anual y Agenda H&S"
          subtitle="ISO 45001 · Planificación preventiva de inspecciones, capacitaciones, simulacros y vencimientos legales"
          action={
            <button
              type="button"
              onClick={() => openCreateModal()}
              style={{ boxShadow: 'none' }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={16} strokeWidth={2.5} /> Nuevo Evento
            </button>
          }
        />

        {/* 4 Tarjetas KPI uniformes */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          <button
            type="button"
            onClick={() => setActiveFilter(null)}
            style={{
              boxShadow: 'none',
              borderColor: !activeFilter ? '#F59E0B' : 'var(--color-border)'
            }}
            className="text-left p-4 rounded-lg border bg-[var(--color-surface)] hover:border-[#F59E0B] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-slate-500" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Total Agenda</span>
            </div>
            <div className="text-2xl font-bold text-[var(--color-text)]">{metrics.total}</div>
            <div className="text-xs text-[var(--color-text-muted)] mt-1">Eventos manuales y automáticos</div>
          </button>

          <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-[#F59E0B]" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">En {MONTHS[currentMonth]}</span>
            </div>
            <div className="text-2xl font-bold text-[var(--color-text)]">{metrics.thisMonth}</div>
            <div className="text-xs text-[var(--color-text-muted)] mt-1">Compromisos de este mes</div>
          </div>

          <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-[#d97706]" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Próximos 7 Días</span>
            </div>
            <div className="text-2xl font-bold text-[#d97706]">{metrics.urgent7Days}</div>
            <div className="text-xs text-[var(--color-text-muted)] mt-1">Atención prioritaria</div>
          </div>

          <button
            type="button"
            onClick={() => setActiveFilter('Legal')}
            style={{
              boxShadow: 'none',
              borderColor: activeFilter === 'Legal' ? '#dc2626' : 'var(--color-border)'
            }}
            className="text-left p-4 rounded-lg border bg-[var(--color-surface)] hover:border-[#dc2626] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-[#dc2626]" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Vencidos / Legales</span>
            </div>
            <div className="text-2xl font-bold text-[#dc2626]">{metrics.overdue}</div>
            <div className="text-xs text-[var(--color-text-muted)] mt-1">Requieren regularización</div>
          </button>
        </div>

        {/* Barra de Control del Calendario */}
        <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col gap-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Mes activo + Anterior / HOY / Siguiente */}
            <div className="flex items-center justify-between sm:justify-start flex-wrap gap-3 w-full lg:w-auto">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] flex items-center justify-center text-[var(--color-text)] shrink-0">
                  <CalendarIcon size={17} />
                </div>
                <div>
                  <h2 className="m-0 text-base font-bold text-[var(--color-text)] leading-tight">
                    {MONTHS[currentMonth]} <span className="font-mono text-[#F59E0B]">{currentYear}</span>
                  </h2>
                  <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                    {allEvents.length} evento{allEvents.length !== 1 ? 's' : ''} visible{allEvents.length !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 p-0.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={prevMonth}
                  title="Mes anterior"
                  style={{ boxShadow: 'none', padding: 0, width: '32px', height: '32px' }}
                  className="bg-transparent hover:bg-[var(--color-surface)] text-[var(--color-text)] border-none rounded flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={goToday}
                  style={{ boxShadow: 'none', padding: '0 0.65rem', height: '32px' }}
                  className="bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] rounded font-mono text-[11px] font-bold cursor-pointer transition-colors"
                >
                  HOY
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  title="Mes siguiente"
                  style={{ boxShadow: 'none', padding: 0, width: '32px', height: '32px' }}
                  className="bg-transparent hover:bg-[var(--color-surface)] text-[var(--color-text)] border-none rounded flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            {/* Buscador + Vista Mes/Lista + CSV */}
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <div className="relative flex-1 min-w-[200px] sm:w-56">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar evento o sector..."
                  style={{ paddingLeft: '2.25rem', paddingRight: searchQuery ? '2rem' : '0.75rem', marginBottom: 0, height: '38px' }}
                  className="w-full rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B] transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    style={{ boxShadow: 'none', padding: '0.2rem' }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 bg-transparent border-none text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="inline-flex p-0.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] shrink-0">
                {(['month', 'list'] as const).map((v) => {
                  const active = view === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setView(v)}
                      style={{
                        boxShadow: 'none',
                        backgroundColor: active ? '#F59E0B' : 'transparent',
                        color: active ? '#0B0D10' : 'var(--color-text-muted)',
                        border: 'none',
                        padding: '5px 10px',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        fontWeight: active ? 700 : 600,
                        cursor: 'pointer'
                      }}
                      className="inline-flex items-center gap-1"
                    >
                      {v === 'month' ? <CalendarDays size={13} /> : <List size={13} />}
                      <span>{v === 'month' ? 'Mes' : 'Lista'}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleExportCSV}
                style={{ boxShadow: 'none', height: '38px', padding: '0 0.8rem' }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors shrink-0"
                title="Exportar agenda anual a Excel / CSV"
              >
                <FileSpreadsheet size={14} /> CSV
              </button>
            </div>
          </div>

          {/* Filtros por Categoría de Evento */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              overflowX: 'auto',
              paddingTop: '10px',
              borderTop: '1px solid var(--color-border)'
            }}
          >
            <button
              type="button"
              onClick={() => setActiveFilter(null)}
              style={{
                background: !activeFilter ? '#F59E0B' : 'var(--color-background)',
                color: !activeFilter ? '#0B0D10' : 'var(--color-text)',
                border: !activeFilter ? '1px solid #F59E0B' : '1px solid var(--color-border)',
                boxShadow: 'none',
                padding: '6px 14px',
                borderRadius: '999px',
                fontSize: '0.75rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                minHeight: 'unset'
              }}
            >
              <Filter size={13} />
              <span>Todos ({rawCombinedEvents.length})</span>
            </button>

            {Object.entries(EVENT_TYPES).map(([k, v]) => {
              const isActive = activeFilter === k;
              const count = rawCombinedEvents.filter((e) => e.type === k).length;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setActiveFilter(isActive ? null : k)}
                  style={{
                    background: isActive ? v.color : 'var(--color-background)',
                    color: isActive ? '#ffffff' : 'var(--color-text)',
                    border: `1.5px solid ${isActive ? v.color : 'var(--color-border)'}`,
                    padding: '6px 14px',
                    borderRadius: '999px',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    minHeight: 'unset'
                  }}
                >
                  <span style={{ color: isActive ? '#ffffff' : v.color, display: 'inline-flex' }}>
                    {v.icon}
                  </span>
                  <span>
                    {v.label} ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Layout Principal en 2 Columnas en Desktop (8 Cols Calendario/Lista + 4 Cols Panel Lateral) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6 items-start">
          {/* COLUMNA IZQUIERDA (8 cols): Grilla Mensual o Vista de Lista */}
          <div className="lg:col-span-8 min-w-0">
            <div
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: '10px',
                overflow: 'hidden',
                boxShadow: 'none'
              }}
            >
              {view === 'month' ? (
                <>
                  {/* Cabecera de Días de la Semana */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                      width: '100%',
                      borderBottom: '1px solid var(--color-border)',
                      background: 'var(--color-background)'
                    }}
                  >
                    {DAYS_SHORT.map((d, i) => (
                      <div
                        key={d}
                        style={{
                          textAlign: 'center',
                          padding: '10px 4px',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          color: i === 0 || i === 6 ? 'var(--color-text-muted)' : 'var(--color-text)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          fontFamily: 'var(--font-mono, monospace)',
                          minWidth: 0
                        }}
                      >
                        <span className="hidden sm:inline">{d}</span>
                        <span className="sm:hidden">{DAYS_MIN[i]}</span>
                      </div>
                    ))}
                  </div>

                  {/* Celdas del Mes */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                      width: '100%'
                    }}
                  >
                    {/* Celdas vacías previas al día 1 */}
                    {Array.from({ length: startDay }).map((_, i) => (
                      <div
                        key={`empty-${i}`}
                        style={{
                          minHeight: 'clamp(64px, 9vw, 102px)',
                          minWidth: 0,
                          overflow: 'hidden',
                          borderRight: '1px solid var(--color-border)',
                          borderBottom: '1px solid var(--color-border)',
                          background: 'var(--color-background)',
                          opacity: 0.45
                        }}
                      />
                    ))}

                    {/* Celdas de cada día del mes */}
                    {Array.from({ length: totalDays }, (_, i) => i + 1).map((day) => {
                      const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(
                        2,
                        '0'
                      )}-${String(day).padStart(2, '0')}`;
                      const dayEvs = eventsByDate[dateStr] || [];
                      const isToday = dateStr === todayStr;
                      const isSelected = selectedDay === dateStr;
                      const col = (startDay + day - 1) % 7;
                      const isWeekend = col === 0 || col === 6;

                      return (
                        <div
                          key={day}
                          onClick={() => setSelectedDay(dateStr)}
                          onMouseEnter={() => setHoveredDay(dateStr)}
                          onMouseLeave={() => setHoveredDay(null)}
                          style={{
                            minHeight: 'clamp(64px, 9vw, 102px)',
                            minWidth: 0,
                            overflow: 'hidden',
                            borderRight: '1px solid var(--color-border)',
                            borderBottom: '1px solid var(--color-border)',
                            padding: '6px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                            cursor: 'pointer',
                            position: 'relative',
                            boxSizing: 'border-box',
                            background: isSelected
                              ? 'rgba(245, 158, 11, 0.1)'
                              : isToday
                              ? 'rgba(22, 163, 74, 0.08)'
                              : isWeekend
                              ? 'rgba(100, 116, 139, 0.04)'
                              : 'transparent',
                            outline: isSelected
                              ? '2px solid #F59E0B'
                              : isToday
                              ? '2px solid #16A34A'
                              : 'none',
                            outlineOffset: '-2px',
                            transition: 'background 0.15s ease'
                          }}
                        >
                          {/* Fila superior de celda: Número de día + contador */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              minWidth: 0
                            }}
                          >
                            <span
                              style={{
                                width: '24px',
                                height: '24px',
                                borderRadius: '6px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.74rem',
                                fontWeight: isToday || isSelected ? 800 : 700,
                                background: isToday
                                  ? '#16A34A'
                                  : isSelected
                                  ? '#F59E0B'
                                  : 'transparent',
                                color: isToday
                                  ? '#ffffff'
                                  : isSelected
                                  ? '#0B0D10'
                                  : isWeekend
                                  ? 'var(--color-text-muted)'
                                  : 'var(--color-text)',
                                boxShadow: 'none'
                              }}
                            >
                              {day}
                            </span>

                            {dayEvs.length > 0 && (
                              <span
                                style={{
                                  fontSize: '0.62rem',
                                  fontWeight: 700,
                                  padding: '1px 5px',
                                  borderRadius: '4px',
                                  backgroundColor: 'var(--color-background)',
                                  border: '1px solid var(--color-border)',
                                  color: 'var(--color-text-muted)',
                                  fontFamily: 'var(--font-mono, monospace)'
                                }}
                                className="hidden sm:inline-block"
                              >
                                {dayEvs.length}
                              </span>
                            )}
                          </div>

                          {/* Eventos en Desktop (píldoras truncadas sin desbordar la columna) */}
                          <div className="hidden sm:flex flex-col gap-1 overflow-hidden flex-1 w-full min-w-0">
                            {dayEvs.slice(0, 3).map((ev, k) => {
                              const meta = EVENT_TYPES[ev.type] || EVENT_TYPES.Other;
                              return (
                                <div
                                  key={k}
                                  style={{
                                    background: meta.bg,
                                    color: meta.color,
                                    border: `1px solid ${meta.border}`,
                                    borderRadius: '4px',
                                    padding: '2px 4px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    minWidth: 0,
                                    maxWidth: '100%',
                                    overflow: 'hidden'
                                  }}
                                  title={`${ev.time} - ${ev.title}`}
                                >
                                  <span style={{ flexShrink: 0, display: 'inline-flex' }}>
                                    {meta.icon}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: '0.63rem',
                                      fontWeight: 700,
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                      flex: 1,
                                      minWidth: 0,
                                      display: 'block'
                                    }}
                                  >
                                    {ev.title}
                                  </span>
                                </div>
                              );
                            })}
                            {dayEvs.length > 3 && (
                              <span
                                style={{
                                  fontSize: '0.62rem',
                                  fontWeight: 700,
                                  color: 'var(--color-text-muted)',
                                  paddingLeft: '2px',
                                  fontFamily: 'var(--font-mono, monospace)'
                                }}
                              >
                                +{dayEvs.length - 3} más
                              </span>
                            )}
                          </div>

                          {/* Eventos en Móvil (puntos de color de alto contraste) */}
                          <div className="sm:hidden flex flex-row flex-wrap items-center justify-center gap-1 w-full my-auto">
                            {dayEvs.slice(0, 4).map((ev, k) => (
                              <span
                                key={k}
                                style={{
                                  width: '8px',
                                  height: '8px',
                                  borderRadius: '50%',
                                  backgroundColor:
                                    EVENT_TYPES[ev.type]?.color || '#2563eb',
                                  flexShrink: 0
                                }}
                              />
                            ))}
                            {dayEvs.length > 4 && (
                              <span
                                style={{
                                  fontSize: '0.6rem',
                                  fontWeight: 900,
                                  color: '#2563eb'
                                }}
                              >
                                +{dayEvs.length - 4}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                /* ── VISTA DE LISTA DETALLADA ── */
                <div>
                  {allEvents.length === 0 ? (
                    <div style={{ padding: '3.5rem 1.5rem', textAlign: 'center' }}>
                      <CalendarIcon
                        size={48}
                        style={{ margin: '0 auto 12px', color: '#64748b', opacity: 0.6 }}
                      />
                      <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900, color: 'var(--color-text)' }}>
                        No hay eventos agendados con este filtro
                      </h3>
                      <p style={{ margin: '6px 0 16px', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                        Agregá una inspección, capacitación o vencimiento legal manualmente.
                      </p>
                      <button
                        type="button"
                        onClick={() => openCreateModal()}
                        style={{
                          background: 'linear-gradient(135deg, #059669, #0d9488)',
                          color: '#ffffff',
                          border: 'none',
                          padding: '10px 18px',
                          borderRadius: '12px',
                          fontSize: '0.82rem',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        + Agendar Primer Evento
                      </button>
                    </div>
                  ) : (
                    Object.entries(
                      allEvents.reduce((acc: Record<string, CalendarEvent[]>, ev) => {
                        if (!acc[ev.date]) acc[ev.date] = [];
                        acc[ev.date].push(ev);
                        return acc;
                      }, {})
                    )
                      .sort(([a], [b]) => a.localeCompare(b))
                      .map(([date, evs]) => {
                        const d = diffDays(date);
                        const u = urgencyBadge(d);
                        return (
                          <div key={date} style={{ borderBottom: '1px solid var(--color-border)' }}>
                            {/* Encabezado de Fecha */}
                            <div
                              style={{
                                padding: '10px 18px',
                                background: 'var(--color-background)',
                                borderBottom: '1px solid var(--color-border)',
                                borderLeft: '4px solid #2563eb',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '10px',
                                flexWrap: 'wrap'
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '0.85rem',
                                  fontWeight: 900,
                                  color: 'var(--color-text)',
                                  textTransform: 'capitalize'
                                }}
                              >
                                {new Date(date + 'T12:00:00').toLocaleDateString('es-AR', {
                                  weekday: 'long',
                                  day: 'numeric',
                                  month: 'long',
                                  year: 'numeric'
                                })}
                              </span>

                              <span
                                style={{
                                  backgroundColor: u.bg,
                                  color: u.color,
                                  border: `1px solid ${u.border}`,
                                  padding: '3px 10px',
                                  borderRadius: '999px',
                                  fontSize: '0.68rem',
                                  fontWeight: 900,
                                  letterSpacing: '0.4px'
                                }}
                              >
                                {u.label}
                              </span>
                            </div>

                            {/* Eventos de esa fecha */}
                            {evs.map((ev, i) => {
                              const meta = EVENT_TYPES[ev.type] || EVENT_TYPES.Other;
                              return (
                                <div
                                  key={i}
                                  style={{
                                    padding: '14px 18px',
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '12px',
                                    borderBottom:
                                      i < evs.length - 1 ? '1px solid var(--color-border)' : 'none'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: 1, minWidth: '220px' }}>
                                    <div
                                      style={{
                                        width: '40px',
                                        height: '40px',
                                        borderRadius: '12px',
                                        background: meta.bg,
                                        color: meta.color,
                                        border: `1px solid ${meta.border}`,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        flexShrink: 0
                                      }}
                                    >
                                      {meta.icon}
                                    </div>

                                    <div style={{ minWidth: 0, flex: 1 }}>
                                      <div
                                        style={{
                                          fontWeight: 900,
                                          fontSize: '0.92rem',
                                          color: 'var(--color-text)',
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '6px',
                                          flexWrap: 'wrap'
                                        }}
                                      >
                                        <span>{ev.title}</span>
                                        {ev.isAuto && (
                                          <span
                                            style={{
                                              fontSize: '0.65rem',
                                              fontWeight: 800,
                                              padding: '2px 7px',
                                              borderRadius: '6px',
                                              backgroundColor: 'rgba(217, 119, 6, 0.14)',
                                              color: '#d97706'
                                            }}
                                          >
                                            Sincronizado
                                          </span>
                                        )}
                                      </div>

                                      <div
                                        style={{
                                          display: 'flex',
                                          flexWrap: 'wrap',
                                          alignItems: 'center',
                                          gap: '8px',
                                          marginTop: '4px',
                                          fontSize: '0.76rem',
                                          fontWeight: 600,
                                          color: 'var(--color-text-muted)'
                                        }}
                                      >
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                          <Clock size={12} /> {ev.time || '09:00'} hs
                                        </span>
                                        <span>•</span>
                                        <span style={{ color: meta.color, fontWeight: 800 }}>
                                          {meta.label}
                                        </span>
                                        {ev.description && (
                                          <>
                                            <span>•</span>
                                            <span>{ev.description}</span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Botones de Acción Visibles */}
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                                    <button
                                      type="button"
                                      onClick={() => exportToGoogleCalendar(ev)}
                                      style={{
                                        backgroundColor: '#2563eb',
                                        color: '#ffffff',
                                        border: 'none',
                                        padding: '7px 12px',
                                        borderRadius: '9px',
                                        fontSize: '0.74rem',
                                        fontWeight: 800,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        cursor: 'pointer',
                                        minHeight: '32px'
                                      }}
                                      title="Añadir a Google Calendar"
                                    >
                                      <CalendarPlus size={14} color="#ffffff" />
                                      <span>Google</span>
                                    </button>

                                    {!ev.isAuto && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => openEditModal(ev)}
                                          style={{
                                            backgroundColor: '#d97706',
                                            color: '#ffffff',
                                            border: 'none',
                                            padding: '7px 12px',
                                            borderRadius: '9px',
                                            fontSize: '0.74rem',
                                            fontWeight: 800,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '5px',
                                            cursor: 'pointer',
                                            minHeight: '32px'
                                          }}
                                          title="Editar evento"
                                        >
                                          <Pencil size={14} color="#ffffff" />
                                          <span>Editar</span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => deleteEvent(ev)}
                                          style={{
                                            backgroundColor: '#dc2626',
                                            color: '#ffffff',
                                            border: 'none',
                                            padding: '7px 12px',
                                            borderRadius: '9px',
                                            fontSize: '0.74rem',
                                            fontWeight: 800,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '5px',
                                            cursor: 'pointer',
                                            minHeight: '32px'
                                          }}
                                          title="Eliminar evento"
                                        >
                                          <Trash2 size={14} color="#ffffff" />
                                          <span>Borrar</span>
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* COLUMNA DERECHA (4 cols): Día Seleccionado + Próximos Vencimientos */}
          <div className="lg:col-span-4 space-y-5 min-w-0">
            {/* Tarjeta 1: Detalle del Día Seleccionado */}
            {selectedDay && (
              <div
                style={{
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '10px',
                  padding: '1.15rem',
                  boxShadow: 'none'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                    paddingBottom: '10px',
                    marginBottom: '12px',
                    borderBottom: '1px solid var(--color-border)'
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <span
                      style={{
                        fontSize: '0.65rem',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        color: 'var(--color-text-muted)',
                        letterSpacing: '0.06em',
                        fontFamily: 'var(--font-mono, monospace)'
                      }}
                    >
                      Fecha Seleccionada
                    </span>
                    <h3
                      style={{
                        margin: '2px 0 0',
                        fontSize: '0.95rem',
                        fontWeight: 800,
                        color: 'var(--color-text)',
                        textTransform: 'capitalize'
                      }}
                    >
                      {new Date(selectedDay + 'T12:00:00').toLocaleDateString('es-AR', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long'
                      })}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => openCreateModal(selectedDay)}
                    style={{
                      background: '#F59E0B',
                      color: '#0B0D10',
                      border: 'none',
                      padding: '6px 11px',
                      borderRadius: '6px',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      cursor: 'pointer',
                      minHeight: 'unset',
                      flexShrink: 0,
                      boxShadow: 'none'
                    }}
                    title="Agendar evento en este día"
                  >
                    <Plus size={14} color="#0B0D10" />
                    <span>Agendar Aquí</span>
                  </button>
                </div>

                {selectedEvents.length === 0 ? (
                  <div
                    style={{
                      padding: '1.15rem 0.75rem',
                      textAlign: 'center',
                      background: 'var(--color-background)',
                      borderRadius: '8px',
                      border: '1px dashed var(--color-border)'
                    }}
                  >
                    <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      No hay compromisos cargados para este día.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {selectedEvents.map((ev, i) => {
                      const meta = EVENT_TYPES[ev.type] || EVENT_TYPES.Other;
                      return (
                        <div
                          key={i}
                          style={{
                            padding: '11px',
                            borderRadius: '8px',
                            background: 'var(--color-background)',
                            border: '1px solid var(--color-border)',
                            borderLeft: `3px solid ${meta.color}`
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                            <div
                              style={{
                                width: '34px',
                                height: '34px',
                                borderRadius: '10px',
                                background: meta.bg,
                                color: meta.color,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                              }}
                            >
                              {meta.icon}
                            </div>

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  fontWeight: 900,
                                  fontSize: '0.86rem',
                                  color: 'var(--color-text)',
                                  lineHeight: 1.25
                                }}
                              >
                                {ev.title}
                              </div>
                              <div
                                style={{
                                  fontSize: '0.73rem',
                                  fontWeight: 700,
                                  color: 'var(--color-text-muted)',
                                  marginTop: '3px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '6px'
                                }}
                              >
                                <Clock size={12} /> {ev.time || '09:00'} hs •{' '}
                                <span style={{ color: meta.color }}>{meta.label}</span>
                              </div>
                              {ev.description && (
                                <div
                                  style={{
                                    marginTop: '6px',
                                    padding: '6px 8px',
                                    borderRadius: '8px',
                                    background: 'var(--color-surface)',
                                    border: '1px solid var(--color-border)',
                                    fontSize: '0.74rem',
                                    color: 'var(--color-text-muted)',
                                    fontWeight: 600
                                  }}
                                >
                                  {ev.description}
                                </div>
                              )}
                            </div>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'flex-end',
                              gap: '6px',
                              marginTop: '10px',
                              paddingTop: '8px',
                              borderTop: '1px solid var(--color-border)'
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => exportToGoogleCalendar(ev)}
                              style={{
                                backgroundColor: 'var(--color-surface)',
                                color: 'var(--color-text)',
                                border: '1px solid var(--color-border)',
                                padding: '4px 9px',
                                borderRadius: '6px',
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                cursor: 'pointer',
                                minHeight: 'unset',
                                boxShadow: 'none'
                              }}
                            >
                              <CalendarPlus size={12} />
                              <span>Google Calendar</span>
                            </button>

                            {!ev.isAuto && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(ev)}
                                  style={{
                                    backgroundColor: 'var(--color-surface)',
                                    color: 'var(--color-text)',
                                    border: '1px solid var(--color-border)',
                                    padding: '4px 9px',
                                    borderRadius: '6px',
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    cursor: 'pointer',
                                    minHeight: 'unset',
                                    boxShadow: 'none'
                                  }}
                                >
                                  <Pencil size={12} />
                                  <span>Editar</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => deleteEvent(ev)}
                                  style={{
                                    backgroundColor: 'var(--color-surface)',
                                    color: '#dc2626',
                                    border: '1px solid var(--color-border)',
                                    padding: '4px 9px',
                                    borderRadius: '6px',
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    cursor: 'pointer',
                                    minHeight: 'unset',
                                    boxShadow: 'none'
                                  }}
                                >
                                  <Trash2 size={12} />
                                  <span>Eliminar</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tarjeta 2: Próximos Vencimientos y Alertas */}
            <div
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: '10px',
                padding: '1.15rem',
                boxShadow: 'none'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '14px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#dc2626'
                    }}
                  >
                    <Bell size={16} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: 'var(--color-text)' }}>
                      Próximos Vencimientos
                    </h3>
                    <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      Cronograma preventivo inmediato
                    </span>
                  </div>
                </div>
              </div>

              {upcoming.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 0.5rem' }}>
                  <CheckCircle2 size={32} style={{ margin: '0 auto 8px', color: '#16A34A' }} />
                  <p style={{ margin: 0, fontSize: '0.84rem', fontWeight: 700, color: 'var(--color-text)' }}>
                    Todo al día, sin vencimientos críticos pendientes.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {upcoming.map((ev, i) => {
                    const d = diffDays(ev.date);
                    const u = urgencyBadge(d);
                    const meta = EVENT_TYPES[ev.type] || EVENT_TYPES.Other;
                    return (
                      <div
                        key={i}
                        onClick={() => {
                          const dt = new Date(ev.date + 'T12:00:00');
                          if (!isNaN(dt.getTime())) {
                            setCurrentMonth(dt.getMonth());
                            setCurrentYear(dt.getFullYear());
                            setSelectedDay(ev.date);
                          }
                        }}
                        style={{
                          padding: '9px 11px',
                          borderRadius: '8px',
                          background: 'var(--color-background)',
                          border: '1px solid var(--color-border)',
                          borderLeft: `3px solid ${meta.color}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontSize: '0.82rem',
                              fontWeight: 700,
                              color: 'var(--color-text)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {ev.title}
                          </div>
                          <div
                            style={{
                              fontSize: '0.71rem',
                              fontWeight: 600,
                              color: 'var(--color-text-muted)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '5px',
                              marginTop: '3px',
                              fontFamily: 'var(--font-mono, monospace)'
                            }}
                          >
                            <Clock size={11} />
                            <span>
                              {new Date(ev.date + 'T12:00:00').toLocaleDateString('es-AR', {
                                day: 'numeric',
                                month: 'short'
                              })}{' '}
                              · {ev.time || '09:00'} hs
                            </span>
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-end',
                            gap: '5px',
                            flexShrink: 0
                          }}
                        >
                          <span
                            style={{
                              backgroundColor: u.bg,
                              color: u.color,
                              border: `1px solid ${u.border}`,
                              padding: '2px 7px',
                              borderRadius: '4px',
                              fontSize: '0.6rem',
                              fontWeight: 800,
                              fontFamily: 'var(--font-mono, monospace)'
                            }}
                          >
                            {u.label}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              exportToGoogleCalendar(ev);
                            }}
                            style={{
                              backgroundColor: 'var(--color-surface)',
                              color: 'var(--color-text)',
                              border: '1px solid var(--color-border)',
                              padding: '3px 7px',
                              borderRadius: '5px',
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              cursor: 'pointer',
                              minHeight: 'unset',
                              boxShadow: 'none'
                            }}
                            title="Añadir a Google Calendar"
                          >
                            <CalendarPlus size={11} />
                            <span>Google</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── MODAL CREAR / EDITAR EVENTO ── */}
        {isModalOpen && (
          <div
            onClick={() => setIsModalOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(2, 6, 23, 0.82)',
                            zIndex: 99999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem'
            }}
          >
            <form
              onSubmit={handleSaveEvent}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: 'var(--color-surface-solid, #0f172a)',
                color: 'var(--color-text)',
                border: '2px solid var(--color-border)',
                borderRadius: '24px',
                width: '100%',
                maxWidth: '480px',
                padding: '1.5rem',
                boxShadow: '0 25px 60px rgba(0, 0, 0, 0.45)',
                maxHeight: '92vh',
                overflowY: 'auto'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: '12px',
                  marginBottom: '16px',
                  borderBottom: '1px solid var(--color-border)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '12px',
                      background: 'linear-gradient(135deg, #2563eb, #4f46e5)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff'
                    }}
                  >
                    <BellDot size={22} color="#ffffff" />
                  </div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900, color: 'var(--color-text)' }}>
                      {editingEventId ? 'Editar Evento de Agenda' : 'Agendar Nuevo Evento H&S'}
                    </h2>
                    <p style={{ margin: 0, fontSize: '0.75rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      Configurá fecha, hora de alerta y categoría preventiva
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '10px',
                    width: '36px',
                    height: '36px',
                    padding: 0,
                    minHeight: 'unset',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      color: 'var(--color-text)',
                      marginBottom: '5px'
                    }}
                  >
                    Título del Evento / Vencimiento *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="Ej: Auditoría de Tableros Eléctricos / Simulacro"
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      marginBottom: 0,
                      borderRadius: '12px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)',
                      fontSize: '0.88rem',
                      fontWeight: 600
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        color: 'var(--color-text)',
                        marginBottom: '5px'
                      }}
                    >
                      Fecha Programada *
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.date}
                      onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        marginBottom: 0,
                        borderRadius: '12px',
                        background: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)',
                        fontSize: '0.86rem',
                        fontWeight: 700
                      }}
                    />
                  </div>

                  <div>
                    <label
                      style={{
                        display: 'block',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        color: 'var(--color-text)',
                        marginBottom: '5px'
                      }}
                    >
                      Hora de Alerta *
                    </label>
                    <input
                      type="time"
                      required
                      value={formData.time}
                      onChange={(e) => setFormData({ ...formData, time: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        marginBottom: 0,
                        borderRadius: '12px',
                        background: 'var(--color-background)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)',
                        fontSize: '0.86rem',
                        fontWeight: 700
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      color: 'var(--color-text)',
                      marginBottom: '5px'
                    }}
                  >
                    Categoría *
                  </label>
                  <select
                    value={formData.type}
                    onChange={(e) =>
                      setFormData({ ...formData, type: e.target.value as CalendarEvent['type'] })
                    }
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      marginBottom: 0,
                      borderRadius: '12px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)',
                      fontSize: '0.86rem',
                      fontWeight: 700
                    }}
                  >
                    {Object.entries(EVENT_TYPES)
                      .filter(([k]) => k !== 'SystemAuto')
                      .map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      color: 'var(--color-text)',
                      marginBottom: '5px'
                    }}
                  >
                    Descripción / Sector / Responsable (Opcional)
                  </label>
                  <textarea
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Detalles adicionales, ubicación o normativa aplicable..."
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      marginBottom: 0,
                      borderRadius: '12px',
                      background: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text)',
                      fontSize: '0.85rem',
                      fontWeight: 600
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  marginTop: '20px',
                  paddingTop: '14px',
                  borderTop: '1px solid var(--color-border)'
                }}
              >
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{
                    backgroundColor: '#64748b',
                    color: '#ffffff',
                    border: 'none',
                    padding: '10px 18px',
                    borderRadius: '12px',
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  style={{
                    background: 'linear-gradient(135deg, #059669, #0d9488)',
                    color: '#ffffff',
                    border: 'none',
                    padding: '10px 22px',
                    borderRadius: '12px',
                    fontSize: '0.82rem',
                    fontWeight: 900,
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(5, 150, 105, 0.35)'
                  }}
                >
                  {editingEventId ? 'Guardar Cambios' : 'Agendar Evento'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AnimatedPage>
  );
}
