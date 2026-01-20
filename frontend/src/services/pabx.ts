import api from './api';

export interface Trunk {
  id: string;
  name: string;
  provider_host: string;
  username: string;
  is_active: boolean;
}

export interface Extension {
  id: string;
  extension_number: string;
  user_name?: string;
  user_email?: string;
  is_active: boolean;
}

export const pabxService = {
  getTrunks: async () => (await api.get<Trunk[]>('/api/pabx/trunks')).data,
  createTrunk: async (data: any) => api.post('/api/pabx/trunks', data),
  deleteTrunk: async (id: string) => api.delete(`/api/pabx/trunks/${id}`),

  getExtensions: async () => (await api.get<Extension[]>('/api/pabx/extensions')).data,
  createExtension: async (data: any) => api.post('/api/pabx/extensions', data),
  deleteExtension: async (id: string) => api.delete(`/api/pabx/extensions/${id}`),
};