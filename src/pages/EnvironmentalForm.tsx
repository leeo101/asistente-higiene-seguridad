import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Save, Leaf, Shield, AlertTriangle, Clock, CheckCircle2, User, MapPin, Activity, Droplets, Wind, Thermometer, Sun, Eye, Printer, Share2, Pencil, FileText } from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { toast } from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { getLocalTodayIso } from '../utils/dateHelper';
import { evaluateEnvironmentalStatus } from '../utils/environmentalHelpers';
import ShareModal from '../components/ShareModal';
import EnvironmentalPdf from '../components/EnvironmentalPdf';
import PdfSignatures from '../components/PdfSignatures';
import { usePaywall } from '../hooks/usePaywall';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import {
  ModuleFormLayout,
  ModuleFormToolbar,
  ModuleFormSection,
  ModuleActionBar,
} from '../components/module';

const labelStyle: React.CSSProperties = {
  fontSize: '0.85rem',
  fontWeight: 700,
  color: 'var(--color-text-muted)',
  display: 'block'
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.8rem 1rem',
  background: 'var(--color-surface)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-lg)',
  color: 'var(--color-text)',
  fontSize: '0.95rem',
  transition: 'all 0.2s',
  outline: 'none',
  marginTop: '0.5rem',
  boxSizing: 'border-box' as any
};

const labelSubStyle: React.CSSProperties = { display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--color-text)', marginBottom: '0.4rem' };

const MONITORING_TYPES = [
{ id: 'air', name: 'Calidad de Aire', icon: '💨' },
{ id: 'water', name: 'Calidad de Agua', icon: '💧' },
{ id: 'noise', name: 'Ruido Ambiental', icon: '🔊' },
{ id: 'waste', name: 'Residuos', icon: '♻️' },
{ id: 'emissions', name: 'Emisiones', icon: '🏭' },
{ id: 'soil', name: 'Suelo', icon: '🌱' }];


export default function EnvironmentalForm(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobile, setIsMobile] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const { isPro } = usePaywall();

  useDocumentTitle(isEdit ? 'Editar Monitoreo Ambiental' : 'Nuevo Monitoreo Ambiental');
  const [measurement, setMeasurement] = useState<any>(() => ({
    stationName: activeCompany?.establishment || activeCompany?.name || '',
    monitoringType: 'air',
    location: activeCompany?.address || '',
    technician: '',
    date: getLocalTodayIso(),
    time: '',
    weather: 'clear',
    parameters: {
      temp: '',
      humidity: '',
      pressure: '',
      co2: '',
      pm25: '',
      ph: '',
      turbidity: '',
      bod: '',
      cod: '',
      leq: '',
      lmax: '',
      nox: '',
      sox: '',
      particulates: ''
    },
    instrument: {
      model: '',
      serial: '',
      lastCalibration: ''
    },
    regulatoryLimit: '', // VLE (Valor Límite de Exposición)
    observations: '',
    signature: '',
    operatorSignature: '',
    supervisorSignature: '',
    showSignatures: { operator: true, professional: true, supervisor: true }
  }));

  const [professional, setProfessional] = useState<any>({
    name: '',
    license: '',
    signature: null,
    stamp: null
  });

  const setShowSignatures = (updater: any) => {
    setMeasurement((prev: any) => {
      const updated = typeof updater === 'function' ? updater(prev.showSignatures) : updater;
      return { ...prev, showSignatures: updated };
    });
  };

  const showSignatures = measurement.showSignatures || { operator: true, professional: true, supervisor: true };

  useEffect(() => {
    window.scrollTo(0, 0);
    if (location.state?.editData) {
      const ed = location.state.editData;
      setMeasurement({
        ...ed,
        operatorSignature: ed.operatorSignature || '',
        supervisorSignature: ed.supervisorSignature || ed.signature || '',
        signature: ed.signature || ed.supervisorSignature || '',
        showSignatures: ed.showSignatures || { operator: true, professional: true, supervisor: true }
      });
      setIsEdit(true);
    }
  }, [location.state]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);

    const savedData = safeGetLocalStorage<any>('personalData', null);
    const savedSigData = safeGetLocalStorage<any>('signatureStampData', null);
    const legacySignature = localStorage.getItem('capturedSignature');

    let signature = legacySignature || null;
    let stamp = null;
    if (savedSigData && typeof savedSigData === 'object') {
      signature = savedSigData.signature || signature;
      stamp = savedSigData.stamp || null;
    }

    if (savedData && typeof savedData === 'object') {
      setProfessional({
        name: savedData.name || '',
        license: savedData.license || '',
        signature: signature,
        stamp: stamp
      });
    } else {
      setProfessional((prev: any) => ({ ...prev, signature, stamp }));
    }

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleSave = () => {
    if (!measurement.stationName || !measurement.location) {
      toast.error('Por favor complete los campos obligatorios (*)');
      return;
    }

    const saved = safeGetLocalStorage<any[]>('environmental_measurements_db', []);
    let updated;

    // Evaluar estado real sin contaminar con parámetros meteorológicos (presión/humedad/temp)
    const computedStatus = evaluateEnvironmentalStatus(
      measurement.parameters,
      measurement.regulatoryLimit,
      measurement.status || 'normal'
    );

    const companyMeta = {
      companyId: measurement.companyId || activeCompany?.id,
      companyName: measurement.companyName || activeCompany?.name || '',
    };

    const newMeasurement = {
      ...measurement,
      ...companyMeta,
      id: `ENV-${Date.now()}`,
      createdAt: new Date().toISOString(),
      status: computedStatus,
      professionalSignature: measurement.professionalSignature || professional.signature,
      professionalName: measurement.professionalName || professional.name,
      professionalLicense: measurement.professionalLicense || professional.license,
      professionalStamp: measurement.professionalStamp || professional.stamp
    };

    if (isEdit) {
      const entryToSave = {
        ...measurement,
        ...companyMeta,
        status: computedStatus,
        professionalSignature: measurement.professionalSignature || professional.signature,
        professionalName: measurement.professionalName || professional.name,
        professionalLicense: measurement.professionalLicense || professional.license,
        professionalStamp: measurement.professionalStamp || professional.stamp
      };
      updated = saved.map((m: any) => m.id === (measurement as any).id ? entryToSave : m);
      toast.success('Registro ambiental actualizado');
    } else {
      updated = [newMeasurement, ...saved];
      toast.success('Registro ambiental guardado');
    }

    localStorage.setItem('environmental_measurements_db', JSON.stringify(updated));
    syncCollection('environmental_measurements_db', updated);
    navigate('/environmental');
  };

  return (
        <ModuleFormLayout>
            <ModuleFormToolbar
          title={isEdit ? 'Editar Monitoreo Ambiental' : 'Nuevo Monitoreo Ambiental'}
          subtitle="Registro de Parámetros y Condiciones"
          icon={<Leaf />}
        />

            <ModuleFormSection title="Datos del Monitoreo" icon={<MapPin />}>
                <div className="p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
                    <div style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr' }} className="grid gap-4">
                        <div style={isMobile ? {} : { gridColumn: 'span 2' }}>
                            <label className="block mb-1.5 text-xs font-semibold text-[var(--color-text-muted)]">Estación / Punto de Muestreo *</label>
                            <input type="text" value={measurement.stationName} onChange={(e) => setMeasurement({ ...measurement, stationName: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="Ej: Estación Meteorológica E1" />
                        </div>
                        <div>
                            <label className="block mb-1.5 text-xs font-semibold text-[var(--color-text-muted)]">Tipo de Monitoreo</label>
                            <select value={measurement.monitoringType} onChange={(e) => setMeasurement({ ...measurement, monitoringType: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm focus:border-[#F59E0B] focus:outline-none transition-colors">
                                {MONITORING_TYPES.map((t) => <option key={t.id} value={t.id}>{t.icon} {t.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="block mb-1.5 text-xs font-semibold text-[var(--color-text-muted)]">Ubicación / Coordenadas *</label>
                            <input type="text" value={measurement.location} onChange={(e) => setMeasurement({ ...measurement, location: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="Ej: Planta Alta - Sector Chimeneas" />
                        </div>
                        <div>
                            <label className="block mb-1.5 text-xs font-semibold text-[var(--color-text-muted)]">Fecha de Medición</label>
                            <input type="date" value={measurement.date} onChange={(e) => setMeasurement({ ...measurement, date: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" />
                        </div>
                        <div>
                            <label className="block mb-1.5 text-xs font-semibold text-[var(--color-text-muted)]">Hora</label>
                            <input type="time" value={measurement.time} onChange={(e) => setMeasurement({ ...measurement, time: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" />
                        </div>
                        <div>
                            <label className="block mb-1.5 text-xs font-semibold text-[var(--color-text-muted)]">Técnico Responsable</label>
                            <input type="text" value={measurement.technician} onChange={(e) => setMeasurement({ ...measurement, technician: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="Nombre" />
                        </div>
                        <div>
                            <label className="block mb-1.5 text-xs font-semibold text-[var(--color-text-muted)]">Condiciones Climáticas</label>
                            <select value={measurement.weather} onChange={(e) => setMeasurement({ ...measurement, weather: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm focus:border-[#F59E0B] focus:outline-none transition-colors">
                                <option value="clear">☀️ Despejado</option>
                                <option value="cloudy">☁️ Nublado</option>
                                <option value="rainy">🌧️ Lluvia</option>
                                <option value="windy">💨 Viento fuerte</option>
                            </select>
                        </div>
                    </div>
                </div>
            </ModuleFormSection>

            <ModuleFormSection title="Parámetros Registrados" icon={<Activity />}>
                    <div className="p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
                        <div style={{ gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(3, 1fr)' }} className="grid gap-4">
                            <div style={isMobile ? { gridColumn: 'span 2' } : {}}>
                                <label style={labelSubStyle}>Temperatura (°C)</label>
                                <input type="number" step="0.1" value={measurement.parameters.temp} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, temp: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="0.0" />
                            </div>
                            <div>
                                <label style={labelSubStyle}>Humedad (%)</label>
                                <input type="number" step="1" value={measurement.parameters.humidity} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, humidity: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="0" />
                            </div>
                            <div>
                                <label style={labelSubStyle}>Presión (hPa)</label>
                                <input type="number" step="1" value={measurement.parameters.pressure} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, pressure: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="1013" />
                            </div>
                            {measurement.monitoringType === 'air' &&
              <>
                                    <div>
                                        <label style={labelSubStyle}>CO2 (ppm)</label>
                                        <input type="number" value={measurement.parameters.co2 || ''} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, co2: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="400" />
                                    </div>
                                    <div>
                                        <label style={labelSubStyle}>PM2.5 (µg/m³)</label>
                                        <input type="number" step="0.1" value={measurement.parameters.pm25 || ''} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, pm25: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="15" />
                                    </div>
                                </>
              }
                            {measurement.monitoringType === 'water' &&
              <>
                                    <div>
                                        <label style={labelSubStyle}>pH (6.5 - 8.5)</label>
                                        <input type="number" step="0.1" value={measurement.parameters.ph || ''} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, ph: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="7.2" />
                                    </div>
                                    <div>
                                        <label style={labelSubStyle}>Turbidez (NTU)</label>
                                        <input type="number" step="0.1" value={measurement.parameters.turbidity || ''} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, turbidity: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="2.0" />
                                    </div>
                                    <div>
                                        <label style={labelSubStyle}>DBO₅ (mg/L)</label>
                                        <input type="number" step="0.1" value={measurement.parameters.bod || ''} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, bod: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="25" />
                                    </div>
                                    <div>
                                        <label style={labelSubStyle}>DQO (mg/L)</label>
                                        <input type="number" step="0.1" value={measurement.parameters.cod || ''} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, cod: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="80" />
                                    </div>
                                </>
              }
                            {measurement.monitoringType === 'noise' &&
              <>
                                    <div>
                                        <label style={labelSubStyle}>Nivel Equivalente Leq (dB(A))</label>
                                        <input type="number" step="0.1" value={measurement.parameters.leq || ''} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, leq: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="58.5" />
                                    </div>
                                    <div>
                                        <label style={labelSubStyle}>Nivel Máximo Lmax (dB(A))</label>
                                        <input type="number" step="0.1" value={measurement.parameters.lmax || ''} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, lmax: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="72.0" />
                                    </div>
                                </>
              }
                            {measurement.monitoringType === 'emissions' &&
              <>
                                    <div>
                                        <label style={labelSubStyle}>NOx (mg/Nm³)</label>
                                        <input type="number" step="0.1" value={measurement.parameters.nox || ''} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, nox: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="120" />
                                    </div>
                                    <div>
                                        <label style={labelSubStyle}>SOx (mg/Nm³)</label>
                                        <input type="number" step="0.1" value={measurement.parameters.sox || ''} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, sox: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="90" />
                                    </div>
                                    <div>
                                        <label style={labelSubStyle}>Partículas Totales (mg/Nm³)</label>
                                        <input type="number" step="0.1" value={measurement.parameters.particulates || ''} onChange={(e) => setMeasurement({ ...measurement, parameters: { ...measurement.parameters, particulates: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="30" />
                                    </div>
                                </>
              }
                        </div>
                    </div>
            </ModuleFormSection>

            <ModuleFormSection title="Equipo de Medición (Res. 295/03)" icon={<Thermometer />}>
                    <div className="p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
                      <div style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr' }} className="grid gap-6">
                        <div className="grid grid-cols-1 gap-3.5">
                            <div>
                                <label className="block mb-1.5 text-xs font-semibold text-[var(--color-text-muted)]">Marca / Modelo del Instrumento</label>
                                <input type="text" value={measurement.instrument.model} onChange={(e) => setMeasurement({ ...measurement, instrument: { ...measurement.instrument, model: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="Ej: Anemómetro / Decibelímetro / Monitor Térmico" />
                            </div>
                            <div>
                                <label className="block mb-1.5 text-xs font-semibold text-[var(--color-text-muted)]">Número de Serie</label>
                                <input type="text" value={measurement.instrument.serial} onChange={(e) => setMeasurement({ ...measurement, instrument: { ...measurement.instrument, serial: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="S/N" />
                            </div>
                            <div>
                                <label className="block mb-1.5 text-xs font-semibold text-[var(--color-text-muted)]">Última Calibración</label>
                                <input type="date" value={measurement.instrument.lastCalibration} onChange={(e) => setMeasurement({ ...measurement, instrument: { ...measurement.instrument, lastCalibration: e.target.value } })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" />
                            </div>
                        </div>

                        <div>
                            <h3 className="m-0 mb-3 text-sm font-bold uppercase tracking-wider text-[#F59E0B]">Límites Normativos</h3>
                            <div className="flex flex-col gap-3.5">
                                <div>
                                    <label className="block mb-1.5 text-xs font-semibold text-[var(--color-text-muted)]">Valor Límite de Exposición (VLE)</label>
                                    <input type="text" value={measurement.regulatoryLimit} onChange={(e) => setMeasurement({ ...measurement, regulatoryLimit: e.target.value })} className="w-full px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-sm focus:border-[#F59E0B] focus:outline-none transition-colors" placeholder="Ej: 25 µg/m³ / 65 dB(A)" />
                                </div>
                                <div className="bg-[var(--color-background)] p-3.5 rounded-md border border-[var(--color-border)]">
                                    <p className="m-0 text-xs text-[var(--color-text-muted)] leading-relaxed">
                                        Referencia: Res. SRT 295/03 y Norma ISO 14001:2015. Compará el valor medido contra el límite máximo permitido para el tipo de estación.
                                    </p>
                                </div>
                            </div>
                        </div>
                      </div>
                    </div>
            </ModuleFormSection>

            <ModuleFormSection title="Observaciones y Conclusiones del Monitoreo" icon={<FileText />}>
                    <div className="mt-[1rem]">
                        <textarea
              value={measurement.observations}
              onChange={(e) => setMeasurement({ ...measurement, observations: e.target.value })}
              style={{ ...inputStyle }}
              placeholder="Describa el estado de las instalaciones, fuentes emisoras detectadas y si se cumple con el VLE..." className="min-h-[100px] pt-[0.75rem]" />
            
                    </div>
            </ModuleFormSection>

            <ModuleFormSection title="Firmas y Aprobaciones del Monitoreo" icon={<Pencil />}>
                    <div className="card animate-fade-in bg-[rgba(var(--color-surface-rgb),_0.3)] border-[1px_solid_var(--glass-border)] rounded-[var(--radius-xl)] p-[2.5rem] shadow-sm">

                        {/* Custom visual switches */}
                        <div className="no-print mb-8 p-6 bg-[rgba(30,_41,_59,_0.2)] border-[1px_solid_var(--glass-border)] rounded-[var(--radius-xl)] w-[100%] flex flex-col gap-[1.25rem] justify-center items-center">
                            <div className="text-[var(--color-text)] font-[800] text-[0.85rem] uppercase tracking-wider">INCLUIR FIRMAS EN EL DOCUMENTO:</div>
                            <div className="flex gap-[1rem] flex-wrap justify-center">
                                {[
                { id: 'operator', label: 'Técnico de Campo' },
                { id: 'professional', label: 'Profesional' },
                { id: 'supervisor', label: 'Responsable / Auditor' }].
                map((sig) => {
                  const isChecked = showSignatures[sig.id as keyof typeof showSignatures];
                  return (
                    <label
                      key={sig.id}
                      className="flex items-center gap-2 cursor-pointer select-none p-[0.55rem_1.1rem] rounded-[var(--radius-full)] font-[750] text-[0.8rem] transition-[all_0.2s_ease]"
                      style={{


                        border: isChecked ? '1px solid var(--color-primary)' : '1px solid var(--color-border)',
                        background: isChecked ? 'rgba(var(--color-primary-rgb), 0.15)' : 'transparent',
                        color: isChecked ? 'var(--color-primary)' : 'var(--color-text-light)',



                        boxShadow: isChecked ? '0 0 10px rgba(var(--color-primary-rgb), 0.15)' : 'none'
                      }}>
                      
                                            <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => setShowSignatures((s: any) => ({ ...s, [sig.id]: e.target.checked }))} className="sr-only" />

                      
                                            <div style={{



                        border: isChecked ? '2px solid var(--color-primary)' : '2px solid var(--color-text-light)',
                        background: isChecked ? 'var(--color-primary)' : 'transparent'




                      }} className="w-[16px] h-[16px] rounded-[4px] flex items-center justify-center transition-[all_0.2s_ease]">
                                                {isChecked && <CheckCircle2 size={12} color="white" />}
                                            </div>
                                            {sig.label}
                                        </label>);

                })}
                            </div>
                        </div>

                        {/* On-Sheet Visual Preview of PDF signature blocks */}
                        <div className="mb-[2.5rem]">
                            <PdfSignatures
                data={{
                  ...measurement,
                  professionalSignature: professional.signature,
                  professionalName: professional.name,
                  professionalLicense: professional.license,
                  professionalStamp: professional.stamp
                }}
                box1={showSignatures.operator ? {
                  title: 'TÉCNICO DE CAMPO',
                  subtitle: 'Firma y Aclaración',
                  signatureUrl: measurement.operatorSignature || null,
                  isProfessional: false
                } : null}
                box2={showSignatures.professional ? {
                  title: 'ESPECIALISTA H&S',
                  subtitle: (professional.name || 'Profesional').toUpperCase(),
                  signatureUrl: measurement.professionalSignature || professional.signature || null,
                  stampUrl: measurement.professionalStamp || professional.stamp || null,
                  isProfessional: true,
                  license: professional.license
                } : null}
                box3={showSignatures.supervisor ? {
                  title: 'RESPONSABLE AMBIENTAL',
                  subtitle: 'Aprobación / Autoridad',
                  signatureUrl: measurement.supervisorSignature || measurement.signature || null,
                  isProfessional: false
                } : null} />
              
            <PdfBrandingFooter />
                        </div>

                        {/* Interactive Signature Drawing Pads */}
                        <div className="no-print mt-8 pt-8 border-t border-[var(--color-border)] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {showSignatures.operator &&
              <div className="p-6 bg-slate-50/5 dark:bg-slate-900/10 border border-[var(--color-border)] rounded-2xl shadow-sm hover:shadow-md transition-all duration-300">
                                    <SignatureCanvas
                  onSave={(sig) => setMeasurement((prev: any) => ({ ...prev, operatorSignature: sig || '' }))}
                  initialImage={measurement.operatorSignature}
                  title="Firma de Técnico de Campo" />
                
                                </div>
              }
                            
                            {showSignatures.professional &&
              <div className="p-6 bg-slate-50/5 dark:bg-slate-900/10 border border-[var(--color-border)] rounded-2xl shadow-sm hover:shadow-md transition-all duration-300">
                                    <SignatureCanvas
                  onSave={(sig) => setMeasurement((prev: any) => ({ ...prev, professionalSignature: sig || '' }))}
                  initialImage={measurement.professionalSignature || professional.signature}
                  title="Firma del Profesional" />
                
                                </div>
              }

                            {showSignatures.supervisor &&
              <div className="p-6 bg-slate-50/5 dark:bg-slate-900/10 border border-[var(--color-border)] rounded-2xl shadow-sm hover:shadow-md transition-all duration-300">
                                    <SignatureCanvas
                  onSave={(sig) => setMeasurement((prev: any) => ({ ...prev, supervisorSignature: sig || '', signature: sig || '' }))}
                  initialImage={measurement.supervisorSignature || measurement.signature}
                  title="Firma de Responsable / Auditor" />
                
                                </div>
              }
                        </div>
                    </div>
            </ModuleFormSection>

            <ModuleActionBar
              actions={[
                { id: 'save', label: 'GUARDAR REGISTRO', icon: <Save />, variant: 'primary', onClick: () => requirePro(handleSave) },
                { id: 'share', label: 'COMPARTIR', icon: <Share2 />, variant: 'secondary', onClick: () => requirePro(() => setShowShareModal(true)) },
                { id: 'print', label: 'IMPRIMIR PDF', icon: <Printer />, variant: 'secondary', onClick: () => requirePro(() => setShowShareModal(true)) }
              ]}
            />

            <ShareModal
        isOpen={showShareModal}
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        elementIdToPrint="pdf-content"
        title="Monitoreo Ambiental"
        text={`Monitoreo Ambiental: ${measurement.stationName}`}
        rawMessage={`Monitoreo Ambiental: ${measurement.stationName}`}
        fileName={`Ambiente_${measurement.stationName || 'Sin_Nombre'}.pdf`} />
      

            <div className="ats-pdf-offscreen" id="pdf-content">
                <EnvironmentalPdf data={{ ...measurement, id: (measurement as any).id || Date.now().toString(), createdAt: (measurement as any).createdAt || new Date().toISOString() }} />
            </div>
        </ModuleFormLayout>);

}