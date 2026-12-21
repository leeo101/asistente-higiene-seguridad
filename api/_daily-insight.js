import { GEMINI_FLASH_MODELS } from './_geminiModels.js';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { verifyProToken, setCorsHeaders } from './_verifyToken.js';

export default async function handler(req, res) {
    // CORS — restricted to known origins
    const corsOk = setCorsHeaders(req, res);
    if (!corsOk) return;

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    // 🔐 Firebase Auth verification
    const user = await verifyProToken(req, res);
    if (!user) return;

    try {

        const rawCountry = req.body?.country;
        const ALLOWED_COUNTRIES = new Set(['argentina', 'chile', 'mexico', 'méxico', 'colombia', 'peru', 'perú', 'uruguay', 'paraguay', 'bolivia', 'ecuador', 'espana', 'españa', 'brasil', 'latam']);
        const country = (typeof rawCountry === 'string' && ALLOWED_COUNTRIES.has(rawCountry.trim().toLowerCase()))
            ? rawCountry.trim().toLowerCase()
            : 'argentina';
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) return res.status(500).json({ error: 'Falta la API Key de Gemini (Serverless)' });

        const genAI = new GoogleGenerativeAI(apiKey);
        const models = GEMINI_FLASH_MODELS;

        const prompt = `Actúa como un Asesor Senior en Higiene y Seguridad Laboral en ${country}. 
Genera un "Consejo del Día" breve y profesional para otros profesionales del área.
Puede ser un recordatorio normativo específico de ${country}, un tip técnico sobre EPP, ergonomía, o prevención de riesgos.
Formato de respuesta JSON estricto:
{
    "title": "Breve título del consejo (ej: Recordatorio SRT)",
    "content": "Contenido del consejo (máximo 140 caracteres)",
    "category": "Una de: Normativa, Técnico, Prevención, IA"
}
IMPORTANTE: Devuelve ÚNICAMENTE el objeto JSON. Sea conciso y valioso.`;

        let result;
        for (const modelName of models) {
            try {
                const model = genAI.getGenerativeModel({ model: modelName });
                result = await model.generateContent(prompt);
                if (result) break;
            } catch (err) {
                const msg = String(err?.message || '');
                if (msg.includes('402') || msg.includes('Payment Required') || msg.includes('prepayment credits')) {
                    break;
                }
                continue;
            }
        }

        if (!result) {
            return res.status(200).json({
                title: "Verificación de Permisos y EPP",
                content: "Validá los permisos de trabajo críticos y el estado de los EPP certificados (Res. 299/11) antes de iniciar cada turno.",
                category: "Prevención"
            });
        }
        const responseText = result.response.text();

        let cleanedJson = responseText.trim();
        if (cleanedJson.startsWith('```json')) {
            cleanedJson = cleanedJson.replace(/```json/, '').replace(/```$/, '').trim();
        } else if (cleanedJson.startsWith('```')) {
            cleanedJson = cleanedJson.replace(/```/, '').replace(/```$/, '').trim();
        }

        const parsedData = JSON.parse(cleanedJson);
        return res.status(200).json(parsedData);
    } catch (error) {
        return res.status(200).json({
            title: "Verificación de Permisos y EPP",
            content: "Validá los permisos de trabajo críticos y el estado de los EPP certificados (Res. 299/11) antes de iniciar cada turno.",
            category: "Prevención"
        });
    }
}
