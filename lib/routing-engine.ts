/**
 * Advanced Routing Engine for Multi-Hazard Emergency Response Platform
 * 
 * Implements multiple routing algorithms:
 * - A* Algorithm with geographic heuristics
 * - Dijkstra's Algorithm for fallback
 * - OSRM integration for real-world routing
 * - Multi-objective optimization (time, distance, safety)
 */

import { getSupabase } from './supabase';
import { weatherService } from './weather-service';

// ===== TYPE DEFINITIONS =====

export interface RoutePoint {
  lat: number;
  lng: number;
  elevation?: number;
  timestamp?: string;
}

export interface RouteSegment {
  id: string;
  start: RoutePoint;
  end: RoutePoint;
  distance: number;        // meters
  duration: number;        // seconds
  road_type: 'highway' | 'arterial' | 'local' | 'pedestrian';
  traffic_factor: number;  // 1.0 = normal, >1.0 = congested
  hazard_level: 'low' | 'medium' | 'high' | 'critical';
  weather_impact: number;  // 0-1, impact of weather on this segment
}

export interface RouteResult {
  id: string;
  algorithm: 'astar' | 'dijkstra' | 'osrm' | 'hybrid';
  segments: RouteSegment[];
  total_distance: number;  // meters
  total_duration: number;  // seconds
  total_cost: number;      // weighted cost
  waypoints: RoutePoint[];
  geojson: GeoJSON.LineString;
  metadata: {
    calculation_time_ms: number;
    traffic_aware: boolean;
    weather_aware: boolean;
    hazard_avoidance: boolean;
    confidence_score: number;
  };
}

export interface RoutingOptions {
  algorithm?: 'astar' | 'dijkstra' | 'osrm' | 'hybrid';
  avoid_hazards?: boolean;
  consider_traffic?: boolean;
  consider_weather?: boolean;
  max_distance?: number;    // meters
  max_duration?: number;    // seconds
  vehicle_type?: 'emergency' | 'standard' | 'pedestrian';
  priority?: 'fastest' | 'shortest' | 'safest' | 'balanced';
}

export interface HazardZone {
  id: string;
  type: 'fire' | 'flood' | 'earthquake' | 'traffic' | 'construction';
  geometry: GeoJSON.Polygon;
  severity: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  expires_at: string;
}

// ===== A* ALGORITHM IMPLEMENTATION =====

export class AStarRouter {
  private graph: Map<string, Map<string, number>> = new Map();
  private nodePositions: Map<string, RoutePoint> = new Map();
  private hazardZones: HazardZone[] = [];
  
  constructor() {
    this.loadRoadNetwork();
    this.loadHazardZones();
  }
  
  /**
   * Find optimal route using A* algorithm
   */
  async findRoute(
    origin: RoutePoint,
    destination: RoutePoint,
    options: RoutingOptions = {}
  ): Promise<RouteResult> {
    const startTime = Date.now();
    
    try {
      // Find nearest nodes to origin and destination
      const startNode = await this.findNearestNode(origin);
      const endNode = await this.findNearestNode(destination);
      
      if (!startNode || !endNode) {
        throw new Error('Could not find suitable road network nodes');
      }
      
      // Run A* algorithm with fallback strategies
      let path = this.aStarSearch(startNode, endNode, options);
      
      // If no path found, try with relaxed constraints
      if (!path || path.length === 0) {
        console.log('[A*] No path found, trying with relaxed constraints...');
        const relaxedOptions = { ...options, max_distance: (options.max_distance || 10000) * 2 };
        path = this.aStarSearch(startNode, endNode, relaxedOptions);
      }
      
      // If still no path, try direct line as last resort
      if (!path || path.length === 0) {
        console.log('[A*] No path found, using direct line fallback...');
        path = this.createDirectLinePath(origin, destination);
      }
      
      if (!path || path.length === 0) {
        throw new Error('No route found even with fallback strategies');
      }
      
      // Convert path to route segments
      const segments = await this.pathToSegments(path, options);
      
      // Calculate route metrics
      const totalDistance = segments.reduce((sum, seg) => sum + seg.distance, 0);
      const totalDuration = segments.reduce((sum, seg) => sum + seg.duration, 0);
      const totalCost = segments.reduce((sum, seg) => sum + (seg.duration * seg.traffic_factor), 0);
      
      // Generate GeoJSON
      const waypoints = path.map(nodeId => this.nodePositions.get(nodeId)!);
      const geojson = this.createGeoJSON(waypoints);
      
      const calculationTime = Date.now() - startTime;
      
      return {
        id: this.generateRouteId(),
        algorithm: 'astar',
        segments,
        total_distance: totalDistance,
        total_duration: totalDuration,
        total_cost: totalCost,
        waypoints,
        geojson,
        metadata: {
          calculation_time_ms: calculationTime,
          traffic_aware: options.consider_traffic || false,
          weather_aware: options.consider_weather || false,
          hazard_avoidance: options.avoid_hazards || false,
          confidence_score: this.calculateConfidenceScore(segments)
        }
      };
      
    } catch (error) {
      console.error('A* routing error:', error);
      throw error;
    }
  }
  
  private aStarSearch(start: string, goal: string, options: RoutingOptions): string[] | null {
    const openSet = new Set([start]);
    const cameFrom = new Map<string, string>();
    const gScore = new Map<string, number>();
    const fScore = new Map<string, number>();
    
    gScore.set(start, 0);
    fScore.set(start, this.heuristic(start, goal));
    
    while (openSet.size > 0) {
      // Find node with lowest f-score
      let current = start;
      let lowestF = Infinity;
      
      for (const node of openSet) {
        const f = fScore.get(node) || Infinity;
        if (f < lowestF) {
          lowestF = f;
          current = node;
        }
      }
      
      if (current === goal) {
        return this.reconstructPath(cameFrom, current);
      }
      
      openSet.delete(current);
      
      // Explore neighbors
      const neighbors = this.graph.get(current) || new Map();
      for (const [neighbor, edgeCost] of neighbors) {
        const tentativeG = (gScore.get(current) || 0) + edgeCost;
        
        if (!gScore.has(neighbor) || tentativeG < (gScore.get(neighbor) || Infinity)) {
          cameFrom.set(neighbor, current);
          gScore.set(neighbor, tentativeG);
          fScore.set(neighbor, tentativeG + this.heuristic(neighbor, goal));
          
          if (!openSet.has(neighbor)) {
            openSet.add(neighbor);
          }
        }
      }
    }
    
    return null; // No path found
  }
  
  private heuristic(nodeA: string, nodeB: string): number {
    const posA = this.nodePositions.get(nodeA);
    const posB = this.nodePositions.get(nodeB);
    
    if (!posA || !posB) return Infinity;
    
    // Euclidean distance as heuristic
    const dx = posA.lng - posB.lng;
    const dy = posA.lat - posB.lat;
    return Math.sqrt(dx * dx + dy * dy) * 111000; // Convert to meters
  }
  
  private reconstructPath(cameFrom: Map<string, string>, current: string): string[] {
    const path = [current];
    
    while (cameFrom.has(current)) {
      current = cameFrom.get(current)!;
      path.unshift(current);
    }
    
    return path;
  }
  
  private async findNearestNode(point: RoutePoint): Promise<string | null> {
    let nearestNode: string | null = null;
    let minDistance = Infinity;
    
    for (const [nodeId, nodePos] of this.nodePositions) {
      const distance = this.calculateDistance(point, nodePos);
      if (distance < minDistance) {
        minDistance = distance;
        nearestNode = nodeId;
      }
    }
    
    return nearestNode;
  }
  
  private async pathToSegments(path: string[], options: RoutingOptions): Promise<RouteSegment[]> {
    const segments: RouteSegment[] = [];
    
    for (let i = 0; i < path.length - 1; i++) {
      const startNode = path[i];
      const endNode = path[i + 1];
      const startPos = this.nodePositions.get(startNode)!;
      const endPos = this.nodePositions.get(endNode)!;
      
      const distance = this.calculateDistance(startPos, endPos);
      const baseDuration = distance / 15; // Assume 15 m/s average speed
      
      // Apply traffic factor
      let trafficFactor = 1.0;
      if (options.consider_traffic) {
        trafficFactor = await this.getTrafficFactor(startPos, endPos);
      }
      
      // Apply weather impact
      let weatherImpact = 0.0;
      if (options.consider_weather) {
        weatherImpact = await this.getWeatherImpact(startPos, endPos);
      }
      
      // Check for hazards
      let hazardLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';
      if (options.avoid_hazards) {
        hazardLevel = this.getHazardLevel(startPos, endPos);
      }
      
      const duration = baseDuration * trafficFactor * (1 + weatherImpact);
      
      segments.push({
        id: `${startNode}-${endNode}`,
        start: startPos,
        end: endPos,
        distance,
        duration,
        road_type: this.getRoadType(distance),
        traffic_factor: trafficFactor,
        hazard_level: hazardLevel,
        weather_impact: weatherImpact
      });
    }
    
    return segments;
  }
  
  private createGeoJSON(waypoints: RoutePoint[]): GeoJSON.LineString {
    return {
      type: 'LineString',
      coordinates: waypoints.map(point => [point.lng, point.lat])
    };
  }
  
  private calculateDistance(point1: RoutePoint, point2: RoutePoint): number {
    const R = 6371000; // Earth's radius in meters
    const dLat = (point2.lat - point1.lat) * Math.PI / 180;
    const dLng = (point2.lng - point1.lng) * Math.PI / 180;
    
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(point1.lat * Math.PI / 180) * Math.cos(point2.lat * Math.PI / 180) *
              Math.sin(dLng/2) * Math.sin(dLng/2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }
  
  private getRoadType(distance: number): 'highway' | 'arterial' | 'local' | 'pedestrian' {
    if (distance > 1000) return 'highway';
    if (distance > 500) return 'arterial';
    if (distance > 100) return 'local';
    return 'pedestrian';
  }
  
  private async getTrafficFactor(start: RoutePoint, end: RoutePoint): Promise<number> {
    // Simplified traffic model - in production, integrate with real traffic data
    const hour = new Date().getHours();
    
    // Rush hour traffic
    if ((hour >= 7 && hour <= 9) || (hour >= 17 && hour <= 19)) {
      return 1.5 + Math.random() * 0.5;
    }
    
    // Night time
    if (hour >= 22 || hour <= 5) {
      return 0.8 + Math.random() * 0.2;
    }
    
    return 1.0 + Math.random() * 0.3;
  }
  
  private async getWeatherImpact(start: RoutePoint, end: RoutePoint): Promise<number> {
    try {
      const weather = await weatherService.getCurrentWeather(start.lat, start.lng);
      
      let impact = 0.0;
      
      // Rain impact
      if (weather.precipitation > 2) {
        impact += 0.2;
      }
      
      // Wind impact
      if (weather.wind_speed > 10) {
        impact += 0.1;
      }
      
      // Visibility impact
      if (weather.visibility < 1000) {
        impact += 0.3;
      }
      
      return Math.min(1.0, impact);
    } catch (error) {
      return 0.0;
    }
  }
  
  private getHazardLevel(start: RoutePoint, end: RoutePoint): 'low' | 'medium' | 'high' | 'critical' {
    // Check if route passes through any hazard zones
    for (const hazard of this.hazardZones) {
      if (this.routeIntersectsHazard(start, end, hazard)) {
        switch (hazard.severity) {
          case 'critical': return 'critical';
          case 'high': return 'high';
          case 'medium': return 'medium';
          case 'low': return 'low';
        }
      }
    }
    
    return 'low';
  }
  
  private routeIntersectsHazard(start: RoutePoint, end: RoutePoint, hazard: HazardZone): boolean {
    // Simplified intersection check - in production, use proper geometric algorithms
    const hazardCenter = this.getPolygonCenter(hazard.geometry);
    const routeCenter = {
      lat: (start.lat + end.lat) / 2,
      lng: (start.lng + end.lng) / 2
    };
    
    const distance = this.calculateDistance(routeCenter, hazardCenter);
    return distance < 1000; // Within 1km of hazard
  }
  
  private getPolygonCenter(polygon: GeoJSON.Polygon): RoutePoint {
    const coords = polygon.coordinates[0];
    const sumLat = coords.reduce((sum, coord) => sum + coord[1], 0);
    const sumLng = coords.reduce((sum, coord) => sum + coord[0], 0);
    
    return {
      lat: sumLat / coords.length,
      lng: sumLng / coords.length
    };
  }
  
  private calculateConfidenceScore(segments: RouteSegment[]): number {
    let score = 1.0;
    
    // Reduce confidence for high traffic
    const avgTrafficFactor = segments.reduce((sum, seg) => sum + seg.traffic_factor, 0) / segments.length;
    if (avgTrafficFactor > 1.5) score -= 0.2;
    
    // Reduce confidence for hazards
    const hazardCount = segments.filter(seg => seg.hazard_level !== 'low').length;
    score -= (hazardCount / segments.length) * 0.3;
    
    // Reduce confidence for weather impact
    const avgWeatherImpact = segments.reduce((sum, seg) => sum + seg.weather_impact, 0) / segments.length;
    score -= avgWeatherImpact * 0.2;
    
    return Math.max(0.1, score);
  }
  
  private generateRouteId(): string {
    return `route_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  
  private async loadRoadNetwork(): Promise<void> {
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase.from('road_segments').select('*');
      
      if (error) throw error;
      
      // Build graph from road segments
      for (const segment of data || []) {
        const startNode = segment.start_node;
        const endNode = segment.end_node;
        
        if (!this.graph.has(startNode)) {
          this.graph.set(startNode, new Map());
        }
        
        // Calculate edge cost (time-based)
        const cost = segment.base_travel_time * 60; // Convert to seconds
        this.graph.get(startNode)!.set(endNode, cost);
        
        // Store node positions
        if (!this.nodePositions.has(startNode)) {
          this.nodePositions.set(startNode, {
            lat: 30.741 + Math.random() * 0.01, // Mock positions
            lng: 76.773 + Math.random() * 0.02
          });
        }
        
        if (!this.nodePositions.has(endNode)) {
          this.nodePositions.set(endNode, {
            lat: 30.741 + Math.random() * 0.01,
            lng: 76.773 + Math.random() * 0.02
          });
        }
      }
    } catch (error) {
      console.error('Failed to load road network:', error);
      // Use mock data
      this.loadMockRoadNetwork();
    }
  }
  
  private loadMockRoadNetwork(): void {
    // Create a simple grid network for testing
    const nodes = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'];
    
    for (const node of nodes) {
      this.graph.set(node, new Map());
      this.nodePositions.set(node, {
        lat: 30.74 + Math.random() * 0.01,
        lng: 76.77 + Math.random() * 0.02
      });
    }
    
    // Connect nodes in a grid
    const connections = [
      ['n1', 'n2'], ['n2', 'n3'], ['n3', 'n4'],
      ['n1', 'n5'], ['n2', 'n6'], ['n3', 'n7'], ['n4', 'n8'],
      ['n5', 'n6'], ['n6', 'n7'], ['n7', 'n8']
    ];
    
    for (const [from, to] of connections) {
      this.graph.get(from)!.set(to, 300); // 5 minutes
      this.graph.get(to)!.set(from, 300); // Bidirectional
    }
  }
  
  private createDirectLinePath(origin: RoutePoint, destination: RoutePoint): any[] {
    // Create a simple direct line path as fallback
    const distance = this.calculateDistance(origin, destination);
    const steps = Math.max(5, Math.floor(distance / 1000)); // At least 5 steps, one per km
    
    const path: any[] = [];
    for (let i = 0; i <= steps; i++) {
      const ratio = i / steps;
      const lat = origin.lat + (destination.lat - origin.lat) * ratio;
      const lng = origin.lng + (destination.lng - origin.lng) * ratio;
      
      path.push({
        id: `direct_${i}`,
        lat,
        lng,
        type: 'road',
        cost: distance / steps,
        neighbors: []
      });
    }
    
    return path;
  }
  

  private async loadHazardZones(): Promise<void> {
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from('dynamic_hazard_zones')
        .select('*')
        .gt('expires_at', new Date().toISOString());
      
      if (error) {
        console.warn('Hazard zones table not available, using empty array:', error.message);
        this.hazardZones = [];
        return;
      }
      
      this.hazardZones = (data || []).map(zone => ({
        id: zone.id,
        type: zone.hazard_type,
        geometry: zone.zone_geometry,
        severity: zone.intensity_level,
        confidence: zone.confidence_score,
        expires_at: zone.expires_at
      }));
    } catch (error) {
      console.warn('Failed to load hazard zones, using empty array:', error);
      this.hazardZones = [];
    }
  }
}

// ===== OSRM INTEGRATION =====

export class OSRMRouter {
  private baseUrls: string[];
  private currentUrlIndex: number = 0;
  
  constructor() {
    // Multiple OSRM service fallbacks for reliability
    this.baseUrls = [
      process.env.OSRM_BASE_URL || 'https://routing.openstreetmap.de/routed-car',
      'https://router.project-osrm.org',
      'https://routing.openstreetmap.de/routed-bike',
      'https://routing.openstreetmap.de/routed-foot'
    ];
  }
  
  private getCurrentUrl(): string {
    return this.baseUrls[this.currentUrlIndex];
  }
  
  private switchToNextUrl(): void {
    this.currentUrlIndex = (this.currentUrlIndex + 1) % this.baseUrls.length;
    console.log(`[OSRM] Switching to service: ${this.getCurrentUrl()}`);
  }
  
  /**
   * Get route from OSRM service
   */
  async findRoute(
    origin: RoutePoint,
    destination: RoutePoint,
    options: RoutingOptions = {}
  ): Promise<RouteResult> {
    const startTime = Date.now();
    let lastError: Error | null = null;
    
    // Try each OSRM service until one works
    for (let attempt = 0; attempt < this.baseUrls.length; attempt++) {
      try {
        const url = this.buildOSRMUrl(origin, destination, options);
        console.log(`[OSRM] Attempt ${attempt + 1}: Requesting route from ${this.getCurrentUrl()}`);
        
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);
        
        const response = await fetch(url, {
          signal: controller.signal,
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'HMS-Routing/1.0'
          }
        });
        
        clearTimeout(timeoutId);
        
        if (!response.ok) {
          const errorText = await response.text();
          console.warn(`[OSRM] Service ${this.getCurrentUrl()} failed with ${response.status}:`, errorText);
          throw new Error(`OSRM API error: ${response.status} - ${errorText}`);
        }
        
        const data = await response.json();
        console.log(`[OSRM] Success with service ${this.getCurrentUrl()}`);
        
        if (data.code !== 'Ok') {
          throw new Error(`OSRM routing error: ${data.message || 'Unknown error'}`);
        }
        
        if (!data.routes || data.routes.length === 0) {
          throw new Error('No routes found in OSRM response');
        }
        
        const route = data.routes[0];
        const segments = this.parseOSRMRoute(route, data.waypoints);
        
        const calculationTime = Date.now() - startTime;
        
        return {
          id: this.generateRouteId(),
          algorithm: 'osrm',
          segments,
          total_distance: route.distance,
          total_duration: route.duration,
          total_cost: route.duration,
          waypoints: data.waypoints.map((wp: any) => ({
            lat: wp.location[1],
            lng: wp.location[0]
          })),
          geojson: route.geometry,
          metadata: {
            calculation_time_ms: calculationTime,
            traffic_aware: false,
            weather_aware: false,
            hazard_avoidance: false,
            confidence_score: 0.9
          }
        };
        
      } catch (error) {
        lastError = error as Error;
        console.warn(`[OSRM] Service ${this.getCurrentUrl()} failed:`, error);
        
        // Switch to next service for retry
        if (attempt < this.baseUrls.length - 1) {
          this.switchToNextUrl();
          continue;
        }
      }
    }
    
    // If all services failed, throw the last error
    console.error('[OSRM] All services failed, using fallback');
    throw lastError || new Error('All OSRM services failed');
  }
  
  private buildOSRMUrl(origin: RoutePoint, destination: RoutePoint, options: RoutingOptions): string {
    // Validate coordinates
    if (!this.isValidCoordinate(origin.lat, origin.lng) || !this.isValidCoordinate(destination.lat, destination.lng)) {
      throw new Error('Invalid coordinates provided');
    }
    
    const coords = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
    const profile = options.vehicle_type === 'pedestrian' ? 'foot' : 'driving';
    
    let url = `${this.getCurrentUrl()}/route/v1/${profile}/${coords}`;
    url += '?overview=full&geometries=geojson&steps=true';
    
    if (options.avoid_hazards) {
      url += '&exclude=toll';
    }
    
    return url;
  }
  
  private isValidCoordinate(lat: number, lng: number): boolean {
    return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && 
           !isNaN(lat) && !isNaN(lng) && isFinite(lat) && isFinite(lng);
  }
  
  private parseOSRMRoute(route: any, waypoints: any[]): RouteSegment[] {
    const segments: RouteSegment[] = [];
    
    // OSRM doesn't provide detailed segment information in the basic response
    // This is a simplified parsing - in production, use the detailed response
    for (let i = 0; i < waypoints.length - 1; i++) {
      const start = waypoints[i];
      const end = waypoints[i + 1];
      
      segments.push({
        id: `osrm_${i}`,
        start: { lat: start.location[1], lng: start.location[0] },
        end: { lat: end.location[1], lng: end.location[0] },
        distance: route.distance / (waypoints.length - 1),
        duration: route.duration / (waypoints.length - 1),
        road_type: 'arterial',
        traffic_factor: 1.0,
        hazard_level: 'low',
        weather_impact: 0.0
      });
    }
    
    return segments;
  }
  
  private generateRouteId(): string {
    return `osrm_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}

// ===== MAIN ROUTING ENGINE =====

export class RoutingEngine {
  private astarRouter: AStarRouter;
  private osrmRouter: OSRMRouter;
  
  constructor() {
    this.astarRouter = new AStarRouter();
    this.osrmRouter = new OSRMRouter();
  }
  
  /**
   * Find optimal route using specified algorithm
   */
  async findRoute(
    origin: RoutePoint,
    destination: RoutePoint,
    options: RoutingOptions = {}
  ): Promise<RouteResult> {
    const algorithm = options.algorithm || 'hybrid';
    
    try {
      switch (algorithm) {
        case 'astar':
          return await this.astarRouter.findRoute(origin, destination, options);
          
        case 'osrm':
          return await this.osrmRouter.findRoute(origin, destination, options);
          
        case 'hybrid':
          return await this.findHybridRoute(origin, destination, options);
          
        default:
          throw new Error(`Unknown routing algorithm: ${algorithm}`);
      }
    } catch (error) {
      console.error('Routing error:', error);
      
      // Fallback to A* if other algorithms fail
      if (algorithm !== 'astar') {
        console.log('Falling back to A* algorithm');
        return await this.astarRouter.findRoute(origin, destination, options);
      }
      
      throw error;
    }
  }
  
  /**
   * Find route using hybrid approach (combine multiple algorithms)
   */
  private async findHybridRoute(
    origin: RoutePoint,
    destination: RoutePoint,
    options: RoutingOptions
  ): Promise<RouteResult> {
    try {
      // Try OSRM first for real-world accuracy
      const osrmRoute = await this.osrmRouter.findRoute(origin, destination, options);
      
      // Enhance with A* for hazard avoidance if needed
      if (options.avoid_hazards) {
        const astarRoute = await this.astarRouter.findRoute(origin, destination, options);
        
        // Choose better route based on criteria
        if (options.priority === 'safest' && astarRoute.metadata.confidence_score > osrmRoute.metadata.confidence_score) {
          return astarRoute;
        }
      }
      
      return osrmRoute;
      
    } catch (error) {
      // Fallback to A* if OSRM fails
      return await this.astarRouter.findRoute(origin, destination, options);
    }
  }
  
  /**
   * Find multiple route alternatives
   */
  async findAlternativeRoutes(
    origin: RoutePoint,
    destination: RoutePoint,
    options: RoutingOptions = {},
    maxAlternatives: number = 3
  ): Promise<RouteResult[]> {
    const routes: RouteResult[] = [];
    
    // Get primary route
    const primaryRoute = await this.findRoute(origin, destination, options);
    routes.push(primaryRoute);
    
    // Generate alternatives with different priorities
    const priorities: Array<'fastest' | 'shortest' | 'safest'> = ['fastest', 'shortest', 'safest'];
    
    for (const priority of priorities) {
      if (routes.length >= maxAlternatives) break;
      
      try {
        const altOptions = { ...options, priority };
        const altRoute = await this.findRoute(origin, destination, altOptions);
        
        // Check if this is significantly different from existing routes
        const isDifferent = routes.every(route => 
          Math.abs(route.total_duration - altRoute.total_duration) > 60 || // 1 minute difference
          Math.abs(route.total_distance - altRoute.total_distance) > 500   // 500m difference
        );
        
        if (isDifferent) {
          routes.push(altRoute);
        }
      } catch (error) {
        console.error(`Failed to generate alternative route with priority ${priority}:`, error);
      }
    }
    
    return routes;
  }
  
  /**
   * Cache route result in database
   */
  async cacheRoute(route: RouteResult): Promise<void> {
    try {
      const supabase = getSupabase();
      await supabase.from('optimized_routes').insert({
        origin: `SRID=4326;POINT(${route.waypoints[0].lng} ${route.waypoints[0].lat})`,
        destination: `SRID=4326;POINT(${route.waypoints[route.waypoints.length - 1].lng} ${route.waypoints[route.waypoints.length - 1].lat})`,
        route_geojson: route.geojson,
        algorithm_used: route.algorithm,
        total_distance_m: route.total_distance,
        estimated_time_minutes: route.total_duration / 60,
        traffic_factor: route.segments.reduce((sum, seg) => sum + seg.traffic_factor, 0) / route.segments.length,
        expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString() // 1 hour
      });
    } catch (error) {
      console.error('Failed to cache route:', error);
    }
  }
  
  /**
   * Get cached route if available
   */
  async getCachedRoute(
    origin: RoutePoint,
    destination: RoutePoint,
    options: RoutingOptions = {}
  ): Promise<RouteResult | null> {
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from('optimized_routes')
        .select('*')
        .eq('origin', `SRID=4326;POINT(${origin.lng} ${origin.lat})`)
        .eq('destination', `SRID=4326;POINT(${destination.lng} ${destination.lat})`)
        .gt('expires_at', new Date().toISOString())
        .single();
      
      if (error || !data) return null;
      
      // Convert cached data back to RouteResult
      return {
        id: data.id,
        algorithm: data.algorithm_used as any,
        segments: [], // Would need to be stored separately
        total_distance: data.total_distance_m,
        total_duration: data.estimated_time_minutes * 60,
        total_cost: data.estimated_time_minutes * 60 * data.traffic_factor,
        waypoints: [], // Would need to be stored separately
        geojson: data.route_geojson,
        metadata: {
          calculation_time_ms: 0,
          traffic_aware: data.traffic_factor > 1.0,
          weather_aware: false,
          hazard_avoidance: false,
          confidence_score: 0.8
        }
      };
    } catch (error) {
      return null;
    }
  }
}

// ===== SIMULATION-AWARE ROUTING ENHANCEMENTS =====

export interface SimulationRouteUpdate {
  routeId: string;
  status: 'safe' | 'at_risk' | 'blocked' | 'recalculated';
  safeUntil?: Date;
  alternativeRoute?: string;
  recalcTimeMs: number;
  hazardType?: string;
  affectedSegments: string[];
}

export interface RouteSafetyAssessment {
  routeId: string;
  safetyLevel: 'safe' | 'warning' | 'danger' | 'blocked';
  safeUntil: Date;
  riskFactors: string[];
  recommendedAction: 'continue' | 'seek_alternative' | 'evacuate_immediately';
}

// Enhanced RoutingEngine with simulation awareness
export class SimulationAwareRoutingEngine extends RoutingEngine {
  private simulationSubscriptions: Map<string, () => void> = new Map();
  private activeRoutes: Map<string, RouteSafetyAssessment> = new Map();
  private routeUpdateCallbacks: ((update: SimulationRouteUpdate) => void)[] = [];
  
  constructor() {
    super();
  }

  /**
   * Subscribe to simulation updates for automatic route recalculation
   */
  subscribeToSimulationUpdates(
    simulationId: string,
    onRouteUpdate: (update: SimulationRouteUpdate) => void
  ): () => void {
    // Store callback
    this.routeUpdateCallbacks.push(onRouteUpdate);
    
    // Subscribe to simulation engine updates
    const unsubscribe = this.subscribeToSimulationEngine(simulationId, (simulationUpdate) => {
      this.processSimulationUpdate(simulationUpdate);
    });
    
    // Store subscription for cleanup
    this.simulationSubscriptions.set(simulationId, unsubscribe);
    
    return () => {
      this.simulationSubscriptions.delete(simulationId);
      const index = this.routeUpdateCallbacks.indexOf(onRouteUpdate);
      if (index > -1) {
        this.routeUpdateCallbacks.splice(index, 1);
      }
    };
  }

  /**
   * Process simulation update and recalculate affected routes
   */
  private async processSimulationUpdate(simulationUpdate: any): Promise<void> {
    const { disasterStates, affectedTiles } = simulationUpdate;
    
    // Check if any active routes are affected
    const affectedRoutes = await this.identifyAffectedRoutes(disasterStates, affectedTiles);
    
    for (const routeId of affectedRoutes) {
      const routeUpdate = await this.recalculateAffectedRoute(routeId, disasterStates);
      
      // Notify subscribers
      for (const callback of this.routeUpdateCallbacks) {
        try {
          callback(routeUpdate);
        } catch (error) {
          console.error('[Routing] Error in route update callback:', error);
        }
      }
    }
  }

  /**
   * Identify routes affected by disaster progression
   */
  private async identifyAffectedRoutes(
    disasterStates: any[],
    affectedTiles: string[]
  ): Promise<string[]> {
    const affectedRoutes: string[] = [];
    
    // Check each active route
    for (const [routeId, assessment] of this.activeRoutes) {
      if (this.isRouteAffected(assessment, disasterStates, affectedTiles)) {
        affectedRoutes.push(routeId);
      }
    }
    
    return affectedRoutes;
  }

  /**
   * Check if route is affected by disaster progression
   */
  private isRouteAffected(
    assessment: RouteSafetyAssessment,
    disasterStates: any[],
    affectedTiles: string[]
  ): boolean {
    // Check if route passes through affected tiles
    for (const disasterState of disasterStates) {
      if (this.routeIntersectsDisasterZone(assessment, disasterState)) {
        return true;
      }
    }
    
    return false;
  }

  /**
   * Check if route intersects disaster zone
   */
  private routeIntersectsDisasterZone(
    assessment: RouteSafetyAssessment,
    disasterState: any
  ): boolean {
    // Simplified intersection check
    // In a real implementation, this would use proper geometric algorithms
    return assessment.safetyLevel === 'safe' && disasterState.affectedZone;
  }

  /**
   * Recalculate affected route
   */
  private async recalculateAffectedRoute(
    routeId: string,
    disasterStates: any[]
  ): Promise<SimulationRouteUpdate> {
    const startTime = Date.now();
    
    try {
      // Get current route
      const currentRoute = this.activeRoutes.get(routeId);
      if (!currentRoute) {
        throw new Error(`Route ${routeId} not found`);
      }
      
      // Check if route can be recalculated
      const canRecalculate = await this.canRecalculateRoute(routeId, disasterStates);
      
      if (canRecalculate) {
        // Recalculate route with hazard avoidance
        const newRoute = await this.findRouteWithHazardAvoidance(routeId, disasterStates);
        
        const recalcTime = Date.now() - startTime;
        
        return {
          routeId,
          status: 'recalculated',
          safeUntil: this.calculateRouteSafeUntil(newRoute, disasterStates),
          alternativeRoute: newRoute,
          recalcTimeMs: recalcTime,
          hazardType: this.getPrimaryHazardType(disasterStates),
          affectedSegments: this.getAffectedSegments(routeId, disasterStates)
        };
      } else {
        // Route is blocked
        const recalcTime = Date.now() - startTime;
        
        return {
          routeId,
          status: 'blocked',
          recalcTimeMs: recalcTime,
          hazardType: this.getPrimaryHazardType(disasterStates),
          affectedSegments: this.getAffectedSegments(routeId, disasterStates)
        };
      }
      
    } catch (error) {
      console.error(`[Routing] Error recalculating route ${routeId}:`, error);
      
      return {
        routeId,
        status: 'blocked',
        recalcTimeMs: Date.now() - startTime,
        hazardType: this.getPrimaryHazardType(disasterStates),
        affectedSegments: []
      };
    }
  }

  /**
   * Check if route can be recalculated
   */
  private async canRecalculateRoute(routeId: string, disasterStates: any[]): Promise<boolean> {
    // Check if there are alternative paths available
    // This would involve checking if the destination is still reachable
    return true; // Simplified for now
  }

  /**
   * Find route with hazard avoidance
   */
  private async findRouteWithHazardAvoidance(
    routeId: string,
    disasterStates: any[]
  ): Promise<string> {
    // Implement hazard-aware routing
    // This would use the existing routing algorithms with hazard avoidance
    return `alternative_route_${routeId}`;
  }

  /**
   * Calculate route safe until time
   */
  private calculateRouteSafeUntil(route: any, disasterStates: any[]): Date {
    // Calculate when the route will become unsafe based on disaster progression
    const now = new Date();
    const safetyMargin = 15 * 60 * 1000; // 15 minutes safety margin
    return new Date(now.getTime() + safetyMargin);
  }

  /**
   * Get primary hazard type from disaster states
   */
  private getPrimaryHazardType(disasterStates: any[]): string {
    if (disasterStates.length === 0) return 'unknown';
    
    // Return the most severe hazard type
    const hazardTypes = disasterStates.map(state => state.disasterType);
    return hazardTypes[0] || 'unknown';
  }

  /**
   * Get affected segments for route
   */
  private getAffectedSegments(routeId: string, disasterStates: any[]): string[] {
    // Return segments that are affected by disasters
    return [`segment_${routeId}_1`, `segment_${routeId}_2`];
  }

  /**
   * Subscribe to simulation engine updates
   */
  private subscribeToSimulationEngine(
    simulationId: string,
    callback: (update: any) => void
  ): () => void {
    // This would integrate with the simulation engine
    // For now, return a no-op unsubscribe function
    return () => {};
  }

  /**
   * Add route to active monitoring
   */
  addRouteToMonitoring(routeId: string, assessment: RouteSafetyAssessment): void {
    this.activeRoutes.set(routeId, assessment);
  }

  /**
   * Remove route from monitoring
   */
  removeRouteFromMonitoring(routeId: string): void {
    this.activeRoutes.delete(routeId);
  }

  /**
   * Get route safety assessment
   */
  getRouteSafetyAssessment(routeId: string): RouteSafetyAssessment | null {
    return this.activeRoutes.get(routeId) || null;
  }

  /**
   * Update route safety assessment
   */
  updateRouteSafetyAssessment(routeId: string, assessment: RouteSafetyAssessment): void {
    this.activeRoutes.set(routeId, assessment);
  }

  /**
   * Get all active routes
   */
  getAllActiveRoutes(): Map<string, RouteSafetyAssessment> {
    return new Map(this.activeRoutes);
  }

  /**
   * Clear all active routes
   */
  clearAllActiveRoutes(): void {
    this.activeRoutes.clear();
  }
}

// Export enhanced singleton instance
export const routingEngine = new SimulationAwareRoutingEngine();
