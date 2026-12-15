-- ==========================================
-- Migration 023: Times, Supervisor, SSO, White-label, Multi-tenant admin
-- ==========================================

-- 1. Adicionar role supervisor aos usuários
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('owner', 'admin', 'supervisor', 'agent', 'user'));

-- 2. Tabela de Times
CREATE TABLE IF NOT EXISTS teams (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- 3. Membros dos Times
CREATE TABLE IF NOT EXISTS team_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id UUID REFERENCES teams(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    added_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(team_id, user_id)
);

-- 4. Adicionar team_id e visibilidade nos Pipelines
ALTER TABLE pipelines ADD COLUMN IF NOT EXISTS team_id UUID REFERENCES teams(id) ON DELETE SET NULL;
ALTER TABLE pipelines ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE pipelines ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) DEFAULT 'all';
-- visibility: 'all' = todos veem, 'team' = só o time, 'private' = só o dono

-- 5. SSO / OAuth por tenant
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS sso_enabled BOOLEAN DEFAULT FALSE;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS sso_provider VARCHAR(50);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS sso_client_id TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS sso_client_secret TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS sso_tenant_id TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS sso_callback_url TEXT;

-- 6. White-label por tenant
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_name VARCHAR(255);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS brand_favicon_url TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS secondary_color VARCHAR(20) DEFAULT '#64748b';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS custom_css TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS hide_powered_by BOOLEAN DEFAULT FALSE;

-- 7. Admin pode gerenciar múltiplas empresas
CREATE TABLE IF NOT EXISTS admin_tenant_access (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    granted_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_id, tenant_id)
);

-- 8. Índices
CREATE INDEX IF NOT EXISTS idx_teams_tenant ON teams(tenant_id);
CREATE INDEX IF NOT EXISTS idx_team_members_team ON team_members(team_id);
CREATE INDEX IF NOT EXISTS idx_team_members_user ON team_members(user_id);
CREATE INDEX IF NOT EXISTS idx_pipelines_team ON pipelines(team_id);
CREATE INDEX IF NOT EXISTS idx_admin_tenant_access ON admin_tenant_access(user_id);
