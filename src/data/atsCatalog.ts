export const ATS_WIZARD_STEPS = ['Datos', 'Tareas', 'EPPs & Fotos', 'Checklist', 'Firmas'];

export const printStyles = `
@media print {
    .no-print { display: none !important; }
    .print-area { display: block !important; width: 100% !important; margin: 0 !important; padding: 0 !important; }
    .checklist-print-box { display: flex !important; gap: 4px !important; }
}
@keyframes atsTickerScroll {
    0% { transform: translateX(0%); }
    100% { transform: translateX(-55%); }
}
.ats-preset-card {
    transition: all 0.22s cubic-bezier(0.16, 1, 0.3, 1) !important;
}
.ats-preset-card:hover {
    border-color: #2563eb !important;
    box-shadow: 0 10px 24px rgba(37, 99, 235, 0.16) !important;
    transform: translateY(-2px) !important;
}
.ats-preset-ticker-wrap {
    overflow: hidden;
    width: 100%;
    position: relative;
}
.ats-preset-ticker-track {
    display: inline-block;
    white-space: nowrap;
    will-change: transform;
}
.ats-preset-card:hover .ats-preset-ticker-track {
    animation: atsTickerScroll 8.5s linear infinite;
}
`;

export const defaultChecklist = [
  // General
  { id: 1, categoria: 'General', pregunta: '¿Se cuenta con el Programa de Seguridad aprobado por ART?', estado: 'Cumple', observaciones: '' },
  { id: 2, categoria: 'General', pregunta: '¿Se realizó charla de seguridad previa a la tarea (5 min)?', estado: 'Cumple', observaciones: '' },
  { id: 3, categoria: 'General', pregunta: '¿La zona de trabajo está señalizada y delimitada?', estado: 'Cumple', observaciones: '' },
  { id: 4, categoria: 'General', pregunta: '¿Se verificó el estado de máquinas y herramientas a utilizar?', estado: 'Cumple', observaciones: '' },
  { id: 5, categoria: 'General', pregunta: '¿El personal fue capacitado para esta tarea específica?', estado: 'Cumple', observaciones: '' },

  // EPP y Calzado
  { id: 6, categoria: 'EPP y Calzado', pregunta: '¿Se dispone de los EPP necesarios (Casco, Anteojos, Guantes)?', estado: 'Cumple', observaciones: '' },
  { id: 7, categoria: 'EPP y Calzado', pregunta: '¿El calzado de seguridad es el adecuado para el terreno/riesgo?', estado: 'Cumple', observaciones: '' },
  { id: 8, categoria: 'EPP y Calzado', pregunta: '¿Los EPP se encuentran en buen estado de conservación?', estado: 'Cumple', observaciones: '' },

  // Instalaciones Eléctricas y LOTO
  { id: 9, categoria: 'LOTO y Energías Peligrosas', pregunta: '¿Se aplicó Bloqueo y Etiquetado (LOTO) y se verificó ausencia de tensión/energía residual?', estado: 'Cumple', observaciones: '' },
  { id: 10, categoria: 'LOTO y Energías Peligrosas', pregunta: '¿El tablero eléctrico cuenta con disyuntor diferencial y puesta a tierra verificada?', estado: 'Cumple', observaciones: '' },
  { id: 11, categoria: 'LOTO y Energías Peligrosas', pregunta: '¿Los cables y prolongaciones están sin empalmes precarios y protegidos?', estado: 'Cumple', observaciones: '' },

  // Trabajo en Altura
  { id: 12, categoria: 'Trabajo en Altura', pregunta: '¿Se utiliza arnés de seguridad de cuerpo completo (si >2m)?', estado: 'N/A', observaciones: '' },
  { id: 13, categoria: 'Trabajo en Altura', pregunta: '¿El punto de anclaje es estructural y lo suficientemente fuerte?', estado: 'N/A', observaciones: '' },
  { id: 14, categoria: 'Trabajo en Altura', pregunta: '¿Las escaleras/andamios están nivelados y asegurados?', estado: 'N/A', observaciones: '' },
  { id: 15, categoria: 'Trabajo en Altura', pregunta: '¿Se ha delimitado el área inferior para evitar golpes por caída de objetos?', estado: 'N/A', observaciones: '' },

  // Orden y Limpieza
  { id: 16, categoria: 'Orden y Limpieza', pregunta: '¿Se mantienen los pasillos y vías de escape despejadas?', estado: 'Cumple', observaciones: '' },
  { id: 17, categoria: 'Orden y Limpieza', pregunta: '¿Existen recipientes para la disposición de residuos?', estado: 'Cumple', observaciones: '' },
  { id: 18, categoria: 'Orden y Limpieza', pregunta: '¿Se almacenan los materiales de forma estable y segura?', estado: 'Cumple', observaciones: '' },
  { id: 19, categoria: 'Orden y Limpieza', pregunta: '¿Se dispone de iluminación adecuada en el área?', estado: 'Cumple', observaciones: '' }
];

export interface PresetDefinition {
  categoria: string;
  icon: string;
  epps?: string[];
  tasks: {
    paso: string;
    riesgo: string;
    control: string;
    nivelRiesgo: string;
    normativa: string;
  }[];
}

export const PRESETS: Record<string, PresetDefinition> = {
  'Andamios (Altura)': {
    categoria: 'Construcción / Altura',
    icon: '🪜',
    epps: ['casco', 'arnes', 'guantes', 'calzado'],
    tasks: [
      { paso: 'Verificación de nivelación, apoyos y rodapiés de andamio', riesgo: 'Caída de estructura / Desnivel / Vuelco', control: 'Uso de durmientes de madera, husillos niveladores y trabas de seguridad', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 221-232 (Andamios)' },
      { paso: 'Montaje de tablones metálicos antideslizantes y barandas dobles', riesgo: 'Caída de personas u objetos al vacío', control: 'Doble baranda rígida (1m y 0.5m) y rodapié perimetral de 15 cm obligatorio', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 54 / Res. SRT 295/03' },
      { paso: 'Anclaje de arnés a línea de vida vertical independiente', riesgo: 'Caída a distinto nivel (>2 m) con consecuencias graves', control: 'Arnés de cuerpo completo IRAM 3622-1 y doble cabo de vida con amortiguador', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 51-57 / IRAM 3622' }
    ]
  },
  'Uso de Hidroelevador / PEMP': {
    categoria: 'Construcción / Altura',
    icon: '🏗️',
    epps: ['casco', 'arnes', 'anteojos', 'calzado'],
    tasks: [
      { paso: 'Inspección pre-operacional de plataforma elevadora (PEMP) y estabilizadores', riesgo: 'Falla hidráulica / Vuelco por desnivel o terreno blando', control: 'Prueba de mandos de emergencia en base, nivelación con inclinómetro y vallado inferior', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 51 / ANSI A92' },
      { paso: 'Ingreso a barquilla y amarre de cabo de retención al punto certificado', riesgo: 'Efecto catapulta / Caída desde cesta elevadora', control: 'Uso de arnés con cabo de retención corto anclado al cáncamo interno de la cesta', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 55 / IRAM 3622' },
      { paso: 'Elevación y posicionamiento verificando líneas eléctricas aéreas', riesgo: 'Electrocución por arco eléctrico / Atrapamiento contra estructuras', control: 'Respetar distancia mínima de seguridad (3m en MT) y vigía en nivel cero', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 76-82' }
    ]
  },
  'Pintura en Altura / Silleta / Balancín': {
    categoria: 'Construcción / Altura',
    icon: '🎨',
    epps: ['casco', 'arnes', 'anteojos', 'guantes', 'calzado'],
    tasks: [
      { paso: 'Verificación de puntos de anclaje estructurales y contrapesos en azotea', riesgo: 'Desprendimiento del sistema de suspensión / Caída libre', control: 'Anclaje independiente para soga de trabajo y soga salvavidas con salvacaídas deslizante', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 233-238 (Silletas y Balancines)' },
      { paso: 'Preparación de superficie, hidrolavado o lijado de fachada', riesgo: 'Proyección de partículas a ojos / Caída de herramientas a vía pública', control: 'Antiparras herméticas, herramientas atadas con rabiza y pantalla/vallado peatonal', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 21 y 59' },
      { paso: 'Aplicación de pintura o revestimiento impermeable', riesgo: 'Inhalación de vapores orgánicos / Salpicadura ocular', control: 'Semimáscara con filtros para vapores orgánicos (si base solvente) y guantes nitrilo', nivelRiesgo: 'Medio', normativa: 'Res. SRT 295/03 Anexo III' }
    ]
  },
  'Trabajos en Techos / Cubiertas': {
    categoria: 'Construcción / Altura',
    icon: '🏠',
    epps: ['casco', 'arnes', 'anteojos', 'calzado'],
    tasks: [
      { paso: 'Tendido de líneas de vida horizontales de cable de acero certificadas', riesgo: 'Caída de altura por rotura de chapas traslúcidas o fibrocemento', control: 'Instalación previa de pasarelas/tablones de reparto de carga y línea de vida', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 51-58 / IRAM 3622-1' },
      { paso: 'Fijación de chapas, zinguería y canaletas con atornilladora', riesgo: 'Cortes con bordes filosos / Viento fuerte en cubierta', control: 'Suspensión inmediata con ráfagas > 35 km/h y guantes anticorte nivel 5', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 59' },
      { paso: 'Descenso controlado de recortes de chapa y herramientas', riesgo: 'Caída de objetos cortantes sobre personal en planta baja', control: 'Uso de soga de servicio con aparejo y exclusión perimetral en nivel inferior', nivelRiesgo: 'Medio', normativa: 'Dec. 911/96 Art. 21' }
    ]
  },
  'Montaje de Estructuras Metálicas': {
    categoria: 'Construcción / Altura',
    icon: '🔩',
    epps: ['casco', 'arnes', 'guantes', 'anteojos', 'calzado'],
    tasks: [
      { paso: 'Izaje y presentación de columnas y cabreadas metálicas', riesgo: 'Golpe por giro de pieza suspendida / Caída de estructura inestable', control: 'Guiado mediante dos sogas viento desde piso y apuntalamiento provisorio inmediato', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 301-318' },
      { paso: 'Abulonado y torqueado de uniones estructurales en altura', riesgo: 'Caída del montador / Caída de bulones o llaves de impacto', control: 'Doble cabo de vida 100% amarrado (Y) y portaherramientas con sujeción', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 51-56' },
      { paso: 'Alineación final y liberación de eslingas de grúa', riesgo: 'Atrapamiento de manos entre bridas o perfiles', control: 'Guantes de vaqueta reforzados y comunicación por señas normalizadas con gruísta', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 315' }
    ]
  },
  'Hormigonado / Llenado': {
    categoria: 'Construcción',
    icon: '🧱',
    epps: ['casco', 'guantes', 'anteojos', 'calzado'],
    tasks: [
      { paso: 'Inspección de encofrados, puntales y arriostramientos', riesgo: 'Colapso de encofrado por peso dinámico del hormigón', control: 'Revisión y firma de liberación previa por Jefe de Obra / Calculista', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 162-169' },
      { paso: 'Guiado de manguerote de bomba y vertido de hormigón', riesgo: 'Golpe por latigazo de manguera de bombeo / Salpicadura alcalina', control: 'Sujeción con dos operarios, prohibido doblar manguerote, gafas estancas', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 170 / Res. SRT 295/03' },
      { paso: 'Vibrado mecánico de losa / vigas', riesgo: 'Contacto eléctrico con cable de vibrador / Sobreesfuerzo', control: 'Vibrador conectado a tablero con disyuntor diferencial y puesta a tierra', nivelRiesgo: 'Medio', normativa: 'Dec. 351/79 Anexo VI' }
    ]
  },
  'Excavación (Zanjas ySubmuración)': {
    categoria: 'Construcción',
    icon: '⛏️',
    epps: ['casco', 'guantes', 'calzado', 'auditiva'],
    tasks: [
      { paso: 'Cateo manual y detección de interferencias subterráneas', riesgo: 'Rotura de cañerías de gas, agua o cables eléctricos subterráneos', control: 'Verificación de planos de interferencias y cateo manual con herramientas aisladas', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 142-145 (Excavaciones)' },
      { paso: 'Señalización perimetral, acopio retirado y pasarelas', riesgo: 'Caída de personas o máquinas al interior de la excavación', control: 'Vallado rígido a 1.5m del borde y tierra acopiada a más de 1.20m del labio', nivelRiesgo: 'Medio', normativa: 'Dec. 911/96 Art. 148' },
      { paso: 'Entibado de paredes y colocación de escalera de emergencia', riesgo: 'Derrumbe de taludes y atrapamiento por sepultamiento', control: 'Entibado obligatorio en profundidades > 1.20m y escalera sobresaliendo 1m cada 15m', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 149-155' }
    ]
  },
  'Demolición / Picado': {
    categoria: 'Construcción',
    icon: '🔨',
    epps: ['casco', 'anteojos', 'auditiva', 'guantes', 'calzado'],
    tasks: [
      { paso: 'Corte y bloqueo certificado de suministros (luz, gas, agua)', riesgo: 'Electrocución / Explosión por rotura de caño de gas / Inundación', control: 'Constancia escrita de corte de suministros antes de iniciar el picado', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 138-141 (Demoliciones)' },
      { paso: 'Instalación de pantallas protectoras y cierre de circulación inferior', riesgo: 'Caída de mampostería sobre operarios o terceros', control: 'Bandejas colectoras rígidas y vallado total del radio de caída', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 139' },
      { paso: 'Demolición progresiva descendente con humectación', riesgo: 'Derrumbe prematuro / Inhalación de polvo de sílice y ruido', control: 'Apuntalamiento de muros linderos, riego para abatir polvo, filtro P100 y protector auditivo', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 140 / Res. SRT 85/12' }
    ]
  },
  'Trabajos en Vía Pública / Bacheo Vial': {
    categoria: 'Construcción',
    icon: '🚧',
    epps: ['casco', 'auditiva', 'guantes', 'anteojos', 'calzado'],
    tasks: [
      { paso: 'Canalización vehicular con conos, vallas, balizas luminosas y banderillero', riesgo: 'Atropellamiento por tránsito vehicular externo', control: 'Señalización anticipada a 100m/50m, chaleco reflectivo Clase 2 y banderillero dedicado', nivelRiesgo: 'Crítico', normativa: 'Ley Nac. Tránsito 24.449 / Dec. 911/96 Art. 62' },
      { paso: 'Aserrado de pavimento y rotura con martillo neumático/hidráulico', riesgo: 'Hipoacusia por ruido >85 dBA / Vibraciones mano-brazo / Proyección', control: 'Protector auditivo de copa SNR 28dB, rotación de operarios y pantalla facial', nivelRiesgo: 'Alto', normativa: 'Res. SRT 85/12 / Res. SRT 295/03 (Vibraciones)' },
      { paso: 'Compactación y limpieza final de calzada', riesgo: 'Atrapamiento con rodillo compactador / Quemaduras por asfalto caliente', control: 'Alarma de retroceso acústica operativa y calzado de seguridad con suela resistente al calor', nivelRiesgo: 'Medio', normativa: 'Dec. 911/96 Art. 265' }
    ]
  },
  'Soldadura (Trabajo en Caliente)': {
    categoria: 'Metalmecánica / Caliente',
    icon: '🔥',
    epps: ['casco', 'guantes', 'anteojos', 'calzado'],
    tasks: [
      { paso: 'Inspección de máquina soldadora, cables, pinza portaelectrodo y masa', riesgo: 'Contacto eléctrico / Recalentamiento de aislaciones', control: 'Cables sin empalmes expuestos, pinza aislada y conexión a tablero con diferencial', nivelRiesgo: 'Medio', normativa: 'Dec. 351/79 Anexo VI / Dec. 911/96 Art. 129' },
      { paso: 'Despeje de inflamables a 10 metros y colocación de biombos ignífugos', riesgo: 'Incendio o explosión por proyección de escoria incandescente / Radiación UV', control: 'Careta fotosensible DIN 11-13, campera/delantal de descarne y manta ignífuga', nivelRiesgo: 'Alto', normativa: 'Dec. 351/79 Anexo VII / Dec. 911/96 Art. 130' },
      { paso: 'Guardia de cenizas durante 30 minutos posteriores al cierre', riesgo: 'Reignición oculta por chispas alojadas en intersticios', control: 'Extintor ABC de 10 kg en el puesto de trabajo y verificación térmica al finalizar', nivelRiesgo: 'Medio', normativa: 'Dec. 351/79 Cap. 18 / IRAM 3517' }
    ]
  },
  'Corte y Desbaste con Amoladora': {
    categoria: 'Metalmecánica / Caliente',
    icon: '⚙️',
    epps: ['anteojos', 'auditiva', 'guantes', 'calzado'],
    tasks: [
      { paso: 'Verificación de disco abrasivo (fecha de vencimiento y RPM) y carcasa protectora', riesgo: 'Estallido del disco a alta velocidad con proyección de fragmentos', control: 'Prohibido retirar guarda protectora ni empuñadura lateral; RPM disco >= RPM máquina', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 196-203 (Herramientas Portátiles)' },
      { paso: 'Fijación firme de la pieza en morsa o banco de trabajo', riesgo: 'retroceso violento (kickback) de la amoladora y cortes profundos', control: 'Sujeción mecánica de la pieza; prohibido sostener piezas pequeñas con la mano o el pie', nivelRiesgo: 'Alto', normativa: 'Dec. 351/79 Art. 103-110' },
      { paso: 'Ejecución del corte con doble protección ocular/facial', riesgo: 'Impacto de esquirlas metálicas en córnea o rostro / Ruido', control: 'Uso simultáneo de anteojos de seguridad IRAM 3630 + protector facial de policarbonato', nivelRiesgo: 'Medio', normativa: 'Res. SRT 299/11 / IRAM 3630' }
    ]
  },
  'Corte Eléctrico y Bloqueo (LOTO)': {
    categoria: 'Eléctrico / Mantenimiento',
    icon: '⚡',
    epps: ['casco', 'guantes', 'anteojos', 'calzado'],
    tasks: [
      { paso: '1ª y 2ª Regla de Oro: Corte efectivo y bloqueo mecánico con candado personal (LOTO)', riesgo: 'Reconectado accidental por terceros durante la intervención', control: 'Apertura con corte visible, colocación de pinza multiplicadora, candado y tarjeta personal', nivelRiesgo: 'Crítico', normativa: 'Dec. 351/79 Anexo VI / Res. SRT 592/04' },
      { paso: '3ª y 4ª Regla de Oro: Comprobación de ausencia de tensión y puesta a tierra en cortocircuito', riesgo: 'Electrocución por tensión residual, backfeed o retorno de grupo electrógeno', control: 'Medición con detector de tensión verificado y colocación de tierras transitorias', nivelRiesgo: 'Crítico', normativa: 'Dec. 351/79 Anexo VI Pto. 3.3 / AEA 90364' },
      { paso: '5ª Regla de Oro: Delimitación y señalización de la zona protegida', riesgo: 'Invasión accidental de puntos adyacentes con tensión', control: 'Vallado dieléctrico, mantas aislantes y uso de guantes dieléctricos Clase 00/0', nivelRiesgo: 'Alto', normativa: 'IRAM 10005 / Res. SRT 3068/14 (Trabajos BT)' }
    ]
  },
  'Intervención en Tableros Eléctricos': {
    categoria: 'Eléctrico / Mantenimiento',
    icon: '🔌',
    epps: ['casco', 'guantes', 'anteojos', 'calzado'],
    tasks: [
      { paso: 'Delimitación de zona de aproximación y tendido de alfombra dieléctrica', riesgo: 'Contacto directo con barras o bornes energizados / Arco eléctrico', control: 'Alfombra aislante certificada, ropa ignífuga (Arc Flash) sin elementos metálicos', nivelRiesgo: 'Crítico', normativa: 'Res. SRT 3068/14 (Trabajos con Tensión <1kV)' },
      { paso: 'Ajuste de borneras, termografía o reemplazo de protecciones termomagnéticas', riesgo: 'Cortocircuito franco entre fases por zafado de herramienta', control: 'Herramientas manuales 100% aisladas bajo norma IEC 60900 (1000V) y pantalla antiarco', nivelRiesgo: 'Crítico', normativa: 'Dec. 351/79 Anexo VI / Res. SRT 900/15' },
      { paso: 'Cierre de contratapa protectora (IP2X), peinado de cables y rotulado', riesgo: 'Quedar partes activas expuestas al tacto accidental', control: 'Colocación de contratapa aislante interna, llave de cierre y pictograma de riesgo eléctrico', nivelRiesgo: 'Bajo', normativa: 'AEA 90364-7-771' }
    ]
  },
  'Ingreso a Espacio Confinado': {
    categoria: 'Crítico / Industria',
    icon: '🕳️',
    epps: ['casco', 'arnes', 'guantes', 'calzado'],
    tasks: [
      { paso: 'Aislamiento de cañerías (bridas ciegas/LOTO) y medición atmosférica multigas', riesgo: 'Deficiencia de oxígeno (<19.5%), presencia de H2S, CO o mezcla explosiva (>10% LEL)', control: 'Medición previa estratificada desde el exterior con detector 4 gases calibrado', nivelRiesgo: 'Crítico', normativa: 'Res. SRT 953/10 (Espacios Confinados) / Dec. 351/79' },
      { paso: 'Ventilación mecánica forzada continua del recinto', riesgo: 'Estratificación o desprendimiento de gases tóxicos durante la tarea', control: 'Insuflación continua de aire limpio y monitoreo permanente con alarma sonora/vibratoria', nivelRiesgo: 'Alto', normativa: 'Res. SRT 953/10 Anexo I' },
      { paso: 'Acceso con trípode de rescate, malacate y vigía permanente en boca de hombre', riesgo: 'Desvanecimiento del operario sin posibilidad de auto-evacuación', control: 'Vigía externo permanente con comunicación constante y arnés vinculado a línea retráctil de rescate', nivelRiesgo: 'Crítico', normativa: 'Res. SRT 953/10 Pto. 6 (Plan de Rescate)' }
    ]
  },
  'Limpieza de Tanques y Cisternas': {
    categoria: 'Crítico / Industria',
    icon: '🚰',
    epps: ['casco', 'arnes', 'guantes', 'anteojos', 'calzado'],
    tasks: [
      { paso: 'Vaciado, bloqueo de bombas de llenado y ventilación previa de cisterna', riesgo: 'Arranque automático de electrobombas / Acumulación de vapores de cloro', control: 'Bloqueo LOTO en tablero de bombas, ventilación por 30 min y medición de O2', nivelRiesgo: 'Crítico', normativa: 'Res. SRT 953/10 / Dec. 351/79 Cap. 6' },
      { paso: 'Ingreso con iluminación portátil de Muy Baja Tensión de Seguridad (24V)', riesgo: 'Electrocución en ambiente húmedo y conductor', control: 'Uso exclusivo de luminarias estancas IP67 en 12V/24V con transformador de seguridad externo', nivelRiesgo: 'Crítico', normativa: 'Dec. 351/79 Anexo VI Pto. 3.1 (MBTS)' },
      { paso: 'Cepillado y desinfección con hipoclorito diluido', riesgo: 'Irritación respiratoria y dérmica por vapores clorados', control: 'Traje impermeable Tyvek, botas de PVC, antiparras estancas y semimáscara para gases ácidos', nivelRiesgo: 'Alto', normativa: 'Res. SRT 801/15 (SGA)' }
    ]
  },
  'Calderas y Aparatos Sometidos a Presión': {
    categoria: 'Crítico / Industria',
    icon: '🌡️',
    epps: ['casco', 'guantes', 'anteojos', 'auditiva', 'calzado'],
    tasks: [
      { paso: 'Despresurización total, enfriamiento y bloqueo de válvulas de vapor/combustible', riesgo: 'Quemaduras graves por chorro de vapor vivo o retorno de condensado', control: 'Verificación de manómetro en cero (0 bar), apertura de venteos y bloqueo LOTO de válvulas', nivelRiesgo: 'Crítico', normativa: 'Dec. 351/79 Cap. 16 (Aparatos a Presión)' },
      { paso: 'Inspección de válvulas de seguridad, presostatos y nivel óptico', riesgo: 'Sobrepresión por enclavamiento de válvula de alivio', control: 'Control de timbre de calibración vigente y ensayo periódico hidráulico/ultrasonido', nivelRiesgo: 'Alto', normativa: 'Dec. 351/79 Art. 138-144' },
      { paso: 'Puesta en marcha gradual y purga de fondo', riesgo: 'Golpe de ariete en líneas de vapor / Proyección de agua hirviendo', control: 'Apertura lenta de válvulas principales, guantes térmicos y protección facial', nivelRiesgo: 'Alto', normativa: 'Dec. 351/79 Art. 140' }
    ]
  },
  'Izaje con Grúa Móvil / Hidrogrúa': {
    categoria: 'Logística / Cargas',
    icon: '🏗️',
    epps: ['casco', 'guantes', 'anteojos', 'calzado'],
    tasks: [
      { paso: 'Inspección de eslingas, fajas, grilletes y seguro de gancho', riesgo: 'Corte de eslinga y caída libre de la carga izada', control: 'Rechazo de fajas deshilachadas o sin etiqueta WLL; pestillo de seguridad del gancho operativo', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 289-329 (Aparatos de Izar)' },
      { paso: 'Extensión al 100% de estabilizadores sobre tacos de reparto y vallado de giro', riesgo: 'Vuelco de la grúa por hundimiento de suelo o exceso de radio', control: 'Tacos de madera dura (3x área del plato), nivelación y vallado del radio de contrapeso', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 312' },
      { paso: 'Maniobra de izaje dirigida por señalero (Rigger) con sogas guía', riesgo: 'Aplastamiento por carga suspendida / Contacto con líneas eléctricas', control: 'Prohibición absoluta de transitar bajo carga suspendida; uso de 2 sogas viento', nivelRiesgo: 'Crítico', normativa: 'Dec. 911/96 Art. 315-322' }
    ]
  },
  'Operación de Puente Grúa / Aparejos': {
    categoria: 'Logística / Cargas',
    icon: '⛓️',
    epps: ['casco', 'guantes', 'anteojos', 'calzado'],
    tasks: [
      { paso: 'Prueba de fin de carrera superior/inferior, freno electromagnético y botonera', riesgo: 'Corte de cable por sobre-elevación o caída de carga por falla de freno', control: 'Verificación previa en vacío de parada de emergencia y límites de carrera', nivelRiesgo: 'Alto', normativa: 'Dec. 351/79 Art. 114-137 (Aparatos de Izar)' },
      { paso: 'Eslingado balanceado del centro de gravedad de la pieza', riesgo: 'Deslizamiento o giro brusco de la pieza al despegar del piso', control: 'Elevación de prueba a 15 cm del suelo para verificar nivelación antes de trasladar', nivelRiesgo: 'Alto', normativa: 'Dec. 351/79 Art. 122' },
      { paso: 'Traslado longitudinal a baja velocidad con sirena luminosa/sonora', riesgo: 'Golpe o atrapamiento de operarios en nave industrial', control: 'Traslado por pasillos despejados a altura segura sin pasar sobre puestos de trabajo', nivelRiesgo: 'Alto', normativa: 'Dec. 351/79 Art. 126' }
    ]
  },
  'Autoelevador / Logística (SRT 960/15)': {
    categoria: 'Logística / Depósito',
    icon: '🚜',
    epps: ['casco', 'calzado', 'anteojos'],
    tasks: [
      { paso: 'Check-list diario pre-operacional según Res. SRT 960/15', riesgo: 'Falla de frenos, dirección, pérdida hidráulica o fisura en uñas', control: 'Inspección firmada antes del turno: cinturón, alarma retroceso, luces, extintor y horquillas', nivelRiesgo: 'Medio', normativa: 'Res. SRT 960/15 Art. 12 (Control Diario)' },
      { paso: 'Circulación en pasillos y cruces con prioridad peatonal', riesgo: 'Atropellamiento de peatones en puntos ciegos / Vuelco en giros', control: 'Uso obligatorio de cinturón de seguridad, velocidad máx. 10 km/h y toque de bocina en esquinas', nivelRiesgo: 'Alto', normativa: 'Res. SRT 960/15 Art. 5-9' },
      { paso: 'Estiba y desestiba de pallets en estanterías metálicas (Racks)', riesgo: 'Caída de mercadería en altura o colapso de largueros de rack', control: 'Respetar carga máxima de viga, pallet sano filmado y horquillas a 15 cm del suelo al circular', nivelRiesgo: 'Alto', normativa: 'Res. SRT 960/15 / Norma IRAM 38500' }
    ]
  },
  'Carga y Descarga de Camiones': {
    categoria: 'Logística / Depósito',
    icon: '🚛',
    epps: ['casco', 'guantes', 'calzado'],
    tasks: [
      { paso: 'Atraque en dársena, freno de mano y colocación de tacos de bloqueo en ruedas', riesgo: 'Desplazamiento imprevisto del camión durante el ingreso de zorra/autoelevador', control: 'Doble taco acuñado en ruedas traseras, motor apagado y rampa niveladora asegurada', nivelRiesgo: 'Crítico', normativa: 'Dec. 351/79 Cap. 15 / Res. SRT 960/15' },
      { paso: 'Desenlonado y apertura de compuertas laterales de semirremolque', riesgo: 'Caída desde la batea del camión (>2 m) / Golpe por caída de bultos desplazados', control: 'Prohibido trepar sobre la carga sin línea de vida aérea; apertura progresiva desde piso', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 51 / Res. SRT 295/03' },
      { paso: 'Movimiento manual o con transpaleta de bultos', riesgo: 'Trastornos musculoesqueléticos lumbares / Atrapamiento de pies', control: 'Respetar límite de levantamiento manual (<25 kg) y técnica de piernas flexionadas', nivelRiesgo: 'Medio', normativa: 'Res. SRT 295/03 Anexo I / Res. SRT 886/15 (Ergonomía)' }
    ]
  },
  'Manipulación de Sustancias Químicas': {
    categoria: 'Químico / Medio Ambiente',
    icon: '🧪',
    epps: ['anteojos', 'guantes', 'calzado'],
    tasks: [
      { paso: 'Lectura de Ficha de Datos de Seguridad (FDS) y etiquetado SGA', riesgo: 'Reacción violenta por mezcla incompatible / Intoxicación por inhalación', control: 'Disponibilidad de FDS de 16 secciones en el sector y envases rotulados según SGA', nivelRiesgo: 'Medio', normativa: 'Res. SRT 801/15 (Sistema Globalmente Armonizado)' },
      { paso: 'Trasvase mediante bomba manual/eléctrica sobre batea antiderrame', riesgo: 'Salpicadura corrosiva en ojos o piel / Derrame ambiental', control: 'Batea de contención (110% volumen), lavaojos de emergencia a <10 seg y guantes de nitrilo/neopreno', nivelRiesgo: 'Alto', normativa: 'Dec. 351/79 Art. 61 y Cap. 17' },
      { paso: 'Gestión de trapos contaminados y envases vacíos como residuo peligroso', riesgo: 'Autocombustión de trapos con solvente / Contaminación de efluentes', control: 'Acopio en tambores identificados con kit absorbente (musgo/sepiolita) disponible', nivelRiesgo: 'Medio', normativa: 'Ley Nacional 24.051 (Residuos Peligrosos)' }
    ]
  },
  'Poda en Altura y Desmalezado': {
    categoria: 'Mantenimiento / Servicios',
    icon: '🌳',
    epps: ['casco', 'anteojos', 'auditiva', 'guantes', 'calzado'],
    tasks: [
      { paso: 'Relevamiento de red eléctrica aérea cercana a la copa y vallado de vereda/calzada', riesgo: 'Electrocución por contacto de ramas con línea de media/baja tensión / Golpe a peatones', control: 'Distancia mínima de seguridad a cables, vallado de radio de caída (2x altura) y vigía en piso', nivelRiesgo: 'Crítico', normativa: 'Dec. 351/79 Anexo VI / Dec. 617/97' },
      { paso: 'Corte controlado de ramas con motosierra y descenso con soga de apeo', riesgo: 'Corte grave por rebote de espada (kickback) / Caída del podador', control: 'Pantalón anticorte para motosierra, casco forestal con visor mallado, auditivos y doble amarre', nivelRiesgo: 'Crítico', normativa: 'IRAM 3622 / Res. SRT 299/11' },
      { paso: 'Desmalezado de predios con motoguadaña y chipeado', riesgo: 'Proyección violenta de piedras o vidrios a alta velocidad (hasta 15 metros)', control: 'Delimitación a 15m a la redonda, protector facial integral, delantal y canilleras de cuero', nivelRiesgo: 'Alto', normativa: 'Dec. 351/79 Art. 103' }
    ]
  },
  'Mantenimiento HVAC / Aire Acondicionado': {
    categoria: 'Mantenimiento / Servicios',
    icon: '❄️',
    epps: ['casco', 'guantes', 'anteojos', 'arnes', 'calzado'],
    tasks: [
      { paso: 'Corte térmico/bloqueo eléctrico del equipo condensador e interior', riesgo: 'Choque eléctrico con capacitores cargados o arranque de ventilador forzado', control: 'Bloqueo LOTO en seccionador local, descarga de capacitores y verificación con tester', nivelRiesgo: 'Alto', normativa: 'Dec. 351/79 Anexo VI / Res. SRT 592/04' },
      { paso: 'Montaje de unidad exterior en ménsula o azotea', riesgo: 'Caída a distinto nivel / Caída de unidad condensadora al vacío', control: 'Arnés de seguridad amarrado a punto firme y aparejo para izar el equipo condensador', nivelRiesgo: 'Alto', normativa: 'Dec. 911/96 Art. 51' },
      { paso: 'Carga de gas refrigerante (R410A / R32) y soldadura oxiacetilénica de cañería de cobre', riesgo: 'Quemadura por congelamiento (contacto con refrigerante líquido) / Incendio por soplete', control: 'Válvulas arrestallamas en soplete, guantes criogénicos/cuero, antiparras y extintor ABC', nivelRiesgo: 'Medio', normativa: 'Dec. 351/79 Cap. 16 y 18' }
    ]
  },
  'Instalación de Cañerías de Gas / Termofusión': {
    categoria: 'Mantenimiento / Servicios',
    icon: '🔥',
    epps: ['casco', 'guantes', 'anteojos', 'calzado'],
    tasks: [
      { paso: 'Cierre de válvula de corte general, venteo y verificación con detector de gas', riesgo: 'Explosión o deflagración por gas remanente en cañería existente', control: 'Medición de 0% LEL con explosímetro antes de cortar o calentar cañerías', nivelRiesgo: 'Crítico', normativa: 'NAG-200 (ENARGAS) / Dec. 911/96 Art. 129' },
      { paso: 'Termofusión o roscado y sellado de cañerías y accesorios', riesgo: 'Quemaduras de 2° grado por contacto con plancha termofusora (260 °C)', control: 'Soporte estable para termofusora, guantes térmicos de kevlar/cuero y área despejada', nivelRiesgo: 'Medio', normativa: 'Dec. 911/96 Art. 196' },
      { paso: 'Prueba de hermeticidad neumática con manómetro calibrado', riesgo: 'Proyección de tapones o rotura por sobrepresión de prueba', control: 'Presurización progresiva con aire/nitrógeno (prohibido oxígeno) y control manométrico', nivelRiesgo: 'Medio', normativa: 'NAG-200 / Dec. 351/79 Cap. 16' }
    ]
  }
};

export const WEATHER_OPTIONS = [
  { id: 'Soleado / Normal', label: '☀️ Soleado / Despejado', alert: false },
  { id: 'Nublado / Templado', label: '⛅ Nublado / Templado', alert: false },
  { id: 'Viento Fuerte (>35 km/h)', label: '💨 Viento Fuerte (>35 km/h)', alert: true },
  { id: 'Lluvia / Superficie Húmeda', label: '🌧️ Lluvia / Húmedo', alert: true },
  { id: 'Alta Temperatura (>30°C)', label: '🌡️ Calor Extremo (>30°C)', alert: true },
  { id: 'Nocturno / Ilum. Artificial', label: '🌙 Turno Nocturno', alert: false }
];
