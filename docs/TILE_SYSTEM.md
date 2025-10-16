# Digital Twin Tile System

## Overview

The Digital Twin Tile System provides city-wide coverage using H3 hexagonal tiles for efficient spatial operations, hazard tracking, and station assignment.

## H3 Hexagonal Grid

We use Uber's H3 hierarchical geospatial indexing system with resolution 9:
- **Tile Size**: ~0.105 km² per hexagon
- **Edge Length**: ~0.35 km
- **Efficient**: Fast spatial queries and neighbor lookups
- **Hierarchical**: Can zoom in/out to different resolutions

### Why H3?

1. **Uniform Coverage**: All tiles are the same size (unlike lat/lng grids)
2. **Neighbor Operations**: Easy to find adjacent tiles
3. **Hierarchical**: Parent-child relationships for multi-resolution analysis
4. **Industry Standard**: Used by Uber, DoorDash, and other location services

## Tile Schema

```sql
CREATE TABLE digital_twin_tiles (
  tile_id TEXT PRIMARY KEY,              -- H3 cell ID
  h3_resolution INT DEFAULT 9,           -- Resolution level
  center_location GEOGRAPHY(POINT),      -- Center coordinates
  boundary_polygon GEOGRAPHY(POLYGON),   -- Hexagon boundary
  nearest_stations UUID[],               -- Array of nearest station IDs
  hazard_score FLOAT DEFAULT 0.0,        -- Current hazard risk (0-1)
  population_density INT DEFAULT 0,      -- People per km²
  elevation_avg FLOAT,                   -- Average elevation (meters)
  real_time_sensors JSONB,               -- Sensor data
  last_updated TIMESTAMPTZ               -- Last update timestamp
);
```

## Tile Generation

### Using Script

```bash
npx tsx scripts/generate-city-grid.ts chandigarh
```

### Using API

```bash
curl -X POST http://localhost:3000/api/tiles/generate \
  -H "Content-Type: application/json" \
  -d '{
    "city_name": "chandigarh",
    "bounds": {
      "north": 30.762,
      "south": 30.704,
      "east": 76.860,
      "west": 76.730
    }
  }'
```

## Station Coverage Mapping

Each tile maintains a list of nearest stations, calculated based on:
1. **Distance**: Physical distance from station to tile center
2. **Service Radius**: Station's effective coverage area
3. **Coverage Priority**: Primary (1), Secondary (2), Tertiary (3), etc.

### Coverage Calculation

```typescript
// Automatically calculated when tiles are generated
const coverageRecords = await tileEngine.calculateStationCoverage();

// For each station, finds all tiles within service radius
// Assigns priority based on distance bands (every 5km)
```

## Tile Operations

### Get Tile by Location

```typescript
import { h3Grid } from '@/lib/h3-grid';

const tile = await h3Grid.getTileByLocation(lat, lng);
console.log(tile.tile_id);          // H3 cell ID
console.log(tile.nearest_stations); // Array of station IDs
console.log(tile.hazard_score);     // Current risk level
```

### Get Tiles in Radius

```typescript
const tiles = await h3Grid.getTilesInRadius(lat, lng, radiusKm);
// Returns all tiles within specified radius
```

### Update Tile Metadata

```typescript
await h3Grid.updateTile(tileId, {
  hazard_score: 0.8,
  population_density: 5000,
  real_time_sensors: { temperature: 35, humidity: 45 }
});
```

## Hazard Scoring

Tiles are scored based on active hazard predictions:

```
hazard_score = MAX(prediction.probability * severity_multiplier)

severity_multiplier:
  - critical: 1.0
  - high: 0.8
  - medium: 0.5
  - low: 0.2
```

### Automatic Updates

Hazard scores are automatically updated when:
1. New predictions are created
2. Existing predictions are updated
3. Predictions expire

Trigger function:
```sql
CREATE TRIGGER trigger_update_hazard_score
  AFTER INSERT OR UPDATE ON hazard_predictions
  FOR EACH ROW
  EXECUTE FUNCTION trg_update_hazard_score();
```

## Use Cases

### 1. SOS Assignment

```typescript
// Get tile for SOS location
const tile = await h3Grid.getTileByLocation(sosLat, sosLng);

// Get nearest stations from tile
const stations = tile.nearest_stations;

// Calculate routes and select best
const assignment = await sosAssignment.assignStation({
  location: { lat: sosLat, lng: sosLng },
  emergencyType: 'medical',
  priority: 'high'
});
```

### 2. Hazard Prediction

```typescript
// Run predictions for all tiles
await mlPipeline.runPredictionPipeline('chandigarh');

// Get high-risk tiles
const highRisk = await h3Grid.getHighHazardTiles(0.7);

// Send notifications to affected areas
for (const tile of highRisk) {
  await notificationEngine.sendHazardNotification(
    [tile.tile_id],
    'flood',
    'high'
  );
}
```

### 3. Location-Based Notifications

```typescript
// Subscribe user to tiles
const userTiles = await h3Grid.getTilesInRadius(userLat, userLng, 2); // 2km radius
const tileIds = userTiles.map(t => t.tile_id);

await notificationEngine.subscribe(
  userId,
  tileIds,
  ['push', 'sms'],
  ['flood', 'fire'],
  'medium'
);
```

## Performance Optimization

### 1. Spatial Indexes

```sql
CREATE INDEX idx_tiles_geom ON digital_twin_tiles USING GIST(boundary_polygon);
CREATE INDEX idx_tiles_center ON digital_twin_tiles USING GIST(center_location);
```

### 2. Caching

- Tile boundaries are calculated once and cached
- Station coverage is precomputed
- Nearest stations are stored in array for fast lookup

### 3. Batch Operations

```typescript
// Generate tiles in batches of 100
for (let i = 0; i < tiles.length; i += 100) {
  const batch = tiles.slice(i, i + 100);
  await supabase.from('digital_twin_tiles').upsert(batch);
}
```

## Monitoring

### Tile Statistics

```sql
-- Total tiles
SELECT COUNT(*) FROM digital_twin_tiles;

-- High-risk tiles
SELECT COUNT(*) FROM digital_twin_tiles WHERE hazard_score > 0.7;

-- Tiles without station coverage
SELECT COUNT(*) FROM digital_twin_tiles WHERE nearest_stations = '{}';

-- Average hazard score
SELECT AVG(hazard_score) FROM digital_twin_tiles;
```

### Coverage Quality

```sql
-- Stations per tile distribution
SELECT 
  array_length(nearest_stations, 1) as station_count,
  COUNT(*) as tile_count
FROM digital_twin_tiles
GROUP BY array_length(nearest_stations, 1)
ORDER BY station_count;
```

## Future Enhancements

1. **Dynamic Resolution**: Zoom to higher resolution in high-risk areas
2. **3D Tiles**: Add elevation/building height for flood modeling
3. **Real-time Sensors**: Integrate IoT sensors per tile
4. **Historical Data**: Track hazard score trends over time
5. **Population Updates**: Periodic updates from census data

## References

- [H3 Documentation](https://h3geo.org/)
- [H3-JS Library](https://github.com/uber/h3-js)
- [PostGIS Spatial Functions](https://postgis.net/docs/)


