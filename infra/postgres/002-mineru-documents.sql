-- 002-mineru-documents.sql
-- Production PostgreSQL DDL for MinerU Document Ingestion and Agentes Chat Architecture
-- Strict multi-tenant isolation with company_id foreign keys and JSONB parity

CREATE TABLE IF NOT EXISTS parsed_documents (
  id VARCHAR(64) PRIMARY KEY,
  company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  uploaded_by_user_id VARCHAR(64) NOT NULL,
  uploaded_by_name VARCHAR(255) NOT NULL,
  doc_category VARCHAR(64) NOT NULL CHECK (doc_category IN ('construction_boq', 'vendor_gst_invoice', 'real_estate_agreement')),
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(128) NOT NULL DEFAULT 'application/pdf',
  markdown_content TEXT NOT NULL,
  extracted_tables_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agentes_agents (
  id VARCHAR(64) PRIMARY KEY,
  company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  agent_role VARCHAR(64) NOT NULL,
  owner_user_id VARCHAR(64) NOT NULL,
  owner_name VARCHAR(255) NOT NULL,
  monthly_budget_usd NUMERIC(10, 2) NOT NULL DEFAULT 100.00,
  spent_usd NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  allowed_mcp_tools JSONB NOT NULL DEFAULT '[]'::jsonb,
  require_hitl_approval INTEGER NOT NULL DEFAULT 1,
  status VARCHAR(32) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agentes_approvals (
  id VARCHAR(64) PRIMARY KEY,
  company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  agent_id VARCHAR(64) NOT NULL,
  agent_name VARCHAR(255) NOT NULL,
  tool_name VARCHAR(128) NOT NULL,
  tool_arguments_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  impact_summary TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED')),
  requested_by_user_id VARCHAR(64) NOT NULL,
  reviewed_by_user_id VARCHAR(64) NOT NULL DEFAULT '',
  reviewed_by_name VARCHAR(255) NOT NULL DEFAULT '',
  execution_result_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS agentes_messages (
  id VARCHAR(64) PRIMARY KEY,
  company_id VARCHAR(64) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  channel_scope VARCHAR(64) NOT NULL DEFAULT 'general',
  sender_type VARCHAR(32) NOT NULL CHECK (sender_type IN ('human', 'agent')),
  sender_id VARCHAR(64) NOT NULL,
  sender_name VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  mcp_tool_called VARCHAR(128) NOT NULL DEFAULT '',
  approval_id VARCHAR(64) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parsed_documents_company ON parsed_documents(company_id, created_at);
CREATE INDEX IF NOT EXISTS idx_agentes_agents_company ON agentes_agents(company_id, status);
CREATE INDEX IF NOT EXISTS idx_agentes_approvals_company ON agentes_approvals(company_id, status);
CREATE INDEX IF NOT EXISTS idx_agentes_messages_company ON agentes_messages(company_id, created_at);
