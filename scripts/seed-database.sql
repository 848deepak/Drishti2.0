-- Enable PostGIS extension
CREATE EXTENSION IF NOT EXISTS postgis;

-- Road Network table
CREATE TABLE IF NOT EXISTS road_segments (
  id SERIAL PRIMARY KEY,
  segment_name VARCHAR(255),
  geometry GEOGRAPHY(LINESTRING, 4326),
  base_capacity INTEGER DEFAULT 100,
  base_travel_time FLOAT DEFAULT 5.0,
  road_type VARCHAR(50), -- 'highway', 'arterial', 'local'
  start_node VARCHAR(50),
  end_node VARCHAR(50),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_road_segments_geom ON road_segments USING GIST(geometry);

-- Shelters/Hospitals (Destinations)
CREATE TABLE IF NOT EXISTS safe_locations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255),
  location GEOGRAPHY(POINT, 4326),
  type VARCHAR(50), -- 'shelter', 'hospital'
  capacity INTEGER DEFAULT 500,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Hazard Scenarios (Pre-loaded)
CREATE TABLE IF NOT EXISTS hazard_scenarios (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255),
  description TEXT,
  affected_segments JSONB, -- {segment_id: {status: 'blocked'|'congested', multiplier: 2.5}}
  hazard_zones JSONB, -- GeoJSON FeatureCollection for visualization
  created_at TIMESTAMP DEFAULT NOW()
);

-- Clear existing data
TRUNCATE TABLE road_segments, safe_locations, hazard_scenarios RESTART IDENTITY;

-- Insert sample road network (5km x 5km grid around NYC)
INSERT INTO road_segments (segment_name, geometry, base_capacity, base_travel_time, road_type, start_node, end_node) VALUES
-- Main highways
('I-95 North', ST_GeogFromText('LINESTRING(-74.01 40.71, -74.00 40.72)'), 200, 3.0, 'highway', 'node_1', 'node_2'),
('I-95 South', ST_GeogFromText('LINESTRING(-74.00 40.72, -74.01 40.71)'), 200, 3.0, 'highway', 'node_2', 'node_1'),
('Route 1', ST_GeogFromText('LINESTRING(-74.02 40.70, -73.99 40.73)'), 150, 4.0, 'highway', 'node_3', 'node_4'),
('Route 1 Reverse', ST_GeogFromText('LINESTRING(-73.99 40.73, -74.02 40.70)'), 150, 4.0, 'highway', 'node_4', 'node_3'),

-- Arterial roads
('Broadway', ST_GeogFromText('LINESTRING(-74.01 40.70, -73.99 40.72)'), 100, 5.0, 'arterial', 'node_5', 'node_6'),
('Broadway Reverse', ST_GeogFromText('LINESTRING(-73.99 40.72, -74.01 40.70)'), 100, 5.0, 'arterial', 'node_6', 'node_5'),
('Main Street', ST_GeogFromText('LINESTRING(-74.00 40.69, -74.00 40.74)'), 80, 6.0, 'arterial', 'node_7', 'node_8'),
('Main Street Reverse', ST_GeogFromText('LINESTRING(-74.00 40.74, -74.00 40.69)'), 80, 6.0, 'arterial', 'node_8', 'node_7'),

-- Local roads (create a grid pattern)
('1st Street', ST_GeogFromText('LINESTRING(-74.02 40.70, -73.98 40.70)'), 50, 8.0, 'local', 'node_9', 'node_10'),
('2nd Street', ST_GeogFromText('LINESTRING(-74.02 40.71, -73.98 40.71)'), 50, 8.0, 'local', 'node_11', 'node_12'),
('3rd Street', ST_GeogFromText('LINESTRING(-74.02 40.72, -73.98 40.72)'), 50, 8.0, 'local', 'node_13', 'node_14'),
('4th Street', ST_GeogFromText('LINESTRING(-74.02 40.73, -73.98 40.73)'), 50, 8.0, 'local', 'node_15', 'node_16'),

-- Cross streets
('A Avenue', ST_GeogFromText('LINESTRING(-74.00 40.69, -74.00 40.74)'), 50, 8.0, 'local', 'node_17', 'node_18'),
('B Avenue', ST_GeogFromText('LINESTRING(-73.99 40.69, -73.99 40.74)'), 50, 8.0, 'local', 'node_19', 'node_20'),
('C Avenue', ST_GeogFromText('LINESTRING(-73.98 40.69, -73.98 40.74)'), 50, 8.0, 'local', 'node_21', 'node_22'),

-- Additional segments for more realistic network
('Industrial Road', ST_GeogFromText('LINESTRING(-74.03 40.71, -74.01 40.71)'), 60, 7.0, 'arterial', 'node_23', 'node_24'),
('Residential Lane', ST_GeogFromText('LINESTRING(-73.99 40.70, -73.97 40.70)'), 30, 10.0, 'local', 'node_25', 'node_26'),
('Emergency Route', ST_GeogFromText('LINESTRING(-74.01 40.69, -73.99 40.73)'), 120, 4.5, 'arterial', 'node_27', 'node_28'),
('Bridge Road', ST_GeogFromText('LINESTRING(-74.00 40.71, -73.99 40.72)'), 80, 6.0, 'arterial', 'node_29', 'node_30');

-- Insert safe locations (shelters and hospitals)
INSERT INTO safe_locations (name, location, type, capacity) VALUES
('Central Emergency Shelter', ST_GeogFromText('POINT(-73.995 40.7228)'), 'shelter', 500),
('North Medical Center', ST_GeogFromText('POINT(-73.99 40.73)'), 'hospital', 300),
('South Community Shelter', ST_GeogFromText('POINT(-74.01 40.70)'), 'shelter', 400),
('East Hospital', ST_GeogFromText('POINT(-73.98 40.72)'), 'hospital', 250),
('West Emergency Center', ST_GeogFromText('POINT(-74.02 40.71)'), 'shelter', 350);

-- Insert hazard scenarios
INSERT INTO hazard_scenarios (name, description, affected_segments, hazard_zones) VALUES
(
  'Flood & Fire Scenario Alpha',
  'Simultaneous flooding from river overflow and industrial fire spreading through the downtown area. Critical infrastructure at risk.',
  '{
    "1": {"status": "blocked", "multiplier": 0, "hazard_type": "flood"},
    "2": {"status": "blocked", "multiplier": 0, "hazard_type": "flood"},
    "5": {"status": "congested", "multiplier": 3.0, "hazard_type": "fire"},
    "6": {"status": "congested", "multiplier": 3.0, "hazard_type": "fire"},
    "7": {"status": "congested", "multiplier": 2.5, "hazard_type": "fire"},
    "8": {"status": "congested", "multiplier": 2.5, "hazard_type": "fire"},
    "9": {"status": "blocked", "multiplier": 0, "hazard_type": "flood"},
    "10": {"status": "blocked", "multiplier": 0, "hazard_type": "flood"}
  }',
  '{
    "type": "FeatureCollection",
    "features": [
      {
        "type": "Feature",
        "geometry": {
          "type": "Polygon",
          "coordinates": [[[-74.02, 40.70], [-73.98, 40.70], [-73.98, 40.72], [-74.02, 40.72], [-74.02, 40.70]]]
        },
        "properties": {"hazard_type": "flood", "intensity": "high"}
      },
      {
        "type": "Feature",
        "geometry": {
          "type": "Polygon",
          "coordinates": [[[-74.01, 40.71], [-73.99, 40.71], [-73.99, 40.73], [-74.01, 40.73], [-74.01, 40.71]]]
        },
        "properties": {"hazard_type": "fire", "intensity": "high"}
      }
    ]
  }'
),
(
  'Earthquake & Flood Scenario Beta',
  'Major earthquake causing structural damage and secondary flooding from broken water mains. Evacuation routes compromised.',
  '{
    "3": {"status": "blocked", "multiplier": 0, "hazard_type": "earthquake"},
    "4": {"status": "blocked", "multiplier": 0, "hazard_type": "earthquake"},
    "11": {"status": "congested", "multiplier": 4.0, "hazard_type": "flood"},
    "12": {"status": "congested", "multiplier": 4.0, "hazard_type": "flood"},
    "13": {"status": "blocked", "multiplier": 0, "hazard_type": "earthquake"},
    "14": {"status": "blocked", "multiplier": 0, "hazard_type": "earthquake"},
    "15": {"status": "congested", "multiplier": 2.0, "hazard_type": "flood"},
    "16": {"status": "congested", "multiplier": 2.0, "hazard_type": "flood"}
  }',
  '{
    "type": "FeatureCollection",
    "features": [
      {
        "type": "Feature",
        "geometry": {
          "type": "Polygon",
          "coordinates": [[[-74.01, 40.69], [-73.99, 40.69], [-73.99, 40.71], [-74.01, 40.71], [-74.01, 40.69]]]
        },
        "properties": {"hazard_type": "earthquake", "intensity": "high"}
      },
      {
        "type": "Feature",
        "geometry": {
          "type": "Polygon",
          "coordinates": [[[-74.02, 40.72], [-73.98, 40.72], [-73.98, 40.74], [-74.02, 40.74], [-74.02, 40.72]]]
        },
        "properties": {"hazard_type": "flood", "intensity": "medium"}
      }
    ]
  }'
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_road_segments_type ON road_segments(road_type);
CREATE INDEX IF NOT EXISTS idx_safe_locations_type ON safe_locations(type);
CREATE INDEX IF NOT EXISTS idx_hazard_scenarios_name ON hazard_scenarios(name);

-- Enable Row Level Security (RLS) for public read access
ALTER TABLE road_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE safe_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE hazard_scenarios ENABLE ROW LEVEL SECURITY;

-- Create policies for public read access
CREATE POLICY "Allow public read access to road_segments" ON road_segments FOR SELECT USING (true);
CREATE POLICY "Allow public read access to safe_locations" ON safe_locations FOR SELECT USING (true);
CREATE POLICY "Allow public read access to hazard_scenarios" ON hazard_scenarios FOR SELECT USING (true);
