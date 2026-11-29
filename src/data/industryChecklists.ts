export interface IndustryChecklistTemplate {
  id: string;
  title: string;
  industry: 'construccion' | 'metalmecanica' | 'mineria' | 'logistica' | 'agro' | 'oficinas' | 'quimica' | 'gastronomia' | 'salud' | 'energia';
  industryLabel: string;
  normative: string;
  description: string;
  frequency: 'Previo al uso' | 'Diario' | 'Por turno' | 'Semanal' | 'Mensual' | 'Semestral';
  suggestedEpp: string[];
  items: string[];
  criticalItems?: number[]; // indices of zero-tolerance / critical items
}

export const INDUSTRY_CATEGORIES = [
  { id: 'todas', label: 'Todos los Sectores', icon: 'LayoutGrid' },
  { id: 'construccion', label: 'Construcción (Dec. 911/96)', icon: 'HardHat' },
  { id: 'metalmecanica', label: 'Industria & Planta (Dec. 351/79)', icon: 'Wrench' },
  { id: 'mineria', label: 'Minería (Dec. 249/07)', icon: 'Pickaxe' },
  { id: 'logistica', label: 'Logística & Flota', icon: 'Package' },
  { id: 'agro', label: 'Agropecuario (Dec. 617/97)', icon: 'Tractor' },
  { id: 'oficinas', label: 'Oficinas & Servicios', icon: 'Building2' },
  { id: 'quimica', label: 'Química & Residuos (SGA / Ley 24.051)', icon: 'FlaskConical' },
  { id: 'gastronomia', label: 'Gastronomía & Cocinas', icon: 'Flame' },
  { id: 'salud', label: 'Salud & Laboratorios', icon: 'HeartPulse' },
  { id: 'energia', label: 'Petróleo, Gas & Estaciones', icon: 'Fuel' },
] as const;

export const INDUSTRY_CHECKLISTS: IndustryChecklistTemplate[] = [
  // ==========================================
  // CONSTRUCCIÓN (Dec. 911/96)
  // ==========================================
  {
    id: 'const_andamios',
    title: 'Andamios Tubulares y Plataformas de Trabajo',
    industry: 'construccion',
    industryLabel: 'Construcción (Dec. 911/96)',
    normative: 'Decreto 911/96 Arts. 196 a 224 - Trabajos en Altura',
    description: 'Inspección técnica de estabilidad estructural, tablones, arriostramiento y barandas de andamios tubulares de obra.',
    frequency: 'Semanal',
    suggestedEpp: ['casco', 'calzado', 'arnes', 'guantes'],
    criticalItems: [0, 3, 5, 8],
    items: [
      'Bases y apoyos nivelados sobre placas base de acero o madera (prohibido apoyar sobre ladrillos o tacos precarios).',
      'Estructura metálica vertical (pies derechos) perfectamente aplomada y sin deformaciones ni corrosión profunda.',
      'Crucetas y arriostramientos diagonales colocados en todas las caras y asegurados con pernos pasantes.',
      'Plataforma de trabajo completa, con ancho mínimo reglamentario de 60 cm y sin huecos entre tablones.',
      'Tablones de madera de 2 pulgadas de espesor seleccionados, sin nudos pasantes ni rajaduras, con flejes en los extremos.',
      'Tablones trabados mecánicamente o amarrados con grampas para impedir desplazamientos axiales.',
      'Baranda perimetral de seguridad superior a 1,00 m de altura, baranda intermedia a 0,50 m en todos los laterales libres.',
      'Zócalos o rodapiés perimetrales de madera o chapa con altura mínima de 15 cm colocados en la plataforma.',
      'Línea de vida vertical independiente instalada para enganche de cabo anticaídas durante ascenso y descenso.',
      'Escalera interior de acceso con trampilla de cierre operativo en cada nivel de descanso.',
      'Andamio arriostrado a la estructura fija de la obra a intervalos verticales que no superen 3 veces su menor base.',
      'Tarjeta de habilitación visible (Verde: Apto / Roja: Fuera de servicio) firmada por el capataz o profesional HyS.'
    ]
  },
  {
    id: 'const_excavaciones',
    title: 'Excavaciones, Zanjas y Movimiento de Suelos',
    industry: 'construccion',
    industryLabel: 'Construcción (Dec. 911/96)',
    normative: 'Decreto 911/96 Arts. 142 a 160 - Excavaciones y Demoliciones',
    description: 'Control de estabilidad de taludes, entibaciones, accesos y prevención de derrumbes en pozos y zanjas.',
    frequency: 'Diario',
    suggestedEpp: ['casco', 'calzado', 'guantes', 'visual'],
    criticalItems: [0, 1, 3, 6],
    items: [
      'Estudio e inspección previa de canalizaciones e interferencias subterráneas (gas, agua, cloaca, media/baja tensión).',
      'Talud natural del suelo respetado según tipo de terreno (cohesivo o granular); entibado obligatorio si profundidad > 1,20 m.',
      'Entibado o tablestacado sin fisuras, apoyado firmemente con puntales y cuñas de madera dura aseguradas.',
      'Acopio de material excavado y maquinaria situado a una distancia mínima de seguridad de 0,60 m del borde de zanja.',
      'Escaleras reglamentarias de acceso y salida rápida instaladas cada 15 metros a lo largo de la zanja.',
      'Escalera sobrepasa 1,00 m por encima del nivel de coronamiento de la excavación y está amarrada en su cabecera.',
      'Vallado perimetral rígido de 1,00 m de altura y señalización de peligro reflectiva en todo el perímetro exterior.',
      'Control diario de presencia de agua en el fondo de la excavación y bomba de achique operativa si corresponde.',
      'Inspección del terreno posterior a lluvias torrenciales o vibraciones por tránsito pesado antes del reingreso.'
    ]
  },
  {
    id: 'const_tableros_obra',
    title: 'Tableros Eléctricos Provisorios de Obra',
    industry: 'construccion',
    industryLabel: 'Construcción (Dec. 911/96)',
    normative: 'Decreto 911/96 Arts. 85 a 104 y Reglamentación AEA 90364-7-771',
    description: 'Seguridad eléctrica de tableros seccionales y principales de obra, interruptores diferenciales y tomas industriales.',
    frequency: 'Semanal',
    suggestedEpp: ['calzado', 'guantes', 'visual'],
    criticalItems: [1, 2, 4, 7],
    items: [
      'Gabinete con grado de estanqueidad adecuado a intemperie (IP54 o superior), con puerta y cierre con llave operativo.',
      'Disyuntor diferencial de alta sensibilidad (≤ 30 mA) operativo y verificado mediante pulsador de prueba (TEST).',
      'Interruptores termomagnéticos (llaves térmicas) con calibre adecuado para la sección de los cables que protegen.',
      'Toma de tierra (jabalina) conectada a la barra colectora de tierra y a la masa del gabinete con cable verde-amarillo.',
      'Tomacorrientes industriales normalizados según norma IEC 60309 con traba mecánica (prohibido tomas domésticos a la intemperie).',
      'Cables de alimentación con doble aislación (tipo subterráneo o bajo goma IRAM 2178 / 247-5) elevados o protegidos contra pisadas.',
      'Frente muerto o contrapuerta que impida contacto accidental con bornes y barras con tensión.',
      'Parada de emergencia exterior tipo golpe de puño visible y con retención mecánica.',
      'Cartelería de advertencia de riesgo eléctrico (Rayo / Peligro 220V/380V) y esquema unifilar legible en el interior.',
      'Área frontal del tablero despejada en un radio mínimo de 1 metro, libre de acopios de materiales o charcos de agua.'
    ]
  },
  {
    id: 'const_hormigonera',
    title: 'Hormigoneras y Mezcladoras de Obra',
    industry: 'construccion',
    industryLabel: 'Construcción (Dec. 911/96)',
    normative: 'Decreto 911/96 Art. 248 a 253 - Máquinas para Trabajar Hormigón',
    description: 'Verificación mecánica y eléctrica de hormigoneras de volteo y mezcladoras móviles de obra.',
    frequency: 'Semanal',
    suggestedEpp: ['casco', 'calzado', 'guantes', 'auditivo', 'visual'],
    criticalItems: [0, 2, 4],
    items: [
      'Guarda protectora de chapa envolvente en engranaje piñón-corona y correas de transmisión del motor.',
      'Carcasa del motor eléctrico con conexión equipotencial a tierra efectiva (jabalina local o cable PE en la ficha).',
      'Cable de alimentación sin empalmes con cinta aisladora ni peladuras, con ficha industrial con espiga de tierra.',
      'Botonera o interruptor de marcha y parada en gabinete estanco protegido contra salpicaduras de agua y barro.',
      'Volante de basculamiento del tambor con traba mecánica de posición segura que impida volteos accidentales.',
      'Estructura de chasis estable, sin rajaduras de soldadura en los ejes y con ruedas trabadas durante el amasado.',
      'Limpieza interior y exterior al término de cada jornada sin arrojar chorros de agua directos al motor eléctrico.'
    ]
  },
  {
    id: 'const_alturas',
    title: 'Trabajo en Altura y Líneas de Vida',
    industry: 'construccion',
    industryLabel: 'Construcción (Dec. 911/96)',
    normative: 'Decreto 911/96 Cap. 4 & IRAM 3622-1 - Protección contra Caídas',
    description: 'Inspección de arnés de cuerpo entero, cabo de doble vida con amortiguador, puntos de anclaje certificados y líneas de vida.',
    frequency: 'Previo al uso',
    suggestedEpp: ['arnes', 'casco_barbijo', 'calzado', 'guantes'],
    criticalItems: [0, 1, 3, 5],
    items: [
      'Arnés de cuerpo entero normalizado con sello IRAM / certificación legible, sin fibras cortadas, quemaduras ni químicos.',
      'Cabo de amarre doble en "Y" con absorbedor de energía de impacto intacto (sin roturas en el paquete de desgarro).',
      'Punto de anclaje estructural resistente a un esfuerzo mínimo de 22 kN (2.260 kgf) por cada trabajador conectado.',
      'Línea de vida horizontal o vertical de cable de acero instalada con grapas prensacables según norma y tensada.',
      'Casco de seguridad con barbijofle de 3 o 4 puntos de anclaje colocado y ajustado bajo el mentón.',
      'Dispositivo anticaídas deslizante (salvacaídas / freno de soga) colocado en el sentido correcto indicado por la flecha.',
      'Permiso de Trabajo Seguro en Altura (PTS) completado, firmado y con análisis de caída libre despejada (clarance).'
    ]
  },
  {
    id: 'const_gruas_izaje',
    title: 'Grúas Móviles e Izaje de Cargas',
    industry: 'construccion',
    industryLabel: 'Construcción (Dec. 911/96)',
    normative: 'Decreto 911/96 Arts. 296 a 320 - Máquinas y Aparatos de Izar',
    description: 'Control de estabilizadores, tabla de carga, eslingas, radio de giro y comunicación con rigger certificado.',
    frequency: 'Previo al uso',
    suggestedEpp: ['casco', 'calzado', 'chaleco', 'guantes'],
    criticalItems: [0, 1, 2, 4],
    items: [
      'Patas estabilizadoras extendidas al 100% sobre almohadillas de madera dura o placas de apoyo niveladas.',
      'Tabla de carga visible en cabina; peso de carga dentro del radio operativo sin superar el 75% del límite de vuelco.',
      'Pestillo de seguridad del gancho principal con resorte funcionando y sin deformaciones.',
      'Eslingas sintéticas de poliéster sin cortes, desgarros ni quemaduras, con etiqueta de capacidad de carga legible.',
      'Radio de giro de la superestructura delimitado con conos y cinta de peligro (prohibido tránsito de personas).',
      'Anemómetro en punta de pluma operativo (velocidad de viento inferior al límite operativo de 38 km/h).',
      'Operador habilitado con carnet y rigger (señalero) exclusivo con chaleco reflectivo diferenciado.'
    ]
  },
  {
    id: 'const_demolicion',
    title: 'Trabajos de Demolición y Desmonte Estructural',
    industry: 'construccion',
    industryLabel: 'Construcción (Dec. 911/96)',
    normative: 'Decreto 911/96 Arts. 131 a 141 - Demoliciones',
    description: 'Verificación de corte de suministros energéticos, apuntalamiento de linderos, delimitación y tolvas de escombros.',
    frequency: 'Diario',
    suggestedEpp: ['casco', 'calzado', 'respirador_polvo', 'visual', 'auditivo', 'guantes'],
    criticalItems: [0, 1, 3],
    items: [
      'Corte efectivo y certificado de servicios públicos: gas, electricidad, agua y cloacas antes de iniciar tareas.',
      'Apuntalamiento y calzadura preventiva de medianeras y estructuras linderas verificado por profesional responsable.',
      'Vallado perimetral ciego y marquesina de protección peatonal reglamentaria instalada sobre acera pública.',
      'Tolvas cerradas y conductos para evacuación de escombros desde pisos altos (prohibido arrojo libre).',
      'Riego permanente de agua pulverizada para abatimiento de polvillo en suspensión durante el volteo.',
      'Secuencia de demolición de arriba hacia abajo, piso por piso, sin sobrecargar losas con acopio de escombro.'
    ]
  },

  // ==========================================
  // METALMECÁNICA & PLANTA INDUSTRIAL (Dec. 351/79)
  // ==========================================
  {
    id: 'ind_amoladora',
    title: 'Amoladora Angular y de Banco',
    industry: 'metalmecanica',
    industryLabel: 'Metalmecánica & Planta (Dec. 351/79)',
    normative: 'Decreto 351/79 Anexo I Cap. 15 - Máquinas y Herramientas',
    description: 'Inspección de resguardos perimetrales, velocidad de giro (RPM), discos abrasivos y pantallas anti-proyección.',
    frequency: 'Previo al uso',
    suggestedEpp: ['facial', 'visual', 'auditivo', 'guantes', 'calzado'],
    criticalItems: [0, 2, 3, 5],
    items: [
      'Guarda o resguardo metálico de protección instalado cubriendo como mínimo 180° del disco abrasivo.',
      'Mango lateral antivibratorio colocado firmemente en la rosca correspondiente según la lateralidad del operador.',
      'Disco abrasivo compatible con las RPM máximas nominales de la amoladora (RPM del disco ≥ RPM de la máquina).',
      'Disco sin melladuras, golpes, deformaciones, fisuras ni desgaste excesivo que alcance el borde de brida.',
      'Brida de ajuste y tuerca original colocadas en la posición correcta según el espesor del disco (corte o desbaste).',
      'Cable de alimentación sin conductores al descubierto ni empalmes caseros, con alivio de tracción en la entrada de carcasa.',
      'Gatillo o pulsador con interruptor de seguridad de hombre muerto que corte la energía al soltarlo.',
      'Uso obligatorio de protección facial integral (careta de policarbonato) adicional a los lentes de seguridad.'
    ]
  },
  {
    id: 'ind_prensa',
    title: 'Prensas Mecánicas, Excéntricas e Hidráulicas',
    industry: 'metalmecanica',
    industryLabel: 'Metalmecánica & Planta (Dec. 351/79)',
    normative: 'Decreto 351/79 Cap. 15 Arts. 103 a 113 - Resguardos de Prensas',
    description: 'Validación de dispositivos de seguridad, barreras fotoeléctricas, comando bimanual y parada de emergencia.',
    frequency: 'Diario',
    suggestedEpp: ['calzado', 'auditivo', 'visual', 'guantes'],
    criticalItems: [0, 1, 2, 4],
    items: [
      'Cortinas ópticas / barreras fotoeléctricas alineadas que detienen inmediatamente el descenso del carro al interrumpir el haz.',
      'Comando bimanual sincronizado que exige accionar ambos pulsadores con una diferencia menor a 0,5 segundos.',
      'Distancia de seguridad del comando bimanual a la zona de atrapamiento conforme a norma IRAM / ISO 13855.',
      'Resguardos fijos o con enclavamiento con microinterruptores de seguridad en laterales y parte posterior de la matriz.',
      'Pulsador de parada de emergencia tipo golpe de puño de acción positiva en el puesto de comando y laterales.',
      'Calza mecánica o traba de seguridad colocada en el carro durante tareas de cambio de matriz o ajuste de herramental.',
      'Freno y embrague de la máquina sin resbalamiento ni accionamientos intempestivos en punto muerto superior.',
      'Indicadores de presión hidráulica o neumática dentro de los valores de consigna del fabricante.'
    ]
  },
  {
    id: 'ind_puente_grua',
    title: 'Puente Grúa, Aparejos y Polipastos',
    industry: 'metalmecanica',
    industryLabel: 'Metalmecánica & Planta (Dec. 351/79)',
    normative: 'Decreto 351/79 Cap. 15 y Anexo I Art. 114 a 132 - Aparatos de Izaje',
    description: 'Control de cables de acero, finales de carrera, pestillo de gancho, botonera y alarma de traslación.',
    frequency: 'Semanal',
    suggestedEpp: ['casco', 'calzado', 'guantes', 'visual'],
    criticalItems: [0, 1, 3, 5],
    items: [
      'Cables de acero de elevación sin aplastamiento, cocas, corrosión, alambres cortados ni deformaciones de jaula de pájaro.',
      'Gancho de elevación con pestillo de seguridad con resorte operativo y sin apertura de boca superior al 10%.',
      'Final de carrera superior e inferior del polipasto probado sin carga y funcionando correctamente.',
      'Finales de carrera de traslación del carro y del puente sobre vigas carrilera operativos.',
      'Botonera colgante o radiocontrol con carcasa aislada, pulsadores identificados con flechas legibles y parada de emergencia.',
      'Cable portante de acero exterior de la botonera para absorber la tracción mecánica e impedir tirones en cables eléctricos.',
      'Alarma acústica y destellador luminoso de traslación del puente grúa operando durante el movimiento.',
      'Cartelería de Carga Máxima Admisible (SWL) visible desde el suelo en ambas caras del puente grúa.',
      'Eslingas y grilletes de carga codificados por color con capacidad de carga legible y fecha de inspección periódica.'
    ]
  },
  {
    id: 'ind_compresor',
    title: 'Compresores de Aire y Recipientes a Presión',
    industry: 'metalmecanica',
    industryLabel: 'Metalmecánica & Planta (Dec. 351/79)',
    normative: 'Decreto 351/79 Cap. 16 - Aparatos que Pueden Desarrollar Presión Interna',
    description: 'Comprobación de válvulas de seguridad, manómetros, purgas de condensado y habilitación de prueba hidráulica.',
    frequency: 'Mensual',
    suggestedEpp: ['auditivo', 'visual', 'calzado'],
    criticalItems: [0, 1, 3],
    items: [
      'Válvula de seguridad contrastada, calibrada por profesional habilitado y con precinto de plomo intacto.',
      'Manómetro con esfera legible, zona de presión de trabajo demarcada y aguja en cero al despresurizar.',
      'Placa identificatoria metálica del tanque pulmón legible con número de registro, presión de diseño y fabricante.',
      'Prueba hidráulica (PH) y ensayo de espesores por ultrasonido vigente y documentado en el Libro de Calderas y Recipientes.',
      'Válvula de purga inferior de condensado operada periódicamente (sin acumulación excesiva de agua y aceite).',
      'Resguardo protector de correas y poleas del motor-cabezal compresor sin aberturas que permitan acceso accidental.',
      'Presostato de corte automático por presión máxima y reanudación por presión mínima calibrado correctamente.',
      'Filtro de aspiración de aire limpio y sin roturas que permitan ingreso de partículas abrasivas al cilindro.'
    ]
  },
  {
    id: 'ind_orden_5s',
    title: 'Orden, Limpieza 5S y Pasillos Industriales',
    industry: 'metalmecanica',
    industryLabel: 'Metalmecánica & Planta (Dec. 351/79)',
    normative: 'Decreto 351/79 Cap. 5 Arts. 42 a 45 - Condiciones de Higiene en los Ambientes Laborales',
    description: 'Control de pasillos de tránsito demarcados, eliminación de obstáculos, gestión de virutas, derrames y disposición de residuos.',
    frequency: 'Semanal',
    suggestedEpp: ['calzado', 'guantes', 'visual'],
    criticalItems: [0, 2, 4],
    items: [
      'Pasillos de circulación peatonal y vehicular demarcados con líneas amarillas de 10 cm y totalmente despejados.',
      'Suelos limpios, secos, sin acumulación de aceites, lubricantes, líquidos refrigerantes ni grasas resbaladizas.',
      'Zonas de máquinas libres de recortes, rebabas metálicas y virutas (utilización de bateas y tachos metálicos específicos).',
      'Cables eléctricos y mangueras neumáticas suspendidas o protegidas con pasacables para evitar tropiezos de operarios.',
      'Puntos de acceso a tableros eléctricos, extintores y estaciones lavaojos permanentemente libres de obstáculos en 1 metro a la redonda.',
      'Estaciones de clasificación de residuos rotuladas (residuos peligrosos, metálicos reciclables y asimilables a urbanos).',
      'Herramientas manuales guardadas en tableros con silueta o carros de herramientas al finalizar el turno de trabajo.'
    ]
  },
  {
    id: 'ind_soldadura',
    title: 'Trabajos en Caliente, Soldadura y Oxicorte',
    industry: 'metalmecanica',
    industryLabel: 'Metalmecánica & Planta (Dec. 351/79)',
    normative: 'Decreto 351/79 Cap. 17 Arts. 133 a 137 / Norma IRAM-IAS U 500 & NFPA 51B',
    description: 'Permiso de trabajo en caliente, control de chispas, extintor a pie de obra, mamparas ignífugas y cilindros de gases comprimidos.',
    frequency: 'Previo al uso',
    suggestedEpp: ['facial', 'visual', 'auditivo', 'guantes', 'calzado'],
    criticalItems: [0, 1, 3, 5],
    items: [
      'Permiso de Trabajo en Caliente (PTC) emitido y firmado con verificación de atmósfera explosiva previa si corresponde.',
      'Mínimo 1 extintor de polvo químico ABC de 5 kg o 10 kg cargado y presurizado a pie de obra a menos de 5 metros.',
      'Retiro o cobertura con mantas ignífugas certificadas de todo material combustible en un radio no menor a 10 metros.',
      'Pantallas o mamparas de protección visual ignífugas colocadas para proteger a terceros de la radiación UV e infrarroja.',
      'Cilindros de gases comprimidos (oxígeno, acetileno, argón) verticales, encadenados a carro portacilindros y con capuchón protector.',
      'Válvulas arrestallamas o apagallamas colocadas en ambos extremos (soplete y regulador) en mangueras de oxicorte.',
      'Cables de pinza de masa y portaelectrodos con aislación íntegra, sin empalmes con cinta aisladora común ni cobre al descubierto.',
      'Extracción localizada de humos metálicos o ventilación forzada en recintos semicerrados.'
    ]
  },
  {
    id: 'ind_loto_bloqueo',
    title: 'Bloqueo, Consignación y Etiquetado (LOTO)',
    industry: 'metalmecanica',
    industryLabel: 'Metalmecánica & Planta (Dec. 351/79)',
    normative: 'Decreto 351/79 Cap. 14 Instalaciones Eléctricas & OSHA 1910.147 Control de Energías Peligrosas',
    description: 'Desenergización, bloqueo físico con candado personal, etiquetado y disipación de energía residual antes de intervenir maquinaria.',
    frequency: 'Previo al uso',
    suggestedEpp: ['facial', 'visual', 'guantes', 'calzado'],
    criticalItems: [0, 1, 2, 4],
    items: [
      'Notificación previa a todos los operadores y supervisores del sector sobre la desconexión de la máquina.',
      'Desconexión total y corte efectivo de todas las fuentes de energía (eléctrica, neumática, hidráulica, mecánica, térmica).',
      'Colocación de candado de seguridad personal e intransferible por cada trabajador involucrado con su llave en posesión.',
      'Tarjeta de advertencia LOTO colocada con nombre del responsable, fecha, motivo y número telefónico de contacto.',
      'Disipación o purga de energías residuales (descarga de condensadores, purga de presión hidráulica/aire, bloqueo mecánico de partes móviles elevadas).',
      'Prueba de "Cero Energía" intentando accionar los comandos locales de la máquina para comprobar que no arranca antes de intervenirla.',
      'Dispositivos de bloqueo múltiple (mordaza o aldaba de seguridad) colocados cuando intervienen dos o más técnicos.'
    ]
  },

  // ==========================================
  // LOGÍSTICA & ALMACENES
  // ==========================================
  {
    id: 'log_autoelevador',
    title: 'Autoelevadores a Combustión y Eléctricos',
    industry: 'logistica',
    industryLabel: 'Logística & Almacenes',
    normative: 'Resolución SRT 960/15 - Vehículos Autopropulsados de Carga',
    description: 'Inspección pre-operacional diaria del conductor: frenos, dirección, mástil, uñas, luces y dispositivos sonoros.',
    frequency: 'Previo al uso',
    suggestedEpp: ['calzado', 'chaleco', 'auditivo', 'visual'],
    criticalItems: [0, 1, 2, 4, 6],
    items: [
      'Cinturón de seguridad de dos o tres puntos con retractor inercial colocado y funcionando sin trabas.',
      'Frenos de servicio (pedal) y freno de estacionamiento de mano retienen el vehículo con firmeza en rampa.',
      'Alarma acústica de retroceso (mínimo 85 dBA) y luz destellante / estroboscópica operativa al colocar marcha atrás.',
      'Dirección hidráulica suave sin juego excesivo en el volante y bocina del centro operativa.',
      'Horquillas / uñas sin fisuras en los talones, sin curvaturas laterales y con desgaste en la base menor al 10%.',
      'Pasadores de traba de posición de las uñas en el tablero portahorquillas colocados y bloqueados.',
      'Mástil, cilindro de elevación e inclinación sin pérdidas de aceite hidráulico en retenes ni mangueras.',
      'Cadenas de elevación lubricadas, con tensión uniforme y sin eslabones agrietados o desgastados.',
      'Estructura de protección contra caída de objetos (FOPS) y jaula antivuelco (ROPS) sin reformas caseras ni cortes.',
      'Extintor triclase ABC de 2,5 kg o 5 kg con carga vigente y manómetro en verde fijado en el soporte metálico.',
      'Neumáticos (macizos o inflables) con banda de rodamiento sin cortes profundos, desprendimientos ni alambres a la vista.'
    ]
  },
  {
    id: 'log_racks',
    title: 'Estanterías Industriales Racks y Almacenamiento',
    industry: 'logistica',
    industryLabel: 'Logística & Almacenes',
    normative: 'Res. SRT 481/16 - Estiba y Desestiba / IRAM 3801',
    description: 'Evaluación de seguridad estructural de racks pesados, protectores de puntal, largueros y estabilidad de carga.',
    frequency: 'Mensual',
    suggestedEpp: ['casco', 'calzado', 'chaleco'],
    criticalItems: [0, 2, 3, 5],
    items: [
      'Protectores de puntal instalados y anclados al piso en todas las esquinas y cabeceras de túneles de circulación.',
      'Puntales y columnas verticales sin deformaciones o abolladuras por impacto de autoelevador (límite < 3 mm en 1 m).',
      'Largueros horizontales con pasadores de seguridad metálicos colocados en ambos extremos para impedir desenganche.',
      'Placas de capacidad máxima admisible (CMA) visibles indicando carga por nivel y por módulo en kilogramos.',
      'Pallets o tarimas de madera en buen estado (sin tablas rotas, clavos sobresalientes ni fisuras en largueros de apoyo).',
      'Mercadería ensunchada o termoencogida (film stretch) que garantice un bloque compacto sin desmoronamientos.',
      'Pasillos de circulación entre racks libres de bultos caídos, residuos o pallets fuera de alineación.',
      'Distancia mínima de seguridad de 50 cm entre la parte superior del último pallet y las cabezas de rociadores de incendio.'
    ]
  },
  {
    id: 'log_muelle_carga',
    title: 'Muelles de Carga y Rampas Niveladoras',
    industry: 'logistica',
    industryLabel: 'Logística & Almacenes',
    normative: 'Decreto 351/79 Cap. 18 & Normas Técnicas de Logística',
    description: 'Seguridad en dársenas de carga, calzos de ruedas de camión, labios de rampa y prevención de caídas a distinto nivel.',
    frequency: 'Semanal',
    suggestedEpp: ['calzado', 'chaleco', 'guantes'],
    criticalItems: [0, 1, 3],
    items: [
      'Calzos de seguridad o trabarruedas mecánicos colocados en ambos lados de los ejes traseros del camión atracado.',
      'Labio de la rampa niveladora apoya con solape mínimo de 10 cm sobre el piso de la caja o semirremolque.',
      'Rampa niveladora hidráulica o mecánica opera con movimientos continuos sin desniveles ni escalonamientos bruscos.',
      'Barandas de contención en laterales del muelle o cadenas de cierre colocadas cuando la compuerta está abierta sin camión.',
      'Topes de goma (bumpers) de la dársena en buen estado amortiguando el impacto del chasis del vehículo.',
      'Iluminación direccionable de interior de caja de camión operativa para permitir carga y descarga segura sin penumbra.',
      'Semáforo exterior/interior de atraque en funcionamiento (Rojo: No mover vehículo / Verde: Bahía liberada).'
    ]
  },

  // ==========================================
  // AGROPECUARIO (Dec. 617/97)
  // ==========================================
  {
    id: 'agro_tractor',
    title: 'Tractores y Maquinaria Agrícola Móvil',
    industry: 'agro',
    industryLabel: 'Agropecuario (Dec. 617/97)',
    normative: 'Decreto 617/97 Título IV - Maquinarias, Herramientas y Motores',
    description: 'Verificación de toma de fuerza, estructura antivuelco, protecciones de correas y condiciones de rodaje.',
    frequency: 'Semanal',
    suggestedEpp: ['calzado', 'auditivo', 'visual', 'sombrero'],
    criticalItems: [0, 1, 3],
    items: [
      'Estructura de protección contra vuelco (ROPS) o cabina de seguridad homologada instalada y fijada sin fisuras.',
      'Toma de fuerza (TDP / PTO) con protector envolvente tubular completo que gira libremente sobre el eje cardánico.',
      'Cinturón de seguridad instalado en el asiento con suspensión y utilizado obligatoriamente por el maquinista.',
      'Escalones de acceso y peldaños con superficie antideslizante limpios de barro, aceite o grasa animal.',
      'Luces delanteras, de freno, de giro y baliza destellante operativa para tránsito en caminos y rutas rurales.',
      'Espejos retrovisores en ambos costados sin roturas y limpios.',
      'Frenos independientes y traba de pedales de freno unida para desplazamiento sobre caminos o calzadas.',
      'Extintor de incendios a base de polvo químico ABC cargado con soporte de desenganche rápido a bordo.'
    ]
  },
  {
    id: 'agro_fitosanitarios',
    title: 'Depósito y Aplicación de Fitosanitarios / Agroquímicos',
    industry: 'agro',
    industryLabel: 'Agropecuario (Dec. 617/97)',
    normative: 'Decreto 617/97 Título III Cap. 4 - Contaminantes y Fitosanitarios',
    description: 'Control de depósito exclusivo, ventilación, batea antiderrame, kit de absorción, triple lavado y EPP específico.',
    frequency: 'Mensual',
    suggestedEpp: ['respirador', 'guantes_quimicos', 'mameluco_tyvek', 'botas_goma', 'antiparras'],
    criticalItems: [0, 1, 3, 6],
    items: [
      'Depósito exclusivo para fitosanitarios, cerrado con llave, alejado de viviendas, fuentes de agua y acopios de granos.',
      'Ventilación natural permanente cruzada que impida la concentración de vapores tóxicos en el interior.',
      'Piso impermeable con pendiente hacia canaleta de contención o batea para recolección de posibles derrames.',
      'Kit de respuesta ante derrames disponible con pala antichispas, material absorbente inerte (tierra de diatomeas/arena) y tambor rotulado.',
      'Ducha de emergencia y lavaojos cercanos con caudal continuo de agua limpia no contaminada.',
      'Productos estibados por clase toxicológica (etiqueta Roja, Amarilla, Azul, Verde) con Fichas FDS / Hoja de Seguridad accesibles.',
      'Prohibición estricta de comer, beber o fumar debidamente señalizada en el ingreso.',
      'Sillón o sector para depósito de envases vacíos sometidos a técnica de Triple Lavado y perforado de base (Ley 27.279).'
    ]
  },
  {
    id: 'agro_silos',
    title: 'Silos y Celdas de Almacenamiento de Granos',
    industry: 'agro',
    industryLabel: 'Agropecuario (Dec. 617/97)',
    normative: 'Decreto 617/97 Título V - Espacios Confinados e Instalaciones de Granos',
    description: 'Seguridad en ingreso a silos, riesgo de engullimiento, bloqueo de norias/sinfines y atmósfera explosiva de polvillo.',
    frequency: 'Previo al uso',
    suggestedEpp: ['arnes', 'respirador_polvo', 'casco', 'calzado'],
    criticalItems: [0, 1, 2, 4],
    items: [
      'Procedimiento de Bloqueo y Etiquetado (LOTO) aplicado con candado en interruptor eléctrico de sinfines y norias de descarga.',
      'Medición de concentración de oxígeno (> 19,5%) y gases de fermentación (CO2, monóxido, fosfina si hubo fumigación).',
      'Vigía exterior permanente con comunicación visual o por radio y sistema de llamada rápida de emergencias.',
      'Operador ingresa con arnés de seguridad de cuerpo entero amarrado a línea de vida y trípode o pescante de rescate superior.',
      'Prohibición absoluta de ingresar sobre grano en movimiento o conos de descarga en vaciado (riesgo letal de atrapamiento/engullimiento).',
      'Instalación eléctrica y luminarias interiores estancas a prueba de explosión de polvo combustible (certificación Ex / ATEX).',
      'Escalera exterior tipo marinera con canasto quitamiedos a partir de los 2,00 m y descansos intermedios cada 9 metros.'
    ]
  },

  // ==========================================
  // OFICINAS & COMERCIOS
  // ==========================================
  {
    id: 'ofi_pvd',
    title: 'Puestos de Trabajo con Pantallas (PVD) & Ergonomía',
    industry: 'oficinas',
    industryLabel: 'Oficinas & Servicios',
    normative: 'Decreto 351/79 & Resolución SRT 886/15 - Protocolo de Ergonomía',
    description: 'Evaluación ergonómica del puesto informático: monitor, silla regulable, teclado, iluminación y confort térmico.',
    frequency: 'Semestral',
    suggestedEpp: [],
    criticalItems: [0, 1, 3],
    items: [
      'Borde superior de la pantalla del monitor situado a la misma altura o ligeramente por debajo del nivel de los ojos.',
      'Distancia de visión entre el operador y la pantalla adecuada (entre 50 cm y 70 cm).',
      'Silla ergonómica operativa con regulación de altura neumática, respaldo reclinable con apoyo lumbar y base rodante de 5 ramas.',
      'Superficie de trabajo a la altura de los codos permitiendo apoyo relajado de los antebrazos sobre la mesa.',
      'Apoyapiés disponible para usuarios que no alcancen apoyar firmemente la planta de ambos pies sobre el suelo.',
      'Teclado y mouse ubicados en el mismo plano, dejando un espacio libre mínimo de 10 cm delante para reposo de muñecas.',
      'Luminarias dispuestas en paralelo a la línea de visión para evitar reflejos molestos en la pantalla o deslumbramiento directo.',
      'Cables de computadoras y fuentes de alimentación canalizados u ordenados con pasacables sin generar riesgo de tropiezos.'
    ]
  },
  {
    id: 'ofi_evacuacion',
    title: 'Vías de Evacuación y Medios de Escape en Edificios',
    industry: 'oficinas',
    industryLabel: 'Oficinas & Servicios',
    normative: 'Decreto 351/79 Anexo VII Cap. 18 - Protección contra Incendios',
    description: 'Inspección de pasillos de evacuación, puertas cortafuego con barral antipánico, luces de emergencia y cartelería.',
    frequency: 'Mensual',
    suggestedEpp: [],
    criticalItems: [0, 1, 2, 4],
    items: [
      'Pasillos de evacuación libres de cajas, muebles, mercadería, cables o cualquier elemento que reduzca el ancho útil.',
      'Puertas de salida de emergencia abren hacia el sentido de escape, sin trabas, cerrojos ni llaves puestas.',
      'Barrales antipánico en puertas de salida de emergencia operan suavemente con simple presión del cuerpo.',
      'Luces de emergencia autónomas operativas en todo el recorrido con prueba de corte de tensión realizada.',
      'Cartelería de señalización de salida y sentidos de escape fotoluminiscente visible desde cualquier ángulo.',
      'Planos de evacuación "Usted está aquí" actualizados colocados en accesos, palieres y zonas comunes de tránsito.',
      'Escaleras de evacuación con pasamanos en ambos lados y bandas antideslizantes en el borde de todos los escalones.'
    ]
  },

  // ==========================================
  // MINERÍA (DEC. 249/07)
  // ==========================================
  {
    id: 'min_ventilacion',
    title: 'Ventilación y Calidad de Aire en Minas Subterráneas',
    industry: 'mineria',
    industryLabel: 'Minería (Dec. 249/07)',
    normative: 'Decreto 249/07 Título IV Cap. II Arts. 73 a 115 - Ventilación y Atmósfera de Trabajo',
    description: 'Monitoreo de caudal de aire fresco, gases tóxicos/asfixiantes (CO, NO2, CH4, H2S) y nivel mínimo de oxígeno en frentes de avance.',
    frequency: 'Por turno',
    suggestedEpp: ['casco', 'calzado', 'auditivo', 'respirador_humos', 'respirador_polvo'],
    criticalItems: [0, 1, 2, 4],
    items: [
      'Concentración de oxígeno en aire medida en frentes de trabajo superior o igual a 19,5% en volumen.',
      'Medición de monóxido de carbono (CO < 25 ppm) y dióxido de nitrógeno (NO2 < 3 ppm) tras tronaduras y tránsito de equipos diésel.',
      'Ventiladores principales de superficie y secundarios en operación continua con caudal acorde al número de personas y potencia diésel instalada.',
      'Mangas de ventilación secundaria extendidas hasta una distancia menor a 15 metros del frente ciego de avance.',
      'Mangas de ventilación sin roturas, acoples desacoplados ni estrangulamientos que reduzcan el flujo de aire fresco.',
      'Detector portátil multigás calibrado y en servicio activo portado por el supervisor o líder de cuadrilla.',
      'Puertas de ventilación y reguladores cerrados correctamente para evitar cortocircuitos del circuito general de ventilación.'
    ]
  },
  {
    id: 'min_fortificacion',
    title: 'Sostenimiento, Acuñadura y Fortificación de Labores',
    industry: 'mineria',
    industryLabel: 'Minería (Dec. 249/07)',
    normative: 'Decreto 249/07 Título IV Cap. I Arts. 45 a 72 - Trabajos Subterráneos y Fortificación',
    description: 'Control de estabilidad de cajas y techo, acuñadura o desatado de rocas sueltas, pernos de anclaje, mallas y hormigón proyectado.',
    frequency: 'Por turno',
    suggestedEpp: ['casco', 'calzado', 'visual', 'auditivo', 'guantes'],
    criticalItems: [0, 1, 2, 4],
    items: [
      'Acuñadura / desatado sistemático de rocas sueltas en techo y hastiales ejecutado con barretilla de longitud adecuada antes de ingresar.',
      'Sostenimiento (pernos helicoidales / split sets / cables) instalado según el plano geotécnico de la labor sin demoras respecto al avance.',
      'Malla electrosoldada tensada, adosada a la roca y asegurada con planchuelas y tuercas ajustadas al torque normado.',
      'Hormigón proyectado (shotcrete) sin fisuras abiertas, desprendimientos laminares ni filtraciones de agua a presión no canalizadas.',
      'Prohibición de tránsito o permanencia de personal bajo zonas de labor sin acuñar o sin fortificación definitiva.',
      'Monitoreo visual e instrumental de convergencia o deformaciones en labores críticas y cruces de galerías.',
      'Barretillas de acuñar de aluminio o fibra de vidrio en buen estado, con puntas afiladas (recta y curva) disponibles en el frente.'
    ]
  },
  {
    id: 'min_voladuras',
    title: 'Manejo, Transporte y Carga de Explosivos / Tronaduras',
    industry: 'mineria',
    industryLabel: 'Minería (Dec. 249/07)',
    normative: 'Decreto 249/07 Título V Arts. 116 a 180 - Sustancias Explosivas y Accesorios',
    description: 'Inspección de polvorines, transporte de detonadores y altos explosivos por separado, protocolo de despeje, sirenas y tiros quedados.',
    frequency: 'Previo al uso',
    suggestedEpp: ['casco', 'calzado', 'visual', 'chaleco'],
    criticalItems: [0, 1, 3, 5],
    items: [
      'Vehículo de transporte de explosivos habilitado por ANMaC con puesta a tierra, extintores vigentes, escape con parachispas y señalización.',
      'Separación física estricta entre detonadores/iniciadores y altos explosivos (en vehículos y polvorines auxiliares distintos).',
      'Personal manipulador con carnet de polvorillero / dinamitero habilitado por autoridad minera y ANMaC.',
      'Zona de influencia de la voladura evacuada y vigilada con loros vivos (vigías) en todos los accesos con comunicación por radio.',
      'Toque de sirena reglamentario ejecutado en los tres tiempos: alerta de voladura, iniciación y señal de zona segura.',
      'Procedimiento de verificación y tratamiento seguro de tiros quedados (tiros fallados) sin perforar en tacos remanentes.',
      'Polvorines con pararrayos, ventilación natural protegida, doble cerradura, cartelería de no fumar y libres de vegetación en 25 metros.'
    ]
  },
  {
    id: 'min_equipos_pesados',
    title: 'Equipos Pesados Móviles de Minería (Dumpers, Palas, Scoops)',
    industry: 'mineria',
    industryLabel: 'Minería (Dec. 249/07)',
    normative: 'Decreto 249/07 Título VI Arts. 181 a 220 - Maquinaria y Equipos Mineros',
    description: 'Chequeo pre-uso de camiones fuera de ruta, cargadores frontales y LHD: frenos, dirección de emergencia, sistema contra incendio y radio.',
    frequency: 'Por turno',
    suggestedEpp: ['casco', 'calzado', 'auditivo', 'chaleco'],
    criticalItems: [0, 1, 2, 4, 6],
    items: [
      'Sistema de supresión de incendios automático/manual (Ansul / Checkfire) con actuadores presurizados y pasadores precintados.',
      'Frenos de servicio, retardador dinámico y freno de estacionamiento probados y respondiendo con carga nominal.',
      'Dirección secundaria / acumulador de dirección de emergencia operativo ante corte repentino del motor diésel.',
      'Cabina con estructura certificada ROPS/FOPS contra vuelcos y caída de rocas con cinturón retráctil de 3 puntos.',
      'Sistema de comunicación radial bidireccional operativo en la frecuencia designada de mina.',
      'Pértiga de seguridad con banderín y baliza estroboscópica LED a altura reglamentaria para visibilidad en rajo/cielo abierto.',
      'Alarma de retroceso sonora y luces de trabajo delanteras y traseras de alta potencia operativas para turno noche/subterránea.',
      'Espejos retrovisores convexos y cámaras de punto ciego limpios y orientados adecuadamente.'
    ]
  },
  {
    id: 'min_diques_chancado',
    title: 'Planta de Procesamiento, Chancado y Diques de Relaves',
    industry: 'mineria',
    industryLabel: 'Minería (Dec. 249/07)',
    normative: 'Decreto 249/07 Título VIII Arts. 235 a 260 - Plantas de Tratamiento y Presas de Residuos',
    description: 'Inspección de paradas de emergencia de cintas transportadoras, control de polvo sílice, cianuro/reactivos y cota de coronamiento.',
    frequency: 'Semanal',
    suggestedEpp: ['casco', 'calzado', 'auditivo', 'respirador_polvo', 'visual'],
    criticalItems: [0, 2, 4, 6],
    items: [
      'Cordones de parada de emergencia (cable pull switch) a lo largo de toda la extensión de las cintas transportadoras operativos.',
      'Sistemas de captación de polvo, aspersores de agua o supresores químicos en tolvas de recepción y trituradores primario y secundario.',
      'Resguardos en tambores de accionamiento, reenvío y rodillos de retorno que impidan el atrapamiento de extremidades.',
      'Pasarelas de inspección con barandas de 1 m, zócalos de 15 cm y piso antideslizante libres de acumulación de material.',
      'Estaciones de emergencia de neutralización de cianuro / reactivos químicos con duchas y lavaojos probados semanalmente.',
      'Canaletas y tuberías de conducción de pulpa y relaves sin fugas ni erosión severa que comprometa su estanqueidad.',
      'Nivel de revancha libre (freeboard) del dique de colas conforme al diseño hidrológico y piezómetros de presa registrados.'
    ]
  },

  // ==========================================
  // GASTRONOMÍA & COCINAS INDUSTRIALES
  // ==========================================
  {
    id: 'gastro_cocinas',
    title: 'Gastronomía y Cocinas Industriales',
    industry: 'gastronomia',
    industryLabel: 'Gastronomía & Cocinas',
    normative: 'Decreto 351/79 - NFPA 96 - IRAM 3517 (Extintores Clase K)',
    description: 'Verificación integral de campanas de extracción, instalaciones de gas, freidoras, cámaras frigoríficas, pisos antideslizantes y protección contra incendios en cocinas.',
    frequency: 'Semanal',
    suggestedEpp: ['calzado', 'guantes', 'ropa_ignifuga'],
    criticalItems: [0, 1, 3, 5],
    items: [
      'Matafuego portátil Clase K (acetato de potasio) instalado, accesible, presurizado y con oblea vigente a menos de 9 m de freidoras.',
      'Llave de corte general de gas natural/envasado identificada con cartelería visible y de rápido accionamiento manual.',
      'Campanas de extracción, filtros atrapagrasas y conductos limpios sin acumulación excesiva de grasa combustible.',
      'Freidoras y equipos térmicos con termostatos operativos, sin pérdidas de aceite y con mangueras/conexiones de gas certificadas.',
      'Pisos de cocina limpios, con drenajes destapados, rejillas fijas y superficie antideslizante libre de grasa o agua.',
      'Cámaras frigoríficas y de congelado con sistema de apertura interior antipánico operativo y alarma de persona encerrada.',
      'Protecciones y empujadores en cortadoras de fiambre, picadoras de carne y amasadoras industriales.',
      'Cuchillos y utensilios cortantes almacenados en soportes magnéticos o fundas rígidas, nunca sueltos en piletas.',
      'Tablero eléctrico protegido contra humedad/salpicaduras (IP adecuado) con disyuntor diferencial probado.',
      'Botiquín de primeros auxilios equipado con insumos específicos para quemaduras leves y cortes menores.'
    ]
  },

  // ==========================================
  // SALUD, CLÍNICAS Y LABORATORIOS
  // ==========================================
  {
    id: 'salud_bioseguridad',
    title: 'Salud, Clínicas y Laboratorios (Bioseguridad)',
    industry: 'salud',
    industryLabel: 'Salud & Laboratorios',
    normative: 'Ley 24.051 (Residuos Patogénicos) - Decreto 351/79 - Bioseguridad Hospitalaria',
    description: 'Control de bioseguridad, descartadores de cortopunzantes, segregación de residuos patogénicos, gases medicinales y protección del personal de salud.',
    frequency: 'Semanal',
    suggestedEpp: ['guantes', 'anteojos', 'respiratoria'],
    criticalItems: [0, 1, 4, 6],
    items: [
      'Descartadores rígidos de elementos cortopunzantes (agujas, bisturíes) habilitados y sin superar el 75% de su capacidad.',
      'Segregación correcta de residuos en bolsas reglamentarias (rojas patogénicos, negras comunes, amarillas especiales) en cestos con tapa y pedal.',
      'Prohibición estricta de reencapuchar agujas cumplida y cartelería de bioseguridad visible en áreas de extracción/enfermería.',
      'Estaciones de lavado de manos con agua, jabón antiséptico, toallas descartables y alcohol en gel abastecidas.',
      'Tubos de oxígeno y gases medicinales encadenados en posición vertical, identificados por color y alejados de fuentes de calor/grasas.',
      'Cabinas de seguridad biológica / campanas de extracción de laboratorio con verificación de flujo y mantenimiento al día.',
      'Ducha de seguridad y lavaojos de emergencia en laboratorios químicos/biológicos despejados y probados semanalmente.',
      'Depósito transitorio de residuos patogénicos cerrado con llave, ventilado, lavable y con registros de retiro (manifiestos).',
      'Disponibilidad permanente de EPP (guantes nitrilo/látex, barbijos N95/quirúrgicos, antiparras y camisolines) en el puesto.'
    ]
  },

  // ==========================================
  // PETRÓLEO, GAS Y ESTACIONES DE SERVICIO
  // ==========================================
  {
    id: 'energia_estaciones_servicio',
    title: 'Estaciones de Servicio y Playas de Combustible',
    industry: 'energia',
    industryLabel: 'Petróleo, Gas & Estaciones',
    normative: 'Res. SE 1102/04 - Decreto 2407/83 - NFPA 30A - Res. SRT 900/15',
    description: 'Inspección de seguridad en playas de despacho de combustibles líquidos y GNC, puestas a tierra de descarga, paradas de emergencia y control de derrames.',
    frequency: 'Diario',
    suggestedEpp: ['calzado_dielectrico', 'chaleco', 'guantes', 'anteojos'],
    criticalItems: [0, 1, 2, 4, 6],
    items: [
      'Pulsadores de parada de emergencia ("Golpe de Puño") en playa de líquidos e islas de GNC visibles, despejados y señalizados.',
      'Extintores rodantes y portátiles (ABC 10 kg y CO2 / espuma según sector) con carga vigente, precinto y acceso sin obstáculos.',
      'Sistema de puesta a tierra (jabalina y pinza) para descarga de camiones cisterna operativo y con medición Res. SRT 900/15 vigente.',
      'Surtidores, mangueras y picos de despacho sin pérdidas, grietas ni goteos, con válvulas break-away (acople de corte rápido) intactas.',
      'Cartelería reglamentaria visible: "Prohibido Fumar", "Detener el Motor", "Prohibido Uso de Celular" y "Descienda del Vehículo" (GNC).',
      'Rejillas perimetrales de captación y cámara decantadora/separadora de hidrocarburos limpias y sin obstrucciones.',
      'Kit antiderrames completo en playa (baldes de arena seca, material absorbente oleofílico, pala antichispa y bolsas de descarte).',
      'Bocas de descarga de tanques subterráneos herméticas, identificadas por color de producto y con balde antiderrame limpio.',
      'Instalación eléctrica en zonas clasificadas (ATEX / Clase I Div. 1 y 2) antiexplosiva sin cables expuestos ni empalmes precarios.'
    ]
  },

  // ==========================================
  // ESCALERAS PORTÁTILES Y PLATAFORMAS ELEVADORAS (PTA)
  // ==========================================
  {
    id: 'const_escaleras_pta',
    title: 'Escaleras Portátiles y Plataformas Elevadoras (PTA / Tijera / Brazo)',
    industry: 'construccion',
    industryLabel: 'Construcción (Dec. 911/96)',
    normative: 'Decreto 911/96 - Res. SRT 61/23 - IRAM 3622',
    description: 'Inspección pre-uso de escaleras de mano, extensibles y plataformas elevadoras móviles de personal (tijera y brazo articulado).',
    frequency: 'Previo al uso',
    suggestedEpp: ['casco', 'arnes', 'calzado', 'guantes'],
    criticalItems: [0, 2, 4, 6],
    items: [
      'Escaleras portátiles: largueros y peldaños íntegros sin fisuras, golpes ni reparaciones improvisadas; zapatas antideslizantes en buen estado.',
      'Escaleras dieléctricas (fibra de vidrio) utilizadas obligatoriamente para trabajos eléctricos o cercanos a tableros.',
      'Escaleras extensibles: trabas de seguridad, cuerda de izaje y relación de apoyo 4:1 respetadas, sobrepasando 1 m el punto de desembarco.',
      'PTA (Tijera / Brazo): barandas perimetrales completas, puerta de acceso con cierre automático y puntos de anclaje certificados dentro de la cesta.',
      'PTA: controles de mando en cesta y en base operativos, botón de parada de emergencia y válvula de descenso manual de emergencia funcionales.',
      'PTA: neumáticos, cilindros hidráulicos y mangueras sin pérdidas de fluido; alarmas sonoras de traslación e inclinación operativas.',
      'Operador capacitado/habilitado, arnés de cuerpo entero con cabo corto de retención anclado al punto certificado de la cesta.',
      'Superficie de apoyo firme, nivelada y libre de pozos, desniveles o interferencias con líneas eléctricas aéreas.'
    ]
  },

  // ==========================================
  // VEHÍCULOS LIVIANOS, CAMIONETAS Y FLOTA EN RUTA
  // ==========================================
  {
    id: 'log_vehiculos_livianos',
    title: 'Vehículos Livianos, Camionetas y Flota en Ruta',
    industry: 'logistica',
    industryLabel: 'Logística & Flota',
    normative: 'Ley Nacional de Tránsito 24.449 - ISO 39001 (Seguridad Vial)',
    description: 'Control pre-viaje y mensual de camionetas, utilitarios y autos corporativos para prevención de siniestros viales in itinere y en misión.',
    frequency: 'Semanal',
    suggestedEpp: ['chaleco', 'calzado'],
    criticalItems: [0, 1, 3, 5],
    items: [
      'Neumáticos en buen estado con dibujo superior a 1,6 mm, presión correcta y rueda de auxilio inflada con crique y llave cruz.',
      'Sistema de frenos (servicio y estacionamiento) y dirección sin juegos excesivos, ruidos anormales ni testigos de falla en tablero.',
      'Luces reglamentarias completas operativas (bajas, altas, posición, freno, giro, balizas y marcha atrás).',
      'Cinturones de seguridad inerciales de 3 puntos y apoyacabezas operativos en todas las plazas ocupadas.',
      'Parabrisas sin rajaduras que impidan visibilidad, escobillas limpiaparabrisas operativas y espejos retrovisores intactos.',
      'Matafuego ABC de 1 kg (autos) o 2,5 kg (camionetas) con carga vigente, manómetro en verde y soporte fijo al alcance del conductor.',
      'Elementos obligatorios a bordo: balizas portátiles triangulares reflectivas (x2), chaleco reflectivo, botiquín y cuarta/eslinga de remolque.',
      'Documentación vigente: licencia de conducir habilitante, cédula, seguro obligatorio y VTV / RTO al día.',
      'Carga en caja de camioneta o furgón correctamente estibada, sujeta con fajas/redes y sin objetos sueltos en cabina.'
    ]
  },

  // ==========================================
  // CALDERAS Y APARATOS SOMETIDOS A PRESIÓN (ASP)
  // ==========================================
  {
    id: 'ind_calderas_asp',
    title: 'Calderas y Aparatos Sometidos a Presión (ASP)',
    industry: 'metalmecanica',
    industryLabel: 'Industria & Planta (Dec. 351/79)',
    normative: 'Decreto 351/79 Cap. 16 Arts. 138 a 144 - ASME Sec. I y VIII',
    description: 'Verificación de válvulas de seguridad, manómetros calibrados, controles de nivel, purgas y habilitación vigente de calderas y recipientes a presión.',
    frequency: 'Semanal',
    suggestedEpp: ['casco', 'calzado', 'auditiva', 'anteojos', 'guantes'],
    criticalItems: [0, 1, 2, 4, 6],
    items: [
      'Habilitación oficial del ASP/caldera y ensayos no destructivos (ultrasonido / prueba hidráulica) vigentes y documentados.',
      'Válvulas de seguridad calibradas, precintadas, sin bloqueos en la descarga y con escape conducido hacia zona segura.',
      'Manómetros calibrados con escala adecuada y línea roja demarcando claramente la presión máxima admisible de trabajo (PMAT).',
      'Indicadores de nivel de agua (en calderas) limpios, iluminados, con purga de verificación y corte automático por bajo nivel probado.',
      'Presostatos de operación y de corte por sobrepresión operativos y registrados en libro de novedades del foguista.',
      'Cañerías de vapor/fluido caliente con aislación térmica íntegra para evitar quemaduras por contacto y señalización de sentido de flujo.',
      'Operador / Foguista con carnet habilitante vigente y registro diario de parámetros (presión, purgas, tratamiento de agua).',
      'Sala de calderas ventilada, limpia, sin almacenamiento de materiales combustibles, con extintor y corte de combustible exterior.'
    ]
  },

  // ==========================================
  // BOTIQUINES Y ESTACIONES DE EMERGENCIA
  // ==========================================
  {
    id: 'ofic_botiquines_emergencia',
    title: 'Botiquines de Primeros Auxilios y Estaciones de Emergencia',
    industry: 'oficinas',
    industryLabel: 'Oficinas & Servicios',
    normative: 'Ley 19.587 - Decreto 351/79 - Primeros Auxilios Laborales',
    description: 'Control mensual de insumos reglamentarios, fechas de vencimiento, señalización y accesibilidad de botiquines, camillas y DEA.',
    frequency: 'Mensual',
    suggestedEpp: ['guantes'],
    criticalItems: [0, 2, 5],
    items: [
      'Botiquín ubicado en lugar visible, de libre acceso, señalizado con cruz verde ISO 7010 y protegido contra humedad y polvo.',
      'Listado de contenido pegado en la tapa interior junto con los teléfonos de emergencia (ART, 107, 100, 911) actualizados.',
      'Insumos básicos completos y sin vencer: gasas estériles, vendas tipo cambric, tela adhesiva hipoalergénica, apósitos y curitas.',
      'Antisépticos y soluciones vigentes: solución fisiológica estéril para lavado ocular/heridas, alcohol en gel y clorhexidina/yodopovidona.',
      'Elementos de bioseguridad y maniobra: guantes descartables de látex/nitrilo (varios pares), tijera punta roma y pinza.',
      'Ausencia estricta de medicamentos de venta libre o bajo receta (analgésicos, antibióticos) dentro del botiquín laboral.',
      'Si dispone de DEA (Desfibrilador Externo Automático): indicador de batería en verde y parches adultos/pediátricos con fecha vigente.',
      'Tabla rígida de inmovilización con correas, collar cervical y frazada térmica limpios y disponibles (si aplica al establecimiento).'
    ]
  },

  // ==========================================
  // DEPÓSITO DE RESIDUOS PELIGROSOS (LEY 24.051)
  // ==========================================
  {
    id: 'quim_residuos_peligrosos',
    title: 'Depósito de Residuos Peligrosos (Ley 24.051)',
    industry: 'quimica',
    industryLabel: 'Química & Residuos (SGA / Ley 24.051)',
    normative: 'Ley Nacional 24.051 - Decreto 831/93 - Res. SRT 801/15 (SGA)',
    description: 'Inspección de almacenamiento transitorio de residuos especiales/peligrosos, contención secundaria, compatibilidad, rotulado y documentación ambiental.',
    frequency: 'Semanal',
    suggestedEpp: ['guantes', 'anteojos', 'respiratoria', 'calzado'],
    criticalItems: [0, 1, 3, 5],
    items: [
      'Recinto exclusivo, techado, ventilado, con piso impermeable, acceso restringido bajo llave y cartelería de "Residuos Peligrosos".',
      'Bateas o zócalo de contención secundaria estanco capaz de contener el 110% del recipiente de mayor volumen (o 25% del total).',
      'Todos los tambores y envases cerrados herméticamente, sin abolladuras severas, filtraciones ni corrosión externa.',
      'Rotulado completo en cada envase: corriente de desecho (Y), pictogramas SGA, fecha de ingreso y nombre del residuo.',
      'Separación física por incompatibilidad química (inflamables separados de corrosivos/oxidantes) con pasillos de inspección libres.',
      'Extintor adecuado al tipo de carga de fuego (ABC / Espuma / CO2) y kit antiderrames completo en el acceso al depósito.',
      'Ducha de emergencia y lavaojos operativos a menos de 10 segundos de recorrido sin obstáculos.',
      'Registro de movimientos y manifiestos de transporte/disposición final con operadores habilitados actualizados y dentro del plazo legal.'
    ]
  }
];

