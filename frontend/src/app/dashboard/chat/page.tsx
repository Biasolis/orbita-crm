'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import styles from './chat.module.css';
import { useSocket } from '@/contexts/SocketContext';
import { chatService, ChatGroup, ChatMessage, ChatUser } from '@/services/chat';
import { 
  MessageSquare, Send, Search, MoreVertical, Paperclip, CheckCheck, Plus, X, Phone, Trash2
} from 'lucide-react';

export default function ChatPage() {
  const router = useRouter();
  const { socket, isConnected } = useSocket();
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  // Dados
  const [conversations, setConversations] = useState<ChatGroup[]>([]);
  const [activeChat, setActiveChat] = useState<ChatGroup | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  
  // Modais
  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [availableUsers, setAvailableUsers] = useState<ChatUser[]>([]);
  const [userSearchTerm, setUserSearchTerm] = useState('');
  
  // UI
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const userStr = localStorage.getItem('crm_user');
    if (userStr) setCurrentUser(JSON.parse(userStr));
    loadConversations();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // SOCKET: Mensagens e Exclusão
  useEffect(() => {
    if (!socket) return;

    const handleReceiveMessage = (newMessage: ChatMessage) => {
      if (activeChat && newMessage.group_id === activeChat.id) {
        setMessages((prev) => [...prev, newMessage]);
      }
      loadConversations(); 
    };

    // Escuta quando alguém deleta uma conversa
    const handleChatDeleted = ({ groupId }: { groupId: string }) => {
      setConversations(prev => prev.filter(c => c.id !== groupId));
      if (activeChat?.id === groupId) {
        setActiveChat(null);
        setMessages([]);
      }
    };

    socket.on('receive_message', handleReceiveMessage);
    socket.on('chat_deleted', handleChatDeleted);

    if (activeChat) socket.emit('join_group', activeChat.id);

    return () => {
      socket.off('receive_message', handleReceiveMessage);
      socket.off('chat_deleted', handleChatDeleted);
      if (activeChat) socket.emit('leave_group', activeChat.id);
    };
  }, [socket, activeChat]);

  async function loadConversations() {
    try {
      const data = await chatService.getAll();
      setConversations(data);
    } catch (error) { console.error(error); }
  }

  async function handleSelectChat(chat: ChatGroup) {
    if (activeChat?.id === chat.id) return;
    setActiveChat(chat);
    try {
      const msgs = await chatService.getMessages(chat.id);
      setMessages(msgs);
    } catch (error) { console.error(error); }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!inputText.trim() || !activeChat) return;
    const content = inputText;
    setInputText(''); 
    try {
      await chatService.sendMessage(activeChat.id, content);
    } catch (error) { 
      setInputText(content);
      alert('Erro ao enviar.');
    }
  }

  // --- Função: Deletar Conversa ---
  async function handleDeleteChat() {
    if (!activeChat) return;
    const confirm = window.confirm('Tem certeza? Isso apagará o histórico para todos.');
    if (!confirm) return;

    try {
        await chatService.deleteChat(activeChat.id);
        // O socket vai limpar a tela, mas fazemos aqui também para ser rápido
        setConversations(prev => prev.filter(c => c.id !== activeChat.id));
        setActiveChat(null);
    } catch (error: any) {
        alert('Erro ao deletar: ' + (error.response?.data?.error || 'Sem permissão'));
    }
  }

  // Redireciona para o Webphone (nova aba interna)
  const handleVoipCall = () => {
    router.push('/dashboard/webphone'); 
  };

  async function openNewChatModal() {
    setIsNewChatModalOpen(true);
    try {
      const users = await chatService.getAvailableUsers();
      const others = users.filter((u: any) => u.email !== currentUser?.email);
      setAvailableUsers(others);
    } catch (error) { console.error(error); }
  }

  async function startNewChat(targetUserId: string) {
    try {
      const { id } = await chatService.startDirectMessage(targetUserId);
      setIsNewChatModalOpen(false);
      setUserSearchTerm(''); 
      await loadConversations();
      const allChats = await chatService.getAll();
      const chat = allChats.find(c => c.id === id);
      if (chat) handleSelectChat(chat);
    } catch (error) { alert('Erro ao criar conversa.'); }
  }

  const filteredUsers = availableUsers.filter(u => 
    u.name.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
    u.email.toLowerCase().includes(userSearchTerm.toLowerCase())
  );

  const getChatName = (chat: ChatGroup) => {
    if (chat.is_private && chat.other_user) return chat.other_user.name;
    return chat.name || 'Grupo';
  };

  const getInitials = (name: string) => name ? name.substring(0, 2).toUpperCase() : '??';

  return (
    <div className={styles.container}>
      {/* SIDEBAR */}
      <div className={styles.sidebar}>
        <div className={styles.sidebarHeader}>
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-bold text-slate-800">Mensagens</h2>
            <button 
              onClick={openNewChatModal}
              className="p-2 bg-blue-100 text-blue-600 rounded-full hover:bg-blue-200 transition-colors" 
              title="Nova Conversa"
            >
              <Plus size={20} />
            </button>
          </div>
          <div className={styles.searchContainer}>
            <Search className="absolute left-3 top-2.5 text-slate-400" size={18} />
            <input type="text" placeholder="Buscar..." className={styles.searchInput} />
          </div>
        </div>
        
        <div className={styles.chatList}>
          {conversations.map((chat, idx) => {
             const isActive = activeChat?.id === chat.id;
             const avatarClass = idx % 2 === 0 ? styles.avatarBlue : styles.avatarPurple;
             return (
              <div key={chat.id} onClick={() => handleSelectChat(chat)} 
                className={`${styles.chatItem} ${isActive ? styles.chatItemActive : ''}`}>
                <div className={`${styles.avatar} ${avatarClass}`}>{getInitials(getChatName(chat))}</div>
                <div className="overflow-hidden flex-1">
                  <div className="flex justify-between items-baseline">
                    <p className={`font-semibold truncate ${isActive ? 'text-blue-800' : 'text-slate-800'}`}>{getChatName(chat)}</p>
                    {chat.last_message_at && (
                      <span className="text-[10px] text-slate-400 font-medium">
                        {new Date(chat.last_message_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-500 truncate mt-0.5">{chat.last_message || 'Nova conversa'}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ÁREA PRINCIPAL */}
      <div className={styles.mainArea}>
        {activeChat ? (
          <>
            <div className={styles.chatHeader}>
              <div className="flex items-center gap-4">
                <div className={`${styles.avatar} ${styles.avatarBlue}`}>{getInitials(getChatName(activeChat))}</div>
                <div>
                  <h3 className="font-bold text-slate-800 text-lg">{getChatName(activeChat)}</h3>
                  <span className="text-xs text-green-600 font-medium flex items-center gap-1">● Online</span>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                {/* Botão de Ligar */}
                <button 
                   onClick={handleVoipCall} 
                   className="p-2 hover:bg-slate-100 rounded-full text-slate-500 hover:text-blue-600 transition-colors"
                   title="Ligar (Webphone)"
                >
                  <Phone size={20} />
                </button>
                
                {/* Botão de Deletar */}
                <button 
                   onClick={handleDeleteChat}
                   className="p-2 hover:bg-red-50 rounded-full text-slate-400 hover:text-red-600 transition-colors"
                   title="Apagar Conversa"
                >
                   <Trash2 size={20} />
                </button>
              </div>
            </div>

            <div className={styles.messagesArea}>
              {messages.map((msg, idx) => {
                const isMe = msg.sender_id === currentUser?.userId;
                return (
                  <div key={idx} className={`${styles.messageRow} ${isMe ? styles.mine : styles.theirs}`}>
                    <div className={styles.messageBubble}>
                      {!isMe && <p className="text-xs font-bold text-orange-600 mb-1">{msg.sender_name}</p>}
                      <p>{msg.content}</p>
                      <span className={`${styles.timestamp} ${isMe ? 'text-blue-100' : 'text-slate-400'}`}>
                        {new Date(msg.created_at).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}
                        {isMe && <CheckCheck size={12} className="inline ml-1" />}
                      </span>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
            
            <div className={styles.inputArea}>
              <form onSubmit={handleSendMessage} className={styles.inputWrapper}>
                <button type="button" className="text-slate-400 hover:text-slate-600 mr-2"><Paperclip size={20} /></button>
                <input value={inputText} onChange={e => setInputText(e.target.value)} className={styles.messageInput} placeholder="Digite sua mensagem..." />
                <button type="submit" disabled={!inputText.trim()} className={styles.sendButton}><Send size={18} /></button>
              </form>
            </div>
          </>
        ) : (
          <div className={styles.emptyState}>
            <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mb-6 text-blue-500"><MessageSquare size={40} /></div>
            <h3 className="text-xl font-bold text-slate-800 mb-2">Bem-vindo ao Chat</h3>
            <p className="text-slate-500 text-center">Inicie uma conversa clicando no botão "+" ao lado.</p>
          </div>
        )}
      </div>

      {/* MODAL NOVA CONVERSA */}
      {isNewChatModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="font-semibold text-gray-800">Nova Conversa</h3>
              <button onClick={() => setIsNewChatModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
            </div>
            
            <div className="p-4">
              <div className="relative mb-4">
                <Search className="absolute left-3 top-2.5 text-gray-400" size={18} />
                <input 
                  type="text" 
                  autoFocus
                  placeholder="Pesquisar usuário..." 
                  value={userSearchTerm}
                  onChange={(e) => setUserSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-gray-100 border border-transparent focus:bg-white focus:border-blue-500 rounded-lg outline-none transition-all"
                />
              </div>

              <div className="max-h-80 overflow-y-auto space-y-1">
                {filteredUsers.length === 0 ? (
                  <p className="p-4 text-center text-gray-500 text-sm">Nenhum usuário encontrado.</p>
                ) : (
                  filteredUsers.map(u => (
                    <button 
                      key={u.id} 
                      onClick={() => startNewChat(u.id)}
                      className="w-full text-left p-3 hover:bg-blue-50 rounded-lg flex items-center gap-3 transition-colors group"
                    >
                      <div className="w-10 h-10 rounded-full bg-blue-100 group-hover:bg-blue-200 flex items-center justify-center text-blue-700 font-bold">
                        {getInitials(u.name)}
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">{u.name}</p>
                        <p className="text-xs text-gray-500">{u.email}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}