-- 024: System config, license, WhatsApp support

CREATE TABLE IF NOT EXISTS system_config (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  key        VARCHAR(100) UNIQUE NOT NULL,
  value      TEXT,
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS license_info (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  license_key    TEXT,
  fingerprint    TEXT,
  features       JSONB DEFAULT '[]',
  status         VARCHAR(20) DEFAULT 'inactive',
  issued_at      TIMESTAMP,
  expires_at     TIMESTAMP,
  activated_at   TIMESTAMP,
  updated_at     TIMESTAMP DEFAULT NOW()
);

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS whatsapp_enabled       BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS whatsapp_instance      VARCHAR(255),
  ADD COLUMN IF NOT EXISTS whatsapp_api_url        VARCHAR(255),
  ADD COLUMN IF NOT EXISTS whatsapp_api_key        TEXT,
  ADD COLUMN IF NOT EXISTS email_enabled           BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS email_monthly_quota     INT,
  ADD COLUMN IF NOT EXISTS whatsapp_monthly_quota  INT;

ALTER TABLE plans
  ADD COLUMN IF NOT EXISTS whatsapp_quota_monthly INT;
