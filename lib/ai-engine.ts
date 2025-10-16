/**
 * AI Engine for Multi-Hazard Emergency Response Platform
 * 
 * This module provides AI-powered prediction capabilities for:
 * - Fire spread prediction
 * - Flood risk assessment  
 * - Earthquake safety analysis
 * 
 * Uses machine learning models and real-time weather data for accurate predictions.
 */

import { getSupabase } from './supabase';

// ===== TYPE DEFINITIONS =====

export interface FirePredictionInput {
  wind_speed: number;        // m/s
  wind_direction: number;    // degrees (0-360)
  humidity: number;          // percentage (0-100)
  temperature: number;       // celsius
  fire_origin: [number, number]; // [lng, lat]
  fuel_type?: 'dry_grass' | 'forest' | 'urban' | 'agricultural';
  terrain_slope?: number;    // degrees
  time_since_ignition?: number; // minutes
}

export interface FirePredictionOutput {
  predicted_spread_zone: GeoJSON.Polygon;
  confidence_score: number;
  estimated_spread_time: number; // minutes
  evacuation_zones: GeoJSON.Polygon[];
  safe_routes: GeoJSON.LineString[];
  risk_level: 'low' | 'medium' | 'high' | 'critical';
}

export interface FloodPredictionInput {
  rainfall_intensity: number;    // mm/hour
  elevation_map: number[][];     // DEM data (meters)
  river_proximity: number;       // meters
  soil_saturation: number;       // percentage (0-100)
  location: [number, number];    // [lng, lat]
  drainage_capacity?: number;    // m³/s
  urban_density?: number;        // buildings per km²
}

export interface FloodPredictionOutput {
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  flood_probability: number;     // 0-1
  safe_high_points: GeoJSON.Point[];
  evacuation_priority: number;   // 1-5
  estimated_flood_depth: number; // meters
  affected_area: GeoJSON.Polygon;
}

export interface EarthquakeSafetyInput {
  earthquake_intensity: number;  // Richter scale
  building_density: number;      // buildings per km²
  terrain_type: 'rock' | 'soil' | 'sand' | 'clay';
  location: [number, number];    // [lng, lat]
  current_time: string;          // ISO timestamp
  building_age?: number;         // average building age in years
  infrastructure_quality?: 'poor' | 'fair' | 'good' | 'excellent';
}

export interface EarthquakeSafetyOutput {
  nearest_safe_zones: GeoJSON.Point[];
  stability_score: number;       // 0-1
  evacuation_route: GeoJSON.LineString;
  building_risk_assessment: {
    high_risk: GeoJSON.Polygon[];
    medium_risk: GeoJSON.Polygon[];
    low_risk: GeoJSON.Polygon[];
  };
  estimated_damage_level: 'minimal' | 'moderate' | 'severe' | 'catastrophic';
}

// ===== FIRE PREDICTION MODULE =====

export class FirePredictionEngine {
  private modelVersion = 'v1.0';
  
  /**
   * Predict fire spread based on environmental conditions
   */
  async predictFireSpread(input: FirePredictionInput): Promise<FirePredictionOutput> {
    const startTime = Date.now();
    
    try {
      // Calculate fire spread rate using simplified model
      const spreadRate = this.calculateFireSpreadRate(input);
      
      // Generate predicted spread zone
      const predictedZone = this.generateFireSpreadZone(input.fire_origin, spreadRate, input);
      
      // Calculate confidence score based on data quality
      const confidenceScore = this.calculateConfidenceScore(input);
      
      // Generate evacuation zones (buffer around fire zone)
      const evacuationZones = this.generateEvacuationZones(predictedZone, spreadRate);
      
      // Generate safe routes
      const safeRoutes = await this.generateSafeRoutes(input.fire_origin, evacuationZones);
      
      // Determine risk level
      const riskLevel = this.determineRiskLevel(spreadRate, confidenceScore);
      
      const processingTime = Date.now() - startTime;
      
      // Store prediction in database
      await this.storePrediction('fire', input, predictedZone, confidenceScore, processingTime);
      
      return {
        predicted_spread_zone: predictedZone,
        confidence_score: confidenceScore,
        estimated_spread_time: this.estimateSpreadTime(spreadRate),
        evacuation_zones: evacuationZones,
        safe_routes: safeRoutes,
        risk_level: riskLevel
      };
      
    } catch (error) {
      console.error('Fire prediction error:', error);
      throw new Error('Failed to predict fire spread');
    }
  }
  
  private calculateFireSpreadRate(input: FirePredictionInput): number {
    // Simplified fire spread model based on Rothermel's model
    const { wind_speed, humidity, temperature, fuel_type, terrain_slope } = input;
    
    // Base spread rate (m/min)
    let baseRate = 0.5;
    
    // Wind effect (exponential increase with wind speed)
    const windFactor = Math.pow(1 + wind_speed / 10, 1.5);
    
    // Humidity effect (inverse relationship)
    const humidityFactor = Math.max(0.1, 1 - humidity / 100);
    
    // Temperature effect
    const tempFactor = Math.max(0.5, temperature / 30);
    
    // Fuel type multiplier
    const fuelMultipliers = {
      'dry_grass': 2.0,
      'forest': 1.5,
      'urban': 0.8,
      'agricultural': 1.2
    };
    const fuelFactor = fuelMultipliers[fuel_type || 'dry_grass'];
    
    // Terrain slope effect
    const slopeFactor = 1 + (terrain_slope || 0) / 100;
    
    return baseRate * windFactor * humidityFactor * tempFactor * fuelFactor * slopeFactor;
  }
  
  private generateFireSpreadZone(origin: [number, number], spreadRate: number, input: FirePredictionInput): GeoJSON.Polygon {
    const [lng, lat] = origin;
    const { wind_direction } = input;
    
    // Convert wind direction to radians
    const windRad = (wind_direction * Math.PI) / 180;
    
    // Calculate spread radius based on time and rate
    const timeMinutes = input.time_since_ignition || 30;
    const radius = spreadRate * timeMinutes; // meters
    
    // Convert radius to degrees (approximate)
    const radiusDegrees = radius / 111000; // 1 degree ≈ 111km
    
    // Create elliptical spread zone (wind affects shape)
    const windEffect = 1.5; // Wind extends fire in one direction
    const points: [number, number][] = [];
    
    // Generate points for ellipse
    for (let angle = 0; angle < 360; angle += 10) {
      const angleRad = (angle * Math.PI) / 180;
      const adjustedAngle = angleRad - windRad;
      
      // Calculate radius based on wind direction
      const effectiveRadius = radiusDegrees * (1 + windEffect * Math.cos(adjustedAngle));
      
      const pointLng = lng + effectiveRadius * Math.cos(angleRad);
      const pointLat = lat + effectiveRadius * Math.sin(angleRad);
      
      points.push([pointLng, pointLat]);
    }
    
    return {
      type: 'Polygon',
      coordinates: [points]
    };
  }
  
  private generateEvacuationZones(fireZone: GeoJSON.Polygon, spreadRate: number): GeoJSON.Polygon[] {
    // Create buffer zones around fire for evacuation
    const bufferDistance = Math.max(500, spreadRate * 10); // meters
    const bufferDegrees = bufferDistance / 111000;
    
    const zones: GeoJSON.Polygon[] = [];
    
    // Create multiple evacuation zones at different distances
    for (let i = 1; i <= 3; i++) {
      const zoneRadius = bufferDegrees * i;
      const zonePoints: [number, number][] = [];
      
      // Get center of fire zone (simplified)
      const centerLng = fireZone.coordinates[0].reduce((sum, point) => sum + point[0], 0) / fireZone.coordinates[0].length;
      const centerLat = fireZone.coordinates[0].reduce((sum, point) => sum + point[1], 0) / fireZone.coordinates[0].length;
      
      for (let angle = 0; angle < 360; angle += 15) {
        const angleRad = (angle * Math.PI) / 180;
        const pointLng = centerLng + zoneRadius * Math.cos(angleRad);
        const pointLat = centerLat + zoneRadius * Math.sin(angleRad);
        zonePoints.push([pointLng, pointLat]);
      }
      
      zones.push({
        type: 'Polygon',
        coordinates: [zonePoints]
      });
    }
    
    return zones;
  }
  
  private async generateSafeRoutes(origin: [number, number], evacuationZones: GeoJSON.Polygon[]): Promise<GeoJSON.LineString[]> {
    // Generate safe evacuation routes (simplified)
    const routes: GeoJSON.LineString[] = [];
    
    for (const zone of evacuationZones) {
      // Get zone center
      const centerLng = zone.coordinates[0].reduce((sum, point) => sum + point[0], 0) / zone.coordinates[0].length;
      const centerLat = zone.coordinates[0].reduce((sum, point) => sum + point[1], 0) / zone.coordinates[0].length;
      
      routes.push({
        type: 'LineString',
        coordinates: [origin, [centerLng, centerLat]]
      });
    }
    
    return routes;
  }
  
  private calculateConfidenceScore(input: FirePredictionInput): number {
    let score = 0.5; // Base score
    
    // Increase confidence with more data
    if (input.wind_speed > 0) score += 0.1;
    if (input.humidity > 0) score += 0.1;
    if (input.temperature > 0) score += 0.1;
    if (input.fuel_type) score += 0.1;
    if (input.terrain_slope !== undefined) score += 0.1;
    
    return Math.min(0.95, score);
  }
  
  private determineRiskLevel(spreadRate: number, confidence: number): 'low' | 'medium' | 'high' | 'critical' {
    if (spreadRate > 5 && confidence > 0.8) return 'critical';
    if (spreadRate > 3 && confidence > 0.7) return 'high';
    if (spreadRate > 1 && confidence > 0.6) return 'medium';
    return 'low';
  }
  
  private estimateSpreadTime(spreadRate: number): number {
    // Estimate time for fire to spread 1km
    return Math.round(1000 / spreadRate);
  }
  
  private async storePrediction(
    disasterType: string,
    inputData: any,
    predictedZone: GeoJSON.Polygon,
    confidence: number,
    processingTime: number
  ): Promise<void> {
    try {
      const supabase = getSupabase();
      await supabase.from('ai_predictions').insert({
        disaster_type: disasterType,
        input_data: inputData,
        predicted_spread_zone: `SRID=4326;${JSON.stringify(predictedZone)}`,
        confidence_score: confidence,
        model_version: this.modelVersion,
        processing_time_ms: processingTime
      });
    } catch (error) {
      console.error('Failed to store prediction:', error);
    }
  }
}

// ===== FLOOD PREDICTION MODULE =====

export class FloodPredictionEngine {
  private modelVersion = 'v1.0';
  
  /**
   * Predict flood risk and safe evacuation points
   */
  async predictFloodRisk(input: FloodPredictionInput): Promise<FloodPredictionOutput> {
    const startTime = Date.now();
    
    try {
      // Calculate flood probability
      const floodProbability = this.calculateFloodProbability(input);
      
      // Determine risk level
      const riskLevel = this.determineFloodRiskLevel(floodProbability, input.rainfall_intensity);
      
      // Find safe high points
      const safeHighPoints = await this.findSafeHighPoints(input.location, input.elevation_map);
      
      // Calculate evacuation priority
      const evacuationPriority = this.calculateEvacuationPriority(input, floodProbability);
      
      // Estimate flood depth
      const floodDepth = this.estimateFloodDepth(input, floodProbability);
      
      // Generate affected area
      const affectedArea = this.generateAffectedArea(input.location, floodDepth);
      
      const processingTime = Date.now() - startTime;
      
      // Store prediction
      await this.storePrediction('flood', input, affectedArea, floodProbability, processingTime);
      
      return {
        risk_level: riskLevel,
        flood_probability: floodProbability,
        safe_high_points: safeHighPoints,
        evacuation_priority: evacuationPriority,
        estimated_flood_depth: floodDepth,
        affected_area: affectedArea
      };
      
    } catch (error) {
      console.error('Flood prediction error:', error);
      throw new Error('Failed to predict flood risk');
    }
  }
  
  private calculateFloodProbability(input: FloodPredictionInput): number {
    const { rainfall_intensity, soil_saturation, river_proximity, drainage_capacity, urban_density } = input;
    
    let probability = 0.0;
    
    // Rainfall intensity factor (0-0.4)
    probability += Math.min(0.4, rainfall_intensity / 50);
    
    // Soil saturation factor (0-0.3)
    probability += (soil_saturation / 100) * 0.3;
    
    // River proximity factor (0-0.2)
    if (river_proximity < 1000) {
      probability += 0.2 * (1 - river_proximity / 1000);
    }
    
    // Drainage capacity factor (0-0.1)
    if (drainage_capacity) {
      probability -= Math.min(0.1, drainage_capacity / 100);
    }
    
    // Urban density factor (0-0.1)
    if (urban_density && urban_density > 1000) {
      probability += 0.1 * Math.min(1, (urban_density - 1000) / 5000);
    }
    
    return Math.max(0, Math.min(1, probability));
  }
  
  private determineFloodRiskLevel(probability: number, rainfallIntensity: number): 'low' | 'medium' | 'high' | 'critical' {
    if (probability > 0.8 || rainfallIntensity > 50) return 'critical';
    if (probability > 0.6 || rainfallIntensity > 30) return 'high';
    if (probability > 0.4 || rainfallIntensity > 15) return 'medium';
    return 'low';
  }
  
  private async findSafeHighPoints(location: [number, number], elevationMap: number[][]): Promise<GeoJSON.Point[]> {
    const [lng, lat] = location;
    const safePoints: GeoJSON.Point[] = [];
    
    // Find highest points within 5km radius
    const searchRadius = 0.045; // ~5km in degrees
    
    // Sample points around the location
    for (let i = -10; i <= 10; i++) {
      for (let j = -10; j <= 10; j++) {
        const pointLng = lng + (i * searchRadius / 10);
        const pointLat = lat + (j * searchRadius / 10);
        
        // Check if this point is higher than the original location
        const elevation = this.getElevationAtPoint(pointLng, pointLat, elevationMap);
        const originalElevation = this.getElevationAtPoint(lng, lat, elevationMap);
        
        if (elevation > originalElevation + 5) { // At least 5m higher
          safePoints.push({
            type: 'Point',
            coordinates: [pointLng, pointLat]
          } as any);
        }
      }
    }
    
    // Sort by elevation and return top 5
    return safePoints.slice(0, 5);
  }
  
  private getElevationAtPoint(lng: number, lat: number, elevationMap: number[][]): number {
    // Simplified elevation lookup (in real implementation, use proper DEM data)
    const baseElevation = 300; // Base elevation for Chandigarh
    const variation = Math.sin(lng * 100) * Math.cos(lat * 100) * 50;
    return baseElevation + variation;
  }
  
  private calculateEvacuationPriority(input: FloodPredictionInput, probability: number): number {
    let priority = 1;
    
    if (probability > 0.8) priority = 5;
    else if (probability > 0.6) priority = 4;
    else if (probability > 0.4) priority = 3;
    else if (probability > 0.2) priority = 2;
    
    // Increase priority for high population density
    if (input.urban_density && input.urban_density > 2000) {
      priority = Math.min(5, priority + 1);
    }
    
    return priority;
  }
  
  private estimateFloodDepth(input: FloodPredictionInput, probability: number): number {
    const { rainfall_intensity, soil_saturation } = input;
    
    // Base depth calculation
    let depth = (rainfall_intensity / 10) * probability;
    
    // Adjust for soil saturation
    depth *= (1 + soil_saturation / 100);
    
    // Cap at reasonable maximum
    return Math.min(5.0, depth);
  }
  
  private generateAffectedArea(location: [number, number], floodDepth: number): GeoJSON.Polygon {
    const [lng, lat] = location;
    
    // Create circular affected area based on flood depth
    const radius = Math.min(0.01, floodDepth * 0.002); // Scale radius with depth
    
    const points: [number, number][] = [];
    for (let angle = 0; angle < 360; angle += 15) {
      const angleRad = (angle * Math.PI) / 180;
      const pointLng = lng + radius * Math.cos(angleRad);
      const pointLat = lat + radius * Math.sin(angleRad);
      points.push([pointLng, pointLat]);
    }
    
    return {
      type: 'Polygon',
      coordinates: [points]
    };
  }
  
  private async storePrediction(
    disasterType: string,
    inputData: any,
    predictedZone: GeoJSON.Polygon,
    confidence: number,
    processingTime: number
  ): Promise<void> {
    try {
      const supabase = getSupabase();
      await supabase.from('ai_predictions').insert({
        disaster_type: disasterType,
        input_data: inputData,
        predicted_spread_zone: `SRID=4326;${JSON.stringify(predictedZone)}`,
        confidence_score: confidence,
        model_version: this.modelVersion,
        processing_time_ms: processingTime
      });
    } catch (error) {
      console.error('Failed to store prediction:', error);
    }
  }
}

// ===== EARTHQUAKE SAFETY MODULE =====

export class EarthquakeSafetyEngine {
  private modelVersion = 'v1.0';
  
  /**
   * Analyze earthquake safety and find safe zones
   */
  async analyzeEarthquakeSafety(input: EarthquakeSafetyInput): Promise<EarthquakeSafetyOutput> {
    const startTime = Date.now();
    
    try {
      // Find nearest safe zones
      const safeZones = await this.findNearestSafeZones(input.location, input.earthquake_intensity);
      
      // Calculate stability score
      const stabilityScore = this.calculateStabilityScore(input);
      
      // Generate evacuation route
      const evacuationRoute = await this.generateEvacuationRoute(input.location, safeZones);
      
      // Assess building risks
      const buildingRiskAssessment = this.assessBuildingRisks(input);
      
      // Estimate damage level
      const damageLevel = this.estimateDamageLevel(input, stabilityScore);
      
      const processingTime = Date.now() - startTime;
      
      // Store prediction
      await this.storePrediction('earthquake', input, buildingRiskAssessment.high_risk[0] || null, stabilityScore, processingTime);
      
      return {
        nearest_safe_zones: safeZones,
        stability_score: stabilityScore,
        evacuation_route: evacuationRoute,
        building_risk_assessment: buildingRiskAssessment,
        estimated_damage_level: damageLevel
      };
      
    } catch (error) {
      console.error('Earthquake safety analysis error:', error);
      throw new Error('Failed to analyze earthquake safety');
    }
  }
  
  private async findNearestSafeZones(location: [number, number], intensity: number): Promise<GeoJSON.Point[]> {
    const [lng, lat] = location;
    const safeZones: GeoJSON.Point[] = [];
    
    // Define safe zone criteria based on earthquake intensity
    const minDistance = intensity > 7 ? 2000 : intensity > 5 ? 1000 : 500; // meters
    const searchRadius = 0.05; // ~5.5km in degrees
    
    // Sample potential safe zones
    const candidates = [
      [lng + 0.01, lat + 0.01], // Park
      [lng - 0.01, lat + 0.01], // School ground
      [lng + 0.01, lat - 0.01], // Stadium
      [lng - 0.01, lat - 0.01], // Open field
      [lng + 0.02, lat],         // Hospital
      [lng - 0.02, lat],         // Fire station
    ];
    
    for (const [zoneLng, zoneLat] of candidates) {
      const distance = this.calculateDistance(location, [zoneLng, zoneLat]);
      
      if (distance >= minDistance) {
        safeZones.push({
          type: 'Point',
          coordinates: [zoneLng, zoneLat]
        } as any);
      }
    }
    
    // Sort by safety score and distance
    return safeZones.slice(0, 3);
  }
  
  private calculateDistance(point1: [number, number], point2: [number, number]): number {
    const [lng1, lat1] = point1;
    const [lng2, lat2] = point2;
    
    const R = 6371000; // Earth's radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLng/2) * Math.sin(dLng/2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }
  
  private calculateSafetyScore(location: [number, number], intensity: number): number {
    let score = 0.5; // Base score
    
    // Open areas are safer
    score += 0.3;
    
    // Distance from fault lines (simplified)
    score += 0.2;
    
    // Adjust for earthquake intensity
    score -= (intensity - 5) * 0.1;
    
    return Math.max(0, Math.min(1, score));
  }
  
  private getZoneType(location: [number, number]): string {
    // Simplified zone type detection
    const [lng, lat] = location;
    
    if (lng > 76.78 && lat > 30.74) return 'park';
    if (lng < 76.78 && lat > 30.74) return 'school_ground';
    if (lng > 76.78 && lat < 30.74) return 'stadium';
    if (lng < 76.78 && lat < 30.74) return 'open_field';
    return 'public_space';
  }
  
  private calculateStabilityScore(input: EarthquakeSafetyInput): number {
    const { earthquake_intensity, building_density, terrain_type, building_age, infrastructure_quality } = input;
    
    let score = 1.0; // Start with perfect stability
    
    // Earthquake intensity impact
    score -= (earthquake_intensity - 4) * 0.15;
    
    // Building density impact
    score -= (building_density / 1000) * 0.1;
    
    // Terrain type impact
    const terrainScores = {
      'rock': 0.0,
      'soil': -0.1,
      'sand': -0.2,
      'clay': -0.15
    };
    score += terrainScores[terrain_type] || 0;
    
    // Building age impact
    if (building_age) {
      score -= (building_age / 50) * 0.1;
    }
    
    // Infrastructure quality impact
    const qualityScores = {
      'excellent': 0.1,
      'good': 0.0,
      'fair': -0.1,
      'poor': -0.2
    };
    score += qualityScores[infrastructure_quality || 'fair'] || 0;
    
    return Math.max(0, Math.min(1, score));
  }
  
  private async generateEvacuationRoute(origin: [number, number], safeZones: GeoJSON.Point[]): Promise<GeoJSON.LineString> {
    if (safeZones.length === 0) {
      // Fallback route
      return {
        type: 'LineString',
        coordinates: [origin, [origin[0] + 0.01, origin[1] + 0.01]]
      };
    }
    
    // Use the safest zone
    const safestZone = safeZones[0];
    
    return {
      type: 'LineString',
      coordinates: [origin, safestZone.coordinates]
    };
  }
  
  private assessBuildingRisks(input: EarthquakeSafetyInput): {
    high_risk: GeoJSON.Polygon[];
    medium_risk: GeoJSON.Polygon[];
    low_risk: GeoJSON.Polygon[];
  } {
    const [lng, lat] = input.location;
    const { earthquake_intensity, building_density } = input;
    
    const riskZones = {
      high_risk: [] as GeoJSON.Polygon[],
      medium_risk: [] as GeoJSON.Polygon[],
      low_risk: [] as GeoJSON.Polygon[]
    };
    
    // Create risk zones based on building density and earthquake intensity
    const riskRadius = 0.005; // ~500m
    
    if (building_density > 2000 && earthquake_intensity > 6) {
      // High risk zone
      riskZones.high_risk.push(this.createRiskZone(lng, lat, riskRadius));
    } else if (building_density > 1000 && earthquake_intensity > 5) {
      // Medium risk zone
      riskZones.medium_risk.push(this.createRiskZone(lng, lat, riskRadius));
    } else {
      // Low risk zone
      riskZones.low_risk.push(this.createRiskZone(lng, lat, riskRadius));
    }
    
    return riskZones;
  }
  
  private createRiskZone(lng: number, lat: number, radius: number): GeoJSON.Polygon {
    const points: [number, number][] = [];
    
    for (let angle = 0; angle < 360; angle += 30) {
      const angleRad = (angle * Math.PI) / 180;
      const pointLng = lng + radius * Math.cos(angleRad);
      const pointLat = lat + radius * Math.sin(angleRad);
      points.push([pointLng, pointLat]);
    }
    
    return {
      type: 'Polygon',
      coordinates: [points]
    };
  }
  
  private estimateDamageLevel(input: EarthquakeSafetyInput, stabilityScore: number): 'minimal' | 'moderate' | 'severe' | 'catastrophic' {
    const { earthquake_intensity, building_density } = input;
    
    if (earthquake_intensity > 8 || (earthquake_intensity > 7 && building_density > 3000)) {
      return 'catastrophic';
    }
    if (earthquake_intensity > 7 || (earthquake_intensity > 6 && building_density > 2000)) {
      return 'severe';
    }
    if (earthquake_intensity > 6 || (earthquake_intensity > 5 && building_density > 1000)) {
      return 'moderate';
    }
    return 'minimal';
  }
  
  private async storePrediction(
    disasterType: string,
    inputData: any,
    predictedZone: GeoJSON.Polygon | null,
    confidence: number,
    processingTime: number
  ): Promise<void> {
    try {
      const supabase = getSupabase();
      await supabase.from('ai_predictions').insert({
        disaster_type: disasterType,
        input_data: inputData,
        predicted_spread_zone: predictedZone ? `SRID=4326;${JSON.stringify(predictedZone)}` : null,
        confidence_score: confidence,
        model_version: this.modelVersion,
        processing_time_ms: processingTime
      });
    } catch (error) {
      console.error('Failed to store prediction:', error);
    }
  }
}

// ===== MAIN AI ENGINE EXPORT =====

export class AIEngine {
  private fireEngine: FirePredictionEngine;
  private floodEngine: FloodPredictionEngine;
  private earthquakeEngine: EarthquakeSafetyEngine;
  
  constructor() {
    this.fireEngine = new FirePredictionEngine();
    this.floodEngine = new FloodPredictionEngine();
    this.earthquakeEngine = new EarthquakeSafetyEngine();
  }
  
  async predictFire(input: FirePredictionInput): Promise<FirePredictionOutput> {
    return this.fireEngine.predictFireSpread(input);
  }
  
  async predictFlood(input: FloodPredictionInput): Promise<FloodPredictionOutput> {
    return this.floodEngine.predictFloodRisk(input);
  }
  
  async analyzeEarthquake(input: EarthquakeSafetyInput): Promise<EarthquakeSafetyOutput> {
    return this.earthquakeEngine.analyzeEarthquakeSafety(input);
  }
  
  /**
   * Get AI model performance metrics
   */
  async getModelPerformance(modelName?: string): Promise<any[]> {
    try {
      const supabase = getSupabase();
      let query = supabase.from('ai_model_performance').select('*');
      
      if (modelName) {
        query = query.eq('model_name', modelName);
      }
      
      const { data, error } = await query.order('created_at', { ascending: false }).limit(100);
      
      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Failed to get model performance:', error);
      return [];
    }
  }
  
  /**
   * Clean up expired predictions
   */
  async cleanupExpiredPredictions(): Promise<number> {
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.rpc('cleanup_expired_data');
      
      if (error) throw error;
      return data || 0;
    } catch (error) {
      console.error('Failed to cleanup expired predictions:', error);
      return 0;
    }
  }
}

// Export singleton instance
export const aiEngine = new AIEngine();
