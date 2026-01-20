-- 1. Garante que a extensão UUID esteja ativa
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Cria a tabela de logs de chamada se ela não existir
CREATE TABLE IF NOT EXISTS call_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL, 
    contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL, 
    direction VARCHAR(10) NOT NULL, -- 'inbound' ou 'outbound'
    status VARCHAR(20) NOT NULL,    -- 'answered', 'missed', 'failed'
    duration INTEGER DEFAULT 0,     
    recording_url TEXT,             
    started_at TIMESTAMP DEFAULT NOW(),
    ended_at TIMESTAMP
);

-- 3. Adiciona a coluna 'phone_number' se ela não existir (CRUCIAL PARA O ERRO 500)
DO $$ 
BEGIN 
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='call_logs' AND column_name='phone_number') THEN 
        ALTER TABLE call_logs ADD COLUMN phone_number VARCHAR(50); 
    END IF; 
END $$;

-- 4. Cria índices para deixar o histórico rápido
CREATE INDEX IF NOT EXISTS idx_call_logs_tenant ON call_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_started_at ON call_logs(started_at DESC);