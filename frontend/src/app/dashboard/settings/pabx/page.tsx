'use client';

import { useState, useEffect } from 'react';
import styles from './page.module.css';
import { pabxService, Trunk, Extension } from '@/services/pabx';
import { Plus, Trash2, Server, Phone, User, Settings2 } from 'lucide-react';
import api from '@/services/api';

export default function PabxSettingsPage() {
  const [activeTab, setActiveTab] = useState<'extensions' | 'trunks'>('extensions');
  const [trunks, setTrunks] = useState<Trunk[]>([]);
  const [extensions, setExtensions] = useState<Extension[]>([]);
  const [users, setUsers] = useState<any[]>([]); // Para selecionar dono do ramal
  
  // Forms states (simplificado)
  const [newExt, setNewExt] = useState({ number: '', password: '', userId: '' });
  const [newTrunk, setNewTrunk] = useState({ name: '', host: '', user: '', secret: '' });

  useEffect(() => {
    loadData();
    api.get('/api/users').then(res => setUsers(res.data)).catch(console.error);
  }, []);

  async function loadData() {
    try {
      const [t, e] = await Promise.all([pabxService.getTrunks(), pabxService.getExtensions()]);
      setTrunks(t);
      setExtensions(e);
    } catch (error) { console.error(error); }
  }

  async function handleAddExtension(e: React.FormEvent) {
    e.preventDefault();
    if (!newExt.number || !newExt.password) return alert('Preencha os campos');
    try {
      await pabxService.createExtension({
        extension_number: newExt.number,
        sip_password: newExt.password,
        user_id: newExt.userId || undefined
      });
      setNewExt({ number: '', password: '', userId: '' });
      loadData();
    } catch (err) { alert('Erro ao criar ramal'); }
  }

  async function handleAddTrunk(e: React.FormEvent) {
    e.preventDefault();
    try {
      await pabxService.createTrunk({
        name: newTrunk.name,
        provider_host: newTrunk.host,
        username: newTrunk.user,
        secret: newTrunk.secret
      });
      setNewTrunk({ name: '', host: '', user: '', secret: '' });
      loadData();
    } catch (err) { alert('Erro ao criar tronco'); }
  }

  async function handleDelete(type: 'trunk' | 'extension', id: string) {
    if(!confirm('Tem certeza?')) return;
    try {
        if(type === 'trunk') await pabxService.deleteTrunk(id);
        else await pabxService.deleteExtension(id);
        loadData();
    } catch(err) { alert('Erro ao deletar'); }
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.titleWrapper}>
            <Settings2 size={24} className="text-blue-600" />
            <h1>Configuração PABX</h1>
        </div>
        <p>Gerencie seus ramais internos e conexão com operadoras VoIP.</p>
      </div>

      <div className={styles.tabs}>
        <button 
            onClick={() => setActiveTab('extensions')}
            className={`${styles.tab} ${activeTab === 'extensions' ? styles.activeTab : ''}`}
        >
            <Phone size={18} /> Ramais
        </button>
        <button 
            onClick={() => setActiveTab('trunks')}
            className={`${styles.tab} ${activeTab === 'trunks' ? styles.activeTab : ''}`}
        >
            <Server size={18} /> Troncos / Operadoras
        </button>
      </div>

      <div className={styles.content}>
        
        {/* --- ABA RAMAIS --- */}
        {activeTab === 'extensions' && (
          <div className={styles.section}>
            <div className={styles.card}>
                <h3>Novo Ramal</h3>
                <form onSubmit={handleAddExtension} className={styles.formInline}>
                    <input 
                        placeholder="Nº Ramal (ex: 1001)" 
                        value={newExt.number}
                        onChange={e => setNewExt({...newExt, number: e.target.value})}
                        className={styles.input}
                    />
                    <input 
                        placeholder="Senha SIP" 
                        type="password"
                        value={newExt.password}
                        onChange={e => setNewExt({...newExt, password: e.target.value})}
                        className={styles.input}
                    />
                    <select 
                        value={newExt.userId}
                        onChange={e => setNewExt({...newExt, userId: e.target.value})}
                        className={styles.select}
                    >
                        <option value="">-- Sem Usuário Vinculado --</option>
                        {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                    <button type="submit" className={styles.btnAdd}><Plus size={18}/> Adicionar</button>
                </form>
            </div>

            <div className={styles.list}>
                {extensions.map(ext => (
                    <div key={ext.id} className={styles.itemRow}>
                        <div className={styles.itemInfo}>
                            <span className={styles.badge}>{ext.extension_number}</span>
                            <div className="flex flex-col ml-3">
                                <span className="font-bold text-slate-700">{ext.user_name || 'Ramal Livre'}</span>
                                <span className="text-xs text-slate-400">{ext.user_email || 'Sem vínculo'}</span>
                            </div>
                        </div>
                        <button onClick={() => handleDelete('extension', ext.id)} className={styles.btnDelete}><Trash2 size={18}/></button>
                    </div>
                ))}
                {extensions.length === 0 && <p className={styles.empty}>Nenhum ramal configurado.</p>}
            </div>
          </div>
        )}

        {/* --- ABA TRONCOS --- */}
        {activeTab === 'trunks' && (
          <div className={styles.section}>
             <div className={styles.card}>
                <h3>Nova Conexão SIP (Tronco)</h3>
                <form onSubmit={handleAddTrunk} className={styles.formGrid}>
                    <input 
                        placeholder="Nome (ex: Twilio)" 
                        value={newTrunk.name}
                        onChange={e => setNewTrunk({...newTrunk, name: e.target.value})}
                        className={styles.input}
                    />
                    <input 
                        placeholder="Host / IP (ex: sip.twilio.com)" 
                        value={newTrunk.host}
                        onChange={e => setNewTrunk({...newTrunk, host: e.target.value})}
                        className={styles.input}
                    />
                    <input 
                        placeholder="Usuário SIP" 
                        value={newTrunk.user}
                        onChange={e => setNewTrunk({...newTrunk, user: e.target.value})}
                        className={styles.input}
                    />
                    <input 
                        placeholder="Senha / Secret" 
                        type="password"
                        value={newTrunk.secret}
                        onChange={e => setNewTrunk({...newTrunk, secret: e.target.value})}
                        className={styles.input}
                    />
                    <button type="submit" className={styles.btnAdd} style={{gridColumn: '1 / -1'}}><Plus size={18}/> Salvar Tronco</button>
                </form>
            </div>

            <div className={styles.list}>
                {trunks.map(t => (
                    <div key={t.id} className={styles.itemRow}>
                        <div className={styles.itemInfo}>
                            <Server size={20} className="text-slate-400 mr-3" />
                            <div className="flex flex-col">
                                <span className="font-bold text-slate-700">{t.name}</span>
                                <span className="text-xs text-slate-400">{t.provider_host} • {t.username}</span>
                            </div>
                        </div>
                        <button onClick={() => handleDelete('trunk', t.id)} className={styles.btnDelete}><Trash2 size={18}/></button>
                    </div>
                ))}
                {trunks.length === 0 && <p className={styles.empty}>Nenhum tronco configurado.</p>}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}