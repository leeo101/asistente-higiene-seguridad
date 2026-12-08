export interface ToolboxTopicTemplate {
  icon: string;
  label: string;
  script: string;
}

export interface ToolboxAttendee {
  id: string;
  nombre: string;
  dni: string;
  firma: boolean;
  firmaImagen?: string;
}

export interface DirectoryWorker {
  nombre: string;
  dni: string;
  sector?: string;
}

export const TOOLBOX_TOPICS_TEMPLATES: ToolboxTopicTemplate[] = [
  {
    icon: '🦺',
    label: 'Uso correcto de EPP',
    script: `1. RIESGOS CLAVE:
• Lesiones oculares por proyección de partículas, golpes en cabeza/pies y cortes por no usar o usar mal el EPP.

2. REGLAS DE ORO:
• Revisar el estado del EPP antes de iniciar el turno (sin roturas, vence o desgaste excesivo).
• El EPP no evita el accidente, reduce la gravedad: primero controlar el riesgo en la fuente.
• Solicitar reposición inmediata si un elemento se daña o pierde ajuste.

3. EPP OBLIGATORIO:
• Casco de seguridad, calzado con puntera de protección, lentes de seguridad y guantes acordes a la tarea.

4. PREGUNTA DE CIERRE:
• ¿Todos verificaron hoy que su EPP está en condiciones y ajustado correctamente?`,
  },
  {
    icon: '🧹',
    label: 'Orden y limpieza en el lugar de trabajo',
    script: `1. RIESGOS CLAVE:
• Caídas al mismo nivel, tropiezos con cables/herramientas, obstrucción de salidas de emergencia e incendios por acumulación de residuos.

2. REGLAS DE ORO:
• Mantener pasillos, escaleras, matafuegos y tableros eléctricos 100% despejados.
• Limpiar derrames de aceites o líquidos de inmediato y señalizar piso húmedo.
• Aplicar la regla: "lo que se usa se guarda, lo que se ensucia se limpia".

3. EPP OBLIGATORIO:
• Calzado antideslizante con puntera, guantes de trabajo y lentes de seguridad.

4. PREGUNTA DE CIERRE:
• ¿Qué obstáculo o residuo detectamos hoy en nuestro sector que podemos corregir ahora mismo?`,
  },
  {
    icon: '⚡',
    label: 'Riesgos eléctricos',
    script: `1. RIESGOS CLAVE:
• Electrocución por contacto directo o indirecto, arco eléctrico, quemaduras e incendio por sobrecarga.

2. REGLAS DE ORO:
• No operar equipos con cables pelados, fichas rotas o sin puesta a tierra.
• Nunca intervenir tableros sin habilitación ni sin aplicar las 5 Reglas de Oro y LOTO.
• Mantener manos y pisos secos al manipular herramientas eléctricas; verificar disyuntor diferencial.

3. EPP OBLIGATORIO:
• Calzado dieléctrico, guantes dieléctricos certificados (si corresponde) y lentes de seguridad.

4. PREGUNTA DE CIERRE:
• ¿Revisamos hoy cables, prolongadores y fichas antes de enchufar las herramientas?`,
  },
  {
    icon: '🔥',
    label: 'Prevención y control de incendios',
    script: `1. RIESGOS CLAVE:
• Inicio de foco ígneo por trabajos en caliente, cortocircuitos o almacenamiento incorrecto de combustibles/inflamables.

2. REGLAS DE ORO:
• Conocer la ubicación del extintor más cercano, pulsador de alarma y salida de emergencia.
• Verificar manómetro en zona verde, precinto y vencimiento del matafuego.
• En trabajos en caliente, retirar combustibles en un radio de 11 m y contar con permiso vigente.

3. EPP OBLIGATORIO:
• Ropa de trabajo sin manchas de combustible/grasa, calzado de seguridad y EPP específico de tarea.

4. PREGUNTA DE CIERRE:
• ¿Sabemos exactamente dónde está el extintor más cercano y qué clase de fuego apaga?`,
  },
  {
    icon: '🚧',
    label: 'Trabajos en altura',
    script: `1. RIESGOS CLAVE:
• Caídas a distinto nivel (> 2 m) y caída de herramientas u objetos sobre terceros.

2. REGLAS DE ORO:
• Inspeccionar arnés, cabo de vida, mosquetones y punto de anclaje certificado antes de subir.
• Delimitar y señalizar la zona inferior; atar herramientas con portaherramientas.
• Verificar escaleras (apoyo firme, relación 4:1, sobrepasar 1 m el punto de apoyo) y permiso de trabajo.

3. EPP OBLIGATORIO:
• Arnés de cuerpo completo con doble cabo de vida/amortiguador, casco con mentonera y calzado de seguridad.

4. PREGUNTA DE CIERRE:
• ¿El punto de anclaje que vamos a usar hoy soporta la carga y está por encima del hombro?`,
  },
  {
    icon: '🧰',
    label: 'Uso seguro de herramientas',
    script: `1. RIESGOS CLAVE:
• Golpes, cortes, atrapamientos y proyección de fragmentos por uso indebido o herramientas defectuosas.

2. REGLAS DE ORO:
• Usar cada herramienta solo para la función para la que fue diseñada (no improvisar palancas ni golpes).
• Verificar protecciones/resguardos en amoladoras y sierras; nunca retirar guardas de seguridad.
• Retirar de servicio y etiquetar cualquier herramienta con mango flojo, fisura o cable dañado.

3. EPP OBLIGATORIO:
• Lentes de impacto o protector facial (amolado/corte), guantes anticorte/mecánicos y protección auditiva.

4. PREGUNTA DE CIERRE:
• ¿Alguna herramienta del sector necesita recambio o reparación antes de arrancar?`,
  },
  {
    icon: '🚗',
    label: 'Seguridad vial y manejo defensivo',
    script: `1. RIESGOS CLAVE:
• Atropellos en playa de maniobras, colisiones con autoelevadores/vehículos y distracciones al volante.

2. REGLAS DE ORO:
• Respetar sendas peatonales, límites de velocidad interna y hacer contacto visual con el conductor.
• Prohibido usar el celular al conducir o circular por zonas de maniobra.
• Realizar check-list pre-uso del vehículo/autoelevador (frenos, luces, alarma de retroceso y cinturón).

3. EPP OBLIGATORIO:
• Chaleco de alta visibilidad en áreas de tránsito vehicular y calzado de seguridad.

4. PREGUNTA DE CIERRE:
• ¿Cuáles son los puntos ciegos críticos de circulación en nuestra planta hoy?`,
  },
  {
    icon: '🧪',
    label: 'Manejo de sustancias peligrosas',
    script: `1. RIESGOS CLAVE:
• Quemaduras químicas, intoxicación por inhalación de vapores, derrames e incompatibilidad química.

2. REGLAS DE ORO:
• Consultar siempre la Ficha de Datos de Seguridad (FDS/SGA) y verificar etiqueta legible en cada envase.
• Prohibido trasvasar químicos a botellas de bebidas o envases sin rotular.
• Conocer la ubicación de lavaojos, ducha de emergencia y kit antiderrame antes de manipular el producto.

3. EPP OBLIGATORIO:
• Guantes resistentes a químicos, antiparras herméticas o máscara facial y protección respiratoria según FDS.

4. PREGUNTA DE CIERRE:
• ¿Tenemos a mano la FDS y el kit antiderrame del producto que vamos a usar hoy?`,
  },
  {
    icon: '💪',
    label: 'Ergonomía y manejo manual de cargas',
    script: `1. RIESGOS CLAVE:
• Lumbalgias, hernias discales y lesiones musculoesqueléticas por sobreesfuerzo o posturas forzadas.

2. REGLAS DE ORO:
• Priorizar medios mecánicos (zorras, carros, aparejos) para cargas pesadas (> 25 kg).
• Al levantar manualmente: pies separados, flexionar rodillas, espalda recta y carga pegada al cuerpo.
• Evitar girar el tronco con carga; pivotear con los pies y pedir ayuda en cargas voluminosas.

3. EPP OBLIGATORIO:
• Calzado de seguridad y guantes con buen agarre para evitar deslizamientos de la carga.

4. PREGUNTA DE CIERRE:
• ¿Qué carga pesada de hoy podemos mover entre dos personas o con ayuda mecánica?`,
  },
  {
    icon: '🆘',
    label: 'Plan de emergencia y evacuación',
    script: `1. RIESGOS CLAVE:
• Desorientación, pánico, obstrucción de salidas o retraso en la asistencia ante incendio, fuga o sismo.

2. REGLAS DE ORO:
• Identificar las dos vías de escape más cercanas y el Punto de Encuentro asignado.
• Ante alarma: detener equipos de forma segura, no correr, no volver a buscar pertenencias y seguir al líder de evacuación.
• Mantener libres botiquines, camillas, lavaojos y teléfonos de emergencia visibles.

3. EPP OBLIGATORIO:
• Mantener el EPP básico durante la evacuación si no entorpece el desplazamiento.

4. PREGUNTA DE CIERRE:
• ¿Todos sabemos cuál es nuestro Punto de Encuentro y quién es el líder de evacuación del turno?`,
  },
  {
    icon: '👷',
    label: 'Señalización de seguridad',
    script: `1. RIESGOS CLAVE:
• Ingreso inadvertido a zonas de riesgo, contacto con energía o exposición a peligros no advertidos.

2. REGLAS DE ORO:
• Respetar el código de colores IRAM 10005: Rojo (prohibición/incendio), Amarillo (advertencia), Azul (obligación), Verde (evacuación/auxilio).
• Nunca cruzar cintas de peligro o vallados sin autorización del responsable de la tarea.
• Reportar cartelería dañada, despintada o tapada por mercadería.

3. EPP OBLIGATORIO:
• Todo el EPP indicado por la señalética azul obligatoria del sector.

4. PREGUNTA DE CIERRE:
• ¿Hay alguna zona de trabajo hoy que necesite vallado o señalización temporal adicional?`,
  },
  {
    icon: '🤝',
    label: 'Reporte de incidentes y casi accidentes',
    script: `1. RIESGOS CLAVE:
• Un "casi accidente" no reportado hoy puede convertirse en un accidente grave mañana.

2. REGLAS DE ORO:
• Reportar de inmediato cualquier condición insegura, incidente sin lesión o desvío operativo.
• El reporte es preventivo y no punitivo: sirve para corregir la causa raíz y proteger al equipo.
• Actuar ante el peligro inminente: si no es seguro, detener la tarea y avisar al supervisor.

3. EPP OBLIGATORIO:
• EPP estándar del sector.

4. PREGUNTA DE CIERRE:
• ¿Alguien presenció esta semana un casi accidente o condición insegura que debamos registrar hoy?`,
  },
  {
    icon: '☀️',
    label: 'Estrés térmico y golpe de calor',
    script: `1. RIESGOS CLAVE:
• Deshidratación, calambres, agotamiento por calor o golpe de calor (emergencia médica).

2. REGLAS DE ORO:
• Hidratarse con agua fresca de forma frecuente (sin esperar a tener sed).
• Respetar pausas en zonas frescas/sombra y rotar tareas de alta exigencia física en horas pico.
• Reconocer señales de alerta: mareos, dolor de cabeza, sudoración excesiva o piel seca/confusión.

3. EPP OBLIGATORIO:
• Ropa liviana/transpirable homologada, protector solar (intemperie) y casco con ventilación si aplica.

4. PREGUNTA DE CIERRE:
• ¿Tenemos agua fresca disponible cerca del puesto y pausas organizadas para hoy?`,
  },
  {
    icon: '🔒',
    label: 'LOTO - Bloqueo y etiquetado',
    script: `1. RIESGOS CLAVE:
• Arranque inesperado de maquinaria o liberación de energía almacenada (eléctrica, neumática, hidráulica, térmica) durante mantenimiento.

2. REGLAS DE ORO:
• Un trabajador = un candado y una tarjeta personal. Nunca retirar el candado de un compañero.
• Aislar TODAS las fuentes de energía, purgar energías residuales y realizar prueba de energía cero (intentar encender).
• Comunicar al sector antes de bloquear y antes de re-energizar el equipo.

3. EPP OBLIGATORIO:
• EPP acorde al equipo a intervenir + candado, pinza múltiple y tarjeta personal LOTO.

4. PREGUNTA DE CIERRE:
• ¿Identificamos todas las fuentes de energía (no solo la eléctrica) antes de intervenir el equipo?`,
  },
  {
    icon: '🏗️',
    label: 'Espacios confinados',
    script: `1. RIESGOS CLAVE:
• Atmósfera deficiente en oxígeno (< 19.5%), gases tóxicos/inflamables, atrapamiento o dificultad de rescate.

2. REGLAS DE ORO:
• Prohibido ingresar sin Permiso de Trabajo firmado, medición previa de gases (O₂, LEL, CO, H₂S) y ventilación forzada.
• Mantener vigía permanente en el exterior con comunicación constante y plan de rescate preparado.
• Nunca intentar un rescate ingresando sin equipo autónomo ni procedimientos aprobados.

3. EPP OBLIGATORIO:
• Detector multigás calibrado, arnés de rescate con trípode/línea de vida, casco con mentonera y protección respiratoria según medición.

4. PREGUNTA DE CIERRE:
• ¿Está calibrado el detector de gases y confirmado el rol del vigía exterior antes de abrir el acceso?`,
  },
];

export function getToolboxTopicScript(topicLabel: string): string | null {
  const norm = String(topicLabel || '').trim().toLowerCase();
  if (!norm) return null;
  const found = TOOLBOX_TOPICS_TEMPLATES.find((t) => t.label.toLowerCase() === norm);
  return found ? found.script : null;
}

function normalizeKey(value?: string | null): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Unifica y deduplica trabajadores desde Aptitudes Médicas (`ehs_medical_db`)
 * y Nómina de Trabajadores (`ehs_workers_roster`).
 */
export function mergeWorkersDirectory(
  medicalList: any[] = [],
  rosterList: any[] = []
): DirectoryWorker[] {
  const map = new Map<string, DirectoryWorker>();

  const ingest = (raw: any) => {
    if (!raw || typeof raw !== 'object') return;
    const nombre = String(raw.nombre || raw.workerName || raw.fullName || raw.name || '').trim();
    const dni = String(raw.dni || raw.cuil || raw.documento || '').trim();
    const sector = String(raw.sector || raw.area || raw.puesto || '').trim() || undefined;
    if (!nombre) return;

    const key = dni ? `dni:${normalizeKey(dni)}` : `name:${normalizeKey(nombre)}`;
    if (!map.has(key)) {
      map.set(key, { nombre, dni, sector });
    } else if (dni && !map.get(key)!.dni) {
      map.set(key, { ...map.get(key)!, dni });
    }
  };

  if (Array.isArray(medicalList)) medicalList.forEach(ingest);
  if (Array.isArray(rosterList)) rosterList.forEach(ingest);

  return Array.from(map.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/**
 * Incorpora trabajadores seleccionados en la lista de asistentes evitando duplicados
 * por DNI o nombre, y limpiando filas vacías iniciales.
 */
export function mergeImportedAttendees(
  currentAttendees: ToolboxAttendee[],
  selectedWorkers: DirectoryWorker[]
): { merged: ToolboxAttendee[]; addedCount: number } {
  const existing = (Array.isArray(currentAttendees) ? currentAttendees : []).filter(
    (a) => a.nombre.trim() !== '' || a.dni.trim() !== ''
  );

  const seenDni = new Set(existing.map((a) => normalizeKey(a.dni)).filter(Boolean));
  const seenName = new Set(existing.map((a) => normalizeKey(a.nombre)).filter(Boolean));

  let addedCount = 0;
  const merged: ToolboxAttendee[] = [...existing];
  const baseTs = Date.now();

  selectedWorkers.forEach((w, idx) => {
    const dniKey = normalizeKey(w.dni);
    const nameKey = normalizeKey(w.nombre);
    if (!nameKey) return;
    if ((dniKey && seenDni.has(dniKey)) || seenName.has(nameKey)) return;

    if (dniKey) seenDni.add(dniKey);
    seenName.add(nameKey);
    merged.push({
      id: `att-${baseTs}-${idx}`,
      nombre: w.nombre.trim(),
      dni: w.dni.trim(),
      firma: false,
    });
    addedCount += 1;
  });

  if (merged.length === 0) {
    merged.push({ id: `att-${baseTs}`, nombre: '', dni: '', firma: false });
  }

  return { merged, addedCount };
}

export function cloneToolboxTalkForShift<T extends Record<string, any>>(
  talk: T,
  todayIso: string = new Date().toISOString().slice(0, 10)
): Record<string, any> {
  return {
    ...talk,
    id: '',
    fecha: todayIso,
    createdAt: '',
    asistentes: [{ id: `att-${Date.now()}`, nombre: '', dni: '', firma: false }],
    operatorSignature: '',
    supervisorSignature: '',
  };
}

export function validateToolboxTalkForm(form: {
  tema?: string;
  responsable?: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!form.tema || !form.tema.trim()) {
    errors.push('Completá el tema de la charla.');
  }
  if (!form.responsable || !form.responsable.trim()) {
    errors.push('Completá el responsable / expositor de la charla.');
  }
  return { valid: errors.length === 0, errors };
}
