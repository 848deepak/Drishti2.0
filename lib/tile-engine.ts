/**
 * Tile Engine for Station Coverage Management
 * 
 * Manages the mapping between emergency response stations and digital twin tiles,
 * calculating coverage zones and maintaining nearest station relationships.
 */

import { getSupabase } from './supabase';
import { h3Grid } from './h3-grid';

export interface StationCoverageInfo {
  station_id: string;
  station_name: string;
  org_type: string;
  tile_id: string;
  distance_m: number;
  coverage_priority: number;
}

export interface StationLocation {
  id: string;
  name: string;
  org_type: string;
  location: { lat: number; lng: number };
  service_radius_m: number;
}

/**
 * Tile Coverage Engine
 */
export class TileEngine {
  /**
   * Calculate and save station coverage for all tiles
   */
  async calculateStationCoverage(maxDistanceKm: number = 20): Promise<number> {
    const supabase = getSupabase();
    
    // Get all stations
    const { data: stations, error: stationsError } = await supabase
      .from('responder_orgs')
      .select('id, name, org_type, location, service_radius_m');
    
    if (stationsError || !stations) {
      console.error('Error fetching stations:', stationsError);
      return 0;
    }
    
    // Get all tiles
    const { data: tiles, error: tilesError } = await supabase
      .from('digital_twin_tiles')
      .select('tile_id');
    
    if (tilesError || !tiles) {
      console.error('Error fetching tiles:', tilesError);
      return 0;
    }
    
    console.log(`Calculating coverage for ${stations.length} stations and ${tiles.length} tiles...`);
    
    let coverageCount = 0;
    const coverageRecords: any[] = [];
    
    // For each station, calculate which tiles it can cover
    for (const station of stations) {
      const stationLat = this.extractLat(station.location);
      const stationLng = this.extractLng(station.location);
      
      if (!stationLat || !stationLng) continue;
      
      // Get tiles within service radius
      const radiusKm = (station.service_radius_m || 10000) / 1000;
      const nearbyTiles = await h3Grid.getTilesInRadius(
        stationLat,
        stationLng,
        Math.min(radiusKm, maxDistanceKm)
      );
      
      // Calculate distances and priorities
      for (const tile of nearbyTiles) {
        const distance = h3Grid.calculateCellDistance(
          h3Grid.getCell(stationLat, stationLng),
          tile.tile_id
        ) * 1000; // Convert to meters
        
        // Determine priority (1 = closest, higher numbers = further)
        const priority = Math.ceil(distance / 5000); // Every 5km is a priority level
        
        coverageRecords.push({
          station_id: station.id,
          tile_id: tile.tile_id,
          distance_m: Math.round(distance),
          coverage_priority: priority
        });
      }
    }
    
    console.log(`Generated ${coverageRecords.length} coverage records`);
    
    // Delete existing coverage
    await supabase.from('station_coverage').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    
    // Insert new coverage in batches
    const batchSize = 500;
    for (let i = 0; i < coverageRecords.length; i += batchSize) {
      const batch = coverageRecords.slice(i, i + batchSize);
      const { error } = await supabase.from('station_coverage').insert(batch);
      
      if (error) {
        console.error(`Error inserting coverage batch ${i / batchSize + 1}:`, error);
      } else {
        coverageCount += batch.length;
        console.log(`Inserted ${coverageCount}/${coverageRecords.length} coverage records`);
      }
    }
    
    // Update tiles with nearest_stations array
    await this.updateTilesNearestStations();
    
    return coverageCount;
  }
  
  /**
   * Update all tiles with their nearest stations
   */
  async updateTilesNearestStations(): Promise<void> {
    const supabase = getSupabase();
    
    const { data: tiles } = await supabase
      .from('digital_twin_tiles')
      .select('tile_id');
    
    if (!tiles) return;
    
    console.log(`Updating nearest stations for ${tiles.length} tiles...`);
    
    for (const tile of tiles) {
      const { data: coverage } = await supabase
        .from('station_coverage')
        .select('station_id')
        .eq('tile_id', tile.tile_id)
        .order('coverage_priority', { ascending: true })
        .order('distance_m', { ascending: true })
        .limit(5);
      
      if (coverage && coverage.length > 0) {
        const stationIds = coverage.map(c => c.station_id);
        
        await supabase
          .from('digital_twin_tiles')
          .update({ nearest_stations: stationIds })
          .eq('tile_id', tile.tile_id);
      }
    }
    
    console.log('Finished updating nearest stations');
  }
  
  /**
   * Get nearest stations for a location
   */
  async getNearestStations(
    lat: number,
    lng: number,
    orgType?: string,
    limit: number = 5
  ): Promise<StationLocation[]> {
    const supabase = getSupabase();
    
    // Get tile for location
    const tile = await h3Grid.getTileByLocation(lat, lng);
    
    if (!tile || !tile.nearest_stations || tile.nearest_stations.length === 0) {
      // Fallback: direct distance query
      return this.getNearestStationsDirect(lat, lng, orgType, limit);
    }
    
    // Get station details
    let query = supabase
      .from('responder_orgs')
      .select('id, name, org_type, location, service_radius_m')
      .in('id', tile.nearest_stations);
    
    if (orgType) {
      query = query.eq('org_type', orgType);
    }
    
    const { data: stations } = await query.limit(limit);
    
    if (!stations) return [];
    
    return stations.map(s => ({
      id: s.id,
      name: s.name,
      org_type: s.org_type,
      location: {
        lat: this.extractLat(s.location) || 0,
        lng: this.extractLng(s.location) || 0
      },
      service_radius_m: s.service_radius_m || 10000
    }));
  }
  
  /**
   * Fallback: Get nearest stations using direct distance calculation
   */
  private async getNearestStationsDirect(
    lat: number,
    lng: number,
    orgType?: string,
    limit: number = 5
  ): Promise<StationLocation[]> {
    const supabase = getSupabase();
    
    // Use RPC function for efficient spatial query
    const { data } = await supabase.rpc('nearby_responders', {
      p_lon: lng,
      p_lat: lat,
      p_radius_m: 50000, // 50km max
      p_type: orgType || null
    });
    
    if (!data) return [];
    
    return data.slice(0, limit).map((s: any) => ({
      id: s.id,
      name: s.name,
      org_type: s.org_type,
      location: { lat: s.lat, lng: s.lng },
      service_radius_m: 10000
    }));
  }
  
  /**
   * Get coverage statistics for a station
   */
  async getStationCoverageStats(stationId: string): Promise<{
    total_tiles: number;
    primary_coverage: number;
    secondary_coverage: number;
    coverage_area_km2: number;
  }> {
    const supabase = getSupabase();
    
    const { data, count } = await supabase
      .from('station_coverage')
      .select('coverage_priority', { count: 'exact' })
      .eq('station_id', stationId);
    
    if (!data) {
      return {
        total_tiles: 0,
        primary_coverage: 0,
        secondary_coverage: 0,
        coverage_area_km2: 0
      };
    }
    
    const primary = data.filter(c => c.coverage_priority === 1).length;
    const secondary = data.filter(c => c.coverage_priority === 2).length;
    
    // Approximate area (each res-9 hex is ~0.105 km²)
    const areaKm2 = (count || 0) * 0.105;
    
    return {
      total_tiles: count || 0,
      primary_coverage: primary,
      secondary_coverage: secondary,
      coverage_area_km2: Math.round(areaKm2 * 100) / 100
    };
  }
  
  /**
   * Get tiles covered by a station
   */
  async getStationCoverageTiles(
    stationId: string,
    priority?: number
  ): Promise<string[]> {
    const supabase = getSupabase();
    
    let query = supabase
      .from('station_coverage')
      .select('tile_id')
      .eq('station_id', stationId);
    
    if (priority !== undefined) {
      query = query.eq('coverage_priority', priority);
    }
    
    const { data } = await query;
    
    return data ? data.map(c => c.tile_id) : [];
  }
  
  /**
   * Extract latitude from PostGIS geography point
   */
  private extractLat(location: any): number | null {
    if (!location) return null;
    
    if (typeof location === 'object' && 'coordinates' in location) {
      return location.coordinates[1];
    }
    
    // Parse WKT format: POINT(lng lat)
    if (typeof location === 'string') {
      const match = location.match(/POINT\(([^ ]+) ([^ ]+)\)/);
      if (match) {
        return parseFloat(match[2]);
      }
    }
    
    return null;
  }
  
  /**
   * Extract longitude from PostGIS geography point
   */
  private extractLng(location: any): number | null {
    if (!location) return null;
    
    if (typeof location === 'object' && 'coordinates' in location) {
      return location.coordinates[0];
    }
    
    // Parse WKT format: POINT(lng lat)
    if (typeof location === 'string') {
      const match = location.match(/POINT\(([^ ]+) ([^ ]+)\)/);
      if (match) {
        return parseFloat(match[1]);
      }
    }
    
    return null;
  }
}

// Export singleton instance
export const tileEngine = new TileEngine();


