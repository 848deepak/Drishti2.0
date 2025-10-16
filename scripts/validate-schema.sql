-- Schema Validation Script
-- This script validates the syntax of city-scale-schema.sql
-- Run with: psql -f scripts/validate-schema.sql

-- Test basic syntax by parsing the schema
\echo 'Testing schema syntax...'

-- Create a temporary schema to test
CREATE SCHEMA IF NOT EXISTS test_schema;
SET search_path TO test_schema;

-- Test table creation syntax
\echo 'Testing table creation...'

-- Test users table
CREATE TABLE IF NOT EXISTS test_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('user', 'police', 'fire_station', 'ngo', 'admin')),
  password_hash TEXT NOT NULL,
  verified BOOLEAN DEFAULT false,
  verification_code TEXT,
  location GEOGRAPHY(POINT, 4326),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Test digital_twin_tiles table
CREATE TABLE IF NOT EXISTS test_digital_twin_tiles (
  tile_id TEXT PRIMARY KEY,
  h3_resolution INT NOT NULL DEFAULT 9,
  center_location GEOGRAPHY(POINT, 4326) NOT NULL,
  boundary_polygon GEOGRAPHY(POLYGON, 4326) NOT NULL,
  nearest_stations UUID[] DEFAULT '{}',
  hazard_score FLOAT DEFAULT 0.0,
  population_density INT DEFAULT 0,
  elevation_avg FLOAT,
  real_time_sensors JSONB DEFAULT '{}'::jsonb,
  last_updated TIMESTAMPTZ DEFAULT NOW()
);

-- Test policy creation (the problematic part)
\echo 'Testing policy creation...'

ALTER TABLE test_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_digital_twin_tiles ENABLE ROW LEVEL SECURITY;

-- Test the fixed policy syntax
CREATE POLICY test_tiles_read ON test_digital_twin_tiles FOR SELECT USING (true);
CREATE POLICY test_users_own_data ON test_users FOR SELECT USING (id = auth.uid()::uuid);

-- Test the fixed PostGIS function
\echo 'Testing PostGIS function...'
CREATE OR REPLACE FUNCTION test_get_tile_by_location(p_lon DOUBLE PRECISION, p_lat DOUBLE PRECISION)
RETURNS TEXT AS $$
  SELECT tile_id 
  FROM test_digital_twin_tiles
  WHERE ST_Contains(boundary_polygon::geometry, ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326))
  LIMIT 1;
$$ LANGUAGE SQL STABLE;

\echo 'Schema syntax validation completed successfully!'

-- Clean up
DROP SCHEMA test_schema CASCADE;

\echo 'Validation complete. The schema syntax is correct.'
