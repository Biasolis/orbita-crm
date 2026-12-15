'use client';

import { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2, Edit2, Loader2, X, Shield, Users, Users2, UserPlus, ChevronDown } from 'lucide-react';
import api from '@/services/api';
import styles from './page.module.css';

// ─── Types ───────────────────────────────────────────────────────────────────

interface User {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'supervisor' | 'agent' | 'user';
  created_at: string;
}

interface Team {
  id: string;
  name: string;
  description?: string;
  created_by_name?: string;
  member_count: number;
  created_at: string;
}

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

// ─── Schemas ──────────────────────────────────────────────────────────────────

const userSchema = z.object({
  name: z.string().min(2, 'Nome obrigatório'),
  email: z.string().email('E-mail inválido'),
  password: z.string().min(6).optional().or(z.literal('')),
  role: z.enum(['admin', 'supervisor', 'agent']),
});

const teamSchema = z.object({
  name: z.string().min(2, 'Nome obrigatório'),
  description: z.string().optional(),
});

type UserFormData = z.infer<typeof userSchema>;
type TeamFormData = z.infer<typeof teamSchema>;

// ─── Role Badge ───────────────────────────────────────────────────────────────

function RoleBadge({ role }: { role: string }) {
  const map: Record<string, { label: string; bg: string; color: string; border: string }> = {
    owner:      { label: 'DONO',        bg: '#fef3c7', color: '#d97706', border: '#fcd34d' },
    admin:      { label: 'ADMIN',       bg: '#dbeafe', color: '#1e40af', border: '#bfdbfe' },
    supervisor: { label: 'SUPERVISOR',  bg: '#ede9fe', color: '#6d28d9', border: '#c4b5fd' },
    agent:      { label: 'VENDEDOR',    bg: '#f3f4f6', color: '#4b5563', border: '#e5e7eb' },
  };
  const s = map[role] || map.agent;
  return (
    <span style={{ background: s.bg, color: s.color, border: `1px solid ${s.border}`, padding: '2px 8px', borderRadius: 12, fontSize: '0.7rem', fontWeight: 700 }}>
      {s.label}
    </span>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function PeoplePage() {
  const [activeTab, setActiveTab] = useState<'users' | 'teams'>('users');

  // Users state
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [savingUser, setSavingUser] = useState(false);

  // Teams state
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamsLoading, setTeamsLoading] = useState(true);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [savingTeam, setSavingTeam] = useState(false);
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [addMemberUserId, setAddMemberUserId] = useState('');

  const userForm = useForm<UserFormData>({
    resolver: zodResolver(userSchema),
    defaultValues: { role: 'agent' },
  });

  const teamForm = useForm<TeamFormData>({
    resolver: zodResolver(teamSchema),
  });

  // ── Fetch Users ──────────────────────────────────────────────────────────────

  const fetchUsers = useCallback(async () => {
    try {
      const res = await api.get('/api/users');
      setUsers(res.data);
    } catch { /* ignore */ } finally {
      setUsersLoading(false);
    }
  }, []);

  // ── Fetch Teams ──────────────────────────────────────────────────────────────

  const fetchTeams = useCallback(async () => {
    try {
      const res = await api.get('/api/teams');
      setTeams(res.data);
    } catch { /* ignore */ } finally {
      setTeamsLoading(false);
    }
  }, []);

  useEffect(() => { fetchUsers(); fetchTeams(); }, [fetchUsers, fetchTeams]);

  // ── User handlers ─────────────────────────────────────────────────────────────

  function openUserModal(user?: User) {
    if (user) {
      setEditingUser(user);
      userForm.setValue('name', user.name);
      userForm.setValue('email', user.email);
      userForm.setValue('role', user.role as 'admin' | 'supervisor' | 'agent');
      userForm.setValue('password', '');
    } else {
      setEditingUser(null);
      userForm.reset({ role: 'agent' });
    }
    setUserModalOpen(true);
  }

  async function saveUser(data: UserFormData) {
    setSavingUser(true);
    try {
      const payload = { ...data };
      if (!payload.password) delete payload.password;
      if (editingUser) {
        await api.put(`/api/users/${editingUser.id}`, payload);
      } else {
        if (!payload.password) { alert('Senha obrigatória.'); setSavingUser(false); return; }
        await api.post('/api/users/invite', payload);
      }
      setUserModalOpen(false);
      fetchUsers();
    } catch (err: any) {
      if (err.response?.status === 409) alert('E-mail já em uso.');
      else alert('Erro ao salvar usuário.');
    } finally {
      setSavingUser(false);
    }
  }

  async function deleteUser(id: string) {
    if (!confirm('Remover este usuário? Ele perderá o acesso imediatamente.')) return;
    try {
      await api.delete(`/api/users/${id}`);
      setUsers(prev => prev.filter(u => u.id !== id));
    } catch (err: any) {
      alert(err.response?.data?.error || 'Erro ao remover.');
    }
  }

  // ── Team handlers ─────────────────────────────────────────────────────────────

  function openTeamModal(team?: Team) {
    if (team) {
      setEditingTeam(team);
      teamForm.setValue('name', team.name);
      teamForm.setValue('description', team.description || '');
    } else {
      setEditingTeam(null);
      teamForm.reset();
    }
    setTeamModalOpen(true);
  }

  async function saveTeam(data: TeamFormData) {
    setSavingTeam(true);
    try {
      if (editingTeam) {
        await api.put(`/api/teams/${editingTeam.id}`, data);
      } else {
        await api.post('/api/teams', data);
      }
      setTeamModalOpen(false);
      fetchTeams();
    } catch { alert('Erro ao salvar time.'); } finally {
      setSavingTeam(false);
    }
  }

  async function deleteTeam(id: string) {
    if (!confirm('Excluir este time?')) return;
    try {
      await api.delete(`/api/teams/${id}`);
      setTeams(prev => prev.filter(t => t.id !== id));
    } catch { alert('Erro ao excluir time.'); }
  }

  async function openMembersModal(team: Team) {
    setSelectedTeam(team);
    setAddMemberUserId('');
    const res = await api.get(`/api/teams/${team.id}/members`);
    setTeamMembers(res.data);
    setMembersModalOpen(true);
  }

  async function addMember() {
    if (!selectedTeam || !addMemberUserId) return;
    try {
      await api.post(`/api/teams/${selectedTeam.id}/members`, { user_id: addMemberUserId });
      const res = await api.get(`/api/teams/${selectedTeam.id}/members`);
      setTeamMembers(res.data);
      setAddMemberUserId('');
      fetchTeams();
    } catch { alert('Erro ao adicionar membro.'); }
  }

  async function removeMember(userId: string) {
    if (!selectedTeam) return;
    try {
      await api.delete(`/api/teams/${selectedTeam.id}/members/${userId}`);
      setTeamMembers(prev => prev.filter(m => m.id !== userId));
      fetchTeams();
    } catch { alert('Erro ao remover membro.'); }
  }

  const nonMemberUsers = users.filter(u => !teamMembers.find(m => m.id === u.id));

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className={styles.container}>
      {/* Header */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Usuários e Times</h1>
          <p style={{ color: '#6b7280', fontSize: '0.9rem' }}>Gerencie pessoas e organize em times de trabalho.</p>
        </div>
        <button className={styles.addButton} onClick={() => activeTab === 'users' ? openUserModal() : openTeamModal()}>
          <Plus size={18} /> {activeTab === 'users' ? 'Novo Usuário' : 'Novo Time'}
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.25rem', background: '#f3f4f6', borderRadius: 8, padding: '0.25rem', width: 'fit-content', marginBottom: '1.5rem' }}>
        <button
          onClick={() => setActiveTab('users')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', borderRadius: 6, border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem',
            background: activeTab === 'users' ? 'white' : 'transparent',
            color: activeTab === 'users' ? '#1f2937' : '#6b7280',
            boxShadow: activeTab === 'users' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}
        >
          <Users size={16} /> Usuários
        </button>
        <button
          onClick={() => setActiveTab('teams')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 1rem', borderRadius: 6, border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem',
            background: activeTab === 'teams' ? 'white' : 'transparent',
            color: activeTab === 'teams' ? '#1f2937' : '#6b7280',
            boxShadow: activeTab === 'teams' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none' }}
        >
          <Users2 size={16} /> Times
        </button>
      </div>

      {/* ── Tab: Usuários ── */}
      {activeTab === 'users' && (
        <div className={styles.tableContainer}>
          {usersLoading ? (
            <div className={styles.emptyState}><Loader2 className="animate-spin" style={{ margin: '0 auto' }} /></div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Usuário</th>
                  <th>Perfil</th>
                  <th>Desde</th>
                  <th style={{ textAlign: 'right' }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td>
                      <div className={styles.userInfo}>
                        <div className={styles.avatar}>{u.name.charAt(0).toUpperCase()}</div>
                        <div>
                          <div style={{ fontWeight: 600, color: '#1f2937' }}>{u.name}</div>
                          <div className={styles.emailText}>{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td><RoleBadge role={u.role} /></td>
                    <td style={{ fontSize: '0.9rem', color: '#6b7280' }}>{new Date(u.created_at).toLocaleDateString('pt-BR')}</td>
                    <td style={{ textAlign: 'right' }}>
                      {u.role !== 'owner' ? (
                        <div className={styles.actions} style={{ justifyContent: 'flex-end' }}>
                          <button className={styles.iconBtn} onClick={() => openUserModal(u)} title="Editar"><Edit2 size={16} /></button>
                          <button className={`${styles.iconBtn} ${styles.danger}`} onClick={() => deleteUser(u.id)} title="Remover"><Trash2 size={16} /></button>
                        </div>
                      ) : (
                        <Shield size={16} color="#d1d5db" style={{ marginLeft: 'auto', display: 'block' }} title="Conta Principal" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ── Tab: Times ── */}
      {activeTab === 'teams' && (
        <div>
          {teamsLoading ? (
            <div className={styles.emptyState}><Loader2 className="animate-spin" style={{ margin: '0 auto' }} /></div>
          ) : teams.length === 0 ? (
            <div className={styles.emptyState}>
              <Users2 size={40} color="#d1d5db" style={{ margin: '0 auto 0.75rem' }} />
              <p style={{ color: '#6b7280' }}>Nenhum time criado ainda.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
              {teams.map(team => (
                <div key={team.id} style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: 12, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '1rem', color: '#1f2937' }}>{team.name}</div>
                      {team.description && <div style={{ fontSize: '0.82rem', color: '#6b7280', marginTop: '0.25rem' }}>{team.description}</div>}
                    </div>
                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                      <button className={styles.iconBtn} onClick={() => openTeamModal(team)} title="Editar"><Edit2 size={15} /></button>
                      <button className={`${styles.iconBtn} ${styles.danger}`} onClick={() => deleteTeam(team.id)} title="Excluir"><Trash2 size={15} /></button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.82rem', color: '#6b7280' }}>{team.member_count} membro{Number(team.member_count) !== 1 ? 's' : ''}</span>
                    <button
                      onClick={() => openMembersModal(team)}
                      style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: 6, padding: '0.3rem 0.75rem', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                    >
                      <UserPlus size={14} /> Gerenciar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Modal: Usuário ── */}
      {userModalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>{editingUser ? 'Editar Usuário' : 'Novo Usuário'}</h3>
              <button className={styles.closeButton} onClick={() => setUserModalOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={userForm.handleSubmit(saveUser)}>
              <div className={styles.formGrid}>
                <div className={styles.formGroup}>
                  <label className={styles.label}>Nome Completo</label>
                  <input {...userForm.register('name')} className={styles.input} placeholder="Ex: Maria Silva" />
                  {userForm.formState.errors.name && <span className={styles.errorText}>{userForm.formState.errors.name.message}</span>}
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.label}>E-mail</label>
                  <input {...userForm.register('email')} className={styles.input} placeholder="maria@empresa.com" />
                  {userForm.formState.errors.email && <span className={styles.errorText}>{userForm.formState.errors.email.message}</span>}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div className={styles.formGroup}>
                    <label className={styles.label}>Perfil de Acesso</label>
                    <select {...userForm.register('role')} className={styles.input}>
                      <option value="agent">Vendedor</option>
                      <option value="supervisor">Supervisor</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>
                  <div className={styles.formGroup}>
                    <label className={styles.label}>Senha {editingUser && '(Opcional)'}</label>
                    <input {...userForm.register('password')} type="password" className={styles.input} placeholder={editingUser ? 'Manter atual' : 'Mínimo 6 caracteres'} />
                  </div>
                </div>
              </div>
              <div className={styles.modalFooter}>
                <button type="button" className={styles.cancelButton} onClick={() => setUserModalOpen(false)}>Cancelar</button>
                <button type="submit" disabled={savingUser} className={styles.saveButton}>
                  {savingUser ? <Loader2 className="animate-spin" size={16} /> : (editingUser ? 'Salvar' : 'Adicionar')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Time ── */}
      {teamModalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>{editingTeam ? 'Editar Time' : 'Novo Time'}</h3>
              <button className={styles.closeButton} onClick={() => setTeamModalOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={teamForm.handleSubmit(saveTeam)}>
              <div className={styles.formGrid}>
                <div className={styles.formGroup}>
                  <label className={styles.label}>Nome do Time</label>
                  <input {...teamForm.register('name')} className={styles.input} placeholder="Ex: Equipe Comercial" />
                  {teamForm.formState.errors.name && <span className={styles.errorText}>{teamForm.formState.errors.name.message}</span>}
                </div>
                <div className={styles.formGroup}>
                  <label className={styles.label}>Descrição (Opcional)</label>
                  <input {...teamForm.register('description')} className={styles.input} placeholder="Ex: Responsável por grandes contas" />
                </div>
              </div>
              <div className={styles.modalFooter}>
                <button type="button" className={styles.cancelButton} onClick={() => setTeamModalOpen(false)}>Cancelar</button>
                <button type="submit" disabled={savingTeam} className={styles.saveButton}>
                  {savingTeam ? <Loader2 className="animate-spin" size={16} /> : (editingTeam ? 'Salvar' : 'Criar Time')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Membros do Time ── */}
      {membersModalOpen && selectedTeam && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent} style={{ maxWidth: 500 }}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Membros — {selectedTeam.name}</h3>
              <button className={styles.closeButton} onClick={() => setMembersModalOpen(false)}><X size={20} /></button>
            </div>

            {/* Add member */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
              <select value={addMemberUserId} onChange={e => setAddMemberUserId(e.target.value)} className={styles.input} style={{ flex: 1 }}>
                <option value="">Selecionar usuário...</option>
                {nonMemberUsers.map(u => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                ))}
              </select>
              <button onClick={addMember} disabled={!addMemberUserId} className={styles.saveButton} style={{ whiteSpace: 'nowrap' }}>
                <UserPlus size={16} /> Adicionar
              </button>
            </div>

            {/* Members list */}
            {teamMembers.length === 0 ? (
              <p style={{ color: '#9ca3af', textAlign: 'center', padding: '1rem' }}>Nenhum membro ainda.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: 300, overflowY: 'auto' }}>
                {teamMembers.map(m => (
                  <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0.75rem', background: '#f9fafb', borderRadius: 8, border: '1px solid #e5e7eb' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{m.name}</div>
                      <div style={{ fontSize: '0.78rem', color: '#6b7280' }}>{m.email}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <RoleBadge role={m.role} />
                      <button className={`${styles.iconBtn} ${styles.danger}`} onClick={() => removeMember(m.id)} title="Remover"><Trash2 size={15} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
