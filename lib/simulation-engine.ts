/**
 * Real-Time Disaster Progression Simulation Engine
 * 
 * Core simulation engine that models how disasters evolve over time,
 * automatically updates evacuation routes, and provides proactive alerts.
 */

import { getSupabase } from './supabase';
import { h3Grid } from './h3-grid';
import { routingEngine } from './routing-engine';
import { notificationEngine } from './notification-engine';
import { weatherService } from './weather-service';

// ===== TYPE DEFINITIONS =====

export interface SimulationState {
  id: string;
  scenarioId: string;
  startTime: Date;
  currentSimTime: Date;
  speedMultiplier: number;
  status: 'running' | 'paused' | 'completed' | 'stopped';
  disasterStates: DisasterState[];
  affectedTiles: string[];
  evacuationZones: EvacuationZone[];
  metrics: SimulationMetrics;
}

export interface DisasterState {
  disasterType: 'fire' | 'flood' | 'earthquake' | 'storm';
  affectedZone: GeoJSON.Polygon;
  intensityMap: Record<string, number>;
  affectedTiles: string[];
  casualtiesEstimate: number;
  buildingsAffected: number;
  timestamp: Date;
  confidence: number;
}

export interface EvacuationZone {
  id: string;
  priority: number; // 1-5, 5 being highest
  geometry: GeoJSON.Polygon;
  populationAtRisk: number;
  safeUntil: Date;
  recommendedRoutes: string[];
}

export interface SimulationMetrics {
  totalAreaAffected: number; // km²
  totalPopulationAtRisk: number;
  totalBuildingsAffected: number;
  evacuationProgress: number; // percentage
  routesRecalculated: number;
  notificationsSent: number;
  averageResponseTime: number; // seconds
}

export interface SimulationConfig {
  timeStepMinutes: number; // Simulation time per real-time second
  maxDurationHours: number;
  autoRecalculateRoutes: boolean;
  sendProactiveAlerts: boolean;
  updateIntervalMs: number; // Real-time update frequency
}

export interface SimulationUpdate {
  simulationId: string;
  timestamp: Date;
  simTime: Date;
  disasterStates: DisasterState[];
  affectedTiles: string[];
  routeUpdates: RouteUpdate[];
  notifications: NotificationUpdate[];
}

export interface RouteUpdate {
  routeId: string;
  status: 'safe' | 'at_risk' | 'blocked' | 'recalculated';
  safeUntil?: Date;
  alternativeRoute?: string;
  recalcTimeMs: number;
}

export interface NotificationUpdate {
  type: 'hazard_approaching' | 'route_unsafe' | 'evacuation_priority' | 'shelter_full';
  affectedUsers: string[];
  message: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
}

// ===== SIMULATION ENGINE =====

export class SimulationEngine {
  private activeSimulations: Map<string, SimulationState> = new Map();
  private updateCallbacks: Map<string, (update: SimulationUpdate) => void> = new Map();
  private globalCallbacks: ((update: SimulationUpdate) => void)[] = [];
  private config: SimulationConfig;
  private updateInterval: NodeJS.Timeout | null = null;

  constructor(config: Partial<SimulationConfig> = {}) {
    this.config = {
      timeStepMinutes: 5, // 5 minutes simulation time per real-time second
      maxDurationHours: 24,
      autoRecalculateRoutes: true,
      sendProactiveAlerts: true,
      updateIntervalMs: 1000, // Update every second
      ...config
    };
  }

  /**
   * Start a new disaster progression simulation
   */
  async startSimulation(
    scenarioId: string,
    speedMultiplier: number = 1.0,
    userId?: string
  ): Promise<string> {
    const simulationId = this.generateSimulationId();
    const startTime = new Date();

    try {
      // Load scenario data
      const scenario = await this.loadScenario(scenarioId);
      if (!scenario) {
        throw new Error(`Scenario ${scenarioId} not found`);
      }

      // Initialize simulation state
      const initialState: SimulationState = {
        id: simulationId,
        scenarioId,
        startTime,
        currentSimTime: startTime,
        speedMultiplier,
        status: 'running',
        disasterStates: scenario.initialDisasterStates || [],
        affectedTiles: [],
        evacuationZones: [],
        metrics: {
          totalAreaAffected: 0,
          totalPopulationAtRisk: 0,
          totalBuildingsAffected: 0,
          evacuationProgress: 0,
          routesRecalculated: 0,
          notificationsSent: 0,
          averageResponseTime: 0
        }
      };

      // Store in database
      await this.saveSimulationState(initialState);

      // Start simulation loop
      this.activeSimulations.set(simulationId, initialState);
      this.startUpdateLoop();

      console.log(`[Simulation] Started simulation ${simulationId} for scenario ${scenarioId}`);
      return simulationId;

    } catch (error) {
      console.error('[Simulation] Failed to start simulation:', error);
      throw error;
    }
  }

  /**
   * Pause an active simulation
   */
  pauseSimulation(simulationId: string): boolean {
    const simulation = this.activeSimulations.get(simulationId);
    if (!simulation) {
      return false;
    }

    simulation.status = 'paused';
    this.activeSimulations.set(simulationId, simulation);
    this.saveSimulationState(simulation);

    console.log(`[Simulation] Paused simulation ${simulationId}`);
    return true;
  }

  /**
   * Resume a paused simulation
   */
  resumeSimulation(simulationId: string): boolean {
    const simulation = this.activeSimulations.get(simulationId);
    if (!simulation || simulation.status !== 'paused') {
      return false;
    }

    simulation.status = 'running';
    this.activeSimulations.set(simulationId, simulation);
    this.saveSimulationState(simulation);

    console.log(`[Simulation] Resumed simulation ${simulationId}`);
    return true;
  }

  /**
   * Stop a simulation
   */
  stopSimulation(simulationId: string): boolean {
    const simulation = this.activeSimulations.get(simulationId);
    if (!simulation) {
      return false;
    }

    simulation.status = 'stopped';
    this.activeSimulations.set(simulationId, simulation);
    this.saveSimulationState(simulation);

    // Remove from active simulations
    this.activeSimulations.delete(simulationId);

    console.log(`[Simulation] Stopped simulation ${simulationId}`);
    return true;
  }

  /**
   * Get current simulation state
   */
  getSimulationState(simulationId: string): SimulationState | null {
    return this.activeSimulations.get(simulationId) || null;
  }

  /**
   * Get simulation state at specific timestamp
   */
  async getSimulationStateAtTime(
    simulationId: string,
    timestamp: Date
  ): Promise<SimulationState | null> {
    try {
      const supabase = getSupabase();
      const { data } = await supabase
        .from('disaster_progression_states')
        .select('*')
        .eq('simulation_id', simulationId)
        .eq('sim_timestamp', timestamp.toISOString())
        .single();

      if (!data) return null;

      // Reconstruct simulation state from historical data
      return this.reconstructSimulationState(data);
    } catch (error) {
      console.error('[Simulation] Failed to get state at time:', error);
      return null;
    }
  }

  /**
   * Subscribe to simulation updates
   */
  subscribeToUpdates(
    simulationId: string,
    callback: (update: SimulationUpdate) => void
  ): () => void {
    this.updateCallbacks.set(simulationId, callback);
    
    return () => {
      this.updateCallbacks.delete(simulationId);
    };
  }

  /**
   * Subscribe to all simulation updates
   */
  subscribeToAllUpdates(callback: (update: SimulationUpdate) => void): () => void {
    this.globalCallbacks.push(callback);
    
    return () => {
      const index = this.globalCallbacks.indexOf(callback);
      if (index > -1) {
        this.globalCallbacks.splice(index, 1);
      }
    };
  }

  /**
   * Start the simulation update loop
   */
  private startUpdateLoop(): void {
    if (this.updateInterval) return;

    this.updateInterval = setInterval(async () => {
      await this.processSimulationUpdates();
    }, this.config.updateIntervalMs);
  }

  /**
   * Process updates for all active simulations
   */
  private async processSimulationUpdates(): Promise<void> {
    const now = new Date();
    const updates: SimulationUpdate[] = [];

    for (const [simulationId, simulation] of this.activeSimulations) {
      if (simulation.status !== 'running') continue;

      try {
        // Advance simulation time
        const timeStepMs = this.config.timeStepMinutes * 60 * 1000 / this.config.updateIntervalMs;
        const newSimTime = new Date(simulation.currentSimTime.getTime() + timeStepMs);
        
        // Check if simulation should end
        const maxDuration = simulation.startTime.getTime() + (this.config.maxDurationHours * 60 * 60 * 1000);
        if (newSimTime.getTime() > maxDuration) {
          simulation.status = 'completed';
          this.activeSimulations.set(simulationId, simulation);
          continue;
        }

        // Update simulation time
        simulation.currentSimTime = newSimTime;

        // Process disaster progression
        const disasterUpdates = await this.processDisasterProgression(simulation);
        simulation.disasterStates = disasterUpdates;

        // Update affected tiles
        const affectedTiles = await this.calculateAffectedTiles(disasterUpdates);
        simulation.affectedTiles = affectedTiles;

        // Update evacuation zones
        const evacuationZones = await this.calculateEvacuationZones(disasterUpdates, affectedTiles);
        simulation.evacuationZones = evacuationZones;

        // Process route updates
        const routeUpdates: RouteUpdate[] = [];
        if (this.config.autoRecalculateRoutes) {
          const routeUpdateResults = await this.processRouteUpdates(simulation);
          routeUpdates.push(...routeUpdateResults);
        }

        // Process notifications
        const notifications: NotificationUpdate[] = [];
        if (this.config.sendProactiveAlerts) {
          const notificationResults = await this.processNotifications(simulation);
          notifications.push(...notificationResults);
        }

        // Update metrics
        this.updateSimulationMetrics(simulation);

        // Save updated state
        await this.saveSimulationState(simulation);
        this.activeSimulations.set(simulationId, simulation);

        // Create update object
        const update: SimulationUpdate = {
          simulationId,
          timestamp: now,
          simTime: newSimTime,
          disasterStates: disasterUpdates,
          affectedTiles,
          routeUpdates,
          notifications
        };

        updates.push(update);

        // Notify subscribers
        this.notifySubscribers(simulationId, update);

      } catch (error) {
        console.error(`[Simulation] Error processing simulation ${simulationId}:`, error);
      }
    }

    // Notify global subscribers
    for (const update of updates) {
      for (const callback of this.globalCallbacks) {
        try {
          callback(update);
        } catch (error) {
          console.error('[Simulation] Error in global callback:', error);
        }
      }
    }
  }

  /**
   * Process disaster progression for a simulation
   */
  private async processDisasterProgression(simulation: SimulationState): Promise<DisasterState[]> {
    const updatedStates: DisasterState[] = [];

    for (const disasterState of simulation.disasterStates) {
      let updatedState = { ...disasterState };

      switch (disasterState.disasterType) {
        case 'fire':
          updatedState = await this.processFireProgression(disasterState, simulation);
          break;
        case 'flood':
          updatedState = await this.processFloodProgression(disasterState, simulation);
          break;
        case 'earthquake':
          updatedState = await this.processEarthquakeProgression(disasterState, simulation);
          break;
        case 'storm':
          updatedState = await this.processStormProgression(disasterState, simulation);
          break;
      }

      updatedStates.push(updatedState);
    }

    return updatedStates;
  }

  /**
   * Process fire progression using Rothermel model
   */
  private async processFireProgression(
    currentState: DisasterState,
    simulation: SimulationState
  ): Promise<DisasterState> {
    // Get center coordinates of the affected zone for weather data
    const location = this.getPolygonCenter(currentState.affectedZone);
    
    // Get real weather conditions from OpenWeather API
    const weather = await this.getWeatherConditions(simulation.currentSimTime, location);
    
    // Calculate spread rate based on Rothermel model
    const spreadRate = this.calculateFireSpreadRate(
      weather.windSpeed,
      weather.windDirection,
      weather.humidity,
      weather.temperature,
      'forest' // Default fuel type
    );

    // Generate new affected zone
    const timeElapsed = simulation.currentSimTime.getTime() - simulation.startTime.getTime();
    const newZone = this.expandFireZone(currentState.affectedZone, spreadRate, timeElapsed);

    return {
      ...currentState,
      affectedZone: newZone,
      timestamp: simulation.currentSimTime,
      casualtiesEstimate: this.estimateFireCasualties(newZone),
      buildingsAffected: this.estimateFireBuildingDamage(newZone)
    };
  }

  /**
   * Process flood progression
   */
  private async processFloodProgression(
    currentState: DisasterState,
    simulation: SimulationState
  ): Promise<DisasterState> {
    // Get center coordinates of the affected zone for weather data
    const location = this.getPolygonCenter(currentState.affectedZone);
    
    // Get real weather conditions from OpenWeather API
    const weather = await this.getWeatherConditions(simulation.currentSimTime, location);
    
    // Calculate water accumulation
    const waterLevel = this.calculateWaterAccumulation(
      weather.precipitation,
      currentState.intensityMap,
      simulation.currentSimTime
    );

    // Expand flood boundary
    const newZone = this.expandFloodZone(currentState.affectedZone, waterLevel);

    return {
      ...currentState,
      affectedZone: newZone,
      intensityMap: { ...currentState.intensityMap, waterLevel },
      timestamp: simulation.currentSimTime,
      casualtiesEstimate: this.estimateFloodCasualties(newZone, waterLevel),
      buildingsAffected: this.estimateFloodBuildingDamage(newZone, waterLevel)
    };
  }

  /**
   * Process earthquake progression (aftershocks)
   */
  private async processEarthquakeProgression(
    currentState: DisasterState,
    simulation: SimulationState
  ): Promise<DisasterState> {
    const timeElapsed = simulation.currentSimTime.getTime() - simulation.startTime.getTime();
    
    // Predict aftershock sequence
    const aftershocks = this.predictAftershockSequence(
      currentState.intensityMap.magnitude || 7.0,
      timeElapsed
    );

    // Update building damage progression
    const damageProgression = this.calculateBuildingDamageProgression(
      currentState.intensityMap,
      aftershocks
    );

    return {
      ...currentState,
      intensityMap: { ...currentState.intensityMap, ...damageProgression },
      timestamp: simulation.currentSimTime,
      casualtiesEstimate: this.estimateEarthquakeCasualties(damageProgression),
      buildingsAffected: this.estimateEarthquakeBuildingDamage(damageProgression)
    };
  }

  /**
   * Process storm progression
   */
  private async processStormProgression(
    currentState: DisasterState,
    simulation: SimulationState
  ): Promise<DisasterState> {
    // Get center coordinates of the affected zone for weather data
    const location = this.getPolygonCenter(currentState.affectedZone);
    
    // Get real weather conditions from OpenWeather API
    const weather = await this.getWeatherConditions(simulation.currentSimTime, location);
    
    // Update storm intensity based on weather
    const newIntensity = this.calculateStormIntensity(
      weather.windSpeed,
      weather.precipitation,
      currentState.intensityMap
    );

    return {
      ...currentState,
      intensityMap: { ...currentState.intensityMap, ...newIntensity },
      timestamp: simulation.currentSimTime,
      casualtiesEstimate: this.estimateStormCasualties(newIntensity),
      buildingsAffected: this.estimateStormBuildingDamage(newIntensity)
    };
  }

  /**
   * Calculate affected tiles from disaster states
   */
  private async calculateAffectedTiles(disasterStates: DisasterState[]): Promise<string[]> {
    const affectedTiles = new Set<string>();

    for (const disasterState of disasterStates) {
      const tiles = await h3Grid.getTilesIntersectingPolygon(disasterState.affectedZone);
      tiles.forEach(tile => affectedTiles.add(tile));
    }

    return Array.from(affectedTiles);
  }

  /**
   * Calculate evacuation zones based on disaster progression
   */
  private async calculateEvacuationZones(
    disasterStates: DisasterState[],
    affectedTiles: string[]
  ): Promise<EvacuationZone[]> {
    const evacuationZones: EvacuationZone[] = [];

    for (const disasterState of disasterStates) {
      // Create buffer zones around affected areas
      const bufferZones = this.createEvacuationBufferZones(disasterState.affectedZone);
      
      for (const bufferZone of bufferZones) {
        const tiles = await h3Grid.getTilesIntersectingPolygon(bufferZone.geometry);
        const populationAtRisk = await this.calculatePopulationAtRisk(tiles);
        
        evacuationZones.push({
          id: this.generateZoneId(),
          priority: this.calculateEvacuationPriority(disasterState, bufferZone),
          geometry: bufferZone.geometry,
          populationAtRisk,
          safeUntil: this.calculateSafeUntil(disasterState, bufferZone),
          recommendedRoutes: await this.getRecommendedRoutes(bufferZone.geometry)
        });
      }
    }

    return evacuationZones;
  }

  /**
   * Process route updates for affected areas
   */
  private async processRouteUpdates(simulation: SimulationState): Promise<RouteUpdate[]> {
    const routeUpdates: RouteUpdate[] = [];

    // Check if any active routes are affected by disaster progression
    for (const disasterState of simulation.disasterStates) {
      const affectedRoutes = await this.identifyAffectedRoutes(disasterState);
      
      for (const routeId of affectedRoutes) {
        const startTime = Date.now();
        
        // Recalculate route
        const newRoute = await this.recalculateAffectedRoute(routeId, disasterState);
        const recalcTime = Date.now() - startTime;

        routeUpdates.push({
          routeId,
          status: newRoute ? 'recalculated' : 'blocked',
          safeUntil: this.calculateRouteSafeUntil(routeId, disasterState),
          alternativeRoute: newRoute || undefined,
          recalcTimeMs: recalcTime
        });

        simulation.metrics.routesRecalculated++;
      }
    }

    return routeUpdates;
  }

  /**
   * Process notifications for affected users
   */
  private async processNotifications(simulation: SimulationState): Promise<NotificationUpdate[]> {
    const notifications: NotificationUpdate[] = [];

    // Get users in affected tiles
    const affectedUsers = await this.getUsersInAffectedTiles(simulation.affectedTiles);

    for (const user of affectedUsers) {
      // Check if user needs evacuation alert
      if (this.shouldSendEvacuationAlert(user, simulation)) {
        notifications.push({
          type: 'hazard_approaching',
          affectedUsers: [user.id],
          message: `Disaster approaching your area. Evacuation recommended.`,
          priority: 'high'
        });
      }

      // Check if user's route is unsafe
      if (this.isUserRouteUnsafe(user, simulation)) {
        notifications.push({
          type: 'route_unsafe',
          affectedUsers: [user.id],
          message: `Your current route will be unsafe in 15 minutes. Alternative route provided.`,
          priority: 'critical'
        });
      }
    }

    simulation.metrics.notificationsSent += notifications.length;
    return notifications;
  }

  /**
   * Update simulation metrics
   */
  private updateSimulationMetrics(simulation: SimulationState): void {
    let totalArea = 0;
    let totalPopulation = 0;
    let totalBuildings = 0;

    for (const disasterState of simulation.disasterStates) {
      totalArea += this.calculatePolygonArea(disasterState.affectedZone);
      totalPopulation += disasterState.casualtiesEstimate;
      totalBuildings += disasterState.buildingsAffected;
    }

    simulation.metrics.totalAreaAffected = totalArea;
    simulation.metrics.totalPopulationAtRisk = totalPopulation;
    simulation.metrics.totalBuildingsAffected = totalBuildings;
  }

  /**
   * Notify subscribers of simulation updates
   */
  private notifySubscribers(simulationId: string, update: SimulationUpdate): void {
    const callback = this.updateCallbacks.get(simulationId);
    if (callback) {
      try {
        callback(update);
      } catch (error) {
        console.error('[Simulation] Error in simulation callback:', error);
      }
    }
  }

  // ===== HELPER METHODS =====

  private generateSimulationId(): string {
    return `sim_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private generateZoneId(): string {
    return `zone_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private async loadScenario(scenarioId: string): Promise<any> {
    const supabase = getSupabase();
    const { data } = await supabase
      .from('hazard_scenarios')
      .select('*')
      .eq('id', scenarioId)
      .single();
    
    return data;
  }

  private async saveSimulationState(simulation: SimulationState): Promise<void> {
    const supabase = getSupabase();
    
    // Save simulation session
    await supabase.from('simulation_sessions').upsert({
      id: simulation.id,
      scenario_id: simulation.scenarioId,
      start_time: simulation.startTime.toISOString(),
      current_sim_time: simulation.currentSimTime.toISOString(),
      speed_multiplier: simulation.speedMultiplier,
      status: simulation.status
    });

    // Save disaster progression states
    for (const disasterState of simulation.disasterStates) {
      await supabase.from('disaster_progression_states').insert({
        simulation_id: simulation.id,
        sim_timestamp: disasterState.timestamp.toISOString(),
        disaster_type: disasterState.disasterType,
        affected_zone: `SRID=4326;${JSON.stringify(disasterState.affectedZone)}`,
        intensity_map: disasterState.intensityMap,
        affected_tiles: disasterState.affectedTiles,
        casualties_estimate: disasterState.casualtiesEstimate,
        buildings_affected: disasterState.buildingsAffected
      });
    }
  }

  private reconstructSimulationState(data: any): SimulationState {
    // Implementation for reconstructing state from historical data
    return data as SimulationState;
  }

  // ===== DISASTER-SPECIFIC CALCULATIONS =====

  private calculateFireSpreadRate(
    windSpeed: number,
    windDirection: number,
    humidity: number,
    temperature: number,
    fuelType: string
  ): number {
    // Simplified Rothermel model implementation
    const baseRate = 0.5; // m/min
    const windFactor = Math.pow(1 + windSpeed / 10, 1.5);
    const humidityFactor = Math.max(0.1, 1 - humidity / 100);
    const tempFactor = Math.max(0.5, temperature / 30);
    
    return baseRate * windFactor * humidityFactor * tempFactor;
  }

  private expandFireZone(
    currentZone: GeoJSON.Polygon,
    spreadRate: number,
    timeElapsed: number
  ): GeoJSON.Polygon {
    // Implementation for fire zone expansion
    return currentZone; // Simplified for now
  }

  private calculateWaterAccumulation(
    precipitation: number,
    currentIntensity: Record<string, number>,
    timestamp: Date
  ): number {
    // Implementation for water accumulation calculation
    return precipitation * 0.1; // Simplified
  }

  private expandFloodZone(
    currentZone: GeoJSON.Polygon,
    waterLevel: number
  ): GeoJSON.Polygon {
    // Implementation for flood zone expansion
    return currentZone; // Simplified for now
  }

  private predictAftershockSequence(
    mainshockMagnitude: number,
    timeElapsed: number
  ): any[] {
    // Implementation for aftershock prediction
    return []; // Simplified for now
  }

  private calculateBuildingDamageProgression(
    currentIntensity: Record<string, number>,
    aftershocks: any[]
  ): Record<string, number> {
    // Implementation for building damage progression
    return currentIntensity; // Simplified for now
  }

  private calculateStormIntensity(
    windSpeed: number,
    precipitation: number,
    currentIntensity: Record<string, number>
  ): Record<string, number> {
    // Implementation for storm intensity calculation
    return { ...currentIntensity, windSpeed, precipitation };
  }

  // ===== ESTIMATION METHODS =====

  private estimateFireCasualties(zone: GeoJSON.Polygon): number {
    // Implementation for fire casualty estimation
    return 0; // Simplified
  }

  private estimateFireBuildingDamage(zone: GeoJSON.Polygon): number {
    // Implementation for fire building damage estimation
    return 0; // Simplified
  }

  private estimateFloodCasualties(zone: GeoJSON.Polygon, waterLevel: number): number {
    // Implementation for flood casualty estimation
    return 0; // Simplified
  }

  private estimateFloodBuildingDamage(zone: GeoJSON.Polygon, waterLevel: number): number {
    // Implementation for flood building damage estimation
    return 0; // Simplified
  }

  private estimateEarthquakeCasualties(damageProgression: Record<string, number>): number {
    // Implementation for earthquake casualty estimation
    return 0; // Simplified
  }

  private estimateEarthquakeBuildingDamage(damageProgression: Record<string, number>): number {
    // Implementation for earthquake building damage estimation
    return 0; // Simplified
  }

  private estimateStormCasualties(intensity: Record<string, number>): number {
    // Implementation for storm casualty estimation
    return 0; // Simplified
  }

  private estimateStormBuildingDamage(intensity: Record<string, number>): number {
    // Implementation for storm building damage estimation
    return 0; // Simplified
  }

  // ===== UTILITY METHODS =====

  private async getWeatherConditions(timestamp: Date, location?: [number, number]): Promise<any> {
    // If no location provided, return default values
    if (!location) {
      console.warn('[SimulationEngine] No location provided for weather conditions, using defaults');
      return {
        windSpeed: 10,
        windDirection: 45,
        humidity: 60,
        temperature: 25,
        precipitation: 0
      };
    }

    try {
      // Fetch real weather data from OpenWeather API
      const weatherData = await weatherService.getCurrentWeather(location[1], location[0]);
      
      return {
        windSpeed: weatherData.wind_speed || 10,
        windDirection: weatherData.wind_direction || 45,
        humidity: weatherData.humidity || 60,
        temperature: weatherData.temperature || 25,
        precipitation: weatherData.precipitation || 0
      };
    } catch (error) {
      console.error('[SimulationEngine] Failed to fetch weather data:', error);
      // Fallback to default values
      return {
        windSpeed: 10,
        windDirection: 45,
        humidity: 60,
        temperature: 25,
        precipitation: 0
      };
    }
  }

  private createEvacuationBufferZones(affectedZone: GeoJSON.Polygon): any[] {
    // Implementation for creating evacuation buffer zones
    return [];
  }

  /**
   * Extract center coordinates from a GeoJSON polygon
   */
  private getPolygonCenter(polygon: GeoJSON.Polygon): [number, number] {
    if (!polygon.coordinates || polygon.coordinates.length === 0) {
      return [0, 0]; // Default fallback
    }

    const coordinates = polygon.coordinates[0]; // Get the first ring
    let totalLng = 0;
    let totalLat = 0;
    let count = 0;

    for (const coord of coordinates) {
      totalLng += coord[0];
      totalLat += coord[1];
      count++;
    }

    return [totalLng / count, totalLat / count];
  }

  private calculatePopulationAtRisk(tiles: string[]): number {
    // Implementation for calculating population at risk
    return 0;
  }

  private calculateEvacuationPriority(
    disasterState: DisasterState,
    bufferZone: any
  ): number {
    // Implementation for calculating evacuation priority
    return 1;
  }

  private calculateSafeUntil(
    disasterState: DisasterState,
    bufferZone: any
  ): Date {
    // Implementation for calculating safe until time
    return new Date(Date.now() + 30 * 60 * 1000); // 30 minutes from now
  }

  private async getRecommendedRoutes(geometry: GeoJSON.Polygon): Promise<string[]> {
    // Implementation for getting recommended routes
    return [];
  }

  private async identifyAffectedRoutes(disasterState: DisasterState): Promise<string[]> {
    // Implementation for identifying affected routes
    return [];
  }

  private async recalculateAffectedRoute(
    routeId: string,
    disasterState: DisasterState
  ): Promise<string | null> {
    // Implementation for recalculating affected route
    return null;
  }

  private calculateRouteSafeUntil(
    routeId: string,
    disasterState: DisasterState
  ): Date {
    // Implementation for calculating route safe until time
    return new Date(Date.now() + 15 * 60 * 1000); // 15 minutes from now
  }

  private async getUsersInAffectedTiles(affectedTiles: string[]): Promise<any[]> {
    // Implementation for getting users in affected tiles
    return [];
  }

  private shouldSendEvacuationAlert(user: any, simulation: SimulationState): boolean {
    // Implementation for determining if evacuation alert should be sent
    return false;
  }

  private isUserRouteUnsafe(user: any, simulation: SimulationState): boolean {
    // Implementation for determining if user route is unsafe
    return false;
  }

  private calculatePolygonArea(polygon: GeoJSON.Polygon): number {
    // Implementation for calculating polygon area
    return 0;
  }
}

// Export singleton instance
export const simulationEngine = new SimulationEngine();
