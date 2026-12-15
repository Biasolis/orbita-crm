'use client';

import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Loader2, Users2, Lock, Globe } from 'lucide-react';
import api from '@/services/api';

interface Team {
  id: string;
  name: string;
}

interface User {
  id: string;
  name: string;
  role: string;
}

interface Pipeline {
  id: string;
  name: string;
  visibility: 'all' | 'team' | 'private';
  team_id: string | null;
  owner_id: string | null;
  team_name?: string | null;
  owner_name?: string | null;
}

const VISIBILITY_LABELS = {
  all: { label: 'Todos', icon: Globe, color: '#16a34a' },
  team: { label: 'Time', icon: Users2, color: '#2563eb' },
  private: { label: 'Privado', icon: Lock, color: '#9333ea' },
};

export default function ManagePipelinesPage() {
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterTeam, setFilterTeam] = useState('');
  const [filterUser, setFilterUser] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingPipeline, setEditingPipeline] = useState<Pipeline | null>(null);

  const [form, setForm] = useState({
    name: '',
    visibility: 'all' as 'all' | 'team' | 'private',
    team_id: '',
    owner_id: '',
  });

  async function loadData() {
    setIsLoading(true);
    try {
      const params: Record<string, string> = {};
      if (filterTeam) params.team_id = filterTeam;
      if (filterUser) params.owner_id = filterUser;

      const [pipRes, teamRes, userRes] = await Promise.all([
        api.get('/api/pipelines', { params }),
        api.get('/api/teams'),
        api.get('/api/users'),
      ]);
      setPipelines(pipRes.data);
      setTeams(teamRes.data);
      setUsers(userRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => { loadData(); }, [filterTeam, filterUser]);

  function openCreate() {
    setEditingPipeline(null);
    setForm({ name: '', visibility: 'all', team_id: '', owner_id: '' });
    setShowForm(true);
  }

  function openEdit(p: Pipeline) {
    setEditingPipeline(p);
    setForm({
      name: p.name,
      visibility: p.visibility,
      team_id: p.team_id || '',
      owner_id: p.owner_id || '',
    });
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;

    const payload = {
      name: form.name,
      visibility: form.visibility,
      team_id: form.team_id || null,
      owner_id: form.owner_id || null,
    };

    try {
      if (editingPipeline) {
        await api.put(`/api/pipelines/${editingPipeline.id}`, payload);
      } else {
        await api.post('/api/pipelines', payload);
      }
      setShowForm(false);
      loadData();
    } catch (err) {
      console.error(err);
      alert('Erro ao salvar funil.');
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Remover o funil "${name}"? Esta ação não pode ser desfeita.`)) return;
    try {
      await api.delete(`/api/pipelines/${id}`);
      loadData();
    } catch (err) {
      console.error(err);
      alert('Erro ao remover funil.');
    }
  }

  return (
    <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
      {/* Cabeçalho */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#111827', margin: 0 }}>Gerenciar Funis de Venda</h1>
          <p style={{ color: '#6b7280', marginTop: '0.25rem', fontSize: '0.9rem' }}>Crie e configure funis para sua equipe de vendas.</p>
        </div>
        <button
          onClick={openCreate}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--primary, #2563eb)', color: 'white', border: 'none', borderRadius: '8px', padding: '0.6rem 1.2rem', cursor: 'pointer', fontWeight: 600 }}
        >
          <Plus size={18} /> Novo Funil
        </button>
      </div>

      {/* Filtros */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <div>
          <label style={{ fontSize: '0.8rem', color: '#6b7280', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Filtrar por Time</label>
          <select
            value={filterTeam}
            onChange={e => setFilterTeam(e.target.value)}
            style={{ border: '1px solid #d1d5db', borderRadius: '6px', padding: '0.4rem 0.8rem', fontSize: '0.9rem', background: 'white' }}
          >
            <option value="">Todos os times</option>
            {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: '0.8rem', color: '#6b7280', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Filtrar por Usuário</label>
          <select
            value={filterUser}
            onChange={e => setFilterUser(e.target.value)}
            style={{ border: '1px solid #d1d5db', borderRadius: '6px', padding: '0.4rem 0.8rem', fontSize: '0.9rem', background: 'white' }}
          >
            <option value="">Todos os usuários</option>
            {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        {(filterTeam || filterUser) && (
          <div style={{ alignSelf: 'flex-end' }}>
            <button
              onClick={() => { setFilterTeam(''); setFilterUser(''); }}
              style={{ border: '1px solid #d1d5db', borderRadius: '6px', padding: '0.4rem 0.8rem', fontSize: '0.85rem', background: 'white', cursor: 'pointer', color: '#6b7280' }}
            >
              Limpar filtros
            </button>
          </div>
        )}
      </div>

      {/* Formulário inline */}
      {showForm && (
        <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
          <h3 style={{ margin: '0 0 1rem', fontSize: '1rem', fontWeight: 700, color: '#111827' }}>
            {editingPipeline ? 'Editar Funil' : 'Novo Funil'}
          </h3>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '0.3rem' }}>Nome do Funil *</label>
              <input
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="Ex: Vendas B2B, Captação, Renovações..."
                style={{ width: '100%', border: '1px solid #d1d5db', borderRadius: '6px', padding: '0.5rem 0.75rem', fontSize: '0.9rem', boxSizing: 'border-box' }}
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '0.3rem' }}>Visibilidade</label>
                <select
                  value={form.visibility}
                  onChange={e => setForm(f => ({ ...f, visibility: e.target.value as typeof f.visibility }))}
                  style={{ width: '100%', border: '1px solid #d1d5db', borderRadius: '6px', padding: '0.5rem 0.75rem', fontSize: '0.9rem', background: 'white' }}
                >
                  <option value="all">Todos</option>
                  <option value="team">Somente o Time</option>
                  <option value="private">Privado</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '0.3rem' }}>Vincular a Time</label>
                <select
                  value={form.team_id}
                  onChange={e => setForm(f => ({ ...f, team_id: e.target.value }))}
                  style={{ width: '100%', border: '1px solid #d1d5db', borderRadius: '6px', padding: '0.5rem 0.75rem', fontSize: '0.9rem', background: 'white' }}
                >
                  <option value="">Sem time</option>
                  {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '0.3rem' }}>Responsável</label>
                <select
                  value={form.owner_id}
                  onChange={e => setForm(f => ({ ...f, owner_id: e.target.value }))}
                  style={{ width: '100%', border: '1px solid #d1d5db', borderRadius: '6px', padding: '0.5rem 0.75rem', fontSize: '0.9rem', background: 'white' }}
                >
                  <option value="">Sem responsável</option>
                  {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                style={{ padding: '0.5rem 1rem', border: '1px solid #d1d5db', borderRadius: '6px', background: 'white', cursor: 'pointer', fontSize: '0.9rem' }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ padding: '0.5rem 1.25rem', background: 'var(--primary, #2563eb)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}
              >
                {editingPipeline ? 'Salvar alterações' : 'Criar funil'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lista de funis */}
      {isLoading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
          <Loader2 className="animate-spin" size={28} color="#6b7280" />
        </div>
      ) : pipelines.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: '#9ca3af' }}>
          <p style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>Nenhum funil encontrado.</p>
          <p style={{ fontSize: '0.85rem' }}>Clique em <strong>Novo Funil</strong> para começar.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {pipelines.map(p => {
            const vis = VISIBILITY_LABELS[p.visibility] || VISIBILITY_LABELS.all;
            const VisIcon = vis.icon;
            return (
              <div
                key={p.id}
                style={{
                  background: 'white',
                  border: '1px solid #e5e7eb',
                  borderRadius: '10px',
                  padding: '1rem 1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1rem',
                }}
              >
                <div style={{ flex: 1 }}>
                  <span style={{ fontWeight: 700, color: '#111827', fontSize: '0.95rem' }}>{p.name}</span>
                  <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.3rem', flexWrap: 'wrap' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.78rem', color: vis.color, fontWeight: 600 }}>
                      <VisIcon size={13} /> {vis.label}
                    </span>
                    {p.team_name && (
                      <span style={{ fontSize: '0.78rem', color: '#6b7280', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Users2 size={12} /> {p.team_name}
                      </span>
                    )}
                    {p.owner_name && (
                      <span style={{ fontSize: '0.78rem', color: '#6b7280' }}>
                        Resp: {p.owner_name}
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    onClick={() => openEdit(p)}
                    title="Editar"
                    style={{ padding: '0.4rem', border: '1px solid #e5e7eb', borderRadius: '6px', background: 'white', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  >
                    <Edit2 size={16} color="#6b7280" />
                  </button>
                  <button
                    onClick={() => handleDelete(p.id, p.name)}
                    title="Remover"
                    style={{ padding: '0.4rem', border: '1px solid #fee2e2', borderRadius: '6px', background: '#fff5f5', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  >
                    <Trash2 size={16} color="#ef4444" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
