/**
 * Flood Expansion Progression Model
 * 
 * Implements flood progression simulation based on water accumulation,
 * terrain-based flow, drainage capacity, and urban density factors.
 */

import { h3Grid } from '../h3-grid';

// ===== TYPE DEFINITIONS =====

export interface FloodExpansionInput {
  rainfallIntensity: number;    // mm/hour
  elevationMap: number[][];     // DEM data (meters)
  riverProximity: number;       // meters
  soilSaturation: number;       // percentage (0-100)
  drainageCapacity: number;    // m³/s
  urbanDensity: number;         // buildings per km²
  timeElapsed: number;          // minutes since start
  currentFloodZone: GeoJSON.Polygon;
  location: [number, number];   // [lng, lat]
}

export interface FloodExpansionOutput {
  waterLevel: number;           // meters
  floodDepth: number;          // meters
  newFloodZone: GeoJSON.Polygon;
  affectedArea: number;        // m²
  flowDirection: number;        // degrees
  drainageEfficiency: number;   // 0-1
  evacuationZones: EvacuationZone[];
  confidence: number;
}

export interface EvacuationZone {
  id: string;
  priority: number;             // 1-5
  geometry: GeoJSON.Polygon;
  safeUntil: Date;
  populationAtRisk: number;
  recommendedRoutes: string[];
  floodDepth: number;           // meters
}

export interface TerrainProfile {
  elevation: number;            // meters
  slope: number;               // degrees
  aspect: number;               // degrees (0-360)
  drainageCapacity: number;     // m³/s
  soilType: 'clay' | 'sand' | 'loam' | 'rock';
  permeability: number;         // m/s
}

export interface WaterFlow {
  direction: number;            // degrees
  velocity: number;             // m/s
  volume: number;               // m³
  depth: number;                // meters
}

// ===== FLOOD EXPANSION MODEL =====

export class FloodExpansionModel {
  private terrainProfiles: Map<string, TerrainProfile> = new Map();
  
  constructor() {
    this.initializeTerrainProfiles();
  }

  /**
   * Calculate flood progression based on water accumulation
   */
  calculateFloodProgression(input: FloodExpansionInput): FloodExpansionOutput {
    // Calculate water accumulation
    const waterAccumulation = this.calculateWaterAccumulation(input);
    
    // Calculate terrain-based flow
    const waterFlow = this.calculateWaterFlow(input, waterAccumulation);
    
    // Generate new flood zone
    const newFloodZone = this.generateNewFloodZone(
      input.currentFloodZone,
      waterFlow,
      input.timeElapsed
    );
    
    // Calculate flood depth
    const floodDepth = this.calculateFloodDepth(input, waterAccumulation);
    
    // Calculate drainage efficiency
    const drainageEfficiency = this.calculateDrainageEfficiency(input, waterAccumulation);
    
    // Identify evacuation zones
    const evacuationZones = this.identifyEvacuationZones(
      newFloodZone,
      floodDepth,
      waterFlow
    );
    
    // Calculate confidence based on data quality
    const confidence = this.calculateConfidence(input);
    
    return {
      waterLevel: waterAccumulation,
      floodDepth,
      newFloodZone,
      affectedArea: this.calculatePolygonArea(newFloodZone),
      flowDirection: waterFlow.direction,
      drainageEfficiency,
      evacuationZones,
      confidence
    };
  }

  /**
   * Calculate water accumulation based on rainfall and terrain
   */
  private calculateWaterAccumulation(input: FloodExpansionInput): number {
    const { rainfallIntensity, soilSaturation, drainageCapacity, urbanDensity } = input;
    
    // Base water accumulation from rainfall
    const rainfallContribution = (rainfallIntensity / 1000) * (input.timeElapsed / 60); // Convert to meters
    
    // Soil saturation effect
    const saturationFactor = Math.min(1.0, soilSaturation / 100);
    const soilContribution = rainfallContribution * saturationFactor;
    
    // Drainage capacity effect
    const drainageFactor = Math.max(0.1, 1 - (drainageCapacity / 100)); // Higher capacity = less accumulation
    const drainageContribution = soilContribution * drainageFactor;
    
    // Urban density effect (impervious surfaces)
    const urbanFactor = Math.min(2.0, 1 + (urbanDensity / 1000)); // More urban = more runoff
    const urbanContribution = drainageContribution * urbanFactor;
    
    return Math.max(0, urbanContribution);
  }

  /**
   * Calculate water flow based on terrain and accumulated water
   */
  private calculateWaterFlow(
    input: FloodExpansionInput,
    waterAccumulation: number
  ): WaterFlow {
    const terrainProfile = this.getTerrainProfile(input.location);
    
    // Flow direction based on slope and aspect
    const flowDirection = this.calculateFlowDirection(terrainProfile);
    
    // Flow velocity based on slope and water depth
    const velocity = this.calculateFlowVelocity(
      terrainProfile.slope,
      waterAccumulation,
      terrainProfile.permeability
    );
    
    // Flow volume based on accumulated water and drainage
    const volume = this.calculateFlowVolume(
      waterAccumulation,
      terrainProfile.drainageCapacity,
      input.drainageCapacity
    );
    
    return {
      direction: flowDirection,
      velocity,
      volume,
      depth: waterAccumulation
    };
  }

  /**
   * Generate new flood zone based on water flow
   */
  private generateNewFloodZone(
    currentZone: GeoJSON.Polygon,
    waterFlow: WaterFlow,
    timeElapsed: number
  ): GeoJSON.Polygon {
    // Calculate expansion distance based on flow velocity and time
    const expansionDistance = waterFlow.velocity * (timeElapsed / 60); // Convert to meters
    const expansionDegrees = expansionDistance / 111000; // Convert to degrees
    
    // Expand flood zone in flow direction
    const newZone = this.expandFloodZone(
      currentZone,
      expansionDegrees,
      waterFlow.direction
    );
    
    return newZone;
  }

  /**
   * Calculate flood depth at different locations
   */
  private calculateFloodDepth(
    input: FloodExpansionInput,
    waterAccumulation: number
  ): number {
    const { elevationMap, location } = input;
    
    // Get elevation at location
    const elevation = this.getElevationAtLocation(location, elevationMap);
    
    // Calculate flood depth based on water level and elevation
    const floodDepth = Math.max(0, waterAccumulation - elevation);
    
    return floodDepth;
  }

  /**
   * Calculate drainage efficiency
   */
  private calculateDrainageEfficiency(
    input: FloodExpansionInput,
    waterAccumulation: number
  ): number {
    const { drainageCapacity, urbanDensity } = input;
    
    // Base drainage efficiency
    let efficiency = Math.min(1.0, drainageCapacity / 50); // Normalize to 0-1
    
    // Urban density effect (more urban = better drainage infrastructure)
    const urbanEffect = Math.min(0.3, urbanDensity / 5000); // Up to 30% improvement
    efficiency += urbanEffect;
    
    // Water accumulation effect (more water = lower efficiency)
    const waterEffect = Math.max(0.1, 1 - (waterAccumulation * 10)); // Decrease with depth
    efficiency *= waterEffect;
    
    return Math.max(0.1, Math.min(1.0, efficiency));
  }

  /**
   * Identify evacuation zones based on flood progression
   */
  private identifyEvacuationZones(
    floodZone: GeoJSON.Polygon,
    floodDepth: number,
    waterFlow: WaterFlow
  ): EvacuationZone[] {
    const evacuationZones: EvacuationZone[] = [];
    
    // Create evacuation zones at different distances based on flood depth
    const evacuationDistances = this.calculateEvacuationDistances(floodDepth, waterFlow.velocity);
    
    for (let i = 0; i < evacuationDistances.length; i++) {
      const distance = evacuationDistances[i];
      const bufferDegrees = distance / 111000; // Convert to degrees
      
      // Create evacuation zone
      const evacuationZone = this.createEvacuationZone(
        floodZone,
        bufferDegrees,
        i + 1, // Priority level
        floodDepth,
        waterFlow
      );
      
      if (evacuationZone) {
        evacuationZones.push(evacuationZone);
      }
    }
    
    return evacuationZones;
  }

  /**
   * Calculate evacuation distances based on flood characteristics
   */
  private calculateEvacuationDistances(floodDepth: number, flowVelocity: number): number[] {
    const distances: number[] = [];
    
    // Shallow flood (0-0.5m): 500m evacuation distance
    if (floodDepth < 0.5) {
      distances.push(500);
    }
    
    // Medium flood (0.5-1.5m): 1km evacuation distance
    if (floodDepth < 1.5) {
      distances.push(1000);
    }
    
    // Deep flood (1.5m+): 2km evacuation distance
    distances.push(2000);
    
    // Fast flow: additional distance
    if (flowVelocity > 2) {
      distances.push(3000);
    }
    
    return distances;
  }

  /**
   * Create evacuation zone
   */
  private createEvacuationZone(
    floodZone: GeoJSON.Polygon,
    bufferDistance: number,
    priority: number,
    floodDepth: number,
    waterFlow: WaterFlow
  ): EvacuationZone | null {
    // Create buffer zone around flood area
    const bufferZone = this.expandFloodZone(floodZone, bufferDistance, waterFlow.direction);
    
    // Calculate safe until time based on flow velocity
    const safeUntil = new Date(Date.now() + (bufferDistance / waterFlow.velocity) * 60 * 1000);
    
    // Estimate population at risk
    const populationAtRisk = this.estimatePopulationAtRisk(bufferZone);
    
    return {
      id: this.generateZoneId(),
      priority,
      geometry: bufferZone,
      safeUntil,
      populationAtRisk,
      recommendedRoutes: [], // Would be populated by routing engine
      floodDepth
    };
  }

  /**
   * Calculate flow direction based on terrain
   */
  private calculateFlowDirection(terrainProfile: TerrainProfile): number {
    // Flow direction is opposite to slope aspect (water flows downhill)
    return (terrainProfile.aspect + 180) % 360;
  }

  /**
   * Calculate flow velocity using Manning's equation
   */
  private calculateFlowVelocity(
    slope: number,
    waterDepth: number,
    permeability: number
  ): number {
    // Manning's equation: v = (1/n) * R^(2/3) * S^(1/2)
    const n = 0.035; // Manning's roughness coefficient
    const R = waterDepth; // Hydraulic radius (simplified)
    const S = Math.sin(slope * Math.PI / 180); // Slope
    
    const velocity = (1 / n) * Math.pow(R, 2/3) * Math.pow(S, 1/2);
    
    // Adjust for permeability
    const permeabilityFactor = Math.max(0.1, 1 - permeability);
    
    return Math.max(0.01, velocity * permeabilityFactor);
  }

  /**
   * Calculate flow volume
   */
  private calculateFlowVolume(
    waterAccumulation: number,
    terrainDrainage: number,
    systemDrainage: number
  ): number {
    const totalDrainage = terrainDrainage + systemDrainage;
    const drainageEfficiency = Math.min(1.0, totalDrainage / 100);
    
    return waterAccumulation * (1 - drainageEfficiency);
  }

  /**
   * Expand flood zone in specific direction
   */
  private expandFloodZone(
    currentZone: GeoJSON.Polygon,
    bufferDistance: number,
    flowDirection: number
  ): GeoJSON.Polygon {
    // Simplified flood zone expansion
    // In a real implementation, this would use proper geometric algorithms
    
    const coordinates = currentZone.coordinates[0];
    const expandedCoordinates: [number, number][] = [];
    
    for (const coord of coordinates) {
      const [lng, lat] = coord;
      
      // Calculate expansion direction
      const directionRad = flowDirection * Math.PI / 180;
      
      // Expand point in flow direction
      const newLng = lng + bufferDistance * Math.cos(directionRad);
      const newLat = lat + bufferDistance * Math.sin(directionRad);
      
      expandedCoordinates.push([newLng, newLat]);
    }
    
    return {
      type: 'Polygon',
      coordinates: [expandedCoordinates]
    };
  }

  /**
   * Get elevation at specific location
   */
  private getElevationAtLocation(
    location: [number, number],
    elevationMap: number[][]
  ): number {
    const [lng, lat] = location;
    
    // Simplified elevation lookup
    // In a real implementation, this would use proper DEM interpolation
    
    const baseElevation = 300; // Base elevation for Chandigarh
    const variation = Math.sin(lng * 100) * Math.cos(lat * 100) * 50;
    
    return baseElevation + variation;
  }

  /**
   * Get terrain profile for location
   */
  private getTerrainProfile(location: [number, number]): TerrainProfile {
    const locationKey = `${location[0]},${location[1]}`;
    
    if (this.terrainProfiles.has(locationKey)) {
      return this.terrainProfiles.get(locationKey)!;
    }
    
    // Generate terrain profile
    const profile = this.generateTerrainProfile(location);
    this.terrainProfiles.set(locationKey, profile);
    
    return profile;
  }

  /**
   * Generate terrain profile for location
   */
  private generateTerrainProfile(location: [number, number]): TerrainProfile {
    const [lng, lat] = location;
    
    // Simplified terrain generation
    // In a real implementation, this would use actual DEM data
    
    const elevation = 300 + Math.sin(lng * 100) * Math.cos(lat * 100) * 50;
    const slope = Math.abs(Math.sin(lng * 200) * Math.cos(lat * 200)) * 30;
    const aspect = (Math.atan2(Math.sin(lng * 100), Math.cos(lat * 100)) * 180 / Math.PI + 360) % 360;
    
    return {
      elevation,
      slope,
      aspect,
      drainageCapacity: 10 + Math.random() * 20,
      soilType: this.determineSoilType(location),
      permeability: this.calculatePermeability(location)
    };
  }

  /**
   * Determine soil type based on location
   */
  private determineSoilType(location: [number, number]): 'clay' | 'sand' | 'loam' | 'rock' {
    const [lng, lat] = location;
    const hash = Math.abs(Math.sin(lng * 1000) * Math.cos(lat * 1000));
    
    if (hash < 0.25) return 'clay';
    if (hash < 0.5) return 'sand';
    if (hash < 0.75) return 'loam';
    return 'rock';
  }

  /**
   * Calculate soil permeability
   */
  private calculatePermeability(location: [number, number]): number {
    const soilType = this.determineSoilType(location);
    
    const permeabilityMap = {
      'clay': 0.0001,
      'sand': 0.01,
      'loam': 0.001,
      'rock': 0.00001
    };
    
    return permeabilityMap[soilType];
  }

  /**
   * Calculate confidence based on input data quality
   */
  private calculateConfidence(input: FloodExpansionInput): number {
    let confidence = 0.5; // Base confidence
    
    // Rainfall data quality
    if (input.rainfallIntensity > 0) confidence += 0.2;
    
    // Elevation data quality
    if (input.elevationMap.length > 0) confidence += 0.1;
    
    // Soil data quality
    if (input.soilSaturation > 0) confidence += 0.1;
    
    // Drainage data quality
    if (input.drainageCapacity > 0) confidence += 0.1;
    
    return Math.min(0.95, confidence);
  }

  /**
   * Calculate polygon area in m²
   */
  private calculatePolygonArea(polygon: GeoJSON.Polygon): number {
    // Simplified area calculation
    const coordinates = polygon.coordinates[0];
    let area = 0;
    
    for (let i = 0; i < coordinates.length - 1; i++) {
      const [lng1, lat1] = coordinates[i];
      const [lng2, lat2] = coordinates[i + 1];
      area += (lng2 - lng1) * (lat2 + lat1) / 2;
    }
    
    return Math.abs(area) * 111 * 111 * 1000000; // Convert to m²
  }

  /**
   * Estimate population at risk in evacuation zone
   */
  private estimatePopulationAtRisk(zone: GeoJSON.Polygon): number {
    // Simplified population estimation
    const area = this.calculatePolygonArea(zone) / 1000000; // Convert to km²
    const populationDensity = 200; // people per km²
    return Math.round(area * populationDensity);
  }

  /**
   * Generate unique zone ID
   */
  private generateZoneId(): string {
    return `flood_zone_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Initialize terrain profiles for common locations
   */
  private initializeTerrainProfiles(): void {
    // Initialize with some common terrain profiles
    // This would typically load from a database or DEM data
  }
}

// Export singleton instance
export const floodExpansionModel = new FloodExpansionModel();
