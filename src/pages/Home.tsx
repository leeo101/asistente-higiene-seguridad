import { Link, useNavigate, useLocation } from 'react-router-dom';
import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import {
  ClipboardText, House, ClockCounterClockwise, User, Users, GearSix,
  Fire, ChartBar, CaretRight, Plus, Gavel, Siren,
  PersonArmsSpread, Lock, UserPlus, SignIn,
  Camera, CalendarCheck, Shield, Cpu, Lightbulb, ThermometerHot, MapTrifold,
  ShieldCheck, Warning, Key, Scroll, Robot, FileText, HardHat, ShieldWarning, Pen,
  ArrowRight, X, SignOut, CalendarBlank,
  ChatText, Sun, Moon, Star, ChartPieSlice,
  CreditCard, Crown, Image as ImageIconPh, UploadSimple,
  CheckCircle, Info, Bell, Pulse as Activity, CaretDown, CaretUp,
  Tent, Drop as Droplets, SpeakerHigh, Flask, MagnifyingGlass, TrendUp as TrendingUp, Truck, Crane, Timer, Sparkle, Lightning, Wind, Package, Archive } from
'@phosphor-icons/react';
import { User as FirebaseUser } from 'firebase/auth';
import { collection, getDocs } from 'firebase/firestore';
import { getCountryNormativa } from '../data/legislationData';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useLanguage } from '../contexts/LanguageContext';
import { usePaywall } from '../hooks/usePaywall';
import { isFreeTrialModule } from '../config/freeTrialModules';
import { apiFetch } from '../services/apiClient';
import { auth, db } from '../firebase';
import AnimatedPage from '../components/AnimatedPage';
import CadGridWaveCanvas from '../components/landing/CadGridWaveCanvas';
import StickyCtaBanner from '../components/StickyCtaBanner';
import CommandCenterDashboard from '../components/CommandCenterDashboard';
import { safeJsonParse, safeGetLocalStorage } from '../utils/storageHelper';

// Marketing Landing para usuarios no autenticados
const MarketingLanding = lazy(() => import('../components/landing/MarketingLanding'));

// Tipos
interface StatItem {
  label: string;
  value: number;
  icon: React.ReactElement;
  color: string;
  grad: string;
  key: string;
}

interface QuickLink {
  to: string;
  icon: React.ReactElement;
  label: string;
  sub: string;
  color: string;
  bg: string;
  premium: boolean;
  category: string;
  featured?: boolean;
  badge?: string;
  norm?: string;
}

interface WorkItem {
  id: string;
  title: string;
  subtitle: string;
  date: string;
  type: string;
}

interface DailyInsight {
  category: string;
  title: string;
  content: string;
}

interface PersonalData {
  name: string;
  profession?: string;
  country?: string;
}

const typeColors: Record<string, {bg: string;text: string;icon: React.ReactElement;}> = {
  'ATS': { bg: 'rgba(16,185,129,0.12)', text: '#10b981', icon: <ChartBar weight="duotone" size={18} /> },
  'Carga Fuego': { bg: 'rgba(249,115,22,0.12)', text: '#f97316', icon: <Fire weight="duotone" size={18} /> },
  'Inspección': { bg: 'rgba(59,130,246,0.12)', text: '#3b82f6', icon: <ClipboardText weight="duotone" size={18} /> },
  'Matriz': { bg: 'rgba(139,92,246,0.12)', text: '#8b5cf6', icon: <ShieldWarning weight="duotone" size={18} /> },
  'Informe': { bg: 'rgba(236,72,153,0.12)', text: '#ec4899', icon: <FileText weight="duotone" size={18} /> },
  'Checklist': { bg: 'rgba(20,184,166,0.12)', text: '#14b8a6', icon: <ClipboardText weight="duotone" size={18} /> },
  'Iluminación': { bg: 'rgba(234,179,8,0.12)', text: '#eab308', icon: <Lightbulb weight="duotone" size={18} /> },
  'Permiso': { bg: 'rgba(37,99,235,0.12)', text: '#2563eb', icon: <HardHat weight="duotone" size={18} /> },
  'Eval. Riesgo': { bg: 'rgba(239, 68, 68, 0.12)', text: '#ef4444', icon: <Shield weight="duotone" size={18} /> }
};

const personalDataObj = safeGetLocalStorage<Record<string, any>>('personalData', {});
const userCountry = personalDataObj.country?.toLowerCase() || 'argentina';

const getRegSub = (module: string): string => {
  const norms: any = getCountryNormativa(userCountry);
  return norms[module] || 'Referencia Normativa Local';
};

const quickLinks: QuickLink[] = [
{ to: '/ai-advisor', icon: <Robot weight="duotone" size={26} />, logoSrc: '/logos/asistente-ia.png', label: 'Asesor IA', sub: 'Consultas, normativa y análisis con IA', color: '#a855f7', bg: 'rgba(168,85,247,0.1)', premium: true, category: 'ia', featured: true, badge: 'IA', norm: 'ISO 45001' },
{ to: '/ats', icon: <ShieldCheck weight="duotone" size={26} />, logoSrc: '/logos/ats.png', label: 'ATS', sub: 'Análisis de Trabajo Seguro — IPERC', color: '#10b981', bg: 'rgba(16,185,129,0.1)', premium: true, category: 'docs', featured: true, norm: 'ISO 45001' },
{ to: '/audit', icon: <ClipboardText weight="duotone" size={26} />, logoSrc: '/logos/auditoria.png', label: 'Auditorías', sub: 'Auditorías internas ISO 45001 / EHS', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)', premium: true, category: 'management', norm: 'ISO 45001' },
{ to: '/ai-camera-manager', icon: <Camera weight="duotone" size={26} />, logoSrc: '/logos/camara-ia.png', label: 'Cámara IA', sub: 'Detección de EPP en tiempo real', color: '#0ea5e9', bg: 'rgba(14,165,233,0.1)', premium: true, category: 'ia', featured: true, badge: 'IA', norm: 'ISO 45001' },
{ to: '/capa', icon: <CheckCircle weight="duotone" size={26} />, logoSrc: '/logos/capa.png', label: 'CAPA', sub: 'Acciones Correctivas, Preventivas y de Mejora', color: '#10b981', bg: 'rgba(16,185,129,0.1)', premium: true, category: 'management', norm: 'ISO 9001' },
{ to: '/training-management', icon: <Users weight="duotone" size={26} />, logoSrc: '/logos/capacitar.png', label: 'Capacitar', sub: 'Gestión de Capacitaciones y Asistencia', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)', premium: true, category: 'management', norm: 'ISO 45001' },
{ to: '/fire-load', icon: <Fire weight="duotone" size={26} />, logoSrc: '/logos/carga-fuego.png', label: 'Carga Fuego', sub: 'Estudio Oficial Dec. 351/79 Anexo VII — Madera Eq., RF y Extintores', color: '#f97316', bg: 'rgba(249,115,22,0.1)', premium: true, category: 'specific', featured: true, badge: 'Dec. 351/79', norm: 'Dec. 351/79' },
{ to: '/toolbox-talk', icon: <ChatText weight="duotone" size={26} />, logoSrc: '/logos/charlas-5-min.png', label: 'Charlas 5 Min', sub: 'Toolbox Talks — Registro y Firmas Digitales', color: '#0052CC', bg: 'rgba(0,82,204,0.1)', premium: true, category: 'management', featured: true, badge: 'Nuevo', norm: 'ISO 45001' },
{ to: '/checklists', icon: <ClipboardText weight="duotone" size={26} />, logoSrc: '/logos/checklists.png', label: 'Checklists', sub: 'Inspección de Herramientas, Equipos y Áreas', color: '#14b8a6', bg: 'rgba(20,184,166,0.1)', premium: true, category: 'docs', norm: 'ISO 45001' },
{ to: '/ppe-tracker', icon: <HardHat weight="duotone" size={26} />, logoSrc: '/logos/control-epp.png', label: 'Control EPP', sub: 'Constancia Oficial Res. 299/11 y Trazabilidad AR', color: '#10b981', bg: 'rgba(16,185,129,0.08)', premium: true, category: 'management', featured: true, badge: 'Res. 299/11', norm: 'Res. 299/11' },
{ to: '/ergonomics', icon: <PersonArmsSpread weight="duotone" size={26} />, logoSrc: '/logos/ergonomia.png', label: 'Ergonomía', sub: 'Protocolo Oficial Planillas 1 y 2 — Res. SRT 886/15', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)', premium: true, category: 'specific', featured: true, badge: 'Res. 886/15', norm: 'Res. 886/15' },
{ to: '/confined-space', icon: <Tent weight="duotone" size={26} />, logoSrc: '/logos/espacios-confinados.png', label: 'Espacios Confinados', sub: 'Permiso Oficial PTSEC Res. SRT 953/10, Monitoreo Gases y LOTO', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', premium: true, category: 'critical', featured: true, badge: 'Res. SRT 953/10', norm: 'Res. SRT 953/10' },
{ to: '/thermal-stress', icon: <ThermometerHot weight="duotone" size={26} />, logoSrc: '/logos/estres-termico.png', label: 'Estrés Térmico', sub: 'Protocolo Oficial Carga Térmica (TGBH) y Frío — Res. 295/03 y SRT 30/23', color: '#f97316', bg: 'rgba(249,115,22,0.1)', premium: true, category: 'specific', featured: true, badge: 'Res. 295/03 & 30/23', norm: 'Res. 295/03' },
{ to: '/extinguisher-ai', icon: <Fire weight="duotone" size={26} />, logoSrc: '/logos/extintores-ia.png', label: 'Extintores IA', sub: 'Identificación y diagnóstico con IA', color: '#dc2626', bg: 'rgba(220,38,38,0.1)', premium: true, category: 'ia', badge: 'IA', norm: 'NFPA 10' },
{ to: '/lighting', icon: <Lightbulb weight="duotone" size={26} />, logoSrc: '/logos/iluminacion.png', label: 'Iluminación', sub: 'Protocolo Oficial Luxometría — Res. SRT 84/12', color: '#eab308', bg: 'rgba(234,179,8,0.1)', premium: true, category: 'specific', featured: true, badge: 'Res. 84/12', norm: 'Res. 84/12' },
{ to: '/reports', icon: <Scroll weight="duotone" size={26} />, logoSrc: '/logos/informes.png', label: 'Informes', sub: 'Informes Técnicos y Memorias de Cálculo', color: '#ec4899', bg: 'rgba(236,72,153,0.1)', premium: true, category: 'docs', norm: 'ISO 45001' },
{ to: '/accident-investigation', icon: <Siren weight="duotone" size={26} />, logoSrc: '/logos/investigacion.png', label: 'Investigación', sub: 'Árbol de Causas y Análisis de Accidentes', color: '#ef4444', bg: 'rgba(239,68,68,0.1)', premium: true, category: 'management', norm: 'ISO 45001' },
{ to: '/safety-kpis', icon: <ChartPieSlice weight="duotone" size={26} />, logoSrc: '/logos/kpis-seguridad.png', label: 'KPIs Seguridad', sub: 'IF, IG, IA — Indicadores de Siniestralidad', color: '#ef4444', bg: 'rgba(239,68,68,0.1)', premium: true, category: 'management', featured: true, badge: 'Nuevo', norm: 'ISO 45001' },
{ to: '/legislation', icon: <Gavel weight="duotone" size={26} />, logoSrc: '/logos/legislacion.png', label: 'Legislación', sub: 'Normativa actualizada por país y sector', color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)', premium: true, category: 'docs', norm: 'Legal' },
{ to: '/loto', icon: <Lock weight="duotone" size={26} />, logoSrc: '/logos/loto.png', label: 'LOTO', sub: 'Bloqueo y Etiquetado — Dec. 351/79 (5 Reglas de Oro) y OSHA 1910', color: '#dc2626', bg: 'rgba(220,38,38,0.1)', premium: true, category: 'critical', featured: true, badge: 'Dec. 351 & OSHA', norm: 'Dec. 351/79' },
{ to: '/risk-maps-history', icon: <MapTrifold weight="duotone" size={26} />, logoSrc: '/logos/mapas.png', label: 'Mapas', sub: 'Mapas de Riesgos y Planos de Evacuación', color: '#10b981', bg: 'rgba(16,185,129,0.1)', premium: true, category: 'docs', norm: 'ISO 31000' },
{ to: '/extintores', icon: <Fire weight="duotone" size={26} />, logoSrc: '/logos/matafuegos.png', label: 'Matafuegos', sub: 'Inventario, Recarga y Vencimientos', color: '#dc2626', bg: 'rgba(220,38,38,0.1)', premium: true, category: 'management', norm: 'NFPA 10' },
{ to: '/mensajes', icon: <ChatText weight="duotone" size={26} />, logoSrc: '/logos/mensajeria-pro.png', label: 'Mensajería Pro', sub: 'Chat entre profesionales H&S', color: '#10b981', bg: 'rgba(16,185,129,0.1)', premium: true, category: 'management', badge: 'PRO', norm: 'ISO 45001' },
{ to: '/environmental', icon: <Droplets weight="duotone" size={26} />, logoSrc: '/logos/medio-ambiente.png', label: 'Medio Ambiente', sub: 'Monitoreo Ambiental — ISO 14001', color: '#0ea5e9', bg: 'rgba(14,165,233,0.1)', premium: true, category: 'specific', norm: 'ISO 14001' },
{ to: '/work-permit', icon: <Key weight="duotone" size={26} />, logoSrc: '/logos/permisos-trabajo.png', label: 'Permisos', sub: 'Permisos de Trabajo en Tareas de Alto Riesgo', color: '#2563eb', bg: 'rgba(37,99,235,0.1)', premium: true, category: 'critical', featured: true, norm: 'ISO 45001' },
{ to: '/ai-general-camera-manager', icon: <ShieldWarning weight="duotone" size={26} />, logoSrc: '/logos/riesgos-ia.png', label: 'Riesgos IA', sub: 'Detección de riesgos en el entorno con IA', color: '#f43f5e', bg: 'rgba(244,63,94,0.1)', premium: true, category: 'ia', badge: 'IA', norm: 'ISO 31000' },
{ to: '/noise-assessment', icon: <SpeakerHigh weight="duotone" size={26} />, logoSrc: '/logos/ruido.png', label: 'Ruido', sub: 'Protocolo Oficial Ruido Laboral — Res. SRT 85/12', color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)', premium: true, category: 'specific', featured: true, badge: 'Res. 85/12', norm: 'Res. 85/12' },
{ to: '/asset-scanner', icon: <Camera weight="duotone" size={26} />, logoSrc: '/logos/escaner-qr.png', label: 'Escáner QR', sub: 'Control de activos con códigos QR', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)', premium: true, category: 'management', badge: 'PRO', norm: 'ISO 45001' },
{ to: '/chemical-safety', icon: <Flask weight="duotone" size={26} />, logoSrc: '/logos/seguridad-quimica.png', label: 'Seguridad Química', sub: 'Estudio Oficial Contaminantes Res. 295/03 Anexo IV & SGA Res. 801/15', color: '#ec4899', bg: 'rgba(236,72,153,0.1)', premium: true, category: 'specific', featured: true, badge: 'Res. 295/03 & 801/15', norm: 'Res. 295/03' },
{ to: '/drills', icon: <Siren weight="duotone" size={26} />, logoSrc: '/logos/simulacros.png', label: 'Simulacros', sub: 'Actas, Planillas y Estadísticas de Simulacros', color: '#ef4444', bg: 'rgba(239,68,68,0.1)', premium: true, category: 'management', norm: 'ISO 45001' },
{ to: '/stop-cards', icon: <Warning weight="duotone" size={26} />, logoSrc: '/logos/tarjetas-stop.png', label: 'Tarjetas STOP', sub: 'Observaciones Preventivas en Campo', color: '#ef4444', bg: 'rgba(239,68,68,0.1)', premium: true, category: 'management', norm: 'ISO 45001' },
{ to: '/working-at-height', icon: <HardHat weight="duotone" size={26} />, logoSrc: '/logos/trabajo-en-altura.png', label: 'Trabajo en Altura', sub: 'Permiso Oficial PTSA Res. SRT 61/23, Cálculo DLC y Anclaje 22 kN', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', premium: true, category: 'critical', featured: true, badge: 'Res. SRT 61/23', norm: 'Res. SRT 61/23' },
{ to: '/lifting-form', icon: <Crane weight="duotone" size={26} />, logoSrc: '/logos/izaje-gruas.png', label: 'Izaje y Grúas', sub: 'Plan de Izaje, Riggers y Pre-check de Grúas', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', premium: true, category: 'critical', norm: 'ASME B30' },
{ to: '/fleet-form', icon: <Truck weight="duotone" size={26} />, logoSrc: '/logos/flota-cargas.png', label: 'Flota y Cargas (Líquidas / Tubulares)', sub: 'Checklist Cisternas (Petróleo, Gasolina, Agua) y Material Tubular — Ley 24.449', color: '#0ea5e9', bg: 'rgba(14,165,233,0.1)', premium: true, category: 'management', norm: 'Ley 24.449 / ISO 39001' },
{ to: '/evacuation-history', icon: <Timer weight="duotone" size={26} />, logoSrc: '/logos/simulador-evacuacion.png', label: 'Simulador de Evacuación', sub: 'Simulación de Tiempos de Evacuación', color: '#ec4899', bg: 'rgba(236,72,153,0.1)', premium: true, category: 'specific', norm: 'NFPA 101' },
{ to: '/legajos', icon: <FileText weight="duotone" size={26} />, logoSrc: '/logos/legajos-tecnicos.png', label: 'Legajos Técnicos', sub: 'Legajos Profesionales — Dec. 351/79', color: '#eab308', bg: 'rgba(234,179,8,0.1)', premium: true, category: 'management', featured: true, badge: 'Nuevo', norm: 'Dec. 351' },
{ to: '/medical', icon: <Activity weight="duotone" size={26} />, logoSrc: '/logos/aptitudes-medicas.png', label: 'Aptitudes Médicas', sub: 'Preocupacionales, Periódicos y Egreso', color: '#10b981', bg: 'rgba(16,185,129,0.1)', premium: true, category: 'management', featured: true, badge: 'Nuevo', norm: 'Res. 37/10' },
{ to: '/alcohol-drug-control', icon: <ShieldCheck weight="duotone" size={26} />, logoSrc: '/logos/alcoholemia-drogas.png', label: 'Alcoholemia y Drogas (P.S.A.)', sub: 'Matriz Cuatrimestral P.S.A. — Positivos / Negativos', color: '#059669', bg: 'rgba(5,150,105,0.1)', premium: true, category: 'management', featured: true, badge: 'Nuevo', norm: 'P.S.A. / Ley 24.449' },
{ to: '/incident-heatmap', icon: <MapTrifold weight="duotone" size={26} />, logoSrc: '/logos/mapa-calor.png', label: 'Mapa Calor', sub: 'Mapa de Calor de Incidentes y Accidentes', color: '#f97316', bg: 'rgba(249,115,22,0.1)', premium: true, category: 'management', featured: true, badge: 'Nuevo', norm: 'ISO 31000' },
{ to: '/emergency-plan', icon: <Siren weight="duotone" size={26} />, logoSrc: '/logos/plan-emergencias.png', label: 'Plan de Emergencias', sub: 'Brigadas, Roles y Plan de Respuesta', color: '#ef4444', bg: 'rgba(239,68,68,0.1)', premium: true, category: 'management', featured: true, badge: 'Nuevo', norm: 'Ley 19587' },
{ to: '/contractor-matrix', icon: <Users weight="duotone" size={26} />, logoSrc: '/logos/matriz-contratistas.png', label: 'Matriz Contratistas', sub: 'Homologación y Garita de Contratistas', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)', premium: true, category: 'management', featured: true, badge: 'Nuevo', norm: 'Ley 19587' },
{ to: '/grounding', icon: <Lightning weight="duotone" size={26} />, logoSrc: '/logos/puesta-tierra.png', label: 'Puesta a Tierra', sub: 'Protocolo Oficial de PAT y Masas — Res. SRT 900/15', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', premium: true, category: 'critical', featured: true, badge: 'Res. 900', norm: 'Res. 900/15' },
{ to: '/rgrl', icon: <ClipboardText weight="duotone" size={26} />, logoSrc: '/logos/rgrl.png', label: 'RGRL Anual', sub: 'Relevamiento General de Riesgos Laborales — Res. SRT 463/09, 529/09 y 74/10', color: '#2563eb', bg: 'rgba(37,99,235,0.1)', premium: true, category: 'management', featured: true, badge: 'Res. SRT 463', norm: 'Res. SRT 463/09' },
{ to: '/rar', icon: <Activity weight="duotone" size={26} />, logoSrc: '/logos/nomina-rar.png', label: 'Nómina RAR', sub: 'Agentes de Riesgo SRT y Cancerígenos — Res. SRT 37/10 y 81/19', color: '#10b981', bg: 'rgba(16,185,129,0.1)', premium: true, category: 'management', featured: true, badge: 'Res. SRT 37', norm: 'Res. SRT 37/10' },

// 8 Nuevos Módulos Suite Integral
{ to: '/hot-work', icon: <Fire weight="duotone" size={26} />, logoSrc: '/logos/trabajo-en-caliente.png', label: 'Trabajo en Caliente', sub: 'Permiso Oficial NFPA 51B, Radio 11m, LEL y Vigía de Fuego', color: '#ef4444', bg: 'rgba(239,68,68,0.1)', premium: true, category: 'critical', featured: true, badge: 'NFPA 51B', norm: 'NFPA 51B' },
{ to: '/construction-safety-program', icon: <HardHat weight="duotone" size={26} />, logoSrc: '/logos/programa-seguridad-obra.png', label: 'Programa de Seguridad Obra', sub: 'Confección Reglamentaria ART — Dec. 911/96 y Res. SRT 51/97, 35/98', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', premium: true, category: 'specific', featured: true, badge: 'Dec. 911/96', norm: 'Dec. 911/96' },
{ to: '/hazardous-waste', icon: <Flask weight="duotone" size={26} />, logoSrc: '/logos/residuos-peligrosos.png', label: 'Residuos Peligrosos', sub: 'Libro Oficial, Corrientes Y/R, Acopio y Manifiestos — Ley 24.051', color: '#14b8a6', bg: 'rgba(20,184,166,0.1)', premium: true, category: 'specific', featured: true, badge: 'Ley 24.051', norm: 'Ley 24.051' },
{ to: '/excavations', icon: <Warning weight="duotone" size={26} />, logoSrc: '/logos/excavaciones-zanjas.png', label: 'Excavaciones y Zanjas', sub: 'Estabilidad de Taludes (A, B, C), Entibados >1.2m — Dec. 911/96 & OSHA 1926', color: '#d97706', bg: 'rgba(217,119,6,0.1)', premium: true, category: 'critical', featured: true, badge: 'Dec. 911/96', norm: 'Dec. 911/96' },
{ to: '/atex', icon: <Lightning weight="duotone" size={26} />, logoSrc: '/logos/atmosferas-explosivas.png', label: 'Atmósferas Explosivas (ATEX)', sub: 'Zonificación 0, 1, 2 / 20, 21, 22 e Inventario Equipos Ex — IEC 60079', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', premium: true, category: 'specific', featured: true, badge: 'IEC 60079', norm: 'IEC 60079' },
{ to: '/first-aid-aed', icon: <Activity weight="duotone" size={26} />, logoSrc: '/logos/primeros-auxilios.png', label: 'Primeros Auxilios y DEA', sub: 'Cardioprotección Ley 27.159, Botiquines y Atenciones Menores', color: '#ef4444', bg: 'rgba(239,68,68,0.1)', premium: true, category: 'management', featured: true, badge: 'Ley 27.159', norm: 'Ley 27.159' },
{ to: '/arc-flash', icon: <Lightning weight="duotone" size={26} />, logoSrc: '/logos/arco-electrico.png', label: 'Arco Eléctrico (Arc Flash)', sub: 'Cálculo de Energía Incidente (cal/cm²), EPP y Tensión — NFPA 70E & Res. SRT 3068/14', color: '#eab308', bg: 'rgba(234,179,8,0.1)', premium: true, category: 'critical', featured: true, badge: 'NFPA 70E', norm: 'NFPA 70E' },
{ to: '/industrial-environment', icon: <Droplets weight="duotone" size={26} />, logoSrc: '/logos/efluentes-emisiones.png', label: 'Efluentes y Emisiones', sub: 'Monitoreo Ambiental en Chimeneas y Vertidos — Ley 25.675 & Dec. 351/79', color: '#0d9488', bg: 'rgba(13,148,136,0.1)', premium: true, category: 'specific', featured: true, badge: 'Ley 25.675', norm: 'Ley 25.675' },
{ to: '/forklifts', icon: <Truck weight="duotone" size={26} />, logoSrc: '/logos/autoelevadores.png', label: 'Autoelevadores (SRT 960)', sub: 'Carnet Anexo I, Check Pre-op y Mantenimiento — Res. SRT 960/15', color: '#d97706', bg: 'rgba(217,119,6,0.1)', premium: true, category: 'critical', featured: true, badge: 'Res. 960/15', norm: 'Res. SRT 960/15' },
{ to: '/operations-control', icon: <Truck weight="duotone" size={26} />, logoSrc: '/logos/hidrogruas-operaciones.png', label: 'Hidrogrúas, Tanques, Izaje y Calibración', sub: 'Tablero de Vencimientos: Tanques Cisterna, Hidrogrúas, Eslingas/Grilletes, Carnets Chofer e Instrumental', color: '#0284c7', bg: 'rgba(2,132,199,0.1)', premium: true, category: 'critical', featured: true, badge: 'Nuevo', norm: 'ASME B30 / Ley 24.449' },
{ to: '/legal-matrix', icon: <Gavel weight="duotone" size={26} />, logoSrc: '/logos/matriz-legal.png', label: 'Matriz Legal (ISO 45001)', sub: 'Evaluación de Conformidad Legal — ISO 45001 Cl. 9.1.2 & Ley 19.587', color: '#2563eb', bg: 'rgba(37,99,235,0.1)', premium: true, category: 'management', featured: true, badge: 'ISO 45001', norm: 'ISO 45001' },
{ to: '/ventilation', icon: <Wind weight="duotone" size={26} />, logoSrc: '/logos/ventilacion.png', label: 'Ventilación (Dec. 351)', sub: 'Cálculo de Caudales y Renovaciones — Dec. 351/79 Cap. 11 y Anexo III', color: '#0d9488', bg: 'rgba(13,148,136,0.1)', premium: true, category: 'specific', featured: true, badge: 'Dec. 351/79', norm: 'Dec. 351/79' },
{ to: '/pts', icon: <FileText weight="duotone" size={26} />, logoSrc: '/logos/procedimientos-pts.png', label: 'Procedimientos (PTS)', sub: 'Biblioteca y Generador de POETS/SOP — ISO 45001 y Ley 19.587', color: '#6366f1', bg: 'rgba(99,102,241,0.1)', premium: true, category: 'docs', featured: true, badge: 'ISO 45001', norm: 'ISO 45001' },
{ to: '/racks', icon: <Package weight="duotone" size={26} />, logoSrc: '/logos/racks.png', label: 'Racks (IRAM 38500)', sub: 'Inspección de Estanterías y Deformaciones — IRAM 38500 y EN 15635', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', premium: true, category: 'critical', featured: true, badge: 'IRAM 38500', norm: 'IRAM 38500' },
{ to: '/dossier', icon: <Archive weight="duotone" size={26} />, logoSrc: '/logos/dossier-zip.png', label: 'Dossier ZIP', sub: 'Exportador de Legajo Único en ZIP para ART y Auditorías', color: '#6366f1', bg: 'rgba(99,102,241,0.1)', premium: true, category: 'docs', featured: true, badge: 'ZIP', norm: 'ART / SRT' }].
sort((a, b) => a.label.localeCompare(b.label, 'es-AR'));

// Counter hook
function useCounter(target: number, duration = 1800): number {
  const [count, setCount] = React.useState(0);
  React.useEffect(() => {
    let start = 0;
    const step = Math.ceil(target / (duration / 30));
    const timer = setInterval(() => {
      start += step;
      if (start >= target) {setCount(target);clearInterval(timer);} else
      setCount(start);
    }, 30);
    return () => clearInterval(timer);
  }, [target, duration]);
  return count;
}

interface CounterItemProps {
  value: number;
  label: string;
  suffix?: string;
}

const CounterItem: React.FC<CounterItemProps> = ({ value, label, suffix = '' }) => {
  const count = useCounter(value);
  return (
    <div className="text-center">
      <div className="text-[1.8rem] font-[900] text-[var(--color-hero-text)] leading-tight">
        {count.toLocaleString('es-AR')}{suffix}
      </div>
      <div className="text-[0.72rem] text-[var(--color-hero-subtext)] font-[600] mt-[0.2rem]">{label}</div>
    </div>);

};

// Typewriter hook for hero headline
function useTypewriter(words: string[], speed = 80, pause = 2000) {
  const [displayed, setDisplayed] = React.useState('');
  const [wordIdx, setWordIdx] = React.useState(0);
  const [charIdx, setCharIdx] = React.useState(0);
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    const current = words[wordIdx];
    if (!deleting && charIdx < current.length) {
      const t = setTimeout(() => setCharIdx((c) => c + 1), speed);
      return () => clearTimeout(t);
    }
    if (!deleting && charIdx === current.length) {
      const t = setTimeout(() => setDeleting(true), pause);
      return () => clearTimeout(t);
    }
    if (deleting && charIdx > 0) {
      const t = setTimeout(() => setCharIdx((c) => c - 1), speed / 2);
      return () => clearTimeout(t);
    }
    if (deleting && charIdx === 0) {
      setDeleting(false);
      setWordIdx((w) => (w + 1) % words.length);
    }
  }, [charIdx, deleting, wordIdx, words, speed, pause]);

  React.useEffect(() => {
    setDisplayed(words[wordIdx].slice(0, charIdx));
  }, [charIdx, wordIdx, words]);

  return displayed;
}

export default function Home(): React.ReactElement {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth() as {currentUser: FirebaseUser | null;};
  const { syncPulse } = useSync();
  const { isPro, daysRemaining, loading: paywallLoading } = usePaywall();
  const { t, language, selectedFramework, countryNorms, adaptText } = useLanguage();

  const heroWords = ['ATS', 'Carga de Fuego', 'Auditorías', 'Matrices de Riesgo', 'Capacitaciones'];
  const typedWord = useTypewriter(heroWords);

  const [isSubscribed, setIsSubscribed] = useState<boolean>(false);
  const [daysLeft, setDaysLeft] = useState<number | typeof Infinity | null>(null);
  const [isInspectorMode, setIsInspectorMode] = useState<boolean>(() => {
    return localStorage.getItem('inspector_mode') === 'true';
  });

  const [isAppDark, setIsAppDark] = useState<boolean>(() => {
    return document.documentElement.classList.contains('dark');
  });

  useEffect(() => {
    const syncTheme = () => {
      setIsAppDark(document.documentElement.classList.contains('dark'));
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const toggleAppTheme = () => {
    const nextDark = !isAppDark;
    document.documentElement.classList.toggle('dark', nextDark);
    try {
      localStorage.setItem('theme', nextDark ? 'dark' : 'light');
      localStorage.setItem('hys_landing_theme', nextDark ? 'dark' : 'light');
    } catch { /* ignore */ }
    setIsAppDark(nextDark);
  };

  const handleToggleInspectorMode = () => {
    setIsInspectorMode(prev => {
      const next = !prev;
      localStorage.setItem('inspector_mode', String(next));
      return next;
    });
  };

  const localizedQuickLinks = useMemo(() => {
    return quickLinks.map((link) => ({
      ...link,
      label: adaptText(link.label),
      sub: adaptText(link.sub),
      badge: link.badge ? adaptText(link.badge) : undefined,
      norm: link.norm === 'Legal' ? countryNorms.general : (link.norm ? adaptText(link.norm) : undefined)
    }));
  }, [language, selectedFramework, countryNorms, adaptText]);

  const filteredQuickLinks = useMemo(() => {
    if (!isInspectorMode) return localizedQuickLinks;
    const allowed = ['/ats', '/checklists', '/work-permit', '/ai-camera-manager', '/ai-general-camera-manager'];
    return localizedQuickLinks.filter(link => allowed.includes(link.to));
  }, [isInspectorMode, localizedQuickLinks]);

  const [stats, setStats] = useState<StatItem[]>([
  { label: 'Accidentes', value: 0, icon: <Siren weight="duotone" />, color: '#ef4444', grad: 'linear-gradient(135deg,#ef4444,#b91c1c)', key: 'accident_history' },
  { label: 'ATS', value: 0, icon: <ShieldCheck weight="duotone" />, color: '#10b981', grad: 'linear-gradient(135deg,#10b981,#059669)', key: 'ats_history' },
  { label: 'Carga Fuego', value: 0, icon: <Fire weight="duotone" />, color: '#f97316', grad: 'linear-gradient(135deg,#f97316,#ea580c)', key: 'fireload_history' },
  { label: 'Checklists', value: 0, icon: <ClipboardText weight="duotone" />, color: '#14b8a6', grad: 'linear-gradient(135deg,#14b8a6,#0d9488)', key: 'tool_checklists_history' },
  { label: 'Iluminación', value: 0, icon: <Lightbulb weight="duotone" />, color: '#eab308', grad: 'linear-gradient(135deg,#eab308,#ca8a04)', key: 'lighting_history' },
  { label: 'Informes', value: 0, icon: <Scroll weight="duotone" />, color: '#ec4899', grad: 'linear-gradient(135deg,#ec4899,#db2777)', key: 'reports_history' },
  { label: 'Inspecciones', value: 0, icon: <ClipboardText weight="duotone" />, color: '#3b82f6', grad: 'linear-gradient(135deg,#3b82f6,#2563eb)', key: 'inspections_history' },
  { label: 'Matrices', value: 0, icon: <Warning weight="duotone" />, color: '#8b5cf6', grad: 'linear-gradient(135deg,#8b5cf6,#7c3aed)', key: 'risk_matrix_history' },
  { label: 'Permisos', value: 0, icon: <Key weight="duotone" />, color: '#2563eb', grad: 'linear-gradient(135deg,#2563eb,#1d4ed8)', key: 'work_permits_history' }]
  );
  const [recentWorks, setRecentWorks] = useState<WorkItem[]>([]);
  const [userName, setUserName] = useState<string>('Profesional');
  const [dailyInsight, setDailyInsight] = useState<DailyInsight | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isMobile, setIsMobile] = useState(false);
  const [isHeroExpanded, setIsHeroExpanded] = useState(false);
  const [recentModulePaths, setRecentModulePaths] = useState<Set<string>>(new Set());
  const [moduleCounts, setModuleCounts] = useState<Record<string, number>>({});
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('user_favorite_modules');
      return saved ? JSON.parse(saved) : ['/ats', '/work-permit', '/checklists', '/extintores'];
    } catch {
      return ['/ats', '/work-permit', '/checklists', '/extintores'];
    }
  });

  const toggleFavorite = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    e.stopPropagation();
    setFavorites(prev => {
      const updated = prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path];
      try {
        localStorage.setItem('user_favorite_modules', JSON.stringify(updated));
      } catch (err) {
        console.error('Error saving favorites:', err);
      }
      return updated;
    });
  };

  const handleOpenModule = (e: React.MouseEvent, path: string) => {
    // Si hicieron clic en el botón de favorito (estrella), no navegar
    if ((e.target as HTMLElement)?.closest('[data-fav-btn="true"]')) {
      return;
    }
    if (!paywallLoading && !isPro) {
      const publicPaths = ['/calculadoras', '/legislation', '/subscribe', '/profile', '/settings'];
      const isPublicOrTrial = isFreeTrialModule(path) || publicPaths.includes(path);
      if (!isPublicOrTrial) {
        const targetMod = quickLinks.find((m) => m.to === path);
        const reason = targetMod?.category === 'ia' ? 'ai' : 'module';
        window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason } }));
        return;
      }
    }
    navigate(path);
  };

  const categories = useMemo(() => {
    const cats = new Set(filteredQuickLinks.map(l => l.category));
    return Array.from(cats);
  }, [filteredQuickLinks]);

  const handleRecentWorkClick = (type: string) => {
    const typeRoutes: Record<string, string> = {
      'ATS': '/ats',
      'Carga Fuego': '/fire-load',
      'Inspección': '/history',
      'Matriz': '/risk-matrix-history',
      'Informe': '/reports',
      'Checklist': '/checklists',
      'Iluminación': '/lighting',
      'Permiso': '/work-permit',
      'Eval. Riesgo': '/risk-assessment-history',
      'Accidente': '/accident-investigation'
    };
    const route = typeRoutes[type] || '/';
    navigate(route);
  };

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      if (!currentUser) {
        setUserName('Profesional');
        setIsSubscribed(false);
        setDaysLeft(null);
        setStats((prev) => prev.map((s) => ({ ...s, value: 0 })));
        setRecentWorks([]);
        return;
      }

      const parsed = safeGetLocalStorage<Record<string, any>>('personalData', {});
      if (parsed.name || parsed.profession) {
        let name = parsed.name || 'Profesional';
        if (parsed.profession) {
          const prof = parsed.profession.toLowerCase();
          if (prof.includes('lic')) name = `Lic. ${name}`; else
          if (prof.includes('téc')) name = `Téc. ${name}`; else
          if (prof.includes('ing')) name = `Ing. ${name}`;
        }
        setUserName(name);
      }

      setIsSubscribed(isPro);
      setDaysLeft(daysRemaining);
    }

    const loadStats = (): void => {
      const newStats = stats.map((stat) => {
        try {
          const raw = localStorage.getItem(stat.key);
          const list = safeJsonParse<any[]>(raw, []);
          const count = Array.isArray(list) ? list.length : 0;
          return { ...stat, value: count };
        } catch (e) {
          console.error(`[HOME] Error parsing ${stat.key}:`, e);
          return { ...stat, value: 0 };
        }
      });
      setStats(newStats);
    };

    const loadRecent = (): void => {
      try {
        const safeParse = (key: string) => {
          try {
            return JSON.parse(localStorage.getItem(key) || '[]');
          } catch (e) {
            return [];
          }
        };

        const ats = safeParse('ats_history');
        const fire = safeParse('fireload_history');
        const insp = safeParse('inspections_history');
        const matrix = safeParse('risk_matrix_history');
        const reports = safeParse('reports_history');
        const tools = safeParse('tool_checklists_history');
        const lighting = safeParse('lighting_history');
        const accidents = safeParse('accident_history');
        const permits = safeParse('work_permits_history');
        const riskAssessments = safeParse('risk_assessment_history');

        const combined: any[] = [
        ...ats.map((a: any) => ({ id: a.id, title: a.empresa, subtitle: a.obra, date: a.fecha, type: 'ATS' })),
        ...fire.map((f: any) => ({ id: f.id, title: f.empresa, subtitle: f.sector, date: f.createdAt, type: 'Carga Fuego' })),
        ...insp.map((i: any) => ({ id: i.id, title: i.name, subtitle: i.location, date: i.date, type: 'Inspección' })),
        ...matrix.map((m: any) => ({ id: m.id, title: m.name, subtitle: m.location, date: m.createdAt, type: 'Matriz' })),
        ...reports.map((r: any) => ({ id: r.id, title: r.title, subtitle: r.company, date: r.createdAt, type: 'Informe' })),
        ...tools.map((t: any) => ({ id: t.id, title: t.equipo, subtitle: t.empresa, date: t.fecha, type: 'Checklist' })),
        ...lighting.map((l: any) => ({ id: l.id, title: l.empresa, subtitle: l.sector, date: l.date, type: 'Iluminación' })),
        ...permits.map((p: any) => ({ id: p.id, title: p.empresa, subtitle: p.obra, date: p.createdAt, type: 'Permiso' })),
        ...riskAssessments.map((r: any) => ({ id: r.id, title: r.name, subtitle: r.location, date: r.date || r.createdAt, type: 'Eval. Riesgo' })),
        ...accidents.map((acc: any) => ({ id: acc.id, title: acc.victimaNombre, subtitle: acc.empresa, date: acc.date, type: 'Accidente' }))].

        filter((item) => item.date || item.fecha || item.createdAt).
        sort((a, b) => new Date(b.date || b.fecha || b.createdAt || 0).getTime() - new Date(a.date || a.fecha || a.createdAt || 0).getTime()).
        slice(0, 4);

        setRecentWorks(combined);
      } catch (error) {
        console.error('[HOME] Error loading recent works:', error);
        setRecentWorks([]);
      }
    };

    const CURATED_HOME_INSIGHTS: DailyInsight[] = [
      {
        category: "Trabajo en Altura • Res. SRT 61/23",
        title: "Verificación de Distancia Libre de Caída (DLC)",
        content: "Antes de autorizar tareas sobre 2 metros, validá que el punto de anclaje soporte 22 kN y que el amortiguador de impacto tenga margen suficiente sobre el nivel inferior."
      },
      {
        category: "Riesgo Eléctrico • Res. SRT 900/15",
        title: "Continuidad de Masas y Disyuntores Diferenciales",
        content: "En tableros de obra y planta, exigí prueba mensual del botón de test en diferenciales (≤ 30 mA) y protocolo vigente de puesta a tierra menor a 10 Ω."
      },
      {
        category: "Gestión de EPP • Res. SRT 299/11",
        title: "Trazabilidad de Certificación Sello S / IRAM",
        content: "Toda entrega de protección personal debe registrar lote, marca y certificación oficial en la planilla individual firmada por el trabajador para validez ante ART."
      },
      {
        category: "Protección Contra Incendios • Dec. 351/79",
        title: "Control de Carga de Fuego y Extintores",
        content: "Verificá que los matafuegos tengan control trimestral vigente, manómetro en zona operativa, precinto intacto y pasillo de acceso libre de obstrucciones."
      },
      {
        category: "Espacios Confinados • Res. SRT 953/10",
        title: "Monitoreo Atmosférico Previo al Ingreso",
        content: "Nunca autorices el ingreso sin medir primero Oxígeno (19.5% a 23.5%), LEL (< 10%) y gases tóxicos (CO / H2S), manteniendo vigía permanente en el exterior."
      },
      {
        category: "Bloqueo LOTO • Dec. 351/79 & OSHA 1910",
        title: "Las 5 Reglas de Oro en Mantenimiento",
        content: "Corte efectivo de fuente, bloqueo mecánico con candado personal, verificación de energía residual cero, puesta a tierra y señalización antes de intervenir equipos."
      }
    ];

    const loadDailyInsight = async (): Promise<void> => {
      const defaultInsight = CURATED_HOME_INSIGHTS[new Date().getDate() % CURATED_HOME_INSIGHTS.length];

      try {
        const today = new Date().toDateString();
        const cached = localStorage.getItem('daily_insight_cache');
        const parsedCache = safeJsonParse<{ date?: string; data?: any } | null>(cached, null);
        if (
          parsedCache &&
          parsedCache.date === today &&
          parsedCache.data &&
          parsedCache.data.title !== 'IA y Seguridad Laboral'
        ) {
          setDailyInsight(parsedCache.data);
          return;
        }

        const response = await apiFetch('/api/daily-insight', {
          method: 'POST'
        });
        if (response.ok) {
          const data = await response.json();
          const insightObj = data.insight || (data.title && data.content ? data : null);
          if (insightObj && insightObj.title !== 'IA y Seguridad Laboral') {
            setDailyInsight(insightObj);
            localStorage.setItem('daily_insight_cache', JSON.stringify({ date: today, data: insightObj }));
            return;
          }
        }

        setDailyInsight(defaultInsight);
        localStorage.setItem('daily_insight_cache', JSON.stringify({ date: today, data: defaultInsight }));
      } catch (err) {
        console.error("Error fetching daily insight:", err);
        setDailyInsight(defaultInsight);
      }
    };

    const loadModuleCounts = () => {
      const routeToKey: Record<string, string> = {
        '/ats': 'ats_history',
        '/fire-load': 'fireload_history',
        '/checklists': 'tool_checklists_history',
        '/lighting': 'lighting_history',
        '/reports': 'reports_history',
        '/work-permit': 'work_permits_history',
        '/accident-investigation': 'accident_history',
        '/extintores': 'extinguishers_inventory',
        '/capa': 'ehs_capa_db',
        '/audit': 'ehs_audits_db',
        '/confined-space': 'confined_space_permits_db',
        '/thermal-stress': 'thermal_history',
        '/noise-assessment': 'noise_assessments_db',
        '/chemical-safety': 'chemical_safety_db',
        '/drills': 'drills_history',
        '/stop-cards': 'stop_cards_history',
        '/working-at-height': 'working_height_permits_db',
        '/lifting-form': 'lifting_plans_db',
        '/fleet-form': 'fleet_inspections_db',
        '/training-management': 'training_history',
        '/toolbox-talk': 'ehs_toolbox_talks',
        '/evacuation-history': 'evacuation_simulator_db',
        '/medical': 'ehs_medical_db',
        '/alcohol-drug-control': 'ehs_alcohol_drug_db'
      };
      const counts: Record<string, number> = {};
      for (const [route, key] of Object.entries(routeToKey)) {
        try {
          const raw = localStorage.getItem(key);
          const list = safeJsonParse<any[]>(raw, []);
          counts[route] = Array.isArray(list) ? list.length : 0;
        } catch {
          counts[route] = 0;
        }
      }
      counts['/legajos'] = 0;
      setModuleCounts(counts);

      if (currentUser) {
        getDocs(collection(db, 'users', currentUser.uid, 'legajos'))
          .then((snapshot) => {
            setModuleCounts((prev) => ({
              ...prev,
              '/legajos': snapshot.size
            }));
          })
          .catch((err) => console.error("Error counting legajos:", err));
      }
    };

    loadStats();
    loadRecent();
    loadDailyInsight();
    loadModuleCounts();

    try {
      const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const typeToPath: Record<string, string> = {
        'ATS': '/ats', 'Carga Fuego': '/fire-load', 'Inspección': '/history',
        'Matriz': '/risk-matrix-history', 'Informe': '/reports',
        'Checklist': '/checklists', 'Iluminación': '/lighting',
        'Permiso': '/work-permit', 'Eval. Riesgo': '/risk-assessment-history',
        'Accidente': '/accident-investigation'
      };
      const recentPaths = new Set<string>();
      const safeParse2 = (key: string) => {try {return JSON.parse(localStorage.getItem(key) || '[]');} catch {return [];}};
      const allItems = [
      ...safeParse2('ats_history').map((a: any) => ({ date: a.fecha, type: 'ATS' })),
      ...safeParse2('fireload_history').map((f: any) => ({ date: f.createdAt, type: 'Carga Fuego' })),
      ...safeParse2('inspections_history').map((i: any) => ({ date: i.date, type: 'Inspección' })),
      ...safeParse2('risk_matrix_history').map((m: any) => ({ date: m.createdAt, type: 'Matriz' })),
      ...safeParse2('reports_history').map((r: any) => ({ date: r.createdAt, type: 'Informe' })),
      ...safeParse2('tool_checklists_history').map((t: any) => ({ date: t.fecha, type: 'Checklist' })),
      ...safeParse2('lighting_history').map((l: any) => ({ date: l.date, type: 'Iluminación' })),
      ...safeParse2('work_permits_history').map((p: any) => ({ date: p.createdAt, type: 'Permiso' })),
      ...safeParse2('risk_assessment_history').map((r: any) => ({ date: r.date || r.createdAt, type: 'Eval. Riesgo' })),
      ...safeParse2('accident_history').map((acc: any) => ({ date: acc.date, type: 'Accidente' }))];

      allItems.forEach((item) => {
        if (item.date && new Date(item.date).getTime() >= oneWeekAgo) {
          const path = typeToPath[item.type];
          if (path) recentPaths.add(path);
        }
      });
      setRecentModulePaths(recentPaths);
    } catch {/* silently ignore */}

    if (window.location.hash) {
      const id = window.location.hash.substring(1);
      setTimeout(() => {
        const element = document.getElementById(id);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' });
        }
      }, 500);
    }

    if (location.state?.scrollTo) {
      const targetId = `module-${location.state.scrollTo}`;
      setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'auto', block: 'center' });
        }
        // Limpiar location.state.scrollTo para que no vuelva a hacer scroll al actualizarse syncPulse
        navigate(location.pathname, { replace: true, state: {} });
      }, 100);
    }
  }, [syncPulse, currentUser, location]);

  if (!currentUser) {
    return (
      <AnimatedPage>
        <Suspense fallback={<div className="min-h-screen bg-[#020617] flex items-center justify-center text-white">Cargando...</div>}>
          <MarketingLanding
            onStart={() => navigate('/login', { state: { view: 'register' } })}
            onLogin={() => navigate('/login')}
          />
        </Suspense>
      </AnimatedPage>
    );
  }

  return (
    <AnimatedPage>
    <div className="page-transition pb-[4rem]">

        <div className="p-[clamp(7.5rem,_9.5vw,_8.5rem)_1.2rem_2rem] bg-[var(--color-hero-bg)] border-b border-[var(--color-border)] relative overflow-hidden">
          <CadGridWaveCanvas isDark={isAppDark} />
          <div className="relative z-[1] max-w-[1200px] m-[0_auto]">
            <div className="stagger-item animation-delay-[0.1s]">
              <div className="flex items-center justify-between gap-2 flex-wrap mb-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md">
                    <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                    <span className="font-mono text-[11px] font-bold text-[var(--color-text)] uppercase tracking-wider">{t('home.private_dashboard')}</span>
                  </div>
                  <div
                    onClick={() => navigate('/legislation')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] rounded-md cursor-pointer transition-colors"
                    title="Ver biblioteca legal del país activo"
                  >
                    <Gavel size={13} className="text-[var(--color-text-muted)]" weight="bold" />
                    <span className="font-mono text-[11px] font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">
                      {countryNorms.name} · {countryNorms.general} / {countryNorms.decree}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] font-mono text-[11px] font-semibold text-[var(--color-text-muted)]">
                    <CalendarBlank size={13} weight="bold" />
                    <span className="capitalize">
                      {new Date().toLocaleDateString('es-AR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={toggleAppTheme}
                    aria-label={isAppDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] font-mono text-[11px] font-bold text-[var(--color-text)] uppercase tracking-wider cursor-pointer transition-colors"
                  >
                    {isAppDark ? <Sun size={13} weight="bold" /> : <Moon size={13} weight="bold" />}
                    <span>{isAppDark ? 'Claro' : 'Oscuro'}</span>
                  </button>
                </div>
              </div>
              
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 bg-[var(--color-surface)] border border-[var(--color-border)] p-5 sm:p-6 rounded-lg relative overflow-hidden">
                <div className="flex items-center gap-4 sm:gap-5 relative z-[1] min-w-0">
                  <div className="w-[76px] sm:w-[96px] h-[52px] sm:h-[60px] bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg p-2 flex items-center justify-center shrink-0">
                    <img src="/logo.png?v=3" alt="Logo" className="w-full h-full object-contain" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1.5">
                      <span className="px-2 py-0.5 rounded font-mono bg-[#16A34A]/10 border border-[#16A34A]/30 text-[#16A34A] text-[10px] font-bold uppercase tracking-wider">
                        OPERATIVO / ACTIVO
                      </span>
                      {personalDataObj?.license && (
                        <span className="px-2 py-0.5 rounded font-mono bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] text-[10px] font-bold uppercase tracking-wider">
                          MAT. {personalDataObj.license}
                        </span>
                      )}
                    </div>
                    <h1
                      style={{ marginBottom: 0 }}
                      className="text-[clamp(1.35rem,_3.2vw,_1.95rem)] font-extrabold text-[var(--color-text)] m-0 leading-tight tracking-tight flex items-center gap-2 flex-wrap"
                    >
                      <span>{t('home.hello')}, {userName}</span>
                      {isSubscribed && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F59E0B]/15 border border-[#F59E0B]/40 font-mono text-[11px] font-bold text-[#D97706] dark:text-[#F59E0B]">
                          <Crown size={13} weight="fill" />
                          PRO
                        </span>
                      )}
                    </h1>
                    <p className="text-[var(--color-text-muted)] text-xs sm:text-sm m-[0.3rem_0_0] font-normal">
                      {t('home.subtitle')}
                    </p>
                  </div>
                </div>

                {/* Botonera de Creación Rápida 1-Clic en el Banner */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 relative z-[1] shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate('/ats')}
                    style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' }}
                    className="px-3.5 py-2.5 rounded-md border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-95 transition-all"
                  >
                    <ShieldCheck size={15} weight="bold" />
                    <span>+ Nuevo ATS</span>
                  </button>
                  {[
                    { label: '+ Checklist', to: '/checklists', icon: <ClipboardText size={15} weight="bold" /> },
                    { label: '+ Permiso', to: '/work-permit', icon: <Key size={15} weight="bold" /> },
                    { label: 'Consultor SRT', to: '/ai-advisor', icon: <Robot size={15} weight="bold" /> },
                  ].map((btn) => (
                    <button
                      key={btn.to}
                      type="button"
                      onClick={() => navigate(btn.to)}
                      className="px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {btn.icon}
                      <span>{btn.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="bento-container stagger-item animation-delay-[0.2s]">
              {/* TARJETA 1: RESUMEN DIARIO + RADAR OPERATIVO */}
              <div className="bento-item bento-main">
                <div className="flex justify-between items-start gap-3 mb-3.5 relative z-[1]">
                  <div>
                    <div className="inline-flex items-center gap-1.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded px-2 py-0.5 mb-2">
                      <span className="font-mono text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">{t('home.ai_today')}</span>
                    </div>
                    <h2 className="text-[clamp(1.15rem,_2vw,_1.4rem)] font-extrabold text-[var(--color-text)] m-0 leading-tight">
                      {t('home.daily_summary')}
                    </h2>
                    <p className="text-[var(--color-text-muted)] text-xs m-[0.25rem_0_0]">
                      {t('home.daily_subtitle')}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const tips: DailyInsight[] = [
                        {
                          category: "Trabajo en Altura • Res. SRT 61/23",
                          title: "Verificación de Distancia Libre de Caída (DLC)",
                          content: "Antes de autorizar tareas sobre 2 metros, validá que el punto de anclaje soporte 22 kN y que el amortiguador de impacto tenga margen suficiente sobre el nivel inferior."
                        },
                        {
                          category: "Riesgo Eléctrico • Res. SRT 900/15",
                          title: "Continuidad de Masas y Disyuntores Diferenciales",
                          content: "En tableros de obra y planta, exigí prueba mensual del botón de test en diferenciales (≤ 30 mA) y protocolo vigente de puesta a tierra menor a 10 Ω."
                        },
                        {
                          category: "Gestión de EPP • Res. SRT 299/11",
                          title: "Trazabilidad de Certificación Sello S / IRAM",
                          content: "Toda entrega de protección personal debe registrar lote, marca y certificación oficial en la planilla individual firmada por el trabajador para validez ante ART."
                        },
                        {
                          category: "Protección Contra Incendios • Dec. 351/79",
                          title: "Control de Carga de Fuego y Extintores",
                          content: "Verificá que los matafuegos tengan control trimestral vigente, manómetro en zona operativa, precinto intacto y pasillo de acceso libre de obstrucciones."
                        },
                        {
                          category: "Espacios Confinados • Res. SRT 953/10",
                          title: "Monitoreo Atmosférico Previo al Ingreso",
                          content: "Nunca autorices el ingreso sin medir primero Oxígeno (19.5% a 23.5%), LEL (< 10%) y gases tóxicos (CO / H2S), manteniendo vigía permanente en el exterior."
                        },
                        {
                          category: "Bloqueo LOTO • Dec. 351/79 & OSHA 1910",
                          title: "Las 5 Reglas de Oro en Mantenimiento",
                          content: "Corte efectivo de fuente, bloqueo mecánico con candado personal, verificación de energía residual cero, puesta a tierra y señalización antes de intervenir equipos."
                        }
                      ];
                      const currentIdx = tips.findIndex((item) => item.title === dailyInsight?.title);
                      const nextTip = tips[(currentIdx + 1) % tips.length];
                      setDailyInsight(nextTip);
                      localStorage.setItem('daily_insight_cache', JSON.stringify({ date: new Date().toDateString(), data: nextTip }));
                    }}
                    title="Ver otro consejo técnico normativo"
                    className="px-2.5 py-1.5 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] font-mono text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                  >
                    <span>Otro Consejo</span>
                  </button>
                </div>

                {/* Bloque de Consejo Técnico */}
                <div className="relative z-[1] mb-3.5">
                  {currentUser && dailyInsight ? (
                    <div className="bg-[var(--color-background)] p-4 rounded-lg border border-[var(--color-border)] flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] text-[#D97706] dark:text-[#F59E0B] font-bold uppercase tracking-wider bg-[#F59E0B]/10 px-2 py-0.5 rounded border border-[#F59E0B]/30">
                          {dailyInsight.category}
                        </span>
                        <Gavel size={16} className="text-[var(--color-text-muted)]" weight="bold" />
                      </div>
                      <h4 className="m-0 text-sm sm:text-[0.95rem] font-extrabold text-[var(--color-text)] leading-snug">
                        {dailyInsight.title}
                      </h4>
                      <p className="m-0 text-xs sm:text-[0.82rem] text-[var(--color-text-muted)] leading-relaxed">
                        {dailyInsight.content}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-2.5 mt-1 border-t border-[var(--color-border)]">
                        <button
                          type="button"
                          onClick={() => navigate('/ai-advisor')}
                          className="flex-1 min-w-[130px] px-3 py-1.5 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Robot size={14} weight="bold" />
                          <span>Consultor SRT</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('/toolbox-talk')}
                          className="flex-1 min-w-[130px] px-3 py-1.5 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <ChatText size={14} weight="bold" />
                          <span>Armar Charla 5 Min</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-[var(--color-background)] rounded-lg border border-[var(--color-border)] p-5 flex items-center justify-center min-h-[110px]">
                      <div className="flex flex-col items-center gap-2 text-[var(--color-text-muted)]">
                        <span className="font-mono text-xs font-semibold">Cargando resumen técnico...</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Radar Operativo 2x2 */}
                <div className="grid grid-cols-2 gap-2.5 mt-auto relative z-[1]">
                  {[
                    {
                      label: 'Docs Totales',
                      value: stats.reduce((a, s) => a + s.value, 0),
                      sub: 'En historial'
                    },
                    {
                      label: 'Esta Semana',
                      value: recentWorks.filter((w) => new Date(w.date).getTime() > Date.now() - 7 * 24 * 60 * 60 * 1000).length,
                      sub: 'Últimos 7 días'
                    },
                    {
                      label: 'Módulos Activos',
                      value: Object.values(moduleCounts).filter((c) => c > 0).length || stats.filter((s) => s.value > 0).length,
                      sub: 'Con registros'
                    },
                    {
                      label: 'Inspecciones',
                      value: (stats.find((s) => s.label === 'Checklists')?.value || 0) + (stats.find((s) => s.label === 'Inspecciones')?.value || 0),
                      sub: 'Campo y Check'
                    }
                  ].map((metric) => (
                    <div
                      key={metric.label}
                      className="bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-3 flex flex-col justify-between gap-1.5"
                    >
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                        {metric.label}
                      </span>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-mono text-2xl font-extrabold text-[var(--color-text)] leading-none">
                          {metric.value}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
                          {metric.sub}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* BOTÓN DESPLEGABLE EN CELULAR PARA EXPANDIR / CONTRAER EL RESTO DEL PANEL OPERATIVO */}
              {isMobile && (
                <div className="col-span-full mt-1">
                  <button
                    type="button"
                    onClick={() => setIsHeroExpanded((prev) => !prev)}
                    className="w-full py-2.5 px-4 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] font-mono font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <span>
                      {isHeroExpanded
                        ? 'Ocultar detalles del panel (Score, KPIs y Favoritos)'
                        : 'Ver Score H&S, KPIs, Actividad y Favoritos'}
                    </span>
                    {isHeroExpanded ? (
                      <CaretUp size={15} weight="bold" />
                    ) : (
                      <CaretDown size={15} weight="bold" />
                    )}
                  </button>
                </div>
              )}

              {/* TARJETA 2: SCORE H&S + DESGLOSE DE CUMPLIMIENTO */}
              {(!isMobile || isHeroExpanded) && (
              <>
              <div className="bento-item bento-score">
                <div className="flex justify-between items-center mb-2.5 relative z-[1]">
                  <h3 className="m-0 text-[0.95rem] font-extrabold text-[var(--color-text)] flex items-center gap-1.5">
                    <Shield size={16} className="text-[#16A34A]" weight="bold" />
                    <span>Score H&amp;S</span>
                  </h3>
                  <span className="font-mono text-[10px] text-[#16A34A] bg-[#16A34A]/10 border border-[#16A34A]/30 px-2 py-0.5 rounded font-bold uppercase">
                    Este mes
                  </span>
                </div>

                {(() => {
                  const totalDocs = stats.reduce((a, s) => a + s.value, 0);
                  const accidents = stats.find((s) => s.label === 'Accidentes')?.value ?? 0;
                  const permisos = stats.find((s) => s.label === 'Permisos')?.value ?? 0;
                  const atsCount = stats.find((s) => s.label === 'ATS')?.value ?? 0;
                  const checkCount = stats.find((s) => s.label === 'Checklists')?.value ?? 0;
                  const raw = Math.min(100, Math.max(0,
                    60 + Math.min(totalDocs * 3, 30) - accidents * 8 + Math.min(permisos * 2, 10)
                  ));
                  const score = totalDocs === 0 ? 0 : raw;
                  const gaugeOffset = 283 - 283 * score / 100;
                  const scoreColor = score >= 80 ? '#16A34A' : score >= 50 ? '#F59E0B' : '#DC2626';
                  const scoreLabel = score >= 80 ? 'CONFORME' : score >= 50 ? 'EN PROGRESO' : score === 0 ? 'SIN DATOS' : 'ATENCIÓN';

                  const prevPct = Math.min(100, (atsCount + permisos) * 25);
                  const checkPct = Math.min(100, checkCount * 35);
                  const zeroAccPct = accidents === 0 ? 100 : Math.max(25, 100 - accidents * 25);

                  return (
                    <div className="flex-1 flex flex-col justify-between gap-3 relative z-[1]">
                      <div className="flex items-center gap-3.5">
                        <div className="relative inline-flex items-center justify-center shrink-0">
                          <svg width="78" height="78" viewBox="0 0 120 120">
                            <circle className="gauge-track" cx="60" cy="60" r="45" strokeWidth="9" />
                            <circle
                              className="gauge-fill"
                              cx="60" cy="60" r="45"
                              strokeWidth="9"
                              stroke={scoreColor}
                              style={{ '--gauge-offset': gaugeOffset } as React.CSSProperties}
                              transform="rotate(-90 60 60)"
                            />
                          </svg>
                          <div className="absolute text-center flex flex-col items-center justify-center">
                            <div style={{ color: scoreColor }} className="font-mono text-[1.3rem] font-extrabold leading-none">{score}</div>
                            <div className="font-mono text-[9px] text-[var(--color-text-muted)] font-bold uppercase">/ 100</div>
                          </div>
                        </div>

                        <div className="text-left flex flex-col justify-center min-w-0">
                          <div style={{ color: scoreColor }} className="font-mono text-sm font-extrabold leading-tight tracking-wide">{scoreLabel}</div>
                          <div className="text-xs text-[var(--color-text-muted)] mt-0.5 font-medium">
                            {totalDocs} doc{totalDocs !== 1 ? 's' : ''} registrados
                          </div>
                          {accidents > 0 ? (
                            <button
                              type="button"
                              onClick={() => navigate('/accident-investigation')}
                              className="inline-flex items-center gap-1 bg-red-500/10 border border-red-500/30 rounded px-2 py-0.5 mt-1.5 w-fit cursor-pointer"
                            >
                              <Warning size={11} color="#DC2626" weight="fill" />
                              <span className="font-mono text-[10px] text-[#DC2626] font-bold">
                                {accidents} accidente{accidents !== 1 ? 's' : ''}
                              </span>
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-1 bg-[#16A34A]/10 border border-[#16A34A]/30 rounded px-2 py-0.5 mt-1.5 w-fit">
                              <CheckCircle size={11} color="#16A34A" weight="fill" />
                              <span className="font-mono text-[10px] text-[#16A34A] font-bold uppercase">0 Accidentes</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Mini barras de desglose del Score */}
                      <div className="bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2.5 flex flex-col gap-1.5">
                        {[
                          { label: 'Prevención (ATS / Permisos)', pct: prevPct, color: '#16A34A' },
                          { label: 'Control Campo (Checklists)', pct: checkPct, color: '#F59E0B' },
                          { label: 'Índice Siniestralidad', pct: zeroAccPct, color: accidents === 0 ? '#16A34A' : '#F59E0B' }
                        ].map((bar) => (
                          <div key={bar.label} className="flex flex-col gap-0.5">
                            <div className="flex justify-between text-[10px] font-semibold text-[var(--color-text-muted)]">
                              <span className="truncate">{bar.label}</span>
                              <span style={{ color: bar.color }} className="font-mono font-bold">{bar.pct}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-sm bg-[var(--color-border)] overflow-hidden">
                              <div
                                style={{ width: `${bar.pct}%`, background: bar.color }}
                                className="h-full transition-all duration-500"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* TARJETA 3: KPIs RÁPIDOS INTERACTIVOS */}
              <div className="bento-item bento-kpi">
                <div className="flex items-center justify-between mb-2.5 relative z-[1]">
                  <h3 className="m-0 text-[0.95rem] font-extrabold text-[var(--color-text)] flex items-center gap-1.5">
                    <ChartPieSlice size={16} className="text-[#F59E0B]" weight="bold" />
                    <span>KPIs Rápidos</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => navigate('/safety-kpis')}
                    className="font-mono text-[10px] font-bold text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] px-2 py-0.5 rounded cursor-pointer transition-colors"
                  >
                    Ver Estadísticas →
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 flex-1 relative z-[1]">
                  {[
                    { label: 'ATS', count: stats.find((s) => s.label === 'ATS')?.value ?? 0, to: '/ats', icon: <ShieldCheck size={15} weight="bold" /> },
                    { label: 'Checklists', count: stats.find((s) => s.label === 'Checklists')?.value ?? 0, to: '/checklists', icon: <ClipboardText size={15} weight="bold" /> },
                    { label: 'Permisos', count: stats.find((s) => s.label === 'Permisos')?.value ?? 0, to: '/work-permit', icon: <Key size={15} weight="bold" /> },
                    { label: 'Informes', count: stats.find((s) => s.label === 'Informes')?.value ?? 0, to: '/reports', icon: <FileText size={15} weight="bold" /> },
                    { label: 'Carga Fuego', count: stats.find((s) => s.label === 'Carga Fuego')?.value ?? 0, to: '/fire-load', icon: <Fire size={15} weight="bold" /> },
                    { label: 'Matafuegos', count: moduleCounts['/extintores'] ?? 0, to: '/extintores', icon: <Fire size={15} weight="bold" /> }
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      onClick={() => navigate(kpi.to)}
                      className="bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] rounded-md p-2.5 flex flex-col justify-between cursor-pointer transition-colors group"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="w-7 h-7 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] group-hover:text-[#F59E0B] flex items-center justify-center shrink-0 transition-colors">
                          {kpi.icon}
                        </div>
                        <span className="font-mono text-lg font-extrabold text-[var(--color-text)] leading-none tracking-tight">
                          {kpi.count}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1 mt-2">
                        <span className="text-[11px] font-bold text-[var(--color-text-muted)] truncate">{kpi.label}</span>
                        <CaretRight size={11} className="text-[var(--color-text-muted)] group-hover:translate-x-0.5 transition-transform shrink-0" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* TARJETA 4: ACTIVIDAD RECIENTE */}
              <div className="bento-item bento-timeline">
                <div className="flex items-center justify-between gap-2 mb-3 relative z-[1]">
                  <div className="flex items-center gap-2">
                    <h3 className="m-0 text-[0.95rem] font-extrabold text-[var(--color-text)] flex items-center gap-1.5">
                      <Activity size={16} className="text-[var(--color-text-muted)]" weight="bold" />
                      <span>Actividad Reciente</span>
                    </h3>
                    {recentWorks.length > 0 && (
                      <span className="font-mono text-[10px] text-[var(--color-text-muted)] bg-[var(--color-background)] border border-[var(--color-border)] px-2 py-0.5 rounded font-bold">
                        {recentWorks.length}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/history')}
                    className="font-mono text-[10px] font-bold text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] px-2.5 py-1 rounded cursor-pointer transition-colors"
                  >
                    Ver Historial →
                  </button>
                </div>

                <div className="flex-1 flex flex-col gap-2 relative z-[1]">
                  {recentWorks.length > 0 ? (
                    recentWorks.slice(0, 4).map((work, i) => {
                      const tc = typeColors[work.type] || typeColors['ATS'];
                      return (
                        <div
                          key={i}
                          onClick={() => handleRecentWorkClick(work.type)}
                          className="flex items-center justify-between gap-3 px-3 py-2 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] cursor-pointer transition-colors group"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-8 h-8 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] flex items-center justify-center shrink-0">
                              {tc.icon}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[var(--color-text)] text-xs sm:text-[0.82rem] font-bold truncate">
                                {work.title || 'Documento sin título'}
                              </div>
                              <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                <span className="font-mono text-[10px] font-bold uppercase rounded px-1.5 py-0.2 bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
                                  {work.type}
                                </span>
                                {work.subtitle && (
                                  <span className="text-[11px] text-[var(--color-text-muted)] font-medium truncate max-w-[180px]">
                                    · {work.subtitle}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-[10px] text-[var(--color-text-muted)] font-semibold bg-[var(--color-surface)] px-2 py-0.5 rounded border border-[var(--color-border)]">
                              {new Date(work.date).toLocaleDateString('es-AR', { day: '2-digit', month: 'short' })}
                            </span>
                            <CaretRight size={14} className="text-[var(--color-text-muted)] group-hover:text-[var(--color-text)] group-hover:translate-x-0.5 transition-all" />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-[var(--color-text-muted)] gap-2 p-4 bg-[var(--color-background)] rounded-lg border border-[var(--color-border)]">
                      <ClockCounterClockwise size={24} weight="bold" />
                      <span className="font-mono text-xs font-semibold">Sin actividad reciente registrada</span>
                    </div>
                  )}
                </div>
              </div>

              {/* TARJETA 5: MIS FAVORITOS Y ACCESOS RÁPIDOS FIJADOS */}
              <div className="bento-item bento-quick">
                <div className="flex items-center justify-between gap-2 flex-wrap mb-3 relative z-[1]">
                  <div className="flex items-center gap-2">
                    <h3 className="m-0 text-[0.95rem] font-extrabold text-[var(--color-text)] flex items-center gap-1.5">
                      <Star size={16} color="#F59E0B" weight="fill" />
                      <span>{t('home.my_favorites')}</span>
                    </h3>
                    <span className="font-mono text-[10px] text-[#D97706] dark:text-[#F59E0B] bg-[#F59E0B]/10 border border-[#F59E0B]/30 px-2 py-0.5 rounded font-bold uppercase">
                      {favorites.length} {t('home.pinned')}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategory('all');
                      document.getElementById('pro-vault-section')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="font-mono text-[11px] font-bold text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] px-2.5 py-1 rounded cursor-pointer transition-colors"
                  >
                    Ver todos los módulos ({localizedQuickLinks.length}) ↓
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 flex-1 relative z-[1]">
                  {(localizedQuickLinks.filter((l) => favorites.includes(l.to)).length > 0
                    ? localizedQuickLinks.filter((l) => favorites.includes(l.to)).slice(0, 8)
                    : localizedQuickLinks.filter((l) => l.featured).slice(0, 8)
                  ).map((link) => {
                    const count = moduleCounts[link.to] || 0;
                    return (
                      <div
                        key={link.to}
                        className="bento-quick-card relative group"
                        onClick={() => navigate(link.to)}
                      >
                        {count > 0 && (
                          <span className="absolute top-1.5 right-1.5 font-mono text-[9px] font-bold px-1.5 py-0.2 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
                            {count}
                          </span>
                        )}
                        {(link as any).logoSrc ? (
                          <div className="w-10 h-10 flex items-center justify-center shrink-0">
                            <img
                              src={(link as any).logoSrc}
                              alt={link.label}
                              className="w-full h-full object-contain"
                            />
                          </div>
                        ) : (
                          <div className="w-9 h-9 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] group-hover:text-[#F59E0B] flex items-center justify-center transition-colors">
                            {React.isValidElement(link.icon) ? React.cloneElement(link.icon as React.ReactElement<any>, { size: 19 }) : null}
                          </div>
                        )}
                        <div className="text-[var(--color-text)] font-bold text-xs leading-tight truncate w-full">
                          {link.label}
                        </div>
                        {link.norm && (
                          <span className="font-mono text-[9px] font-bold rounded px-1.5 py-0.5 bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] truncate max-w-full uppercase">
                            {link.norm}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              </>
              )}
            </div>
          </div>
        </div>

        <div className="mt-[2.5rem] max-w-[1200px] m-[2.5rem_auto_0] p-[0_1rem]">
          {/* Centro de Mando Ejecutivo & Semáforo de Vencimientos */}
          <CommandCenterDashboard />

          <div id="pro-vault-section" className="mb-[4rem]">
            <div className="flex flex-col gap-[1.25rem] mb-[1.75rem]" style={{ minWidth: 0 }}>
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-[1rem]">
                <div>
                  <h2 className="text-[clamp(1.4rem,_3.5vw,_1.85rem)] font-extrabold m-[0] text-[var(--color-text)] flex items-center gap-2.5 tracking-tight flex-wrap">
                    <span>{t('home.pro_vault')}</span>
                    <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded bg-[var(--color-surface)] text-[var(--color-text-muted)] border border-[var(--color-border)] uppercase">
                      {countryNorms.name} · {countryNorms.general}
                    </span>
                  </h2>
                  <p className="m-[0.3rem_0_0] text-[var(--color-text-muted)] text-sm">
                    {t('home.pro_vault_sub')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-[0.6rem] mb-[0.5rem] relative z-[5] no-print w-full">
                {/* Categorías y Modo Campo */}
                <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 hide-scrollbar items-center w-full" style={{ WebkitOverflowScrolling: 'touch', scrollSnapType: 'x mandatory' }}>
                  <button
                    onClick={() => setActiveCategory('all')}
                    style={activeCategory === 'all' ? { scrollSnapAlign: 'start', background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' } : { scrollSnapAlign: 'start' }}
                    className={`whitespace-nowrap px-3.5 py-2 rounded-md font-bold text-xs transition-colors flex-shrink-0 cursor-pointer border ${activeCategory === 'all' ? '' : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'}`}>
                    {t('home.cat_all')}
                  </button>

                  <button
                    onClick={() => setActiveCategory('fav')}
                    style={activeCategory === 'fav' ? { scrollSnapAlign: 'start', background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' } : { scrollSnapAlign: 'start' }}
                    className={`whitespace-nowrap px-3.5 py-2 rounded-md font-bold text-xs transition-colors flex-shrink-0 cursor-pointer border flex items-center gap-1.5 ${activeCategory === 'fav' ? '' : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'}`}>
                    <Star size={13} weight="fill" className={activeCategory === 'fav' ? 'text-[#0B0D10]' : 'text-[#F59E0B]'} />
                    <span>{t('home.cat_fav')} ({favorites.length})</span>
                  </button>

                  <button
                    onClick={() => setActiveCategory('new')}
                    style={activeCategory === 'new' ? { scrollSnapAlign: 'start', background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' } : { scrollSnapAlign: 'start' }}
                    className={`whitespace-nowrap px-3.5 py-2 rounded-md font-bold text-xs transition-colors flex-shrink-0 cursor-pointer border flex items-center gap-1.5 ${activeCategory === 'new' ? '' : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'}`}>
                    <span>{t('home.cat_new')}</span>
                  </button>

                  {categories.includes('docs') && <button onClick={() => setActiveCategory('docs')} style={activeCategory === 'docs' ? { scrollSnapAlign: 'start', background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' } : { scrollSnapAlign: 'start' }} className={`whitespace-nowrap px-3.5 py-2 rounded-md font-bold text-xs transition-colors flex-shrink-0 cursor-pointer border ${activeCategory === 'docs' ? '' : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'}`}>{t('home.cat_docs')}</button>}
                  {categories.includes('critical') && <button onClick={() => setActiveCategory('critical')} style={activeCategory === 'critical' ? { scrollSnapAlign: 'start', background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' } : { scrollSnapAlign: 'start' }} className={`whitespace-nowrap px-3.5 py-2 rounded-md font-bold text-xs transition-colors flex-shrink-0 cursor-pointer border ${activeCategory === 'critical' ? '' : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'}`}>{t('home.cat_critical')}</button>}
                  {categories.includes('specific') && <button onClick={() => setActiveCategory('specific')} style={activeCategory === 'specific' ? { scrollSnapAlign: 'start', background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' } : { scrollSnapAlign: 'start' }} className={`whitespace-nowrap px-3.5 py-2 rounded-md font-bold text-xs transition-colors flex-shrink-0 cursor-pointer border ${activeCategory === 'specific' ? '' : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'}`}>{t('home.cat_specific')}</button>}
                  {categories.includes('management') && <button onClick={() => setActiveCategory('management')} style={activeCategory === 'management' ? { scrollSnapAlign: 'start', background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' } : { scrollSnapAlign: 'start' }} className={`whitespace-nowrap px-3.5 py-2 rounded-md font-bold text-xs transition-colors flex-shrink-0 cursor-pointer border ${activeCategory === 'management' ? '' : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'}`}>{t('home.cat_management')}</button>}
                  {categories.includes('ia') && <button onClick={() => setActiveCategory('ia')} style={activeCategory === 'ia' ? { scrollSnapAlign: 'start', background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' } : { scrollSnapAlign: 'start' }} className={`whitespace-nowrap px-3.5 py-2 rounded-md font-bold text-xs transition-colors flex-shrink-0 cursor-pointer border ${activeCategory === 'ia' ? '' : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'}`}>{t('home.cat_ia')}</button>}
                  
                  <button 
                    onClick={handleToggleInspectorMode}
                    style={isInspectorMode ? { scrollSnapAlign: 'start', background: '#16A34A', color: '#FFFFFF', borderColor: '#16A34A' } : { scrollSnapAlign: 'start' }}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-md font-bold text-xs transition-colors flex-shrink-0 cursor-pointer border outline-none ${isInspectorMode ? '' : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[#16A34A] hover:text-[var(--color-text)]'}`}
                  >
                    <span>{t('home.field_mode')}</span>
                    <div className={`relative w-[28px] h-[16px] rounded-full transition-colors ${isInspectorMode ? 'bg-white/35' : 'bg-[var(--color-border)]'}`}>
                      <div className={`absolute top-[2px] left-[2px] w-[12px] h-[12px] rounded-full bg-white transition-transform ${isInspectorMode ? 'translate-x-[12px]' : 'translate-x-[0px]'}`} />
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <div style={{
              gridTemplateColumns: isMobile ? 'repeat(auto-fill, minmax(112px, 1fr))' : 'repeat(auto-fill, minmax(185px, 1fr))',
              gap: isMobile ? '0.65rem' : '1rem'
            }} className="grid grid-auto-rows-[auto]">
              {filteredQuickLinks
                .filter((link) => {
                  if (activeCategory === 'fav') return favorites.includes(link.to);
                  if (activeCategory === 'new') {
                    return (
                      ['/forklifts', '/operations-control', '/alcohol-drug-control', '/grounding', '/noise-assessment', '/lighting', '/legal-matrix', '/ventilation', '/pts', '/racks', '/dossier', '/toolbox-talk', '/rgrl', '/rar', '/working-at-height', '/ppe-tracker', '/arc-flash', '/atex'].includes(link.to) ||
                      link.badge === 'Nuevo'
                    );
                  }
                  if (activeCategory !== 'all' && link.category !== activeCategory) return false;
                  if (!searchQuery.trim()) return true;
                  const q = searchQuery.toLowerCase();
                  return (
                    link.label.toLowerCase().includes(q) ||
                    link.sub.toLowerCase().includes(q) ||
                    (link.norm && link.norm.toLowerCase().includes(q))
                  );
                })
                .length > 0 ? (
                filteredQuickLinks
                  .filter((link) => {
                    if (activeCategory === 'fav') return favorites.includes(link.to);
                    if (activeCategory === 'new') {
                      return (
                        ['/forklifts', '/operations-control', '/alcohol-drug-control', '/grounding', '/noise-assessment', '/lighting', '/legal-matrix', '/ventilation', '/pts', '/racks', '/dossier', '/toolbox-talk', '/rgrl', '/rar', '/working-at-height', '/ppe-tracker', '/arc-flash', '/atex'].includes(link.to) ||
                        link.badge === 'Nuevo'
                      );
                    }
                    if (activeCategory !== 'all' && link.category !== activeCategory) return false;
                    if (!searchQuery.trim()) return true;
                    const q = searchQuery.toLowerCase();
                    return (
                      link.label.toLowerCase().includes(q) ||
                      link.sub.toLowerCase().includes(q) ||
                      (link.norm && link.norm.toLowerCase().includes(q))
                    );
                  })
                  .map((link, i) => {
                const isRecent = recentModulePaths.has(link.to);
                const isTrialCard = !isPro && isFreeTrialModule(link.to);
                const isLockedForFree = !isPro && !isTrialCard && link.to !== '/calculadoras' && link.to !== '/legislation';
                const staggerDelay = `${Math.min(i * 0.025, 0.35)}s`;

                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={(e) => {
                      e.preventDefault();
                      handleOpenModule(e, link.to);
                    }}
                    id={`module-${link.to.replace('/', '')}`}
                    className="module-card module-card-animate"
                    style={{
                      '--stagger-delay': staggerDelay,
                      textDecoration: 'none',
                      padding: isMobile ? '0.85rem 0.45rem' : '1.25rem 0.95rem',
                      borderRadius: '10px',
                      background: 'var(--color-surface)',
                      border: isTrialCard
                        ? '1.5px solid #16A34A'
                        : '1px solid var(--color-border)',
                      opacity: isLockedForFree ? 0.88 : 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textAlign: 'center',
                      gap: isMobile ? '0.45rem' : '0.65rem',
                      height: '100%',
                      minHeight: isMobile ? '122px' : '172px'
                    } as React.CSSProperties}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = isTrialCard ? '#16A34A' : '#F59E0B';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = isTrialCard ? '#16A34A' : 'var(--color-border)';
                    }}>
                    
                    {/* Top-right area: favorite star + badge + count */}
                    <div style={{
                      top: isMobile ? '0.4rem' : '0.6rem',
                      right: isMobile ? '0.4rem' : '0.6rem'
                    }} className="absolute flex items-center gap-[4px] z-[3]">
                      <button
                        type="button"
                        data-fav-btn="true"
                        aria-label={favorites.includes(link.to) ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          toggleFavorite(e, link.to);
                        }}
                        title={favorites.includes(link.to) ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                        className="transition-colors cursor-pointer flex items-center justify-center"
                        style={{
                          width: '26px',
                          height: '26px',
                          minHeight: '26px',
                          minWidth: '26px',
                          padding: 0,
                          flexShrink: 0,
                          borderRadius: '6px',
                          border: favorites.includes(link.to)
                            ? '1px solid #F59E0B'
                            : '1px solid var(--color-border)',
                          background: favorites.includes(link.to)
                            ? 'rgba(245, 158, 11, 0.14)'
                            : 'var(--color-background)',
                          color: favorites.includes(link.to) ? '#F59E0B' : 'var(--color-text-muted)',
                          opacity: 1,
                          lineHeight: 1,
                          cursor: 'pointer'
                        }}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          width={14}
                          height={14}
                          style={{
                            width: '14px',
                            height: '14px',
                            minWidth: '14px',
                            minHeight: '14px',
                            display: 'block',
                            flexShrink: 0
                          }}
                          fill={favorites.includes(link.to) ? '#F59E0B' : 'none'}
                          stroke={favorites.includes(link.to) ? '#F59E0B' : 'currentColor'}
                          strokeWidth={2.1}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                        </svg>
                      </button>

                      {moduleCounts[link.to] > 0 &&
                      <span style={{
                        fontSize: isMobile ? '0.6rem' : '0.65rem'
                      }} className="font-mono bg-[var(--color-background)] text-[var(--color-text-muted)] px-1.5 py-0.5 rounded font-bold border border-[var(--color-border)]">
                          {moduleCounts[link.to]}
                        </span>
                      }
                      {isRecent && <span className="module-recent-dot" title="Usado esta semana" />}
                      {isTrialCard ? (
                        <span style={{
                          background: '#16A34A',
                          fontSize: isMobile ? '0.52rem' : '0.6rem',
                        }} className="font-mono text-white px-1.5 py-0.5 rounded font-bold uppercase tracking-wider leading-tight">
                          Libre
                        </span>
                      ) : isLockedForFree ? (
                        <span style={{
                          fontSize: isMobile ? '0.52rem' : '0.6rem',
                        }} className="font-mono bg-[var(--color-background)] border border-[#F59E0B]/50 text-[#D97706] dark:text-[#F59E0B] px-1.5 py-0.5 rounded font-bold inline-flex items-center gap-1 leading-tight">
                          <Lock size={9} weight="bold" />
                          <span>PRO</span>
                        </span>
                      ) : null}
                    </div>

                    {/* Icon */}
                    {(link as any).logoSrc ? (
                      <div
                        className="shrink-0 flex items-center justify-center mt-2"
                        style={{
                          width: isMobile ? '48px' : '62px',
                          height: isMobile ? '48px' : '62px',
                        }}
                      >
                        <img
                          src={(link as any).logoSrc}
                          alt={link.label}
                          className="w-full h-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="premium-icon-box shrink-0 mt-2" style={{
                        width: isMobile ? '40px' : '50px',
                        height: isMobile ? '40px' : '50px',
                        color: 'var(--color-text)'
                      }}>
                        {React.isValidElement(link.icon) ? React.cloneElement(link.icon as React.ReactElement<any>, {
                          size: isMobile ? 21 : 24
                        }) : null}
                      </div>
                    )}

                    {/* Label + subtitle */}
                    <div className="w-[100%] p-[0_0.15rem]">
                      <h3 style={{
                        fontSize: isMobile ? '0.74rem' : '0.9rem',
                        margin: 0,
                        fontWeight: 800,
                        color: 'var(--color-text)',
                        wordBreak: 'break-word',
                        hyphens: 'auto',
                        lineHeight: 1.2,
                        textAlign: 'center',
                        width: '100%'
                      }}>
                        {link.label}
                      </h3>
                      <p style={{
                        margin: '0.2rem 0 0',
                        fontSize: isMobile ? '0.65rem' : '0.74rem',
                        lineHeight: '1.35',
                        color: 'var(--color-text-muted)',
                        wordBreak: 'break-word',
                        hyphens: 'auto'
                      }}>
                        {link.sub}
                      </p>
                    </div>

                    {/* Normative badge — bottom */}
                    {link.norm &&
                    <span className="module-norm-badge">
                      {link.norm}
                    </span>
                    }
                  </Link>);

              })) : (
              <div className="grid-column-[1_/_-1] text-center p-[4rem_0] text-[var(--color-text-muted)]">
                  <MagnifyingGlass size={44} className="opacity-[0.25] mb-[1rem] mx-auto" />
                  <h3 className="m-[0] text-[1.1rem] font-[700] text-[var(--color-text)]">No se encontraron herramientas</h3>
                  <p className="m-[0.5rem_0_0] text-[0.88rem]">Probá con otro término de búsqueda.</p>
                </div>
              )}
            </div>
          </div>


          {/* Recent Works */}
          {recentWorks.length > 0 &&
          <div className="mb-[3rem]">
              <h2 className="text-[clamp(1.25rem,_3.5vw,_1.45rem)] font-extrabold mb-[1.25rem] text-[var(--color-text)] flex items-center gap-[0.6rem]">
                <ClockCounterClockwise weight="bold" size={22} className="text-[#F59E0B]" />
                Trabajos Recientes
              </h2>
          <div className="flex flex-col gap-3">
            {recentWorks.map((work, i) =>
              <div
                key={i}
                className="p-4 flex items-center gap-4 transition-colors bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] rounded-lg cursor-pointer"
                onClick={() => handleRecentWorkClick(work.type)}>
                <div className="w-[44px] h-[44px] rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] flex items-center justify-center shrink-0">
                  {typeColors[work.type]?.icon || <FileText size={20} weight="bold" />}
                </div>
                <div className="flex-[1] min-w-0">
                  <h3 className="m-[0] text-[0.95rem] font-[700] text-[var(--color-text)] truncate">
                    {work.title}
                  </h3>
                  <div className="flex items-center flex-wrap gap-[0.5rem] text-[0.78rem] text-[var(--color-text-muted)] mt-[0.25rem]">
                    <span>{work.subtitle}</span>
                    <span>·</span>
                    <span className="font-mono">{new Date(work.date).toLocaleDateString('es-AR')}</span>
                  </div>
                </div>
                <div className="font-mono px-2.5 py-1 bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] rounded text-[11px] font-bold flex items-center gap-1.5 uppercase shrink-0">
                  {work.type} <ArrowRight size={14} weight="bold" />
                </div>
              </div>
              )}
          </div>
        </div>
          }
        </div>
      {/* Removed legacy onboarding modal in favor of MarketingLanding */}

    </div>
    </AnimatedPage>);

}