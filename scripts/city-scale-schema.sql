-- City-Scale Emergency Response Platform Schema
-- Multi-role authentication, digital twin tiles, and enhanced features

-- ===== 1. USERS & AUTHENTICATION =====

CREATE TABLE IF NOT EXISTS users (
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

CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- Link users to responder organizations
ALTER TABLE responder_orgs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id);

-- ===== 2. DIGITAL TWIN TILES =====

CREATE TABLE IF NOT EXISTS digital_twin_tiles (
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

CREATE INDEX IF NOT EXISTS idx_tiles_h3 ON digital_twin_tiles(tile_id);
CREATE INDEX IF NOT EXISTS idx_tiles_geom ON digital_twin_tiles USING GIST(boundary_polygon);
CREATE INDEX IF NOT EXISTS idx_tiles_center ON digital_twin_tiles USING GIST(center_location);

-- ===== 3. STATION COVERAGE MAPPING =====

CREATE TABLE IF NOT EXISTS station_coverage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  station_id UUID NOT NULL REFERENCES responder_orgs(id) ON DELETE CASCADE,
  tile_id TEXT NOT NULL REFERENCES digital_twin_tiles(tile_id) ON DELETE CASCADE,
  coverage_priority INT DEFAULT 1,
  distance_m INT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coverage_station ON station_coverage(station_id);
CREATE INDEX IF NOT EXISTS idx_coverage_tile ON station_coverage(tile_id);
CREATE INDEX IF NOT EXISTS idx_coverage_priority ON station_coverage(coverage_priority);

-- ===== 4. ENHANCED SOS REQUESTS =====

ALTER TABLE sos_requests 
  ADD COLUMN IF NOT EXISTS tile_id TEXT REFERENCES digital_twin_tiles(tile_id),
  ADD COLUMN IF NOT EXISTS assigned_station_id UUID REFERENCES responder_orgs(id),
  ADD COLUMN IF NOT EXISTS route_geojson JSONB,
  ADD COLUMN IF NOT EXISTS eta_seconds INT;

-- ===== 5. HAZARD PREDICTIONS =====

CREATE TABLE IF NOT EXISTS hazard_predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tile_id TEXT NOT NULL REFERENCES digital_twin_tiles(tile_id) ON DELETE CASCADE,
  hazard_type TEXT NOT NULL CHECK (hazard_type IN ('flood', 'fire', 'storm', 'earthquake')),
  probability FLOAT NOT NULL CHECK (probability >= 0 AND probability <= 1),
  predicted_start TIMESTAMPTZ,
  predicted_end TIMESTAMPTZ,
  confidence FLOAT NOT NULL,
  severity TEXT CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  affected_area GEOGRAPHY(POLYGON, 4326),
  metadata JSONB DEFAULT '{}'::jsonb,
  model_version TEXT NOT NULL DEFAULT 'v1.0',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_predictions_tile ON hazard_predictions(tile_id);
CREATE INDEX IF NOT EXISTS idx_predictions_type ON hazard_predictions(hazard_type);
CREATE INDEX IF NOT EXISTS idx_predictions_time ON hazard_predictions(predicted_start);
CREATE INDEX IF NOT EXISTS idx_predictions_severity ON hazard_predictions(severity);

-- ===== 6. WEATHER OBSERVATIONS =====

CREATE TABLE IF NOT EXISTS weather_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tile_id TEXT REFERENCES digital_twin_tiles(tile_id),
  location GEOGRAPHY(POINT, 4326),
  temperature FLOAT,
  precipitation FLOAT,
  humidity FLOAT,
  wind_speed FLOAT,
  wind_direction FLOAT,
  pressure FLOAT,
  observed_at TIMESTAMPTZ NOT NULL,
  source TEXT
);

CREATE INDEX IF NOT EXISTS idx_weather_tile ON weather_observations(tile_id);
CREATE INDEX IF NOT EXISTS idx_weather_time ON weather_observations(observed_at);
CREATE INDEX IF NOT EXISTS idx_weather_location ON weather_observations USING GIST(location);

-- ===== 7. NOTIFICATION SYSTEM =====

CREATE TABLE IF NOT EXISTS notification_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  tile_ids TEXT[] DEFAULT '{}',
  notification_channels TEXT[] DEFAULT ARRAY['push', 'sms'],
  hazard_types TEXT[] DEFAULT ARRAY['flood', 'fire', 'storm', 'earthquake'],
  min_severity TEXT DEFAULT 'medium',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications_sent (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  tile_id TEXT REFERENCES digital_twin_tiles(tile_id),
  prediction_id UUID REFERENCES hazard_predictions(id),
  notification_type TEXT NOT NULL,
  message TEXT NOT NULL,
  channels_used TEXT[],
  delivered_at TIMESTAMPTZ,
  acknowledged BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON notification_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications_sent(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_tile ON notifications_sent(tile_id);

-- ===== 8. ROW LEVEL SECURITY =====

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE digital_twin_tiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE station_coverage ENABLE ROW LEVEL SECURITY;
ALTER TABLE hazard_predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE weather_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications_sent ENABLE ROW LEVEL SECURITY;

-- Public read policies for emergency data
CREATE POLICY tiles_read ON digital_twin_tiles FOR SELECT USING (true);
CREATE POLICY predictions_read ON hazard_predictions FOR SELECT USING (true);
CREATE POLICY weather_read ON weather_observations FOR SELECT USING (true);

-- Service role write policies
CREATE POLICY tiles_write ON digital_twin_tiles FOR ALL USING (true);
CREATE POLICY predictions_write ON hazard_predictions FOR ALL USING (true);
CREATE POLICY weather_write ON weather_observations FOR ALL USING (true);
CREATE POLICY notifications_write ON notifications_sent FOR ALL USING (true);

-- User-specific policies
CREATE POLICY users_own_data ON users FOR SELECT USING (id = auth.uid()::uuid);
CREATE POLICY subscriptions_own_data ON notification_subscriptions 
  FOR ALL USING (user_id = auth.uid()::uuid);

-- ===== 9. FUNCTIONS =====

-- Get tile by location
CREATE OR REPLACE FUNCTION get_tile_by_location(p_lon DOUBLE PRECISION, p_lat DOUBLE PRECISION)
RETURNS TEXT AS $$
  SELECT tile_id 
  FROM digital_twin_tiles
  WHERE ST_Contains(boundary_polygon::geometry, ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326))
  LIMIT 1;
$$ LANGUAGE SQL STABLE;

-- Get nearest stations for a tile
CREATE OR REPLACE FUNCTION get_tile_nearest_stations(p_tile_id TEXT, p_limit INT DEFAULT 5)
RETURNS TABLE (
  station_id UUID,
  name TEXT,
  org_type TEXT,
  distance_m INT,
  coverage_priority INT
) AS $$
  SELECT 
    sc.station_id,
    ro.name,
    ro.org_type,
    sc.distance_m,
    sc.coverage_priority
  FROM station_coverage sc
  JOIN responder_orgs ro ON sc.station_id = ro.id
  WHERE sc.tile_id = p_tile_id
  ORDER BY sc.coverage_priority ASC, sc.distance_m ASC
  LIMIT p_limit;
$$ LANGUAGE SQL STABLE;

-- Update tile hazard score based on predictions
CREATE OR REPLACE FUNCTION update_tile_hazard_score(p_tile_id TEXT)
RETURNS VOID AS $$
BEGIN
  UPDATE digital_twin_tiles
  SET hazard_score = (
    SELECT COALESCE(MAX(probability * 
      CASE severity
        WHEN 'critical' THEN 1.0
        WHEN 'high' THEN 0.8
        WHEN 'medium' THEN 0.5
        WHEN 'low' THEN 0.2
        ELSE 0.0
      END
    ), 0.0)
    FROM hazard_predictions
    WHERE tile_id = p_tile_id
      AND predicted_start <= NOW() + INTERVAL '24 hours'
      AND (predicted_end IS NULL OR predicted_end >= NOW())
  ),
  last_updated = NOW()
  WHERE tile_id = p_tile_id;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update tile hazard score when prediction is inserted
CREATE OR REPLACE FUNCTION trg_update_hazard_score()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM update_tile_hazard_score(NEW.tile_id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_hazard_score ON hazard_predictions;
CREATE TRIGGER trigger_update_hazard_score
  AFTER INSERT OR UPDATE ON hazard_predictions
  FOR EACH ROW
  EXECUTE FUNCTION trg_update_hazard_score();

-- Update user updated_at timestamp
CREATE OR REPLACE FUNCTION update_users_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_users_timestamp ON users;
CREATE TRIGGER trigger_users_timestamp
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION update_users_timestamp();

