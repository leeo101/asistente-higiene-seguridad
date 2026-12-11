import { describe, it, expect } from 'vitest';
import { evaluateContractorStatus } from '../contractorCompliance';
import {
  evaluateMatrixDocStatus,
  evaluateWorkerAccess,
  filterContractorsByClient,
  buildContractorsCapaPayload,
} from '../contractorMatrixHelpers';

describe('contractorCompliance & contractorMatrixHelpers', () => {
  const ref = new Date(2026, 4, 15, 12, 0, 0); // 2026-05-15

  it('blocks contractor when ART clause is missing (fixing includes("ART") bug)', () => {
    const res = evaluateContractorStatus({
      contractorName: 'Obras Sur',
      cuit: '30-70000000-1',
      hasF931: true,
      f931ExpirationDate: '2026-12-31',
      hasARTClause: false,
      artExpirationDate: '',
      hasLifeInsurance: true,
      lifeInsuranceExpirationDate: '2026-12-31',
      hasPPEDeliveryRecord: true,
    });
    expect(res.status).toBe('Bloqueado (Rojo)');
    expect(res.canEnterSite).toBe(false);
    expect(res.missingDocs).toContain('Cláusula de No Repetición ART');
  });

  it('evaluates matrix document dates safely without timezone drift', () => {
    expect(evaluateMatrixDocStatus('2026-05-14', ref).status).toBe('expired');
    expect(evaluateMatrixDocStatus('2026-05-20', ref).status).toBe('expiring');
    expect(evaluateMatrixDocStatus('2026-06-15', ref).status).toBe('valid');
    expect(evaluateMatrixDocStatus('', ref).status).toBe('missing');
  });

  it('blocks worker access when company F.931 is expired or missing', () => {
    const validCompany = {
      cuitDocDate: '2027-01-01',
      artDocDate: '2027-01-01',
      seguroVidaDate: '2027-01-01',
      programaSeguridadDate: '2027-01-01',
      f931Date: '2026-04-30', // expired
    };
    const validWorker = {
      altaAfipDate: '2027-01-01',
      aptoMedicoDate: '2027-01-01',
      entregaEppDate: '2027-01-01',
      induccionDate: '2027-01-01',
    };
    expect(evaluateWorkerAccess(validWorker, validCompany, ref).access).toBe('blocked');
    expect(evaluateWorkerAccess(validWorker, { ...validCompany, f931Date: '2027-01-01' }, ref).access).toBe('apto');
  });

  it('filters contractors by active client company and builds high-priority CAPA payload', () => {
    const list = [
      { id: 'c1', clientCompanyId: 'cli-1', clientCompanyName: 'Planta Norte' },
      { id: 'c2', clientCompanyId: 'cli-2', clientCompanyName: 'Planta Sur' },
    ];
    expect(filterContractorsByClient(list, { id: 'cli-1', name: 'Planta Norte' })).toHaveLength(1);

    const capa = buildContractorsCapaPayload(
      [{ id: 'w1', workerName: 'Juan Gómez', contractorName: 'Norte SA' }],
      'Planta Norte',
      ref
    );
    expect(capa.priority).toBe('alta');
    expect(capa.description).toContain('Juan Gómez (Norte SA)');
  });
});
