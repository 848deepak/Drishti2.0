/**
 * SOS Assignment Algorithm
 * 
 * Intelligent station selection and route optimization for emergency response.
 * Integrates digital twin tiles, routing engine, and real-time station status.
 */

import { getSupabase } from './supabase';
import { h3Grid } from './h3-grid';
import { tileEngine } from './tile-engine';
import { routingEngine, RoutePoint } from './routing-engine';

export interface SOSAssignmentInput {
  location: { lat: number; lng: number };
  emergencyType: 'medical' | 'fire' | 'police' | 'rescue' | 'other';
  priority: 'low' | 'medium' | 'high' | 'critical';
}

export interface SOSAssignmentResult {
  station: {
    id: string;
    name: string;
    org_type: string;
    location: { lat: number; lng: number };
  };
  eta: number;
  distance: number;
  route?: {
    geojson: any;
    total_distance: number;
    total_duration: number;
  };
  alternatives: Array<{
    id: string;
    name: string;
    eta_seconds: number;
  }>;
}

/**
 * SOS Assignment Engine
 */
export class SOSAssignmentEngine {
  /**
   * Assign the optimal station to an SOS request
   */
  async assignStation(input: SOSAssignmentInput): Promise<SOSAssignmentResult | null> {
    try {
      const startTime = Date.now();
      
      // 1. Skip tile system for now - use direct location-based assignment
      console.log(`[SOS Assignment] Processing location: ${input.location.lat}, ${input.location.lng}`);
      
      // 2. Map emergency type to organization type
      const orgType = this.mapEmergencyToOrgType(input.emergencyType);
      
      // 3. Get candidate stations
      const candidates = await this.getCandidateStations(
        input.location,
        orgType,
        input.priority
      );
      
      if (candidates.length === 0) {
        console.error('[SOS Assignment] No candidate stations found');
        return null;
      }
      
      console.log(`[SOS Assignment] Found ${candidates.length} candidate stations`);
      
      // 4. Calculate routes to top candidates with improved error handling
      let routeResults = [];
      
      try {
        routeResults = await this.calculateRoutes(
          input.location,
          candidates.slice(0, 5) // Top 5 candidates
        );
      } catch (error) {
        console.warn('[SOS Assignment] Routing failed, using fallback assignment:', error);
        
        // Fallback: Use closest station with estimated ETA
        const bestStation = candidates[0];
        if (!bestStation) {
          console.error('[SOS Assignment] No suitable station found');
          return null;
        }
        
        // Calculate distance manually since candidates don't have distance_m
        const distance = this.calculateDistance(
          input.location.lat,
          input.location.lng,
          bestStation.location.lat,
          bestStation.location.lng
        );
        
        const fallbackResult = {
          station: bestStation,
          eta: Math.max(5, Math.floor(distance / 1000)), // Rough estimate: 1 min per km
          distance: distance,
          route: null
        };
        
        return {
          station: fallbackResult.station,
          eta: fallbackResult.eta,
          distance: fallbackResult.distance,
          alternatives: candidates.slice(1, 4).map(c => {
            const distance = this.calculateDistance(
              input.location.lat,
              input.location.lng,
              c.location.lat,
              c.location.lng
            );
            return {
              id: c.id,
              name: c.name,
              eta_seconds: Math.max(300, Math.floor(distance / 1000) * 60)
            };
          })
        };
      }
      
      if (routeResults.length === 0) {
        console.error('[SOS Assignment] No routes could be calculated');
        return null;
      }
      
      // 5. Select best station based on ETA and priority
      const bestResult = this.selectBestStation(routeResults, input.priority);
      
      if (!bestResult) {
        console.error('[SOS Assignment] Could not select best station');
        return null;
      }
      
      const processingTime = Date.now() - startTime;
      console.log(`[SOS Assignment] Completed in ${processingTime}ms`);
      
      // 6. Prepare alternative stations
      const alternatives = routeResults
        .filter(r => r.station.id !== bestResult.station.id)
        .slice(0, 3)
        .map(r => ({
          id: r.station.id,
          name: r.station.name,
          eta_seconds: r.route.total_duration
        }));
      
      return {
        station: {
          id: bestResult.station.id,
          name: bestResult.station.name,
          org_type: bestResult.station.org_type,
          location: bestResult.station.location
        },
        eta: Math.max(1, Math.floor(bestResult.route.total_duration / 60)), // Convert seconds to minutes
        distance: bestResult.route.total_distance,
        route: bestResult.route,
        alternatives
      };
      
    } catch (error) {
      console.error('[SOS Assignment] Error:', error);
      return null;
    }
  }
  
  /**
   * Get candidate stations for assignment
   */
  private async getCandidateStations(
    location: { lat: number; lng: number },
    orgType: string | null,
    priority: string
  ): Promise<Array<{
    id: string;
    name: string;
    org_type: string;
    location: { lat: number; lng: number };
    status: string;
  }>> {
    const supabase = getSupabase();
    
    // Get nearby stations from tile engine
    const nearbyStations = await tileEngine.getNearestStations(
      location.lat,
      location.lng,
      orgType || undefined,
      10 // Get top 10 candidates
    );
    
    if (nearbyStations.length === 0) {
      // Fallback: expand search radius
      const { data } = await supabase.rpc('nearby_responders', {
        p_lon: location.lng,
        p_lat: location.lat,
        p_radius_m: 50000, // 50km
        p_type: orgType
      });
      
      return (data || []).map((s: any) => ({
        id: s.id,
        name: s.name,
        org_type: s.org_type,
        location: { lat: s.lat, lng: s.lng },
        status: 'available'
      }));
    }
    
    // Get status for each station
    const stationIds = nearbyStations.map(s => s.id);
    const { data: statuses } = await supabase
      .from('responder_status')
      .select('org_id, status')
      .in('org_id', stationIds);
    
    const statusMap = new Map(
      (statuses || []).map(s => [s.org_id, s.status])
    );
    
    // Filter and sort by availability
    return nearbyStations.map(s => ({
      id: s.id,
      name: s.name,
      org_type: s.org_type,
      location: s.location,
      status: statusMap.get(s.id) || 'available'
    }))
    .filter(s => {
      // For critical priority, include all stations
      if (priority === 'critical') return true;
      
      // Otherwise, prefer available stations
      return s.status !== 'offline';
    })
    .sort((a, b) => {
      // Prioritize available stations
      const statusPriority = { 'available': 0, 'busy': 1, 'offline': 2 };
      return (statusPriority[a.status as keyof typeof statusPriority] || 3) - 
             (statusPriority[b.status as keyof typeof statusPriority] || 3);
    });
  }
  
  /**
   * Calculate routes to multiple stations
   */
  private async calculateRoutes(
    origin: { lat: number; lng: number },
    stations: Array<{
      id: string;
      name: string;
      org_type: string;
      location: { lat: number; lng: number };
    }>
  ): Promise<Array<{
    station: {
      id: string;
      name: string;
      org_type: string;
      location: { lat: number; lng: number };
    };
    route: {
      geojson: any;
      total_distance: number;
      total_duration: number;
    };
  }>> {
    const results = [];
    
    for (const station of stations) {
      try {
        const originPoint: RoutePoint = {
          lat: station.location.lat,
          lng: station.location.lng
        };
        
        const destPoint: RoutePoint = {
          lat: origin.lat,
          lng: origin.lng
        };
        
        const route = await routingEngine.findRoute(originPoint, destPoint, {
          algorithm: 'hybrid',
          consider_traffic: true,
          avoid_hazards: true,
          vehicle_type: 'emergency',
          priority: 'fastest'
        });
        
        results.push({
          station,
          route: {
            geojson: route.geojson,
            total_distance: route.total_distance,
            total_duration: route.total_duration
          }
        });
        
      } catch (error) {
        console.error(`Error calculating route for station ${station.id}:`, error);
      }
    }
    
    return results;
  }
  
  /**
   * Select best station based on ETA and other factors
   */
  private selectBestStation(
    routeResults: Array<{
      station: any;
      route: any;
    }>,
    priority: string
  ): typeof routeResults[0] | null {
    if (routeResults.length === 0) return null;
    
    // Sort by ETA
    const sorted = [...routeResults].sort((a, b) => 
      a.route.total_duration - b.route.total_duration
    );
    
    // For critical priority, always select fastest
    if (priority === 'critical') {
      return sorted[0];
    }
    
    // For other priorities, prefer same-type stations within 20% time difference
    const fastest = sorted[0];
    const timeThreshold = fastest.route.total_duration * 1.2;
    
    const preferredType = this.mapEmergencyToOrgType(priority);
    const sameTypeStation = sorted.find(r => 
      r.station.org_type === preferredType &&
      r.route.total_duration <= timeThreshold
    );
    
    return sameTypeStation || fastest;
  }
  
  /**
   * Map emergency type to organization type
   */
  private mapEmergencyToOrgType(emergencyType: string): string | null {
    const mapping: Record<string, string> = {
      'medical': 'hospital',
      'fire': 'fire',
      'police': 'police',
      'rescue': 'ngo'
    };
    
    return mapping[emergencyType] || null;
  }
  
  /**
   * Check if station can be reassigned (for escalation scenarios)
   */
  async canReassignStation(
    sosId: string,
    currentStationId: string,
    timeoutSeconds: number = 300
  ): Promise<boolean> {
    const supabase = getSupabase();
    
    // Check if current station has acknowledged within timeout
    const { data: claim } = await supabase
      .from('sos_claims')
      .select('claimed_at')
      .eq('sos_id', sosId)
      .eq('org_id', currentStationId)
      .single();
    
    if (!claim) return true; // Not claimed yet
    
    const claimedAt = new Date(claim.claimed_at);
    const now = new Date();
    const elapsedSeconds = (now.getTime() - claimedAt.getTime()) / 1000;
    
    return elapsedSeconds > timeoutSeconds;
  }
  
  /**
   * Reassign SOS to alternative station
   */
  async reassignSOS(
    sosId: string,
    location: { lat: number; lng: number },
    emergencyType: string,
    priority: string,
    excludeStations: string[] = []
  ): Promise<SOSAssignmentResult | null> {
    // Get new assignment excluding failed stations
    const result = await this.assignStation({
      location,
      emergencyType: emergencyType as any,
      priority: priority as any
    });
    
    if (!result) return null;
    
    // Filter out excluded stations
    if (excludeStations.includes(result.station.id)) {
      const alternativeStation = result.alternatives
        .find(s => !excludeStations.includes(s.id));
      
      if (!alternativeStation) return null;
      
      // Get full details for alternative
      const supabase = getSupabase();
      const { data: station } = await supabase
        .from('responder_orgs')
        .select('*')
        .eq('id', alternativeStation.id)
        .single();
      
      if (!station) return null;
      
      // Recalculate route for alternative
      const route = await routingEngine.findRoute(
        {
          lat: this.extractLat(station.location),
          lng: this.extractLng(station.location)
        },
        location,
        { algorithm: 'hybrid', consider_traffic: true }
      );
      
      return {
        ...result,
        station: {
          id: station.id,
          name: station.name,
          org_type: station.org_type,
          location: {
            lat: this.extractLat(station.location),
            lng: this.extractLng(station.location)
          }
        },
        route: {
          geojson: route.geojson,
          total_distance: route.total_distance,
          total_duration: route.total_duration
        },
        eta: Math.max(1, Math.floor(route.total_duration / 60))
      };
    }
    
    return result;
  }
  
  private extractLat(location: any): number {
    if (typeof location === 'object' && 'coordinates' in location) {
      return location.coordinates[1];
    }
    if (typeof location === 'string') {
      const match = location.match(/POINT\(([^ ]+) ([^ ]+)\)/);
      if (match) return parseFloat(match[2]);
    }
    return 0;
  }
  
  private extractLng(location: any): number {
    if (typeof location === 'object' && 'coordinates' in location) {
      return location.coordinates[0];
    }
    if (typeof location === 'string') {
      const match = location.match(/POINT\(([^ ]+) ([^ ]+)\)/);
      if (match) return parseFloat(match[1]);
    }
    return 0;
  }
  
  private calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371000; // Earth's radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLng/2) * Math.sin(dLng/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; // Distance in meters
  }
}

// Export singleton instance
export const sosAssignment = new SOSAssignmentEngine();


