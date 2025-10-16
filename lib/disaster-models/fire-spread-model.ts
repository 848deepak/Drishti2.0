/**
 * Fire Spread Progression Model
 * 
 * Implements Rothermel's fire spread model for realistic fire progression simulation.
 * Considers wind speed, humidity, fuel type, terrain slope, and other environmental factors.
 */

import { h3Grid } from '../h3-grid';

// ===== TYPE DEFINITIONS =====

export interface FireSpreadInput {
  windSpeed: number;        // m/s
  windDirection: number;    // degrees (0-360)
  humidity: number;         // percentage (0-100)
  temperature: number;     // celsius
  fuelType: 'dry_grass' | 'forest' | 'urban' | 'agricultural' | 'shrub';
  terrainSlope: number;    // degrees
  timeElapsed: number;     // minutes since ignition
  fireOrigin: [number, number]; // [lng, lat]
  currentZone: GeoJSON.Polygon;
}

export interface FireSpreadOutput {
  spreadRate: number;       // m/min
  spreadDirection: number;  // degrees
  newPerimeter: GeoJSON.Polygon;
  affectedArea: number;     // m²
  intensityMap: Record<string, number>;
  evacuationZones: EvacuationZone[];
  confidence: number;
}

export interface EvacuationZone {
  id: string;
  priority: number;         // 1-5
  geometry: GeoJSON.Polygon;
  safeUntil: Date;
  populationAtRisk: number;
  recommendedRoutes: string[];
}

export interface FuelModel {
  name: string;
  load: number;            // kg/m²
  moisture: number;        // percentage
  packingRatio: number;   // dimensionless
  surfaceAreaToVolume: number; // m⁻¹
  heatContent: number;     // kJ/kg
  extinctionMoisture: number; // percentage
}

// ===== FIRE SPREAD MODEL =====

export class FireSpreadModel {
  private fuelModels: Map<string, FuelModel> = new Map();
  
  constructor() {
    this.initializeFuelModels();
  }

  /**
   * Calculate fire spread rate using Rothermel's model
   */
  calculateSpreadRate(input: FireSpreadInput): number {
    const fuelModel = this.fuelModels.get(input.fuelType) || this.fuelModels.get('forest')!;
    
    // Base spread rate calculation
    const baseRate = this.calculateBaseSpreadRate(fuelModel, input);
    
    // Wind effect
    const windEffect = this.calculateWindEffect(input.windSpeed, input.windDirection);
    
    // Slope effect
    const slopeEffect = this.calculateSlopeEffect(input.terrainSlope);
    
    // Moisture effect
    const moistureEffect = this.calculateMoistureEffect(input.humidity, fuelModel);
    
    // Temperature effect
    const temperatureEffect = this.calculateTemperatureEffect(input.temperature);
    
    // Combined spread rate
    const spreadRate = baseRate * windEffect * slopeEffect * moistureEffect * temperatureEffect;
    
    return Math.max(0.1, spreadRate); // Minimum spread rate
  }

  /**
   * Generate next fire perimeter based on spread rate and direction
   */
  generateNextPerimeter(
    currentPerimeter: GeoJSON.Polygon,
    spreadRate: number,
    spreadDirection: number,
    timeStep: number
  ): GeoJSON.Polygon {
    // Calculate expansion distance
    const expansionDistance = spreadRate * timeStep; // meters
    
    // Create buffer around current perimeter
    const bufferDistance = expansionDistance / 111000; // Convert to degrees (approximate)
    
    // Generate new perimeter by expanding the current one
    const newPerimeter = this.expandPolygon(currentPerimeter, bufferDistance, spreadDirection);
    
    return newPerimeter;
  }

  /**
   * Calculate fire intensity at different points
   */
  calculateIntensityMap(
    perimeter: GeoJSON.Polygon,
    spreadRate: number,
    windSpeed: number,
    fuelType: string
  ): Record<string, number> {
    const intensityMap: Record<string, number> = {};
    
    // Get tiles intersecting the perimeter
    const tiles = this.getTilesIntersectingPerimeter(perimeter);
    
    for (const tile of tiles) {
      const center = h3Grid.getCellCenter(tile);
      const distanceFromEdge = this.calculateDistanceFromEdge(center, perimeter);
      
      // Calculate intensity based on distance from edge and spread rate
      const intensity = this.calculatePointIntensity(
        distanceFromEdge,
        spreadRate,
        windSpeed,
        fuelType
      );
      
      intensityMap[tile] = intensity;
    }
    
    return intensityMap;
  }

  /**
   * Identify evacuation priority zones around fire perimeter
   */
  identifyEvacuationZones(
    firePerimeter: GeoJSON.Polygon,
    spreadRate: number,
    windSpeed: number
  ): EvacuationZone[] {
    const evacuationZones: EvacuationZone[] = [];
    
    // Create multiple buffer zones at different distances
    const bufferDistances = [
      spreadRate * 30,  // 30 minutes ahead
      spreadRate * 60,  // 1 hour ahead
      spreadRate * 120, // 2 hours ahead
    ];
    
    for (let i = 0; i < bufferDistances.length; i++) {
      const distance = bufferDistances[i];
      const bufferDegrees = distance / 111000; // Convert to degrees
      
      // Create evacuation zone
      const evacuationZone = this.createEvacuationZone(
        firePerimeter,
        bufferDegrees,
        i + 1, // Priority level
        spreadRate,
        windSpeed
      );
      
      if (evacuationZone) {
        evacuationZones.push(evacuationZone);
      }
    }
    
    return evacuationZones;
  }

  /**
   * Calculate base spread rate using Rothermel's equations
   */
  private calculateBaseSpreadRate(fuelModel: FuelModel, input: FireSpreadInput): number {
    // Simplified Rothermel model implementation
    const { load, moisture, packingRatio, surfaceAreaToVolume, heatContent } = fuelModel;
    
    // Heat flux calculation
    const heatFlux = this.calculateHeatFlux(load, heatContent, surfaceAreaToVolume);
    
    // Moisture damping coefficient
    const moistureDamping = this.calculateMoistureDamping(moisture, fuelModel.extinctionMoisture);
    
    // Base spread rate (m/min)
    const baseRate = (heatFlux * moistureDamping) / (load * 1000); // Convert to m/min
    
    return Math.max(0.1, baseRate);
  }

  /**
   * Calculate wind effect on fire spread
   */
  private calculateWindEffect(windSpeed: number, windDirection: number): number {
    // Wind speed effect (exponential relationship)
    const windSpeedEffect = Math.pow(1 + windSpeed / 10, 1.5);
    
    // Wind direction effect (headwind vs tailwind)
    const windDirectionEffect = 1 + (windSpeed / 20) * Math.cos(windDirection * Math.PI / 180);
    
    return windSpeedEffect * windDirectionEffect;
  }

  /**
   * Calculate slope effect on fire spread
   */
  private calculateSlopeEffect(slope: number): number {
    // Slope effect (fire spreads faster uphill)
    const slopeRadians = slope * Math.PI / 180;
    return 1 + Math.sin(slopeRadians) * 0.5;
  }

  /**
   * Calculate moisture effect on fire spread
   */
  private calculateMoistureEffect(humidity: number, fuelModel: FuelModel): number {
    // Moisture damping coefficient
    const moistureRatio = humidity / 100;
    const extinctionRatio = fuelModel.extinctionMoisture / 100;
    
    if (moistureRatio >= extinctionRatio) {
      return 0.1; // Very slow spread when moisture is high
    }
    
    // Exponential decay with moisture
    return Math.exp(-2 * moistureRatio);
  }

  /**
   * Calculate temperature effect on fire spread
   */
  private calculateTemperatureEffect(temperature: number): number {
    // Temperature effect (higher temperature = faster spread)
    const baseTemp = 20; // Base temperature in Celsius
    return Math.max(0.5, temperature / baseTemp);
  }

  /**
   * Calculate heat flux for Rothermel model
   */
  private calculateHeatFlux(
    load: number,
    heatContent: number,
    surfaceAreaToVolume: number
  ): number {
    // Simplified heat flux calculation
    return load * heatContent * surfaceAreaToVolume * 0.01;
  }

  /**
   * Calculate moisture damping coefficient
   */
  private calculateMoistureDamping(moisture: number, extinctionMoisture: number): number {
    if (moisture >= extinctionMoisture) {
      return 0.01; // Very low when moisture is at extinction level
    }
    
    const ratio = moisture / extinctionMoisture;
    return Math.exp(-3 * ratio);
  }

  /**
   * Expand polygon by buffer distance
   */
  private expandPolygon(
    polygon: GeoJSON.Polygon,
    bufferDistance: number,
    spreadDirection: number
  ): GeoJSON.Polygon {
    // Simplified polygon expansion
    // In a real implementation, this would use proper geometric algorithms
    
    const coordinates = polygon.coordinates[0];
    const expandedCoordinates: [number, number][] = [];
    
    for (const coord of coordinates) {
      const [lng, lat] = coord;
      
      // Calculate expansion direction
      const directionRad = spreadDirection * Math.PI / 180;
      
      // Expand point in spread direction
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
   * Get tiles intersecting fire perimeter
   */
  private getTilesIntersectingPerimeter(perimeter: GeoJSON.Polygon): string[] {
    // Use H3 grid to find intersecting tiles
    return h3Grid.getTilesIntersectingPolygon(perimeter);
  }

  /**
   * Calculate distance from point to polygon edge
   */
  private calculateDistanceFromEdge(
    point: { lat: number; lng: number },
    polygon: GeoJSON.Polygon
  ): number {
    // Simplified distance calculation
    // In a real implementation, this would use proper geometric algorithms
    
    const coordinates = polygon.coordinates[0];
    let minDistance = Infinity;
    
    for (const coord of coordinates) {
      const [lng, lat] = coord;
      const distance = this.calculateDistance(point.lat, point.lng, lat, lng);
      minDistance = Math.min(minDistance, distance);
    }
    
    return minDistance;
  }

  /**
   * Calculate point intensity based on distance and spread rate
   */
  private calculatePointIntensity(
    distanceFromEdge: number,
    spreadRate: number,
    windSpeed: number,
    fuelType: string
  ): number {
    // Intensity decreases with distance from fire edge
    const distanceFactor = Math.exp(-distanceFromEdge / 1000); // 1km decay distance
    
    // Intensity increases with spread rate and wind speed
    const rateFactor = Math.sqrt(spreadRate / 10); // Normalize spread rate
    const windFactor = 1 + windSpeed / 20;
    
    // Fuel type factor
    const fuelFactors = {
      'dry_grass': 1.5,
      'forest': 1.0,
      'urban': 0.8,
      'agricultural': 1.2,
      'shrub': 1.3
    };
    const fuelFactor = fuelFactors[fuelType as keyof typeof fuelFactors] || 1.0;
    
    return distanceFactor * rateFactor * windFactor * fuelFactor;
  }

  /**
   * Create evacuation zone around fire perimeter
   */
  private createEvacuationZone(
    firePerimeter: GeoJSON.Polygon,
    bufferDistance: number,
    priority: number,
    spreadRate: number,
    windSpeed: number
  ): EvacuationZone | null {
    // Create buffer zone
    const bufferZone = this.expandPolygon(firePerimeter, bufferDistance, 0);
    
    // Calculate safe until time based on spread rate
    const safeUntil = new Date(Date.now() + (bufferDistance * 111000 / spreadRate) * 60 * 1000);
    
    // Estimate population at risk
    const populationAtRisk = this.estimatePopulationAtRisk(bufferZone);
    
    return {
      id: this.generateZoneId(),
      priority,
      geometry: bufferZone,
      safeUntil,
      populationAtRisk,
      recommendedRoutes: [] // Would be populated by routing engine
    };
  }

  /**
   * Estimate population at risk in evacuation zone
   */
  private estimatePopulationAtRisk(zone: GeoJSON.Polygon): number {
    // Simplified population estimation
    // In a real implementation, this would query population data
    const area = this.calculatePolygonArea(zone);
    const populationDensity = 100; // people per km²
    return Math.round(area * populationDensity);
  }

  /**
   * Calculate polygon area in km²
   */
  private calculatePolygonArea(polygon: GeoJSON.Polygon): number {
    // Simplified area calculation
    // In a real implementation, this would use proper geometric algorithms
    const coordinates = polygon.coordinates[0];
    let area = 0;
    
    for (let i = 0; i < coordinates.length - 1; i++) {
      const [lng1, lat1] = coordinates[i];
      const [lng2, lat2] = coordinates[i + 1];
      area += (lng2 - lng1) * (lat2 + lat1) / 2;
    }
    
    return Math.abs(area) * 111 * 111; // Convert to km² (approximate)
  }

  /**
   * Calculate distance between two points
   */
  private calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371000; // Earth's radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLng/2) * Math.sin(dLng/2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  /**
   * Generate unique zone ID
   */
  private generateZoneId(): string {
    return `fire_zone_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Initialize fuel models
   */
  private initializeFuelModels(): void {
    this.fuelModels.set('dry_grass', {
      name: 'Dry Grass',
      load: 0.5,
      moisture: 5,
      packingRatio: 0.1,
      surfaceAreaToVolume: 2000,
      heatContent: 18600,
      extinctionMoisture: 12
    });

    this.fuelModels.set('forest', {
      name: 'Forest',
      load: 2.0,
      moisture: 15,
      packingRatio: 0.2,
      surfaceAreaToVolume: 1500,
      heatContent: 18600,
      extinctionMoisture: 20
    });

    this.fuelModels.set('urban', {
      name: 'Urban',
      load: 1.0,
      moisture: 10,
      packingRatio: 0.3,
      surfaceAreaToVolume: 1000,
      heatContent: 20000,
      extinctionMoisture: 15
    });

    this.fuelModels.set('agricultural', {
      name: 'Agricultural',
      load: 1.5,
      moisture: 12,
      packingRatio: 0.15,
      surfaceAreaToVolume: 1800,
      heatContent: 18600,
      extinctionMoisture: 18
    });

    this.fuelModels.set('shrub', {
      name: 'Shrub',
      load: 1.2,
      moisture: 8,
      packingRatio: 0.25,
      surfaceAreaToVolume: 1600,
      heatContent: 18600,
      extinctionMoisture: 16
    });
  }
}

// Export singleton instance
export const fireSpreadModel = new FireSpreadModel();
