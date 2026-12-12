import { ref, uploadString, getDownloadURL } from 'firebase/storage';
import { auth, storage } from '../firebase';
import { compressImage, CompressOptions } from '../utils/imageCompressor';

export interface UploadCompressedImageResult {
    url: string;
    storedInCloud: boolean;
}

/**
 * Sube una imagen base64 a Firebase Storage y retorna la URL de descarga.
 * @param base64Data La imagen en formato base64 (data:image/jpeg;base64,...)
 * @param path La ruta dentro de Storage (ej: camera_inspections/user123/123456789.jpg)
 * @returns Promesa que resuelve a la URL pública de la imagen
 */
export const uploadImageToStorage = async (base64Data: string, path: string): Promise<string> => {
    try {
        const storageRef = ref(storage, path);
        
        // Promesa de subida
        const uploadPromise = async () => {
            await uploadString(storageRef, base64Data, 'data_url');
            return await getDownloadURL(storageRef);
        };

        // Timeout de 8 segundos para evitar bloqueos infinitos si Firebase se cuelga sin red
        const timeoutPromise = new Promise<string>((_, reject) => {
            setTimeout(() => reject(new Error("Timeout: La subida de imagen tardó demasiado (problema de red)")), 8000);
        });

        const downloadURL = await Promise.race([uploadPromise(), timeoutPromise]);
        return downloadURL;
    } catch (error) {
        console.error("Error uploading image to Firebase Storage:", error);
        throw error;
    }
};

/**
 * Comprime una imagen en el cliente y la sube a Firebase Storage para evitar guardar base64 pesado
 * en localStorage o Firestore. Si el usuario está offline o falla la subida, devuelve la versión
 * comprimida en data URL como respaldo para no interrumpir el trabajo de campo.
 */
export const uploadCompressedImage = async (
    input: File | Blob | string,
    folder: string,
    options: CompressOptions = {}
): Promise<UploadCompressedImageResult> => {
    const compressed = await compressImage(input, {
        maxDimension: 1200,
        quality: 0.76,
        ...options,
    });

    if (!compressed) {
        return { url: '', storedInCloud: false };
    }

    const uid = auth.currentUser?.uid;
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

    if (!uid || !isOnline || !compressed.startsWith('data:')) {
        return { url: compressed, storedInCloud: false };
    }

    try {
        const cleanFolder = folder.replace(/^\/+|\/+$/g, '') || 'uploads';
        const suffix = Math.random().toString(36).slice(2, 8);
        const path = `${cleanFolder}/${uid}/${Date.now()}_${suffix}.jpg`;
        const downloadURL = await uploadImageToStorage(compressed, path);
        return { url: downloadURL, storedInCloud: true };
    } catch (err) {
        console.warn('[storageService] Fallback a imagen comprimida local tras error en Storage:', err);
        return { url: compressed, storedInCloud: false };
    }
};
