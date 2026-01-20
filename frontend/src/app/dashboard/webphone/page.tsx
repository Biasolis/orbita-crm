'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useWebphone } from '@/contexts/WebphoneContext';
import styles from './page.module.css';
import { Phone, Mic, MicOff, PhoneOff, Delete, History, User, Voicemail, ArrowUpRight, ArrowDownLeft, Clock } from 'lucide-react';
import { callService, CallLog } from '@/services/calls';

function WebphoneContent() {
  const searchParams = useSearchParams();
  const initialNumber = searchParams.get('number');
  
  const { 
    dialNumber, setDialNumber, status, inCall, isMuted, duration, formatTime,
    handleCall, handleHangup: contextHangup, toggleMute, handleDigit 
  } = useWebphone();

  const [history, setHistory] = useState<CallLog[]>([]);

  // Carrega número da URL se existir e não estiver em chamada
  useEffect(() => {
    if (initialNumber && !inCall) {
        // Limpa formatação visual se vier da URL
        setDialNumber(initialNumber); 
    }
  }, [initialNumber, inCall, setDialNumber]);

  useEffect(() => { fetchHistory(); }, []);

  async function fetchHistory() {
    try {
      const data = await callService.getHistory();
      setHistory(data);
    } catch (error) { console.error(error); }
  }

  // --- Permite digitar/colar ---
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    // Permite apenas números, *, #, + e espaço/traço para formatação
    if (/^[0-9*#+\-\s]*$/.test(val)) {
        setDialNumber(val);
    }
  };

  const onHangup = async () => {
    if (inCall) {
       await callService.logCall({
         direction: 'outbound',
         status: 'answered', // Em produção, isso viria do evento SIP
         duration: duration,
         phone_number: dialNumber // Envia o número para o back tentar vincular
       });
       setTimeout(fetchHistory, 1000);
    }
    contextHangup();
  };

  return (
    <div className={styles.container}>
      <div className={styles.phonePanel}>
        <div className={`${styles.statusDisplay} ${inCall ? styles.statusActive : ''}`}>
          <div className={`w-2 h-2 rounded-full ${inCall ? 'bg-green-500 animate-pulse' : 'bg-slate-400'}`}></div>
          <span className="font-semibold text-sm uppercase tracking-wider">
            {inCall ? `Em chamada • ${formatTime(duration)}` : status}
          </span>
        </div>

        <div className={styles.inputArea}>
          {/* Input editável */}
          <input 
            type="text" 
            value={dialNumber} 
            onChange={handleInputChange} // <--- Permite digitar
            className={styles.displayInput} 
            placeholder="Digite ou cole..." 
            autoFocus
          />
          {dialNumber && !inCall && (
            <button onClick={() => setDialNumber(prev => prev.slice(0, -1))} className={styles.deleteBtn}>
              <Delete size={24} />
            </button>
          )}
        </div>

        <div className={styles.keypad}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, '*', 0, '#'].map((k) => (
            <button key={k} onClick={() => handleDigit(k.toString())} className={styles.key}>{k}</button>
          ))}
        </div>

        <div className={styles.actions}>
           <button onClick={toggleMute} className={`${styles.actionBtn} ${isMuted ? styles.btnActive : ''}`}>
             {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
           </button>

           {inCall ? (
             <button onClick={onHangup} className={`${styles.callBtn} ${styles.hangupBtn}`}>
               <PhoneOff size={32} fill="currentColor" />
             </button>
           ) : (
             <button onClick={handleCall} className={`${styles.callBtn} ${styles.dialBtn}`}>
               <Phone size={32} fill="currentColor" />
             </button>
           )}
           
           <button className={styles.actionBtn}><Voicemail size={24} /></button>
        </div>
      </div>
      
      <div className={styles.infoPanel}>
         <div className="flex items-center gap-2 mb-6 text-slate-800 border-b pb-4 border-slate-100">
            <History size={20} className="text-slate-400" />
            <h3 className="font-bold text-lg">Histórico Recente</h3>
         </div>
         
         <div className={styles.historyList}>
            {history.length === 0 ? (
                <p className="text-center text-slate-400 mt-10 text-sm">Nenhuma chamada recente.</p>
            ) : (
                history.map((call) => (
                    <div key={call.id} className={styles.historyItem} onClick={() => setDialNumber(call.contact_phone || (call as any).dialed_number)}>
                        <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold 
                                ${call.status === 'missed' ? 'bg-red-50 text-red-500' : 'bg-blue-50 text-blue-500'}`}>
                                {call.direction === 'outbound' ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
                            </div>
                            <div>
                                {/* Prioriza o Nome do Contato, se não, mostra o número */}
                                <p className="font-semibold text-slate-700">
                                    {call.contact_name || (call as any).dialed_number || 'Desconhecido'}
                                </p>
                                <div className="flex items-center gap-2 text-xs text-slate-400">
                                    <span>{new Date(call.started_at).toLocaleDateString()}</span>
                                    <span>{new Date(call.started_at).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                                </div>
                            </div>
                        </div>
                        <div className="flex flex-col items-end">
                             <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase 
                                ${call.status === 'missed' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
                                {call.status === 'missed' ? 'Perdida' : 'Atendida'}
                             </span>
                             {call.duration > 0 && (
                                 <span className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                                    <Clock size={10} /> {Math.floor(call.duration / 60)}:{String(call.duration % 60).padStart(2,'0')}
                                 </span>
                             )}
                        </div>
                    </div>
                ))
            )}
         </div>
      </div>
    </div>
  );
}

export default function WebphonePage() {
  return (
    <Suspense fallback={<div>Carregando...</div>}>
      <WebphoneContent />
    </Suspense>
  );
}