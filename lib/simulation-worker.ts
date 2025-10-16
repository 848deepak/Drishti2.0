/**
 * Web Worker for Simulation Calculations
 * 
 * Handles computationally intensive simulation calculations in a separate thread
 * to maintain UI responsiveness during disaster progression modeling.
 */

// ===== WORKER MESSAGE TYPES =====

interface WorkerMessage {
  type: 'CALCULATE_FIRE_SPREAD' | 'CALCULATE_FLOOD_EXPANSION' | 'CALCULATE_EARTHQUAKE_AFTERSHOCKS' | 'OPTIMIZE_TILE_LOOKUPS' | 'BATCH_PROCESS';
  payload: any;
  requestId: string;
}

interface WorkerResponse {
  type: 'CALCULATION_COMPLETE' | 'PROGRESS_UPDATE' | 'ERROR';
  payload: any;
  requestId: string;
}

// ===== FIRE SPREAD CALCULATIONS =====

interface FireSpreadInput {
  origin: { lat: number; lng: number };
  windSpeed: number;
  windDirection: number;
  humidity: number;
  temperature: number;
  fuelType: string;
  timeElapsed: number; // minutes
  terrain: {
    elevation: number;
    slope: number;
    aspect: number;
  };
}

interface FireSpreadOutput {
  affectedZone: GeoJSON.Polygon;
  intensity: number;
  spreadRate: number;
  affectedTiles: string[];
  evacuationPriority: number;
}

function calculateFireSpread(input: FireSpreadInput): FireSpreadOutput {
  // Rothermel fire spread model implementation
  const { origin, windSpeed, windDirection, humidity, temperature, fuelType, timeElapsed, terrain } = input;
  
  // Base spread rate (m/min)
  let baseSpreadRate = 0.5;
  
  // Fuel type multipliers
  const fuelMultipliers = {
    'dry_grass': 2.0,
    'forest': 1.5,
    'urban': 0.8,
    'agricultural': 1.2,
    'shrub': 1.8
  };
  
  baseSpreadRate *= fuelMultipliers[fuelType as keyof typeof fuelMultipliers] || 1.0;
  
  // Wind effect (Rothermel model)
  const windEffect = Math.pow(windSpeed / 10, 1.5) * Math.cos(windDirection * Math.PI / 180);
  const windMultiplier = 1 + (windEffect * 0.3);
  
  // Humidity effect
  const humidityEffect = Math.max(0.3, 1 - (humidity / 100));
  
  // Temperature effect
  const temperatureEffect = Math.max(0.5, temperature / 25);
  
  // Terrain effect
  const slopeEffect = 1 + (terrain.slope / 100) * 0.5;
  const aspectEffect = 1 + Math.cos((windDirection - terrain.aspect) * Math.PI / 180) * 0.2;
  
  // Final spread rate
  const spreadRate = baseSpreadRate * windMultiplier * humidityEffect * temperatureEffect * slopeEffect * aspectEffect;
  
  // Calculate affected area (circular approximation)
  const radius = (spreadRate * timeElapsed) / 1000; // Convert to km
  const affectedZone = generateCircularPolygon(origin.lat, origin.lng, radius);
  
  // Calculate intensity (0-1 scale)
  const intensity = Math.min(1, (spreadRate / 5) * humidityEffect);
  
  // Get affected tiles
  const affectedTiles = getTilesInRadius(origin.lat, origin.lng, radius);
  
  // Calculate evacuation priority
  const evacuationPriority = intensity > 0.7 ? 1 : intensity > 0.4 ? 2 : 3;
  
  return {
    affectedZone,
    intensity,
    spreadRate,
    affectedTiles,
    evacuationPriority
  };
}

// ===== FLOOD EXPANSION CALCULATIONS =====

interface FloodExpansionInput {
  origin: { lat: number; lng: number };
  rainfallIntensity: number; // mm/h
  timeElapsed: number; // minutes
  terrain: {
    elevation: number;
    slope: number;
    drainageCapacity: number;
  };
  existingWaterLevel: number;
}

interface FloodExpansionOutput {
  affectedZone: GeoJSON.Polygon;
  waterLevel: number;
  flowVelocity: number;
  affectedTiles: string[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

function calculateFloodExpansion(input: FloodExpansionInput): FloodExpansionOutput {
  const { origin, rainfallIntensity, timeElapsed, terrain, existingWaterLevel } = input;
  
  // Water accumulation rate (m/min)
  const accumulationRate = (rainfallIntensity / 1000) * (timeElapsed / 60); // Convert to m/min
  
  // Drainage effect
  const drainageEffect = Math.max(0.1, 1 - (terrain.drainageCapacity / 100));
  
  // Slope effect (water flows downhill)
  const slopeEffect = Math.max(0.5, 1 - (terrain.slope / 100));
  
  // Final water level
  const waterLevel = existingWaterLevel + (accumulationRate * drainageEffect * slopeEffect);
  
  // Flow velocity (m/s) - Manning's equation approximation
  const flowVelocity = Math.sqrt(waterLevel * terrain.slope / 100) * 0.5;
  
  // Calculate affected area based on water level
  const expansionRadius = Math.sqrt(waterLevel * 1000); // Simplified model
  const affectedZone = generateCircularPolygon(origin.lat, origin.lng, expansionRadius);
  
  // Get affected tiles
  const affectedTiles = getTilesInRadius(origin.lat, origin.lng, expansionRadius);
  
  // Determine risk level
  let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';
  if (waterLevel > 2.0) riskLevel = 'critical';
  else if (waterLevel > 1.0) riskLevel = 'high';
  else if (waterLevel > 0.5) riskLevel = 'medium';
  
  return {
    affectedZone,
    waterLevel,
    flowVelocity,
    affectedTiles,
    riskLevel
  };
}

// ===== EARTHQUAKE AFTERSHOCK CALCULATIONS =====

interface EarthquakeAftershockInput {
  mainshockMagnitude: number;
  timeElapsed: number; // minutes
  epicenter: { lat: number; lng: number };
  buildingDensity: number;
  soilType: string;
}

interface EarthquakeAftershockOutput {
  aftershockMagnitude: number;
  probability: number;
  affectedZone: GeoJSON.Polygon;
  buildingDamage: number;
  affectedTiles: string[];
  collapseRisk: 'low' | 'medium' | 'high' | 'critical';
}

function calculateEarthquakeAftershocks(input: EarthquakeAftershockInput): EarthquakeAftershockOutput {
  const { mainshockMagnitude, timeElapsed, epicenter, buildingDensity, soilType } = input;
  
  // Omori's law for aftershock probability
  const timeDecay = 1 / (1 + timeElapsed / 60); // Decay over hours
  const magnitudeDecay = Math.pow(10, -(mainshockMagnitude - 3) / 2);
  const probability = Math.min(0.8, timeDecay * magnitudeDecay);
  
  // Aftershock magnitude (Gutenberg-Richter relationship)
  const aftershockMagnitude = mainshockMagnitude - 1.2 - (Math.log(timeElapsed / 60) / 2);
  
  // Building damage assessment
  const soilMultipliers = {
    'rock': 0.8,
    'firm_soil': 1.0,
    'soft_soil': 1.5,
    'liquefaction': 2.0
  };
  
  const soilEffect = soilMultipliers[soilType as keyof typeof soilMultipliers] || 1.0;
  const buildingDamage = Math.min(1, (aftershockMagnitude / 7) * soilEffect * (buildingDensity / 1000));
  
  // Affected zone radius (km)
  const radius = Math.pow(10, (aftershockMagnitude - 4) / 2);
  const affectedZone = generateCircularPolygon(epicenter.lat, epicenter.lng, radius);
  
  // Get affected tiles
  const affectedTiles = getTilesInRadius(epicenter.lat, epicenter.lng, radius);
  
  // Collapse risk assessment
  let collapseRisk: 'low' | 'medium' | 'high' | 'critical' = 'low';
  if (buildingDamage > 0.8) collapseRisk = 'critical';
  else if (buildingDamage > 0.6) collapseRisk = 'high';
  else if (buildingDamage > 0.4) collapseRisk = 'medium';
  
  return {
    aftershockMagnitude,
    probability,
    affectedZone,
    buildingDamage,
    affectedTiles,
    collapseRisk
  };
}

// ===== TILE OPTIMIZATION =====

interface TileLookupInput {
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  resolution: number;
}

interface TileLookupOutput {
  tiles: Array<{
    tileId: string;
    centerLat: number;
    centerLng: number;
    distance: number;
  }>;
  totalTiles: number;
  processingTime: number;
}

function optimizeTileLookups(input: TileLookupInput): TileLookupOutput {
  const startTime = performance.now();
  const { centerLat, centerLng, radiusKm, resolution } = input;
  
  // H3 hexagon grid optimization
  const tiles: Array<{
    tileId: string;
    centerLat: number;
    centerLng: number;
    distance: number;
  }> = [];
  
  // Calculate bounding box for efficient lookup
  const latDelta = radiusKm / 111; // Approximate km per degree latitude
  const lngDelta = radiusKm / (111 * Math.cos(centerLat * Math.PI / 180));
  
  const minLat = centerLat - latDelta;
  const maxLat = centerLat + latDelta;
  const minLng = centerLng - lngDelta;
  const maxLng = centerLng + lngDelta;
  
  // Generate H3 tiles in bounding box
  const h3Tiles = generateH3TilesInBounds(minLat, maxLat, minLng, maxLng, resolution);
  
  // Filter tiles within radius and calculate distances
  for (const tile of h3Tiles) {
    const distance = calculateDistance(centerLat, centerLng, tile.centerLat, tile.centerLng);
    
    if (distance <= radiusKm) {
      tiles.push({
        tileId: tile.tileId,
        centerLat: tile.centerLat,
        centerLng: tile.centerLng,
        distance
      });
    }
  }
  
  const processingTime = performance.now() - startTime;
  
  return {
    tiles,
    totalTiles: tiles.length,
    processingTime
  };
}

// ===== BATCH PROCESSING =====

interface BatchProcessInput {
  operations: Array<{
    type: 'fire_spread' | 'flood_expansion' | 'earthquake_aftershock' | 'tile_lookup';
    input: any;
    priority: number;
  }>;
  maxConcurrency: number;
}

interface BatchProcessOutput {
  results: Array<{
    operationIndex: number;
    result: any;
    processingTime: number;
  }>;
  totalProcessingTime: number;
  errors: Array<{
    operationIndex: number;
    error: string;
  }>;
}

async function batchProcess(input: BatchProcessInput): Promise<BatchProcessOutput> {
  const { operations, maxConcurrency } = input;
  const startTime = performance.now();
  const results: any[] = [];
  const errors: any[] = [];
  
  // Sort operations by priority
  const sortedOperations = operations.sort((a, b) => b.priority - a.priority);
  
  // Process operations in batches
  for (let i = 0; i < sortedOperations.length; i += maxConcurrency) {
    const batch = sortedOperations.slice(i, i + maxConcurrency);
    
    const batchPromises = batch.map(async (operation, index) => {
      const operationStartTime = performance.now();
      
      try {
        let result;
        
        switch (operation.type) {
          case 'fire_spread':
            result = calculateFireSpread(operation.input);
            break;
          case 'flood_expansion':
            result = calculateFloodExpansion(operation.input);
            break;
          case 'earthquake_aftershock':
            result = calculateEarthquakeAftershocks(operation.input);
            break;
          case 'tile_lookup':
            result = optimizeTileLookups(operation.input);
            break;
          default:
            throw new Error(`Unknown operation type: ${operation.type}`);
        }
        
        const processingTime = performance.now() - operationStartTime;
        
        return {
          operationIndex: i + index,
          result,
          processingTime
        };
      } catch (error) {
        return {
          operationIndex: i + index,
          error: error instanceof Error ? error.message : 'Unknown error'
        };
      }
    });
    
    const batchResults = await Promise.all(batchPromises);
    
    for (const result of batchResults) {
      if (result.error) {
      errors.push(result);
      } else {
        results.push(result);
      }
    }
  }
  
  const totalProcessingTime = performance.now() - startTime;
  
  return {
    results,
    totalProcessingTime,
    errors
  };
}

// ===== UTILITY FUNCTIONS =====

function generateCircularPolygon(lat: number, lng: number, radiusKm: number): GeoJSON.Polygon {
  const points = [];
  const numPoints = 32;
  
  for (let i = 0; i < numPoints; i++) {
    const angle = (i / numPoints) * 2 * Math.PI;
    const pointLat = lat + (radiusKm / 111) * Math.cos(angle);
    const pointLng = lng + (radiusKm / (111 * Math.cos(lat * Math.PI / 180))) * Math.sin(angle);
    points.push([pointLng, pointLat]);
  }
  
  // Close the polygon
  points.push(points[0]);
  
  return {
    type: 'Polygon',
    coordinates: [points]
  };
}

function getTilesInRadius(lat: number, lng: number, radiusKm: number): string[] {
  // Simplified tile lookup - in production, use H3 library
  const tiles: string[] = [];
  const tileSize = 0.01; // Approximate tile size in degrees
  
  const latDelta = radiusKm / 111;
  const lngDelta = radiusKm / (111 * Math.cos(lat * Math.PI / 180));
  
  const minLat = lat - latDelta;
  const maxLat = lat + latDelta;
  const minLng = lng - lngDelta;
  const maxLng = lng + lngDelta;
  
  for (let tileLat = minLat; tileLat <= maxLat; tileLat += tileSize) {
    for (let tileLng = minLng; tileLng <= maxLng; tileLng += tileSize) {
      const distance = calculateDistance(lat, lng, tileLat, tileLng);
      if (distance <= radiusKm) {
        tiles.push(`tile_${Math.floor(tileLat * 1000)}_${Math.floor(tileLng * 1000)}`);
      }
    }
  }
  
  return tiles;
}

function generateH3TilesInBounds(
  minLat: number,
  maxLat: number,
  minLng: number,
  maxLng: number,
  resolution: number
): Array<{ tileId: string; centerLat: number; centerLng: number }> {
  // Simplified H3 tile generation
  const tiles: Array<{ tileId: string; centerLat: number; centerLng: number }> = [];
  const tileSize = 0.01; // Approximate tile size
  
  for (let lat = minLat; lat <= maxLat; lat += tileSize) {
    for (let lng = minLng; lng <= maxLng; lng += tileSize) {
      tiles.push({
        tileId: `h3_${resolution}_${Math.floor(lat * 1000)}_${Math.floor(lng * 1000)}`,
        centerLat: lat,
        centerLng: lng
      });
    }
  }
  
  return tiles;
}

function calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// ===== WORKER MESSAGE HANDLER =====

self.onmessage = async function(event: MessageEvent<WorkerMessage>) {
  const { type, payload, requestId } = event.data;
  
  try {
    let result: any;
    
    switch (type) {
      case 'CALCULATE_FIRE_SPREAD':
        result = calculateFireSpread(payload);
        break;
        
      case 'CALCULATE_FLOOD_EXPANSION':
        result = calculateFloodExpansion(payload);
        break;
        
      case 'CALCULATE_EARTHQUAKE_AFTERSHOCKS':
        result = calculateEarthquakeAftershocks(payload);
        break;
        
      case 'OPTIMIZE_TILE_LOOKUPS':
        result = optimizeTileLookups(payload);
        break;
        
      case 'BATCH_PROCESS':
        result = await batchProcess(payload);
        break;
        
      default:
        throw new Error(`Unknown message type: ${type}`);
    }
    
    const response: WorkerResponse = {
      type: 'CALCULATION_COMPLETE',
      payload: result,
      requestId
    };
    
    self.postMessage(response);
    
  } catch (error) {
    const response: WorkerResponse = {
      type: 'ERROR',
      payload: {
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      requestId
    };
    
    self.postMessage(response);
  }
};

// ===== PROGRESS REPORTING =====

function reportProgress(progress: number, requestId: string) {
  const response: WorkerResponse = {
    type: 'PROGRESS_UPDATE',
    payload: { progress },
    requestId
  };
  
  self.postMessage(response);
}

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    calculateFireSpread,
    calculateFloodExpansion,
    calculateEarthquakeAftershocks,
    optimizeTileLookups,
    batchProcess
  };
}
