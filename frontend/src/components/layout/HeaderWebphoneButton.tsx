'use client';

import { useWebphone } from '@/contexts/WebphoneContext';
import { Phone, PhoneOff } from 'lucide-react';

export default function HeaderWebphoneButton() {
  const { isOpen, setIsOpen, inCall } = useWebphone();

  return (
    <button 
      onClick={() => setIsOpen(!isOpen)}
      className={`relative p-2 rounded-full transition-all duration-200 ${
        isOpen 
          ? 'bg-blue-100 text-blue-600' 
          : 'text-gray-500 hover:bg-gray-100 hover:text-blue-600'
      } ${inCall ? 'bg-green-100 text-green-600 animate-pulse' : ''}`}
      title="Webphone"
    >
      {inCall ? <PhoneOff size={20} /> : <Phone size={20} />}
      
      {/* Indicador de Status (Bolinha) */}
      <span className={`absolute top-2 right-2 w-2 h-2 rounded-full border border-white ${
        inCall ? 'bg-red-500' : 'bg-green-500'
      }`}></span>
    </button>
  );
}