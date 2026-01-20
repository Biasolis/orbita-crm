'use client';

import React from 'react';
import { useWebphone } from '@/contexts/WebphoneContext';
import { Phone, Mic, MicOff, PhoneOff, Minimize2, X, History, User } from 'lucide-react';

export default function Softphone() {
  // Consome tudo do contexto global
  const { 
    isOpen, setIsOpen, 
    status, dialNumber, 
    inCall, isMuted, 
    handleCall, handleHangup, toggleMute, handleDigit 
  } = useWebphone();

  if (!isOpen) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[9999] w-[320px] bg-slate-900/95 backdrop-blur-md text-white rounded-2xl shadow-2xl border border-slate-700 overflow-hidden animate-in slide-in-from-bottom-5 fade-in duration-200 font-sans">
      
      {/* Header do Widget */}
      <div className="flex justify-between items-center p-4 bg-slate-800/50 border-b border-slate-700">
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${inCall ? 'bg-green-500 animate-pulse' : 'bg-emerald-400'}`}></span>
          <span className="text-xs font-bold tracking-wide text-slate-300 uppercase">{status}</span>
        </div>
        <div className="flex items-center gap-1">
          <button 
            onClick={() => setIsOpen(false)} 
            className="text-slate-400 hover:text-white transition-colors p-1 hover:bg-slate-700 rounded"
            title="Minimizar"
          >
            <Minimize2 size={18} />
          </button>
          <button 
            onClick={() => setIsOpen(false)} 
            className="text-slate-400 hover:text-red-400 transition-colors p-1 hover:bg-slate-700 rounded"
            title="Fechar"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Corpo do Telefone */}
      <div className="p-6 flex flex-col items-center relative">
         
         {/* Visor */}
         <input 
            type="text" 
            readOnly
            value={dialNumber}
            className="w-full bg-transparent text-center text-3xl font-light text-white outline-none mb-6 border-b border-slate-700 pb-2 placeholder-slate-600 tracking-widest"
            placeholder="..."
         />
         
         {/* Teclado */}
         <div className="grid grid-cols-3 gap-3 w-full mb-8">
           {[1, 2, 3, 4, 5, 6, 7, 8, 9, '*', 0, '#'].map((k) => (
             <button 
                key={k}
                onClick={() => handleDigit(k.toString())}
                className="h-10 w-full rounded-lg bg-slate-800/80 hover:bg-slate-700 text-lg font-medium text-slate-200 transition-all active:scale-95 shadow-sm border border-slate-700/50"
             >
               {k}
             </button>
           ))}
         </div>

         {/* Ações */}
         <div className="flex items-center gap-6">
             <button 
               onClick={toggleMute}
               className={`p-4 rounded-full transition-all border ${isMuted ? 'bg-white text-slate-900 border-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'}`}
               title="Mute"
             >
               {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
             </button>

             {inCall ? (
               <button 
                 onClick={handleHangup}
                 className="bg-red-500 p-5 rounded-full shadow-lg shadow-red-900/40 hover:bg-red-600 transition-transform hover:scale-105 active:scale-95 border-4 border-slate-900"
               >
                 <PhoneOff size={28} fill="currentColor" />
               </button>
             ) : (
               <button 
                 onClick={handleCall}
                 className="bg-green-500 p-5 rounded-full shadow-lg shadow-green-900/40 hover:bg-green-600 transition-transform hover:scale-105 active:scale-95 border-4 border-slate-900"
               >
                 <Phone size={28} fill="currentColor" />
               </button>
             )}
         </div>

         {/* Histórico Rápido (Opcional) */}
         <div className="mt-6 w-full pt-4 border-t border-slate-700/50">
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                <History size={12} />
                <span>Recentes</span>
            </div>
            <div className="flex items-center justify-between p-2 hover:bg-slate-800/50 rounded cursor-pointer transition-colors group">
                <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center text-slate-400 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                        <User size={12} />
                    </div>
                    <span className="text-sm text-slate-300">Leonardo Biasoli</span>
                </div>
                <span className="text-[10px] text-slate-500">14:30</span>
            </div>
         </div>
      </div>
    </div>
  );
}