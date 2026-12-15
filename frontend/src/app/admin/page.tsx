'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Cookies from 'js-cookie';
import {
  Building2, Users, CreditCard, LogOut, Loader2, Plus, Edit2, Trash2, X,
  LogIn, ArrowLeft, ShieldCheck, Key, Package, Mail, MessageSquare,
  CheckCircle, Ban, Save, Send, Zap, Globe, Lock, Copy, RefreshCw,
} from 'lucide-react';
import api from '@/services/api';

// ─── Types ───────────────────────────────────────────────────────────────────

interface Tenant {
  id: string; name: string; status: string; plan_name?: string;
  owner_email?: string; owner_name?: string; user_count?: number; created_at: string;
  whatsapp_enabled?: boolean; email_enabled?: boolean;
}
interface Plan {
  id: string; name: string; price: number; max_users?: number;
  max_leads?: number; active: boolean; whatsapp_quota_monthly?: number;
}
interface Stats { total_tenants: number; total_users: number; active_subscriptions: number; }

type AdminTab = 'tenants' | 'plans' | 'license' | 'modules' | 'smtp' | 'whatsapp';

// ─── Shared styles ────────────────────────────────────────────────────────────

const PRIMARY = '#4f46e5';
const PRIMARY_LIGHT = '#ede9fe';

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '0.6rem 0.75rem', border: '1px solid #d1d5db',
  borderRadius: 6, fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box',
};

const btnPrimary: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
  background: PRIMARY, color: 'white', border: 'none', borderRadius: 6,
  padding: '0.5rem 1rem', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer',
};

const card: React.CSSProperties = {
  background: 'white', border: '1px solid #e2e8f0', borderRadius: 10,
  padding: '1.5rem', marginBottom: '1rem',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const active = status === 'active';
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 10px', borderRadius: 12, fontSize: '0.75rem', fontWeight: 700,
      background: active ? '#dcfce7' : '#fee2e2',
      color: active ? '#166534' : '#991b1b',
      border: `1px solid ${active ? '#86efac' : '#fca5a5'}`,
    }}>
      {active ? <CheckCircle size={12} /> : <Ban size={12} />}
      {active ? 'Ativo' : 'Suspenso'}
    </span>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 style={{ fontSize: '1rem', fontWeight: 700, color: '#1e293b', margin: '0 0 1rem' }}>{children}</h2>;
}

function Label({ children }: { children: React.ReactNode }) {
  return <label style={{ fontSize: '0.82rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: 4 }}>{children}</label>;
}

// ─── License Tab ──────────────────────────────────────────────────────────────

function LicenseTab() {
  const [info, setInfo] = useState<any>(null);
  const [key, setKey] = useState('');
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    api.get('/api/admin/license').then(r => setInfo(r.data)).catch(() => {});
  }, []);

  async function activate() {
    if (!key.trim()) return;
    setActivating(true);
    try {
      const r = await api.post('/api/admin/license/activate', { license_key: key });
      setInfo(r.data); setKey('');
      alert('Licença ativada com sucesso!');
    } catch (err: any) {
      alert(err.response?.data?.error || 'Chave inválida ou servidor indisponível.');
    } finally { setActivating(false); }
  }

  const isActive = info?.status === 'active';

  return (
    <div>
      <div style={card}>
        <SectionTitle>Informações da Instalação</SectionTitle>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
          <div style={{ background: '#f8fafc', borderRadius: 8, padding: '1rem' }}>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: 4 }}>Fingerprint da Instalação</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <code style={{ fontFamily: 'monospace', fontSize: '0.9rem', color: '#1e293b', letterSpacing: '0.08em' }}>
                {info?.fingerprint || '—'}
              </code>
              {info?.fingerprint && (
                <button onClick={() => navigator.clipboard.writeText(info.fingerprint)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }} title="Copiar">
                  <Copy size={14} />
                </button>
              )}
            </div>
          </div>
          <div style={{ background: '#f8fafc', borderRadius: 8, padding: '1rem' }}>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: 4 }}>Status da Licença</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '3px 10px', borderRadius: 12, fontSize: '0.82rem', fontWeight: 700,
                background: isActive ? '#dcfce7' : '#fef2f2',
                color: isActive ? '#166534' : '#991b1b',
              }}>
                {isActive ? <CheckCircle size={13} /> : <Ban size={13} />}
                {isActive ? 'Ativa' : 'Inativa'}
              </span>
              {info?.expires_at && <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Expira: {new Date(info.expires_at).toLocaleDateString('pt-BR')}</span>}
            </div>
          </div>
        </div>

        {info?.features?.length > 0 && (
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#374151', marginBottom: 8 }}>Módulos Ativos</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {info.features.map((f: string) => (
                <span key={f} style={{ background: PRIMARY_LIGHT, color: PRIMARY, padding: '3px 10px', borderRadius: 20, fontSize: '0.78rem', fontWeight: 700 }}>
                  {f}
                </span>
              ))}
            </div>
          </div>
        )}

        <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '1.25rem' }}>
          <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#1e293b', marginBottom: '0.75rem' }}>Ativar Licença</div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <input style={{ ...inputStyle, flex: 1, fontFamily: 'monospace' }} value={key} onChange={e => setKey(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX" />
            <button onClick={activate} disabled={activating || !key.trim()} style={btnPrimary}>
              {activating ? <Loader2 size={16} className="animate-spin" /> : <><Key size={15} /> Ativar</>}
            </button>
          </div>
          <p style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: 6 }}>
            Insira a chave de licença fornecida pela LED Cloud. O fingerprint desta instalação será vinculado à chave.
          </p>
        </div>
      </div>

      <div style={{ background: '#ede9fe', border: '1px solid #c4b5fd', borderRadius: 8, padding: '1rem', fontSize: '0.84rem', color: '#5b21b6' }}>
        <strong>Precisa de uma licença?</strong> Entre em contato com nossa equipe comercial para adquirir ou renovar sua licença.{' '}
        <a href="mailto:comercial@ledcloud.com.br" style={{ color: PRIMARY, fontWeight: 700 }}>comercial@ledcloud.com.br</a>
      </div>
    </div>
  );
}

// ─── Modules Tab ──────────────────────────────────────────────────────────────

function ModulesTab() {
  const modules = [
    { id: 'whatsapp', name: 'WhatsApp Business', icon: MessageSquare, description: 'Disparos em massa, templates, automações via Evolution API.', available: false },
    { id: 'sso', name: 'SSO / OAuth 2.0', icon: Lock, description: 'Login corporativo com Google Workspace, Azure AD, Okta.', available: false },
    { id: 'reports', name: 'Relatórios Avançados', icon: Zap, description: 'Dashboards personalizáveis, exportação em PDF e Excel.', available: false },
    { id: 'api', name: 'API Pública', icon: Globe, description: 'Integração via REST API com webhooks e chaves de acesso.', available: false },
  ];

  return (
    <div>
      <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 8, padding: '0.75rem 1rem', fontSize: '0.84rem', color: '#0369a1', marginBottom: '1rem' }}>
        Os módulos Pro são liberados via licença. Para contratar, envie e-mail para{' '}
        <a href="mailto:comercial@ledcloud.com.br" style={{ color: '#0ea5e9', fontWeight: 700 }}>comercial@ledcloud.com.br</a>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
        {modules.map(m => {
          const Icon = m.icon;
          return (
            <div key={m.id} style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 10, padding: '1.25rem', opacity: m.available ? 1 : 0.85 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '0.75rem' }}>
                <div style={{ background: PRIMARY_LIGHT, borderRadius: 8, padding: '0.5rem' }}><Icon size={20} color={PRIMARY} /></div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, color: '#1e293b', fontSize: '0.95rem' }}>{m.name}</div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: 2 }}>{m.description}</div>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ padding: '2px 8px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 700, background: m.available ? '#dcfce7' : '#f1f5f9', color: m.available ? '#166534' : '#94a3b8' }}>
                  {m.available ? 'Ativo' : 'Não contratado'}
                </span>
                {!m.available && (
                  <a href="mailto:comercial@ledcloud.com.br?subject=Interesse no módulo: " style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: PRIMARY, color: 'white', textDecoration: 'none', borderRadius: 6, padding: '0.3rem 0.7rem', fontSize: '0.78rem', fontWeight: 700 }}>
                    <Mail size={12} /> Contratar
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── SMTP Tab ─────────────────────────────────────────────────────────────────

function SmtpTab() {
  const [form, setForm] = useState({ smtp_host: '', smtp_port: '587', smtp_user: '', smtp_pass: '', smtp_from: '', smtp_from_name: '' });
  const [testEmail, setTestEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    api.get('/api/admin/smtp').then(r => { setForm(f => ({ ...f, ...r.data })); setLoaded(true); }).catch(() => setLoaded(true));
  }, []);

  async function save() {
    setSaving(true);
    try { await api.put('/api/admin/smtp', { ...form, smtp_port: Number(form.smtp_port) }); alert('SMTP salvo!'); }
    catch { alert('Erro ao salvar.'); } finally { setSaving(false); }
  }

  async function test() {
    if (!testEmail) return;
    setTesting(true);
    try { await api.post('/api/admin/smtp/test', { email: testEmail }); alert('E-mail de teste enviado!'); }
    catch (err: any) { alert(err.response?.data?.error || 'Falha no envio.'); } finally { setTesting(false); }
  }

  if (!loaded) return <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}><Loader2 size={24} className="animate-spin" color="#6b7280" /></div>;

  return (
    <div>
      <div style={card}>
        <SectionTitle>Configuração SMTP Global</SectionTitle>
        <p style={{ fontSize: '0.84rem', color: '#64748b', marginTop: 0, marginBottom: '1.25rem' }}>
          Estas configurações são o padrão para todo o sistema. Tenants podem optar por usar ou não os disparos de e-mail conforme o plano.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div><Label>Host SMTP</Label><input style={inputStyle} value={form.smtp_host} onChange={e => setForm(f => ({ ...f, smtp_host: e.target.value }))} placeholder="smtp.gmail.com" /></div>
          <div><Label>Porta</Label><input style={inputStyle} type="number" value={form.smtp_port} onChange={e => setForm(f => ({ ...f, smtp_port: e.target.value }))} placeholder="587" /></div>
          <div><Label>Usuário</Label><input style={inputStyle} value={form.smtp_user} onChange={e => setForm(f => ({ ...f, smtp_user: e.target.value }))} placeholder="usuario@email.com" /></div>
          <div><Label>Senha</Label><input style={inputStyle} type="password" value={form.smtp_pass} onChange={e => setForm(f => ({ ...f, smtp_pass: e.target.value }))} placeholder="••••••••" /></div>
          <div><Label>E-mail remetente</Label><input style={inputStyle} value={form.smtp_from} onChange={e => setForm(f => ({ ...f, smtp_from: e.target.value }))} placeholder="noreply@empresa.com" /></div>
          <div><Label>Nome remetente</Label><input style={inputStyle} value={form.smtp_from_name} onChange={e => setForm(f => ({ ...f, smtp_from_name: e.target.value }))} placeholder="Orbita CRM" /></div>
        </div>
        <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={save} disabled={saving} style={btnPrimary}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : <><Save size={15} /> Salvar SMTP</>}
          </button>
        </div>
      </div>

      <div style={card}>
        <SectionTitle>Testar Configuração</SectionTitle>
        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <input style={{ ...inputStyle, flex: 1 }} type="email" value={testEmail} onChange={e => setTestEmail(e.target.value)} placeholder="destinatario@email.com" />
          <button onClick={test} disabled={testing || !testEmail} style={btnPrimary}>
            {testing ? <Loader2 size={16} className="animate-spin" /> : <><Send size={15} /> Enviar Teste</>}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── WhatsApp Tab ─────────────────────────────────────────────────────────────

function WhatsappTab() {
  const [global, setGlobal] = useState({ evo_api_url: '', evo_api_key: '' });
  const [instances, setInstances] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/api/admin/evo'), api.get('/api/admin/evo/instances')])
      .then(([g, i]) => { setGlobal(g.data); setInstances(i.data || []); setLoaded(true); })
      .catch(() => setLoaded(true));
  }, []);

  async function save() {
    setSaving(true);
    try { await api.put('/api/admin/evo', global); alert('Configuração salva!'); }
    catch { alert('Erro ao salvar.'); } finally { setSaving(false); }
  }

  if (!loaded) return <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}><Loader2 size={24} className="animate-spin" color="#6b7280" /></div>;

  return (
    <div>
      <div style={card}>
        <SectionTitle>Evolution API — Configuração Global</SectionTitle>
        <p style={{ fontSize: '0.84rem', color: '#64748b', marginTop: 0, marginBottom: '1.25rem' }}>
          Configure a Evolution API padrão do sistema. Cada tenant pode conectar sua própria instância.
          Sugerimos a API gerenciada pela LED Cloud: <strong>panelapi.ledcloud.com.br</strong>
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div>
            <Label>URL da Evolution API</Label>
            <input style={inputStyle} value={global.evo_api_url} onChange={e => setGlobal(g => ({ ...g, evo_api_url: e.target.value }))} placeholder="https://panelapi.ledcloud.com.br" />
          </div>
          <div>
            <Label>API Key Global</Label>
            <input style={inputStyle} type="password" value={global.evo_api_key} onChange={e => setGlobal(g => ({ ...g, evo_api_key: e.target.value }))} placeholder="••••••••" />
          </div>
        </div>
        <div style={{ marginTop: '1rem', display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
          <button onClick={save} disabled={saving} style={btnPrimary}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : <><Save size={15} /> Salvar</>}
          </button>
        </div>
      </div>

      <div style={card}>
        <SectionTitle>Instâncias por Tenant</SectionTitle>
        {instances.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '1.5rem', color: '#94a3b8', fontSize: '0.9rem' }}>
            Nenhum tenant com WhatsApp configurado.
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8fafc' }}>
                {['Empresa', 'Instância', 'API URL', 'Status'].map(h => (
                  <th key={h} style={{ padding: '0.65rem 1rem', textAlign: 'left', fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {instances.map((inst: any) => (
                <tr key={inst.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#1e293b', fontSize: '0.9rem' }}>{inst.name}</td>
                  <td style={{ padding: '0.75rem 1rem', fontSize: '0.85rem', color: '#475569', fontFamily: 'monospace' }}>{inst.whatsapp_instance || '—'}</td>
                  <td style={{ padding: '0.75rem 1rem', fontSize: '0.82rem', color: '#94a3b8' }}>{inst.whatsapp_api_url || 'Padrão global'}</td>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <span style={{ padding: '2px 8px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 700, background: inst.whatsapp_enabled ? '#dcfce7' : '#f1f5f9', color: inst.whatsapp_enabled ? '#166534' : '#94a3b8' }}>
                      {inst.whatsapp_enabled ? 'Habilitado' : 'Desabilitado'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [tab, setTab] = useState<AdminTab>('tenants');
  const [stats, setStats] = useState<Stats | null>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [tenantModal, setTenantModal] = useState(false);
  const [planModal, setPlanModal] = useState(false);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [saving, setSaving] = useState(false);
  const [tenantForm, setTenantForm] = useState({ name: '', owner_name: '', email: '', password: '', plan_id: '' });
  const [planForm, setPlanForm] = useState({ name: '', description: '', price: '', max_users: '', active: true });

  useEffect(() => {
    const userData = localStorage.getItem('crm_user');
    const token = Cookies.get('crm_token');
    if (!token || !userData) { router.push('/'); return; }
    try {
      const user = JSON.parse(userData);
      if (!user.is_super_admin) { router.push('/dashboard'); return; }
      setAuthorized(true);
    } catch { router.push('/'); }
  }, [router]);

  const fetchAll = useCallback(async () => {
    try {
      const [statsRes, tenantsRes, plansRes] = await Promise.all([
        api.get('/api/admin/stats'), api.get('/api/admin/tenants'), api.get('/api/admin/plans'),
      ]);
      setStats(statsRes.data); setTenants(tenantsRes.data); setPlans(plansRes.data);
    } catch { } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (authorized) fetchAll(); }, [authorized, fetchAll]);

  async function impersonateTenant(tenantId: string) {
    try {
      const res = await api.post(`/api/admin/tenants/${tenantId}/impersonate`);
      const { token, user } = res.data;
      const originalToken = Cookies.get('crm_token');
      const originalUser = localStorage.getItem('crm_user');
      if (originalToken) sessionStorage.setItem('sa_token_backup', originalToken);
      if (originalUser) sessionStorage.setItem('sa_user_backup', originalUser);
      Cookies.set('crm_token', token, { expires: 1 });
      localStorage.setItem('crm_user', JSON.stringify(user));
      window.open('/dashboard', '_blank');
    } catch (err: any) { alert(err.response?.data?.error || 'Erro ao acessar empresa.'); }
  }

  async function saveTenant() {
    setSaving(true);
    try {
      if (editingTenant) {
        await api.put(`/api/admin/tenants/${editingTenant.id}`, { name: tenantForm.name, status: (editingTenant as any).status, plan_id: tenantForm.plan_id || null });
      } else {
        await api.post('/api/admin/tenants', { ...tenantForm, plan_id: tenantForm.plan_id || null });
      }
      setTenantModal(false); fetchAll();
    } catch (err: any) { alert(err.response?.data?.error || 'Erro ao salvar empresa.'); } finally { setSaving(false); }
  }

  async function toggleTenantStatus(tenant: Tenant) {
    const newStatus = tenant.status === 'active' ? 'suspended' : 'active';
    if (!confirm(`${newStatus === 'suspended' ? 'Suspender' : 'Reativar'} a empresa "${tenant.name}"?`)) return;
    await api.put(`/api/admin/tenants/${tenant.id}`, { status: newStatus }); fetchAll();
  }

  async function deleteTenant(id: string, name: string) {
    if (!confirm(`ATENÇÃO: Excluir permanentemente a empresa "${name}" e todos seus dados?`)) return;
    await api.delete(`/api/admin/tenants/${id}`); fetchAll();
  }

  async function savePlan() {
    setSaving(true);
    try {
      const payload = { name: planForm.name, description: planForm.description, price: Number(planForm.price), max_users: planForm.max_users ? Number(planForm.max_users) : 0, active: planForm.active };
      if (editingPlan) { await api.put(`/api/admin/plans/${editingPlan.id}`, payload); }
      else { await api.post('/api/admin/plans', payload); }
      setPlanModal(false); fetchAll();
    } catch { alert('Erro ao salvar plano.'); } finally { setSaving(false); }
  }

  if (!authorized || loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#f9fafb' }}>
        <Loader2 size={32} className="animate-spin" color="#6b7280" />
      </div>
    );
  }

  const NAV_ITEMS: { id: AdminTab; label: string; icon: any }[] = [
    { id: 'tenants', label: 'Empresas', icon: Building2 },
    { id: 'plans', label: 'Planos', icon: CreditCard },
    { id: 'license', label: 'Licença', icon: Key },
    { id: 'modules', label: 'Módulos Pro', icon: Package },
    { id: 'smtp', label: 'E-mail SMTP', icon: Mail },
    { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
  ];

  const TAB_TITLES: Record<AdminTab, string> = {
    tenants: 'Gestão de Empresas', plans: 'Gestão de Planos',
    license: 'Licença de Uso', modules: 'Módulos Pro',
    smtp: 'Configuração de E-mail', whatsapp: 'WhatsApp / Evolution API',
  };

  return (
    <div style={{ display: 'flex', height: '100vh', background: '#f1f5f9', fontFamily: 'system-ui, sans-serif' }}>
      {/* Sidebar */}
      <aside style={{ width: 220, background: '#1e293b', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        <div style={{ padding: '1.25rem', borderBottom: '1px solid #334155' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{ background: PRIMARY, borderRadius: 8, padding: '0.4rem', display: 'flex' }}>
              <ShieldCheck size={18} color="white" />
            </div>
            <div>
              <div style={{ color: 'white', fontWeight: 700, fontSize: '0.9rem' }}>Orbita CRM</div>
              <div style={{ color: '#94a3b8', fontSize: '0.7rem' }}>Painel Super Admin</div>
            </div>
          </div>
        </div>

        <nav style={{ flex: 1, padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.2rem', overflowY: 'auto' }}>
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.65rem',
                  padding: '0.55rem 0.75rem', borderRadius: 6, border: 'none', cursor: 'pointer',
                  fontWeight: 500, fontSize: '0.875rem', textAlign: 'left', width: '100%',
                  background: tab === item.id ? PRIMARY : 'transparent',
                  color: tab === item.id ? 'white' : '#94a3b8',
                  transition: 'background 0.15s',
                }}
              >
                <Icon size={16} /> {item.label}
              </button>
            );
          })}
        </nav>

        <div style={{ padding: '0.75rem', borderTop: '1px solid #334155' }}>
          <button
            onClick={() => window.close()}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.82rem', padding: '0.4rem 0.5rem', width: '100%' }}
          >
            <ArrowLeft size={14} /> Fechar painel
          </button>
        </div>
      </aside>

      {/* Main */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <header style={{ background: 'white', borderBottom: '1px solid #e2e8f0', padding: '0.9rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <h1 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#1e293b', margin: 0 }}>{TAB_TITLES[tab]}</h1>
          {(tab === 'tenants' || tab === 'plans') && (
            <button
              onClick={() => {
                if (tab === 'tenants') { setEditingTenant(null); setTenantForm({ name: '', owner_name: '', email: '', password: '', plan_id: '' }); setTenantModal(true); }
                else { setEditingPlan(null); setPlanForm({ name: '', description: '', price: '', max_users: '', active: true }); setPlanModal(true); }
              }}
              style={btnPrimary}
            >
              <Plus size={15} /> {tab === 'tenants' ? 'Nova Empresa' : 'Novo Plano'}
            </button>
          )}
        </header>

        {/* Stats bar */}
        {stats && (tab === 'tenants' || tab === 'plans') && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', padding: '1rem 1.5rem', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
            {[
              { label: 'Empresas', value: stats.total_tenants, icon: Building2, color: PRIMARY },
              { label: 'Usuários', value: stats.total_users, icon: Users, color: '#8b5cf6' },
              { label: 'Assinaturas', value: stats.active_subscriptions, icon: CreditCard, color: '#10b981' },
            ].map(s => {
              const Icon = s.icon;
              return (
                <div key={s.label} style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 8, padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ background: `${s.color}18`, borderRadius: 7, padding: '0.5rem' }}><Icon size={18} color={s.color} /></div>
                  <div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#1e293b', lineHeight: 1 }}>{s.value}</div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{s.label}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem 1.5rem' }}>
          {/* Tenants */}
          {tab === 'tenants' && (
            <div style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#f8fafc' }}>
                    {['Empresa', 'Owner', 'Plano', 'Status', 'Criada em', 'Ações'].map(h => (
                      <th key={h} style={{ padding: '0.65rem 1rem', textAlign: 'left', fontSize: '0.74rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tenants.map(t => (
                    <tr key={t.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#1e293b' }}>{t.name}</td>
                      <td style={{ padding: '0.75rem 1rem', fontSize: '0.84rem', color: '#475569' }}>
                        <div>{t.owner_name || '—'}</div>
                        <div style={{ color: '#94a3b8', fontSize: '0.76rem' }}>{t.owner_email}</div>
                      </td>
                      <td style={{ padding: '0.75rem 1rem', fontSize: '0.84rem', color: '#475569' }}>{t.plan_name || 'Sem plano'}</td>
                      <td style={{ padding: '0.75rem 1rem' }}><StatusBadge status={t.status} /></td>
                      <td style={{ padding: '0.75rem 1rem', fontSize: '0.78rem', color: '#94a3b8' }}>{new Date(t.created_at).toLocaleDateString('pt-BR')}</td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <button onClick={() => impersonateTenant(t.id)} title="Entrar como esta empresa" style={{ background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: 6, padding: '0.28rem 0.55rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.76rem', fontWeight: 600 }}>
                            <LogIn size={12} /> Entrar
                          </button>
                          <button onClick={() => toggleTenantStatus(t)} style={{ background: t.status === 'active' ? '#fef2f2' : '#f0fdf4', color: t.status === 'active' ? '#dc2626' : '#16a34a', border: `1px solid ${t.status === 'active' ? '#fecaca' : '#86efac'}`, borderRadius: 6, padding: '0.28rem 0.55rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.76rem', fontWeight: 600 }}>
                            {t.status === 'active' ? <Ban size={12} /> : <CheckCircle size={12} />}
                            {t.status === 'active' ? 'Suspender' : 'Ativar'}
                          </button>
                          <button onClick={() => deleteTenant(t.id, t.name)} style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 6, padding: '0.28rem 0.45rem', cursor: 'pointer' }}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {tenants.length === 0 && <div style={{ textAlign: 'center', padding: '2.5rem', color: '#94a3b8' }}>Nenhuma empresa cadastrada.</div>}
            </div>
          )}

          {/* Plans */}
          {tab === 'plans' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' }}>
              {plans.map(p => (
                <div key={p.id} style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 10, padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#1e293b' }}>{p.name}</div>
                      <div style={{ fontSize: '1.4rem', fontWeight: 800, color: PRIMARY, marginTop: '0.2rem' }}>
                        {p.price === 0 ? 'Grátis' : `R$ ${Number(p.price).toFixed(2)}`}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                      <button onClick={() => { setEditingPlan(p); setPlanForm({ name: p.name, description: '', price: String(p.price), max_users: String(p.max_users || ''), active: p.active }); setPlanModal(true); }} style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0', borderRadius: 6, padding: '0.28rem 0.45rem', cursor: 'pointer' }}><Edit2 size={13} /></button>
                      <button onClick={async () => { if (confirm('Excluir plano?')) { await api.delete(`/api/admin/plans/${p.id}`); fetchAll(); } }} style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 6, padding: '0.28rem 0.45rem', cursor: 'pointer' }}><Trash2 size={13} /></button>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#64748b' }}>Usuários: {p.max_users ?? 'Ilimitado'}</div>
                  <div style={{ marginTop: '0.5rem' }}>
                    <span style={{ padding: '2px 8px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 700, background: p.active ? '#dcfce7' : '#f1f5f9', color: p.active ? '#166534' : '#64748b' }}>
                      {p.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                </div>
              ))}
              {plans.length === 0 && <div style={{ color: '#94a3b8', fontSize: '0.9rem', gridColumn: '1/-1' }}>Nenhum plano cadastrado.</div>}
            </div>
          )}

          {tab === 'license' && <LicenseTab />}
          {tab === 'modules' && <ModulesTab />}
          {tab === 'smtp' && <SmtpTab />}
          {tab === 'whatsapp' && <WhatsappTab />}
        </div>
      </main>

      {/* Modal: Empresa */}
      {tenantModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div style={{ background: 'white', borderRadius: 12, padding: '1.5rem', width: 440, maxWidth: '95vw' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h3 style={{ fontWeight: 700, fontSize: '1.05rem', margin: 0 }}>{editingTenant ? 'Editar Empresa' : 'Nova Empresa'}</h3>
              <button onClick={() => setTenantModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280' }}><X size={20} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div><Label>Nome da Empresa</Label><input style={inputStyle} value={tenantForm.name} onChange={e => setTenantForm(p => ({ ...p, name: e.target.value }))} placeholder="Ex: Acme Ltda" /></div>
              {!editingTenant && (<>
                <div><Label>Nome do Administrador</Label><input style={inputStyle} value={tenantForm.owner_name} onChange={e => setTenantForm(p => ({ ...p, owner_name: e.target.value }))} placeholder="Ex: João Silva" /></div>
                <div><Label>E-mail</Label><input style={inputStyle} type="email" value={tenantForm.email} onChange={e => setTenantForm(p => ({ ...p, email: e.target.value }))} placeholder="joao@acme.com" /></div>
                <div><Label>Senha</Label><input style={inputStyle} type="password" value={tenantForm.password} onChange={e => setTenantForm(p => ({ ...p, password: e.target.value }))} placeholder="Mínimo 6 caracteres" /></div>
              </>)}
              <div><Label>Plano</Label>
                <select style={inputStyle} value={tenantForm.plan_id} onChange={e => setTenantForm(p => ({ ...p, plan_id: e.target.value }))}>
                  <option value="">Sem plano</option>
                  {plans.map(pl => <option key={pl.id} value={pl.id}>{pl.name}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
              <button onClick={() => setTenantModal(false)} style={{ padding: '0.5rem 1rem', border: '1px solid #d1d5db', borderRadius: 6, background: 'white', cursor: 'pointer' }}>Cancelar</button>
              <button onClick={saveTenant} disabled={saving} style={btnPrimary}>{saving ? <Loader2 size={16} className="animate-spin" /> : 'Salvar'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Plano */}
      {planModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div style={{ background: 'white', borderRadius: 12, padding: '1.5rem', width: 400, maxWidth: '95vw' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h3 style={{ fontWeight: 700, fontSize: '1.05rem', margin: 0 }}>{editingPlan ? 'Editar Plano' : 'Novo Plano'}</h3>
              <button onClick={() => setPlanModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280' }}><X size={20} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div><Label>Nome</Label><input style={inputStyle} value={planForm.name} onChange={e => setPlanForm(p => ({ ...p, name: e.target.value }))} placeholder="Ex: Pro" /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div><Label>Preço (R$)</Label><input style={inputStyle} type="number" value={planForm.price} onChange={e => setPlanForm(p => ({ ...p, price: e.target.value }))} placeholder="0.00" /></div>
                <div><Label>Max Usuários (0=∞)</Label><input style={inputStyle} type="number" value={planForm.max_users} onChange={e => setPlanForm(p => ({ ...p, max_users: e.target.value }))} placeholder="0" /></div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input type="checkbox" id="plan_active" checked={planForm.active} onChange={e => setPlanForm(p => ({ ...p, active: e.target.checked }))} />
                <label htmlFor="plan_active" style={{ fontSize: '0.9rem', fontWeight: 500 }}>Plano ativo</label>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
              <button onClick={() => setPlanModal(false)} style={{ padding: '0.5rem 1rem', border: '1px solid #d1d5db', borderRadius: 6, background: 'white', cursor: 'pointer' }}>Cancelar</button>
              <button onClick={savePlan} disabled={saving} style={btnPrimary}>{saving ? <Loader2 size={16} className="animate-spin" /> : 'Salvar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
