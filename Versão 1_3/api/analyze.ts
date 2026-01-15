
import { GoogleGenAI } from "@google/genai";
import { DashboardMetrics } from "../types";

export const config = {
  maxDuration: 30,
};

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  const metrics: DashboardMetrics = req.body;
  const apiKey = process.env.API_KEY;

  if (!apiKey) {
    return res.status(500).json({ error: 'Erro: API_KEY não configurada na Vercel.' });
  }

  const ai = new GoogleGenAI({ apiKey });

  const prompt = `
    Como analista de dados, analise estes indicadores da Secretaria Digital Uninove:
    - Total de Análises: ${metrics.totalAnalises}
    - Deferidos: ${((metrics.deferidos / metrics.totalAnalises) * 100).toFixed(1)}%
    - Indeferidos: ${((metrics.indeferidos / metrics.totalAnalises) * 100).toFixed(1)}%
    - Categorias principais: Ensino Médio, Residência e Documentos.
    - Pendências na Triagem (FilaH): ${metrics.filaH} itens.
    
    Forneça 3 insights estratégicos curtos em português (Markdown).
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });

    return res.status(200).json({ text: response.text });
  } catch (error: any) {
    return res.status(500).json({ error: 'Falha ao conectar com o Gemini.' });
  }
}
