'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useWebphone } from '@/contexts/WebphoneContext';
import { PhoneOff, Mic, MicOff, Maximize2 } from 'lucide-react';

export default function FloatingCallBar() {
  const pathname = usePathname();
  const router = useRouter();
  
  // Consome os dados do Contexto Global
  const { inCall, status, dialNumber, handleHangup, isMuted, toggleMute } = useWebphone();

  // Lógica de Exibição:
  // Só mostra se estiver em chamada (inCall = true) 
  // E NÃO estiver na tela do webphone (pois lá já tem os controles grandes)
  if (!inCall || pathname.includes('/dashboard/webphone')) return null;

  return (
    <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 bg-slate-900 text-white px-6 py-3 rounded-full shadow-2xl z-[100] flex items-center gap-6 animate-in slide-in-from-bottom-10 border border-slate-700">
      
      {/* Info da Chamada */}
      <div className="flex flex-col">
        <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          {status}
        </span>
        <span className="font-medium text-sm">{dialNumber}</span>
      </div>

      {/* Ações Rápidas */}
      <div className="flex items-center gap-3">
        {/* Botão Mute */}
        <button 
          onClick={toggleMute}
          className={`p-2 rounded-full transition-colors ${isMuted ? 'bg-white text-slate-900' : 'bg-slate-800 hover:bg-slate-700'}`}
          title={isMuted ? "Ativar Microfone" : "Mutar"}
        >
          {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
        </button>

        {/* Botão Desligar */}
        <button 
          onClick={handleHangup}
          className="p-2 bg-red-500 rounded-full hover:bg-red-600 shadow-lg shadow-red-900/50 transition-colors"
          title="Desligar"
        >
          <PhoneOff size={18} fill="currentColor" />
        </button>

        <div className="w-px h-8 bg-slate-700 mx-2"></div>

        {/* Botão Voltar para Tela Cheia */}
        <button 
          onClick={() => router.push('/dashboard/webphone')}
          className="flex items-center gap-2 text-sm font-medium hover:text-blue-400 transition-colors"
        >
          <Maximize2 size={16} />
          <span className="hidden sm:inline">Abrir</span>
        </button>
      </div>
    </div>
  );
}