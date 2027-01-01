import { GEMINI_FLASH_MODELS } from './_geminiModels.js';
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { verifyProToken, setCorsHeaders } from './_verifyToken.js';

// Vercel Serverless Function for AI Image Analysis (PPE & Workplace Camera)
export default async function handler(req, res) {
    const corsOk = setCorsHeaders(req, res);
    if (!corsOk) return;

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    const user = await verifyProToken(req, res);
    if (!user) return;

    try {
        let body = req.body;
        if (typeof body === 'string') {
            try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'JSON inválido' }); }
        }

        const { image } = body || {};
        if (!image) return res.status(400).json({ error: 'No se envió imagen' });

        const MAX_BASE64_SIZE = 4.5 * 1024 * 1024;
        if (image.length > MAX_BASE64_SIZE) {
            return res.status(413).json({ error: 'La imagen excede el tamaño máximo permitido (4.5MB).' });
        }

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            return res.status(500).json({ error: 'Falta la API Key de Gemini en el servidor' });
        }

        const genAI = new GoogleGenerativeAI(apiKey);

        const base64Data = image.includes(',') ? image.split(',')[1] : image;
        if (!base64Data || base64Data.length < 10) {
            return res.status(400).json({ error: 'La imagen enviada no es válida o está vacía.' });
        }
        const mimeType = image.includes(';') ? image.split(';')[0].split(':')[1] : 'image/jpeg';

        const prompt = `Analiza detalladamente esta imagen correspondiente a un entorno laboral/industrial en Argentina (obra, taller, planta o depósito).
ASUME SIEMPRE QUE SE TRATA DE UN ENTORNO LABORAL: nunca cuestiones si es residencial o laboral ni sugieras "verificar si corresponde a un entorno laboral".
Tu tarea es verificar el uso de Elementos de Protección Personal (EPP) y detectar riesgos observables.
OBLIGATORIAMENTE todo el texto generado debe estar en ESPAÑOL. No uses palabras en inglés. Usa estrictamente términos en español: "Casco de seguridad", "Calzado de seguridad", "Guantes", "Protección ocular", etc.
COHERENCIA OBLIGATORIA DE RIESGO:
- Si falta alguno de los 4 EPP básicos (helmetUsed, shoesUsed, glovesUsed, clothingUsed), ppeComplete DEBE ser false.
- Si cumplen menos de 2 de los 4 EPP básicos (<50%), riskLevel DEBE ser "Alto" o "Crítico" (NUNCA "Bajo").
- Si cumplen 2 o 3 de los 4 EPP básicos (50% a 75%), riskLevel DEBE ser "Medio" o "Alto" (NUNCA "Bajo").
- Solo usa riskLevel "Bajo" cuando ppeComplete sea true (4/4 EPP) y no existan riesgos adicionales.
Evalúa personDetected, helmetUsed, shoesUsed, glovesUsed, clothingUsed, ppeComplete, riskLevel, foundRisks, immediateAction, applicableLegislation y detections con coordenadas box_2d [ymin, xmin, ymax, xmax] normalizadas de 0 a 1000.`;

        const responseSchema = {
            type: SchemaType.OBJECT,
            properties: {
                personDetected: { type: SchemaType.BOOLEAN },
                helmetUsed: { type: SchemaType.BOOLEAN },
                shoesUsed: { type: SchemaType.BOOLEAN },
                glovesUsed: { type: SchemaType.BOOLEAN },
                clothingUsed: { type: SchemaType.BOOLEAN },
                ppeComplete: { type: SchemaType.BOOLEAN },
                riskLevel: { type: SchemaType.STRING, description: "Bajo, Medio, Alto, o Crítico" },
                applicableLegislation: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: "Leyes o decretos aplicables (Ley 19.587, Dec. 351/79, Res SRT 299/11)" },
                immediateAction: { type: SchemaType.STRING, description: "Acción inmediata prioritaria a tomar" },
                foundRisks: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING } },
                detections: {
                    type: SchemaType.ARRAY,
                    items: {
                        type: SchemaType.OBJECT,
                        properties: {
                            label: { type: SchemaType.STRING },
                            severity: { type: SchemaType.STRING },
                            box_2d: { type: SchemaType.ARRAY, items: { type: SchemaType.NUMBER } }
                        },
                        required: ["label", "box_2d"]
                    }
                }
            },
            required: ["personDetected", "helmetUsed", "shoesUsed", "glovesUsed", "clothingUsed", "ppeComplete", "foundRisks", "detections"]
        };

        const imagePart = {
            inlineData: {
                data: base64Data,
                mimeType
            },
        };

        const models = GEMINI_FLASH_MODELS;

        const safetySettings = [
            { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
            { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
        ];

        let lastError;
        let result;
        for (const modelName of models) {
            try {
                const model = genAI.getGenerativeModel({
                    model: modelName,
                    safetySettings,
                    systemInstruction: "Eres un experto prevencionista de riesgos laborales y auditor de EPP en Argentina (Ley 19.587, Dec. 351/79 Cap. 19, Res. SRT 299/11). Asume SIEMPRE un entorno laboral o industrial; nunca preguntes si la escena es residencial. Verifica el equipo de protección y detecta actos o condiciones inseguras con cajas delimitadoras [ymin, xmin, ymax, xmax] normalizadas de 0 a 1000. Nunca asignes riskLevel 'Bajo' si falta algún EPP obligatorio. OBLIGATORIAMENTE todas las etiquetas, riesgos y recomendaciones deben estar en ESPAÑOL.",
                    generationConfig: {
                        responseMimeType: "application/json",
                        responseSchema: responseSchema
                    }
                });

                const fetchPromise = model.generateContent([prompt, imagePart]);
                const timeoutPromise = new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Timeout local de 25s')), 25000)
                );

                result = await Promise.race([fetchPromise, timeoutPromise]);
                if (result) break;
            } catch (error) {
                lastError = error;
                continue;
            }
        }

        let parsedData = null;
        if (result) {
            const responseText = result.response.text();
            try {
                let cleaned = responseText.trim().replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();
                parsedData = JSON.parse(cleaned);
            } catch {
                const startIdx = responseText.indexOf('{');
                const endIdx = responseText.lastIndexOf('}');
                if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
                    try { parsedData = JSON.parse(responseText.substring(startIdx, endIdx + 1)); } catch {}
                }
            }
        } else {
            console.warn("[analyze-image] Modelos cloud no disponibles, usando motor heurístico HSE:", lastError?.message);
        }

        if (!parsedData) {
            return res.status(503).json({
                error: 'El servicio de visión IA para EPP no está disponible en este momento. No se generaron detecciones automáticas; verifique el EPP manualmente o reintente.',
                fallback: true,
                details: lastError?.message || 'Respuesta no estructurada del modelo'
            });
        }

        return res.status(200).json(parsedData);

    } catch (error) {
        console.error("Error analyzing image:", error);
        return res.status(500).json({ error: 'Error analizando la imagen', details: error.message });
    }
}
