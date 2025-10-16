/**
 * Web Worker for Simulation Calculations
 * 
 * This file is served from the public directory and contains the worker code
 * that will be executed in a separate thread for computationally intensive tasks.
 */

// ===== WORKER MESSAGE TYPES =====

// Fire Spread Calculations
function calculateFireSpread(input) {
  const { origin, windSpeed, windDirection, humidity, temperature, fuelType, timeElapsed, terrain } = input;
  
  // Rothermel fire spread model implementation
  let baseSpreadRate = 0.5; // m/min
  
  // Fuel type multipliers
  const fuelMultipliers = {
    'dry_grass': 2.0,
    'forest': 1.5,
    'urban': 0.8,
    'agricultural': 1.2,
    'shrub': 1.8
  };
  
  baseSpreadRate *= fuelMultipliers[fuelType] || 1.0;
  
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

// Flood Expansion Calculations
function calculateFloodExpansion(input) {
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
  let riskLevel = 'low';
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

// Earthquake Aftershock Calculations
function calculateEarthquakeAftershocks(input) {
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
  
  const soilEffect = soilMultipliers[soilType] || 1.0;
  const buildingDamage = Math.min(1, (aftershockMagnitude / 7) * soilEffect * (buildingDensity / 1000));
  
  // Affected zone radius (km)
  const radius = Math.pow(10, (aftershockMagnitude - 4) / 2);
  const affectedZone = generateCircularPolygon(epicenter.lat, epicenter.lng, radius);
  
  // Get affected tiles
  const affectedTiles = getTilesInRadius(epicenter.lat, epicenter.lng, radius);
  
  // Collapse risk assessment
  let collapseRisk = 'low';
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

// Tile Lookup Optimization
function optimizeTileLookups(input) {
  const startTime = performance.now();
  const { centerLat, centerLng, radiusKm, resolution } = input;
  
  const tiles = [];
  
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

// Batch Processing
async function batchProcess(input) {
  const { operations, maxConcurrency } = input;
  const startTime = performance.now();
  const results = [];
  const errors = [];
  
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
          error: error.message || 'Unknown error'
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

function generateCircularPolygon(lat, lng, radiusKm) {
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

function getTilesInRadius(lat, lng, radiusKm) {
  const tiles = [];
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

function generateH3TilesInBounds(minLat, maxLat, minLng, maxLng, resolution) {
  const tiles = [];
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

function calculateDistance(lat1, lng1, lat2, lng2) {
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

self.onmessage = async function(event) {
  const { type, payload, requestId } = event.data;
  
  try {
    let result;
    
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
    
    const response = {
      type: 'CALCULATION_COMPLETE',
      payload: result,
      requestId
    };
    
    self.postMessage(response);
    
  } catch (error) {
    const response = {
      type: 'ERROR',
      payload: {
        error: error.message || 'Unknown error'
      },
      requestId
    };
    
    self.postMessage(response);
  }
};

// ===== PROGRESS REPORTING =====

function reportProgress(progress, requestId) {
  const response = {
    type: 'PROGRESS_UPDATE',
    payload: { progress },
    requestId
  };
  
  self.postMessage(response);
}
