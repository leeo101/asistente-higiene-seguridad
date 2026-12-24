import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Recycle, Save, Truck
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { getWasteLocalTodayIso, normalizeHazardCode } from '../utils/hazardousWasteHelpers';
import ModuleHeader from '../components/ModuleHeader';
import AnimatedPage from '../components/AnimatedPage';
import {
  HazardousWasteRecord, HAZARDOUS_Y_STREAMS, HAZARD_H_CODES
} from '../data/hazardousWasteData';
import toast from 'react-hot-toast';

export default function HazardousWasteForm(): React.ReactElement | null {
  const navigate = useNavigate();
  const location = useLocation();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const editData = (location.state as { editData?: HazardousWasteRecord } | null)?.editData;
  const isEdit = Boolean(editData?.id);
  useDocumentTitle(isEdit ? 'Editar Partida de Residuo Peligroso' : 'Registrar Residuo Peligroso');

  const [entryDate, setEntryDate] = useState(editData?.entryDate || getWasteLocalTodayIso());
  const [currentY, setCurrentY] = useState(editData?.currentY || 'Y8');
  const [hazardR, setHazardR] = useState(normalizeHazardCode(editData?.hazardR || 'H3'));
  const [description, setDescription] = useState(editData?.description || '');
  const [quantityKg, setQuantityKg] = useState<number>(editData?.quantityKg ?? 200);
  const [containerType, setContainerType] = useState<any>(editData?.containerType || 'drum_200l');
  const [containerQuantity, setContainerQuantity] = useState<number>(editData?.containerQuantity ?? 1);
  const [physicalState, setPhysicalState] = useState<any>(editData?.physicalState || 'liquido');
  const [generatorArea, setGeneratorArea] = useState(editData?.generatorArea || '');
  const [storageLocation, setStorageLocation] = useState(editData?.storageLocation || 'Depósito Transitorio de Residuos');
  const [status, setStatus] = useState<any>(editData?.status || 'stored');

  // Despacho / Manifiesto
  const [manifestNumber, setManifestNumber] = useState(editData?.manifestNumber || '');
  const [transportDate, setTransportDate] = useState(editData?.transportDate || '');
  const [transporterName, setTransporterName] = useState(editData?.transporterName || '');
  const [transporterCuit, setTransporterCuit] = useState(editData?.transporterCuit || '');
  const [transporterRegistryNumber, setTransporterRegistryNumber] = useState(editData?.transporterRegistryNumber || '');
  const [vehiclePlate, setVehiclePlate] = useState(editData?.vehiclePlate || '');

  // Disposición Final
  const [disposalCertificateNumber, setDisposalCertificateNumber] = useState(editData?.disposalCertificateNumber || '');
  const [disposalFacilityName, setDisposalFacilityName] = useState(editData?.disposalFacilityName || '');
  const [disposalMethod, setDisposalMethod] = useState<any>(editData?.disposalMethod || 'reciclado_regeneracion');
  const [disposalDate, setDisposalDate] = useState(editData?.disposalDate || '');
  const [notes, setNotes] = useState(editData?.notes || '');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    if (!description.trim() || !generatorArea.trim()) {
      toast.error('Completa la descripción del residuo y el sector generador.');
      return;
    }

    const recordToSave: HazardousWasteRecord = {
      id: isEdit && editData ? editData.id : `hw_${Date.now()}`,
      companyId: editData?.companyId || activeCompany?.id,
      entryDate,
      currentY,
      hazardR: normalizeHazardCode(hazardR),
      description: description.trim(),
      quantityKg,
      containerType,
      containerQuantity,
      physicalState,
      generatorArea: generatorArea.trim(),
      storageLocation: storageLocation.trim(),
      status,
      manifestNumber: manifestNumber.trim() || undefined,
      transportDate: transportDate || undefined,
      transporterName: transporterName.trim() || undefined,
      transporterCuit: transporterCuit.trim() || undefined,
      transporterRegistryNumber: transporterRegistryNumber.trim() || undefined,
      vehiclePlate: vehiclePlate.trim() || undefined,
      disposalCertificateNumber: disposalCertificateNumber.trim() || undefined,
      disposalFacilityName: disposalFacilityName.trim() || undefined,
      disposalMethod: status === 'disposed' ? disposalMethod : undefined,
      disposalDate: disposalDate || undefined,
      notes: notes.trim() || undefined,
      createdAt: isEdit && editData ? editData.createdAt : new Date().toISOString()
    };

    const list = safeGetLocalStorage<HazardousWasteRecord[]>('hazardous_waste_db', []);
    const updated = isEdit
      ? list.map(r => (r.id === recordToSave.id ? recordToSave : r))
      : [recordToSave, ...list];

    localStorage.setItem('hazardous_waste_db', JSON.stringify(updated));
    syncCollection('hazardous_waste_db', updated);

    toast.success(isEdit ? 'Partida de residuo peligroso actualizada' : 'Partida de residuo peligroso registrada con éxito');
    navigate('/hazardous-waste');
  };

  const inputCls =
    'w-full text-xs px-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B] transition-colors';

  return (
    <AnimatedPage>
      <div className="container max-w-4xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        <ModuleHeader
          title={isEdit ? 'Editar Partida de Residuo Peligroso' : 'Registrar Residuo Peligroso / Especial'}
          subtitle="Asignación de corriente Y (Anexo I Ley 24.051), control de acopio transitorio y trazabilidad de Manifiesto."
          onBack={() => navigate('/hazardous-waste')}
        />

        <form onSubmit={handleSave} className="space-y-5">
          {/* Bloque 1: Identificación y Corriente Y */}
          <div className="bg-[var(--color-surface)] rounded-lg p-5 sm:p-6 border border-[var(--color-border)] space-y-4">
            <h2 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2 uppercase tracking-wide border-b border-[var(--color-border)] pb-3">
              <Recycle className="text-[#F59E0B]" size={18} />
              1. Identificación del Residuo y Corriente Normativa
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Fecha de Generación *
                </label>
                <input
                  type="date"
                  value={entryDate}
                  onChange={e => setEntryDate(e.target.value)}
                  className={`${inputCls} font-mono`}
                  required
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Corriente de Desecho Sometida a Control (Anexo I Ley 24.051) *
                </label>
                <select
                  value={currentY}
                  onChange={e => setCurrentY(e.target.value)}
                  className={inputCls}
                >
                  {HAZARDOUS_Y_STREAMS.map(y => (
                    <option key={y.code} value={y.code}>{y.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Característica de Peligrosidad (Código H)
                </label>
                <select
                  value={hazardR}
                  onChange={e => setHazardR(e.target.value)}
                  className={inputCls}
                >
                  {HAZARD_H_CODES.map(r => (
                    <option key={r.code} value={r.code}>{r.label}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Descripción Comercial / Composición del Desecho *
                </label>
                <input
                  type="text"
                  placeholder="Ej. Aceite usado de cárter de autoelevadores y prensas"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Cantidad Estimada (kg) *
                </label>
                <input
                  type="number"
                  value={quantityKg}
                  onChange={e => setQuantityKg(Number(e.target.value))}
                  className={`${inputCls} font-mono`}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Tipo de Contenedor
                </label>
                <select
                  value={containerType}
                  onChange={e => setContainerType(e.target.value)}
                  className={inputCls}
                >
                  <option value="drum_200l">Tambor metálico / plástico 200 Litros</option>
                  <option value="ibc_1000l">Contenedor IBC 1.000 Litros</option>
                  <option value="bag_bigbag">Bolsón Big Bag (Sólidos)</option>
                  <option value="bin_container">Batea / Volquete contenedor</option>
                  <option value="other">Bidones o cajas menores</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Cantidad de Contenedores
                </label>
                <input
                  type="number"
                  value={containerQuantity}
                  onChange={e => setContainerQuantity(Number(e.target.value))}
                  className={`${inputCls} font-mono`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Estado Físico
                </label>
                <select
                  value={physicalState}
                  onChange={e => setPhysicalState(e.target.value)}
                  className={inputCls}
                >
                  <option value="liquido">Líquido</option>
                  <option value="solido">Sólido</option>
                  <option value="semisolido">Semisólido / Lodo</option>
                  <option value="gaseoso">Gaseoso / Aerosol</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Sector Generador *
                </label>
                <input
                  type="text"
                  placeholder="Ej. Mantenimiento, Línea de Pintura"
                  value={generatorArea}
                  onChange={e => setGeneratorArea(e.target.value)}
                  className={inputCls}
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Lugar de Acopio Transitorio
                </label>
                <input
                  type="text"
                  value={storageLocation}
                  onChange={e => setStorageLocation(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* Bloque 2: Estado del Residuo y Despacho */}
          <div className="bg-[var(--color-surface)] rounded-lg p-5 sm:p-6 border border-[var(--color-border)] space-y-4">
            <h2 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2 uppercase tracking-wide border-b border-[var(--color-border)] pb-3">
              <Truck className="text-[#F59E0B]" size={18} />
              2. Estado del Residuo y Trazabilidad de Manifiesto
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-2">
                  Condición Actual de la Partida
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { id: 'stored', label: 'En Acopio Transitorio' },
                    { id: 'in_transit', label: 'Despachado (En Tránsito)' },
                    { id: 'disposed', label: 'Tratado y Dispuesto' }
                  ].map(opt => {
                    const active = status === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center gap-2.5 p-3 rounded-lg border cursor-pointer text-xs transition-colors ${
                          active
                            ? 'border-[#F59E0B] bg-[#F59E0B]/10 text-[var(--color-text)] font-bold'
                            : 'border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)] hover:border-[var(--color-text-muted)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="status"
                          checked={active}
                          onChange={() => setStatus(opt.id)}
                          className="accent-[#F59E0B]"
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {status !== 'stored' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      N° de Manifiesto Oficial
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. MAN-2026-98124"
                      value={manifestNumber}
                      onChange={e => setManifestNumber(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      Fecha de Retiro / Transporte
                    </label>
                    <input
                      type="date"
                      value={transportDate}
                      onChange={e => setTransportDate(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      Empresa Transportista Habilitada
                    </label>
                    <input
                      type="text"
                      placeholder="Razón Social del Transportista"
                      value={transporterName}
                      onChange={e => setTransporterName(e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      CUIT del Transportista
                    </label>
                    <input
                      type="text"
                      placeholder="XX-XXXXXXXX-X"
                      value={transporterCuit}
                      onChange={e => setTransporterCuit(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      N° Registro / Habilitación Transportista
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. REG-OPDS-4821"
                      value={transporterRegistryNumber}
                      onChange={e => setTransporterRegistryNumber(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      Patente / Dominio del Vehículo
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. AB 123 CD"
                      value={vehiclePlate}
                      onChange={e => setVehiclePlate(e.target.value)}
                      className={`${inputCls} font-mono uppercase`}
                    />
                  </div>
                </>
              )}

              {status === 'disposed' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      N° Certificado de Disposición Final
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. CERT-DISP-4512"
                      value={disposalCertificateNumber}
                      onChange={e => setDisposalCertificateNumber(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      Fecha de Disposición Final
                    </label>
                    <input
                      type="date"
                      value={disposalDate}
                      onChange={e => setDisposalDate(e.target.value)}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      Planta de Tratamiento / Operador
                    </label>
                    <input
                      type="text"
                      placeholder="Nombre del Operador Autorizado"
                      value={disposalFacilityName}
                      onChange={e => setDisposalFacilityName(e.target.value)}
                      className={inputCls}
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                      Método de Eliminación / Tratamiento
                    </label>
                    <select
                      value={disposalMethod}
                      onChange={e => setDisposalMethod(e.target.value)}
                      className={inputCls}
                    >
                      <option value="reciclado_regeneracion">Reciclado / Regeneración de Aceites</option>
                      <option value="incineracion">Incineración Térmica Controlada</option>
                      <option value="tratamiento_fisicoquimico">Tratamiento Físico-Químico</option>
                      <option value="confinamiento_celda">Confinamiento en Celda de Seguridad</option>
                    </select>
                  </div>
                </>
              )}

              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Observaciones Técnicas (Opcional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Condiciones de estiba, rotulado SGA, contención antiderrame o notas de inspección..."
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => navigate('/hazardous-waste')}
              className="px-4 py-2 text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-text-muted)] text-[var(--color-text)] rounded-lg transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] rounded-lg transition-colors"
            >
              <Save size={15} /> {isEdit ? 'Guardar Cambios' : 'Guardar Registro en Libro Oficial'}
            </button>
          </div>
        </form>
      </div>
    </AnimatedPage>
  );
}
