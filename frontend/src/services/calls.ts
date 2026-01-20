import api from './api';

export interface CallLog {
  id: string;
  direction: 'inbound' | 'outbound';
  status: 'answered' | 'missed';
  duration: number;
  started_at: string;
  contact_name?: string;
  contact_phone?: string;
}

export const callService = {
  getHistory: async () => {
    const response = await api.get<CallLog[]>('/api/calls');
    return response.data;
  },
  
  logCall: async (data: { 
    direction: 'inbound' | 'outbound', 
    status: 'answered' | 'missed', 
    duration: number,
    phone_number?: string 
  }) => {
    await api.post('/api/calls', data);
  }
};