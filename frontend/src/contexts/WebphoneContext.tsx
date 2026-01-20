'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface WebphoneContextType {
  status: string;
  dialNumber: string;
  setDialNumber: (v: string | ((prev: string) => string)) => void;
  inCall: boolean;
  isMuted: boolean;
  duration: number; // Segundos da chamada
  formatTime: (s: number) => string;
  handleCall: () => void;
  handleHangup: () => void;
  toggleMute: () => void;
  handleDigit: (digit: string) => void;
}

const WebphoneContext = createContext<WebphoneContextType>({} as WebphoneContextType);

export const useWebphone = () => useContext(WebphoneContext);

export function WebphoneProvider({ children }: { children: ReactNode }) {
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
    setStatus(`Chamando ${dialNumber}...`);
    setInCall(true);
    setDuration(0);
    // Simula conexão
    setTimeout(() => setStatus('Em chamada'), 1500);
  };

  const handleHangup = () => {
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
      status, dialNumber, setDialNumber,
      inCall, isMuted, duration, formatTime,
      handleCall, handleHangup, toggleMute, handleDigit
    }}>
      {children}
    </WebphoneContext.Provider>
  );
}