'use client';

import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import Cookies from 'js-cookie';

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
}

const SocketContext = createContext<SocketContextType>({
  socket: null,
  isConnected: false,
});

export const useSocket = () => useContext(SocketContext);

interface SocketProviderProps {
  children: ReactNode;
}

export const SocketProvider = ({ children }: SocketProviderProps) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    // Busca o token para autenticação
    const token = Cookies.get('crm_token');
    
    // URL da API (ajuste conforme seu .env ou localhost)
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

    if (!token) {
      return;
    }

    // Inicializa a conexão
    const socketInstance = io(apiUrl, {
      auth: {
        token: `Bearer ${token}` 
      },
      transports: ['websocket'], 
      reconnectionAttempts: 5,
    });

    socketInstance.on('connect', () => {
      console.log('🔌 Socket conectado:', socketInstance.id);
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      console.log('🔌 Socket desconectado');
      setIsConnected(false);
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, []);

  return (
    <SocketContext.Provider value={{ socket, isConnected }}>
      {children}
    </SocketContext.Provider>
  );
};