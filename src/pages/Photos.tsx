import React, { useState, useEffect, useRef } from 'react';
import { usePaywall } from '../hooks/usePaywall';
import { useNavigate, useLocation } from 'react-router-dom';

import { ArrowLeft, Camera, Trash2, CheckCircle2, RefreshCw, Upload } from 'lucide-react';
import { safeGetLocalStorage, safeSetLocalStorage } from '../utils/storageHelper';
import { uploadCompressedImage } from '../services/storageService';
import toast from 'react-hot-toast';

export default function Photos(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const navigate = useNavigate();
  const location = useLocation();
  const { fromObservation, itemId } = location.state || {};
  const [photos, setPhotos] = useState([]);
  const fileInputRef = useRef(null);

  // Load existing photos if any
  useEffect(() => {
    const inspection = safeGetLocalStorage<any>('current_inspection', null);
    if (inspection) {
      if (fromObservation && itemId) {
        const obs = inspection.observations?.find((o) => o.itemId === itemId);
        if (obs && obs.photos) {
          setPhotos(obs.photos);
        }
      } else if (inspection.photos) {
        setPhotos(inspection.photos);
      }
    }
  }, [fromObservation, itemId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length === 0) return;

    const toastId = toast.loading(`Optimizando ${files.length} foto${files.length > 1 ? 's' : ''}...`);
    try {
      const results = await Promise.all(
        files.map((file) => uploadCompressedImage(file, 'inspection_photos'))
      );
      const validUrls = results.map((r) => r.url).filter(Boolean);
      const cloudCount = results.filter((r) => r.storedInCloud).length;

      if (validUrls.length > 0) {
        setPhotos((prev: any) => [...prev, ...validUrls]);
        toast.success(
          cloudCount > 0
            ? `${validUrls.length} foto${validUrls.length > 1 ? 's' : ''} subida${validUrls.length > 1 ? 's' : ''} a la nube`
            : `${validUrls.length} foto${validUrls.length > 1 ? 's' : ''} comprimida${validUrls.length > 1 ? 's' : ''} (modo offline)`,
          { id: toastId }
        );
      } else {
        toast.dismiss(toastId);
      }
    } catch {
      toast.error('No se pudieron procesar algunas fotos', { id: toastId });
    } finally {
      e.target.value = '';
    }
  };

  const triggerCapture = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleSave = () => {
    const inspection = safeGetLocalStorage<any>('current_inspection', null);
    if (inspection) {

      if (fromObservation && itemId) {
        // Attach to specific observation
        if (!inspection.observations) inspection.observations = [];
        const obsIdx = inspection.observations.findIndex((o) => o.itemId === itemId);
        if (obsIdx >= 0) {
          inspection.observations[obsIdx].photos = photos;
          // Also set the first one as primary for old compatibility
          inspection.observations[obsIdx].photo = photos[0] || null;
        }
      } else {
        // General evidence
        inspection.photos = photos;
      }

      safeSetLocalStorage('current_inspection', JSON.stringify(inspection));
      console.log('[Photos] Saved to current_inspection. Observations:', inspection.observations?.length);
    }
    navigate('/checklist');
  };

  return (
    <div className="container pb-[5rem]">
            <div className="flex items-center gap-[1rem] mb-[2rem]">
                <></>
                <div>
                    <h1 className="m-[0] text-[1.5rem] font-[800]">Registro Fotográfico</h1>
                    <p className="m-[0] text-[0.85rem] text-[var(--color-text-muted)]">
                        {fromObservation ? `Evidencia para Hallazgo #${itemId}` : 'Evidencia general del relevamiento'}
                    </p>
                </div>
            </div>

            <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        capture="environment"
        multiple className="none" />

      

            <div












        onClick={triggerCapture} className="border-[2px_dashed_var(--color-primary)] rounded-[24px] min-h-[220px] flex flex-col items-center justify-center bg-[rgba(37,_99,_235,_0.03)] mb-[2rem] cursor-pointer p-[2rem] transition-[all_0.3s_ease]">
                <div className="bg-[var(--color-primary)] p-[1rem] rounded-[50%] mb-[1rem] shadow-sm">
                    <Camera size={32} color="white" />
                </div>
                <p className="font-[800] text-center text-[var(--color-primary)] text-[1.1rem]">Toca para capturar fotos</p>
                <p className="text-[0.85rem] text-[var(--color-text-muted)] text-center mt-[0.5rem]">Podés subir múltiples imágenes de evidencia</p>
            </div>

            {photos.length > 0 &&
      <div className="grid grid-template-columns-[repeat(auto-fill,_minmax(140px,_1fr))] gap-[1rem] mb-[2rem]">
                    {photos.map((photo, index) =>
        <div key={index} className="relative rounded-[16px] overflow-[hidden] shadow-sm h-[140px]">
                            <img src={photo} alt={`Captura ${index}`} className="w-[100%] h-[100%] object-" />
                            <button















            onClick={(e) => {e.stopPropagation();setPhotos(photos.filter((_, i) => i !== index));}} className="absolute top-[8px] right-[8px] w-[32px] h-[32px] bg-[#ef4444] text-[#ffffff] rounded-[10px] border-none cursor-pointer flex items-center justify-center shadow-sm">
            
                                <Trash2 size={16} />
                            </button>
                        </div>
        )}
                </div>
      }

            <div className="fixed bottom-[0] left-[0] right-[0] p-[1.5rem] bg-[var(--color-background)] border-t border-[var(--color-border)] flex gap-[1rem] z-[100]">
                <button
          className="btn-outline flex-[1] flex items-center justify-center gap-[0.5rem] p-[1rem] rounded-[12px] font-[700]"
          onClick={triggerCapture}>

          
                    <Upload size={20} /> AGREGAR MÁS
                </button>
                <button
          className="btn-primary flex-[1] flex items-center justify-center gap-[0.5rem] p-[1rem] rounded-[12px] font-[800]"
          onClick={(e) => {e.preventDefault();requirePro(handleSave);}}>

          
                    <CheckCircle2 size={20} /> GUARDAR Y VOLVER
                </button>
            </div>
        </div>);

}