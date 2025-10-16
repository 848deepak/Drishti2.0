-- AI-Enhanced Database Schema for Multi-Hazard Emergency Response Platform
-- This extends the existing schema with AI prediction capabilities and advanced routing

-- ===== AI PREDICTION TABLES =====

-- AI Predictions Storage
CREATE TABLE IF NOT EXISTS ai_predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disaster_type TEXT NOT NULL CHECK (disaster_type IN ('fire', 'flood', 'earthquake')),
  input_data JSONB NOT NULL,
  predicted_spread_zone GEOGRAPHY(POLYGON, 4326),
  confidence_score FLOAT CHECK (confidence_score >= 0 AND confidence_score <= 1),
  model_version TEXT NOT NULL DEFAULT 'v1.0',
  processing_time_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours')
);

-- Indexes for AI predictions
CREATE INDEX IF NOT EXISTS idx_ai_predictions_type ON ai_predictions(disaster_type);
CREATE INDEX IF NOT EXISTS idx_ai_predictions_confidence ON ai_predictions(confidence_score);
CREATE INDEX IF NOT EXISTS idx_ai_predictions_created ON ai_predictions(created_at);
CREATE INDEX IF NOT EXISTS idx_ai_predictions_geom ON ai_predictions USING GIST(predicted_spread_zone);

-- Weather Data Cache
CREATE TABLE IF NOT EXISTS weather_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  weather_data JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for weather cache
CREATE INDEX IF NOT EXISTS idx_weather_cache_location ON weather_cache USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_weather_cache_expires ON weather_cache(expires_at);

-- Route Optimization Results
CREATE TABLE IF NOT EXISTS optimized_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  origin GEOGRAPHY(POINT, 4326) NOT NULL,
  destination GEOGRAPHY(POINT, 4326) NOT NULL,
  route_geojson JSONB NOT NULL,
  algorithm_used TEXT NOT NULL CHECK (algorithm_used IN ('astar', 'dijkstra', 'osrm', 'hybrid')),
  total_distance_m FLOAT,
  estimated_time_minutes FLOAT,
  traffic_factor FLOAT DEFAULT 1.0,
  hazard_avoidance_score FLOAT DEFAULT 0.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '1 hour')
);

-- Indexes for optimized routes
CREATE INDEX IF NOT EXISTS idx_optimized_routes_origin ON optimized_routes USING GIST(origin);
CREATE INDEX IF NOT EXISTS idx_optimized_routes_destination ON optimized_routes USING GIST(destination);
CREATE INDEX IF NOT EXISTS idx_optimized_routes_algorithm ON optimized_routes(algorithm_used);
CREATE INDEX IF NOT EXISTS idx_optimized_routes_expires ON optimized_routes(expires_at);

-- AI Model Performance Tracking
CREATE TABLE IF NOT EXISTS ai_model_performance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_name TEXT NOT NULL,
  model_version TEXT NOT NULL,
  prediction_type TEXT NOT NULL,
  accuracy_score FLOAT,
  processing_time_ms INTEGER,
  input_data_size INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for model performance
CREATE INDEX IF NOT EXISTS idx_ai_model_performance_name ON ai_model_performance(model_name);
CREATE INDEX IF NOT EXISTS idx_ai_model_performance_type ON ai_model_performance(prediction_type);
CREATE INDEX IF NOT EXISTS idx_ai_model_performance_created ON ai_model_performance(created_at);

-- ===== ENHANCED SOS TABLES =====

-- Add AI prediction reference to existing sos_requests
ALTER TABLE sos_requests 
ADD COLUMN IF NOT EXISTS ai_prediction_id UUID REFERENCES ai_predictions(id),
ADD COLUMN IF NOT EXISTS risk_assessment JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS evacuation_route_id UUID REFERENCES optimized_routes(id);

-- Enhanced responder status with AI insights
CREATE TABLE IF NOT EXISTS responder_ai_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES responder_orgs(id) ON DELETE CASCADE,
  current_load_score FLOAT DEFAULT 0.0,
  predicted_response_time FLOAT,
  optimal_coverage_radius FLOAT,
  ai_recommendations JSONB DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for AI insights
CREATE INDEX IF NOT EXISTS idx_responder_ai_insights_org ON responder_ai_insights(org_id);
CREATE INDEX IF NOT EXISTS idx_responder_ai_insights_load ON responder_ai_insights(current_load_score);

-- ===== HAZARD ZONE ENHANCEMENTS =====

-- Dynamic hazard zones with AI predictions
CREATE TABLE IF NOT EXISTS dynamic_hazard_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hazard_type TEXT NOT NULL CHECK (hazard_type IN ('fire', 'flood', 'earthquake', 'storm', 'other')),
  zone_geometry GEOGRAPHY(POLYGON, 4326) NOT NULL,
  intensity_level TEXT NOT NULL CHECK (intensity_level IN ('low', 'medium', 'high', 'critical')),
  confidence_score FLOAT CHECK (confidence_score >= 0 AND confidence_score <= 1),
  predicted_evolution JSONB,
  affected_population INTEGER,
  evacuation_priority INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '6 hours')
);

-- Indexes for dynamic hazard zones
CREATE INDEX IF NOT EXISTS idx_dynamic_hazard_zones_type ON dynamic_hazard_zones(hazard_type);
CREATE INDEX IF NOT EXISTS idx_dynamic_hazard_zones_intensity ON dynamic_hazard_zones(intensity_level);
CREATE INDEX IF NOT EXISTS idx_dynamic_hazard_zones_geom ON dynamic_hazard_zones USING GIST(zone_geometry);
CREATE INDEX IF NOT EXISTS idx_dynamic_hazard_zones_expires ON dynamic_hazard_zones(expires_at);

-- ===== REAL-TIME ANALYTICS TABLES =====

-- Emergency response analytics
CREATE TABLE IF NOT EXISTS response_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sos_id UUID REFERENCES sos_requests(id) ON DELETE CASCADE,
  response_time_minutes FLOAT,
  ai_prediction_accuracy FLOAT,
  route_efficiency_score FLOAT,
  responder_satisfaction_score FLOAT,
  resolution_time_minutes FLOAT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for analytics
CREATE INDEX IF NOT EXISTS idx_response_analytics_sos ON response_analytics(sos_id);
CREATE INDEX IF NOT EXISTS idx_response_analytics_created ON response_analytics(created_at);

-- System performance metrics
CREATE TABLE IF NOT EXISTS system_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_name TEXT NOT NULL,
  metric_value FLOAT NOT NULL,
  metric_unit TEXT,
  tags JSONB DEFAULT '{}'::jsonb,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for system metrics
CREATE INDEX IF NOT EXISTS idx_system_metrics_name ON system_metrics(metric_name);
CREATE INDEX IF NOT EXISTS idx_system_metrics_recorded ON system_metrics(recorded_at);

-- ===== ENHANCED FUNCTIONS =====

-- Function to get AI-enhanced nearby responders
CREATE OR REPLACE FUNCTION ai_enhanced_nearby_responders(
  p_lon DOUBLE PRECISION,
  p_lat DOUBLE PRECISION,
  p_radius_m INTEGER,
  p_emergency_type TEXT DEFAULT NULL,
  p_priority TEXT DEFAULT 'medium'
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  org_type TEXT,
  phone TEXT,
  email TEXT,
  distance_m INTEGER,
  lng DOUBLE PRECISION,
  lat DOUBLE PRECISION,
  current_load_score FLOAT,
  predicted_response_time FLOAT,
  ai_recommendation_score FLOAT
)
LANGUAGE SQL STABLE AS $$
  SELECT
    r.id, r.name, r.org_type, r.phone, r.email,
    CAST(ST_Distance(r.location, ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography) AS INTEGER) AS distance_m,
    ST_X(r.location::geometry) AS lng,
    ST_Y(r.location::geometry) AS lat,
    COALESCE(ai.current_load_score, 0.0) AS current_load_score,
    COALESCE(ai.predicted_response_time, 15.0) AS predicted_response_time,
    CASE 
      WHEN p_emergency_type = r.org_type THEN 1.0
      WHEN p_emergency_type = 'medical' AND r.org_type = 'hospital' THEN 0.9
      WHEN p_emergency_type = 'fire' AND r.org_type = 'fire' THEN 0.9
      WHEN p_emergency_type = 'police' AND r.org_type = 'police' THEN 0.9
      ELSE 0.5
    END AS ai_recommendation_score
  FROM responder_orgs r
  LEFT JOIN responder_ai_insights ai ON r.id = ai.org_id
  WHERE ST_DWithin(
    r.location,
    ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography,
    p_radius_m
  )
  AND (p_emergency_type IS NULL OR r.org_type = p_emergency_type)
  ORDER BY 
    ai_recommendation_score DESC,
    distance_m ASC,
    current_load_score ASC;
$$;

-- Function to get active hazard zones near location
CREATE OR REPLACE FUNCTION get_active_hazard_zones(
  p_lon DOUBLE PRECISION,
  p_lat DOUBLE PRECISION,
  p_radius_m INTEGER DEFAULT 5000
)
RETURNS TABLE (
  id UUID,
  hazard_type TEXT,
  intensity_level TEXT,
  confidence_score FLOAT,
  distance_m INTEGER,
  evacuation_priority INTEGER
)
LANGUAGE SQL STABLE AS $$
  SELECT
    h.id,
    h.hazard_type,
    h.intensity_level,
    h.confidence_score,
    CAST(ST_Distance(h.zone_geometry, ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography) AS INTEGER) AS distance_m,
    h.evacuation_priority
  FROM dynamic_hazard_zones h
  WHERE ST_DWithin(
    h.zone_geometry,
    ST_SetSRID(ST_MakePoint(p_lon, p_lat), 4326)::geography,
    p_radius_m
  )
  AND h.expires_at > NOW()
  ORDER BY h.evacuation_priority ASC, distance_m ASC;
$$;

-- Function to clean up expired data
CREATE OR REPLACE FUNCTION cleanup_expired_data()
RETURNS INTEGER
LANGUAGE plpgsql AS $$
DECLARE
  deleted_count INTEGER := 0;
BEGIN
  -- Clean up expired AI predictions
  DELETE FROM ai_predictions WHERE expires_at < NOW();
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  
  -- Clean up expired weather cache
  DELETE FROM weather_cache WHERE expires_at < NOW();
  
  -- Clean up expired routes
  DELETE FROM optimized_routes WHERE expires_at < NOW();
  
  -- Clean up expired hazard zones
  DELETE FROM dynamic_hazard_zones WHERE expires_at < NOW();
  
  RETURN deleted_count;
END;
$$;

-- ===== ROW LEVEL SECURITY =====

-- Enable RLS on new tables
ALTER TABLE ai_predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE weather_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE optimized_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_model_performance ENABLE ROW LEVEL SECURITY;
ALTER TABLE responder_ai_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynamic_hazard_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE response_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_metrics ENABLE ROW LEVEL SECURITY;

-- Create policies for public read access (emergency data should be accessible)
CREATE POLICY ai_predictions_read ON ai_predictions FOR SELECT USING (true);
CREATE POLICY weather_cache_read ON weather_cache FOR SELECT USING (true);
CREATE POLICY optimized_routes_read ON optimized_routes FOR SELECT USING (true);
CREATE POLICY dynamic_hazard_zones_read ON dynamic_hazard_zones FOR SELECT USING (true);

-- Create policies for service role write access
CREATE POLICY ai_predictions_write ON ai_predictions FOR ALL USING (true);
CREATE POLICY weather_cache_write ON weather_cache FOR ALL USING (true);
CREATE POLICY optimized_routes_write ON optimized_routes FOR ALL USING (true);
CREATE POLICY ai_model_performance_write ON ai_model_performance FOR ALL USING (true);
CREATE POLICY responder_ai_insights_write ON responder_ai_insights FOR ALL USING (true);
CREATE POLICY dynamic_hazard_zones_write ON dynamic_hazard_zones FOR ALL USING (true);
CREATE POLICY response_analytics_write ON response_analytics FOR ALL USING (true);
CREATE POLICY system_metrics_write ON system_metrics FOR ALL USING (true);

-- ===== SAMPLE DATA FOR TESTING =====

-- Insert sample AI prediction
INSERT INTO ai_predictions (disaster_type, input_data, predicted_spread_zone, confidence_score, model_version)
VALUES (
  'fire',
  '{"wind_speed": 15.5, "wind_direction": 270, "humidity": 45, "temperature": 28, "fire_origin": [76.785, 30.742]}',
  ST_GeogFromText('POLYGON((76.78 30.74, 76.79 30.74, 76.79 30.75, 76.78 30.75, 76.78 30.74))'),
  0.87,
  'v1.0'
);

-- Insert sample weather cache
INSERT INTO weather_cache (location, weather_data, expires_at)
VALUES (
  ST_SetSRID(ST_MakePoint(76.785, 30.742), 4326)::geography,
  '{"temperature": 28, "humidity": 45, "wind_speed": 15.5, "wind_direction": 270, "pressure": 1013.25}',
  NOW() + INTERVAL '1 hour'
);

-- Insert sample dynamic hazard zone
INSERT INTO dynamic_hazard_zones (hazard_type, zone_geometry, intensity_level, confidence_score, affected_population, evacuation_priority)
VALUES (
  'fire',
  ST_GeogFromText('POLYGON((76.77 30.737, 76.80 30.737, 76.80 30.748, 76.77 30.748, 76.77 30.737))'),
  'high',
  0.85,
  150,
  1
);

-- ===== TRIGGERS =====

-- Trigger to update responder AI insights when responder status changes
CREATE OR REPLACE FUNCTION update_responder_ai_insights()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO responder_ai_insights (org_id, current_load_score, predicted_response_time, updated_at)
  VALUES (NEW.org_id, 
          CASE NEW.status 
            WHEN 'available' THEN 0.0
            WHEN 'busy' THEN 0.7
            WHEN 'offline' THEN 1.0
            ELSE 0.5
          END,
          CASE NEW.status
            WHEN 'available' THEN 5.0
            WHEN 'busy' THEN 15.0
            WHEN 'offline' THEN 999.0
            ELSE 10.0
          END,
          NOW())
  ON CONFLICT (org_id) 
  DO UPDATE SET
    current_load_score = EXCLUDED.current_load_score,
    predicted_response_time = EXCLUDED.predicted_response_time,
    updated_at = EXCLUDED.updated_at;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for responder status updates
DROP TRIGGER IF EXISTS trg_update_responder_ai_insights ON responder_status;
CREATE TRIGGER trg_update_responder_ai_insights
  AFTER INSERT OR UPDATE ON responder_status
  FOR EACH ROW
  EXECUTE FUNCTION update_responder_ai_insights();

-- ===== REALTIME SUBSCRIPTIONS =====

-- Enable realtime for new tables (to be configured in Supabase dashboard)
-- ALTER PUBLICATION supabase_realtime ADD TABLE ai_predictions;
-- ALTER PUBLICATION supabase_realtime ADD TABLE dynamic_hazard_zones;
-- ALTER PUBLICATION supabase_realtime ADD TABLE responder_ai_insights;

-- ===== PERFORMANCE OPTIMIZATION =====

-- Create materialized view for frequently accessed data
CREATE MATERIALIZED VIEW IF NOT EXISTS emergency_dashboard_data AS
SELECT 
  s.id as sos_id,
  s.emergency_type,
  s.priority,
  s.status,
  s.created_at,
  ST_X(s.location::geometry) as lng,
  ST_Y(s.location::geometry) as lat,
  ai.confidence_score as ai_confidence,
  ai.disaster_type as predicted_disaster_type,
  hz.intensity_level as nearby_hazard_intensity,
  COUNT(n.id) as notification_count
FROM sos_requests s
LEFT JOIN ai_predictions ai ON s.ai_prediction_id = ai.id
LEFT JOIN dynamic_hazard_zones hz ON ST_DWithin(s.location, hz.zone_geometry, 1000)
LEFT JOIN sos_notifications n ON s.id = n.sos_id
WHERE s.created_at > NOW() - INTERVAL '24 hours'
GROUP BY s.id, s.emergency_type, s.priority, s.status, s.created_at, s.location, ai.confidence_score, ai.disaster_type, hz.intensity_level;

-- Create index on materialized view
CREATE INDEX IF NOT EXISTS idx_emergency_dashboard_sos_id ON emergency_dashboard_data(sos_id);
CREATE INDEX IF NOT EXISTS idx_emergency_dashboard_created ON emergency_dashboard_data(created_at);

-- Refresh materialized view function
CREATE OR REPLACE FUNCTION refresh_emergency_dashboard()
RETURNS VOID AS $$
BEGIN
  REFRESH MATERIALIZED VIEW emergency_dashboard_data;
END;
$$ LANGUAGE plpgsql;

-- ===== COMPLETION MESSAGE =====
DO $$
BEGIN
  RAISE NOTICE 'AI-Enhanced Database Schema Setup Complete!';
  RAISE NOTICE 'New tables created: ai_predictions, weather_cache, optimized_routes, ai_model_performance, responder_ai_insights, dynamic_hazard_zones, response_analytics, system_metrics';
  RAISE NOTICE 'Enhanced functions: ai_enhanced_nearby_responders, get_active_hazard_zones, cleanup_expired_data';
  RAISE NOTICE 'Materialized view created: emergency_dashboard_data';
  RAISE NOTICE 'Remember to enable realtime subscriptions in Supabase dashboard for new tables';
END $$;
