CREATE TABLE IF NOT EXISTS call_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL, 
    contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL, 
    direction VARCHAR(10) NOT NULL, 
    status VARCHAR(20) NOT NULL,    
    duration INTEGER DEFAULT 0,     
    recording_url TEXT,             
    started_at TIMESTAMP DEFAULT NOW(),
    ended_at TIMESTAMP
);

ALTER TABLE call_logs ADD COLUMN IF NOT EXISTS phone_number VARCHAR(50);