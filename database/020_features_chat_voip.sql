-- ==========================================
-- 8. MÓDULO DE CHAT INTERNO
-- ==========================================

-- Grupos de Chat / Canais
CREATE TABLE IF NOT EXISTS chat_groups (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(255),
    is_private BOOLEAN DEFAULT TRUE, -- TRUE = Direct Message (DM), FALSE = Grupo
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Membros do Grupo
CREATE TABLE IF NOT EXISTS chat_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID REFERENCES chat_groups(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    joined_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(group_id, user_id)
);

-- Mensagens
CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    group_id UUID REFERENCES chat_groups(id) ON DELETE CASCADE,
    sender_id UUID REFERENCES users(id) ON DELETE SET NULL,
    content TEXT NOT NULL,
    message_type VARCHAR(20) DEFAULT 'text', -- text, file, audio
    file_url TEXT,
    is_read BOOLEAN DEFAULT FALSE, -- Para DMs simples
    created_at TIMESTAMP DEFAULT NOW()
);

-- ==========================================
-- 9. MÓDULO DE VOIP / SIP & WEB RTC
-- ==========================================

-- Credenciais SIP por Usuário (Ramais)
CREATE TABLE IF NOT EXISTS sip_extensions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    
    sip_user VARCHAR(100) NOT NULL, -- O "Ramal" ou Username SIP
    sip_password VARCHAR(255) NOT NULL,
    sip_domain VARCHAR(255) NOT NULL, -- Ex: sip.twilio.com ou IP do Asterisk
    sip_proxy VARCHAR(255),           -- Opcional, para WSS (WebRTC)
    
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Logs de Chamadas
CREATE TABLE IF NOT EXISTS call_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL, -- Quem fez/recebeu
    contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL, -- Cliente envolvido
    
    direction VARCHAR(10) NOT NULL, -- inbound, outbound
    status VARCHAR(20) NOT NULL,    -- answered, missed, failed
    duration INTEGER DEFAULT 0,     -- Segundos
    recording_url TEXT,             -- Link da gravação se houver
    
    started_at TIMESTAMP DEFAULT NOW(),
    ended_at TIMESTAMP
);

-- ==========================================
-- 10. MÓDULO DE MEETINGS (Integrações)
-- ==========================================

CREATE TABLE IF NOT EXISTS meetings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL, -- Organizador
    contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL, -- Convidado principal
    deal_id UUID REFERENCES deals(id) ON DELETE SET NULL, -- Vinculado a um negócio
    
    title VARCHAR(255) NOT NULL,
    description TEXT,
    start_time TIMESTAMP NOT NULL,
    end_time TIMESTAMP NOT NULL,
    
    provider VARCHAR(50) NOT NULL, -- google_meet, zoom, jitsi, custom
    meeting_url TEXT NOT NULL,     -- Link da reunião
    
    status VARCHAR(20) DEFAULT 'scheduled', -- scheduled, completed, cancelled
    created_at TIMESTAMP DEFAULT NOW()
);

-- Índices de Performance para os novos módulos
CREATE INDEX IF NOT EXISTS idx_chat_messages_group ON chat_messages(group_id, created_at);
CREATE INDEX IF NOT EXISTS idx_sip_extensions_user ON sip_extensions(user_id);
CREATE INDEX IF NOT EXISTS idx_meetings_start ON meetings(start_time);