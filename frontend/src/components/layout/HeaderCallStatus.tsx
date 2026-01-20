'use client';

import { useWebphone } from '@/contexts/WebphoneContext';
import { useRouter } from 'next/navigation';
import { Phone } from 'lucide-react';

export default function HeaderCallStatus() {
  const { inCall, duration, formatTime } = useWebphone();
  const router = useRouter();

  // Se não estiver em chamada, não mostra nada
  if (!inCall) return null;

  return (
    <button 
      onClick={() => router.push('/dashboard/webphone')}
      className="flex items-center gap-2 bg-green-50 text-green-700 px-3 py-1.5 rounded-full border border-green-200 hover:bg-green-100 transition-all mr-4 shadow-sm animate-pulse cursor-pointer"
      title="Voltar para a chamada ativa"
    >
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
        <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
      </span>
      <Phone size={14} fill="currentColor" />
      <span className="text-sm font-bold font-mono tracking-wide">
        {formatTime(duration)}
      </span>
    </button>
  );
}