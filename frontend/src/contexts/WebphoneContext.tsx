'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { callService } from '@/services/calls'; // Importamos o serviço para salvar o histórico

interface WebphoneContextType {
  // Controle de Visibilidade (Faltava isso!)
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
  
  // Estados da Chamada
  status: string;
  dialNumber: string;
  setDialNumber: (v: string | ((prev: string) => string)) => void;
  inCall: boolean;
  isMuted: boolean;
  duration: number;
  
  // Ações
  formatTime: (s: number) => string;
  handleCall: () => void;
  handleHangup: () => void;
  toggleMute: () => void;
  handleDigit: (digit: string) => void;
}

const WebphoneContext = createContext<WebphoneContextType>({} as WebphoneContextType);

export const useWebphone = () => useContext(WebphoneContext);

export function WebphoneProvider({ children }: { children: ReactNode }) {
  // Estado de Visibilidade do Widget
  const [isOpen, setIsOpen] = useState(false);

  const [status, setStatus] = useState('Pronto');
  const [dialNumber, setDialNumber] = useState('');
  const [inCall, setInCall] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [duration, setDuration] = useState(0);

  // Lógica do Cronômetro
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (inCall) {
      interval = setInterval(() => {
        setDuration(prev => prev + 1);
      }, 1000);
    } else {
      setDuration(0);
    }
    return () => clearInterval(interval);
  }, [inCall]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Ações de Chamada
  const handleCall = () => {
    if (!dialNumber) return;
    setIsOpen(true); // Garante que o widget abra ao iniciar chamada
    setStatus(`Chamando ${dialNumber}...`);
    setInCall(true);
    setDuration(0);
    
    // Simula conexão (Aqui entraria a lógica SIP/WebRTC real)
    setTimeout(() => setStatus('Em chamada'), 1500);
  };

  const handleHangup = async () => {
    // 1. Salva o Histórico no Banco (Centralizado)
    if (inCall) {
       try {
         await callService.logCall({
           direction: 'outbound',
           status: 'answered', // Em produção, viria do status real SIP
           duration: duration,
           phone_number: dialNumber
         });
         console.log("Chamada salva no histórico.");
       } catch (error) {
         console.error("Erro ao salvar log de chamada:", error);
       }
    }

    // 2. Reseta estados visual
    setStatus('Encerrado');
    setInCall(false);
    
    setTimeout(() => {
      setStatus('Pronto');
      setDialNumber('');
    }, 2000);
  };

  const toggleMute = () => setIsMuted(!isMuted);
  const handleDigit = (digit: string) => setDialNumber(prev => prev + digit);

  return (
    <WebphoneContext.Provider value={{
      isOpen, setIsOpen, // Agora exportamos o controle de visibilidade
      status, dialNumber, setDialNumber,
      inCall, isMuted, duration, formatTime,
      handleCall, handleHangup, toggleMute, handleDigit
    }}>
      {children}
    </WebphoneContext.Provider>
  );
}