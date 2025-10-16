/**
 * ML Pipeline for Hazard Prediction
 * 
 * Orchestrates the machine learning workflow for predicting
 * floods, fires, storms, and other hazards at the tile level.
 */

import { getSupabase } from './supabase';
import { h3Grid } from './h3-grid';
import { weatherService } from './weather-service';

export interface HazardPrediction {
  tile_id: string;
  hazard_type: 'flood' | 'fire' | 'storm' | 'earthquake';
  probability: number;
  predicted_start: string;
  predicted_end: string;
  confidence: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  affected_area: any;
  metadata: any;
}

export interface WeatherFeatures {
  temperature: number;
  precipitation: number;
  humidity: number;
  wind_speed: number;
  wind_direction: number;
  pressure: number;
}

/**
 * ML Pipeline Engine
 */
export class MLPipelineEngine {
  private modelVersion = 'v1.0';
  
  /**
   * Run prediction pipeline for all tiles in a city
   */
  async runPredictionPipeline(cityName: string): Promise<number> {
    console.log(`[ML Pipeline] Starting prediction pipeline for ${cityName}...`);
    
    try {
      const supabase = getSupabase();
      
      // Get all tiles for the city
      const { data: tiles } = await supabase
        .from('digital_twin_tiles')
        .select('tile_id, center_location');
      
      if (!tiles || tiles.length === 0) {
        console.log('[ML Pipeline] No tiles found');
        return 0;
      }
      
      console.log(`[ML Pipeline] Processing ${tiles.length} tiles...`);
      
      let predictionsCreated = 0;
      
      // Process in batches to avoid overwhelming the system
      const batchSize = 50;
      for (let i = 0; i < tiles.length; i += batchSize) {
        const batch = tiles.slice(i, i + batchSize);
        const batchPredictions = await this.processTileBatch(batch);
        predictionsCreated += batchPredictions.length;
        
        // Save predictions
        if (batchPredictions.length > 0) {
          await this.savePredictions(batchPredictions);
        }
        
        console.log(`[ML Pipeline] Processed ${Math.min(i + batchSize, tiles.length)}/${tiles.length} tiles`);
      }
      
      console.log(`[ML Pipeline] Created ${predictionsCreated} predictions`);
      
      return predictionsCreated;
      
    } catch (error) {
      console.error('[ML Pipeline] Error:', error);
      return 0;
    }
  }
  
  /**
   * Process a batch of tiles
   */
  private async processTileBatch(
    tiles: Array<{ tile_id: string; center_location: any }>
  ): Promise<HazardPrediction[]> {
    const predictions: HazardPrediction[] = [];
    
    for (const tile of tiles) {
      const center = h3Grid.getCellCenter(tile.tile_id);
      
      // Get weather features for this tile
      const weatherFeatures = await this.getWeatherFeatures(center.lat, center.lng);
      
      if (!weatherFeatures) continue;
      
      // Run prediction models
      const floodPred = await this.predictFlood(tile.tile_id, weatherFeatures);
      const firePred = await this.predictFire(tile.tile_id, weatherFeatures);
      const stormPred = await this.predictStorm(tile.tile_id, weatherFeatures);
      
      // Add predictions with significant probability
      if (floodPred && floodPred.probability > 0.1) {
        predictions.push(floodPred);
      }
      if (firePred && firePred.probability > 0.1) {
        predictions.push(firePred);
      }
      if (stormPred && stormPred.probability > 0.1) {
        predictions.push(stormPred);
      }
    }
    
    return predictions;
  }
  
  /**
   * Get weather features for a location
   */
  private async getWeatherFeatures(lat: number, lng: number): Promise<WeatherFeatures | null> {
    try {
      const weather = await weatherService.getCurrentWeather(lat, lng);
      
      return {
        temperature: weather.temperature,
        precipitation: weather.precipitation || 0,
        humidity: weather.humidity || 50,
        wind_speed: weather.wind_speed || 0,
        wind_direction: weather.wind_direction || 0,
        pressure: weather.pressure || 1013.25
      };
    } catch (error) {
      console.error('Error fetching weather:', error);
      return null;
    }
  }
  
  /**
   * Predict flood risk for a tile
   */
  private async predictFlood(
    tileId: string,
    weather: WeatherFeatures
  ): Promise<HazardPrediction | null> {
    // Simple rule-based model (replace with actual ML model)
    const { precipitation, humidity, pressure } = weather;
    
    let probability = 0.0;
    
    // Heavy rainfall increases flood risk
    if (precipitation > 50) probability += 0.5;
    else if (precipitation > 30) probability += 0.3;
    else if (precipitation > 15) probability += 0.15;
    
    // High humidity indicates saturated conditions
    if (humidity > 90) probability += 0.2;
    else if (humidity > 80) probability += 0.1;
    
    // Low pressure indicates storm systems
    if (pressure < 1000) probability += 0.15;
    else if (pressure < 1005) probability += 0.1;
    
    probability = Math.min(1.0, probability);
    
    if (probability < 0.1) return null;
    
    const severity = this.getSeverity(probability);
    const confidence = 0.7; // Base confidence for rule-based model
    
    const now = new Date();
    const predictedStart = new Date(now.getTime() + 2 * 3600000); // 2 hours from now
    const predictedEnd = new Date(now.getTime() + 12 * 3600000); // 12 hours from now
    
    return {
      tile_id: tileId,
      hazard_type: 'flood',
      probability,
      predicted_start: predictedStart.toISOString(),
      predicted_end: predictedEnd.toISOString(),
      confidence,
      severity,
      affected_area: null,
      metadata: {
        precipitation_mm: precipitation,
        humidity_percent: humidity,
        pressure_hpa: pressure
      }
    };
  }
  
  /**
   * Predict fire risk for a tile
   */
  private async predictFire(
    tileId: string,
    weather: WeatherFeatures
  ): Promise<HazardPrediction | null> {
    const { temperature, humidity, wind_speed } = weather;
    
    let probability = 0.0;
    
    // High temperature increases fire risk
    if (temperature > 40) probability += 0.3;
    else if (temperature > 35) probability += 0.2;
    else if (temperature > 30) probability += 0.1;
    
    // Low humidity increases fire risk
    if (humidity < 20) probability += 0.3;
    else if (humidity < 30) probability += 0.2;
    else if (humidity < 40) probability += 0.1;
    
    // High wind speed increases fire spread risk
    if (wind_speed > 15) probability += 0.2;
    else if (wind_speed > 10) probability += 0.1;
    
    probability = Math.min(1.0, probability);
    
    if (probability < 0.1) return null;
    
    const severity = this.getSeverity(probability);
    const confidence = 0.65;
    
    const now = new Date();
    const predictedStart = new Date(now.getTime() + 1 * 3600000);
    const predictedEnd = new Date(now.getTime() + 8 * 3600000);
    
    return {
      tile_id: tileId,
      hazard_type: 'fire',
      probability,
      predicted_start: predictedStart.toISOString(),
      predicted_end: predictedEnd.toISOString(),
      confidence,
      severity,
      affected_area: null,
      metadata: {
        temperature_c: temperature,
        humidity_percent: humidity,
        wind_speed_ms: wind_speed
      }
    };
  }
  
  /**
   * Predict storm risk for a tile
   */
  private async predictStorm(
    tileId: string,
    weather: WeatherFeatures
  ): Promise<HazardPrediction | null> {
    const { wind_speed, pressure, precipitation } = weather;
    
    let probability = 0.0;
    
    // High wind speed
    if (wind_speed > 20) probability += 0.4;
    else if (wind_speed > 15) probability += 0.25;
    else if (wind_speed > 10) probability += 0.1;
    
    // Low pressure
    if (pressure < 995) probability += 0.4;
    else if (pressure < 1000) probability += 0.25;
    else if (pressure < 1005) probability += 0.1;
    
    // Heavy precipitation
    if (precipitation > 30) probability += 0.2;
    
    probability = Math.min(1.0, probability);
    
    if (probability < 0.1) return null;
    
    const severity = this.getSeverity(probability);
    const confidence = 0.75;
    
    const now = new Date();
    const predictedStart = new Date(now.getTime() + 1 * 3600000);
    const predictedEnd = new Date(now.getTime() + 6 * 3600000);
    
    return {
      tile_id: tileId,
      hazard_type: 'storm',
      probability,
      predicted_start: predictedStart.toISOString(),
      predicted_end: predictedEnd.toISOString(),
      confidence,
      severity,
      affected_area: null,
      metadata: {
        wind_speed_ms: wind_speed,
        pressure_hpa: pressure,
        precipitation_mm: precipitation
      }
    };
  }
  
  /**
   * Determine severity from probability
   */
  private getSeverity(probability: number): 'low' | 'medium' | 'high' | 'critical' {
    if (probability >= 0.8) return 'critical';
    if (probability >= 0.6) return 'high';
    if (probability >= 0.4) return 'medium';
    return 'low';
  }
  
  /**
   * Save predictions to database
   */
  private async savePredictions(predictions: HazardPrediction[]): Promise<void> {
    const supabase = getSupabase();
    
    const records = predictions.map(pred => ({
      tile_id: pred.tile_id,
      hazard_type: pred.hazard_type,
      probability: pred.probability,
      predicted_start: pred.predicted_start,
      predicted_end: pred.predicted_end,
      confidence: pred.confidence,
      severity: pred.severity,
      affected_area: pred.affected_area,
      metadata: pred.metadata,
      model_version: this.modelVersion
    }));
    
    const { error } = await supabase
      .from('hazard_predictions')
      .insert(records);
    
    if (error) {
      console.error('Error saving predictions:', error);
    }
  }
  
  /**
   * Get latest predictions for a tile
   */
  async getLatestPredictions(tileId: string): Promise<HazardPrediction[]> {
    const supabase = getSupabase();
    
    const { data, error } = await supabase
      .from('hazard_predictions')
      .select('*')
      .eq('tile_id', tileId)
      .gte('predicted_end', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(10);
    
    if (error || !data) {
      return [];
    }
    
    return data;
  }
  
  /**
   * Get high-risk tiles
   */
  async getHighRiskTiles(
    hazardType?: string,
    minProbability: number = 0.5
  ): Promise<Array<{ tile_id: string; max_probability: number; hazard_types: string[] }>> {
    const supabase = getSupabase();
    
    let query = supabase
      .from('hazard_predictions')
      .select('tile_id, hazard_type, probability')
      .gte('probability', minProbability)
      .gte('predicted_end', new Date().toISOString());
    
    if (hazardType) {
      query = query.eq('hazard_type', hazardType);
    }
    
    const { data, error } = await query;
    
    if (error || !data) {
      return [];
    }
    
    // Group by tile_id
    const tileMap = new Map<string, { max_probability: number; hazard_types: Set<string> }>();
    
    for (const pred of data) {
      const existing = tileMap.get(pred.tile_id);
      if (!existing) {
        tileMap.set(pred.tile_id, {
          max_probability: pred.probability,
          hazard_types: new Set([pred.hazard_type])
        });
      } else {
        existing.max_probability = Math.max(existing.max_probability, pred.probability);
        existing.hazard_types.add(pred.hazard_type);
      }
    }
    
    return Array.from(tileMap.entries()).map(([tile_id, info]) => ({
      tile_id,
      max_probability: info.max_probability,
      hazard_types: Array.from(info.hazard_types)
    }));
  }
}

// Export singleton instance
export const mlPipeline = new MLPipelineEngine();


