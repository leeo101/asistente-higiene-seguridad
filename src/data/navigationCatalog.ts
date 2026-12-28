export interface NavModuleItem {
  to: string;
  label: string;
  norm?: string;
}

export interface NavModuleCategory {
  id: string;
  title: string;
  accent: string;
  items: NavModuleItem[];
}

export const MODULE_NAVIGATION_CATEGORIES: NavModuleCategory[] = [
  {
    id: 'srt',
    title: 'Protocolos SRT Oficiales',
    accent: '#2563eb',
    items: [
      { to: '/grounding', label: 'Puesta a Tierra (PAT)', norm: 'Res. 900/15' },
      { to: '/lighting', label: 'Iluminación', norm: 'Res. 84/12' },
      { to: '/noise-assessment', label: 'Ruido Laboral', norm: 'Res. 85/12' },
      { to: '/rgrl', label: 'RGRL', norm: 'Res. 463/09' },
      { to: '/rar', label: 'Agentes de Riesgo (RAR)', norm: 'Res. 37/10' },
      { to: '/ppe-tracker', label: 'Entrega de EPP', norm: 'Res. 299/11' },
      { to: '/ergonomics', label: 'Ergonomía', norm: 'Res. 886/15' },
      { to: '/forklifts', label: 'Autoelevadores', norm: 'Res. 960/15' },
      { to: '/thermal-stress', label: 'Estrés Térmico', norm: 'Res. 30/23' },
      { to: '/ventilation', label: 'Ventilación Industrial', norm: 'Dec. 351/79' },
      { to: '/chemical-safety', label: 'Riesgo Químico SGA', norm: 'Res. 801/15' },
    ],
  },
  {
    id: 'high-risk',
    title: 'Alto Riesgo y Permisos',
    accent: '#dc2626',
    items: [
      { to: '/ats', label: 'ATS (Análisis Trabajo Seguro)', norm: 'IPERC' },
      { to: '/risk-matrix', label: 'Matriz de Riesgos (IPERC 5×5)', norm: 'ISO 45001' },
      { to: '/work-permit', label: 'Permisos de Trabajo', norm: 'PT' },
      { to: '/working-at-height', label: 'Trabajo en Altura', norm: 'Res. 61/23' },
      { to: '/confined-space', label: 'Espacios Confinados', norm: 'Res. 953/10' },
      { to: '/hot-work', label: 'Trabajo en Caliente', norm: 'NFPA 51B' },
      { to: '/loto', label: 'Bloqueo y Etiquetado (LOTO)', norm: 'Dec. 351/79' },
      { to: '/excavations', label: 'Excavaciones', norm: 'Dec. 911/96' },
      { to: '/lifting-form', label: 'Izaje y Grúas', norm: 'ASME B30' },
      { to: '/arc-flash', label: 'Arco Eléctrico', norm: 'Res. 3068/14' },
      { to: '/atex', label: 'Atmósferas ATEX', norm: 'IEC 60079' },
      { to: '/racks', label: 'Inspección de Racks', norm: 'IRAM 38500' },
      { to: '/construction-safety-program', label: 'Programa de Obra', norm: 'Res. 51/97' },
    ],
  },
  {
    id: 'fire-env',
    title: 'Incendio, Emergencias y Ambiente',
    accent: '#ea580c',
    items: [
      { to: '/fire-load', label: 'Carga de Fuego', norm: 'Anexo VII' },
      { to: '/extintores', label: 'Control de Extintores', norm: 'IRAM 3517' },
      { to: '/evacuation-history', label: 'Simulador Evacuación', norm: 'NFPA 101' },
      { to: '/drills', label: 'Simulacros', norm: 'Ley 5920' },
      { to: '/emergency-plan', label: 'Plan de Emergencias', norm: 'Res. 905/15' },
      { to: '/first-aid-aed', label: 'Primeros Auxilios y DEA', norm: 'Ley 27.159' },
      { to: '/risk-maps', label: 'Planos y Mapas CAD', norm: 'IRAM 10005' },
      { to: '/environmental', label: 'Monitoreo Ambiental', norm: 'ISO 14001' },
      { to: '/hazardous-waste', label: 'Residuos Peligrosos', norm: 'Ley 24.051' },
    ],
  },
  {
    id: 'management-ai',
    title: 'Gestión, Auditoría e IA',
    accent: '#059669',
    items: [
      { to: '/audit', label: 'Auditorías ISO / SRT', norm: 'ISO 45001' },
      { to: '/capa', label: 'Acciones CAPA', norm: 'Cl. 10.2' },
      { to: '/checklists', label: 'Checklists de Campo' },
      { to: '/legal-matrix', label: 'Matriz Legal' },
      { to: '/accident-investigation', label: 'Investigación Accidentes' },
      { to: '/training-management', label: 'Capacitaciones', norm: 'Res. 905/15' },
      { to: '/toolbox-talk', label: 'Charlas de 5 Minutos' },
      { to: '/medical', label: 'Aptitudes Médicas', norm: 'Res. 37/10' },
      { to: '/contractors', label: 'Contratistas' },
      { to: '/safety-kpis', label: 'KPIs de Seguridad', norm: 'SRT/OIT' },
      { to: '/dossier', label: 'Dossier Auditoría ZIP' },
      { to: '/ai-advisor', label: 'Asesor Normativo IA', norm: 'IA' },
      { to: '/ai-camera', label: 'Cámara EPP IA', norm: 'IA' },
    ],
  },
];

export function normalizeSidebarText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function isSidebarRouteActive(pathname: string, targetPath: string): boolean {
  if (targetPath === '/') return pathname === '/';
  return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
}

export function filterNavigationCategories(
  categories: NavModuleCategory[],
  query: string
): NavModuleCategory[] {
  const q = normalizeSidebarText(query);
  if (!q) return categories;
  return categories
    .map((cat) => ({
      ...cat,
      items: cat.items.filter(
        (m) =>
          normalizeSidebarText(m.label).includes(q) ||
          (m.norm ? normalizeSidebarText(m.norm).includes(q) : false)
      ),
    }))
    .filter((cat) => cat.items.length > 0);
}

export function findCategoryIdForPath(
  categories: NavModuleCategory[],
  pathname: string
): string | null {
  for (const cat of categories) {
    if (cat.items.some((item) => isSidebarRouteActive(pathname, item.to))) {
      return cat.id;
    }
  }
  return null;
}
