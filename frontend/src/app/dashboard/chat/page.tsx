'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import styles from './chat.module.css';
import { useSocket } from '@/contexts/SocketContext';
import { chatService, ChatGroup, ChatMessage, ChatUser } from '@/services/chat';
import { 
  MessageSquare, Send, Search, Paperclip, CheckCheck, Plus, X, Phone, Trash2
} from 'lucide-react';

export default function ChatPage() {
  const router = useRouter();
  const { socket } = useSocket();
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  // Dados
  const [conversations, setConversations] = useState<ChatGroup[]>([]);
  const [activeChat, setActiveChat] = useState<ChatGroup | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  
  // Modais e UI
  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [availableUsers, setAvailableUsers] = useState<ChatUser[]>([]);
  const [userSearchTerm, setUserSearchTerm] = useState('');
  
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

  // SOCKET
  useEffect(() => {
    if (!socket) return;

    const handleReceiveMessage = (newMessage: ChatMessage) => {
      if (activeChat && newMessage.group_id === activeChat.id) {
        setMessages((prev) => [...prev, newMessage]);
      }
      loadConversations(); 
    };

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

  async function handleDeleteChat() {
    if (!activeChat) return;
    const confirm = window.confirm('Tem certeza? Isso apagará o histórico para todos.');
    if (!confirm) return;

    try {
        await chatService.deleteChat(activeChat.id);
        setConversations(prev => prev.filter(c => c.id !== activeChat.id));
        setActiveChat(null);
    } catch (error: any) {
        alert('Erro ao deletar: ' + (error.response?.data?.error || 'Sem permissão'));
    }
  }

  const handleVoipCall = () => {
    router.push('/dashboard/webphone'); 
  };

  async function openNewChatModal() {
    setIsNewChatModalOpen(true);
    try {
      const users = await chatService.getAvailableUsers();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
          <div className={styles.headerTop}>
            <h2 className={styles.title}>Conversas</h2>
            <button onClick={openNewChatModal} className={styles.newChatBtn} title="Nova Conversa">
              <Plus size={20} />
            </button>
          </div>
          <div className={styles.searchContainer}>
            <Search className={styles.searchIcon} size={18} />
            <input type="text" placeholder="Pesquisar..." className={styles.searchInput} />
          </div>
        </div>
        
        <div className={styles.chatList}>
          {conversations.map((chat, idx) => {
             const isActive = activeChat?.id === chat.id;
             const avatarClass = idx % 2 === 0 ? styles.avatarBlue : styles.avatarPurple;
             
             return (
              <div 
                key={chat.id} 
                onClick={() => handleSelectChat(chat)} 
                className={`${styles.chatItem} ${isActive ? styles.chatItemActive : ''}`}
              >
                <div className={`${styles.avatar} ${avatarClass}`}>
                  {getInitials(getChatName(chat))}
                </div>
                
                <div className={styles.chatInfo}>
                  <div className={styles.chatHeaderRow}>
                    <span className={styles.chatName}>{getChatName(chat)}</span>
                    {chat.last_message_at && (
                      <span className={styles.chatTime}>
                        {new Date(chat.last_message_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </span>
                    )}
                  </div>
                  <p className={styles.lastMessage}>
                    {chat.last_message || 'Inicie uma conversa'}
                  </p>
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
              <div className={styles.headerLeft}>
                <div className={`${styles.avatar} ${styles.avatarBlue}`}>
                  {getInitials(getChatName(activeChat))}
                </div>
                <div className={styles.headerInfo}>
                  <h3>{getChatName(activeChat)}</h3>
                  <span className={styles.statusIndicator}>Online</span>
                </div>
              </div>
              
              <div className={styles.headerActions}>
                <button onClick={handleVoipCall} className={styles.headerBtn} title="Ligar">
                  <Phone size={20} strokeWidth={2} />
                </button>
                <button onClick={handleDeleteChat} className={`${styles.headerBtn} ${styles.deleteBtn}`} title="Apagar Conversa">
                   <Trash2 size={20} strokeWidth={2} />
                </button>
              </div>
            </div>

            <div className={styles.messagesArea}>
              {messages.map((msg, idx) => {
                const isMe = msg.sender_id === currentUser?.userId;
                return (
                  <div key={idx} className={`${styles.messageRow} ${isMe ? styles.mine : styles.theirs}`}>
                    <div className={styles.messageBubble}>
                      {!isMe && <span className={styles.senderName}>{msg.sender_name}</span>}
                      <span>{msg.content}</span>
                      <div className={styles.timestamp}>
                        {new Date(msg.created_at).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}
                        {isMe && <CheckCheck size={14} className="text-green-600" />}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
            
            {/* INPUT AREA REORGANIZADA */}
            <form onSubmit={handleSendMessage} className={styles.inputArea}>
              {/* Botão de Anexo (Esquerda) */}
              <button type="button" className={styles.iconButton} title="Anexar">
                <Paperclip size={24} />
              </button>
              
              {/* Campo de Texto (Centro) */}
              <div className={styles.inputWrapper}>
                <input 
                  value={inputText} 
                  onChange={e => setInputText(e.target.value)} 
                  className={styles.messageInput} 
                  placeholder="Digite uma mensagem" 
                />
              </div>

              {/* Botão de Enviar (Direita) */}
              <button type="submit" disabled={!inputText.trim()} className={styles.sendButton} title="Enviar">
                <Send size={22} />
              </button>
            </form>
          </>
        ) : (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}>
              <MessageSquare size={48} strokeWidth={1.5} />
            </div>
            <h3 style={{ fontSize: '1.5rem', fontWeight: '700', color: '#111827', marginBottom: '0.5rem' }}>
              Chat Interno
            </h3>
            <p style={{ maxWidth: '400px', lineHeight: '1.5', color: '#64748b' }}>
              Envie e receba mensagens da sua equipe de forma segura e centralizada.
            </p>
          </div>
        )}
      </div>

      {/* MODAL NOVA CONVERSA */}
      {isNewChatModalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <div className={styles.modalHeader}>
              <h3>Nova Conversa</h3>
              <button onClick={() => setIsNewChatModalOpen(false)} className={styles.closeModalBtn}>
                <X size={24} />
              </button>
            </div>
            
            <div className={styles.modalBody}>
              <div className={styles.searchContainer}>
                <Search className={styles.searchIcon} size={20} style={{ left: '0' }} />
                <input 
                  type="text" 
                  autoFocus
                  placeholder="Pesquisar contato..." 
                  value={userSearchTerm}
                  onChange={(e) => setUserSearchTerm(e.target.value)}
                  className={styles.modalSearchInput}
                />
              </div>

              <div className={styles.userList}>
                {filteredUsers.length === 0 ? (
                  <p style={{ textAlign: 'center', color: '#94a3b8', padding: '2rem' }}>
                    Nenhum usuário encontrado.
                  </p>
                ) : (
                  filteredUsers.map(u => (
                    <button 
                      key={u.id} 
                      onClick={() => startNewChat(u.id)}
                      className={styles.userItem}
                    >
                      <div className={styles.userAvatar}>
                        {getInitials(u.name)}
                      </div>
                      <div className={styles.userInfo}>
                        <h4>{u.name}</h4>
                        <p>{u.email}</p>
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