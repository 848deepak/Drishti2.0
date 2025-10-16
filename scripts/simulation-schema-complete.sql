-- Simulation Database Schema (Complete with Dependencies)
-- Real-time disaster progression simulation tables

-- ===== PREREQUISITE TABLES =====
-- Ensure these tables exist before creating simulation tables

-- Check if hazard_scenarios exists, create if not
CREATE TABLE IF NOT EXISTS hazard_scenarios (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255),
  description TEXT,
  affected_segments JSONB,
  hazard_zones JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Check if users exists, create if not
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('user', 'police', 'fire_station', 'ngo', 'admin')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== SIMULATION SESSIONS =====

CREATE TABLE IF NOT EXISTS simulation_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scenario_id INTEGER REFERENCES hazard_scenarios(id),
  start_time TIMESTAMPTZ NOT NULL,
  current_sim_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ,
  speed_multiplier FLOAT DEFAULT 1.0,
  status TEXT NOT NULL CHECK (status IN ('running', 'paused', 'completed', 'stopped')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_simulation_sessions_status ON simulation_sessions(status);
CREATE INDEX IF NOT EXISTS idx_simulation_sessions_created_by ON simulation_sessions(created_by);
CREATE INDEX IF NOT EXISTS idx_simulation_sessions_scenario ON simulation_sessions(scenario_id);

-- ===== DISASTER PROGRESSION STATES =====

CREATE TABLE IF NOT EXISTS disaster_progression_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simulation_id UUID REFERENCES simulation_sessions(id) ON DELETE CASCADE,
  sim_timestamp TIMESTAMPTZ NOT NULL,
  disaster_type TEXT NOT NULL CHECK (disaster_type IN ('fire', 'flood', 'earthquake', 'storm')),
  affected_zone GEOGRAPHY(POLYGON, 4326),
  intensity_map JSONB DEFAULT '{}'::jsonb,
  affected_tiles TEXT[] DEFAULT '{}',
  evacuation_zones JSONB DEFAULT '[]'::jsonb,
  casualties_estimate INTEGER DEFAULT 0,
  buildings_affected INTEGER DEFAULT 0,
  confidence_score FLOAT DEFAULT 0.5,
  processing_time_ms INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_disaster_progression_simulation ON disaster_progression_states(simulation_id);
CREATE INDEX IF NOT EXISTS idx_disaster_progression_timestamp ON disaster_progression_states(sim_timestamp);
CREATE INDEX IF NOT EXISTS idx_disaster_progression_type ON disaster_progression_states(disaster_type);
CREATE INDEX IF NOT EXISTS idx_disaster_progression_zone ON disaster_progression_states USING GIST(affected_zone);

-- ===== ROUTE RECALCULATION HISTORY =====

CREATE TABLE IF NOT EXISTS dynamic_route_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simulation_id UUID REFERENCES simulation_sessions(id) ON DELETE CASCADE,
  trigger_timestamp TIMESTAMPTZ NOT NULL,
  affected_routes JSONB DEFAULT '[]'::jsonb,
  recalculation_time_ms INTEGER DEFAULT 0,
  routes_invalidated INTEGER DEFAULT 0,
  routes_recalculated INTEGER DEFAULT 0,
  hazard_type TEXT,
  affected_segments TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_route_updates_simulation ON dynamic_route_updates(simulation_id);
CREATE INDEX IF NOT EXISTS idx_route_updates_timestamp ON dynamic_route_updates(trigger_timestamp);
CREATE INDEX IF NOT EXISTS idx_route_updates_hazard_type ON dynamic_route_updates(hazard_type);

-- ===== SIMULATION METRICS =====

CREATE TABLE IF NOT EXISTS simulation_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simulation_id UUID REFERENCES simulation_sessions(id) ON DELETE CASCADE,
  metric_timestamp TIMESTAMPTZ NOT NULL,
  total_area_affected FLOAT DEFAULT 0.0, -- km²
  total_population_at_risk INTEGER DEFAULT 0,
  total_buildings_affected INTEGER DEFAULT 0,
  evacuation_progress FLOAT DEFAULT 0.0, -- percentage
  routes_recalculated INTEGER DEFAULT 0,
  notifications_sent INTEGER DEFAULT 0,
  average_response_time FLOAT DEFAULT 0.0, -- seconds
  system_performance_score FLOAT DEFAULT 0.0, -- 0-1
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_simulation_metrics_simulation ON simulation_metrics(simulation_id);
CREATE INDEX IF NOT EXISTS idx_simulation_metrics_timestamp ON simulation_metrics(metric_timestamp);

-- ===== SIMULATION EVENTS =====

CREATE TABLE IF NOT EXISTS simulation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simulation_id UUID REFERENCES simulation_sessions(id) ON DELETE CASCADE,
  event_timestamp TIMESTAMPTZ NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'fire_spread', 'flood_expansion', 'earthquake_aftershock', 
    'route_update', 'notification_sent', 'evacuation_zone_created',
    'hazard_zone_expanded', 'route_blocked', 'alternative_route_found'
  )),
  event_data JSONB DEFAULT '{}'::jsonb,
  severity TEXT DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  affected_tiles TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_simulation_events_simulation ON simulation_events(simulation_id);
CREATE INDEX IF NOT EXISTS idx_simulation_events_timestamp ON simulation_events(event_timestamp);
CREATE INDEX IF NOT EXISTS idx_simulation_events_type ON simulation_events(event_type);
CREATE INDEX IF NOT EXISTS idx_simulation_events_severity ON simulation_events(severity);

-- ===== SIMULATION PERFORMANCE =====

CREATE TABLE IF NOT EXISTS simulation_performance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simulation_id UUID REFERENCES simulation_sessions(id) ON DELETE CASCADE,
  performance_timestamp TIMESTAMPTZ NOT NULL,
  cpu_usage FLOAT DEFAULT 0.0, -- percentage
  memory_usage FLOAT DEFAULT 0.0, -- MB
  calculation_time_ms INTEGER DEFAULT 0,
  route_recalc_time_ms INTEGER DEFAULT 0,
  notification_delay_ms INTEGER DEFAULT 0,
  active_simulations INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_simulation_performance_simulation ON simulation_performance(simulation_id);
CREATE INDEX IF NOT EXISTS idx_simulation_performance_timestamp ON simulation_performance(performance_timestamp);

-- ===== SIMULATION CONFIGURATIONS =====

CREATE TABLE IF NOT EXISTS simulation_configurations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  time_step_minutes INTEGER DEFAULT 5,
  max_duration_hours INTEGER DEFAULT 24,
  auto_recalculate_routes BOOLEAN DEFAULT true,
  send_proactive_alerts BOOLEAN DEFAULT true,
  update_interval_ms INTEGER DEFAULT 1000,
  fire_spread_model JSONB DEFAULT '{}'::jsonb,
  flood_expansion_model JSONB DEFAULT '{}'::jsonb,
  earthquake_model JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ===== SIMULATION SCENARIOS =====

CREATE TABLE IF NOT EXISTS simulation_scenarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  scenario_type TEXT NOT NULL CHECK (scenario_type IN ('single_hazard', 'multi_hazard', 'cascading')),
  initial_conditions JSONB DEFAULT '{}'::jsonb,
  disaster_sequence JSONB DEFAULT '[]'::jsonb,
  expected_duration_hours INTEGER DEFAULT 12,
  difficulty_level TEXT DEFAULT 'medium' CHECK (difficulty_level IN ('easy', 'medium', 'hard', 'expert')),
  created_by UUID REFERENCES users(id),
  is_public BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_simulation_scenarios_type ON simulation_scenarios(scenario_type);
CREATE INDEX IF NOT EXISTS idx_simulation_scenarios_public ON simulation_scenarios(is_public);
CREATE INDEX IF NOT EXISTS idx_simulation_scenarios_created_by ON simulation_scenarios(created_by);

-- ===== SIMULATION ALERTS =====

CREATE TABLE IF NOT EXISTS simulation_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simulation_id UUID REFERENCES simulation_sessions(id) ON DELETE CASCADE,
  alert_timestamp TIMESTAMPTZ NOT NULL,
  alert_type TEXT NOT NULL CHECK (alert_type IN (
    'hazard_approaching', 'route_unsafe', 'evacuation_priority', 
    'shelter_full', 'system_overload', 'simulation_complete'
  )),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  message TEXT NOT NULL,
  affected_users UUID[] DEFAULT '{}',
  affected_tiles TEXT[] DEFAULT '{}',
  action_required TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_simulation_alerts_simulation ON simulation_alerts(simulation_id);
CREATE INDEX IF NOT EXISTS idx_simulation_alerts_timestamp ON simulation_alerts(alert_timestamp);
CREATE INDEX IF NOT EXISTS idx_simulation_alerts_type ON simulation_alerts(alert_type);
CREATE INDEX IF NOT EXISTS idx_simulation_alerts_severity ON simulation_alerts(severity);

-- ===== TRIGGERS =====

-- Update simulation session timestamp
CREATE OR REPLACE FUNCTION update_simulation_session_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE simulation_sessions 
  SET updated_at = NOW() 
  WHERE id = NEW.simulation_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_simulation_session_timestamp
  AFTER INSERT OR UPDATE ON disaster_progression_states
  FOR EACH ROW
  EXECUTE FUNCTION update_simulation_session_timestamp();

-- Update simulation metrics
CREATE OR REPLACE FUNCTION update_simulation_metrics()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO simulation_metrics (
    simulation_id,
    metric_timestamp,
    total_area_affected,
    total_population_at_risk,
    total_buildings_affected,
    routes_recalculated,
    notifications_sent
  )
  SELECT 
    NEW.simulation_id,
    NEW.sim_timestamp,
    ST_Area(NEW.affected_zone::geometry) / 1000000, -- Convert to km²
    NEW.casualties_estimate,
    NEW.buildings_affected,
    0, -- Will be updated by route updates
    0  -- Will be updated by notifications
  ON CONFLICT (simulation_id, metric_timestamp) 
  DO UPDATE SET
    total_area_affected = EXCLUDED.total_area_affected,
    total_population_at_risk = EXCLUDED.total_population_at_risk,
    total_buildings_affected = EXCLUDED.total_buildings_affected;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_simulation_metrics
  AFTER INSERT ON disaster_progression_states
  FOR EACH ROW
  EXECUTE FUNCTION update_simulation_metrics();

-- ===== VIEWS =====

-- Active simulations view
CREATE OR REPLACE VIEW active_simulations AS
SELECT 
  s.id,
  s.scenario_id,
  s.start_time,
  s.current_sim_time,
  s.speed_multiplier,
  s.status,
  s.created_by,
  u.name as created_by_name,
  hc.name as scenario_name,
  'hazard_scenario' as scenario_type,
  COALESCE(m.total_area_affected, 0) as total_area_affected,
  COALESCE(m.total_population_at_risk, 0) as total_population_at_risk,
  COALESCE(m.total_buildings_affected, 0) as total_buildings_affected,
  COALESCE(m.evacuation_progress, 0) as evacuation_progress
FROM simulation_sessions s
LEFT JOIN users u ON s.created_by = u.id
LEFT JOIN hazard_scenarios hc ON s.scenario_id = hc.id
LEFT JOIN LATERAL (
  SELECT * FROM simulation_metrics 
  WHERE simulation_id = s.id 
  ORDER BY metric_timestamp DESC 
  LIMIT 1
) m ON true
WHERE s.status IN ('running', 'paused');

-- Simulation performance summary
CREATE OR REPLACE VIEW simulation_performance_summary AS
SELECT 
  s.id as simulation_id,
  s.status,
  COUNT(DISTINCT dps.id) as total_disaster_states,
  COUNT(DISTINCT dru.id) as total_route_updates,
  COUNT(DISTINCT sa.id) as total_alerts,
  AVG(dru.recalculation_time_ms) as avg_recalc_time_ms,
  MAX(dru.routes_recalculated) as max_routes_recalculated,
  AVG(sp.cpu_usage) as avg_cpu_usage,
  AVG(sp.memory_usage) as avg_memory_usage
FROM simulation_sessions s
LEFT JOIN disaster_progression_states dps ON s.id = dps.simulation_id
LEFT JOIN dynamic_route_updates dru ON s.id = dru.simulation_id
LEFT JOIN simulation_alerts sa ON s.id = sa.simulation_id
LEFT JOIN simulation_performance sp ON s.id = sp.simulation_id
GROUP BY s.id, s.status;

-- ===== FUNCTIONS =====

-- Get simulation state at specific time
CREATE OR REPLACE FUNCTION get_simulation_state_at_time(
  p_simulation_id UUID,
  p_sim_timestamp TIMESTAMPTZ
)
RETURNS TABLE (
  disaster_type TEXT,
  affected_zone GEOGRAPHY,
  intensity_map JSONB,
  casualties_estimate INTEGER,
  buildings_affected INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    dps.disaster_type,
    dps.affected_zone,
    dps.intensity_map,
    dps.casualties_estimate,
    dps.buildings_affected
  FROM disaster_progression_states dps
  WHERE dps.simulation_id = p_simulation_id
    AND dps.sim_timestamp <= p_sim_timestamp
  ORDER BY dps.sim_timestamp DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

-- Get simulation timeline
CREATE OR REPLACE FUNCTION get_simulation_timeline(
  p_simulation_id UUID,
  p_start_time TIMESTAMPTZ,
  p_end_time TIMESTAMPTZ
)
RETURNS TABLE (
  event_timestamp TIMESTAMPTZ,
  event_type TEXT,
  event_data JSONB,
  severity TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    se.event_timestamp,
    se.event_type,
    se.event_data,
    se.severity
  FROM simulation_events se
  WHERE se.simulation_id = p_simulation_id
    AND se.event_timestamp BETWEEN p_start_time AND p_end_time
  ORDER BY se.event_timestamp;
END;
$$ LANGUAGE plpgsql;

-- Clean up old simulation data
CREATE OR REPLACE FUNCTION cleanup_old_simulation_data(
  p_days_to_keep INTEGER DEFAULT 30
)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER := 0;
BEGIN
  -- Delete old completed simulations
  DELETE FROM simulation_sessions 
  WHERE status = 'completed' 
    AND updated_at < NOW() - INTERVAL '1 day' * p_days_to_keep;
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  
  -- Delete old progression states
  DELETE FROM disaster_progression_states 
  WHERE created_at < NOW() - INTERVAL '1 day' * p_days_to_keep;
  
  -- Delete old performance data
  DELETE FROM simulation_performance 
  WHERE created_at < NOW() - INTERVAL '1 day' * p_days_to_keep;
  
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- ===== ROW LEVEL SECURITY =====

-- Enable RLS on simulation tables
ALTER TABLE simulation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE disaster_progression_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynamic_route_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE simulation_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE simulation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE simulation_alerts ENABLE ROW LEVEL SECURITY;

-- RLS policies for simulation sessions
CREATE POLICY "Users can view their own simulations" ON simulation_sessions
  FOR SELECT USING (created_by = auth.uid());

CREATE POLICY "Users can create simulations" ON simulation_sessions
  FOR INSERT WITH CHECK (created_by = auth.uid());

CREATE POLICY "Users can update their own simulations" ON simulation_sessions
  FOR UPDATE USING (created_by = auth.uid());

-- RLS policies for simulation data
CREATE POLICY "Users can view simulation data for their simulations" ON disaster_progression_states
  FOR SELECT USING (
    simulation_id IN (
      SELECT id FROM simulation_sessions WHERE created_by = auth.uid()
    )
  );

CREATE POLICY "Users can view route updates for their simulations" ON dynamic_route_updates
  FOR SELECT USING (
    simulation_id IN (
      SELECT id FROM simulation_sessions WHERE created_by = auth.uid()
    )
  );

-- ===== COMMENTS =====

COMMENT ON TABLE simulation_sessions IS 'Active and completed disaster simulation sessions';
COMMENT ON TABLE disaster_progression_states IS 'Time-stepped disaster progression states for each simulation';
COMMENT ON TABLE dynamic_route_updates IS 'History of route recalculations triggered by disaster progression';
COMMENT ON TABLE simulation_metrics IS 'Aggregated metrics for each simulation at different time points';
COMMENT ON TABLE simulation_events IS 'Timeline of events during simulation execution';
COMMENT ON TABLE simulation_performance IS 'System performance metrics during simulation execution';
COMMENT ON TABLE simulation_configurations IS 'Reusable simulation configuration templates';
COMMENT ON TABLE simulation_scenarios IS 'Predefined disaster scenarios for simulations';
COMMENT ON TABLE simulation_alerts IS 'Alerts generated during simulation execution';
