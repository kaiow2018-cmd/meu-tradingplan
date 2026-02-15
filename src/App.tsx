import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  LayoutDashboard, 
  Calendar as CalendarIcon, 
  LineChart as LineChartIcon, 
  BrainCircuit, 
  ScrollText, 
  Wallet, 
  Plus, 
  ChevronRight, 
  ChevronLeft,
  CheckCircle2, 
  Send, 
  Save,
  X, 
  Image as ImageIcon, 
  Loader2, 
  Target, 
  Calculator, 
  ShieldAlert 
} from 'lucide-react';
import { 
  ComposedChart, 
  Line, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell, 
  Area, 
  LineChart 
} from 'recharts';
import { createClient } from '@supabase/supabase-js';
import { GoogleGenAI } from "@google/genai";

// --- Configuration & Constants ---
const SUPABASE_URL = "https://sdohjalretuuzuquybqu.supabase.co";
const SUPABASE_KEY = "sb_publishable_8feqw2guTEGp3TMSLQoXCg_m3D8uhf0";

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const apiKey = process.env.API_KEY;
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;



// --- Types ---
interface WalletType {
  id: string;
  name: string;
  initial_capital: number;
  currency: 'BRL' | 'USD' | 'EUR';
}

interface Trade {
  id: string;
  asset: string;
  result: number;
  risk?: number; 
  date: string; 
  direction: 'LONG' | 'SHORT';
  notes: string;
  image_url?: string;
  tradingview_url?: string;
  wallet_id: string;
}

interface TradingPlan {
  id?: string;
  wallet_id?: string;
  max_loss: number;
  daily_goal: number;
  assets: string;
  setups: string;
  rules: string;
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

// --- Utils ---
const formatCurrency = (value: number, currency: string) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: currency,
  }).format(value);
};

const fileToGenerativePart = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const base64Data = base64String.split(',')[1];
      resolve(base64Data);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// --- Components ---

// 1. Metric Card
const MetricCard = ({ title, value, subtext, color = "text-white" }: { title: string, value: string, subtext?: string, color?: string }) => (
  <div className="bg-slate-900/40 backdrop-blur-md border border-slate-800 rounded-[30px] p-6 flex flex-col justify-between shadow-lg hover:shadow-violet-900/10 hover:border-slate-700 transition-all duration-300">
    <h3 className="text-slate-400 text-xs font-bold uppercase tracking-wider">{title}</h3>
    <div className="mt-2">
      <div className={`text-2xl font-bold ${color}`}>{value}</div>
      {subtext && <div className="text-slate-500 text-xs mt-1 font-medium">{subtext}</div>}
    </div>
  </div>
);

// 2. Sidebar
const Sidebar = ({ activeTab, setActiveTab }: { activeTab: string, setActiveTab: (t: string) => void }) => {
  const menuItems = [
    { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    { id: 'calendar', icon: CalendarIcon, label: 'Calendário' },
    { id: 'simulator', icon: LineChartIcon, label: 'Simulador' },
    { id: 'coach', icon: BrainCircuit, label: 'Coach IA' },
    { id: 'plan', icon: ScrollText, label: 'Plano de Trade' },
    { id: 'wallets', icon: Wallet, label: 'Carteiras' },
  ];

  return (
    <div className="h-full w-[80px] md:w-[240px] flex-shrink-0 flex flex-col bg-[#020617] border-r border-slate-800/50 p-4 transition-all duration-300 z-20">
      <div className="flex items-center gap-3 mb-10 px-2 justify-center md:justify-start">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-900/20">
          <span className="font-bold text-white">E</span>
        </div>
        <span className="text-xl font-bold tracking-tight text-white hidden md:block">EquityFlow</span>
      </div>

      <nav className="flex-1 space-y-2">
        {menuItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`w-full flex items-center gap-4 px-3 py-3 rounded-xl transition-all duration-200 group relative justify-center md:justify-start ${
              activeTab === item.id 
                ? 'bg-violet-600/10 text-violet-400 border border-violet-500/20' 
                : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900'
            }`}
          >
            <item.icon size={20} className={activeTab === item.id ? 'text-violet-400' : 'text-slate-500 group-hover:text-slate-300'} />
            <span className="font-medium text-sm hidden md:block">{item.label}</span>
            {activeTab === item.id && (
                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-violet-500 rounded-l-full hidden md:block"></div>
            )}
          </button>
        ))}
      </nav>
    </div>
  );
};

// 3. Trade Modal
const TradeModal = ({ isOpen, onClose, onSave }: { isOpen: boolean, onClose: () => void, onSave: (t: Partial<Trade>) => void, plan: TradingPlan | null }) => {
  const [formData, setFormData] = useState<Partial<Trade>>({
    asset: '',
    result: 0,
    risk: 0, 
    direction: 'LONG',
    date: new Date().toISOString().split('T')[0],
    notes: '',
    tradingview_url: ''
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const analyzeImage = async () => {
    if (!imageFile) return;
    if (!ai) { alert("Configure a API Key no .env"); return; }
    
    setIsAnalyzing(true);
    try {
      const prompt = `Analise este gráfico de trade. Retorne JSON: { "asset": "SYMBOL", "direction": "LONG/SHORT", "result": number }`;
      const filePart = { inlineData: { data: await fileToGenerativePart(imageFile), mimeType: imageFile.type } };
      
      const result = await ai.models.generateContent({
        model: "gemini-2.5-flash-image",
        contents: { parts: [{ text: prompt }, filePart] }
      });
      
      const raw = result.text ?? "";
      const text = raw.replace(/```json/g, "").replace(/```/g, "").trim();
      
      const data = JSON.parse(text);
      setFormData(prev => ({ ...prev, ...data }));
    } catch (e) { console.error(e); alert("Erro na análise IA"); } 
    finally { setIsAnalyzing(false); }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in zoom-in duration-200">
      <div className="bg-[#0f172a] border border-slate-700 w-full max-w-2xl rounded-[30px] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-[#1e293b]/50">
          <h2 className="text-xl font-bold text-white flex items-center gap-2"><Plus className="text-violet-500" /> Nova Operação</h2>
          <button onClick={onClose}><X size={24} className="text-slate-400 hover:text-white" /></button>
        </div>
        <div className="p-6 overflow-y-auto space-y-6">
          <div className="bg-slate-900/50 rounded-2xl p-4 border border-dashed border-slate-700 flex gap-4 items-center">
             <div className="flex-1">
                <input type="file" onChange={handleImageChange} className="hidden" id="upload" accept="image/*" />
                <label htmlFor="upload" className="flex items-center gap-3 cursor-pointer p-3 bg-slate-800 rounded-xl hover:bg-slate-700 transition">
                    <ImageIcon size={20} className="text-slate-400"/>
                    <span className="text-sm text-slate-300">{imageFile ? imageFile.name : "Carregar Print (Opcional)"}</span>
                </label>
             </div>
             {imageFile && (
                 <button onClick={analyzeImage} disabled={isAnalyzing} className="px-4 py-2 bg-violet-600 rounded-xl text-white font-bold text-xs flex items-center gap-2">
                    {isAnalyzing ? <Loader2 className="animate-spin" size={14}/> : <BrainCircuit size={14}/>} IA Auto-Fill
                 </button>
             )}
          </div>
          
          <div className="grid grid-cols-2 gap-4">
             <input value={formData.asset} onChange={e => setFormData({...formData, asset: e.target.value.toUpperCase()})} placeholder="ATIVO (Ex: EURUSD)" className="bg-slate-950 border border-slate-700 rounded-xl p-3 text-white font-bold focus:border-violet-500 outline-none" />
             <input type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} className="bg-slate-950 border border-slate-700 rounded-xl p-3 text-white focus:border-violet-500 outline-none" />
             <input type="number" value={formData.result} onChange={e => setFormData({...formData, result: Number(e.target.value)})} placeholder="Resultado" className={`bg-slate-950 border rounded-xl p-3 font-bold outline-none ${Number(formData.result) >= 0 ? 'text-emerald-400 border-emerald-900/30' : 'text-red-400 border-red-900/30'}`} />
             <input type="number" value={formData.risk} onChange={e => setFormData({...formData, risk: Number(e.target.value)})} placeholder="Risco ($)" className="bg-slate-950 border border-slate-700 rounded-xl p-3 text-white outline-none" />
          </div>
          <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setFormData({...formData, direction: 'LONG'})} className={`p-3 rounded-xl font-bold text-sm ${formData.direction === 'LONG' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'}`}>LONG</button>
                <button onClick={() => setFormData({...formData, direction: 'SHORT'})} className={`p-3 rounded-xl font-bold text-sm ${formData.direction === 'SHORT' ? 'bg-red-600 text-white' : 'bg-slate-800 text-slate-400'}`}>SHORT</button>
          </div>
          <textarea value={formData.notes} onChange={e => setFormData({...formData, notes: e.target.value})} placeholder="Notas..." className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-slate-300 h-20 resize-none outline-none" />
        </div>
        <div className="p-6 border-t border-slate-800 bg-[#1e293b]/30 flex justify-end gap-3">
          <button onClick={onClose} className="px-6 py-3 rounded-xl text-slate-400 font-bold hover:bg-slate-800">Cancelar</button>
          <button onClick={() => onSave({ ...formData, image_url: imagePreview || undefined })} className="px-8 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-white font-bold flex items-center gap-2"><CheckCircle2 size={18} /> Salvar</button>
        </div>
      </div>
    </div>
  );
};

// --- VIEWS ---

// 1. DASHBOARD
const Dashboard = ({ trades, wallet, onNewTrade }: { trades: Trade[], wallet: WalletType | null, onNewTrade: () => void }) => {
    if(!wallet) return <div className="p-10 text-center text-slate-500">Crie uma carteira para começar.</div>;

    const stats = useMemo(() => {
        let balance = wallet.initial_capital;
        let wins = 0, losses = 0;
        // Ordenar trades por data
        const data = [...trades].sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime()).map(t => {
            balance += t.result;
            if(t.result > 0) wins++; else if(t.result < 0) losses++;
            return { date: t.date, balance, result: t.result };
        });
        
        // Add start point if empty or needed for chart look
        if(data.length === 0) data.push({ date: 'Início', balance: wallet.initial_capital, result: 0 });
        else if(data.length > 0) {
             // Optional: Prepend initial state
             // data.unshift({ date: 'Início', balance: wallet.initial_capital, result: 0 });
        }
        
        return {
            balance,
            totalResult: balance - wallet.initial_capital,
            winRate: trades.length ? ((wins/trades.length)*100).toFixed(1) : 0,
            chartData: data,
            wins, losses
        };
    }, [trades, wallet]);

    return (
        <div className="space-y-6 h-full overflow-y-auto pb-20 pr-2">
            <div className="flex justify-between items-center">
                 <h2 className="text-2xl font-bold text-white">Dashboard <span className="text-slate-500 text-sm font-normal">| {wallet.name}</span></h2>
                 <button onClick={onNewTrade} className="bg-emerald-600 text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-emerald-900/20 hover:scale-105 transition-transform"><Plus size={18}/> Novo Trade</button>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <MetricCard title="Patrimônio" value={formatCurrency(stats.balance, wallet.currency)} color="text-violet-400" />
                <MetricCard title="Taxa de Acerto" value={`${stats.winRate}%`} subtext={`${stats.wins}W - ${stats.losses}L`} color={Number(stats.winRate) > 50 ? "text-emerald-400" : "text-amber-400"} />
                <MetricCard title="Resultado Total" value={(stats.totalResult >= 0 ? "+" : "") + formatCurrency(stats.totalResult, wallet.currency)} color={stats.totalResult >= 0 ? "text-emerald-400" : "text-red-400"} />
                <MetricCard title="Total Trades" value={trades.length.toString()} color="text-blue-400" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-slate-900/40 border border-slate-800 rounded-[30px] p-6 h-[400px]">
                     <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={stats.chartData}>
                             <defs>
                                <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3}/><stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/></linearGradient>
                             </defs>
                             <CartesianGrid stroke="#1e293b" vertical={false} strokeDasharray="3 3"/>
                             <XAxis dataKey="date" hide />
                             <Tooltip contentStyle={{backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px'}} />
                             <Area type="monotone" dataKey="balance" stroke="none" fill="url(#grad)" />
                             <Line type="monotone" dataKey="balance" stroke="#8b5cf6" strokeWidth={3} dot={false} />
                             <Bar dataKey="result" barSize={4} fill="#64748b">
                                {stats.chartData.map((e, i) => <Cell key={i} fill={e.result >= 0 ? '#10b981' : '#ef4444'} />)}
                             </Bar>
                        </ComposedChart>
                     </ResponsiveContainer>
                </div>
                <div className="bg-slate-900/40 border border-slate-800 rounded-[30px] p-6 flex flex-col items-center justify-center">
                     <div className="text-sm text-slate-400 mb-4">Distribuição de Resultados</div>
                     <ResponsiveContainer width="100%" height={200}>
                         <PieChart>
                             <Pie data={[{name:'Win', value:stats.wins, color:'#10b981'}, {name:'Loss', value:stats.losses, color:'#ef4444'}]} innerRadius={60} outerRadius={80} dataKey="value" stroke="none">
                                {[{name:'Win', value:stats.wins, color:'#10b981'}, {name:'Loss', value:stats.losses, color:'#ef4444'}].map((e,i) => <Cell key={i} fill={e.color} />)}
                             </Pie>
                             <Tooltip />
                         </PieChart>
                     </ResponsiveContainer>
                </div>
            </div>
        </div>
    );
};

// 2. CALENDAR VIEW (FULL)
const CalendarView = ({ trades, wallet, onNewTrade }: { trades: Trade[], wallet: WalletType | null, onNewTrade: () => void }) => {
    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const [currentDate, setCurrentDate] = useState(new Date());

    if (!wallet) return <div className="p-10 text-center text-slate-500">Selecione uma carteira.</div>;

    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDayOfMonth = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    const calendarDays: (number | null)[] = [];
    for (let i = 0; i < firstDayOfMonth; i++) calendarDays.push(null);
    for (let i = 1; i <= daysInMonth; i++) calendarDays.push(i);
    while (calendarDays.length % 7 !== 0) calendarDays.push(null);

    const weeks = [];
    for (let i = 0; i < calendarDays.length; i += 7) weeks.push(calendarDays.slice(i, i + 7));

    const currentMonthStr = String(month + 1).padStart(2, '0');
    const currentYearStr = String(year);
    const monthTrades = trades.filter(t => {
       const [tYear, tMonth] = t.date.split('-');
       return tYear === currentYearStr && tMonth === currentMonthStr;
    });

    const monthStats = useMemo(() => {
        let wins = 0, losses = 0, breakevens = 0, totalResult = 0;
        monthTrades.forEach(t => {
            totalResult += t.result;
            if (t.result > 0) wins++; else if (t.result < 0) losses++; else breakevens++;
        });
        const totalOps = monthTrades.length;
        return {
            totalOps,
            winRate: totalOps > 0 ? ((wins/totalOps)*100).toFixed(1) : '0',
            totalResult,
            wins, losses, breakevens,
            avgPerOp: totalOps > 0 ? totalResult / totalOps : 0
        };
    }, [monthTrades]);

    const getDayData = (day: number) => {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const dayTrades = monthTrades.filter(t => t.date === dateStr);
        if (dayTrades.length === 0) return null;
        const result = dayTrades.reduce((acc, t) => acc + t.result, 0);
        return { dateStr, result, count: dayTrades.length };
    };

    const dayDetails = selectedDate ? trades.filter(t => t.date === selectedDate) : [];

    return (
        <div className="h-full flex gap-6 overflow-hidden">
             <div className="flex-1 flex flex-col gap-6 h-full overflow-y-auto pr-2">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-[#1e293b]/40 border border-slate-800 rounded-xl p-4">
                         <div className="text-xs text-slate-400">Resultado Mês</div>
                         <div className={`text-xl font-bold ${monthStats.totalResult >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{formatCurrency(monthStats.totalResult, wallet.currency)}</div>
                    </div>
                    <div className="bg-[#1e293b]/40 border border-slate-800 rounded-xl p-4">
                         <div className="text-xs text-slate-400">Taxa de Acerto</div>
                         <div className="text-xl font-bold text-yellow-400">{monthStats.winRate}%</div>
                    </div>
                     <div className="bg-[#1e293b]/40 border border-slate-800 rounded-xl p-4">
                         <div className="text-xs text-slate-400">Total Trades</div>
                         <div className="text-xl font-bold text-blue-400">{monthStats.totalOps}</div>
                    </div>
                     <div className="bg-[#1e293b]/40 border border-slate-800 rounded-xl p-4">
                         <div className="text-xs text-slate-400">Média/Trade</div>
                         <div className="text-xl font-bold text-slate-200">{formatCurrency(monthStats.avgPerOp, wallet.currency)}</div>
                    </div>
                </div>

                <div className="bg-[#0b1121] border border-slate-800 rounded-[30px] p-6 shadow-2xl flex-1 flex flex-col">
                     <div className="flex items-center justify-between mb-4">
                        <button onClick={() => setCurrentDate(new Date(year, month - 1))} className="p-2 hover:bg-slate-800 rounded-lg text-slate-400"><ChevronLeft size={20}/></button>
                        <h2 className="text-lg font-bold text-white capitalize">{currentDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })}</h2>
                        <button onClick={() => setCurrentDate(new Date(year, month + 1))} className="p-2 hover:bg-slate-800 rounded-lg text-slate-400"><ChevronRight size={20}/></button>
                     </div>
                     <div className="grid grid-cols-7 gap-1 border-b border-slate-800 pb-2 mb-2 text-center text-xs font-bold text-slate-500">
                         {['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'].map(d => <div key={d}>{d}</div>)}
                     </div>
                     <div className="flex-1 overflow-y-auto grid grid-cols-7 gap-1">
                         {weeks.map((week, i) => (
                             <React.Fragment key={i}>
                                {week.map((day, j) => {
                                    const data = day ? getDayData(day) : null;
                                    const isSelected = data && selectedDate === data.dateStr;
                                    return (
                                        <div 
                                            key={`${i}-${j}`} 
                                            onClick={() => day && data && setSelectedDate(data.dateStr)}
                                            className={`
                                                min-h-[80px] p-2 border border-slate-800/40 rounded-lg relative cursor-pointer transition-colors
                                                ${!day ? 'bg-transparent border-transparent cursor-default' : 'bg-[#0f172a] hover:bg-slate-800'}
                                                ${data && data.result > 0 ? 'bg-emerald-900/20 border-emerald-900/50' : ''}
                                                ${data && data.result < 0 ? 'bg-red-900/20 border-red-900/50' : ''}
                                                ${isSelected ? 'ring-2 ring-blue-500' : ''}
                                            `}
                                        >
                                            {day && (
                                                <>
                                                    <span className="text-xs font-bold text-slate-500 block">{day}</span>
                                                    {data && (
                                                        <div className="mt-1">
                                                            <div className={`text-[10px] font-bold ${data.result >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                                                {formatCurrency(data.result, wallet.currency)}
                                                            </div>
                                                            <div className="text-[9px] text-slate-500">{data.count} trades</div>
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    )
                                })}
                             </React.Fragment>
                         ))}
                     </div>
                </div>
             </div>

             {/* Right Panel */}
             <div className="w-[320px] flex-shrink-0 bg-[#050914] border border-slate-800 rounded-[30px] p-4 flex flex-col">
                 {selectedDate ? (
                     <>
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="font-bold text-white">{new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR')}</h3>
                            <div className="flex gap-2">
                                <button onClick={onNewTrade} className="p-2 bg-blue-600 rounded-lg text-white"><Plus size={14}/></button>
                                <button onClick={() => setSelectedDate(null)} className="p-2 hover:bg-slate-800 rounded-lg text-slate-400"><X size={14}/></button>
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto space-y-3">
                            {dayDetails.map(t => (
                                <div key={t.id} className="bg-[#0f172a] p-3 rounded-xl border border-slate-800">
                                    <div className="flex justify-between items-start">
                                        <span className="font-bold text-white text-sm">{t.asset}</span>
                                        <span className={`text-sm font-bold ${t.result >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{formatCurrency(t.result, wallet.currency)}</span>
                                    </div>
                                    <div className="flex items-center gap-2 mt-2">
                                        <span className={`text-[10px] px-2 py-0.5 rounded-full ${t.direction === 'LONG' ? 'bg-emerald-900 text-emerald-300' : 'bg-red-900 text-red-300'}`}>{t.direction}</span>
                                    </div>
                                    {t.image_url && (
                                        <div className="mt-2 h-20 bg-slate-900 rounded-lg overflow-hidden">
                                            <img src={t.image_url} alt="Trade" className="w-full h-full object-cover opacity-80" />
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                     </>
                 ) : (
                    <div className="flex flex-col items-center justify-center h-full text-slate-500">
                        <CalendarIcon size={32} className="mb-2 opacity-30"/>
                        <p className="text-sm">Selecione um dia</p>
                    </div>
                 )}
             </div>
        </div>
    );
};

// 3. SIMULATOR (Monte Carlo)
const Simulator = () => {
    const [config, setConfig] = useState({ capital: 5000, winRate: 50, rr: 2, trades: 50 });
    const [simulations, setSimulations] = useState<any[]>([]);

    const runSimulation = () => {
        const results = [];
        let currentEquity = config.capital;
        const riskPerTrade = config.capital * 0.01; // 1% risk
        
        for(let i=0; i<config.trades; i++) {
            const isWin = Math.random() * 100 <= config.winRate;
            const result = isWin ? riskPerTrade * config.rr : -riskPerTrade;
            currentEquity += result;
            results.push({ trade: i+1, equity: currentEquity });
        }
        setSimulations(results);
    };

    return (
        <div className="h-full flex gap-6">
            <div className="w-80 bg-slate-900/40 border border-slate-800 rounded-[30px] p-6 h-fit">
                <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2"><Calculator size={18} className="text-violet-400"/> Parâmetros</h3>
                <div className="space-y-4">
                    <div>
                        <label className="text-xs font-bold text-slate-500 uppercase">Capital Inicial</label>
                        <input type="number" value={config.capital} onChange={e => setConfig({...config, capital: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white outline-none"/>
                    </div>
                    <div>
                        <label className="text-xs font-bold text-slate-500 uppercase">Taxa de Acerto (%)</label>
                        <input type="number" value={config.winRate} onChange={e => setConfig({...config, winRate: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white outline-none"/>
                    </div>
                    <div>
                        <label className="text-xs font-bold text-slate-500 uppercase">Risco:Retorno (1:?)</label>
                        <input type="number" value={config.rr} onChange={e => setConfig({...config, rr: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white outline-none"/>
                    </div>
                    <button onClick={runSimulation} className="w-full py-3 bg-violet-600 hover:bg-violet-500 rounded-xl font-bold text-white shadow-lg shadow-violet-900/20 transition">Simular Curva</button>
                </div>
            </div>
            
            <div className="flex-1 bg-slate-900/40 border border-slate-800 rounded-[30px] p-6 relative overflow-hidden">
                {simulations.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={simulations}>
                            <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="trade" stroke="#475569" />
                            <YAxis stroke="#475569" domain={['auto', 'auto']} tickFormatter={(v) => `$${v}`} />
                            <Tooltip contentStyle={{backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px'}} />
                            <Line type="step" dataKey="equity" stroke="#8b5cf6" strokeWidth={2} dot={false} />
                        </LineChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-slate-500">
                        Execute uma simulação para ver a projeção
                    </div>
                )}
            </div>
        </div>
    );
};

// 4. COACH AI (Gemini Chat)
const CoachAI = ({ wallet, stats }: { wallet: WalletType | null, stats: any }) => {
    const [messages, setMessages] = useState<ChatMessage[]>([
        { role: 'model', text: `Olá! Sou seu Coach de Trading. Vejo que seu saldo atual é ${wallet ? formatCurrency(wallet.initial_capital, wallet.currency) : '...'} e sua taxa de acerto é de ${stats?.winRate || 0}%. Como posso ajudar a melhorar sua performance hoje?` }
    ]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const sendMessage = async () => {
        if(!input.trim() || !ai) return;
        const userMsg = input;
        setMessages(prev => [...prev, { role: 'user', text: userMsg }]);
        setInput('');
        setIsLoading(true);

        try {
            const prompt = `Contexto: Trader com saldo ${wallet?.initial_capital} e WinRate ${stats?.winRate}%. Responda como um mentor de alta performance (psicologia e técnica). Pergunta: ${userMsg}`;
            const result = await ai.models.generateContent({
                model: "gemini-2.5-flash",
                contents: prompt
            });
            setMessages(prev => [...prev, { role: "model", text: result.text ?? "" }]);
        } catch (e) {
            setMessages(prev => [...prev, { role: 'model', text: "Erro ao conectar com a IA. Verifique sua chave API." }]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

    return (
        <div className="h-full flex flex-col bg-slate-900/40 border border-slate-800 rounded-[30px] overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {messages.map((m, i) => (
                    <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[70%] p-4 rounded-2xl text-sm leading-relaxed ${m.role === 'user' ? 'bg-violet-600 text-white rounded-br-none' : 'bg-slate-800 text-slate-200 rounded-bl-none'}`}>
                            {m.text}
                        </div>
                    </div>
                ))}
                {isLoading && <div className="flex justify-start"><div className="bg-slate-800 p-4 rounded-2xl rounded-bl-none"><Loader2 className="animate-spin text-violet-400" size={20}/></div></div>}
                <div ref={messagesEndRef} />
            </div>
            <div className="p-4 bg-[#0f172a] border-t border-slate-800 flex gap-3">
                <input 
                    value={input} 
                    onChange={e => setInput(e.target.value)} 
                    onKeyDown={e => e.key === 'Enter' && sendMessage()}
                    placeholder="Pergunte sobre sua performance, psicologia ou técnica..." 
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-white focus:border-violet-500 outline-none"
                />
                <button onClick={sendMessage} disabled={isLoading || !ai} className="p-3 bg-violet-600 rounded-xl text-white hover:bg-violet-500 disabled:opacity-50"><Send size={20}/></button>
            </div>
        </div>
    );
};

// 5. TRADING PLAN
const TradingPlanView = ({ plan, wallet, onSave }: { plan: TradingPlan | null, wallet: WalletType | null, onSave: (p: TradingPlan) => void }) => {
    const [localPlan, setLocalPlan] = useState<TradingPlan>(plan || { max_loss: 0, daily_goal: 0, assets: '', setups: '', rules: '' });

    useEffect(() => { if(plan) setLocalPlan(plan); }, [plan]);

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
                 <h2 className="text-2xl font-bold text-white">Plano de Trade <span className="text-sm font-normal text-slate-500">| {wallet?.name}</span></h2>
                 <button onClick={() => onSave(localPlan)} className="bg-emerald-600 text-white px-6 py-2 rounded-xl font-bold flex items-center gap-2 hover:bg-emerald-500"><Save size={18}/> Salvar Plano</button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-slate-900/40 border border-slate-800 rounded-[30px] p-6">
                    <h3 className="text-violet-400 font-bold mb-4 flex items-center gap-2"><ShieldAlert size={20}/> Gestão de Risco</h3>
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs text-slate-500 font-bold uppercase">Meta Diária ($)</label>
                            <input type="number" value={localPlan.daily_goal} onChange={e => setLocalPlan({...localPlan, daily_goal: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-emerald-400 font-bold outline-none"/>
                        </div>
                        <div>
                            <label className="text-xs text-slate-500 font-bold uppercase">Stop Loss Diário ($)</label>
                            <input type="number" value={localPlan.max_loss} onChange={e => setLocalPlan({...localPlan, max_loss: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-red-400 font-bold outline-none"/>
                        </div>
                    </div>
                </div>

                <div className="bg-slate-900/40 border border-slate-800 rounded-[30px] p-6">
                    <h3 className="text-blue-400 font-bold mb-4 flex items-center gap-2"><Target size={20}/> Definições Operacionais</h3>
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs text-slate-500 font-bold uppercase">Ativos Permitidos</label>
                            <input value={localPlan.assets} onChange={e => setLocalPlan({...localPlan, assets: e.target.value})} placeholder="Ex: EURUSD, BTC, XAU" className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white outline-none"/>
                        </div>
                        <div>
                            <label className="text-xs text-slate-500 font-bold uppercase">Setups Válidos</label>
                            <input value={localPlan.setups} onChange={e => setLocalPlan({...localPlan, setups: e.target.value})} placeholder="Ex: Pullback, Rompimento" className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white outline-none"/>
                        </div>
                    </div>
                </div>

                <div className="md:col-span-2 bg-slate-900/40 border border-slate-800 rounded-[30px] p-6">
                    <h3 className="text-slate-200 font-bold mb-4">Regras & Checklist</h3>
                    <textarea value={localPlan.rules} onChange={e => setLocalPlan({...localPlan, rules: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl p-4 text-slate-300 h-32 outline-none resize-none" placeholder="1. Verificar notícias&#10;2. Estou bem emocionalmente?&#10;3. O risco compensa?" />
                </div>
            </div>
        </div>
    );
};

// 6. WALLET MANAGER
const WalletManager = ({ wallets, activeWalletId, onSelect, onCreate }: { wallets: WalletType[], activeWalletId: string, onSelect: (id: string) => void, onCreate: (w: Omit<WalletType, 'id'>) => void }) => {
    const [newWallet, setNewWallet] = useState({ name: '', initial_capital: 1000, currency: 'USD' as const });

    return (
        <div className="max-w-4xl mx-auto space-y-8">
            <h2 className="text-2xl font-bold text-white">Minhas Carteiras</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {wallets.map(w => (
                    <div key={w.id} onClick={() => onSelect(w.id)} className={`cursor-pointer rounded-[30px] p-6 border transition-all ${activeWalletId === w.id ? 'bg-violet-600/20 border-violet-500 shadow-lg shadow-violet-900/20' : 'bg-slate-900/40 border-slate-800 hover:border-slate-600'}`}>
                        <div className="flex justify-between items-start mb-4">
                            <Wallet className={activeWalletId === w.id ? "text-violet-400" : "text-slate-500"} size={24}/>
                            {activeWalletId === w.id && <div className="bg-violet-500 text-white text-[10px] font-bold px-2 py-1 rounded-full">ATIVA</div>}
                        </div>
                        <h3 className="text-lg font-bold text-white">{w.name}</h3>
                        <p className="text-slate-400 text-sm mt-1">Capital Inicial: {formatCurrency(w.initial_capital, w.currency)}</p>
                    </div>
                ))}
            </div>

            <div className="bg-slate-900/40 border border-slate-800 rounded-[30px] p-8 mt-8">
                <h3 className="text-xl font-bold text-white mb-6">Criar Nova Carteira</h3>
                <div className="flex flex-col md:flex-row gap-4 items-end">
                    <div className="flex-1 w-full">
                        <label className="text-xs text-slate-500 font-bold uppercase mb-1 block">Nome da Carteira</label>
                        <input value={newWallet.name} onChange={e => setNewWallet({...newWallet, name: e.target.value})} className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white outline-none" placeholder="Ex: Conta Desafio"/>
                    </div>
                    <div className="w-full md:w-40">
                         <label className="text-xs text-slate-500 font-bold uppercase mb-1 block">Moeda</label>
                         <select value={newWallet.currency} onChange={e => setNewWallet({...newWallet, currency: e.target.value as any})} className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white outline-none">
                             <option value="USD">USD ($)</option>
                             <option value="BRL">BRL (R$)</option>
                             <option value="EUR">EUR (€)</option>
                         </select>
                    </div>
                    <div className="w-full md:w-40">
                        <label className="text-xs text-slate-500 font-bold uppercase mb-1 block">Capital</label>
                        <input type="number" value={newWallet.initial_capital} onChange={e => setNewWallet({...newWallet, initial_capital: Number(e.target.value)})} className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white outline-none"/>
                    </div>
                    <button onClick={() => onCreate(newWallet)} className="px-6 py-3 bg-white text-slate-900 font-bold rounded-xl hover:bg-slate-200 transition">Criar</button>
                </div>
            </div>
        </div>
    );
};

// --- MAIN APP ---

const App = () => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  
  // Data State
  const [wallets, setWallets] = useState<WalletType[]>([]);
  const [activeWalletId, setActiveWalletId] = useState<string>('');
  const [trades, setTrades] = useState<Trade[]>([]);
  const [plan, setPlan] = useState<TradingPlan | null>(null);

  // Computed Active Wallet Object
  const activeWallet = useMemo(() => wallets.find(w => w.id === activeWalletId) || null, [wallets, activeWalletId]);

  // Load Data
  const loadData = async () => {
      try {
          // 1. Wallets
          const { data: wData } = await supabase.from('wallets').select('*');
          if(wData && wData.length > 0) {
              setWallets(wData);
              if(!activeWalletId) setActiveWalletId(wData[0].id);
          } else {
             // Fallback for new users or if table is empty (avoid infinite loading)
             setWallets([]); 
          }

          // 2. Trades & Plan (Only if wallet selected)
          if(activeWalletId) {
              const { data: tData } = await supabase.from('trades').select('*').eq('wallet_id', activeWalletId);
              if(tData) setTrades(tData);

              const { data: pData } = await supabase.from('trading_plans').select('*').eq('wallet_id', activeWalletId).single();
              setPlan(pData || null);
          }
      } catch (e) { console.error(e); } finally { setLoading(false); }
  };

  useEffect(() => { loadData(); }, [activeWalletId]);

  // Actions
  const handleSaveTrade = async (t: Partial<Trade>) => {
      if(!activeWalletId) return;
      const payload = { ...t, wallet_id: activeWalletId, risk: t.risk || 0 };
      const { data, error } = await supabase.from('trades').insert([payload]).select();
      if(data) { setTrades([...trades, data[0]]); setIsModalOpen(false); }
      else alert("Erro ao salvar: " + error?.message);
  };

  const handleSavePlan = async (p: TradingPlan) => {
      if(!activeWalletId) return;
      const payload = { ...p, wallet_id: activeWalletId };
      const { data, error } = await supabase
  .from('trading_plans')
  .upsert(payload)
  .select();
  if (error) throw error;
  if (data) {
    setPlan(data[0]);
    alert("Plano Salvo!");
  }
  
  };

  const handleCreateWallet = async (w: Omit<WalletType, 'id'>) => {
      const { data } = await supabase.from('wallets').insert([w]).select();
      if(data) {
          setWallets([...wallets, data[0]]);
          setActiveWalletId(data[0].id); // Switch to new wallet
      }
  };

  const renderContent = () => {
      if(loading) return <div className="h-full flex items-center justify-center text-slate-500"><Loader2 className="animate-spin mr-2"/> Carregando...</div>;
      
      switch(activeTab) {
          case 'dashboard': return <Dashboard trades={trades} wallet={activeWallet} onNewTrade={() => setIsModalOpen(true)} />;
          case 'calendar': return <CalendarView trades={trades} wallet={activeWallet} onNewTrade={() => setIsModalOpen(true)} />;
          case 'simulator': return <Simulator />;
          case 'coach': return <CoachAI wallet={activeWallet} stats={{winRate: 0}} />; 
          case 'plan': return <TradingPlanView plan={plan} wallet={activeWallet} onSave={handleSavePlan} />;
          case 'wallets': return <WalletManager wallets={wallets} activeWalletId={activeWalletId} onSelect={setActiveWalletId} onCreate={handleCreateWallet} />;
          default: return null;
      }
  };

  return (
    <div className="flex h-screen bg-[#020617] text-slate-200 font-sans overflow-hidden">
      <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />
      <main className="flex-1 flex flex-col h-full relative z-10">
         <div className="h-16 border-b border-slate-800/50 flex items-center justify-between px-6 shrink-0 bg-[#020617]">
             <h1 className="text-xl font-bold text-white capitalize flex items-center gap-2">{activeTab}</h1>
             <div className="flex items-center gap-3">
                 <div className="text-right hidden sm:block">
                     <div className="text-xs text-slate-400">Carteira Atual</div>
                     <div className="text-sm font-bold text-white">{activeWallet?.name || 'Selecione'}</div>
                 </div>
                 <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-violet-500 to-indigo-500 border-2 border-slate-900 shadow-lg cursor-pointer" onClick={() => setActiveTab('wallets')}/>
             </div>
         </div>
         <div className="flex-1 p-4 md:p-8 overflow-hidden">
             {renderContent()}
         </div>
      </main>
      <TradeModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSave={handleSaveTrade} plan={plan} />
    </div>
  );
};

export default App;