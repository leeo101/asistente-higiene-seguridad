import { useNavigate } from 'react-router-dom';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Search, X, ArrowRight, ShieldCheck, Flame, ClipboardList,
  AlertTriangle, ScrollText, Lightbulb, KeySquare, Bot,
  HardHat, Users, Siren, Map, Accessibility, Scale, Camera,
  ShieldAlert, ThermometerSun, Plus, Zap, CheckCircle,
  MessageSquare, PieChart, Lock, Droplets, Volume2, Beaker,
  ArrowUp, Truck, Timer, FileText, UserCircle, Wind, Boxes, Archive,
  Building2, Calendar, FolderKanban, QrCode, LayoutDashboard,
  Stethoscope, Activity, Briefcase, Clock, Check
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import toast from 'react-hot-toast';

// ─── Types ────────────────────────────────────────────────────────────────────
type ResultKind = 'company' | 'module' | 'history';

interface CmdItem {
  key: string;
  id: string | number;
  title: string;
  subtitle: string;
  date: string | null;
  kind: ResultKind;
  nav?: string;
  companyId?: string;
  isActiveCompany?: boolean;
  color: string;
  bg: string;
  icon: React.ReactElement;
  label: string;
}

interface ModuleDef {
  nav: string;
  icon: React.ReactElement;
  label: string;
  sub: string;
  keywords?: string;
  color: string;
  bg: string;
}

interface GlobalSearchProps {
  onClose: () => void;
}

const RECENT_STORAGE_KEY = 'hys_recent_search_modules';

// ─── Módulos (con palabras clave normativas SRT / Decretos / Leyes / Sinónimos) ─
const MODULES: ModuleDef[] = [
  { nav: '/dashboard', icon: <LayoutDashboard size={17} />, label: 'Dashboard', sub: 'Tablero Principal y Resumen', keywords: 'inicio resumen estadisticas panel control', color: '#2563eb', bg: 'rgba(37,99,235,0.1)' },
  { nav: '/calculadoras', icon: <Flame size={17} />, label: 'Calculadoras Rápidas SRT', sub: 'Carga de Fuego, Iluminación 84/12 y Altura DLC 61/23', keywords: 'calculadora rapida gratis 351 84 61 dlc lux', color: '#f97316', bg: 'rgba(249,115,22,0.1)' },
  { nav: '/ai-advisor', icon: <Bot size={17} />, label: 'Asesor IA', sub: 'Consultas Normativas y Técnicas', keywords: 'inteligencia artificial chat legal duda ley 19587 decreto 351', color: '#a855f7', bg: 'rgba(168,85,247,0.1)' },
  { nav: '/ats', icon: <ShieldCheck size={17} />, label: 'ATS', sub: 'Análisis de Trabajo Seguro', keywords: 'analisis tarea segura riesgo paso a paso qr firma', color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
  { nav: '/grounding', icon: <Zap size={17} />, label: 'Puesta a Tierra', sub: 'Protocolo Oficial Res. SRT 900/15', keywords: '900 900/15 pat jabalina telurometro disyuntor diferencial continuidad tierra electrica', color: '#eab308', bg: 'rgba(234,179,8,0.1)' },
  { nav: '/lighting', icon: <Lightbulb size={17} />, label: 'Iluminación', sub: 'Protocolo Oficial Res. SRT 84/12', keywords: '84 84/12 lux luxometro luminancia medicion luz', color: '#eab308', bg: 'rgba(234,179,8,0.1)' },
  { nav: '/noise-assessment', icon: <Volume2 size={17} />, label: 'Ruido Laboral', sub: 'Protocolo Oficial Res. SRT 85/12', keywords: '85 85/12 decibeles db decibelimetro sonometria acustica nsqe', color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
  { nav: '/rgrl', icon: <ClipboardList size={17} />, label: 'RGRL', sub: 'Relevamiento General Res. SRT 463/09', keywords: '463 463/09 art relevamiento general riesgos laborales declaracion jurada', color: '#0284c7', bg: 'rgba(2,132,199,0.1)' },
  { nav: '/rar', icon: <Users size={17} />, label: 'RAR', sub: 'Nómina Personal Expuesto Res. SRT 37/10', keywords: '37 37/10 agentes de riesgo nomina expuestos art examenes periodicos', color: '#7c3aed', bg: 'rgba(124,58,237,0.1)' },
  { nav: '/ppe-tracker', icon: <HardHat size={17} />, label: 'Control EPP', sub: 'Constancia Entrega Res. SRT 299/11', keywords: '299 299/11 elementos proteccion personal casco botines guantes ropa trabajo planilla', color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
  { nav: '/ergonomics', icon: <Accessibility size={17} />, label: 'Ergonomía', sub: 'Planillas 1 y 2 Res. SRT 886/15', keywords: '886 886/15 niosh nam postura levantamiento cargas repetitivo', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
  { nav: '/fire-load', icon: <Flame size={17} />, label: 'Carga de Fuego', sub: 'Cálculo Oficial Dec. 351/79 Anexo VII', keywords: '351 351/79 incendio potencial extintor unidades matafuegos resistencia rf', color: '#f97316', bg: 'rgba(249,115,22,0.1)' },
  { nav: '/forklifts', icon: <Truck size={17} />, label: 'Autoelevadores', sub: 'Res. SRT 960/15 Carnet y Check Pre-op', keywords: '960 960/15 clark montacargas zorra carnet operador anexo i', color: '#d97706', bg: 'rgba(217,119,6,0.1)' },
  { nav: '/operations-control', icon: <Truck size={17} />, label: 'Hidrogrúas, Cisternas y Calibración', sub: 'Tablero Operativo de Vencimientos y Pernos', keywords: 'hidrogrua grua cisterna tanque pernos calibracion equipos operadores', color: '#0284c7', bg: 'rgba(2,132,199,0.1)' },
  { nav: '/alcohol-drug-control', icon: <ShieldAlert size={17} />, label: 'Alcoholemia y Drogas (P.S.A.)', sub: 'Matriz Cuatrimestral Positivos / Negativos', keywords: 'psa alcoholemia drogas testeo alcoholimetro sustancias', color: '#059669', bg: 'rgba(5,150,105,0.1)' },
  { nav: '/working-at-height', icon: <ArrowUp size={17} />, label: 'Trabajo en Altura', sub: 'Permisos Res. SRT 61/23 y Cálculo DLC', keywords: '61 61/23 dlc arnes linea vida andamio escalera caida', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
  { nav: '/confined-space', icon: <ShieldAlert size={17} />, label: 'Espacios Confinados', sub: 'Permiso PTSEC Res. SRT 953/10', keywords: '953 953/10 ptsec medicion gases o2 lel atmosfera vigia', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  { nav: '/thermal-stress', icon: <ThermometerSun size={17} />, label: 'Estrés Térmico', sub: 'Carga Térmica Res. 295/03 y SRT 30/23', keywords: '295 295/03 30/23 tgbh calor frio regimen trabajo descanso', color: '#f97316', bg: 'rgba(249,115,22,0.1)' },
  { nav: '/extintores', icon: <Flame size={17} />, label: 'Matafuegos / Extintores', sub: 'Control, QR y Vencimientos IRAM 3517', keywords: 'extintor matafuego ph recarga iram 3517 vencimiento qr', color: '#dc2626', bg: 'rgba(220,38,38,0.1)' },
  { nav: '/extinguisher-ai', icon: <Flame size={17} />, label: 'Extintores IA', sub: 'Reconocimiento de Etiqueta y Manómetro', keywords: 'camara ia matafuego foto manometro', color: '#dc2626', bg: 'rgba(220,38,38,0.1)' },
  { nav: '/work-permit', icon: <KeySquare size={17} />, label: 'Permisos de Trabajo', sub: 'Tareas Críticas y Firmas', keywords: 'pt permiso trabajo seguro autorizacion firma qr', color: '#2563eb', bg: 'rgba(37,99,235,0.1)' },
  { nav: '/hot-work', icon: <Flame size={17} />, label: 'Trabajo en Caliente', sub: 'Permiso NFPA 51B y Vigía', keywords: 'soldadura amoladora corte chispas nfpa 51b', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  { nav: '/loto', icon: <Lock size={17} />, label: 'LOTO', sub: 'Bloqueo y Etiquetado OSHA 1910', keywords: 'candado tarjeta 5 reglas de oro energia cero electrico', color: '#dc2626', bg: 'rgba(220,38,38,0.1)' },
  { nav: '/arc-flash', icon: <Zap size={17} />, label: 'Arco Eléctrico (Arc Flash)', sub: 'NFPA 70E y Res. SRT 3068/14', keywords: '3068 3068/14 nfpa 70e riesgo electrico tablero media tension', color: '#eab308', bg: 'rgba(234,179,8,0.1)' },
  { nav: '/atex', icon: <Zap size={17} />, label: 'Atmósferas Explosivas (ATEX)', sub: 'Zonas IEC 60079 y Equipos Ex', keywords: 'iec 60079 zona 0 1 2 20 21 22 polvos gases explosivos', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  { nav: '/construction-safety-program', icon: <HardHat size={17} />, label: 'Programa de Seguridad Obra', sub: 'Dec. 911/96 y Res. SRT 51/97', keywords: '911 911/96 51/97 35/98 319/99 construccion obra aviso inicio', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  { nav: '/excavations', icon: <AlertTriangle size={17} />, label: 'Excavaciones y Zanjas', sub: 'Estabilidad y Entibados Dec. 911/96', keywords: '911 911/96 zanja talud entibado suelo derrumbe', color: '#d97706', bg: 'rgba(217,119,6,0.1)' },
  { nav: '/chemical-safety', icon: <Beaker size={17} />, label: 'Seguridad Química', sub: 'Gestión de Sustancias y SGA / FDS', keywords: 'sga ghs fds hoja seguridad quimicos res 801/15', color: '#ec4899', bg: 'rgba(236,72,153,0.1)' },
  { nav: '/hazardous-waste', icon: <Beaker size={17} />, label: 'Residuos Peligrosos', sub: 'Libro Ley 24.051 y Manifiestos', keywords: '24051 24.051 corrientes y manifiesto operador generador', color: '#14b8a6', bg: 'rgba(20,184,166,0.1)' },
  { nav: '/ventilation', icon: <Wind size={17} />, label: 'Ventilación & Renovaciones', sub: 'Cálculo Oficial Dec. 351/79 Anexo III', keywords: '351 anexo iii aire renovaciones caudal m3', color: '#0d9488', bg: 'rgba(13,148,136,0.1)' },
  { nav: '/racks', icon: <Boxes size={17} />, label: 'Racks & Estanterías', sub: 'Inspección IRAM 38500 / EN 15635', keywords: '38500 15635 deposito estanteria golpe puntal semaforo', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  { nav: '/risk-matrix', icon: <AlertTriangle size={17} />, label: 'Matriz de Riesgos', sub: 'Evaluación IPERC / ISO 31000', keywords: 'iperc 31000 probabilidad severidad puesto trabajo mapa riesgo', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  { nav: '/risk-maps', icon: <Map size={17} />, label: 'Estudio CAD / Planos', sub: 'Editor 2D de Evacuación IRAM 10005', keywords: 'cad plano evacuacion croquis salida emergencia iram 10005', color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
  { nav: '/risk-maps-history', icon: <Map size={17} />, label: 'Historial de Planos y Mapas', sub: 'Croquis y Planos Guardados', keywords: 'planos guardados croquis historial', color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
  { nav: '/evacuation-history', icon: <Timer size={17} />, label: 'Simulador de Evacuación', sub: 'Cálculo de Tiempos y Egreso', keywords: 'evacuacion tiempo salida incendio', color: '#ec4899', bg: 'rgba(236,72,153,0.1)' },
  { nav: '/drills', icon: <Siren size={17} />, label: 'Simulacros', sub: 'Actas de Evacuación', keywords: 'simulacro acta evacuacion defensa civil', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  { nav: '/emergency-plan', icon: <Siren size={17} />, label: 'Plan de Emergencia', sub: 'Roles, Brigadas y Teléfonos', keywords: 'emergencia brigada rol incendio evacuacion', color: '#dc2626', bg: 'rgba(220,38,38,0.1)' },
  { nav: '/first-aid-aed', icon: <ShieldAlert size={17} />, label: 'Primeros Auxilios y DEA', sub: 'Botiquines y Cardioprotección Ley 27.159', keywords: '27159 27.159 dea desfibrilador botiquin rcp', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  { nav: '/training-management', icon: <Users size={17} />, label: 'Capacitaciones', sub: 'Planillas Res. SRT 905/15 y Asistencia', keywords: '905 905/15 curso constancia asistencia firma planilla', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
  { nav: '/toolbox-talk', icon: <MessageSquare size={17} />, label: 'Charlas de 5 Minutos', sub: 'Registro de Capacitación Diaria', keywords: 'charla 5 min diaria obra induccion', color: '#0052CC', bg: 'rgba(0,82,204,0.1)' },
  { nav: '/checklists', icon: <ClipboardList size={17} />, label: 'Checklists', sub: 'Inspección de Herramientas y Equipos', keywords: 'inspeccion lista chequeo herramientas maquinas', color: '#14b8a6', bg: 'rgba(20,184,166,0.1)' },
  { nav: '/fleet-form', icon: <Truck size={17} />, label: 'Flota y Vehículos', sub: 'Inspección Pre-Operacional / HH-PO 01-17', keywords: 'camioneta vehiculo camion hh-po 01-17 preoperacional', color: '#0ea5e9', bg: 'rgba(14,165,233,0.1)' },
  { nav: '/lifting-form', icon: <Truck size={17} />, label: 'Izaje y Grúas', sub: 'Plan de Izaje Crítico y Eslingas', keywords: 'grua izaje eslinga grillete carga suspendida', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  { nav: '/stop-cards', icon: <AlertTriangle size={17} />, label: 'Tarjetas STOP', sub: 'Observaciones de Seguridad', keywords: 'observacion acto inseguro condicion insegura desvio', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  { nav: '/capa', icon: <CheckCircle size={17} />, label: 'CAPA', sub: 'Acciones Correctivas y Preventivas', keywords: 'hallazgo no conformidad desvio cierre plan accion', color: '#10b981', bg: 'rgba(16,185,129,0.1)' },
  { nav: '/audit', icon: <ClipboardList size={17} />, label: 'Auditorías', sub: 'Control Interno y EHS', keywords: 'auditoria iso 45001 inspeccion', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
  { nav: '/accident-investigation', icon: <Siren size={17} />, label: 'Investigación de Accidentes', sub: 'Árbol de Causas e Ishikawa', keywords: 'accidente incidente srt 475 arbol causas ishikawa denuncia art', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  { nav: '/incident-heatmap', icon: <Activity size={17} />, label: 'Mapa de Calor de Incidentes', sub: 'Zonas Críticas de Siniestralidad', keywords: 'calor heatmap zonas accidentes', color: '#f43f5e', bg: 'rgba(244,63,94,0.1)' },
  { nav: '/safety-kpis', icon: <PieChart size={17} />, label: 'KPIs de Seguridad', sub: 'Índices de Frecuencia, Gravedad e Incidencia', keywords: 'indicadores tasa siniestralidad horas hombre', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
  { nav: '/management-report', icon: <ScrollText size={17} />, label: 'Informe Gerencial', sub: 'Reporte Ejecutivo Mensual', keywords: 'gerencia directorio mensual resumen ejecutivo', color: '#6366f1', bg: 'rgba(99,102,241,0.1)' },
  { nav: '/reports', icon: <ScrollText size={17} />, label: 'Informes Técnicos', sub: 'Generador de Informes de Visita', keywords: 'constancia visita informe tecnico pdf', color: '#ec4899', bg: 'rgba(236,72,153,0.1)' },
  { nav: '/medical', icon: <Stethoscope size={17} />, label: 'Aptitudes Médicas', sub: 'Preocupacionales, Periódicos y Vencimientos', keywords: 'medico preocupacional apto examen salud vencimiento', color: '#0ea5e9', bg: 'rgba(14,165,233,0.1)' },
  { nav: '/contractors', icon: <Briefcase size={17} />, label: 'Contratistas', sub: 'Matriz de Habilitación y Documentación', keywords: 'terceros subcontratistas art nomina seguro clausula no repeticion', color: '#0284c7', bg: 'rgba(2,132,199,0.1)' },
  { nav: '/calendar', icon: <Calendar size={17} />, label: 'Calendario de Vencimientos', sub: 'Agenda Preventiva y Alertas', keywords: 'vencimientos agenda fechas alertas cronograma', color: '#2563eb', bg: 'rgba(37,99,235,0.1)' },
  { nav: '/client-portals', icon: <FolderKanban size={17} />, label: 'Carpeta Digital de Clientes', sub: 'Portal Público Compartible (/portal)', keywords: 'portal cliente carpeta digital link compartir auditoria', color: '#0ea5e9', bg: 'rgba(14,165,233,0.1)' },
  { nav: '/dossier', icon: <Archive size={17} />, label: 'Dossier de Inspección (ZIP)', sub: 'Exportador Multidocumental de Legajo Único', keywords: 'zip exportar carpeta art ministerio trabajo inspeccion', color: '#6366f1', bg: 'rgba(99,102,241,0.1)' },
  { nav: '/legajos', icon: <FileText size={17} />, label: 'Legajos Técnicos', sub: 'Decreto 351/79', keywords: 'legajo tecnico establecimiento', color: '#eab308', bg: 'rgba(234,179,8,0.1)' },
  { nav: '/pts', icon: <FileText size={17} />, label: 'Procedimientos (PTS)', sub: 'Biblioteca de POETS/SOP ISO 45001', keywords: 'poets sop procedimiento trabajo seguro instructivo', color: '#6366f1', bg: 'rgba(99,102,241,0.1)' },
  { nav: '/legal-matrix', icon: <Scale size={17} />, label: 'Matriz Legal (ISO 45001)', sub: 'Evaluación Conformidad Ley 19.587', keywords: '19587 19.587 cumplimiento legal requisitos', color: '#2563eb', bg: 'rgba(37,99,235,0.1)' },
  { nav: '/legislation', icon: <Scale size={17} />, label: 'Legislación', sub: 'Biblioteca Legal Argentina', keywords: 'leyes decretos resoluciones srt normativa', color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
  { nav: '/environmental', icon: <Droplets size={17} />, label: 'Medio Ambiente', sub: 'Monitoreo y Control Ambiental', keywords: 'agua aire suelo ambiente iso 14001', color: '#0ea5e9', bg: 'rgba(14,165,233,0.1)' },
  { nav: '/industrial-environment', icon: <Droplets size={17} />, label: 'Efluentes y Emisiones', sub: 'Monitoreo Ambiental Ley 25.675', keywords: '25675 25.675 efluentes liquidos gaseosos chimenea', color: '#0d9488', bg: 'rgba(13,148,136,0.1)' },
  { nav: '/ai-camera-manager', icon: <Camera size={17} />, label: 'Cámara IA (EPP)', sub: 'Detección Automática de EPP', keywords: 'vision computacional foto casco chaleco ia', color: '#0ea5e9', bg: 'rgba(14,165,233,0.1)' },
  { nav: '/ai-general-camera-manager', icon: <ShieldAlert size={17} />, label: 'Riesgos IA', sub: 'Análisis Visual de Entorno', keywords: 'foto analisis riesgos ia camara', color: '#f43f5e', bg: 'rgba(244,63,94,0.1)' },
  { nav: '/asset-scanner', icon: <QrCode size={17} />, label: 'Escáner QR de Activos', sub: 'Lectura y Etiquetas QR', keywords: 'qr escanear etiqueta codigo activo', color: '#0284c7', bg: 'rgba(2,132,199,0.1)' },
  { nav: '/worker-portal', icon: <UserCircle size={17} />, label: 'Portal del Trabajador', sub: 'Legajo y Credencial por DNI', keywords: 'dni trabajador credencial pase operario', color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)' },
  { nav: '/chat', icon: <MessageSquare size={17} />, label: 'Chat Profesional', sub: 'Mensajería y Colaboración', keywords: 'mensajes chat equipo', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
];

// ─── Acciones Rápidas ─────────────────────────────────────────────────────────
const QUICK_ACTIONS = [
  { nav: '/ats', label: 'Nuevo ATS', color: '#10b981', bg: 'rgba(16,185,129,0.12)', icon: <Plus size={16} /> },
  { nav: '/work-permit', label: 'Nuevo Permiso de Trabajo', color: '#2563eb', bg: 'rgba(37,99,235,0.12)', icon: <Plus size={16} /> },
  { nav: '/grounding/new', label: 'Nuevo Protocolo Puesta a Tierra (900/15)', color: '#eab308', bg: 'rgba(234,179,8,0.12)', icon: <Plus size={16} /> },
  { nav: '/fire-load', label: 'Nueva Carga de Fuego', color: '#f97316', bg: 'rgba(249,115,22,0.12)', icon: <Plus size={16} /> },
  { nav: '/stop-cards/new', label: 'Nueva Tarjeta STOP', color: '#ef4444', bg: 'rgba(239,68,68,0.12)', icon: <Plus size={16} /> },
  { nav: '/ai-advisor', label: 'Consultar Asesor IA', color: '#a855f7', bg: 'rgba(168,85,247,0.12)', icon: <Zap size={16} /> },
];

// ─── Fuentes de Historial ─────────────────────────────────────────────────────
const SOURCES = [
  { key: 'ats_history', label: 'ATS', color: '#10b981', bg: 'rgba(16,185,129,0.1)', icon: <ShieldCheck size={15} />, nav: '/ats', titleField: 'empresa', subtitleField: 'obra', dateField: 'fecha' },
  { key: 'fireload_history', label: 'Carga Fuego', color: '#f97316', bg: 'rgba(249,115,22,0.1)', icon: <Flame size={15} />, nav: '/fire-load', titleField: 'empresa', subtitleField: 'sector', dateField: 'createdAt' },
  { key: 'tool_checklists_history', label: 'Checklist', color: '#14b8a6', bg: 'rgba(20,184,166,0.1)', icon: <ClipboardList size={15} />, nav: '/checklists', titleField: 'equipo', subtitleField: 'empresa', dateField: 'fecha' },
  { key: 'lighting_history', label: 'Iluminación', color: '#eab308', bg: 'rgba(234,179,8,0.1)', icon: <Lightbulb size={15} />, nav: '/lighting', titleField: 'empresa', subtitleField: 'sector', dateField: 'date' },
  { key: 'work_permits_history', label: 'Permiso', color: '#2563eb', bg: 'rgba(37,99,235,0.1)', icon: <KeySquare size={15} />, nav: '/work-permit', titleField: 'empresa', subtitleField: 'tarea', dateField: 'createdAt' },
  { key: 'training_history', label: 'Capacitación', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)', icon: <Users size={15} />, nav: '/training-management', titleField: 'tema', subtitleField: 'empresa', dateField: 'fecha' },
  { key: 'reports_history', label: 'Informe', color: '#ec4899', bg: 'rgba(236,72,153,0.1)', icon: <ScrollText size={15} />, nav: '/history', titleField: 'title', subtitleField: 'company', dateField: 'createdAt' },
  { key: 'ehs_medical_db', label: 'Trabajador', color: '#8b5cf6', bg: 'rgba(139,92,246,0.1)', icon: <UserCircle size={15} />, nav: '/worker-portal', titleField: 'workerName', subtitleField: 'dni', dateField: 'examDate', isWorker: true },
];

const normalizeText = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function loadRecentNavs(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 4) : [];
  } catch {
    return [];
  }
}

function saveRecentNav(nav: string) {
  try {
    const current = loadRecentNavs().filter((n) => n !== nav);
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify([nav, ...current].slice(0, 4)));
  } catch {
    /* ignore storage errors */
  }
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function GlobalSearch({ onClose }: GlobalSearchProps): React.ReactElement {
  const navigate = useNavigate();
  const { companies, activeCompanyId, setActiveCompanyId } = useCompany();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CmdItem[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768;

  const recentModules = useMemo(() => {
    const navs = loadRecentNavs();
    return navs
      .map((n) => MODULES.find((m) => m.nav === n))
      .filter((m): m is ModuleDef => Boolean(m));
  }, []);

  useEffect(() => {
    inputRef.current?.focus();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  // ── Build search results ─────────────────────────────────────────────────
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setActiveIdx(0);
      return;
    }

    const tokens = normalizeText(trimmed).split(/\s+/).filter(Boolean);
    const matchesAll = (haystack: string) => {
      const norm = normalizeText(haystack);
      return tokens.every((t) => norm.includes(t));
    };

    const found: CmdItem[] = [];

    // 1) Clientes / Empresas activas
    if (matchesAll('todas las empresas todos los clientes ver todo') && activeCompanyId !== 'all') {
      found.push({
        key: 'c-all',
        id: 'all',
        companyId: 'all',
        isActiveCompany: false,
        color: '#64748b',
        bg: 'rgba(100,116,139,0.12)',
        icon: <Building2 size={17} />,
        label: 'Cambiar cliente',
        title: 'Todas las empresas',
        subtitle: 'Quitar filtro de empresa activa',
        date: null,
        kind: 'company',
      });
    }
    companies.forEach((comp) => {
      if (matchesAll(`${comp.name} ${comp.cuit || ''} ${comp.establishment || ''} ${comp.art || ''} empresa cliente`)) {
        const isCurrent = activeCompanyId === comp.id;
        found.push({
          key: `c-${comp.id}`,
          id: comp.id,
          companyId: comp.id,
          isActiveCompany: isCurrent,
          color: '#0284c7',
          bg: 'rgba(2,132,199,0.12)',
          icon: <Building2 size={17} />,
          label: isCurrent ? 'Cliente activo' : 'Cambiar cliente',
          title: comp.name,
          subtitle: [comp.cuit, comp.establishment].filter(Boolean).join(' · ') || 'Seleccionar como cliente activo',
          date: null,
          kind: 'company',
        });
      }
    });

    // 2) Módulos (por nombre, subtítulo y palabras clave normativas)
    MODULES.forEach((mod) => {
      if (matchesAll(`${mod.label} ${mod.sub} ${mod.keywords || ''}`)) {
        found.push({
          key: `m-${mod.nav}`,
          id: 'nav',
          nav: mod.nav,
          color: mod.color,
          bg: mod.bg,
          icon: mod.icon,
          label: 'Módulo',
          title: mod.label,
          subtitle: mod.sub,
          date: null,
          kind: 'module',
        });
      }
    });

    // 3) Registros del historial local
    SOURCES.forEach((src) => {
      try {
        const items: any[] = JSON.parse(localStorage.getItem(src.key) || '[]');
        items.forEach((item) => {
          const title = item[src.titleField] || '';
          const subtitle = src.subtitleField ? item[src.subtitleField] || '' : '';
          if (matchesAll(`${title} ${subtitle} ${src.label}`)) {
            const finalNav = (src as any).isWorker ? `/worker-portal/${item[(src as any).subtitleField]}` : src.nav;
            found.push({
              key: `h-${src.key}-${item.id || item.fecha || title}`,
              id: item.id || item.fecha || title,
              nav: finalNav,
              color: src.color,
              bg: src.bg,
              icon: src.icon,
              label: src.label,
              title: title || '—',
              subtitle,
              date: item[src.dateField] || null,
              kind: 'history',
            });
          }
        });
      } catch {
        /* skip malformed */
      }
    });

    const kindRank: Record<ResultKind, number> = { company: 0, module: 1, history: 2 };
    found.sort((a, b) => {
      if (kindRank[a.kind] !== kindRank[b.kind]) return kindRank[a.kind] - kindRank[b.kind];
      if (a.kind === 'history' && b.kind === 'history' && a.date && b.date) {
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      }
      return 0;
    });

    setResults(found.slice(0, 15));
    setActiveIdx(0);
  }, [query, companies, activeCompanyId]);

  // ── Scroll active item into view ─────────────────────────────────────────
  useEffect(() => {
    itemRefs.current[activeIdx]?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  const go = useCallback((nav: string) => {
    saveRecentNav(nav);
    navigate(nav);
    onClose();
  }, [navigate, onClose]);

  const selectItem = useCallback((item: CmdItem) => {
    if (item.kind === 'company' && item.companyId) {
      setActiveCompanyId(item.companyId);
      toast.success(
        item.companyId === 'all'
          ? 'Mostrando todas las empresas'
          : `Cliente activo: ${item.title}`
      );
      onClose();
      return;
    }
    if (item.nav) {
      go(item.nav);
    }
  }, [setActiveCompanyId, onClose, go]);

  // ── Keyboard navigation ───────────────────────────────────────────────────
  const isEmptyQuery = query.trim().length < 2;
  const totalItems = isEmptyQuery ? QUICK_ACTIONS.length : results.length;

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
      return;
    }
    if (totalItems === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % totalItems);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + totalItems) % totalItems);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isEmptyQuery) {
        const qa = QUICK_ACTIONS[activeIdx];
        if (qa) go(qa.nav);
      } else {
        const item = results[activeIdx];
        if (item) selectItem(item);
      }
    }
  }, [isEmptyQuery, results, activeIdx, totalItems, go, selectItem, onClose]);

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-md flex items-start justify-center pt-[max(3.5rem,calc(env(safe-area-inset-top,0px)+1rem))] px-4 pb-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ animation: 'cmdIn 0.2s cubic-bezier(0.16,1,0.3,1)' }}
        className="w-full max-w-[640px] rounded-[24px] overflow-hidden shadow-[0_40px_120px_rgba(0,0,0,0.5),0_0_0_1px_rgba(255,255,255,0.08)] bg-[var(--glass-thick,rgba(255,255,255,0.95))] backdrop-blur-3xl"
      >
        {/* ── Input ─────────────────────────────────────────────────────── */}
        <div className="flex items-center gap-3.5 px-5 py-4 border-b border-[var(--color-border)]">
          <Search size={21} strokeWidth={2.5} color="var(--color-primary)" className="shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Buscar norma (900, 886, 960...), módulo, cliente o registro…"
            aria-label="Buscar norma, módulo, cliente o registro"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            className="flex-1 border-none outline-none bg-transparent text-[1.02rem] text-[var(--color-text)] font-semibold min-w-0"
          />

          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="Limpiar búsqueda"
              className="bg-transparent border-none cursor-pointer text-[var(--color-text-muted)] flex p-1 rounded-md shrink-0 hover:text-[var(--color-text)]"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* ── Body ──────────────────────────────────────────────────────── */}
        <div className="max-h-[min(480px,62dvh)] overflow-y-auto overscroll-contain">
          {/* Empty state → Recientes + Quick Actions + Module Grid */}
          {isEmptyQuery && (
            <div>
              {recentModules.length > 0 && (
                <>
                  <SectionLabel text="Recientes" />
                  <div className="flex flex-wrap gap-2 px-5 pt-2 pb-3">
                    {recentModules.map((mod) => (
                      <button
                        key={`rec-${mod.nav}`}
                        onClick={() => go(mod.nav)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] cursor-pointer hover:border-[var(--color-primary)] transition-colors"
                      >
                        <Clock size={12} className="opacity-60" />
                        <span>{mod.label}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              <SectionLabel text="Acciones Rápidas" />
              {QUICK_ACTIONS.map((qa, i) => (
                <div
                  key={qa.label}
                  ref={(el) => { itemRefs.current[i] = el; }}
                  onClick={() => go(qa.nav)}
                  onMouseEnter={() => setActiveIdx(i)}
                  style={{ background: activeIdx === i ? 'var(--color-surface-hover)' : 'transparent' }}
                  className="flex items-center gap-3.5 px-5 py-3 cursor-pointer transition-colors border-b border-[var(--color-border)]/40"
                >
                  <div style={{ background: qa.bg, color: qa.color }} className="w-[34px] h-[34px] rounded-[10px] flex items-center justify-center shrink-0">
                    {qa.icon}
                  </div>
                  <span className="font-bold text-[0.9rem] text-[var(--color-text)] flex-1 truncate">{qa.label}</span>
                  {activeIdx === i && <ArrowRight size={16} color="var(--color-text-muted)" />}
                </div>
              ))}

              <SectionLabel text="Módulos Frecuentes" />
              <div className="grid grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-2 px-5 pt-3 pb-4">
                {MODULES.slice(0, 12).map((mod) => (
                  <button
                    key={mod.nav}
                    onClick={() => go(mod.nav)}
                    onMouseOver={(e) => {
                      e.currentTarget.style.borderColor = mod.color;
                      e.currentTarget.style.background = mod.bg;
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.borderColor = 'var(--color-border)';
                      e.currentTarget.style.background = 'var(--color-background)';
                    }}
                    style={{ borderColor: 'var(--color-border)' }}
                    className="flex items-center gap-2.5 px-3 py-2.5 bg-[var(--color-background)] border rounded-xl cursor-pointer transition-all text-left text-[var(--color-text)]"
                  >
                    <span style={{ color: mod.color }} className="shrink-0">{mod.icon}</span>
                    <span className="text-[0.78rem] font-bold leading-tight truncate">{mod.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* No results */}
          {!isEmptyQuery && results.length === 0 && (
            <div className="p-10 text-center text-[var(--color-text-muted)]">
              <Search size={42} strokeWidth={1} className="opacity-20 block mx-auto mb-3" />
              <p className="m-0 font-bold text-[0.95rem]">Sin resultados para "{query}"</p>
              <p className="mt-1.5 mb-0 text-[0.8rem] opacity-70">Probá con un número de resolución (ej. 900, 886, 960, 351) o el nombre de un cliente</p>
            </div>
          )}

          {/* Grouped results */}
          {!isEmptyQuery && results.length > 0 && (() => {
            const comps = results.filter((r) => r.kind === 'company');
            const mods = results.filter((r) => r.kind === 'module');
            const hist = results.filter((r) => r.kind === 'history');
            let gi = 0;
            return (
              <>
                {comps.length > 0 && (
                  <>
                    <SectionLabel text={`Clientes / Empresas (${comps.length})`} />
                    {comps.map((item) => {
                      const idx = gi++;
                      return (
                        <ResultRow
                          key={item.key}
                          item={item}
                          idx={idx}
                          activeIdx={activeIdx}
                          onHover={setActiveIdx}
                          onSelect={() => selectItem(item)}
                          itemRefs={itemRefs}
                        />
                      );
                    })}
                  </>
                )}
                {mods.length > 0 && (
                  <>
                    <SectionLabel text={`Módulos y Normativa (${mods.length})`} />
                    {mods.map((item) => {
                      const idx = gi++;
                      return (
                        <ResultRow
                          key={item.key}
                          item={item}
                          idx={idx}
                          activeIdx={activeIdx}
                          onHover={setActiveIdx}
                          onSelect={() => selectItem(item)}
                          itemRefs={itemRefs}
                        />
                      );
                    })}
                  </>
                )}
                {hist.length > 0 && (
                  <>
                    <SectionLabel text={`Historial (${hist.length})`} />
                    {hist.map((item) => {
                      const idx = gi++;
                      return (
                        <ResultRow
                          key={item.key}
                          item={item}
                          idx={idx}
                          activeIdx={activeIdx}
                          onHover={setActiveIdx}
                          onSelect={() => selectItem(item)}
                          itemRefs={itemRefs}
                        />
                      );
                    })}
                  </>
                )}
              </>
            );
          })()}
        </div>

        {/* ── Footer ────────────────────────────────────────────────────── */}
        {!isMobile && (
          <div className="flex items-center justify-between px-5 py-2.5 border-t border-[var(--color-border)] bg-[var(--color-background)]">
            <div className="flex gap-5 text-[0.7rem] text-[var(--color-text-muted)] font-semibold">
              <span><kbd style={kbdStyle}>↑↓</kbd> navegar</span>
              <span><kbd style={kbdStyle}>↵</kbd> abrir</span>
              <span><kbd style={kbdStyle}>ESC</kbd> cerrar</span>
            </div>
            <span className="text-[0.65rem] font-extrabold text-[var(--color-text-muted)] opacity-50 tracking-wider">Ctrl + K</span>
          </div>
        )}
      </div>

      <style>{`
        @keyframes cmdIn {
          from { opacity:0; transform: translateY(-16px) scale(0.97); }
          to   { opacity:1; transform: translateY(0)     scale(1);    }
        }
      `}</style>
    </div>
  );
}

// ─── Sub-components ────────────────────────────────────────────────────────────
function SectionLabel({ text }: { text: string }) {
  return (
    <div className="px-5 pt-2.5 pb-1 text-[0.68rem] font-extrabold text-[var(--color-text-muted)] uppercase tracking-wider border-t border-[var(--color-border)]/40">
      {text}
    </div>
  );
}

function ResultRow({
  item,
  idx,
  activeIdx,
  onHover,
  onSelect,
  itemRefs,
}: {
  item: CmdItem;
  idx: number;
  activeIdx: number;
  onHover: (i: number) => void;
  onSelect: () => void;
  itemRefs: React.MutableRefObject<(HTMLDivElement | null)[]>;
}) {
  const active = idx === activeIdx;
  return (
    <div
      ref={(el) => { itemRefs.current[idx] = el; }}
      onClick={onSelect}
      onMouseEnter={() => onHover(idx)}
      style={{ background: active ? 'var(--color-surface-hover)' : 'transparent' }}
      className="flex items-center gap-3.5 px-5 py-3 cursor-pointer transition-colors border-b border-[var(--color-border)]/35"
    >
      <div style={{ background: item.bg, color: item.color }} className="w-[36px] h-[36px] rounded-[10px] flex items-center justify-center shrink-0">
        {item.icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-bold text-[0.9rem] truncate text-[var(--color-text)]">{item.title}</div>
        <div className="flex items-center gap-2 mt-0.5 min-w-0">
          <span style={{ background: item.bg, color: item.color }} className="px-1.5 py-0.5 rounded-full text-[0.62rem] font-extrabold shrink-0">
            {item.label}
          </span>
          {item.subtitle && (
            <span className="text-[0.73rem] text-[var(--color-text-muted)] truncate">{item.subtitle}</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {item.isActiveCompany && <Check size={16} color="#10b981" />}
        {item.date && (
          <span className="text-[0.68rem] text-[var(--color-text-muted)]">
            {new Date(item.date).toLocaleDateString('es-AR')}
          </span>
        )}
        {active && !item.isActiveCompany && <ArrowRight size={16} color="var(--color-text-muted)" />}
      </div>
    </div>
  );
}

const kbdStyle: React.CSSProperties = {
  background: 'var(--color-surface)',
  border: '1px solid var(--color-border)',
  borderRadius: '5px',
  padding: '0.1rem 0.38rem',
  fontSize: '0.68rem',
  fontWeight: 800,
  fontFamily: 'inherit',
  marginRight: '0.22rem',
};
