import React, { useState, useEffect } from 'react';
import { safeJsonParse } from '../utils/storageHelper';
import { 
  Search, UserCircle, Activity, ShieldCheck, FileText, AlertCircle, Award, 
  CheckCircle2, XCircle, Printer, Share2, HardHat, RefreshCw, FileCheck, Building2, Briefcase, QrCode
} from 'lucide-react';
import { useParams, useNavigate } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db, auth } from '../firebase';
import AnimatedPage from '../components/AnimatedPage';
import QRModal from '../components/QRModal';
import toast from 'react-hot-toast';

export default function WorkerPortal() {
  const { dni: urlDni } = useParams();
  const navigate = useNavigate();
  const [dniInput, setDniInput] = useState(urlDni || '');
  const [searchedDni, setSearchedDni] = useState(urlDni || '');
  const [loading, setLoading] = useState(false);
  const [workerData, setWorkerData] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'medical' | 'trainings' | 'ppe' | 'docs'>('medical');
  const [showQrModal, setShowQrModal] = useState(false);

  useEffect(() => {
    if (searchedDni) {
      fetchWorkerData(searchedDni);
    }
  }, [searchedDni]);

  const fetchWorkerData = async (dniToSearch: string) => {
    const cleanDni = dniToSearch.trim().replace(/\./g, '');
    if (!cleanDni) return;

    setLoading(true);
    try {
      // 1. Get Medical Aptitudes from localStorage
      const medDataStr = localStorage.getItem('ehs_medical_db');
      const medData = medDataStr ? JSON.parse(medDataStr) : [];
      const workerAptitudes = medData.filter((m: any) => m.dni && m.dni.replace(/\./g, '') === cleanDni);

      // 2. Get Trainings from localStorage
      const trainDataStr = localStorage.getItem('training_history');
      const trainData = trainDataStr ? JSON.parse(trainDataStr) : [];
      const workerTrainings: any[] = [];
      trainData.forEach((t: any) => {
        if (t.attendees && Array.isArray(t.attendees)) {
          t.attendees.forEach((att: any) => {
            const attDni = (typeof att === 'object' ? att.dni : att)?.toString().replace(/\./g, '');
            if (attDni && attDni.includes(cleanDni)) {
              workerTrainings.push({
                ...t,
                attendeeData: typeof att === 'object' ? att : { name: att }
              });
            }
          });
        }
      });

      // 3. Get PPE Deliveries from localStorage
      const ppeDataStr = localStorage.getItem('ppe_deliveries_db');
      const ppeData = safeJsonParse<any[]>(ppeDataStr, []);
      const workerPpe = ppeData.filter((p: any) => p.dni && p.dni.replace(/\./g, '') === cleanDni);

      // 4. Get Legajo Info from localStorage & Firestore
      let legajoInfo: any = null;
      const legajosCacheStr = localStorage.getItem('legajos_cache');
      if (legajosCacheStr) {
        try {
          const legajos = JSON.parse(legajosCacheStr);
          legajoInfo = legajos.find((l: any) => l.dni && l.dni.replace(/\./g, '') === cleanDni);
        } catch (e) {
          console.error("Error reading legajos cache", e);
        }
      }

      // Try Firestore query if logged in and missing legajo
      if (!legajoInfo && auth.currentUser) {
        try {
          const legajosRef = collection(db, 'users', auth.currentUser.uid, 'legajos');
          const q = query(legajosRef, where('dni', '==', cleanDni));
          const snapshot = await getDocs(q);
          if (!snapshot.empty) {
            legajoInfo = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
          }
        } catch (e) {
          console.warn("Firestore legajo query skipped:", e);
        }
      }

      // Determine Worker Name & Details
      const name = legajoInfo?.name || 
        (workerAptitudes.length > 0 ? workerAptitudes[0].workerName : null) || 
        (workerTrainings.length > 0 ? workerTrainings[0].attendeeData?.name : null) || 
        'Trabajador Registrado';

      const jobTitle = legajoInfo?.jobTitle || legajoInfo?.puesto || workerAptitudes[0]?.jobTitle || 'Operario / Especialista';
      const company = legajoInfo?.company || legajoInfo?.empresa || 'Empresa General';
      const fileNumber = legajoInfo?.fileNumber || legajoInfo?.legajo || `LEG-${cleanDni.slice(-4)}`;

      // Status check
      const hasValidMedical = workerAptitudes.some((a: any) => 
        (a.result === 'apto' || a.result === 'preexistencias') && 
        new Date(a.expirationDate) > new Date()
      );

      const hasPreexistencias = workerAptitudes.some((a: any) => a.result === 'preexistencias');

      let status = 'HABILITADO';
      if (workerAptitudes.length === 0 && workerTrainings.length === 0 && !legajoInfo) {
        setWorkerData(null);
      } else if (!hasValidMedical && workerAptitudes.length > 0) {
        status = 'NO HABILITADO';
      } else if (hasPreexistencias) {
        status = 'HABILITADO CON RESTRICCIÓN';
      }

      setWorkerData({
        name,
        dni: cleanDni,
        jobTitle,
        company,
        fileNumber,
        photo: legajoInfo?.photo || null,
        emergencyContact: legajoInfo?.emergencyContact || legajoInfo?.telefono || 'No especificado',
        bloodType: legajoInfo?.bloodType || 'A+',
        status,
        aptitudes: workerAptitudes,
        trainings: workerTrainings,
        ppe: workerPpe,
        legajo: legajoInfo
      });
    } catch (err) {
      console.error("Error fetching worker data:", err);
      toast.error("Error al cargar los datos del trabajador");
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (dniInput.trim()) {
      navigate(`/worker-portal/${dniInput.trim()}`);
      setSearchedDni(dniInput.trim());
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: `Ficha de Habilitación - ${workerData?.name}`,
        text: `Consultá el estado de habilitación laboral de ${workerData?.name} (DNI: ${workerData?.dni})`,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast.success("Enlace copiado al portapapeles");
    }
  };

  return (
    <AnimatedPage>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 pt-28 sm:pt-32 pb-16 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto space-y-6">
          
          {/* Header Icon & Title */}
          <div className="text-center space-y-2">
            <div className="w-12 h-12 bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg flex items-center justify-center mx-auto text-[#F59E0B]">
              <ShieldCheck size={26} />
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-[var(--color-text)] m-0">
              Portal del Trabajador
            </h1>
            <p className="text-[var(--color-text-muted)] text-sm max-w-md mx-auto">
              Consulta de credencial digital, aptitud médica y capacitaciones
            </p>
          </div>

          {/* Formulario de Búsqueda */}
          <div className="max-w-xl mx-auto">
            <form onSubmit={handleSearch} className="flex items-center gap-2.5 w-full">
              <div className="relative flex-1">
                <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none flex items-center justify-center z-10">
                  <Search size={18} />
                </div>

                <input
                  type="text"
                  placeholder="Ingrese el DNI del trabajador..."
                  value={dniInput}
                  onChange={(e) => setDniInput(e.target.value)}
                  style={{ paddingLeft: '44px', paddingRight: '14px' }}
                  className="w-full h-11 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-[var(--color-text)] font-mono font-medium transition-colors text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="h-11 px-5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-black rounded-md text-xs uppercase tracking-wider transition-colors cursor-pointer border-none flex items-center justify-center gap-2 shrink-0"
              >
                {loading ? <RefreshCw size={15} className="animate-spin" /> : null}
                <span>Buscar</span>
              </button>
            </form>
          </div>

          {/* Loading Indicator */}
          {loading && (
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-6 text-center space-y-3 animate-pulse max-w-xl mx-auto">
              <div className="w-14 h-14 bg-[var(--color-background)] rounded-lg mx-auto" />
              <div className="h-4 bg-[var(--color-background)] rounded w-1/3 mx-auto" />
            </div>
          )}

          {/* No Results */}
          {searchedDni && !workerData && !loading && (
            <div className="text-center py-10 px-6 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] max-w-xl mx-auto space-y-2.5">
              <AlertCircle size={36} className="mx-auto text-[var(--color-text-muted)]" />
              <h3 className="text-base font-black text-[var(--color-text)] m-0">No se encontraron registros</h3>
              <p className="text-[var(--color-text-muted)] text-xs">
                No hay aptitudes médicas ni capacitaciones vinculadas al DNI <strong className="font-mono text-[var(--color-text)]">{searchedDni}</strong>.
              </p>
            </div>
          )}

          {/* Worker Profile Card */}
          {workerData && !loading && (
            <div className="space-y-4">
              {/* Profile Card Header */}
              <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                  {/* Photo Avatar */}
                  <div className="shrink-0">
                    {workerData.photo ? (
                      <img
                        src={workerData.photo}
                        alt={workerData.name}
                        className="w-20 h-20 rounded-lg object-cover border border-[var(--color-border)]"
                      />
                    ) : (
                      <div className="w-20 h-20 bg-[#F59E0B]/15 border border-[#F59E0B]/35 rounded-lg flex items-center justify-center text-[#F59E0B] font-mono font-black text-2xl">
                        {workerData.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>

                  {/* Info Details */}
                  <div className="flex-1 text-center sm:text-left space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h2 className="text-xl font-black text-[var(--color-text)] m-0">
                          {workerData.name}
                        </h2>
                        <p className="text-[var(--color-text-muted)] text-xs mt-0.5 m-0">
                          {workerData.jobTitle} · {workerData.company}
                        </p>
                      </div>

                      {/* Status Badge */}
                      <div>
                        {workerData.status === 'HABILITADO' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/30 text-[11px] font-mono font-bold uppercase">
                            <CheckCircle2 size={13} />
                            <span>Habilitado</span>
                          </span>
                        )}
                        {workerData.status === 'HABILITADO CON RESTRICCIÓN' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#D97706]/10 text-[#D97706] border border-[#D97706]/30 text-[11px] font-mono font-bold uppercase">
                            <AlertCircle size={13} />
                            <span>Con Restricción</span>
                          </span>
                        )}
                        {workerData.status === 'NO HABILITADO' && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30 text-[11px] font-mono font-bold uppercase">
                            <XCircle size={13} />
                            <span>No Habilitado</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Metadata Row */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2.5 text-xs border-t border-[var(--color-border)]">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] block">DNI</span>
                        <strong className="font-mono text-[var(--color-text)]">{workerData.dni}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] block">Legajo</span>
                        <strong className="font-mono text-[var(--color-text)]">{workerData.fileNumber}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] block">Grupo Sanguíneo</span>
                        <strong className="font-mono text-[var(--color-text)]">{workerData.bloodType}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Print, Share & QR Actions */}
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)] no-print flex-wrap">
                  <button
                    onClick={() => setShowQrModal(true)}
                    className="px-3 py-1.5 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <QrCode size={14} className="text-[#F59E0B]" />
                    <span>Pase QR Garita</span>
                  </button>
                  <button
                    onClick={handleShare}
                    className="px-3 py-1.5 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Share2 size={14} />
                    <span>Compartir</span>
                  </button>
                  <button
                    onClick={handlePrint}
                    className="px-3.5 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer border-none"
                  >
                    <Printer size={14} />
                    <span>Imprimir Carnet</span>
                  </button>
                </div>
              </div>

              {/* Navigation Tabs */}
              <div className="flex items-center gap-1.5 p-1 bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] no-print">
                <button
                  onClick={() => setActiveTab('medical')}
                  className={`flex-1 py-2 px-3 rounded-md font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer border-none ${
                    activeTab === 'medical'
                      ? 'bg-[#F59E0B] text-[#0B0D10]'
                      : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <Activity size={14} />
                  <span>Aptitud Médica ({workerData.aptitudes.length})</span>
                </button>

                <button
                  onClick={() => setActiveTab('trainings')}
                  className={`flex-1 py-2 px-3 rounded-md font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer border-none ${
                    activeTab === 'trainings'
                      ? 'bg-[#F59E0B] text-[#0B0D10]'
                      : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <Award size={14} />
                  <span>Capacitaciones ({workerData.trainings.length})</span>
                </button>

                <button
                  onClick={() => setActiveTab('ppe')}
                  className={`flex-1 py-2 px-3 rounded-md font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer border-none ${
                    activeTab === 'ppe'
                      ? 'bg-[#F59E0B] text-[#0B0D10]'
                      : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <HardHat size={14} />
                  <span>EPP ({workerData.ppe.length})</span>
                </button>
              </div>

              {/* Tab 1: Medical Aptitude */}
              {activeTab === 'medical' && (
                <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2 border-b border-[var(--color-border)] pb-2.5 m-0">
                    <Activity size={15} className="text-[#16A34A]" />
                    <span>Aptitud Médica</span>
                  </h3>

                  {workerData.aptitudes.length > 0 ? (
                    <div className="space-y-3">
                      {workerData.aptitudes.map((apt: any, i: number) => {
                        const isExpired = new Date(apt.expirationDate) < new Date();
                        return (
                          <div
                            key={i}
                            className={`p-4 rounded-md bg-[var(--color-background)] border-l-4 ${
                              isExpired ? 'border-l-[#DC2626]' : 'border-l-[#16A34A]'
                            } border border-[var(--color-border)] space-y-2`}
                          >
                            <div className="flex justify-between items-center gap-2 flex-wrap">
                              <span className="font-bold text-[var(--color-text)] text-sm">
                                {apt.examType === 'pre' ? 'Examen Preocupacional' : 'Examen Periódico'}
                              </span>

                              <span
                                className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase ${
                                  apt.result === 'apto'
                                    ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                                    : apt.result === 'preexistencias'
                                    ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
                                    : 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
                                }`}
                              >
                                {apt.result === 'apto' ? 'APTO' : apt.result === 'preexistencias' ? 'APTO CON PREEXISTENCIAS' : 'NO APTO'}
                              </span>
                            </div>

                            <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)] pt-1">
                              <span>
                                Vencimiento:{' '}
                                <strong className={`font-mono ${isExpired ? 'text-[#DC2626]' : 'text-[var(--color-text)]'}`}>
                                  {new Date(apt.expirationDate).toLocaleDateString('es-AR')}
                                </strong>
                              </span>
                              <span>{apt.clinic || 'Clínica Laboral'}</span>
                            </div>

                            {apt.observations && (
                              <div className="text-xs text-[#D97706] bg-[#D97706]/10 p-2 rounded border border-[#D97706]/30 mt-1">
                                <strong>Obs:</strong> {apt.observations}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[var(--color-text-muted)] text-xs text-center py-4">Sin registros médicos.</p>
                  )}
                </div>
              )}

              {/* Tab 2: Trainings */}
              {activeTab === 'trainings' && (
                <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2 border-b border-[var(--color-border)] pb-2.5 m-0">
                    <Award size={15} className="text-[#F59E0B]" />
                    <span>Capacitaciones Realizadas</span>
                  </h3>

                  {workerData.trainings.length > 0 ? (
                    <div className="space-y-2">
                      {workerData.trainings.map((t: any, i: number) => (
                        <div key={i} className="p-3 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-between">
                          <div>
                            <div className="font-bold text-[var(--color-text)] text-xs">{t.topic || 'Capacitación H&S'}</div>
                            <div className="text-[var(--color-text-muted)] font-mono text-[11px] mt-0.5">
                              {new Date(t.date).toLocaleDateString('es-AR')} · {t.duration || 1} hs
                            </div>
                          </div>
                          <span className="text-[#16A34A] text-[11px] font-mono font-bold uppercase">Acreditado</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[var(--color-text-muted)] text-xs text-center py-4">Sin capacitaciones registradas.</p>
                  )}
                </div>
              )}

              {/* Tab 3: PPE */}
              {activeTab === 'ppe' && (
                <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2 border-b border-[var(--color-border)] pb-2.5 m-0">
                    <HardHat size={15} className="text-[#F59E0B]" />
                    <span>EPP Entregados</span>
                  </h3>

                  {workerData.ppe.length > 0 ? (
                    <div className="space-y-2">
                      {workerData.ppe.map((p: any, i: number) => (
                        <div key={i} className="p-3 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-between">
                          <div>
                            <div className="font-bold text-[var(--color-text)] text-xs">{p.equipmentName || 'Indumentaria y Calzado'}</div>
                            <div className="text-[var(--color-text-muted)] font-mono text-[11px] mt-0.5">
                              Entrega: {new Date(p.deliveryDate || Date.now()).toLocaleDateString('es-AR')}
                            </div>
                          </div>
                          <span className="text-[#F59E0B] text-[11px] font-mono font-bold uppercase">Entregado</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[var(--color-text-muted)] text-xs text-center py-4">Sin entregas de EPP registradas.</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Modal de Pase QR Garita / Acceso */}
          {showQrModal && workerData && (
            <QRModal
              text={window.location.href}
              title={`Pase de Acceso - ${workerData.name}`}
              details={
                <div className="space-y-2 text-center text-xs text-slate-600 dark:text-slate-300">
                  <p className="font-bold text-sm text-slate-900 dark:text-white">{workerData.name}</p>
                  <p>DNI: {workerData.dni} • {workerData.jobTitle}</p>
                  <div className="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold mt-1 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    ESTADO: {workerData.status}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-2">
                    Escaneable por personal de garita, seguridad patrimonial o contratistas.
                  </p>
                </div>
              }
              onClose={() => setShowQrModal(false)}
            />
          )}

        </div>
      </div>
    </AnimatedPage>
  );
}
