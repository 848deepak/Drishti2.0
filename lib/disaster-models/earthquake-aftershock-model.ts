/**
 * Earthquake Aftershock Sequence Model
 * 
 * Implements earthquake aftershock sequence modeling with building damage progression,
 * collapse risk assessment, and evacuation zone identification.
 */

import { h3Grid } from '../h3-grid';

// ===== TYPE DEFINITIONS =====

export interface EarthquakeAftershockInput {
  mainshockMagnitude: number;  // Richter scale
  mainshockLocation: [number, number]; // [lng, lat]
  timeElapsed: number;          // minutes since mainshock
  buildingDensity: number;     // buildings per km²
  buildingAge: number;         // average building age in years
  infrastructureQuality: 'poor' | 'fair' | 'good' | 'excellent';
  soilType: 'rock' | 'soil' | 'sand' | 'clay';
  currentDamageZone: GeoJSON.Polygon;
}

export interface EarthquakeAftershockOutput {
  aftershockSequence: AftershockEvent[];
  damageProgression: DamageProgression;
  collapseRiskZones: CollapseRiskZone[];
  evacuationZones: EvacuationZone[];
  confidence: number;
}

export interface AftershockEvent {
  id: string;
  magnitude: number;
  location: [number, number];
  timestamp: Date;
  intensity: number;           // Modified Mercalli Intensity
  probability: number;          // 0-1
  affectedRadius: number;      // meters
}

export interface DamageProgression {
  totalBuildings: number;
  damagedBuildings: number;
  collapsedBuildings: number;
  damageLevels: {
    minor: number;
    moderate: number;
    severe: number;
    collapse: number;
  };
  affectedTiles: string[];
}

export interface CollapseRiskZone {
  id: string;
  geometry: GeoJSON.Polygon;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  buildingsAtRisk: number;
  collapseProbability: number;
  safeUntil: Date;
}

export interface EvacuationZone {
  id: string;
  priority: number;             // 1-5
  geometry: GeoJSON.Polygon;
  safeUntil: Date;
  populationAtRisk: number;
  recommendedRoutes: string[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

export interface BuildingDamage {
  buildingId: string;
  damageLevel: 'none' | 'minor' | 'moderate' | 'severe' | 'collapse';
  collapseProbability: number;
  repairCost: number;
  evacuationRequired: boolean;
}

// ===== EARTHQUAKE AFTERSHOCK MODEL =====

export class EarthquakeAftershockModel {
  private buildingDatabase: Map<string, BuildingDamage> = new Map();
  
  constructor() {
    this.initializeBuildingDatabase();
  }

  /**
   * Predict aftershock sequence based on mainshock characteristics
   */
  predictAftershockSequence(input: EarthquakeAftershockInput): EarthquakeAftershockOutput {
    // Generate aftershock sequence
    const aftershockSequence = this.generateAftershockSequence(input);
    
    // Calculate damage progression
    const damageProgression = this.calculateDamageProgression(input, aftershockSequence);
    
    // Identify collapse risk zones
    const collapseRiskZones = this.identifyCollapseRiskZones(input, damageProgression);
    
    // Identify evacuation zones
    const evacuationZones = this.identifyEvacuationZones(input, damageProgression, collapseRiskZones);
    
    // Calculate confidence
    const confidence = this.calculateConfidence(input);
    
    return {
      aftershockSequence,
      damageProgression,
      collapseRiskZones,
      evacuationZones,
      confidence
    };
  }

  /**
   * Generate aftershock sequence using Omori's law
   */
  private generateAftershockSequence(input: EarthquakeAftershockInput): AftershockEvent[] {
    const aftershocks: AftershockEvent[] = [];
    const { mainshockMagnitude, timeElapsed } = input;
    
    // Omori's law parameters
    const p = 1.0; // Omori exponent
    const c = 0.05; // Time constant (days)
    const k = Math.pow(10, mainshockMagnitude - 4); // Productivity parameter
    
    // Calculate expected number of aftershocks
    const timeDays = timeElapsed / (24 * 60);
    const expectedAftershocks = k / Math.pow(timeDays + c, p);
    
    // Generate aftershocks based on Poisson distribution
    const numAftershocks = this.poissonRandom(expectedAftershocks);
    
    for (let i = 0; i < numAftershocks; i++) {
      const aftershock = this.generateAftershock(input, i);
      if (aftershock) {
        aftershocks.push(aftershock);
      }
    }
    
    return aftershocks;
  }

  /**
   * Generate individual aftershock
   */
  private generateAftershock(
    input: EarthquakeAftershockInput,
    index: number
  ): AftershockEvent | null {
    const { mainshockMagnitude, mainshockLocation, timeElapsed } = input;
    
    // Aftershock magnitude (Bath's law: M_aftershock = M_mainshock - 1.2)
    const magnitude = mainshockMagnitude - 1.2 - (index * 0.3);
    
    if (magnitude < 3.0) return null; // Ignore small aftershocks
    
    // Aftershock location (within rupture zone)
    const ruptureRadius = this.calculateRuptureRadius(mainshockMagnitude);
    const location = this.generateAftershockLocation(mainshockLocation, ruptureRadius);
    
    // Aftershock intensity
    const intensity = this.calculateIntensity(magnitude, location, input);
    
    // Aftershock probability
    const probability = this.calculateAftershockProbability(magnitude, timeElapsed);
    
    // Affected radius
    const affectedRadius = this.calculateAffectedRadius(magnitude);
    
    return {
      id: this.generateAftershockId(),
      magnitude,
      location,
      timestamp: new Date(Date.now() + (index * 5 * 60 * 1000)), // 5 minutes apart
      intensity,
      probability,
      affectedRadius
    };
  }

  /**
   * Calculate damage progression based on aftershocks
   */
  private calculateDamageProgression(
    input: EarthquakeAftershockInput,
    aftershocks: AftershockEvent[]
  ): DamageProgression {
    const { buildingDensity, buildingAge, infrastructureQuality } = input;
    
    // Calculate total buildings in affected area
    const affectedArea = this.calculatePolygonArea(input.currentDamageZone);
    const totalBuildings = Math.round(affectedArea * buildingDensity / 1000000); // Convert to km²
    
    // Initialize damage levels
    let damagedBuildings = 0;
    let collapsedBuildings = 0;
    const damageLevels = {
      minor: 0,
      moderate: 0,
      severe: 0,
      collapse: 0
    };
    
    // Process each aftershock
    for (const aftershock of aftershocks) {
      const aftershockDamage = this.calculateAftershockDamage(
        aftershock,
        input,
        totalBuildings
      );
      
      damagedBuildings += aftershockDamage.damaged;
      collapsedBuildings += aftershockDamage.collapsed;
      
      damageLevels.minor += aftershockDamage.minor;
      damageLevels.moderate += aftershockDamage.moderate;
      damageLevels.severe += aftershockDamage.severe;
      damageLevels.collapse += aftershockDamage.collapsed;
    }
    
    // Get affected tiles
    const affectedTiles = this.getAffectedTiles(input.currentDamageZone);
    
    return {
      totalBuildings,
      damagedBuildings,
      collapsedBuildings,
      damageLevels,
      affectedTiles
    };
  }

  /**
   * Identify collapse risk zones
   */
  private identifyCollapseRiskZones(
    input: EarthquakeAftershockInput,
    damageProgression: DamageProgression
  ): CollapseRiskZone[] {
    const collapseRiskZones: CollapseRiskZone[] = [];
    
    // Identify high-risk areas based on damage progression
    const highRiskTiles = this.identifyHighRiskTiles(damageProgression.affectedTiles);
    
    for (const tile of highRiskTiles) {
      const riskZone = this.createCollapseRiskZone(tile, damageProgression);
      if (riskZone) {
        collapseRiskZones.push(riskZone);
      }
    }
    
    return collapseRiskZones;
  }

  /**
   * Identify evacuation zones
   */
  private identifyEvacuationZones(
    input: EarthquakeAftershockInput,
    damageProgression: DamageProgression,
    collapseRiskZones: CollapseRiskZone[]
  ): EvacuationZone[] {
    const evacuationZones: EvacuationZone[] = [];
    
    // Create evacuation zones around high-risk areas
    for (const riskZone of collapseRiskZones) {
      const evacuationZone = this.createEvacuationZone(riskZone, damageProgression);
      if (evacuationZone) {
        evacuationZones.push(evacuationZone);
      }
    }
    
    // Create general evacuation zones for heavily damaged areas
    const generalEvacuationZones = this.createGeneralEvacuationZones(
      damageProgression.affectedTiles,
      damageProgression
    );
    
    evacuationZones.push(...generalEvacuationZones);
    
    return evacuationZones;
  }

  /**
   * Calculate rupture radius based on magnitude
   */
  private calculateRuptureRadius(magnitude: number): number {
    // Wells and Coppersmith relationship
    return Math.pow(10, (magnitude - 4.0) / 2.0) * 1000; // Convert to meters
  }

  /**
   * Generate aftershock location within rupture zone
   */
  private generateAftershockLocation(
    mainshockLocation: [number, number],
    ruptureRadius: number
  ): [number, number] {
    const [mainshockLng, mainshockLat] = mainshockLocation;
    
    // Generate random location within rupture zone
    const angle = Math.random() * 2 * Math.PI;
    const distance = Math.random() * ruptureRadius;
    
    const lng = mainshockLng + (distance * Math.cos(angle)) / 111000; // Convert to degrees
    const lat = mainshockLat + (distance * Math.sin(angle)) / 111000;
    
    return [lng, lat];
  }

  /**
   * Calculate Modified Mercalli Intensity
   */
  private calculateIntensity(
    magnitude: number,
    location: [number, number],
    input: EarthquakeAftershockInput
  ): number {
    // Distance from mainshock
    const distance = this.calculateDistance(
      input.mainshockLocation[0],
      input.mainshockLocation[1],
      location[0],
      location[1]
    );
    
    // Intensity based on magnitude and distance
    const baseIntensity = magnitude * 1.5;
    const distanceAttenuation = Math.log10(distance / 1000) * 2;
    const intensity = baseIntensity - distanceAttenuation;
    
    // Adjust for soil type
    const soilFactor = this.getSoilAmplificationFactor(input.soilType);
    
    return Math.max(1, Math.min(12, intensity * soilFactor));
  }

  /**
   * Calculate aftershock probability
   */
  private calculateAftershockProbability(magnitude: number, timeElapsed: number): number {
    // Probability decreases with time and magnitude
    const timeFactor = Math.exp(-timeElapsed / (24 * 60)); // Decay over days
    const magnitudeFactor = Math.pow(10, magnitude - 6); // Higher magnitude = higher probability
    
    return Math.min(0.9, timeFactor * magnitudeFactor);
  }

  /**
   * Calculate affected radius
   */
  private calculateAffectedRadius(magnitude: number): number {
    // Radius where significant damage occurs
    return Math.pow(10, (magnitude - 4.0) / 1.5) * 1000; // meters
  }

  /**
   * Calculate aftershock damage
   */
  private calculateAftershockDamage(
    aftershock: AftershockEvent,
    input: EarthquakeAftershockInput,
    totalBuildings: number
  ): {
    damaged: number;
    collapsed: number;
    minor: number;
    moderate: number;
    severe: number;
  } {
    const { buildingAge, infrastructureQuality } = input;
    
    // Damage probability based on intensity
    const damageProbability = this.calculateDamageProbability(
      aftershock.intensity,
      buildingAge,
      infrastructureQuality
    );
    
    // Calculate number of affected buildings
    const affectedBuildings = Math.round(totalBuildings * damageProbability);
    
    // Distribute damage levels
    const minor = Math.round(affectedBuildings * 0.6);
    const moderate = Math.round(affectedBuildings * 0.25);
    const severe = Math.round(affectedBuildings * 0.1);
    const collapsed = Math.round(affectedBuildings * 0.05);
    
    return {
      damaged: affectedBuildings,
      collapsed,
      minor,
      moderate,
      severe
    };
  }

  /**
   * Calculate damage probability
   */
  private calculateDamageProbability(
    intensity: number,
    buildingAge: number,
    infrastructureQuality: string
  ): number {
    // Base probability from intensity
    let probability = Math.min(0.8, (intensity - 5) / 10);
    
    // Adjust for building age
    const ageFactor = Math.min(1.5, 1 + (buildingAge / 50));
    probability *= ageFactor;
    
    // Adjust for infrastructure quality
    const qualityFactors: Record<string, number> = {
      'excellent': 0.5,
      'good': 0.7,
      'fair': 1.0,
      'poor': 1.3
    };
    probability *= qualityFactors[infrastructureQuality];
    
    return Math.max(0.01, Math.min(0.8, probability));
  }

  /**
   * Get soil amplification factor
   */
  private getSoilAmplificationFactor(soilType: string): number {
    const factors = {
      'rock': 0.8,
      'soil': 1.2,
      'sand': 1.5,
      'clay': 1.8
    };
    return factors[soilType as keyof typeof factors] || 1.0;
  }

  /**
   * Identify high-risk tiles
   */
  private identifyHighRiskTiles(affectedTiles: string[]): string[] {
    // Simplified high-risk identification
    // In a real implementation, this would analyze building damage patterns
    return affectedTiles.slice(0, Math.ceil(affectedTiles.length * 0.3));
  }

  /**
   * Create collapse risk zone
   */
  private createCollapseRiskZone(
    tile: string,
    damageProgression: DamageProgression
  ): CollapseRiskZone | null {
    const center = h3Grid.getCellCenter(tile);
    const radius = 0.005; // ~500m radius
    
    // Create circular risk zone
    const geometry = this.createCirclePolygon(center.lat, center.lng, radius);
    
    // Calculate risk level
    const riskLevel = this.calculateRiskLevel(damageProgression);
    
    // Calculate collapse probability
    const collapseProbability = this.calculateCollapseProbability(damageProgression);
    
    // Estimate buildings at risk
    const buildingsAtRisk = Math.round(damageProgression.damagedBuildings * 0.1);
    
    return {
      id: this.generateRiskZoneId(),
      geometry,
      riskLevel,
      buildingsAtRisk,
      collapseProbability,
      safeUntil: new Date(Date.now() + 30 * 60 * 1000) // 30 minutes
    };
  }

  /**
   * Create evacuation zone
   */
  private createEvacuationZone(
    riskZone: CollapseRiskZone,
    damageProgression: DamageProgression
  ): EvacuationZone | null {
    // Create buffer zone around risk zone
    const bufferRadius = 0.01; // ~1km buffer
    const center = this.getPolygonCenter(riskZone.geometry);
    const evacuationGeometry = this.createCirclePolygon(center.lat, center.lng, bufferRadius);
    
    // Calculate priority based on risk level
    const priority = this.calculateEvacuationPriority(riskZone.riskLevel);
    
    // Estimate population at risk
    const populationAtRisk = Math.round(damageProgression.totalBuildings * 0.1);
    
    return {
      id: this.generateEvacuationZoneId(),
      priority,
      geometry: evacuationGeometry,
      safeUntil: riskZone.safeUntil,
      populationAtRisk,
      recommendedRoutes: [],
      riskLevel: riskZone.riskLevel
    };
  }

  /**
   * Create general evacuation zones
   */
  private createGeneralEvacuationZones(
    affectedTiles: string[],
    damageProgression: DamageProgression
  ): EvacuationZone[] {
    const evacuationZones: EvacuationZone[] = [];
    
    // Create evacuation zones for heavily damaged areas
    if (damageProgression.damagedBuildings > 100) {
      const centerTile = affectedTiles[Math.floor(affectedTiles.length / 2)];
      const center = h3Grid.getCellCenter(centerTile);
      
      const evacuationZone: EvacuationZone = {
        id: this.generateEvacuationZoneId(),
        priority: 3,
        geometry: this.createCirclePolygon(center.lat, center.lng, 0.02),
        safeUntil: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
        populationAtRisk: Math.round(damageProgression.totalBuildings * 0.2),
        recommendedRoutes: [],
        riskLevel: 'medium'
      };
      
      evacuationZones.push(evacuationZone);
    }
    
    return evacuationZones;
  }

  /**
   * Calculate risk level
   */
  private calculateRiskLevel(damageProgression: DamageProgression): 'low' | 'medium' | 'high' | 'critical' {
    const damageRatio = damageProgression.damagedBuildings / damageProgression.totalBuildings;
    
    if (damageRatio > 0.5) return 'critical';
    if (damageRatio > 0.3) return 'high';
    if (damageRatio > 0.1) return 'medium';
    return 'low';
  }

  /**
   * Calculate collapse probability
   */
  private calculateCollapseProbability(damageProgression: DamageProgression): number {
    const collapseRatio = damageProgression.collapsedBuildings / damageProgression.totalBuildings;
    return Math.min(0.9, collapseRatio * 2);
  }

  /**
   * Calculate evacuation priority
   */
  private calculateEvacuationPriority(riskLevel: string): number {
    const priorities = {
      'critical': 5,
      'high': 4,
      'medium': 3,
      'low': 2
    };
    return priorities[riskLevel as keyof typeof priorities] || 1;
  }

  /**
   * Create circle polygon
   */
  private createCirclePolygon(lat: number, lng: number, radius: number): GeoJSON.Polygon {
    const points: [number, number][] = [];
    const numPoints = 16;
    
    for (let i = 0; i < numPoints; i++) {
      const angle = (i * 2 * Math.PI) / numPoints;
      const pointLng = lng + radius * Math.cos(angle);
      const pointLat = lat + radius * Math.sin(angle);
      points.push([pointLng, pointLat]);
    }
    
    return {
      type: 'Polygon',
      coordinates: [points]
    };
  }

  /**
   * Get polygon center
   */
  private getPolygonCenter(polygon: GeoJSON.Polygon): { lat: number; lng: number } {
    const coordinates = polygon.coordinates[0];
    const sumLat = coordinates.reduce((sum, coord) => sum + coord[1], 0);
    const sumLng = coordinates.reduce((sum, coord) => sum + coord[0], 0);
    
    return {
      lat: sumLat / coordinates.length,
      lng: sumLng / coordinates.length
    };
  }

  /**
   * Get affected tiles
   */
  private getAffectedTiles(damageZone: GeoJSON.Polygon): string[] {
    return h3Grid.getTilesIntersectingPolygon(damageZone);
  }

  /**
   * Calculate polygon area
   */
  private calculatePolygonArea(polygon: GeoJSON.Polygon): number {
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
   * Generate Poisson random number
   */
  private poissonRandom(lambda: number): number {
    let k = 0;
    let p = 1;
    const L = Math.exp(-lambda);
    
    do {
      k++;
      p *= Math.random();
    } while (p > L);
    
    return k - 1;
  }

  /**
   * Calculate confidence
   */
  private calculateConfidence(input: EarthquakeAftershockInput): number {
    let confidence = 0.5; // Base confidence
    
    // Magnitude data quality
    if (input.mainshockMagnitude > 0) confidence += 0.2;
    
    // Building data quality
    if (input.buildingDensity > 0) confidence += 0.1;
    if (input.buildingAge > 0) confidence += 0.1;
    
    // Infrastructure data quality
    if (input.infrastructureQuality) confidence += 0.1;
    
    return Math.min(0.95, confidence);
  }

  /**
   * Generate unique IDs
   */
  private generateAftershockId(): string {
    return `aftershock_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private generateRiskZoneId(): string {
    return `risk_zone_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private generateEvacuationZoneId(): string {
    return `evac_zone_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Initialize building database
   */
  private initializeBuildingDatabase(): void {
    // Initialize with empty building database
    // In a real implementation, this would load from a database
  }
}

// Export singleton instance
export const earthquakeAftershockModel = new EarthquakeAftershockModel();
