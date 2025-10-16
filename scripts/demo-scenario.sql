-- Comprehensive Demo Scenario: Wildfire + Flood Combination
-- This script creates a realistic multi-hazard scenario for demonstration

-- ===== DEMO SCENARIO: WILDFIRE + FLOOD COMBINATION =====

INSERT INTO simulation_scenarios (
  id,
  name,
  description,
  scenario_type,
  initial_conditions,
  disaster_sequence,
  expected_duration_hours,
  difficulty_level,
  is_public
) VALUES (
  'demo_wildfire_flood_2024',
  'Wildfire + Flood Combined Event - Chandigarh',
  'A comprehensive multi-hazard scenario combining wildfire spread with flash flooding. Demonstrates cascading disasters, evacuation route optimization, and real-time response coordination.',
  'cascading',
  '{
    "location": {
      "city": "Chandigarh",
      "center": [76.7794, 30.7333],
      "bounds": {
        "north": 30.762,
        "south": 30.704,
        "east": 76.860,
        "west": 76.730
      }
    },
    "weather": {
      "initial": {
        "temperature": 35,
        "humidity": 25,
        "wind_speed": 15,
        "wind_direction": 45,
        "pressure": 1005
      },
      "forecast": {
        "rainfall_start": "2024-06-15T11:30:00Z",
        "rainfall_intensity": 45,
        "storm_duration": 4
      }
    },
    "terrain": {
      "elevation_range": [300, 400],
      "slope_variation": 15,
      "drainage_capacity": 25
    },
    "infrastructure": {
      "population_density": 1500,
      "building_density": 800,
      "road_network_coverage": 0.85,
      "emergency_services": 12
    }
  }',
  '[
    {
      "phase": 1,
      "name": "Fire Ignition",
      "start_time": "2024-06-15T10:00:00Z",
      "duration_minutes": 30,
      "disaster_type": "fire",
      "description": "Wildfire ignites in dry forest area due to high temperatures and low humidity",
      "parameters": {
        "origin": [76.78, 30.74],
        "fuel_type": "dry_grass",
        "wind_speed": 15,
        "humidity": 25,
        "temperature": 35
      }
    },
    {
      "phase": 2,
      "name": "Fire Spread",
      "start_time": "2024-06-15T10:30:00Z",
      "duration_minutes": 90,
      "disaster_type": "fire",
      "description": "Fire spreads northeast due to strong winds, threatening residential areas",
      "parameters": {
        "wind_direction": 45,
        "spread_rate": 2.5,
        "affected_area_km2": 5.2
      }
    },
    {
      "phase": 3,
      "name": "Storm Development",
      "start_time": "2024-06-15T11:00:00Z",
      "duration_minutes": 30,
      "disaster_type": "storm",
      "description": "Thunderstorm develops with heavy rainfall approaching the area",
      "parameters": {
        "rainfall_intensity": 45,
        "wind_speed": 25,
        "pressure_drop": 15
      }
    },
    {
      "phase": 4,
      "name": "Flash Flooding",
      "start_time": "2024-06-15T11:30:00Z",
      "duration_minutes": 120,
      "disaster_type": "flood",
      "description": "Heavy rainfall causes flash flooding in low-lying areas, complicating evacuation",
      "parameters": {
        "rainfall_intensity": 45,
        "flood_depth_max": 2.5,
        "affected_area_km2": 8.7
      }
    },
    {
      "phase": 5,
      "name": "Fire Suppression",
      "start_time": "2024-06-15T12:00:00Z",
      "duration_minutes": 60,
      "disaster_type": "fire",
      "description": "Rain helps suppress fire but creates new hazards with flooding",
      "parameters": {
        "fire_suppression_rate": 0.3,
        "new_hazards": ["flooding", "mudslides"]
      }
    },
    {
      "phase": 6,
      "name": "Recovery Phase",
      "start_time": "2024-06-15T13:00:00Z",
      "duration_minutes": 180,
      "disaster_type": "combined",
      "description": "Gradual recovery with ongoing flood risk and fire cleanup",
      "parameters": {
        "recovery_rate": 0.1,
        "ongoing_risks": ["flooding", "structural_damage"]
      }
    }
  ]',
  6,
  'hard',
  true
);

-- ===== DEMO HAZARD SCENARIOS =====

-- Fire scenario
INSERT INTO hazard_scenarios (
  id,
  name,
  description,
  scenario_type,
  affected_segments,
  hazard_zones,
  initial_disaster_states
) VALUES (
  'demo_fire_scenario',
  'Chandigarh Wildfire Scenario',
  'Wildfire spreading from forest area towards residential zones',
  'fire',
  '{
    "blocked_segments": ["seg_101", "seg_102", "seg_103"],
    "congested_segments": ["seg_104", "seg_105"],
    "affected_roads": [
      {
        "id": "seg_101",
        "name": "Highway 101",
        "status": "blocked",
        "blocked_at": "2024-06-15T10:45:00Z",
        "estimated_clearance": "2024-06-15T14:00:00Z"
      },
      {
        "id": "seg_102", 
        "name": "Forest Road",
        "status": "blocked",
        "blocked_at": "2024-06-15T10:30:00Z",
        "estimated_clearance": "2024-06-15T16:00:00Z"
      }
    ]
  }',
  '[
    {
      "id": "fire_zone_1",
      "type": "fire",
      "geometry": {
        "type": "Polygon",
        "coordinates": [[
          [76.78, 30.74],
          [76.79, 30.74],
          [76.79, 30.75],
          [76.78, 30.75],
          [76.78, 30.74]
        ]]
      },
      "properties": {
        "hazard_type": "fire",
        "intensity": 0.8,
        "spread_rate": 2.5,
        "confidence": 0.85
      }
    }
  ]',
  '[
    {
      "disaster_type": "fire",
      "affected_zone": {
        "type": "Polygon",
        "coordinates": [[
          [76.78, 30.74],
          [76.79, 30.74],
          [76.79, 30.75],
          [76.78, 30.75],
          [76.78, 30.74]
        ]]
      },
      "intensity_map": {
        "center": 0.8,
        "perimeter": 0.6
      },
      "casualties_estimate": 0,
      "buildings_affected": 0,
      "timestamp": "2024-06-15T10:00:00Z"
    }
  ]'
);

-- Flood scenario
INSERT INTO hazard_scenarios (
  id,
  name,
  description,
  scenario_type,
  affected_segments,
  hazard_zones,
  initial_disaster_states
) VALUES (
  'demo_flood_scenario',
  'Chandigarh Flash Flood Scenario',
  'Flash flooding in low-lying areas due to heavy rainfall',
  'flood',
  '{
    "blocked_segments": ["seg_201", "seg_202"],
    "congested_segments": ["seg_203", "seg_204", "seg_205"],
    "affected_roads": [
      {
        "id": "seg_201",
        "name": "Riverside Road",
        "status": "blocked",
        "blocked_at": "2024-06-15T11:45:00Z",
        "flood_depth": 1.2,
        "estimated_clearance": "2024-06-15T15:30:00Z"
      },
      {
        "id": "seg_202",
        "name": "Lowland Avenue", 
        "status": "blocked",
        "blocked_at": "2024-06-15T12:00:00Z",
        "flood_depth": 2.1,
        "estimated_clearance": "2024-06-15T16:00:00Z"
      }
    ]
  }',
  '[
    {
      "id": "flood_zone_1",
      "type": "flood",
      "geometry": {
        "type": "Polygon",
        "coordinates": [[
          [76.75, 30.72],
          [76.77, 30.72],
          [76.77, 30.74],
          [76.75, 30.74],
          [76.75, 30.72]
        ]]
      },
      "properties": {
        "hazard_type": "flood",
        "water_level": 1.5,
        "flow_velocity": 2.0,
        "confidence": 0.9
      }
    }
  ]',
  '[
    {
      "disaster_type": "flood",
      "affected_zone": {
        "type": "Polygon",
        "coordinates": [[
          [76.75, 30.72],
          [76.77, 30.72],
          [76.77, 30.74],
          [76.75, 30.74],
          [76.75, 30.72]
        ]]
      },
      "intensity_map": {
        "water_level": 1.5,
        "flow_velocity": 2.0
      },
      "casualties_estimate": 0,
      "buildings_affected": 0,
      "timestamp": "2024-06-15T11:30:00Z"
    }
  ]'
);

-- Combined scenario
INSERT INTO hazard_scenarios (
  id,
  name,
  description,
  scenario_type,
  affected_segments,
  hazard_zones,
  initial_disaster_states
) VALUES (
  'demo_combined_scenario',
  'Chandigarh Wildfire + Flood Combined',
  'Multi-hazard scenario combining wildfire and flash flooding',
  'multi_hazard',
  '{
    "blocked_segments": ["seg_101", "seg_102", "seg_201", "seg_202"],
    "congested_segments": ["seg_103", "seg_104", "seg_105", "seg_203", "seg_204"],
    "affected_roads": [
      {
        "id": "seg_101",
        "name": "Highway 101",
        "status": "blocked",
        "hazard_type": "fire",
        "blocked_at": "2024-06-15T10:45:00Z"
      },
      {
        "id": "seg_201",
        "name": "Riverside Road",
        "status": "blocked", 
        "hazard_type": "flood",
        "blocked_at": "2024-06-15T11:45:00Z"
      }
    ]
  }',
  '[
    {
      "id": "fire_zone_1",
      "type": "fire",
      "geometry": {
        "type": "Polygon",
        "coordinates": [[
          [76.78, 30.74],
          [76.79, 30.74],
          [76.79, 30.75],
          [76.78, 30.75],
          [76.78, 30.74]
        ]]
      },
      "properties": {
        "hazard_type": "fire",
        "intensity": 0.8,
        "spread_rate": 2.5
      }
    },
    {
      "id": "flood_zone_1",
      "type": "flood",
      "geometry": {
        "type": "Polygon",
        "coordinates": [[
          [76.75, 30.72],
          [76.77, 30.72],
          [76.77, 30.74],
          [76.75, 30.74],
          [76.75, 30.72]
        ]]
      },
      "properties": {
        "hazard_type": "flood",
        "water_level": 1.5,
        "flow_velocity": 2.0
      }
    }
  ]',
  '[
    {
      "disaster_type": "fire",
      "affected_zone": {
        "type": "Polygon",
        "coordinates": [[
          [76.78, 30.74],
          [76.79, 30.74],
          [76.79, 30.75],
          [76.78, 30.75],
          [76.78, 30.74]
        ]]
      },
      "intensity_map": {
        "center": 0.8,
        "perimeter": 0.6
      },
      "casualties_estimate": 0,
      "buildings_affected": 0,
      "timestamp": "2024-06-15T10:00:00Z"
    },
    {
      "disaster_type": "flood",
      "affected_zone": {
        "type": "Polygon",
        "coordinates": [[
          [76.75, 30.72],
          [76.77, 30.72],
          [76.77, 30.74],
          [76.75, 30.74],
          [76.75, 30.72]
        ]]
      },
      "intensity_map": {
        "water_level": 1.5,
        "flow_velocity": 2.0
      },
      "casualties_estimate": 0,
      "buildings_affected": 0,
      "timestamp": "2024-06-15T11:30:00Z"
    }
  ]'
);

-- ===== DEMO SIMULATION CONFIGURATION =====

INSERT INTO simulation_configurations (
  name,
  description,
  time_step_minutes,
  max_duration_hours,
  auto_recalculate_routes,
  send_proactive_alerts,
  update_interval_ms,
  fire_spread_model,
  flood_expansion_model,
  earthquake_model
) VALUES (
  'Demo Multi-Hazard Configuration',
  'Optimized configuration for multi-hazard disaster simulation demonstrations',
  5,
  24,
  true,
  true,
  1000,
  '{
    "base_spread_rate": 0.5,
    "wind_factor": 1.5,
    "humidity_factor": 0.8,
    "temperature_factor": 1.2,
    "fuel_type_multipliers": {
      "dry_grass": 2.0,
      "forest": 1.5,
      "urban": 0.8,
      "agricultural": 1.2
    }
  }',
  '{
    "base_accumulation_rate": 0.1,
    "terrain_factor": 1.2,
    "drainage_efficiency": 0.7,
    "urban_runoff_factor": 1.5,
    "flow_velocity_model": "manning"
  }',
  '{
    "aftershock_probability": 0.3,
    "damage_progression_rate": 0.1,
    "building_vulnerability": {
      "residential": 0.8,
      "commercial": 0.6,
      "industrial": 0.4
    }
  }'
);

-- ===== DEMO EVACUATION ZONES =====

-- Create evacuation zones for the demo scenario
INSERT INTO evacuation_zones (
  id,
  name,
  zone_type,
  priority_level,
  geometry,
  capacity,
  current_occupancy,
  facilities,
  access_routes
) VALUES (
  'demo_evac_zone_1',
  'Chandigarh Sports Complex',
  'shelter',
  1,
  'SRID=4326;POLYGON((76.80 30.75, 76.81 30.75, 76.81 30.76, 76.80 30.76, 76.80 30.75))',
  5000,
  0,
  '{
    "medical_facilities": true,
    "food_services": true,
    "communication": true,
    "parking": true
  }',
  '["route_evac_1", "route_evac_2", "route_evac_3"]'
),
(
  'demo_evac_zone_2',
  'University Campus',
  'shelter',
  2,
  'SRID=4326;POLYGON((76.82 30.73, 76.83 30.73, 76.83 30.74, 76.82 30.74, 76.82 30.73))',
  3000,
  0,
  '{
    "medical_facilities": true,
    "food_services": true,
    "communication": true,
    "parking": true
  }',
  '["route_evac_4", "route_evac_5"]'
),
(
  'demo_evac_zone_3',
  'Shopping Mall Complex',
  'shelter',
  3,
  'SRID=4326;POLYGON((76.84 30.72, 76.85 30.72, 76.85 30.73, 76.84 30.73, 76.84 30.72))',
  2000,
  0,
  '{
    "medical_facilities": false,
    "food_services": true,
    "communication": true,
    "parking": true
  }',
  '["route_evac_6"]'
);

-- ===== DEMO RESPONSE TEAMS =====

-- Create response teams for the demo
INSERT INTO responder_orgs (
  id,
  name,
  org_type,
  location,
  service_radius_m,
  capacity,
  current_load,
  specializations
) VALUES (
  'demo_fire_dept_1',
  'Chandigarh Fire Station #1',
  'fire_station',
  'SRID=4326;POINT(76.79 30.74)',
  10000,
  50,
  0,
  '["fire_suppression", "rescue", "hazardous_materials"]'
),
(
  'demo_police_dept_1',
  'Chandigarh Police Station #1',
  'police',
  'SRID=4326;POINT(76.78 30.73)',
  15000,
  100,
  0,
  '["traffic_control", "evacuation", "security"]'
),
(
  'demo_hospital_1',
  'Chandigarh General Hospital',
  'hospital',
  'SRID=4326;POINT(76.81 30.75)',
  20000,
  200,
  0,
  '["emergency_medicine", "trauma_care", "ambulance_services"]'
),
(
  'demo_ngo_1',
  'Disaster Relief NGO',
  'ngo',
  'SRID=4326;POINT(76.80 30.72)',
  5000,
  30,
  0,
  '["evacuation_support", "shelter_management", "community_outreach"]'
);

-- ===== DEMO ROAD NETWORK =====

-- Create road segments for the demo scenario
INSERT INTO road_segments (
  id,
  geometry,
  base_capacity,
  base_travel_time,
  road_type,
  name,
  start_node,
  end_node
) VALUES 
-- Highway segments
('seg_101', 'SRID=4326;LINESTRING(76.78 30.74, 76.79 30.74)', 1000, 300, 'highway', 'Highway 101', 'node_101', 'node_102'),
('seg_102', 'SRID=4326;LINESTRING(76.77 30.73, 76.78 30.73)', 800, 240, 'highway', 'Forest Road', 'node_102', 'node_103'),
('seg_103', 'SRID=4326;LINESTRING(76.79 30.75, 76.80 30.75)', 1200, 180, 'highway', 'Main Boulevard', 'node_103', 'node_104'),

-- Arterial roads
('seg_104', 'SRID=4326;LINESTRING(76.78 30.72, 76.79 30.72)', 600, 200, 'arterial', 'City Center Road', 'node_104', 'node_105'),
('seg_105', 'SRID=4326;LINESTRING(76.80 30.73, 76.81 30.73)', 500, 150, 'arterial', 'University Avenue', 'node_105', 'node_106'),

-- Local roads
('seg_201', 'SRID=4326;LINESTRING(76.75 30.72, 76.76 30.72)', 300, 120, 'local', 'Riverside Road', 'node_201', 'node_202'),
('seg_202', 'SRID=4326;LINESTRING(76.76 30.73, 76.77 30.73)', 250, 100, 'local', 'Lowland Avenue', 'node_202', 'node_203'),
('seg_203', 'SRID=4326;LINESTRING(76.77 30.74, 76.78 30.74)', 400, 90, 'local', 'Residential Street', 'node_203', 'node_204'),
('seg_204', 'SRID=4326;LINESTRING(76.78 30.75, 76.79 30.75)', 350, 80, 'local', 'Commercial Street', 'node_204', 'node_205'),
('seg_205', 'SRID=4326;LINESTRING(76.79 30.76, 76.80 30.76)', 300, 70, 'local', 'Park Road', 'node_205', 'node_206');

-- ===== DEMO SAFE LOCATIONS =====

-- Create safe locations for evacuation
INSERT INTO safe_locations (
  id,
  location,
  type,
  capacity,
  facilities,
  access_roads
) VALUES 
('safe_1', 'SRID=4326;POINT(76.80 30.75)', 'shelter', 5000, '["medical", "food", "communication"]', '["seg_103", "seg_105"]'),
('safe_2', 'SRID=4326;POINT(76.82 30.73)', 'shelter', 3000, '["medical", "food", "communication"]', '["seg_104", "seg_105"]'),
('safe_3', 'SRID=4326;POINT(76.84 30.72)', 'shelter', 2000, '["food", "communication"]', '["seg_104"]'),
('safe_4', 'SRID=4326;POINT(76.81 30.76)', 'hospital', 200, '["medical", "emergency"]', '["seg_103", "seg_105"]'),
('safe_5', 'SRID=4326;POINT(76.79 30.77)', 'park', 1000, '["open_space"]', '["seg_205"]');

-- ===== DEMO SIMULATION SESSION =====

-- Create a demo simulation session
INSERT INTO simulation_sessions (
  id,
  scenario_id,
  start_time,
  current_sim_time,
  speed_multiplier,
  status,
  created_by
) VALUES (
  'demo_simulation_session',
  'demo_wildfire_flood_2024',
  '2024-06-15T10:00:00Z',
  '2024-06-15T10:00:00Z',
  1.0,
  'running',
  (SELECT id FROM users LIMIT 1)
);

-- ===== DEMO METRICS =====

-- Insert initial metrics
INSERT INTO simulation_metrics (
  simulation_id,
  timestamp,
  total_area_affected,
  total_population_at_risk,
  total_buildings_affected,
  evacuation_progress,
  routes_recalculated,
  notifications_sent,
  average_response_time,
  system_performance_score
) VALUES (
  'demo_simulation_session',
  '2024-06-15T10:00:00Z',
  0.0,
  0,
  0,
  0.0,
  0,
  0,
  0.0,
  1.0
);

-- ===== DEMO EVENTS =====

-- Insert initial simulation events
INSERT INTO simulation_events (
  simulation_id,
  event_timestamp,
  event_type,
  event_data,
  severity,
  affected_tiles
) VALUES 
('demo_simulation_session', '2024-06-15T10:00:00Z', 'fire_spread', '{"ignition_point": [76.78, 30.74], "fuel_type": "dry_grass", "wind_speed": 15}', 'high', '["tile_001", "tile_002"]'),
('demo_simulation_session', '2024-06-15T10:30:00Z', 'hazard_zone_expanded', '{"new_area": 2.5, "affected_roads": ["seg_101", "seg_102"]}', 'medium', '["tile_003", "tile_004"]'),
('demo_simulation_session', '2024-06-15T11:00:00Z', 'route_blocked', '{"blocked_route": "route_001", "alternative_route": "route_002"}', 'high', '["tile_005"]'),
('demo_simulation_session', '2024-06-15T11:30:00Z', 'flood_expansion', '{"water_level": 1.5, "flow_velocity": 2.0, "affected_area": 3.2}', 'critical', '["tile_006", "tile_007"]'),
('demo_simulation_session', '2024-06-15T12:00:00Z', 'evacuation_zone_created', '{"zone_id": "evac_zone_1", "capacity": 5000, "priority": 1}', 'medium', '["tile_008"]');

-- ===== DEMO WALKTHROUGH =====

-- Create a comprehensive demo walkthrough
INSERT INTO simulation_scenarios (
  id,
  name,
  description,
  scenario_type,
  initial_conditions,
  disaster_sequence,
  expected_duration_hours,
  difficulty_level,
  is_public
) VALUES (
  'demo_walkthrough_complete',
  'Complete Demo Walkthrough - Multi-Hazard Response',
  'A comprehensive walkthrough demonstrating all system capabilities including real-time simulation, route optimization, evacuation coordination, and multi-agency response.',
  'cascading',
  '{
    "walkthrough_steps": [
      {
        "step": 1,
        "title": "System Initialization",
        "description": "Initialize the disaster simulation system and load scenario data",
        "duration_minutes": 2,
        "actions": [
          "Load Chandigarh city data",
          "Initialize H3 tile grid",
          "Load road network",
          "Setup emergency services"
        ]
      },
      {
        "step": 2,
        "title": "Fire Ignition & Initial Response",
        "description": "Wildfire ignites and initial response is activated",
        "duration_minutes": 15,
        "actions": [
          "Fire ignites at 10:00 AM",
          "AI classifies incident as high priority",
          "Fire department dispatched",
          "Initial evacuation routes calculated"
        ]
      },
      {
        "step": 3,
        "title": "Fire Spread & Route Optimization",
        "description": "Fire spreads and system recalculates evacuation routes",
        "duration_minutes": 30,
        "actions": [
          "Fire spreads northeast",
          "Highway 101 becomes blocked",
          "System recalculates 15 active routes",
          "Alternative routes provided to 200+ users"
        ]
      },
      {
        "step": 4,
        "title": "Storm Development & Flood Risk",
        "description": "Thunderstorm develops, adding flood risk to the scenario",
        "duration_minutes": 20,
        "actions": [
          "Heavy rainfall begins at 11:30 AM",
          "Flood risk assessment activated",
          "Low-lying areas identified",
          "Flood evacuation zones created"
        ]
      },
      {
        "step": 5,
        "title": "Multi-Hazard Coordination",
        "description": "System coordinates response to both fire and flood simultaneously",
        "duration_minutes": 45,
        "actions": [
          "Fire suppression continues",
          "Flash flooding begins",
          "Routes blocked by both hazards",
          "Complex evacuation planning"
        ]
      },
      {
        "step": 6,
        "title": "Recovery & Assessment",
        "description": "Gradual recovery with ongoing risk assessment",
        "duration_minutes": 60,
        "actions": [
          "Fire suppression by rain",
          "Flood waters recede",
          "Damage assessment",
          "Recovery planning"
        ]
      }
    ],
    "performance_targets": {
      "route_recalculation_time": "< 1 second",
      "notification_delay": "< 5 seconds",
      "system_uptime": "99.9%",
      "concurrent_users": "100+",
      "simulation_accuracy": "90%+"
    }
  }',
  '[
    {
      "phase": "initialization",
      "duration": "2 minutes",
      "description": "System setup and data loading"
    },
    {
      "phase": "fire_response", 
      "duration": "45 minutes",
      "description": "Fire ignition, spread, and initial response"
    },
    {
      "phase": "multi_hazard",
      "duration": "65 minutes", 
      "description": "Combined fire and flood response"
    },
    {
      "phase": "recovery",
      "duration": "60 minutes",
      "description": "Recovery and damage assessment"
    }
  ]',
  3,
  'expert',
  true
);

-- ===== DEMO PERFORMANCE METRICS =====

-- Insert demo performance data
INSERT INTO simulation_performance (
  simulation_id,
  timestamp,
  cpu_usage,
  memory_usage,
  calculation_time_ms,
  route_recalc_time_ms,
  notification_delay_ms,
  active_simulations
) VALUES 
('demo_simulation_session', '2024-06-15T10:00:00Z', 15.2, 512.5, 45, 120, 200, 1),
('demo_simulation_session', '2024-06-15T10:30:00Z', 28.7, 768.3, 67, 89, 150, 1),
('demo_simulation_session', '2024-06-15T11:00:00Z', 35.4, 1024.1, 89, 156, 180, 1),
('demo_simulation_session', '2024-06-15T11:30:00Z', 42.8, 1280.7, 112, 203, 220, 1),
('demo_simulation_session', '2024-06-15T12:00:00Z', 38.9, 1156.2, 95, 178, 190, 1);

-- ===== DEMO ALERTS =====

-- Insert demo alert data
INSERT INTO simulation_alerts (
  simulation_id,
  alert_timestamp,
  alert_type,
  severity,
  message,
  affected_users,
  affected_tiles,
  action_required
) VALUES 
('demo_simulation_session', '2024-06-15T10:15:00Z', 'hazard_approaching', 'high', 'Wildfire approaching your area. Evacuation recommended within 30 minutes.', '["user_001", "user_002", "user_003"]', '["tile_001", "tile_002"]', 'evacuate_immediately'),
('demo_simulation_session', '2024-06-15T10:45:00Z', 'route_unsafe', 'critical', 'Your current route will be blocked in 15 minutes. Alternative route provided.', '["user_004", "user_005"]', '["tile_003"]', 'seek_alternative'),
('demo_simulation_session', '2024-06-15T11:30:00Z', 'evacuation_priority', 'critical', 'Flash flooding detected. Evacuation priority increased. Leave immediately.', '["user_006", "user_007", "user_008"]', '["tile_004", "tile_005"]', 'evacuate_immediately'),
('demo_simulation_session', '2024-06-15T12:00:00Z', 'shelter_full', 'medium', 'Primary shelter at capacity. Redirecting to alternative shelter.', '["user_009", "user_010"]', '["tile_006"]', 'seek_alternative');

-- ===== DEMO COMPLETION =====

-- Update simulation status to completed
UPDATE simulation_sessions 
SET status = 'completed', 
    end_time = '2024-06-15T13:00:00Z',
    updated_at = NOW()
WHERE id = 'demo_simulation_session';

-- Final metrics
INSERT INTO simulation_metrics (
  simulation_id,
  timestamp,
  total_area_affected,
  total_population_at_risk,
  total_buildings_affected,
  evacuation_progress,
  routes_recalculated,
  notifications_sent,
  average_response_time,
  system_performance_score
) VALUES (
  'demo_simulation_session',
  '2024-06-15T13:00:00Z',
  12.5,
  2500,
  45,
  85.0,
  23,
  156,
  2.3,
  0.92
);

-- ===== DEMO SUMMARY =====

-- Create a summary view of the demo
CREATE OR REPLACE VIEW demo_simulation_summary AS
SELECT 
  s.id as simulation_id,
  s.scenario_id,
  sc.name as scenario_name,
  s.start_time,
  s.end_time,
  s.status,
  COUNT(DISTINCT dps.id) as total_disaster_states,
  COUNT(DISTINCT dru.id) as total_route_updates,
  COUNT(DISTINCT sa.id) as total_alerts,
  MAX(sm.total_area_affected) as max_area_affected,
  MAX(sm.total_population_at_risk) as max_population_at_risk,
  MAX(sm.evacuation_progress) as max_evacuation_progress,
  AVG(sp.calculation_time_ms) as avg_calculation_time,
  AVG(sp.route_recalc_time_ms) as avg_route_recalc_time
FROM simulation_sessions s
LEFT JOIN simulation_scenarios sc ON s.scenario_id = sc.id
LEFT JOIN disaster_progression_states dps ON s.id = dps.simulation_id
LEFT JOIN dynamic_route_updates dru ON s.id = dru.simulation_id
LEFT JOIN simulation_alerts sa ON s.id = sa.simulation_id
LEFT JOIN simulation_metrics sm ON s.id = sm.simulation_id
LEFT JOIN simulation_performance sp ON s.id = sp.simulation_id
WHERE s.id = 'demo_simulation_session'
GROUP BY s.id, s.scenario_id, sc.name, s.start_time, s.end_time, s.status;

-- ===== COMMENTS =====

COMMENT ON TABLE simulation_scenarios IS 'Predefined disaster scenarios for simulation demonstrations';
COMMENT ON TABLE hazard_scenarios IS 'Specific hazard configurations for different disaster types';
COMMENT ON TABLE simulation_sessions IS 'Active and completed simulation sessions';
COMMENT ON TABLE simulation_metrics IS 'Performance and impact metrics for each simulation';
COMMENT ON TABLE simulation_events IS 'Timeline of events during simulation execution';
COMMENT ON TABLE simulation_alerts IS 'Alerts generated during simulation execution';
COMMENT ON VIEW demo_simulation_summary IS 'Comprehensive summary of demo simulation performance and outcomes';
