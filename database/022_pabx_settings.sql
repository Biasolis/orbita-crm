-- Extensão para UUID (garantia)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Tabela de Troncos (Sua operadora VoIP: Twilio, Vono, etc)
CREATE TABLE IF NOT EXISTS sip_trunks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    provider_host VARCHAR(150) NOT NULL, -- ex: sip.twilio.com
    username VARCHAR(100) NOT NULL,
    secret VARCHAR(150) NOT NULL,
    port INTEGER DEFAULT 5060,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- 2. Tabela de Ramais (Vinculados aos Usuários do CRM)
CREATE TABLE IF NOT EXISTS extensions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL, -- O usuário dono do ramal
    extension_number VARCHAR(10) NOT NULL, -- ex: 1001, 1002
    sip_password VARCHAR(100) NOT NULL, -- Senha do ramal para conectar no Webphone
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(tenant_id, extension_number)
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_extensions_user ON extensions(user_id);