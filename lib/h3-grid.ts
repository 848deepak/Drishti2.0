/**
 * H3 Grid Management for Digital Twin Tiles
 * 
 * Uses Uber's H3 hexagonal hierarchical geospatial indexing system
 * for efficient city-wide tile coverage and spatial operations.
 */

import { latLngToCell, cellToBoundary, gridDisk, cellToLatLng, getResolution } from 'h3-js';
import { getSupabase } from './supabase';

export interface TileInfo {
  tile_id: string;
  h3_resolution: number;
  center_location: { lat: number; lng: number };
  boundary_polygon: Array<[number, number]>;
  nearest_stations: string[];
  hazard_score: number;
  population_density: number;
  elevation_avg: number;
}

export interface CityBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

/**
 * H3 Grid Engine for tile management
 */
export class H3GridEngine {
  private resolution: number;
  
  constructor(resolution: number = 9) {
    // Resolution 9: ~0.105 km² per hexagon (~0.35km edge length)
    // Resolution 8: ~0.737 km² per hexagon (~0.92km edge length)
    // Resolution 10: ~0.015 km² per hexagon (~0.13km edge length)
    this.resolution = resolution;
  }
  
  /**
   * Get H3 cell ID for a given lat/lng
   */
  getCell(lat: number, lng: number): string {
    return latLngToCell(lat, lng, this.resolution);
  }
  
  /**
   * Get center coordinates of a cell
   */
  getCellCenter(cellId: string): { lat: number; lng: number } {
    const [lat, lng] = cellToLatLng(cellId);
    return { lat, lng };
  }
  
  /**
   * Get boundary polygon coordinates of a cell
   */
  getCellBoundary(cellId: string): Array<[number, number]> {
    const boundary = cellToBoundary(cellId);
    // Convert from [lat, lng] to [lng, lat] for GeoJSON
    return boundary.map(([lat, lng]) => [lng, lat]);
  }
  
  /**
   * Get all cells within a city boundary
   */
  getCellsInBounds(bounds: CityBounds): string[] {
    const cells = new Set<string>();
    
    // Sample points across the bounding box
    const latStep = (bounds.north - bounds.south) / 50;
    const lngStep = (bounds.east - bounds.west) / 50;
    
    for (let lat = bounds.south; lat <= bounds.north; lat += latStep) {
      for (let lng = bounds.west; lng <= bounds.east; lng += lngStep) {
        const cell = this.getCell(lat, lng);
        cells.add(cell);
      }
    }
    
    return Array.from(cells);
  }
  
  /**
   * Get cells within radius (in hexagons) from a center cell
   */
  getCellsInRadius(centerCell: string, radius: number): string[] {
    return gridDisk(centerCell, radius);
  }
  
  /**
   * Get tiles intersecting with a polygon
   */
  getTilesIntersectingPolygon(polygon: GeoJSON.Polygon): string[] {
    const cells = new Set<string>();
    const coordinates = polygon.coordinates[0] as Array<[number, number]>;
    
    // Get bounding box of the polygon
    const lngs = coordinates.map(coord => coord[0]);
    const lats = coordinates.map(coord => coord[1]);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    
    // Sample points within the bounding box and check if they're inside the polygon
    const latStep = (maxLat - minLat) / 100;
    const lngStep = (maxLng - minLng) / 100;
    
    for (let lat = minLat; lat <= maxLat; lat += latStep) {
      for (let lng = minLng; lng <= maxLng; lng += lngStep) {
        if (this.isPointInPolygon([lng, lat], coordinates)) {
          const cell = this.getCell(lat, lng);
          cells.add(cell);
        }
      }
    }
    
    return Array.from(cells);
  }
  
  /**
   * Check if a point is inside a polygon using ray casting algorithm
   */
  private isPointInPolygon(point: [number, number], polygon: Array<[number, number]>): boolean {
    const [x, y] = point;
    let inside = false;
    
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [xi, yi] = polygon[i];
      const [xj, yj] = polygon[j];
      
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    
    return inside;
  }
  
  /**
   * Generate tile data for database insertion
   */
  generateTileData(cellId: string): {
    tile_id: string;
    h3_resolution: number;
    center_location: string;
    boundary_polygon: string;
  } {
    const center = this.getCellCenter(cellId);
    const boundary = this.getCellBoundary(cellId);
    
    // Close the polygon by adding first point at the end
    const closedBoundary = [...boundary, boundary[0]];
    
    return {
      tile_id: cellId,
      h3_resolution: this.resolution,
      center_location: `SRID=4326;POINT(${center.lng} ${center.lat})`,
      boundary_polygon: `SRID=4326;POLYGON((${closedBoundary.map(([lng, lat]) => `${lng} ${lat}`).join(', ')}})`
    };
  }
  
  /**
   * Generate and save tiles for a city
   */
  async generateCityGrid(cityName: string, bounds: CityBounds): Promise<number> {
    const supabase = getSupabase();
    const cells = this.getCellsInBounds(bounds);
    
    console.log(`Generating ${cells.length} tiles for ${cityName}...`);
    
    const tiles = cells.map(cell => this.generateTileData(cell));
    
    // Insert in batches to avoid overwhelming the database
    const batchSize = 100;
    let insertedCount = 0;
    
    for (let i = 0; i < tiles.length; i += batchSize) {
      const batch = tiles.slice(i, i + batchSize);
      const { error } = await supabase
        .from('digital_twin_tiles')
        .upsert(batch, { onConflict: 'tile_id' });
      
      if (error) {
        console.error(`Error inserting batch ${i / batchSize + 1}:`, error);
      } else {
        insertedCount += batch.length;
        console.log(`Inserted ${insertedCount}/${tiles.length} tiles`);
      }
    }
    
    return insertedCount;
  }
  
  /**
   * Get tile by location
   */
  async getTileByLocation(lat: number, lng: number): Promise<TileInfo | null> {
    const supabase = getSupabase();
    const cellId = this.getCell(lat, lng);
    
    const { data, error } = await supabase
      .from('digital_twin_tiles')
      .select('*')
      .eq('tile_id', cellId)
      .single();
    
    if (error || !data) {
      return null;
    }
    
    const center = this.getCellCenter(cellId);
    const boundary = this.getCellBoundary(cellId);
    
    return {
      tile_id: data.tile_id,
      h3_resolution: data.h3_resolution,
      center_location: center,
      boundary_polygon: boundary,
      nearest_stations: data.nearest_stations || [],
      hazard_score: data.hazard_score || 0,
      population_density: data.population_density || 0,
      elevation_avg: data.elevation_avg || 0
    };
  }
  
  /**
   * Get tiles in radius from a location
   */
  async getTilesInRadius(lat: number, lng: number, radiusKm: number): Promise<TileInfo[]> {
    const centerCell = this.getCell(lat, lng);
    
    // Convert km radius to hexagon rings (approximate)
    // Resolution 9: ~0.35km edge length
    const hexRadius = Math.ceil(radiusKm / 0.35);
    const cells = this.getCellsInRadius(centerCell, hexRadius);
    
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('digital_twin_tiles')
      .select('*')
      .in('tile_id', cells);
    
    if (error || !data) {
      return [];
    }
    
    return data.map(tile => ({
      tile_id: tile.tile_id,
      h3_resolution: tile.h3_resolution,
      center_location: this.getCellCenter(tile.tile_id),
      boundary_polygon: this.getCellBoundary(tile.tile_id),
      nearest_stations: tile.nearest_stations || [],
      hazard_score: tile.hazard_score || 0,
      population_density: tile.population_density || 0,
      elevation_avg: tile.elevation_avg || 0
    }));
  }
  
  /**
   * Update tile metadata
   */
  async updateTile(tileId: string, updates: {
    hazard_score?: number;
    population_density?: number;
    elevation_avg?: number;
    real_time_sensors?: any;
  }): Promise<boolean> {
    const supabase = getSupabase();
    const { error } = await supabase
      .from('digital_twin_tiles')
      .update({
        ...updates,
        last_updated: new Date().toISOString()
      })
      .eq('tile_id', tileId);
    
    return !error;
  }
  
  /**
   * Get tiles with high hazard scores
   */
  async getHighHazardTiles(minScore: number = 0.7): Promise<TileInfo[]> {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('digital_twin_tiles')
      .select('*')
      .gte('hazard_score', minScore)
      .order('hazard_score', { ascending: false });
    
    if (error || !data) {
      return [];
    }
    
    return data.map(tile => ({
      tile_id: tile.tile_id,
      h3_resolution: tile.h3_resolution,
      center_location: this.getCellCenter(tile.tile_id),
      boundary_polygon: this.getCellBoundary(tile.tile_id),
      nearest_stations: tile.nearest_stations || [],
      hazard_score: tile.hazard_score || 0,
      population_density: tile.population_density || 0,
      elevation_avg: tile.elevation_avg || 0
    }));
  }
  
  /**
   * Calculate distance between two cells (in km)
   */
  calculateCellDistance(cell1: string, cell2: string): number {
    const center1 = this.getCellCenter(cell1);
    const center2 = this.getCellCenter(cell2);
    
    return this.haversineDistance(
      center1.lat, center1.lng,
      center2.lat, center2.lng
    );
  }
  
  /**
   * Haversine distance formula
   */
  private haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }
}

// Export singleton instance
export const h3Grid = new H3GridEngine(9);

// Predefined city bounds for common cities
export const CITY_BOUNDS = {
  chandigarh: {
    north: 30.762,
    south: 30.704,
    east: 76.860,
    west: 76.730
  },
  delhi: {
    north: 28.88,
    south: 28.40,
    east: 77.35,
    west: 76.84
  },
  mumbai: {
    north: 19.27,
    south: 18.89,
    east: 72.98,
    west: 72.77
  },
  bangalore: {
    north: 13.14,
    south: 12.83,
    east: 77.78,
    west: 77.46
  }
};


