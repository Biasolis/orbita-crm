import api from './api';

export interface ChatUser {
  id: string;
  name: string;
  email: string;
}

export interface ChatGroup {
  id: string;
  name?: string;
  is_private: boolean;
  created_at: string;
  created_by?: string; // Novo campo para validar permissão no front se quiser
  other_user?: ChatUser;
  last_message?: string;
  last_message_at?: string;
}

export interface ChatMessage {
  id: string;
  group_id: string;
  sender_id: string;
  sender_name: string;
  content: string;
  created_at: string;
}

export const chatService = {
  getAll: async () => {
    const response = await api.get<ChatGroup[]>('/api/chat');
    return response.data;
  },
  getMessages: async (groupId: string) => {
    const response = await api.get<ChatMessage[]>(`/api/chat/${groupId}/messages`);
    return response.data;
  },
  sendMessage: async (groupId: string, content: string) => {
    const response = await api.post<ChatMessage>(`/api/chat/${groupId}/messages`, { content });
    return response.data;
  },
  startDirectMessage: async (targetUserId: string) => {
    const response = await api.post<{ id: string }>('/api/chat/private', { targetUserId });
    return response.data; 
  },
  deleteChat: async (groupId: string) => {
    await api.delete(`/api/chat/${groupId}`);
  },
  getAvailableUsers: async () => {
    const response = await api.get<ChatUser[]>('/api/users');
    return response.data;
  }
};