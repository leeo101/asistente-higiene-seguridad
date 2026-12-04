export const AUDIT_TYPES = [
  { id: 'internal', name: 'Auditoría Interna SGSST', icon: '📋' },
  { id: 'compliance', name: 'Cumplimiento Legal SRT', icon: '⚖️' },
  { id: 'external', name: 'Auditoría Externa / ART', icon: '🏢' },
  { id: 'certification', name: 'Auditoría de Certificación', icon: '📜' },
  { id: 'surveillance', name: 'Auditoría de Seguimiento', icon: '👁️' },
  { id: 'supplier', name: 'Auditoría a Contratista / Proveedor', icon: '🤝' },
  { id: 'environmental', name: 'Auditoría Ambiental (ISO 14001)', icon: '🌱' }
];

export const AUDIT_STANDARDS = [
  'Ley 19.587 / Dec. 351/79 y Resoluciones SRT',
  'ISO 45001:2018 (Seguridad y Salud en el Trabajo)',
  'ISO 45001:2018 + Ley 19.587 / Dec. 351/79 (Integrada)',
  'Decreto 911/96 (Industria de la Construcción)',
  'ISO 14001:2015 / Ley 24.051 (Gestión Ambiental)',
  'Trinorma Integrada (ISO 45001 / ISO 14001 / ISO 9001)',
  'Res. SRT 463/09 (Relevamiento General de Riesgos Laborales - RGRL)'
];

export const AUDIT_STATUS_OPTIONS = [
  { id: 'planned', label: '📅 Planificada' },
  { id: 'in_progress', label: '⏳ En Curso' },
  { id: 'completed', label: '✅ Completada / Cerrada' },
  { id: 'draft', label: '📝 Borrador' }
];

export const SEVERITY_OPTIONS = [
  { id: 'critical', label: '🔴 Crítico (Riesgo Grave / Inminente)', color: '#dc2626' },
  { id: 'major', label: '🟠 Mayor (Incumplimiento Legal / Normativo)', color: '#ea580c' },
  { id: 'minor', label: '🟡 Menor (Desvío Puntual / Parcial)', color: '#ca8a04' },
  { id: 'observation', label: '🔵 Observación / Oportunidad de Mejora', color: '#2563eb' }
];

export interface AuditChecklistItem {
  id: string | number;
  category?: string;
  question: string;
  legal: string;
  status: 'si' | 'no' | 'na';
  observation: string;
  severity?: 'critical' | 'major' | 'minor' | 'observation';
  correctiveAction?: string;
  responsible?: string;
  dueDate?: string;
}

// Bancos de preguntas completos por plantilla profesional
export const CHECKLIST_TEMPLATES: Record<
  string,
  {
    name: string;
    shortName: string;
    badge: string;
    standard: string;
    defaultObjective: string;
    defaultScope: string;
    items: Omit<AuditChecklistItem, 'status' | 'observation'>[];
  }
> = {
  srt_integral: {
    name: '⚖️ Integral SRT Argentina (Ley 19.587 / Dec. 351/79)',
    shortName: '⚖️ Ley 19.587 / SRT',
    badge: '24 Puntos • 7 Bloques',
    standard: 'Ley 19.587 / Dec. 351/79 y Resoluciones SRT',
    defaultObjective:
      'Verificar en planta el grado de cumplimiento técnico-legal en materia de Higiene y Seguridad en el Trabajo conforme a la Ley Nacional N° 19.587, su Decreto Reglamentario N° 351/79 y Resoluciones vigentes de la Superintendencia de Riesgos del Trabajo (SRT).',
    defaultScope:
      'Inspección ocular en sectores operativos, depósitos, instalaciones eléctricas, medios de evacuación y control documental del legajo técnico de Higiene y Seguridad.',
    items: [
      {
        id: 'SRT-1.1',
        category: '1. Gestión Legal y ART',
        legal: 'Ley 19.587 / Dec. 1338/96',
        question: '¿El establecimiento cuenta con Servicio de Higiene y Seguridad con asignación de horas profesionales vigentes y legajo técnico actualizado?',
        correctiveAction: 'Designar responsable de Higiene y Seguridad matriculado y actualizar legajo técnico.'
      },
      {
        id: 'SRT-1.2',
        category: '1. Gestión Legal y ART',
        legal: 'Res. SRT 463/09 y Res. 45/2026',
        question: '¿Se encuentra presentado y vigente el Relevamiento General de Riesgos Laborales (RGRL) y la Declaración Jurada anual ante la ART?',
        correctiveAction: 'Actualizar y presentar el formulario RGRL y plan de regularización en ventanilla electrónica de la ART.'
      },
      {
        id: 'SRT-1.3',
        category: '1. Gestión Legal y ART',
        legal: 'Res. SRT 37/10',
        question: '¿Se presentó la Nómina de Personal Expuesto (RAR) para la realización de los exámenes médicos periódicos obligatorios?',
        correctiveAction: 'Confeccionar y remitir el Relevamiento de Agentes de Riesgo (RAR) actualizado a la ART.'
      },
      {
        id: 'SRT-1.4',
        category: '1. Gestión Legal y ART',
        legal: 'Res. SRT 70/97 / Ley 16.600',
        question: '¿Se exhibe en lugar visible el Afiche informativo de la ART con teléfonos de emergencia y se cuenta con Seguro de Vida Obligatorio vigente?',
        correctiveAction: 'Colocar cartel oficial de ART en ingreso/comedor y archivar póliza vigente de Seguro de Vida Obligatorio.'
      },
      {
        id: 'SRT-2.1',
        category: '2. Elementos de Protección Personal (EPP)',
        legal: 'Res. SRT 299/11',
        question: '¿Se registra la entrega de Elementos de Protección Personal y Ropa de Trabajo en la planilla oficial firmada por cada trabajador?',
        correctiveAction: 'Completar y hacer firmar las planillas individuales de entrega de EPP según el Anexo de la Res. SRT 299/11.'
      },
      {
        id: 'SRT-2.2',
        category: '2. Elementos de Protección Personal (EPP)',
        legal: 'Res. SIyC 18/25 / IRAM',
        question: '¿Todos los EPP entregados poseen certificación vigente (IRAM/UL) y marcado AR con trazabilidad verificable?',
        correctiveAction: 'Reemplazar los EPP sin certificación por elementos homologados con sello IRAM / Marcado AR.'
      },
      {
        id: 'SRT-2.3',
        category: '2. Elementos de Protección Personal (EPP)',
        legal: 'Dec. 351/79 Cap. 19',
        question: '¿Se verifica en planta el uso efectivo, correcto estado de conservación y reposición oportuna de los EPP acordes al riesgo del puesto?',
        correctiveAction: 'Reforzar supervisión operativa en planta y reponer EPP desgastados o dañados.'
      },
      {
        id: 'SRT-3.1',
        category: '3. Riesgo Eléctrico y Puesta a Tierra',
        legal: 'Res. SRT 900/15',
        question: '¿Cuenta con Protocolo Oficial de Medición de Puesta a Tierra y Continuidad de las Masas vigente (antigüedad menor a 12 meses)?',
        correctiveAction: 'Ejecutar medición anual de puesta a tierra y continuidad con instrumento calibrado bajo protocolo Res. SRT 900/15.'
      },
      {
        id: 'SRT-3.2',
        category: '3. Riesgo Eléctrico y Puesta a Tierra',
        legal: 'Dec. 351/79 Anexo VI / AEA 90364',
        question: '¿Todos los circuitos cuentan con interruptor diferencial (disyuntor ≤ 30 mA) e interruptor termomagnético operativos y con prueba mensual?',
        correctiveAction: 'Instalar/reemplazar protecciones diferenciales de 30 mA en todos los circuitos terminales.'
      },
      {
        id: 'SRT-3.3',
        category: '3. Riesgo Eléctrico y Puesta a Tierra',
        legal: 'Dec. 351/79 Anexo VI',
        question: '¿Los tableros eléctricos poseen gabinete estanco, contratapa ciega cubre-bornes, señalización de riesgo eléctrico, llave y diagrama unifilar?',
        correctiveAction: 'Instalar contratapa aislante cubre-bornes, identificar circuitos y colocar pictograma de riesgo eléctrico.'
      },
      {
        id: 'SRT-3.4',
        category: '3. Riesgo Eléctrico y Puesta a Tierra',
        legal: 'Dec. 351/79 Anexo VI Pto. 3',
        question: '¿Se aplica procedimiento de Bloqueo y Etiquetado (LOTO) con candado y tarjeta personal antes de intervenir equipos o tableros?',
        correctiveAction: 'Proveer kit de bloqueo LOTO y exigir consignación y verificación de energía cero antes de mantenimiento.'
      },
      {
        id: 'SRT-4.1',
        category: '4. Protección Contra Incendios y Evacuación',
        legal: 'Dec. 351/79 Cap. 18 Anexo VII',
        question: '¿El establecimiento cuenta con Estudio de Carga de Fuego actualizado que determine el potencial extintor requerido por sector?',
        correctiveAction: 'Confeccionar Estudio de Carga de Fuego firmado por profesional habilitado conforme Anexo VII.'
      },
      {
        id: 'SRT-4.2',
        category: '4. Protección Contra Incendios y Evacuación',
        legal: 'Dec. 351/79 Cap. 18 / IRAM 3517-2',
        question: '¿Los extintores poseen carga y prueba hidráulica vigente, oblea reglamentaria, chapa baliza, altura adecuada y acceso libre de obstáculos?',
        correctiveAction: 'Recargar extintores vencidos, despejar obstrucciones y colocar chapa baliza reglamentaria.'
      },
      {
        id: 'SRT-4.3',
        category: '4. Protección Contra Incendios y Evacuación',
        legal: 'Dec. 351/79 Art. 172',
        question: '¿Las vías de escape y salidas de emergencia están señalizadas, despejadas, abren en sentido de evacuación y poseen iluminación de emergencia autónoma?',
        correctiveAction: 'Liberar pasillos de evacuación, verificar luminarias autónomas de emergencia y señalización fotoluminiscente.'
      },
      {
        id: 'SRT-4.4',
        category: '4. Protección Contra Incendios y Evacuación',
        legal: 'Dec. 351/79 Art. 187',
        question: '¿Se cuenta con Plan de Evacuación documentado, roles de brigada asignados y registro de simulacro de evacuación realizado en el último año?',
        correctiveAction: 'Realizar simulacro anual de evacuación y labrar acta con tiempos de respuesta y oportunidades de mejora.'
      },
      {
        id: 'SRT-5.1',
        category: '5. Higiene Industrial y Ergonomía',
        legal: 'Res. SRT 84/12',
        question: '¿Cuenta con Protocolo Oficial de Medición de Iluminación vigente (< 12 meses) y los niveles en lux cumplen con el Decreto 351/79 Anexo IV?',
        correctiveAction: 'Realizar protocolo anual Res. SRT 84/12 y adecuar luminarias en puestos con nivel deficitario.'
      },
      {
        id: 'SRT-5.2',
        category: '5. Higiene Industrial y Ergonomía',
        legal: 'Res. SRT 85/12',
        question: '¿Cuenta con Protocolo Oficial de Medición de Nivel Sonoro Continuo Equivalente vigente (< 12 meses) con valores ≤ 85 dBA o programa de conservación auditiva?',
        correctiveAction: 'Ejecutar medición de ruido Res. SRT 85/12 e implementar controles de ingeniería y protección auditiva.'
      },
      {
        id: 'SRT-5.3',
        category: '5. Higiene Industrial y Ergonomía',
        legal: 'Res. SRT 886/15 / Res. 295/03',
        question: '¿Se encuentra implementado el Programa de Ergonomía Integrado (Planillas 1, 2, 3 y 4 de la Res. SRT 886/15) en los puestos operativos?',
        correctiveAction: 'Relevar puestos de trabajo mediante las Planillas 1 y 2 de la Res. SRT 886/15 y definir mejoras ergonómicas.'
      },
      {
        id: 'SRT-5.4',
        category: '5. Higiene Industrial y Ergonomía',
        legal: 'Dec. 351/79 Art. 57 y 58',
        question: '¿Se realizaron los análisis bacteriológicos (semestral) y físico-químicos (anual) del agua de consumo humano con resultado apto?',
        correctiveAction: 'Tomar muestras de agua con laboratorio habilitado para análisis físico-químico y bacteriológico.'
      },
      {
        id: 'SRT-6.1',
        category: '6. Máquinas, Autoelevadores e Izaje',
        legal: 'Dec. 351/79 Cap. 15',
        question: '¿Todas las máquinas y herramientas cuentan con resguardos fijos/móviles en poleas, correas, engranajes y parada de emergencia tipo golpe de puño?',
        correctiveAction: 'Instalar protecciones mecánicas fijas o enclavadas en partes rotativas y puntos de atrapamiento.'
      },
      {
        id: 'SRT-6.2',
        category: '6. Máquinas, Autoelevadores e Izaje',
        legal: 'Res. SRT 960/15',
        question: '¿Los autoelevadores cuentan con checklist diario pre-uso, alarma de retroceso, cinturón, matafuego, certificación técnica anual y operadores habilitados?',
        correctiveAction: 'Completar checklist diario pre-operacional, capacitar/habilitar operadores y verificar dispositivos de seguridad Res. 960/15.'
      },
      {
        id: 'SRT-6.3',
        category: '6. Máquinas, Autoelevadores e Izaje',
        legal: 'Dec. 351/79 Cap. 15 y 16',
        question: '¿Los aparatos sometidos a presión (compresores/calderas) y equipos de izaje (aparejos, eslingas, ganchos con traba) poseen inspección y ensayos vigentes?',
        correctiveAction: 'Realizar inspección técnica y ensayos no destructivos/prueba hidráulica en compresores y elementos de izaje.'
      },
      {
        id: 'SRT-7.1',
        category: '7. Químicos, Capacitación y Salud Ocupacional',
        legal: 'Res. SRT 801/15 (SGA)',
        question: '¿Todos los productos químicos cuentan con rotulado SGA (Sistema Globalmente Armonizado), Fichas de Datos de Seguridad (FDS) en español y bateas de contención?',
        correctiveAction: 'Rotular envases y trasvases según SGA (Res. SRT 801/15), disponibilizar FDS en sector e instalar batea de contención.'
      },
      {
        id: 'SRT-7.2',
        category: '7. Químicos, Capacitación y Salud Ocupacional',
        legal: 'Dec. 351/79 Cap. 21 / Res. SRT 28/2026',
        question: '¿Se cumple el Plan Anual de Capacitación firmado por los trabajadores, incluyendo primeros auxilios, riesgos específicos y factores psicosociales?',
        correctiveAction: 'Dictar las capacitaciones pendientes del cronograma anual y registrar constancias firmadas.'
      }
    ]
  },

  iso_45001: {
    name: '🌐 Norma ISO 45001:2018 Completa (Cláusulas 4 a 10)',
    shortName: '🌐 ISO 45001:2018',
    badge: '22 Puntos • Cláusulas 4-10',
    standard: 'ISO 45001:2018 (Seguridad y Salud en el Trabajo)',
    defaultObjective:
      'Evaluar la conformidad, implementación eficaz y mantenimiento del Sistema de Gestión de la Seguridad y Salud en el Trabajo (SGSST) con respecto a los requisitos de la norma internacional ISO 45001:2018 y directrices de auditoría ISO 19011.',
    defaultScope:
      'Todos los procesos estratégicos, operativos y de soporte comprendidos dentro del alcance del Sistema de Gestión de SST de la organización.',
    items: [
      { id: 'ISO-4.1', category: 'Cláusula 4: Contexto de la Organización', legal: 'ISO 45001 Cl. 4.1', question: '¿Se han determinado y actualizado las cuestiones internas y externas pertinentes para el propósito del SGSST?' },
      { id: 'ISO-4.2', category: 'Cláusula 4: Contexto de la Organización', legal: 'ISO 45001 Cl. 4.2', question: '¿Se han identificado las necesidades y expectativas de los trabajadores y otras partes interesadas y cuáles son requisitos legales?' },
      { id: 'ISO-4.3', category: 'Cláusula 4: Contexto de la Organización', legal: 'ISO 45001 Cl. 4.3 / 4.4', question: '¿El alcance del SGSST está documentado y se han establecido los procesos necesarios y sus interacciones?' },
      { id: 'ISO-5.1', category: 'Cláusula 5: Liderazgo y Participación', legal: 'ISO 45001 Cl. 5.1', question: '¿La Alta Dirección demuestra liderazgo y compromiso asumiendo la rendición de cuentas por la prevención de lesiones y deterioro de la salud?' },
      { id: 'ISO-5.2', category: 'Cláusula 5: Liderazgo y Participación', legal: 'ISO 45001 Cl. 5.2', question: '¿Existe una Política de SST aprobada, comunicada y disponible que incluya el compromiso de eliminar peligros y reducir riesgos?' },
      { id: 'ISO-5.3', category: 'Cláusula 5: Liderazgo y Participación', legal: 'ISO 45001 Cl. 5.3', question: '¿Se han asignado y comunicado los roles, responsabilidades y autoridades dentro del SGSST en todos los niveles?' },
      { id: 'ISO-5.4', category: 'Cláusula 5: Liderazgo y Participación', legal: 'ISO 45001 Cl. 5.4', question: '¿Existen mecanismos activos de consulta y participación de los trabajadores no directivos en la identificación de peligros y toma de decisiones?' },
      { id: 'ISO-6.1.2', category: 'Cláusula 6: Planificación', legal: 'ISO 45001 Cl. 6.1.2', question: '¿La matriz IPER (Identificación de Peligros y Evaluación de Riesgos) contempla actividades rutinarias, no rutinarias, emergencias y factores humanos?' },
      { id: 'ISO-6.1.3', category: 'Cláusula 6: Planificación', legal: 'ISO 45001 Cl. 6.1.3', question: '¿Existe una Matriz de Requisitos Legales y Otros Requisitos actualizada y accesible?' },
      { id: 'ISO-6.2', category: 'Cláusula 6: Planificación', legal: 'ISO 45001 Cl. 6.2', question: '¿Se han establecido objetivos de SST medibles, con metas, recursos, responsables, plazos e indicadores de seguimiento?' },
      { id: 'ISO-7.2', category: 'Cláusula 7: Apoyo', legal: 'ISO 45001 Cl. 7.1 / 7.2', question: '¿Se asegura y documenta la competencia del personal en base a educación, formación o experiencia para tareas con impacto en SST?' },
      { id: 'ISO-7.3', category: 'Cláusula 7: Apoyo', legal: 'ISO 45001 Cl. 7.3 / 7.4', question: '¿Los trabajadores tienen toma de conciencia sobre la política, peligros y su derecho a retirarse de situaciones de peligro inminente?' },
      { id: 'ISO-7.5', category: 'Cláusula 7: Apoyo', legal: 'ISO 45001 Cl. 7.5', question: '¿La información documentada del SGSST está controlada en cuanto a versión, aprobación, disponibilidad y retención?' },
      { id: 'ISO-8.1.2', category: 'Cláusula 8: Operación', legal: 'ISO 45001 Cl. 8.1.1 / 8.1.2', question: '¿Se aplican controles operacionales siguiendo estrictamente la Jerarquía de Controles (Eliminación, Sustitución, Ingeniería, Administrativos, EPP)?' },
      { id: 'ISO-8.1.3', category: 'Cláusula 8: Operación', legal: 'ISO 45001 Cl. 8.1.3', question: '¿Se aplica un procedimiento de Gestión del Cambio (MOC) antes de introducir nuevos equipos, sustancias, procesos o cambios organizacionales?' },
      { id: 'ISO-8.1.4', category: 'Cláusula 8: Operación', legal: 'ISO 45001 Cl. 8.1.4', question: '¿Se controlan las compras y se verifica el cumplimiento de criterios de SST en contratistas y procesos contratados externamente?' },
      { id: 'ISO-8.2', category: 'Cláusula 8: Operación', legal: 'ISO 45001 Cl. 8.2', question: '¿Se mantienen planes de preparación y respuesta ante emergencias y se realizan pruebas periódicas (simulacros) evaluando su eficacia?' },
      { id: 'ISO-9.1', category: 'Cláusula 9: Evaluación del Desempeño', legal: 'ISO 45001 Cl. 9.1.1 / 9.1.2', question: '¿Se realiza seguimiento y medición del desempeño de SST (indicadores reactivos y proactivos), calibración de equipos y evaluación de cumplimiento legal?' },
      { id: 'ISO-9.2', category: 'Cláusula 9: Evaluación del Desempeño', legal: 'ISO 45001 Cl. 9.2', question: '¿Se ejecuta el programa anual de auditorías internas con auditores objetivos e imparciales y se comunican sus resultados?' },
      { id: 'ISO-9.3', category: 'Cláusula 9: Evaluación del Desempeño', legal: 'ISO 45001 Cl. 9.3', question: '¿La Alta Dirección realiza la Revisión por la Dirección a intervalos planificados con todas las entradas y salidas requeridas por la norma?' },
      { id: 'ISO-10.2', category: 'Cláusula 10: Mejora', legal: 'ISO 45001 Cl. 10.2', question: '¿Se investigan los incidentes y no conformidades determinando la causa raíz (5 Porqués / Ishikawa) y verificando la eficacia de las acciones correctivas?' },
      { id: 'ISO-10.3', category: 'Cláusula 10: Mejora', legal: 'ISO 45001 Cl. 10.3', question: '¿Se evidencian acciones concretas de mejora continua que eleven la cultura preventiva y el desempeño del SGSST?' }
    ]
  },

  construccion_911: {
    name: '🏗️ Obras en Construcción (Decreto 911/96 y Res. SRT)',
    shortName: '🏗️ Obras Dec. 911/96',
    badge: '16 Puntos • Obra',
    standard: 'Decreto 911/96 (Industria de la Construcción)',
    defaultObjective:
      'Auditar las condiciones de Higiene y Seguridad en obra conforme al Decreto N° 911/96 y Resoluciones SRT N° 231/96, 51/97, 35/98 y 319/99, verificando protecciones colectivas, trabajo en altura, excavaciones e instalaciones provisorias.',
    defaultScope:
      'Frentes de obra activos, obradores, tableros eléctricos de obra, andamios, excavaciones y legajo técnico en obrador.',
    items: [
      { id: 'OBR-1', category: '1. Legajo Técnico y Documentación de Obra', legal: 'Res. SRT 51/97 / 35/98', question: '¿Se encuentra en obra el Programa de Seguridad Único aprobado por la ART y el Aviso de Inicio de Obra vigente?' },
      { id: 'OBR-2', category: '1. Legajo Técnico y Documentación de Obra', legal: 'Dec. 911/96 Art. 20 / Res. 231/96', question: '¿Se encuentra actualizado el Legajo Técnico en obra con visitas del profesional de HyS, certificados de cobertura ART con cláusula de no repetición y entregas de EPP?' },
      { id: 'OBR-3', category: '2. Infraestructura y Servicios de Obra', legal: 'Res. SRT 231/96 Art. 1', question: '¿La obra cuenta con baños y vestuarios higiénicos, comedor adecuado, provisión de agua potable y botiquín de primeros auxilios?' },
      { id: 'OBR-4', category: '2. Infraestructura y Servicios de Obra', legal: 'Dec. 911/96 Cap. 5', question: '¿La circulación peatonal y vehicular en obra está señalizada, ordenada, libre de escombros y con clavos/hierros expuestos protegidos (capuchones)?' },
      { id: 'OBR-5', category: '3. Protecciones Colectivas y Trabajo en Altura', legal: 'Dec. 911/96 Art. 52 y 218', question: '¿Todos los bordes de losa, huecos de ascensor, aberturas y desniveles poseen barandas rígidas reglamentarias (1 m de alto, travesaño a 0,50 m y rodapié de 15 cm)?' },
      { id: 'OBR-6', category: '3. Protecciones Colectivas y Trabajo en Altura', legal: 'Dec. 911/96 Art. 54', question: '¿En trabajos con riesgo de caída superior a 2 metros los operarios utilizan arnés de cuerpo completo certificado amarrado a línea de vida o punto fijo independiente?' },
      { id: 'OBR-7', category: '4. Andamios, Silletas y Escaleras', legal: 'Dec. 911/96 Art. 221-232', question: '¿Los andamios poseen plataforma completa de mín. 60 cm trabada, barandas perimetrales, rodapié, arriostramiento a estructura y tarjeta de habilitación verde?' },
      { id: 'OBR-8', category: '4. Andamios, Silletas y Escaleras', legal: 'Dec. 911/96 Art. 210', question: '¿Las escaleras de mano poseen zapatas antideslizantes, sobrepasan 1 m el punto de apoyo superior y se encuentran amarradas?' },
      { id: 'OBR-9', category: '5. Excavaciones, Submuraciones y Demoliciones', legal: 'Dec. 911/96 Art. 147 / Res. 503/14', question: '¿Las excavaciones de más de 1,20 m cuentan con estudio de suelo, entibamiento/talud seguro, vallado perimetral y escaleras de escape cada 15 m?' },
      { id: 'OBR-10', category: '5. Excavaciones, Submuraciones y Demoliciones', legal: 'Res. SRT 503/14', question: '¿Se verificó la ausencia e interferencia de instalaciones subterráneas (gas, electricidad, agua) previo al inicio de la excavación y el acopio está a más de 2 m del borde?' },
      { id: 'OBR-11', category: '6. Instalación Eléctrica Provisoria de Obra', legal: 'Dec. 911/96 Art. 86-88', question: '¿El tablero principal y los tableros seccionales de obra son estancos (IP54), poseen disyuntor diferencial de 30 mA, llave térmica y puesta a tierra medida?' },
      { id: 'OBR-12', category: '6. Instalación Eléctrica Provisoria de Obra', legal: 'Dec. 911/96 Art. 89', question: '¿Los cables eléctricos en obra son tipo taller envainados sin empalmes precarios, tendidos de forma aérea (>2,40 m) o protegidos contra el paso de vehículos y humedad?' },
      { id: 'OBR-13', category: '7. Máquinas, Hormigoneras, Grúas e Izaje', legal: 'Dec. 911/96 Art. 189 y 265', question: '¿La sierra circular, hormigonera y herramientas eléctricas portátiles poseen carcasa protectora de hoja/poleas y doble aislación o puesta a tierra?' },
      { id: 'OBR-14', category: '7. Máquinas, Hormigoneras, Grúas e Izaje', legal: 'Dec. 911/96 Cap. 11', question: '¿Los equipos de izaje (grúas, guinches, eslingas, grilletes) cuentan con tabla de carga visible, gancho con pestillo de seguridad y zona de izaje vallada?' },
      { id: 'OBR-15', category: '8. EPP y Capacitación en Obra', legal: 'Dec. 911/96 Cap. 6 / Res. 299/11', question: '¿Todo el personal en obra utiliza casco, calzado de seguridad con puntera, protección ocular/auditiva y chaleco reflectivo?' },
      { id: 'OBR-16', category: '8. EPP y Capacitación en Obra', legal: 'Dec. 911/96 Cap. 3', question: '¿Se dictan y registran las charlas diarias de 5 minutos (Toolbox Talk) y la inducción de ingreso a todo trabajador nuevo o subcontratista?' }
    ]
  },

  ambiental_14001: {
    name: '🌱 Auditoría Ambiental (ISO 14001:2015 / Ley 24.051)',
    shortName: '🌱 Ambiental ISO 14001',
    badge: '14 Puntos • Medio Ambiente',
    standard: 'ISO 14001:2015 / Ley 24.051 (Gestión Ambiental)',
    defaultObjective:
      'Evaluar el desempeño ambiental del establecimiento, la gestión integral de residuos peligrosos/especiales, efluentes líquidos, emisiones gaseosas y la preparación ante contingencias ambientales según ISO 14001:2015 y Ley N° 24.051.',
    defaultScope:
      'Depósito transitorio de residuos peligrosos, planta de tratamiento de efluentes, almacén de sustancias químicas, conductos de emisión y documentación ambiental.',
    items: [
      { id: 'AMB-1', category: '1. Gestión y Permisos Ambientales', legal: 'ISO 14001 Cl. 6.1.2 / Ley 25.675', question: '¿El establecimiento cuenta con Matriz de Aspectos e Impactos Ambientales (MAIA) actualizada para condiciones normales, anormales y de emergencia?' },
      { id: 'AMB-2', category: '1. Gestión y Permisos Ambientales', legal: 'Ley 24.051 / Normativa Provincial', question: '¿Se encuentra vigente el Certificado de Aptitud Ambiental y la inscripción como Generador de Residuos Peligrosos / Especiales?' },
      { id: 'AMB-3', category: '2. Gestión de Residuos Peligrosos e Industriales', legal: 'Ley 24.051 / Dec. 831/93', question: '¿Existe segregación en origen de residuos (domiciliarios, reciclables, peligrosos/especiales) en contenedores diferenciados y rotulados por corriente (Y)?' },
      { id: 'AMB-4', category: '2. Gestión de Residuos Peligrosos e Industriales', legal: 'Ley 24.051', question: '¿El depósito transitorio de residuos peligrosos es techado, cerrado, ventilado, con piso impermeable, batea/pendiente de contención de derrames y acceso restringido?' },
      { id: 'AMB-5', category: '2. Gestión de Residuos Peligrosos e Industriales', legal: 'Ley 24.051 Art. 12', question: '¿Se archivan todos los Manifiestos de Transporte y los Certificados de Tratamiento y Disposición Final emitidos por operadores habilitados?' },
      { id: 'AMB-6', category: '3. Efluentes Líquidos y Emisiones Gaseosas', legal: 'Dec. 674/89 / Autoridad del Agua', question: '¿Los efluentes líquidos industriales pasan por planta de tratamiento/cámara decantadora y cuentan con cámara toma-muestras accesible y aforo?' },
      { id: 'AMB-7', category: '3. Efluentes Líquidos y Emisiones Gaseosas', legal: 'Normativa Ambiental Vigente', question: '¿Se realizan los monitoreos periódicos de calidad de efluentes líquidos y emisiones gaseosas por conducto con protocolo de laboratorio habilitado dentro de los límites de vuelco?' },
      { id: 'AMB-8', category: '4. Almacenamiento Químico y Prevención de Derrames', legal: 'ISO 14001 Cl. 8.1 / Res. 801/15', question: '¿Los tambores, IBC y tanques de combustibles/químicos cuentan con batea de contención secundaria con capacidad ≥ 110% del envase de mayor volumen?' },
      { id: 'AMB-9', category: '4. Almacenamiento Químico y Prevención de Derrames', legal: 'ISO 14001 Cl. 8.1', question: '¿Se respeta la matriz de compatibilidad química en el almacenamiento y no existen drenajes pluviales abiertos conectados a zonas con riesgo de derrame?' },
      { id: 'AMB-10', category: '5. Respuesta ante Contingencias Ambientales', legal: 'ISO 14001 Cl. 8.2', question: '¿Existen Kits Antiderrame completos (paños/almohadillas absorbentes, turba/sepiolita, pala antichispa, bolsas amarillas/rojas y EPP) cerca de las áreas críticas?' },
      { id: 'AMB-11', category: '5. Respuesta ante Contingencias Ambientales', legal: 'ISO 14001 Cl. 8.2', question: '¿Se cuenta con ducha de emergencia y lavaojos operativos a menos de 10 segundos de alcance en las zonas de manipulación de químicos?' },
      { id: 'AMB-12', category: '5. Respuesta ante Contingencias Ambientales', legal: 'ISO 14001 Cl. 8.2', question: '¿Se ha realizado al menos un simulacro anual de derrame químico / contingencia ambiental con evaluación de respuesta?' },
      { id: 'AMB-13', category: '6. Uso Sostenible de Recursos y Ruido Ambiental', legal: 'ISO 14001 Cl. 9.1 / IRAM 4062', question: '¿Se monitorea el nivel de ruido ambiental hacia linderos (IRAM 4062) y se llevan indicadores de consumo de agua, energía y generación de residuos?' },
      { id: 'AMB-14', category: '6. Uso Sostenible de Recursos y Ruido Ambiental', legal: 'ISO 14001 Cl. 7.2 / 7.3', question: '¿El personal operativo recibió capacitación ambiental en segregación de residuos y actuación ante derrames?' }
    ]
  },

  operativa_pts: {
    name: '🏭 Seguridad Operativa, Trabajos Críticos y 5S',
    shortName: '🏭 Planta / PTS / 5S',
    badge: '14 Puntos • Planta / PTS',
    standard: 'ISO 45001:2018 + Ley 19.587 / Dec. 351/79 (Integrada)',
    defaultObjective:
      'Verificar el control operativo en tareas críticas (Trabajos en Caliente, Espacios Confinados, Altura, LOTO e Izaje), almacenamiento en racks y estándares de Orden y Limpieza (5S) en planta.',
    defaultScope:
      'Naves industriales, talleres de mantenimiento, almacenes de racks, sectores de intervención de contratistas y permisos de trabajo activos.',
    items: [
      { id: 'OPE-1', category: '1. Permisos de Trabajo Seguro (PTS) y ATS', legal: 'ISO 45001 Cl. 8.1 / Procedimiento PTS', question: '¿Toda tarea no rutinaria o de alto riesgo cuenta con Análisis de Trabajo Seguro (ATS) y Permiso de Trabajo firmado en el puesto antes de iniciar?' },
      { id: 'OPE-2', category: '1. Permisos de Trabajo Seguro (PTS) y ATS', legal: 'Dec. 351/79 Cap. 18 / NFPA 51B', question: '¿En Trabajos en Caliente (soldadura/amolado) se despejan inflamables en radio de 11 m, se colocan mantas ignífugas, extintor en sitio y guardia de cenizas por 30-60 min?' },
      { id: 'OPE-3', category: '2. Espacios Confinados y Atmósferas Peligrosas', legal: 'IRAM 3625 / OSHA 1910.146', question: '¿Antes y durante el ingreso a espacios confinados se mide y registra atmósfera con detector multigas calibrado (O2: 19.5%-23.5%, LEL < 10%, CO y H2S)?' },
      { id: 'OPE-4', category: '2. Espacios Confinados y Atmósferas Peligrosas', legal: 'IRAM 3625', question: '¿En espacios confinados se dispone de vigía permanente en el exterior, ventilación forzada, arnés con línea de rescate y trípode/sistema de extracción?' },
      { id: 'OPE-5', category: '3. Bloqueo y Etiquetado de Energías (LOTO)', legal: 'OSHA 1910.147 / Dec. 351/79', question: '¿Se identifican y bloquean todas las fuentes de energía (eléctrica, neumática, hidráulica, térmica, gravitacional) con candado individual y prueba de energía cero?' },
      { id: 'OPE-6', category: '4. Trabajo en Altura e Izaje Crítico', legal: 'Dec. 351/79 / IRAM 3622', question: '¿En trabajos en altura (>1,80 / 2 m) se inspeccionan arneses, cabos de vida con amortiguador y plataformas elevadoras (PEMP/tijera) antes del uso?' },
      { id: 'OPE-7', category: '4. Trabajo en Altura e Izaje Crítico', legal: 'ASME B30 / Dec. 351/79', question: '¿Las maniobras de izaje cuentan con eslingas/cadenas sin daños visibles, ganchos con seguro funcional y prohibición estricta de tránsito bajo carga suspendida?' },
      { id: 'OPE-8', category: '5. Almacenamiento, Racks y Movimiento de Cargas', legal: 'IRAM-ISO / EN 15635 / Res. 960/15', question: '¿Las estanterías metálicas (racks) poseen cartel de carga máxima admisible por nivel, protectores de puntales, anclaje al piso y ausencia de vigas/columnas deformadas?' },
      { id: 'OPE-9', category: '5. Almacenamiento, Racks y Movimiento de Cargas', legal: 'Dec. 351/79 Art. 42', question: '¿Los pallets están en buen estado, la mercadería estibada de forma estable/filmada y se respeta la separación entre peatones y autoelevadores?' },
      { id: 'OPE-10', category: '6. Orden, Limpieza (5S) y Condiciones Edilicias', legal: 'Dec. 351/79 Art. 42-45', question: '¿Los pisos de planta están limpios, sin manchas de aceite/grasa, con pasillos peatonales demarcados en amarillo y libres de obstrucciones?' },
      { id: 'OPE-11', category: '6. Orden, Limpieza (5S) y Condiciones Edilicias', legal: 'Dec. 351/79 Cap. 12', question: '¿Las herramientas manuales y eléctricas se almacenan ordenadas en tableros/pañol y los cables o mangueras no cruzan zonas de paso generando riesgo de tropiezo?' },
      { id: 'OPE-12', category: '7. Control de Contratistas y Emergencias', legal: 'ISO 45001 Cl. 8.1.4', question: '¿Las empresas contratistas en planta presentaron cobertura ART vigente, cláusula de no repetición, nómina, inducción de seguridad y entrega de EPP?' },
      { id: 'OPE-13', category: '7. Control de Contratistas y Emergencias', legal: 'Dec. 351/79 Cap. 18', question: '¿Los pulsadores de alarma, detectores de humo, hidrantes, botiquines y desfibrilador (DEA) están señalizados, accesibles y con revisión mensual al día?' },
      { id: 'OPE-14', category: '7. Control de Contratistas y Emergencias', legal: 'ISO 45001 Cl. 10.2', question: '¿Se reportan e investigan los cuasi-accidentes (Near Miss) y tarjetas STOP detectadas durante la operación?' }
    ]
  }
};

export const ISO_CHECKLIST_BASE: Record<string, Omit<AuditChecklistItem, 'status' | 'observation'>[]> = {
  context: CHECKLIST_TEMPLATES.iso_45001.items.filter((i) => String(i.id).startsWith('ISO-4.')),
  leadership: CHECKLIST_TEMPLATES.iso_45001.items.filter((i) => String(i.id).startsWith('ISO-5.')),
  planning: CHECKLIST_TEMPLATES.iso_45001.items.filter((i) => String(i.id).startsWith('ISO-6.')),
  support: CHECKLIST_TEMPLATES.iso_45001.items.filter((i) => String(i.id).startsWith('ISO-7.')),
  operation: CHECKLIST_TEMPLATES.iso_45001.items.filter((i) => String(i.id).startsWith('ISO-8.')),
  performance: CHECKLIST_TEMPLATES.iso_45001.items.filter((i) => String(i.id).startsWith('ISO-9.')),
  improvement: CHECKLIST_TEMPLATES.iso_45001.items.filter((i) => String(i.id).startsWith('ISO-10.'))
};

// Estilos de alto contraste para los botones Conforme / Desvío / N/A (visibles en modo claro y oscuro)
