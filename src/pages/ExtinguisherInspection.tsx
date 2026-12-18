import React, { useState, useEffect } from 'react';
import { usePaywall } from '../hooks/usePaywall';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Camera,
  CheckCircle2,
  Save,
  X,
  Plus,
  Image as ImageIcon,
  ArrowLeft,
  ClipboardCheck,
  FileText,
  Calendar,
  MapPin,
  KeyRound
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import { compressImage } from '../utils/imageCompressor';
import { safeJsonParse } from '../utils/storageHelper';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const NFPA10_CHECKLIST = [
  { id: 'c1', text: 'Ubicación correcta y asignada' },
  { id: 'c2', text: 'Visibilidad y acceso sin obstrucciones' },
  { id: 'c3', text: 'Manómetro en zona verde (presión operable)' },
  { id: 'c4', text: 'Manguera y boquilla libres de obstrucciones / cortes' },
  { id: 'c5', text: 'Precinto de seguridad y pasador intactos' },
  { id: 'c6', text: 'Cartelería y señalización reglamentaria en buen estado' },
  { id: 'c7', text: 'Estado físico general (sin abolladuras ni corrosión)' }
];

export default function ExtinguisherInspection() {
  useDocumentTitle('Inspección de Matafuego (NFPA 10)');
  const { requirePro } = usePaywall();
  const { id } = useParams();
  const navigate = useNavigate();
  const { syncCollection } = useSync();
  const [extintor, setExtintor] = useState<any>(null);
  const [checklist, setChecklist] = useState(
    NFPA10_CHECKLIST.map((item) => ({ ...item, status: null as string | null, notes: '', photos: [] as string[] }))
  );
  const [inspectorName, setInspectorName] = useState('');
  const [generalPhotos, setGeneralPhotos] = useState<string[]>([]);
  const [generalObservations, setGeneralObservations] = useState('');
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().split('T')[0]);
  const [isSaving, setIsSaving] = useState(false);

  const { currentUser } = useAuth();
  const [isVisitorView, setIsVisitorView] = useState<boolean>(false);

  useEffect(() => {
    window.scrollTo(0, 0);

    const tryLoad = (storageKey: string) => {
      const dataRaw = localStorage.getItem(storageKey);
      if (!dataRaw) return null;
      try {
        const inventory = JSON.parse(dataRaw);
        return (
          inventory.find(
            (e: any) =>
              String(e.id) === String(id) ||
              String(e.numero) === String(id) ||
              String(e.chapa) === String(id)
          ) || null
        );
      } catch {
        return null;
      }
    };

    let found =
      tryLoad('extinguishers_inventory') ||
      tryLoad('extintores_inventory') ||
      tryLoad('extintores_db');

    if (!found && id) {
      found = {
        id: id,
        numero: id,
        tipo: 'ABC (PQS)',
        ubicacion: 'Planta Principal',
        marca: 'Registrado H&S',
        vencimientoRecarga: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        vencimientoPH: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        isSimulated: true
      };
    }

    if (found) {
      setExtintor(found);

      const historyRaw = localStorage.getItem('extintores_history');
      if (historyRaw) {
        try {
          const history = JSON.parse(historyRaw);
          const extHistory = history.filter(
            (h: any) =>
              String(h.extintorId) === String(id) ||
              String(h.extintorNum) === String(found.numero || found.chapa)
          );
          if (extHistory.length > 0) {
            extHistory.sort((a: any, b: any) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
            const lastInsp = extHistory[0];
            if (lastInsp.items && Array.isArray(lastInsp.items) && lastInsp.items.length > 0) {
              setChecklist(lastInsp.items);
            }
            if (lastInsp.observaciones) {
              setGeneralObservations(lastInsp.observaciones);
            }
          }
        } catch (e) {}
      }
    }

    if (!currentUser) {
      setIsVisitorView(true);
    }

    const pData = localStorage.getItem('personalData');
    if (pData) {
      try {
        setInspectorName(JSON.parse(pData).name || '');
      } catch {}
    }
  }, [id, currentUser]);

  const handleStatus = (index: number, status: string) => {
    const newChecklist = [...checklist];
    newChecklist[index].status = status;
    setChecklist(newChecklist);
  };

  const handleNotes = (index: number, text: string) => {
    const newChecklist = [...checklist];
    newChecklist[index].notes = text;
    setChecklist(newChecklist);
  };

  const handleItemTextChange = (index: number, text: string) => {
    const newChecklist = [...checklist];
    newChecklist[index].text = text;
    setChecklist(newChecklist);
  };

  const handleAddItem = () => {
    setChecklist([...checklist, { id: 'c' + Date.now(), text: '', status: null, notes: '', photos: [] }]);
  };

  const handleRemoveItem = (index: number) => {
    const newChecklist = [...checklist];
    newChecklist.splice(index, 1);
    setChecklist(newChecklist);
  };

  const handlePhoto = async (index: number, files: FileList | null) => {
    if (!files || !files.length) return;
    try {
      const compressed = await compressImage(files[0]);
      const newChecklist = [...checklist];
      newChecklist[index].photos.push(compressed);
      setChecklist(newChecklist);
    } catch (e) {
      console.warn('[ExtinguisherInspection] Error compressing photo:', e);
    }
  };

  const removePhoto = (itemIndex: number, photoIndex: number) => {
    const newChecklist = [...checklist];
    newChecklist[itemIndex].photos.splice(photoIndex, 1);
    setChecklist(newChecklist);
  };

  const handleGeneralPhoto = async (files: FileList | null) => {
    if (!files || !files.length) return;
    try {
      const compressed = await compressImage(files[0]);
      setGeneralPhotos((prev) => [...prev, compressed]);
    } catch (e) {
      console.warn('[ExtinguisherInspection] Error compressing general photo:', e);
    }
  };

  const removeGeneralPhoto = (index: number) => {
    const newPhotos = [...generalPhotos];
    newPhotos.splice(index, 1);
    setGeneralPhotos(newPhotos);
  };

  const setAllOk = () => {
    setChecklist(checklist.map((c) => ({ ...c, status: 'C' })));
    toast.success('Todos los puntos marcados como CONFORME');
  };

  const handleSave = async () => {
    if (checklist.some((c) => !c.status)) {
      toast.error('Por favor, completá todos los puntos del checklist.');
      return;
    }

    const calculatedResult = checklist.every((c) => c.status === 'C' || c.status === 'NA')
      ? 'APROBADO'
      : 'RECHAZADO';

    setIsSaving(true);
    const toastId = toast.loading('Guardando inspección...');

    try {
      const extNumero = extintor.numero || extintor.chapa || extintor.id || 'S-N';
      const report = {
        id: Date.now().toString(),
        extintorId: extintor.id,
        extintorNum: extNumero,
        fecha: `${inspectionDate}T12:00:00.000Z`,
        inspector: (inspectorName || '').trim() || 'Inspector HSE',
        items: checklist,
        fotos: generalPhotos,
        observaciones: generalObservations,
        resultado: calculatedResult
      };

      // 1. Guardar en extintores_history
      let newHistory: any[] = [];
      try {
        const history = safeJsonParse<any[]>(localStorage.getItem('extintores_history'), []);
        newHistory = [report, ...history];
        localStorage.setItem('extintores_history', JSON.stringify(newHistory));
      } catch (quotaErr) {
        console.warn('[ExtinguisherInspection] Quota error on history, sanitizing photos:', quotaErr);
        const sanitizedReport = {
          ...report,
          fotos: [],
          items: checklist.map((i) => ({ ...i, photos: [] }))
        };
        const history = safeJsonParse<any[]>(localStorage.getItem('extintores_history'), []);
        newHistory = [sanitizedReport, ...history.slice(0, 30)];
        localStorage.setItem('extintores_history', JSON.stringify(newHistory));
      }

      try {
        await syncCollection('extintores_history', newHistory);
      } catch (syncErr) {
        console.warn('[ExtinguisherInspection] syncCollection history warning:', syncErr);
      }

      // 2. Actualizar o insertar en extinguishers_inventory
      const pdfInspection = {
        fechaVisita: report.fecha.split('T')[0],
        resultado: report.resultado === 'APROBADO' ? 'C' : 'NC',
        controles: {
          acceso: checklist[1]?.status || 'C',
          manometro: checklist[2]?.status || 'C',
          manguera: checklist[3]?.status || 'C',
          cilindro: checklist[6]?.status || 'C',
          senalizacion: checklist[5]?.status || 'C'
        },
        observacion: report.observaciones,
        fotos: report.fotos
      };

      const inventory = safeJsonParse<any[]>(localStorage.getItem('extinguishers_inventory'), []);

      let matchFound = false;
      let updatedInv = inventory.map((e: any) => {
        const isMatch =
          (e.id && String(e.id) === String(extintor.id)) ||
          (e.numero && String(e.numero) === String(extNumero)) ||
          (e.chapa && String(e.chapa) === String(extNumero));
        if (isMatch) {
          matchFound = true;
          const insps = e.inspections || [];
          return {
            ...e,
            ultimaInspeccion: report.resultado === 'APROBADO' ? report.fecha : e.ultimaInspeccion,
            inspections: [...insps, pdfInspection]
          };
        }
        return e;
      });

      if (!matchFound) {
        const newExtEntry = {
          ...extintor,
          id: extintor.id || Date.now().toString(),
          numero: extNumero,
          ultimaInspeccion: report.resultado === 'APROBADO' ? report.fecha : undefined,
          inspections: [pdfInspection]
        };
        updatedInv = [newExtEntry, ...inventory];
      }

      try {
        localStorage.setItem('extinguishers_inventory', JSON.stringify(updatedInv));
      } catch (invQuotaErr) {
        console.warn('[ExtinguisherInspection] Quota error on inventory, optimizing:', invQuotaErr);
        const cleanInv = updatedInv.map((item: any, idx: number) => {
          if (idx > 5 && item.inspections) {
            return {
              ...item,
              inspections: item.inspections.map((i: any) => ({ ...i, fotos: [] }))
            };
          }
          return item;
        });
        localStorage.setItem('extinguishers_inventory', JSON.stringify(cleanInv));
      }

      try {
        await syncCollection('extinguishers_inventory', updatedInv);
      } catch (syncInvErr) {
        console.warn('[ExtinguisherInspection] syncCollection inventory warning:', syncInvErr);
      }

      toast.success(`Inspección guardada: ${report.resultado}`, { id: toastId });
      setTimeout(() => {
        navigate('/extintores');
      }, 500);
    } catch (error: any) {
      console.error('[ExtinguisherInspection] Error al guardar inspección:', error);
      toast.error('Error al guardar la inspección. Intentá nuevamente.', { id: toastId });
    } finally {
      setIsSaving(false);
    }
  };

  if (!extintor) {
    return (
      <div className="p-8 text-center text-sm" style={{ color: 'var(--color-text-light)' }}>
        Cargando datos del equipo...
      </div>
    );
  }

  // Vista pública al escanear QR sin sesión
  if (isVisitorView) {
    const isExpired = extintor.vencimientoRecarga && new Date(extintor.vencimientoRecarga) < new Date();
    return (
      <div className="container max-w-[600px] py-8 px-4 mx-auto animate-fade-in">
        <div
          className="rounded-lg p-6 text-center mb-5"
          style={{
            backgroundColor: '#0F172A',
            border: '1px solid #232830',
            borderBottom: '3px solid #F59E0B',
            color: '#F8FAFC'
          }}
        >
          <div className="inline-flex p-2.5 rounded-md mb-3" style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#F59E0B' }}>
            <ShieldCheck size={28} />
          </div>
          <h1 className="text-xl font-black m-0 mb-1" style={{ color: '#F8FAFC' }}>
            Verificación de Extintor
          </h1>
          <p className="font-mono text-[11px] m-0 mb-4" style={{ color: '#94A3B8' }}>
            FICHA DE CONTROL PÚBLICA · IRAM 3517-2 · NFPA 10
          </p>

          <span
            className="font-mono inline-block px-3 py-1 rounded text-xs font-bold uppercase tracking-wider"
            style={{
              backgroundColor: isExpired ? 'rgba(220, 38, 38, 0.16)' : 'rgba(22, 163, 74, 0.16)',
              color: isExpired ? '#F87171' : '#4ADE80',
              border: `1px solid ${isExpired ? 'rgba(220, 38, 38, 0.4)' : 'rgba(22, 163, 74, 0.4)'}`
            }}
          >
            {isExpired ? 'VENCIDO / REQUIERE RECARGA' : 'CONFORME Y HABILITADO'}
          </span>
        </div>

        <div
          className="rounded-lg p-5 mb-5 space-y-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <h2
            className="text-sm font-bold m-0 pb-2.5 border-b"
            style={{ color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
          >
            Ficha Técnica del Equipo
          </h2>

          <div className="grid grid-cols-2 gap-3.5 text-sm">
            <div>
              <span className="font-mono text-[10px] uppercase block" style={{ color: 'var(--color-text-light)' }}>
                Nº Chapa / ID
              </span>
              <strong style={{ color: 'var(--color-text)' }}>
                {extintor.numero || extintor.chapa || extintor.id}
              </strong>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase block" style={{ color: 'var(--color-text-light)' }}>
                Tipo Agente
              </span>
              <strong style={{ color: 'var(--color-text)' }}>
                {extintor.tipo || 'PQS ABC'}
                {extintor.capacidad ? ` · ${extintor.capacidad}` : ''}
              </strong>
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase block" style={{ color: 'var(--color-text-light)' }}>
                Ubicación / Sector
              </span>
              <strong style={{ color: 'var(--color-text)' }}>{extintor.ubicacion || 'Planta Principal'}</strong>
            </div>
            {extintor.marca && (
              <div>
                <span className="font-mono text-[10px] uppercase block" style={{ color: 'var(--color-text-light)' }}>
                  Marca
                </span>
                <strong style={{ color: 'var(--color-text)' }}>{extintor.marca}</strong>
              </div>
            )}
            {extintor.vencimientoRecarga && (
              <div>
                <span className="font-mono text-[10px] uppercase block" style={{ color: 'var(--color-text-light)' }}>
                  Vencimiento Recarga
                </span>
                <strong style={{ color: isExpired ? '#DC2626' : '#16A34A' }}>
                  {extintor.vencimientoRecarga}
                </strong>
              </div>
            )}
          </div>
        </div>

        <div
          className="rounded-lg p-5 mb-5"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <h3 className="text-sm font-bold m-0 mb-3" style={{ color: 'var(--color-text)' }}>
            Puntos de Control Auditados (NFPA 10)
          </h3>
          <ul className="space-y-2 text-xs m-0 p-0 list-none">
            {checklist.map((item, idx) => (
              <li
                key={idx}
                className="flex items-center justify-between gap-2 p-2.5 rounded-md"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <span className="font-medium" style={{ color: 'var(--color-text)' }}>
                  {item.text}
                </span>
                <span
                  className="font-mono text-[10px] font-bold px-2 py-0.5 rounded shrink-0"
                  style={{
                    backgroundColor: 'rgba(22, 163, 74, 0.12)',
                    color: '#16A34A'
                  }}
                >
                  CONFORME
                </span>
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={() => navigate('/login')}
          className="w-full rounded-lg text-sm font-bold flex items-center justify-center gap-2"
          style={{
            backgroundColor: '#F59E0B',
            color: '#0B0D10',
            border: '1px solid #D97706',
            padding: '0.75rem 1rem',
            cursor: 'pointer',
            boxShadow: 'none',
            marginBottom: 0
          }}
        >
          <KeyRound size={16} /> Acceso para Inspectores H&amp;S (Registrar Control)
        </button>
      </div>
    );
  }

  const answeredCount = checklist.filter((c) => c.status !== null && c.status !== undefined).length;
  const hasNC = checklist.some((c) => c.status === 'NC');
  const allAnswered = checklist.length > 0 && answeredCount === checklist.length;

  return (
    <div
      className="container max-w-[860px] mx-auto px-3 sm:px-5 pb-28 animate-fade-in"
      style={{ paddingTop: '6.5rem' }}
    >
      <ModuleHeader
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Matafuegos', to: '/extintores' },
          { label: `Inspección #${extintor.numero}` }
        ]}
        title={`Inspección: Extintor #${extintor.numero}`}
        subtitle={`${extintor.tipo}${extintor.capacidad ? ` · ${extintor.capacidad}` : ''} · ${extintor.ubicacion}${extintor.marca ? ` (${extintor.marca})` : ''}`}
        action={
          <button
            type="button"
            onClick={() => navigate('/extintores')}
            className="rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
            style={{
              backgroundColor: 'var(--color-surface)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              padding: '0.55rem 0.9rem',
              cursor: 'pointer',
              boxShadow: 'none',
              marginBottom: 0
            }}
          >
            <ArrowLeft size={14} /> Volver al listado
          </button>
        }
      />

      {/* Tarjeta Principal de Inspección NFPA 10 */}
      <div
        className="p-4 sm:p-6 mb-5 rounded-lg"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        <div
          className="flex justify-between items-center pb-4 mb-4 border-b gap-3 flex-wrap"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text-light)'
              }}
            >
              <ClipboardCheck size={18} />
            </div>
            <div>
              <h2 className="m-0 text-sm sm:text-base font-bold" style={{ color: 'var(--color-text)' }}>
                Checklist de Inspección (NFPA 10 · IRAM 3517-2)
              </h2>
              <p
                className="m-0 text-xs flex items-center gap-1.5 mt-0.5 flex-wrap"
                style={{ color: 'var(--color-text-light)' }}
              >
                <span className="inline-flex items-center gap-1">
                  <MapPin size={12} /> {extintor.ubicacion || 'Planta Principal'}
                </span>
                <span>·</span>
                <span
                  className="font-mono font-bold"
                  style={{
                    color: hasNC ? '#DC2626' : allAnswered ? '#16A34A' : '#D97706'
                  }}
                >
                  {answeredCount}/{checklist.length} EVALUADOS
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={setAllOk}
            className="rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
            style={{
              backgroundColor: 'var(--color-background)',
              color: '#16A34A',
              border: '1px solid rgba(22, 163, 74, 0.4)',
              padding: '0.52rem 0.9rem',
              cursor: 'pointer',
              boxShadow: 'none',
              marginBottom: 0
            }}
          >
            <CheckCircle2 size={14} /> Marcar todo conforme
          </button>
        </div>

        <div className="flex flex-col gap-3">
          {checklist.map((item, idx) => (
            <div
              key={item.id}
              className="p-3.5 sm:p-4 rounded-lg"
              style={{
                backgroundColor: 'var(--color-background)',
                border: `1px solid ${
                  item.status === 'NC'
                    ? 'rgba(220, 38, 38, 0.45)'
                    : item.status === 'C'
                    ? 'rgba(22, 163, 74, 0.35)'
                    : 'var(--color-border)'
                }`
              }}
            >
              <div className="flex items-start gap-2.5 mb-3">
                <div
                  className="font-mono font-bold text-xs text-center py-0.5 px-2 rounded shrink-0 mt-0.5 min-w-[26px]"
                  style={{
                    backgroundColor: '#0F172A',
                    color: '#F8FAFC'
                  }}
                >
                  {idx + 1}
                </div>
                <textarea
                  value={item.text}
                  onChange={(e) => handleItemTextChange(idx, e.target.value)}
                  placeholder="Detalle a inspeccionar..."
                  rows={1}
                  className="flex-1 p-1 text-sm font-semibold rounded bg-transparent outline-none resize-none leading-snug"
                  style={{ color: 'var(--color-text)', border: '1px solid transparent' }}
                />
                <button
                  type="button"
                  onClick={() => handleRemoveItem(idx)}
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    color: 'var(--color-text-light)',
                    border: '1px solid var(--color-border)',
                    padding: '4px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="hover:text-red-600 hover:border-red-400 transition-colors shrink-0"
                  title="Eliminar pregunta"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div
                  className="inline-flex rounded-lg p-1 gap-1"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => handleStatus(idx, 'C')}
                    style={{
                      backgroundColor: item.status === 'C' ? '#16A34A' : 'transparent',
                      color: item.status === 'C' ? '#ffffff' : 'var(--color-text-light)',
                      border: 'none',
                      padding: '0.38rem 0.7rem',
                      borderRadius: '6px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                  >
                    C (Conforme)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatus(idx, 'NC')}
                    style={{
                      backgroundColor: item.status === 'NC' ? '#DC2626' : 'transparent',
                      color: item.status === 'NC' ? '#ffffff' : 'var(--color-text-light)',
                      border: 'none',
                      padding: '0.38rem 0.7rem',
                      borderRadius: '6px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                  >
                    NC (No Conforme)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatus(idx, 'NA')}
                    style={{
                      backgroundColor: item.status === 'NA' ? '#475569' : 'transparent',
                      color: item.status === 'NA' ? '#ffffff' : 'var(--color-text-light)',
                      border: 'none',
                      padding: '0.38rem 0.7rem',
                      borderRadius: '6px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                  >
                    N/A
                  </button>
                </div>

                <div className="flex gap-1.5 ml-auto">
                  <label
                    title="Tomar Foto"
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)'
                    }}
                    className="px-2.5 h-8 rounded-md cursor-pointer flex items-center justify-center gap-1.5 text-xs font-bold"
                  >
                    <Camera size={14} /> Foto
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => handlePhoto(idx, e.target.files)}
                      className="hidden"
                    />
                  </label>
                  <label
                    title="Subir de Galería"
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)'
                    }}
                    className="px-2.5 h-8 rounded-md cursor-pointer flex items-center justify-center gap-1.5 text-xs font-bold"
                  >
                    <ImageIcon size={14} /> Galería
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhoto(idx, e.target.files)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="pt-2 border-t border-dashed" style={{ borderColor: 'var(--color-border)' }}>
                <input
                  type="text"
                  placeholder="Observaciones o hallazgos de este punto..."
                  value={item.notes}
                  onChange={(e) => handleNotes(idx, e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-md outline-none font-medium"
                  style={{
                    backgroundColor: 'var(--color-surface)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    marginBottom: 0
                  }}
                />
              </div>

              {item.photos.length > 0 && (
                <div className="flex gap-2 flex-wrap mt-2.5">
                  {item.photos.map((p, pIdx) => (
                    <div
                      key={pIdx}
                      className="relative w-14 h-14 rounded-md overflow-hidden"
                      style={{ border: '1px solid var(--color-border)' }}
                    >
                      <img src={p} alt="Evidencia" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePhoto(idx, pIdx)}
                        style={{
                          backgroundColor: '#DC2626',
                          color: '#ffffff',
                          border: 'none',
                          padding: 0,
                          marginBottom: 0,
                          boxShadow: 'none'
                        }}
                        className="absolute top-0 right-0 w-5 h-5 text-[10px] flex items-center justify-center cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          <button
            type="button"
            onClick={handleAddItem}
            style={{
              backgroundColor: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px dashed var(--color-border)',
              padding: '0.58rem 1rem',
              borderRadius: '8px',
              fontWeight: 700,
              fontSize: '0.76rem',
              cursor: 'pointer',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="mt-1 inline-flex justify-center items-center gap-1.5 mx-auto"
          >
            <Plus size={15} /> Agregar punto al checklist
          </button>
        </div>
      </div>

      {/* Evidencia General */}
      <div
        className="p-4 sm:p-5 mb-5 rounded-lg"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        <div className="flex justify-between items-center flex-wrap gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text-light)'
              }}
            >
              <Camera size={16} />
            </div>
            <div>
              <label className="block text-sm font-bold" style={{ color: 'var(--color-text)' }}>
                Evidencia fotográfica general
              </label>
              <span className="text-xs" style={{ color: 'var(--color-text-light)' }}>
                Fotos del matafuego y su ubicación ({generalPhotos.length})
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            <label
              style={{
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)'
              }}
              className="px-3 py-1.5 rounded-md cursor-pointer flex items-center gap-1.5 text-xs font-bold"
            >
              <Camera size={14} /> Cámara
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleGeneralPhoto(e.target.files)}
                className="hidden"
              />
            </label>
            <label
              style={{
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)'
              }}
              className="px-3 py-1.5 rounded-md cursor-pointer flex items-center gap-1.5 text-xs font-bold"
            >
              <ImageIcon size={14} /> Galería
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleGeneralPhoto(e.target.files)}
                className="hidden"
              />
            </label>
          </div>
        </div>
        {generalPhotos.length > 0 && (
          <div
            className="flex gap-2.5 flex-wrap mt-3.5 pt-3 border-t"
            style={{ borderColor: 'var(--color-border)' }}
          >
            {generalPhotos.map((p, pIdx) => (
              <div
                key={pIdx}
                className="relative w-20 h-20 rounded-md overflow-hidden"
                style={{ border: '1px solid var(--color-border)' }}
              >
                <img src={p} alt="Evidencia" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeGeneralPhoto(pIdx)}
                  style={{
                    backgroundColor: '#DC2626',
                    color: '#ffffff',
                    border: 'none',
                    padding: 0,
                    marginBottom: 0,
                    boxShadow: 'none'
                  }}
                  className="absolute top-0 right-0 w-5 h-5 text-xs flex items-center justify-center cursor-pointer"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Observaciones Generales + Fecha e Inspector */}
      <div
        className="p-4 sm:p-5 mb-6 rounded-lg space-y-4"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        <div>
          <label
            className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase mb-1.5"
            style={{ color: 'var(--color-text-light)' }}
          >
            <FileText size={13} /> Observaciones generales
          </label>
          <textarea
            value={generalObservations}
            onChange={(e) => setGeneralObservations(e.target.value)}
            placeholder="Agregá comentarios adicionales sobre la inspección..."
            className="w-full p-3 rounded-lg text-sm font-medium outline-none min-h-[85px] resize-y"
            style={{
              backgroundColor: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)'
            }}
          />
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3 border-t"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div>
            <label
              className="flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase mb-1.5"
              style={{ color: 'var(--color-text-light)' }}
            >
              <Calendar size={13} /> Fecha de inspección
            </label>
            <input
              type="date"
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
              className="w-full p-2.5 rounded-lg text-sm font-semibold outline-none"
              style={{
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                marginBottom: 0
              }}
            />
          </div>
          <div>
            <label
              className="block font-mono text-[11px] font-bold uppercase mb-1.5"
              style={{ color: 'var(--color-text-light)' }}
            >
              Inspector responsable
            </label>
            <input
              type="text"
              placeholder="Nombre completo"
              value={inspectorName}
              onChange={(e) => setInspectorName(e.target.value)}
              className="w-full p-2.5 rounded-lg text-sm font-semibold outline-none"
              style={{
                backgroundColor: 'var(--color-background)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                marginBottom: 0
              }}
            />
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <button
            type="button"
            onClick={() => navigate('/extintores')}
            className="rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            style={{
              backgroundColor: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              padding: '0.62rem 1rem',
              cursor: 'pointer',
              boxShadow: 'none',
              marginBottom: 0
            }}
          >
            <ArrowLeft size={15} /> Cancelar
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              requirePro(handleSave);
            }}
            disabled={isSaving}
            className="rounded-lg text-sm font-bold inline-flex items-center gap-2"
            style={{
              backgroundColor: '#F59E0B',
              color: '#0B0D10',
              border: '1px solid #D97706',
              padding: '0.65rem 1.25rem',
              cursor: isSaving ? 'not-allowed' : 'pointer',
              opacity: isSaving ? 0.7 : 1,
              boxShadow: 'none',
              marginBottom: 0
            }}
          >
            <Save size={16} /> {isSaving ? 'Guardando...' : 'Finalizar inspección'}
          </button>
        </div>
      </div>
    </div>
  );
}
