export function filterLotoByCompany(
  records: any[],
  activeCompany?: { id?: string; name?: string } | null
): any[] {
  const list = Array.isArray(records) ? records : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();
  return list.filter((p) => {
    if (!p) return false;
    if (targetId && p.companyId) return String(p.companyId) === targetId;
    const comp = String(p.companyName || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName));
  });
}

export function summarizeLotoProcedures(procedures: any[], activeLOTOs: any[]) {
  const list = Array.isArray(procedures) ? procedures : [];
  const activeList = Array.isArray(activeLOTOs) ? activeLOTOs : [];

  const total = list.length;
  const active = activeList.length;
  const pending = list.filter((p) => p?.status === 'pending').length;
  const completed = list.filter((p) => p?.status === 'completed').length;

  const energyTypes: Record<string, number> = {};
  list.forEach((p) => {
    (p?.energyTypes || []).forEach((type: string) => {
      energyTypes[type] = (energyTypes[type] || 0) + 1;
    });
  });

  return { total, active, pending, completed, energyTypes };
}

export function countGoldenRulesCompleted(procedure: any): number {
  const gr = procedure?.fiveGoldenRulesElectrical;
  if (!gr) return 0;
  return [
    gr.corteEfectivo,
    gr.bloqueoEnclavamiento,
    gr.verificacionAusencia,
    gr.puestaATierraCorto,
    gr.senalizacionZona,
  ].filter(Boolean).length;
}

export function buildLotoCapaPayload(
  procedure: any,
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const hasElectrical =
    (procedure?.energyTypes || []).includes('electrical') || Boolean(procedure?.hasElectricalRisk);
  const grCount = countGoldenRulesCompleted(procedure);
  const zeroVerified = Boolean(procedure?.zeroEnergyVerification?.tested);
  const isCritical = !zeroVerified || (hasElectrical && grCount < 5);

  const due = new Date(referenceDate.getTime() + (isCritical ? 3 : 10) * 24 * 60 * 60 * 1000);
  const issues: string[] = [];
  if (!zeroVerified) issues.push('verificación de Energía Cero (Try-Out) pendiente');
  if (hasElectrical && grCount < 5) issues.push(`5 Reglas de Oro eléctricas incompletas (${grCount}/5)`);

  return {
    id: `capa-loto-${Date.now()}`,
    title: `Acción LOTO — ${procedure?.equipmentName || 'Equipo'}`,
    description: `Procedimiento LOTO (Dec. 351/79 Cap. 14/15 & OSHA 1910.147) para "${procedure?.equipmentName || 'Equipo'}" (${procedure?.location || 'Planta'}).${
      issues.length > 0 ? ` Desvíos detectados: ${issues.join('; ')}.` : ' Seguimiento de consignación y verificación periódica.'
    }`,
    origin: 'Procedimientos LOTO (OSHA 1910.147)',
    sourceModule: 'loto',
    sourceId: String(procedure?.id || ''),
    companyName: companyName || procedure?.companyName || '',
    sector: procedure?.location || procedure?.sector || 'Planta / Mantenimiento',
    priority: isCritical ? 'alta' : 'media',
    severity: isCritical ? 'critica' : 'media',
    status: 'abierta',
    responsible: procedure?.supervisor || procedure?.professionalName || 'Supervisor LOTO / Higiene y Seguridad',
    createdAt: referenceDate.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}

function escapeCell(val: unknown): string {
  return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

export function formatLotoCsv(procedures: any[]): string {
  const headers = [
    'ID_Registro',
    'Fecha_Registro',
    'Razon_Social',
    'CUIT_Patronal',
    'Equipo_Maquina',
    'Tag_Equipo',
    'Ubicacion_Planta',
    'Tipo_Bloqueo',
    'Energias_Peligrosas',
    'Reglas_Oro_Cumplidas',
    'Energia_Cero_Verificada',
    'Metodo_Verificacion',
    'Supervisor_LOTO',
    'Estado',
  ];

  const rows = (Array.isArray(procedures) ? procedures : []).map((p) => {
    const dateStr = p.createdAt ? new Date(p.createdAt).toLocaleDateString('es-AR') : '';
    const energias = (p.energyTypes || []).join('; ');
    const grCount = p.fiveGoldenRulesElectrical ? `${countGoldenRulesCompleted(p)}/5` : 'N/A';
    const zeroOk = p.zeroEnergyVerification?.tested ? 'SI' : 'NO';
    const zeroMethod = p.zeroEnergyVerification?.method || '';

    return [
      escapeCell(p.id || ''),
      escapeCell(dateStr),
      escapeCell(p.companyName || ''),
      escapeCell(p.cuit || ''),
      escapeCell(p.equipmentName || ''),
      escapeCell(p.equipmentTag || ''),
      escapeCell(p.location || ''),
      escapeCell(p.lockoutType === 'group' ? 'Grupal' : 'Individual'),
      escapeCell(energias),
      escapeCell(grCount),
      escapeCell(zeroOk),
      escapeCell(zeroMethod),
      escapeCell(p.supervisor || ''),
      escapeCell(p.status || 'pending'),
    ].join(';');
  });

  return '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
}
