-- filename: db/schema.sql
-- purpose: PostgreSQL schema for RESQ backend (users, NGOs, cases, analytics, notifications).
-- author: RESQ Backend Team

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- USERS
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  phone VARCHAR(15) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('citizen', 'ngo_operator', 'vet', 'admin', 'volunteer')),
  is_verified BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  profile_photo_url TEXT,
  zone VARCHAR(100),
  rescues_assisted INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- NGOs
CREATE TABLE IF NOT EXISTS ngos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  registration_id VARCHAR(100) UNIQUE NOT NULL,
  contact_email VARCHAR(150),
  contact_phone VARCHAR(15),
  city VARCHAR(100),
  zone VARCHAR(100),
  specializations TEXT[],
  vehicle_types TEXT[],
  active_unit_count INT DEFAULT 0,
  total_rescues INT DEFAULT 0,
  avg_response_minutes NUMERIC(5,2) DEFAULT 0,
  success_rate NUMERIC(5,2) DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- NGO OPERATORS
CREATE TABLE IF NOT EXISTS ngo_operators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  ngo_id UUID REFERENCES ngos(id) ON DELETE CASCADE,
  role_in_ngo VARCHAR(50) DEFAULT 'operator',
  is_available BOOLEAN DEFAULT TRUE,
  current_lat NUMERIC(10, 7),
  current_lng NUMERIC(10, 7),
  vehicle_type VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- RESCUE CASES
CREATE TABLE IF NOT EXISTS rescue_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID REFERENCES users(id),
  species VARCHAR(50) NOT NULL,
  description TEXT,
  photo_url TEXT,
  lat NUMERIC(10, 7) NOT NULL,
  lng NUMERIC(10, 7) NOT NULL,
  location_name VARCHAR(200),
  city_zone VARCHAR(100),
  vita_score INT,
  severity VARCHAR(20) CHECK (severity IN ('CRITICAL', 'URGENT', 'STABLE')),
  ai_notes TEXT,
  current_stage VARCHAR(50) DEFAULT 'REPORTED' CHECK (
    current_stage IN (
      'REPORTED', 'DISPATCHED', 'EN_ROUTE',
      'ON_SCENE', 'AT_SHELTER', 'UNDER_TREATMENT', 'REHABILITATED', 'CLOSED'
    )
  ),
  assigned_ngo_id UUID REFERENCES ngos(id),
  assigned_operator_id UUID REFERENCES ngo_operators(id),
  assigned_vet_id UUID REFERENCES users(id),
  dispatch_time TIMESTAMPTZ,
  arrival_time TIMESTAMPTZ,
  closure_time TIMESTAMPTZ,
  response_minutes NUMERIC(8,2),
  is_public BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- RESCUE CHAIN EVENTS
CREATE TABLE IF NOT EXISTS rescue_chain_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID REFERENCES rescue_cases(id) ON DELETE CASCADE,
  from_stage VARCHAR(50),
  to_stage VARCHAR(50),
  triggered_by UUID REFERENCES users(id),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- VET ASSESSMENTS
CREATE TABLE IF NOT EXISTS vet_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID REFERENCES rescue_cases(id) ON DELETE CASCADE,
  vet_id UUID REFERENCES users(id),
  notes TEXT,
  treatment_checklist JSONB,
  recommended_action VARCHAR(100),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- NOTIFICATIONS LOG
CREATE TABLE IF NOT EXISTS notification_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  case_id UUID REFERENCES rescue_cases(id),
  type VARCHAR(20) CHECK (type IN ('sms', 'email', 'push')),
  recipient VARCHAR(200),
  subject VARCHAR(300),
  message TEXT,
  status VARCHAR(20) DEFAULT 'sent',
  provider VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- VOLUNTEERS
CREATE TABLE IF NOT EXISTS volunteers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  is_available BOOLEAN DEFAULT TRUE,
  current_lat NUMERIC(10, 7),
  current_lng NUMERIC(10, 7),
  verified_badge BOOLEAN DEFAULT FALSE,
  rescues_assisted INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_cases_stage ON rescue_cases(current_stage);
CREATE INDEX IF NOT EXISTS idx_cases_severity ON rescue_cases(severity);
CREATE INDEX IF NOT EXISTS idx_cases_zone ON rescue_cases(city_zone);
CREATE INDEX IF NOT EXISTS idx_cases_created ON rescue_cases(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chain_events_case ON rescue_chain_events(case_id);
CREATE INDEX IF NOT EXISTS idx_operators_ngo ON ngo_operators(ngo_id);
CREATE INDEX IF NOT EXISTS idx_operators_available ON ngo_operators(is_available);

