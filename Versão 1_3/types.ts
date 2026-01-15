
export interface DataRow {
  [key: string]: any;
}

export interface DailyStat {
  date: string;
  total: number;
  deferidos: number;
  indeferidos: number;
}

export interface CollaboratorStat {
  name: string;
  funcao: string;
  unidade: string;
  total: number;
  deferidos: number;
  indeferidos: number;
  taxaAprovacao: number;
}

export interface DashboardMetrics {
  totalAnalises: number;
  protocolosUnicos: number;
  deferidos: number;
  indeferidos: number;
  ensinoMedio: number;
  residencia: number;
  documentos: number;
  filaH: number;
  dailyStats: DailyStat[];
  collaboratorStats: CollaboratorStat[];
  availableCollaborators: string[];
  availableCampuses: string[];
}
