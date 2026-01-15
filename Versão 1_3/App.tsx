
import React, { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  ComposedChart, Line
} from 'recharts';
import { 
  FileText, CheckCircle, XCircle, GraduationCap, Home, FileCheck, 
  RotateCcw, Search, Loader2, Clock,
  Printer, LayoutDashboard, FileSpreadsheet, ArrowLeft,
  ChevronRight, Download, Save, FilterX, Trash2
} from 'lucide-react';
import { DataRow, DashboardMetrics, DailyStat, CollaboratorStat } from './types.ts';

const DB_NAME = 'UninoveDB';
const STORE_NAME = 'dashboard_data';
const DATA_KEY = 'last_import';

// Helper simples para IndexedDB (substitui o localStorage limitado)
const dbOps = {
  init: (): Promise<IDBDatabase> => {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) {
          request.result.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },
  save: async (data: any) => {
    const db = await dbOps.init();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(data, DATA_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  },
  load: async (): Promise<any> => {
    const db = await dbOps.init();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).get(DATA_KEY);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },
  clear: async () => {
    const db = await dbOps.init();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(DATA_KEY);
  }
};

const App: React.FC = () => {
  const [data, setData] = useState<DataRow[]>([]);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedCollaborator, setSelectedCollaborator] = useState<string>('Todos');
  const [selectedCampus, setSelectedCampus] = useState<string>('Todos');
  const [dateRange, setDateRange] = useState<{start: string, end: string}>({ start: '', end: '' });
  const [viewMode, setViewMode] = useState<'dashboard' | 'analytics'>('dashboard');
  const [analyticsCategory, setAnalyticsCategory] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [displayLimit, setDisplayLimit] = useState(100);

  // Carregar dados na inicialização usando IndexedDB
  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const savedData = await dbOps.load();
        if (savedData && Array.isArray(savedData)) {
          setData(savedData);
        }
      } catch (e) {
        console.error("Erro ao carregar dados persistentes", e);
      } finally {
        setIsInitializing(false);
      }
    };
    loadInitialData();
  }, []);

  // Salvar dados automaticamente sempre que mudar
  useEffect(() => {
    if (isInitializing) return;
    
    const saveData = async () => {
      if (data.length === 0) return;
      setIsSaving(true);
      try {
        await dbOps.save(data);
      } catch (e) {
        console.error("Falha ao persistir dados", e);
      } finally {
        setTimeout(() => setIsSaving(false), 1000);
      }
    };
    saveData();
  }, [data, isInitializing]);

  useEffect(() => {
    setDisplayLimit(100);
  }, [analyticsCategory, searchTerm]);

  const normalizeDataRow = (row: any): DataRow => {
    const keys = Object.keys(row);
    const getVal = (k: string) => {
      const actualKey = keys.find(key => key.trim().toUpperCase() === k.toUpperCase());
      return actualKey ? row[actualKey] : undefined;
    };

    const rawDate = getVal('DATA');
    let normalizedDate = '';
    if (rawDate) {
      if (typeof rawDate === 'number') {
        normalizedDate = new Date((rawDate - 25569) * 86400 * 1000).toISOString().split('T')[0];
      } else {
        const str = String(rawDate).trim();
        if (str.includes('/')) {
          const parts = str.split('/');
          if (parts.length === 3) {
            const d = parts[0].padStart(2, '0');
            const m = parts[1].padStart(2, '0');
            const y = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
            normalizedDate = `${y}-${m}-${d}`;
          }
        } else {
          normalizedDate = str;
        }
      }
    }

    const protocolo = String(getVal('PROTOCOLO') || '').trim();
    const nome = String(getVal('NOME') || '').trim();
    const unidade = String(getVal('UNIDADE') || getVal('CAMPUS') || '').trim().toUpperCase();
    const solicitacao = String(getVal('SOLICITAÇÃO') || '').trim();
    const status = String(getVal('STATUS') || '').trim().toLowerCase();

    return {
      ...row,
      _normalized: {
        protocolo,
        nome,
        unidade,
        solicitacao,
        status,
        date: normalizedDate,
        searchStr: `${protocolo} ${nome} ${unidade} ${solicitacao}`.toLowerCase()
      }
    };
  };

  const formatDateBR = (dateStr: string): string => {
    if (!dateStr || dateStr === 'N/A') return dateStr;
    const parts = dateStr.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
  };

  const availableCampuses = useMemo(() => {
    const set = new Set<string>();
    data.forEach(d => {
      if (d._normalized?.unidade) set.add(d._normalized.unidade);
    });
    return Array.from(set).sort();
  }, [data]);

  const availableCollaborators = useMemo(() => {
    const set = new Set<string>();
    data.forEach(d => {
      const norm = d._normalized;
      if (!norm?.nome) return;
      if (selectedCampus === 'Todos' || norm.unidade === selectedCampus) {
        set.add(norm.nome);
      }
    });
    return Array.from(set).sort();
  }, [data, selectedCampus]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames.find(n => n.toUpperCase().includes('BASE')) || wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rawData = XLSX.utils.sheet_to_json(ws);
        const normalized = rawData.map(normalizeDataRow);
        setData(normalized);
      } catch (err) {
        alert("Erro ao ler arquivo. Certifique-se de que a aba se chama 'Base'.");
      } finally {
        setLoading(false);
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleClear = async () => {
    if (confirm("Deseja realmente apagar todos os dados importados?")) {
      setData([]);
      await dbOps.clear();
      setSelectedCollaborator('Todos');
      setSelectedCampus('Todos');
      setDateRange({start: '', end: ''});
    }
  };

  const handleResetFilters = () => {
    setSelectedCollaborator('Todos');
    setSelectedCampus('Todos');
    setDateRange({ start: '', end: '' });
  };

  const baseFilteredData = useMemo(() => {
    const selCampusUpper = selectedCampus.toUpperCase();
    return data.filter(d => {
      const norm = d._normalized;
      if (!norm) return false;
      const matchCampus = selectedCampus === 'Todos' || norm.unidade === selCampusUpper;
      const matchCollab = selectedCollaborator === 'Todos' || norm.nome === selectedCollaborator;
      const matchStart = !dateRange.start || norm.date >= dateRange.start;
      const matchEnd = !dateRange.end || norm.date <= dateRange.end;
      return matchCampus && matchCollab && matchStart && matchEnd;
    });
  }, [data, selectedCampus, selectedCollaborator, dateRange]);

  const metrics = useMemo<DashboardMetrics | null>(() => {
    if (data.length === 0) return null;

    const dailyMap: Record<string, DailyStat> = {};
    const collabMap: Record<string, CollaboratorStat> = {};
    let em = 0, res = 0, doc = 0, filaH = 0, vDef = 0, vInd = 0, totalA = 0;
    const vProt = new Set<string>();

    baseFilteredData.forEach(row => {
      const norm = row._normalized;
      if (!norm) return;
      
      const isFilaH = norm.searchStr.includes('fila') || norm.searchStr.includes('triagem');

      if (isFilaH) {
        const parsed = Number(norm.protocolo);
        filaH += (!isNaN(parsed) && parsed > 0) ? parsed : 1;
        return;
      }

      totalA += 1;
      if (norm.status === 'deferido') vDef += 1;
      if (norm.status === 'indeferido') vInd += 1;
      if (norm.protocolo) vProt.add(norm.protocolo);

      const solicLower = norm.solicitacao.toLowerCase();
      if (solicLower.includes('médio')) em++;
      else if (solicLower.includes('residência')) res++;
      else if (solicLower.includes('documento') || solicLower.includes('entrega')) doc++;

      const dateKey = norm.date || 'N/A';
      if (!dailyMap[dateKey]) dailyMap[dateKey] = { date: dateKey, total: 0, deferidos: 0, indeferidos: 0 };
      dailyMap[dateKey].total += 1;
      if (norm.status === 'deferido') dailyMap[dateKey].deferidos += 1;
      if (norm.status === 'indeferido') dailyMap[dateKey].indeferidos += 1;

      if (norm.nome) {
        if (!collabMap[norm.nome]) {
          collabMap[norm.nome] = { name: norm.nome, funcao: 'Analista', unidade: norm.unidade, total: 0, deferidos: 0, indeferidos: 0, taxaAprovacao: 0 };
        }
        collabMap[norm.nome].total += 1;
        if (norm.status === 'deferido') collabMap[norm.nome].deferidos += 1;
        if (norm.status === 'indeferido') collabMap[norm.nome].indeferidos += 1;
      }
    });

    Object.values(collabMap).forEach(c => c.taxaAprovacao = c.total > 0 ? (c.deferidos / c.total) * 100 : 0);

    return {
      totalAnalises: totalA, protocolosUnicos: vProt.size, deferidos: vDef, indeferidos: vInd,
      ensinoMedio: em, residencia: res, documentos: doc, filaH: filaH,
      dailyStats: Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date)),
      collaboratorStats: Object.values(collabMap).sort((a, b) => b.total - a.total),
      availableCollaborators, availableCampuses
    };
  }, [baseFilteredData, data.length, availableCollaborators, availableCampuses]);

  const analyticsData = useMemo(() => {
    if (viewMode !== 'analytics') return [];
    const searchLower = searchTerm.toLowerCase();
    
    return baseFilteredData.filter(row => {
      const norm = row._normalized;
      if (!norm) return false;
      const isFila = norm.searchStr.includes('fila') || norm.searchStr.includes('triagem');
      
      let categoryMatch = true;
      if (analyticsCategory === 'Total Analisados') categoryMatch = !isFila;
      else if (analyticsCategory === 'FilaH') categoryMatch = isFila;
      else if (analyticsCategory === 'Deferidos') categoryMatch = norm.status === 'deferido';
      else if (analyticsCategory === 'Indeferidos') categoryMatch = norm.status === 'indeferido';
      else if (analyticsCategory === 'Ensino Médio') categoryMatch = norm.solicitacao.toLowerCase().includes('médio');
      else if (analyticsCategory === 'Residência') categoryMatch = norm.solicitacao.toLowerCase().includes('residência');
      else if (analyticsCategory === 'Documentos') categoryMatch = norm.solicitacao.toLowerCase().includes('documento') || norm.solicitacao.toLowerCase().includes('entrega');

      const searchMatch = !searchTerm || norm.searchStr.includes(searchLower);
      return categoryMatch && searchMatch;
    });
  }, [baseFilteredData, analyticsCategory, searchTerm, viewMode]);

  const openAnalytics = (cat: string) => { 
    setAnalyticsCategory(cat); 
    setViewMode('analytics'); 
    setSearchTerm(''); 
  };

  const exportToExcelSintetico = () => {
    if (!metrics) return;
    const wb = XLSX.utils.book_new();
    const resumo = [
      { Indicador: 'Total Analisados', Valor: metrics.totalAnalises },
      { Indicador: 'Deferidos', Valor: metrics.deferidos },
      { Indicador: 'Indeferidos', Valor: metrics.indeferidos },
      { Indicador: 'Fila H (Triagem)', Valor: metrics.filaH }
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumo), "Resumo");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(metrics.collaboratorStats), "Analistas");
    XLSX.writeFile(wb, `Sintetico_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const exportToExcelAnalitico = () => {
    const rawDataToExport = baseFilteredData.map(d => {
      const { _normalized, ...rest } = d;
      return rest;
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rawDataToExport), "Dados");
    XLSX.writeFile(wb, `Analitico_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  if (isInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#004588]">
        <div className="text-center space-y-4">
          <Loader2 className="animate-spin text-white mx-auto" size={48} />
          <p className="text-white font-black uppercase tracking-widest text-xs">Recuperando Banco de Dados Local...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-[#1e293b]" style={{ backgroundColor: 'rgb(0, 69, 136)' }}>
      <header className="bg-white px-8 py-4 flex flex-col md:flex-row justify-between items-center shadow-lg sticky top-0 z-50 no-print">
        <div className="flex items-center gap-4 cursor-pointer" onClick={() => setViewMode('dashboard')}>
          <img src="https://www.uninove.br/static/img/logo-uninove.png" alt="UNINOVE" className="h-10 object-contain" />
          <div className="flex flex-col">
            <h1 className="text-xl font-black tracking-tight leading-none">Secretaria Digital</h1>
            {isSaving && (
              <span className="text-[8px] font-black text-emerald-500 uppercase flex items-center gap-1 animate-pulse">
                <Save size={8} /> Sincronizando Local
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-2 mt-4 md:mt-0">
          <div className="flex items-center bg-slate-100 rounded-lg p-1 gap-1">
            <button onClick={exportToExcelSintetico} className="hover:bg-white text-slate-700 px-3 py-1.5 rounded-md font-bold text-[10px] transition-all flex items-center gap-1">
              <FileSpreadsheet size={14} className="text-green-600" /> Sintético
            </button>
            <button onClick={exportToExcelAnalitico} className="hover:bg-white text-slate-700 px-3 py-1.5 rounded-md font-bold text-[10px] transition-all flex items-center gap-1">
              <Download size={14} className="text-blue-600" /> Analítico
            </button>
            <button onClick={() => window.print()} className="hover:bg-white text-slate-700 px-3 py-1.5 rounded-md font-bold text-[10px] transition-all flex items-center gap-1">
              <Printer size={14} className="text-rose-600" /> PDF
            </button>
          </div>

          <div className="w-px h-8 bg-slate-200 mx-2 hidden md:block"></div>

          {viewMode === 'dashboard' ? (
            <label className="flex items-center gap-2 bg-[#0284c7] hover:bg-[#0369a1] text-white px-4 py-2 rounded-lg font-bold text-[11px] cursor-pointer shadow-sm transition-all active:scale-95">
              {loading ? <Loader2 className="animate-spin" size={14} /> : <Search size={14} />} Importar Planilha
              <input type="file" className="hidden" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} disabled={loading} />
            </label>
          ) : (
            <button onClick={() => setViewMode('dashboard')} className="flex items-center gap-2 bg-slate-800 text-white px-4 py-2 rounded-lg font-bold text-[11px] shadow-sm transition-all">
              <ArrowLeft size={14} /> Voltar ao Painel
            </button>
          )}
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto p-6 space-y-6 print:p-0 print:bg-white">
        {viewMode === 'dashboard' ? (
          <>
            <section className="bg-white/95 backdrop-blur p-6 rounded-2xl shadow-xl no-print">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 items-end">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase mb-1 block">Campus</label>
                  <select className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-semibold" value={selectedCampus} onChange={(e) => { setSelectedCampus(e.target.value); setSelectedCollaborator('Todos'); }}>
                    <option value="Todos">Todos os Campi</option>
                    {availableCampuses.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase mb-1 block">Analista</label>
                  <select className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-semibold" value={selectedCollaborator} onChange={(e) => setSelectedCollaborator(e.target.value)}>
                    <option value="Todos">Todos os Analistas</option>
                    {availableCollaborators.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase mb-1 block">Início</label>
                  <input type="date" className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm" value={dateRange.start} onChange={(e) => setDateRange(p => ({ ...p, start: e.target.value }))} />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase mb-1 block">Fim</label>
                  <input type="date" className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm" value={dateRange.end} onChange={(e) => setDateRange(p => ({ ...p, end: e.target.value }))} />
                </div>
                <button onClick={handleResetFilters} className="w-full border border-slate-200 text-slate-600 px-3 py-2 rounded-lg font-bold text-sm hover:bg-slate-50 flex items-center justify-center gap-2 transition-all">
                  <FilterX size={14} /> Limpar Filtros
                </button>
                <button onClick={handleClear} className="w-full border border-rose-100 text-rose-600 px-3 py-2 rounded-lg font-bold text-sm hover:bg-rose-50 flex items-center justify-center gap-2 transition-all">
                  <Trash2 size={14} /> Limpar Base
                </button>
              </div>
            </section>

            {metrics && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <KpiCard title="Total Analisados" value={metrics.totalAnalises} sub="Analisados" icon={FileText} color="blue" onClick={() => openAnalytics('Total Analisados')} />
                  <KpiCard title="Deferidos" value={metrics.deferidos} sub="Processos Aprovados" icon={CheckCircle} color="green" onClick={() => openAnalytics('Deferidos')} />
                  <KpiCard title="Indeferidos" value={metrics.indeferidos} sub="Processos Recusados" icon={XCircle} color="red" onClick={() => openAnalytics('Indeferidos')} />
                  <KpiCard title="Fila H (Triagem)" value={metrics.filaH} sub="Atendimentos" icon={Clock} color="amber" onClick={() => openAnalytics('FilaH')} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <KpiCard title="Ensino Médio" value={metrics.ensinoMedio} sub={`${metrics.totalAnalises > 0 ? ((metrics.ensinoMedio / metrics.totalAnalises) * 100).toFixed(1) : 0}% do Total`} icon={GraduationCap} color="indigo" onClick={() => openAnalytics('Ensino Médio')} />
                  <KpiCard title="Residência" value={metrics.residencia} sub={`${metrics.totalAnalises > 0 ? ((metrics.residencia / metrics.totalAnalises) * 100).toFixed(1) : 0}% do Total`} icon={Home} color="orange" onClick={() => openAnalytics('Residência')} />
                  <KpiCard title="Documentos" value={metrics.documentos} sub={`${metrics.totalAnalises > 0 ? ((metrics.documentos / metrics.totalAnalises) * 100).toFixed(1) : 0}% do Total`} icon={FileCheck} color="teal" onClick={() => openAnalytics('Documentos')} />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print:block">
                  <div className="bg-white p-6 rounded-2xl shadow-xl h-[400px] print:h-auto print:mb-6">
                    <h3 className="text-[10px] font-black mb-6 flex items-center gap-2 uppercase text-slate-400 tracking-widest">
                      <div className="w-1 h-3 bg-blue-600 rounded-full"></div> Curva de Produtividade Diária
                    </h3>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={metrics.dailyStats}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="date" tick={{fontSize: 10}} tickFormatter={formatDateBR} />
                          <YAxis tick={{fontSize: 10}} />
                          <Tooltip labelFormatter={formatDateBR} />
                          <Bar dataKey="total" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Volume" barSize={30} />
                          <Line type="monotone" dataKey="total" stroke="#1e40af" strokeWidth={2} dot={false} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="bg-white p-6 rounded-2xl shadow-xl h-[400px] print:h-auto">
                    <h3 className="text-[10px] font-black mb-6 flex items-center gap-2 uppercase text-slate-400 tracking-widest">
                      <div className="w-1 h-3 bg-emerald-600 rounded-full"></div> Qualidade por Período
                    </h3>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={metrics.dailyStats}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="date" tick={{fontSize: 10}} tickFormatter={formatDateBR} />
                          <YAxis tick={{fontSize: 10}} />
                          <Tooltip labelFormatter={formatDateBR} />
                          <Bar dataKey="deferidos" stackId="a" fill="#10b981" name="Deferidos" />
                          <Bar dataKey="indeferidos" stackId="a" fill="#ef4444" name="Indeferidos" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-2xl shadow-xl overflow-hidden print:shadow-none">
                  <h3 className="text-[10px] font-black mb-6 text-slate-400 uppercase tracking-widest text-center">Produção por Analista</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-slate-100">
                          <th className="pb-4 px-4 text-[9px] font-black text-slate-400 uppercase">Analista / Unidade</th>
                          <th className="pb-4 px-4 text-[9px] font-black text-slate-400 uppercase text-center">Total</th>
                          <th className="pb-4 px-4 text-[9px] font-black text-slate-400 uppercase text-center">Eficiência (%)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {metrics.collaboratorStats.map((col, idx) => (
                          <tr key={idx} className="hover:bg-slate-50 transition-colors">
                            <td className="py-4 px-4 text-sm font-bold text-slate-700">
                              {col.name} <span className="block text-[9px] text-slate-400 uppercase">{col.unidade}</span>
                            </td>
                            <td className="py-4 px-4 text-sm font-black text-slate-900 text-center">{col.total}</td>
                            <td className="py-4 px-4 text-center">
                              <span className={`inline-block px-3 py-1 rounded-full text-[10px] font-black ${col.taxaAprovacao >= 70 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                {col.taxaAprovacao.toFixed(1)}%
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
            {data.length === 0 && (
              <div className="flex flex-col items-center justify-center py-40 bg-white/5 rounded-[40px] border-4 border-dashed border-white/10 text-white animate-pulse">
                <LayoutDashboard size={80} className="mb-6 opacity-20" />
                <p className="font-black text-2xl tracking-tighter uppercase">Importe os dados da "Base" para analisar</p>
                <p className="text-white/40 text-[10px] mt-2 uppercase tracking-widest">Os dados serão salvos permanentemente neste navegador</p>
              </div>
            )}
          </>
        ) : (
          <section className="bg-white p-8 rounded-2xl shadow-xl space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b pb-6 no-print gap-4">
              <h2 className="text-3xl font-black text-slate-900 tracking-tighter uppercase">{analyticsCategory} ({analyticsData.length})</h2>
              <div className="relative w-full md:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input 
                  type="text" 
                  placeholder="Pesquisa instantânea..." 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-3 text-sm focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all" 
                  value={searchTerm} 
                  onChange={(e) => setSearchTerm(e.target.value)} 
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="border-b border-slate-100">
                  <tr>
                    <th className="pb-4 px-4 text-[10px] font-black text-slate-400 uppercase">Protocolo</th>
                    <th className="pb-4 px-4 text-[10px] font-black text-slate-400 uppercase">Analista</th>
                    <th className="pb-4 px-4 text-[10px] font-black text-slate-400 uppercase">Solicitação</th>
                    <th className="pb-4 px-4 text-[10px] font-black text-slate-400 uppercase text-center">Data</th>
                    <th className="pb-4 px-4 text-[10px] font-black text-slate-400 uppercase text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {analyticsData.slice(0, displayLimit).map((row, idx) => {
                    const norm = row._normalized;
                    return (
                      <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-4 px-4">
                          <span className="text-xs font-black text-indigo-700 bg-indigo-50 px-2 py-1 rounded uppercase">{norm.protocolo || 'S/N'}</span>
                        </td>
                        <td className="py-4 px-4 text-sm font-bold">
                          {norm.nome} 
                          <span className="block text-[9px] text-slate-400 uppercase">{norm.unidade}</span>
                        </td>
                        <td className="py-4 px-4 text-[10px] uppercase font-medium max-w-[300px] truncate">{norm.solicitacao}</td>
                        <td className="py-4 px-4 text-center text-xs font-bold text-slate-500">{formatDateBR(norm.date)}</td>
                        <td className="py-4 px-4 text-center">
                          <span className={`px-2 py-1 rounded text-[9px] font-black uppercase ${norm.status === 'deferido' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                            {norm.status || 'TRIAGEM'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              
              {analyticsData.length > displayLimit && (
                <div className="py-8 text-center no-print">
                  <button 
                    onClick={() => setDisplayLimit(p => p + 200)}
                    className="bg-slate-900 text-white px-8 py-3 rounded-full font-bold text-xs hover:scale-105 transition-all shadow-lg flex items-center gap-2 mx-auto"
                  >
                    Carregar mais resultados ({analyticsData.length - displayLimit} restantes)
                  </button>
                </div>
              )}

              {analyticsData.length === 0 && (
                <div className="py-20 text-center text-slate-400 font-bold uppercase text-xs">
                  Nenhum registro encontrado para estes filtros.
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      <footer className="text-center py-10 text-white/30 text-[9px] font-black uppercase tracking-[5px] no-print">
        UNINOVE SECRETARIA DIGITAL &copy; {new Date().getFullYear()}
      </footer>

      <style dangerouslySetInnerHTML={{ __html: `
        @media print {
          body { background-color: white !important; }
          .no-print { display: none !important; }
          main { width: 100% !important; max-width: 100% !important; margin: 0 !important; }
          .shadow-xl { box-shadow: none !important; }
        }
      ` }} />
    </div>
  );
};

const KpiCard: React.FC<{title: string, value: number, sub?: string, icon: any, color: string, onClick?: () => void}> = ({ title, value, sub, icon: Icon, color, onClick }) => {
  const colors: any = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    red: 'bg-red-50 text-red-600',
    amber: 'bg-amber-50 text-amber-600',
    indigo: 'bg-indigo-50 text-indigo-600',
    orange: 'bg-orange-50 text-orange-600',
    teal: 'bg-teal-50 text-teal-600',
  };
  return (
    <button onClick={onClick} className="bg-white p-6 rounded-2xl shadow-lg border border-slate-100 relative overflow-hidden group hover:shadow-2xl transition-all text-left w-full active:scale-95">
      <div className="flex justify-between items-start mb-4">
        <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{title}</h4>
        <div className={`p-2 rounded-lg ${colors[color]}`}><Icon size={16} /></div>
      </div>
      <p className="text-4xl font-black text-slate-900 tracking-tighter">{value}</p>
      {sub && <p className="mt-2 text-[10px] font-black text-slate-500 bg-slate-50 inline-block px-2 py-1 rounded border border-slate-100">{sub}</p>}
      <div className="absolute bottom-4 right-4 text-[10px] font-black text-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
        Detalhes <ChevronRight size={10} />
      </div>
    </button>
  );
};

export default App;
