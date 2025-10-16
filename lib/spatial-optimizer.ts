/**
 * Spatial Optimization Engine
 * 
 * Optimizes tile-based spatial lookups for disaster simulation and evacuation routing
 * using H3 hexagonal grid system with efficient indexing and caching.
 */

import { h3Grid } from './h3-grid';
import { simulationWorkerManager } from './worker-manager';

// ===== SPATIAL INDEX TYPES =====

export interface SpatialIndex {
  tileId: string;
  centerLat: number;
  centerLng: number;
  resolution: number;
  bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  };
  metadata: {
    population: number;
    buildingDensity: number;
    elevation: number;
    slope: number;
    drainageCapacity: number;
    fuelType?: string;
    soilType?: string;
  };
}

export interface SpatialQuery {
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  resolution?: number;
  filters?: {
    minPopulation?: number;
    maxElevation?: number;
    fuelTypes?: string[];
    soilTypes?: string[];
  };
}

export interface SpatialQueryResult {
  tiles: SpatialIndex[];
  totalTiles: number;
  processingTime: number;
  cacheHit: boolean;
}

// ===== SPATIAL OPTIMIZER CLASS =====

export class SpatialOptimizer {
  private spatialCache = new Map<string, SpatialIndex[]>();
  private queryCache = new Map<string, SpatialQueryResult>();
  private indexCache = new Map<string, SpatialIndex>();
  private cacheStats = {
    hits: 0,
    misses: 0,
    evictions: 0
  };
  private maxCacheSize = 1000;
  private cacheExpiry = 5 * 60 * 1000; // 5 minutes

  // ===== TILE INDEXING =====

  /**
   * Build spatial index for a region
   */
  async buildSpatialIndex(
    bounds: { north: number; south: number; east: number; west: number },
    resolution: number = 9
  ): Promise<SpatialIndex[]> {
    const cacheKey = `index_${resolution}_${JSON.stringify(bounds)}`;
    
    // Check cache first
    if (this.spatialCache.has(cacheKey)) {
      this.cacheStats.hits++;
      return this.spatialCache.get(cacheKey)!;
    }

    this.cacheStats.misses++;

    try {
      // Use Web Worker for intensive calculations
      const result = await simulationWorkerManager.optimizeTileLookups({
        centerLat: (bounds.north + bounds.south) / 2,
        centerLng: (bounds.east + bounds.west) / 2,
        radiusKm: this.calculateRadiusFromBounds(bounds),
        resolution
      });

      if (!result.success) {
        throw new Error(result.error || 'Tile lookup failed');
      }

      // Build spatial index from worker result
      const spatialIndex: SpatialIndex[] = result.result.tiles.map((tile: any) => ({
        tileId: tile.tileId,
        centerLat: tile.centerLat,
        centerLng: tile.centerLng,
        resolution,
        bounds: this.calculateTileBounds(tile.centerLat, tile.centerLng, resolution),
        metadata: {
          population: 0, // Will be populated from database
          buildingDensity: 0,
          elevation: 0,
          slope: 0,
          drainageCapacity: 0
        }
      }));

      // Populate metadata from database
      await this.populateTileMetadata(spatialIndex);

      // Cache the result
      this.cacheSpatialIndex(cacheKey, spatialIndex);

      return spatialIndex;
    } catch (error) {
      console.error('[SpatialOptimizer] Build spatial index error:', error);
      throw error;
    }
  }

  /**
   * Query tiles within radius with filters
   */
  async queryTilesInRadius(query: SpatialQuery): Promise<SpatialQueryResult> {
    const cacheKey = this.generateQueryCacheKey(query);
    
    // Check query cache
    if (this.queryCache.has(cacheKey)) {
      const cached = this.queryCache.get(cacheKey)!;
      if (Date.now() - cached.processingTime < this.cacheExpiry) {
        this.cacheStats.hits++;
        return { ...cached, cacheHit: true };
      }
    }

    this.cacheStats.misses++;

    const startTime = performance.now();

    try {
      // Use Web Worker for spatial calculations
      const result = await simulationWorkerManager.optimizeTileLookups({
        centerLat: query.centerLat,
        centerLng: query.centerLng,
        radiusKm: query.radiusKm,
        resolution: query.resolution || 9
      });

      if (!result.success) {
        throw new Error(result.error || 'Spatial query failed');
      }

      // Get tile indices
      const tileIds = result.result.tiles.map((tile: any) => tile.tileId);
      const tileIndices = await this.getTileIndices(tileIds);

      // Apply filters
      const filteredTiles = this.applyFilters(tileIndices, query.filters);

      const processingTime = performance.now() - startTime;

      const queryResult: SpatialQueryResult = {
        tiles: filteredTiles,
        totalTiles: filteredTiles.length,
        processingTime,
        cacheHit: false
      };

      // Cache the result
      this.cacheQueryResult(cacheKey, queryResult);

      return queryResult;
    } catch (error) {
      console.error('[SpatialOptimizer] Query tiles error:', error);
      throw error;
    }
  }

  /**
   * Find tiles affected by disaster zone
   */
  async findAffectedTiles(
    disasterZone: GeoJSON.Polygon,
    resolution: number = 9
  ): Promise<SpatialIndex[]> {
    try {
      // Calculate bounding box of disaster zone
      const bounds = this.calculatePolygonBounds(disasterZone);
      
      // Query tiles in bounding box
      const queryResult = await this.queryTilesInRadius({
        centerLat: (bounds.north + bounds.south) / 2,
        centerLng: (bounds.east + bounds.west) / 2,
        radiusKm: this.calculateRadiusFromBounds(bounds),
        resolution
      });

      // Filter tiles that intersect with disaster zone
      const affectedTiles = queryResult.tiles.filter(tile => 
        this.tileIntersectsPolygon(tile, disasterZone)
      );

      return affectedTiles;
    } catch (error) {
      console.error('[SpatialOptimizer] Find affected tiles error:', error);
      throw error;
    }
  }

  /**
   * Find nearest tiles to a point
   */
  async findNearestTiles(
    centerLat: number,
    centerLng: number,
    count: number = 5,
    resolution: number = 9
  ): Promise<SpatialIndex[]> {
    try {
      // Start with small radius and expand if needed
      let radiusKm = 1;
      let tiles: SpatialIndex[] = [];

      while (tiles.length < count && radiusKm <= 50) {
        const queryResult = await this.queryTilesInRadius({
          centerLat,
          centerLng,
          radiusKm,
          resolution
        });

        tiles = queryResult.tiles;
        radiusKm *= 2;
      }

      // Sort by distance and return requested count
      return tiles
        .sort((a, b) => {
          const distA = this.calculateDistance(centerLat, centerLng, a.centerLat, a.centerLng);
          const distB = this.calculateDistance(centerLat, centerLng, b.centerLat, b.centerLng);
          return distA - distB;
        })
        .slice(0, count);
    } catch (error) {
      console.error('[SpatialOptimizer] Find nearest tiles error:', error);
      throw error;
    }
  }

  // ===== CACHING METHODS =====

  private cacheSpatialIndex(key: string, index: SpatialIndex[]): void {
    if (this.spatialCache.size >= this.maxCacheSize) {
      this.evictOldestCacheEntry();
    }

    this.spatialCache.set(key, {
      ...index,
      timestamp: Date.now()
    } as any);
  }

  private cacheQueryResult(key: string, result: SpatialQueryResult): void {
    if (this.queryCache.size >= this.maxCacheSize) {
      this.evictOldestQueryCacheEntry();
    }

    this.queryCache.set(key, {
      ...result,
      timestamp: Date.now()
    } as any);
  }

  private evictOldestCacheEntry(): void {
    const oldestKey = this.spatialCache.keys().next().value;
    if (oldestKey) {
      this.spatialCache.delete(oldestKey);
      this.cacheStats.evictions++;
    }
  }

  private evictOldestQueryCacheEntry(): void {
    const oldestKey = this.queryCache.keys().next().value;
    if (oldestKey) {
      this.queryCache.delete(oldestKey);
      this.cacheStats.evictions++;
    }
  }

  // ===== UTILITY METHODS =====

  private generateQueryCacheKey(query: SpatialQuery): string {
    return `query_${query.centerLat}_${query.centerLng}_${query.radiusKm}_${query.resolution || 9}_${JSON.stringify(query.filters || {})}`;
  }

  private calculateRadiusFromBounds(bounds: { north: number; south: number; east: number; west: number }): number {
    const latDiff = bounds.north - bounds.south;
    const lngDiff = bounds.east - bounds.west;
    return Math.max(latDiff * 111, lngDiff * 111 * Math.cos((bounds.north + bounds.south) / 2 * Math.PI / 180)) / 2;
  }

  private calculateTileBounds(lat: number, lng: number, resolution: number): {
    north: number;
    south: number;
    east: number;
    west: number;
  } {
    // Simplified tile bounds calculation
    const tileSize = 0.01; // Approximate tile size in degrees
    return {
      north: lat + tileSize / 2,
      south: lat - tileSize / 2,
      east: lng + tileSize / 2,
      west: lng - tileSize / 2
    };
  }

  private calculatePolygonBounds(polygon: GeoJSON.Polygon): {
    north: number;
    south: number;
    east: number;
    west: number;
  } {
    const coordinates = polygon.coordinates[0];
    let north = -90, south = 90, east = -180, west = 180;

    for (const [lng, lat] of coordinates) {
      north = Math.max(north, lat);
      south = Math.min(south, lat);
      east = Math.max(east, lng);
      west = Math.min(west, lng);
    }

    return { north, south, east, west };
  }

  private tileIntersectsPolygon(tile: SpatialIndex, polygon: GeoJSON.Polygon): boolean {
    // Simplified intersection check
    // In production, use proper geometric intersection algorithms
    const tileBounds = tile.bounds;
    const polygonBounds = this.calculatePolygonBounds(polygon);

    return !(
      tileBounds.east < polygonBounds.west ||
      tileBounds.west > polygonBounds.east ||
      tileBounds.north < polygonBounds.south ||
      tileBounds.south > polygonBounds.north
    );
  }

  private calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private async populateTileMetadata(tiles: SpatialIndex[]): Promise<void> {
    try {
      // In production, this would query the database for tile metadata
      // For now, generate random data for demonstration
      for (const tile of tiles) {
        tile.metadata = {
          population: Math.floor(Math.random() * 1000),
          buildingDensity: Math.floor(Math.random() * 100),
          elevation: Math.floor(Math.random() * 500),
          slope: Math.floor(Math.random() * 30),
          drainageCapacity: Math.floor(Math.random() * 100),
          fuelType: ['dry_grass', 'forest', 'urban', 'agricultural'][Math.floor(Math.random() * 4)],
          soilType: ['rock', 'firm_soil', 'soft_soil', 'liquefaction'][Math.floor(Math.random() * 4)]
        };
      }
    } catch (error) {
      console.error('[SpatialOptimizer] Populate metadata error:', error);
    }
  }

  async getTileIndices(tileIds: string[]): Promise<SpatialIndex[]> {
    const indices: SpatialIndex[] = [];

    for (const tileId of tileIds) {
      if (this.indexCache.has(tileId)) {
        indices.push(this.indexCache.get(tileId)!);
      } else {
        // In production, this would query the database
        const index: SpatialIndex = {
          tileId,
          centerLat: 0,
          centerLng: 0,
          resolution: 9,
          bounds: { north: 0, south: 0, east: 0, west: 0 },
          metadata: {
            population: 0,
            buildingDensity: 0,
            elevation: 0,
            slope: 0,
            drainageCapacity: 0
          }
        };
        this.indexCache.set(tileId, index);
        indices.push(index);
      }
    }

    return indices;
  }

  applyFilters(tiles: SpatialIndex[], filters?: SpatialQuery['filters']): SpatialIndex[] {
    if (!filters) return tiles;

    return tiles.filter(tile => {
      if (filters.minPopulation && tile.metadata.population < filters.minPopulation) {
        return false;
      }
      if (filters.maxElevation && tile.metadata.elevation > filters.maxElevation) {
        return false;
      }
      if (filters.fuelTypes && tile.metadata.fuelType && !filters.fuelTypes.includes(tile.metadata.fuelType)) {
        return false;
      }
      if (filters.soilTypes && tile.metadata.soilType && !filters.soilTypes.includes(tile.metadata.soilType)) {
        return false;
      }
      return true;
    });
  }

  // ===== PERFORMANCE MONITORING =====

  getCacheStats(): typeof this.cacheStats & {
    hitRate: number;
    cacheSize: number;
    queryCacheSize: number;
  } {
    const totalRequests = this.cacheStats.hits + this.cacheStats.misses;
    return {
      ...this.cacheStats,
      hitRate: totalRequests > 0 ? this.cacheStats.hits / totalRequests : 0,
      cacheSize: this.spatialCache.size,
      queryCacheSize: this.queryCache.size
    };
  }

  clearCache(): void {
    this.spatialCache.clear();
    this.queryCache.clear();
    this.indexCache.clear();
    this.cacheStats = { hits: 0, misses: 0, evictions: 0 };
  }

  // ===== BATCH OPERATIONS =====

  /**
   * Process multiple spatial queries in parallel
   */
  async batchSpatialQueries(queries: SpatialQuery[]): Promise<SpatialQueryResult[]> {
    const results = await Promise.all(
      queries.map(query => this.queryTilesInRadius(query))
    );
    return results;
  }

  /**
   * Find affected tiles for multiple disaster zones
   */
  async batchFindAffectedTiles(
    disasterZones: Array<{ zone: GeoJSON.Polygon; resolution?: number }>
  ): Promise<SpatialIndex[][]> {
    const results = await Promise.all(
      disasterZones.map(({ zone, resolution }) => 
        this.findAffectedTiles(zone, resolution)
      )
    );
    return results;
  }
}

// ===== SINGLETON INSTANCE =====

export const spatialOptimizer = new SpatialOptimizer();

// ===== PERFORMANCE OPTIMIZATION =====

export class SpatialPerformanceOptimizer {
  private spatialOptimizer: SpatialOptimizer;
  private workerManager: typeof simulationWorkerManager;

  constructor() {
    this.spatialOptimizer = spatialOptimizer;
    this.workerManager = simulationWorkerManager;
  }

  /**
   * Optimize spatial queries using Web Workers
   */
  async optimizedSpatialQuery(query: SpatialQuery): Promise<SpatialQueryResult> {
    const startTime = performance.now();

    try {
      // Use Web Worker for intensive spatial calculations
      const workerResult = await this.workerManager.optimizeTileLookups({
        centerLat: query.centerLat,
        centerLng: query.centerLng,
        radiusKm: query.radiusKm,
        resolution: query.resolution || 9
      });

      if (!workerResult.success) {
        throw new Error(workerResult.error || 'Spatial query failed');
      }

      // Process results
      const tiles = await this.spatialOptimizer.getTileIndices(
        workerResult.result.tiles.map((t: any) => t.tileId)
      );

      const filteredTiles = this.spatialOptimizer.applyFilters(tiles, query.filters);

      const processingTime = performance.now() - startTime;

      return {
        tiles: filteredTiles,
        totalTiles: filteredTiles.length,
        processingTime,
        cacheHit: false
      };
    } catch (error) {
      console.error('[SpatialPerformanceOptimizer] Optimized query error:', error);
      throw error;
    }
  }

  /**
   * Batch optimize multiple spatial queries
   */
  async batchOptimizedQueries(queries: SpatialQuery[]): Promise<SpatialQueryResult[]> {
    const results = await Promise.all(
      queries.map(query => this.optimizedSpatialQuery(query))
    );
    return results;
  }
}

export const spatialPerformanceOptimizer = new SpatialPerformanceOptimizer();
