
import { DashboardMetrics } from "../types.ts";

export const analyzeDataWithGemini = async (metrics: DashboardMetrics): Promise<string> => {
  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metrics),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Erro no servidor');
    }

    const data = await response.json();
    return data.text || "Não foi possível extrair a análise.";
  } catch (error) {
    console.error("Erro na requisição de insights:", error);
    return "Erro ao conectar com o serviço de IA. Verifique se a variável API_KEY está configurada no painel da Vercel.";
  }
};
