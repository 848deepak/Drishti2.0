/**
 * Weather Service for Multi-Hazard Emergency Response Platform
 * 
 * Integrates with OpenWeatherMap API to provide real-time weather data
 * for AI prediction models and emergency response coordination.
 */

import { getSupabase } from './supabase';

// ===== TYPE DEFINITIONS =====

export interface WeatherData {
  temperature: number;        // Celsius
  humidity: number;          // Percentage (0-100)
  pressure: number;          // hPa
  wind_speed: number;        // m/s
  wind_direction: number;    // degrees (0-360)
  visibility: number;        // meters
  cloud_cover: number;       // percentage (0-100)
  precipitation: number;     // mm/hour
  uv_index: number;          // 0-11+
  timestamp: string;         // ISO timestamp
  location: {
    lat: number;
    lng: number;
    city?: string;
    country?: string;
  };
}

export interface WeatherForecast {
  current: WeatherData;
  hourly: WeatherData[];
  daily: {
    date: string;
    min_temp: number;
    max_temp: number;
    precipitation_probability: number;
    weather_conditions: string;
  }[];
  alerts: WeatherAlert[];
}

export interface WeatherAlert {
  id: string;
  type: 'storm' | 'flood' | 'fire' | 'extreme_heat' | 'extreme_cold' | 'other';
  severity: 'minor' | 'moderate' | 'severe' | 'extreme';
  title: string;
  description: string;
  start_time: string;
  end_time: string;
  affected_area: {
    lat: number;
    lng: number;
    radius: number; // meters
  };
}

export interface WeatherCacheEntry {
  location: { lat: number; lng: number };
  data: WeatherData;
  expires_at: string;
}

// ===== WEATHER SERVICE CLASS =====

export class WeatherService {
  private apiKey: string;
  private baseUrl = 'https://api.openweathermap.org/data/2.5';
  private cacheTimeout = 10 * 60 * 1000; // 10 minutes
  private forecastCacheTimeout = 60 * 60 * 1000; // 1 hour
  
  constructor() {
    this.apiKey = process.env.OPENWEATHER_API_KEY || '';
    if (!this.apiKey) {
      console.warn('OpenWeatherMap API key not found. Weather data will be mocked.');
    }
  }
  
  /**
   * Get current weather data for a location
   */
  async getCurrentWeather(lat: number, lng: number): Promise<WeatherData> {
    try {
      // Check cache first
      const cached = await this.getCachedWeather(lat, lng);
      if (cached) {
        return cached;
      }
      
      if (!this.apiKey) {
        return this.getMockWeatherData(lat, lng);
      }
      
      // Fetch from API
      const response = await fetch(
        `${this.baseUrl}/weather?lat=${lat}&lon=${lng}&appid=${this.apiKey}&units=metric`
      );
      
      if (!response.ok) {
        throw new Error(`Weather API error: ${response.status}`);
      }
      
      const data = await response.json();
      const weatherData = this.transformWeatherData(data, lat, lng);
      
      // Cache the result
      await this.cacheWeatherData(lat, lng, weatherData);
      
      return weatherData;
      
    } catch (error) {
      console.error('Failed to fetch weather data:', error);
      return this.getMockWeatherData(lat, lng);
    }
  }
  
  /**
   * Get weather forecast for a location
   */
  async getWeatherForecast(lat: number, lng: number): Promise<WeatherForecast> {
    try {
      if (!this.apiKey) {
        return this.getMockWeatherForecast(lat, lng);
      }
      
      // Fetch current weather and forecast
      const [currentResponse, forecastResponse] = await Promise.all([
        fetch(`${this.baseUrl}/weather?lat=${lat}&lon=${lng}&appid=${this.apiKey}&units=metric`),
        fetch(`${this.baseUrl}/forecast?lat=${lat}&lon=${lng}&appid=${this.apiKey}&units=metric`)
      ]);
      
      if (!currentResponse.ok || !forecastResponse.ok) {
        throw new Error('Weather forecast API error');
      }
      
      const [currentData, forecastData] = await Promise.all([
        currentResponse.json(),
        forecastResponse.json()
      ]);
      
      const current = this.transformWeatherData(currentData, lat, lng);
      const hourly = this.transformForecastData(forecastData.list || []);
      const daily = this.aggregateDailyForecast(forecastData.list || []);
      const alerts = await this.getWeatherAlerts(lat, lng);
      
      return {
        current,
        hourly: hourly.slice(0, 24), // Next 24 hours
        daily: daily.slice(0, 7),    // Next 7 days
        alerts
      };
      
    } catch (error) {
      console.error('Failed to fetch weather forecast:', error);
      return this.getMockWeatherForecast(lat, lng);
    }
  }
  
  /**
   * Get weather alerts for a location
   */
  async getWeatherAlerts(lat: number, lng: number): Promise<WeatherAlert[]> {
    try {
      if (!this.apiKey) {
        return this.getMockWeatherAlerts(lat, lng);
      }
      
      const response = await fetch(
        `${this.baseUrl}/onecall?lat=${lat}&lon=${lng}&appid=${this.apiKey}&exclude=minutely,current,hourly,daily`
      );
      
      if (!response.ok) {
        throw new Error('Weather alerts API error');
      }
      
      const data = await response.json();
      return this.transformWeatherAlerts(data.alerts || [], lat, lng);
      
    } catch (error) {
      console.error('Failed to fetch weather alerts:', error);
      return this.getMockWeatherAlerts(lat, lng);
    }
  }
  
  /**
   * Get weather data for multiple locations (batch request)
   */
  async getBatchWeatherData(locations: Array<{ lat: number; lng: number }>): Promise<WeatherData[]> {
    const results = await Promise.allSettled(
      locations.map(loc => this.getCurrentWeather(loc.lat, loc.lng))
    );
    
    return results
      .filter((result): result is PromiseFulfilledResult<WeatherData> => result.status === 'fulfilled')
      .map(result => result.value);
  }
  
  /**
   * Check if weather conditions are suitable for emergency response
   */
  analyzeWeatherForEmergency(weather: WeatherData): {
    suitable: boolean;
    concerns: string[];
    recommendations: string[];
  } {
    const concerns: string[] = [];
    const recommendations: string[] = [];
    
    // Check wind conditions
    if (weather.wind_speed > 15) {
      concerns.push('High wind speeds may affect aerial operations');
      recommendations.push('Consider ground-based response teams');
    }
    
    // Check visibility
    if (weather.visibility < 1000) {
      concerns.push('Poor visibility may impact search and rescue');
      recommendations.push('Use GPS and radio communication');
    }
    
    // Check precipitation
    if (weather.precipitation > 5) {
      concerns.push('Heavy rain may cause flooding and road closures');
      recommendations.push('Monitor flood risk and prepare alternative routes');
    }
    
    // Check temperature extremes
    if (weather.temperature > 40 || weather.temperature < -10) {
      concerns.push('Extreme temperatures may affect responder safety');
      recommendations.push('Ensure proper protective equipment');
    }
    
    // Check UV index
    if (weather.uv_index > 8) {
      concerns.push('High UV index requires sun protection');
      recommendations.push('Use sunscreen and protective clothing');
    }
    
    return {
      suitable: concerns.length === 0,
      concerns,
      recommendations
    };
  }
  
  // ===== PRIVATE METHODS =====
  
  private async getCachedWeather(lat: number, lng: number): Promise<WeatherData | null> {
    try {
      const supabase = getSupabase();
      const { data, error } = await supabase
        .from('weather_cache')
        .select('*')
        .eq('location', `SRID=4326;POINT(${lng} ${lat})`)
        .gt('expires_at', new Date().toISOString())
        .single();
      
      if (error || !data) return null;
      
      return data.weather_data as WeatherData;
    } catch (error) {
      return null;
    }
  }
  
  private async cacheWeatherData(lat: number, lng: number, weatherData: WeatherData): Promise<void> {
    try {
      const supabase = getSupabase();
      const expiresAt = new Date(Date.now() + this.cacheTimeout);
      
      await supabase.from('weather_cache').upsert({
        location: `SRID=4326;POINT(${lng} ${lat})`,
        weather_data: weatherData,
        expires_at: expiresAt.toISOString()
      });
    } catch (error) {
      console.error('Failed to cache weather data:', error);
    }
  }
  
  private transformWeatherData(apiData: any, lat: number, lng: number): WeatherData {
    return {
      temperature: apiData.main?.temp || 0,
      humidity: apiData.main?.humidity || 0,
      pressure: apiData.main?.pressure || 0,
      wind_speed: apiData.wind?.speed || 0,
      wind_direction: apiData.wind?.deg || 0,
      visibility: apiData.visibility || 0,
      cloud_cover: apiData.clouds?.all || 0,
      precipitation: apiData.rain?.['1h'] || apiData.snow?.['1h'] || 0,
      uv_index: 0, // Will be filled by onecall API
      timestamp: new Date().toISOString(),
      location: {
        lat,
        lng,
        city: apiData.name,
        country: apiData.sys?.country
      }
    };
  }
  
  private transformForecastData(forecastList: any[]): WeatherData[] {
    return forecastList.map(item => ({
      temperature: item.main?.temp || 0,
      humidity: item.main?.humidity || 0,
      pressure: item.main?.pressure || 0,
      wind_speed: item.wind?.speed || 0,
      wind_direction: item.wind?.deg || 0,
      visibility: item.visibility || 0,
      cloud_cover: item.clouds?.all || 0,
      precipitation: item.rain?.['3h'] || item.snow?.['3h'] || 0,
      uv_index: 0,
      timestamp: item.dt_txt || new Date().toISOString(),
      location: {
        lat: item.coord?.lat || 0,
        lng: item.coord?.lon || 0
      }
    }));
  }
  
  private aggregateDailyForecast(forecastList: any[]): any[] {
    const dailyMap = new Map<string, any>();
    
    forecastList.forEach(item => {
      const date = item.dt_txt?.split(' ')[0] || new Date().toISOString().split('T')[0];
      
      if (!dailyMap.has(date)) {
        dailyMap.set(date, {
          date,
          min_temp: item.main?.temp || 0,
          max_temp: item.main?.temp || 0,
          precipitation_probability: 0,
          weather_conditions: item.weather?.[0]?.description || 'unknown'
        });
      } else {
        const existing = dailyMap.get(date);
        existing.min_temp = Math.min(existing.min_temp, item.main?.temp || 0);
        existing.max_temp = Math.max(existing.max_temp, item.main?.temp || 0);
        if (item.rain || item.snow) {
          existing.precipitation_probability = Math.max(existing.precipitation_probability, 0.5);
        }
      }
    });
    
    return Array.from(dailyMap.values());
  }
  
  private transformWeatherAlerts(alerts: any[], lat: number, lng: number): WeatherAlert[] {
    return alerts.map(alert => ({
      id: alert.id || Math.random().toString(36).substr(2, 9),
      type: this.mapAlertType(alert.event),
      severity: this.mapAlertSeverity(alert.severity),
      title: alert.event || 'Weather Alert',
      description: alert.description || '',
      start_time: new Date(alert.start * 1000).toISOString(),
      end_time: new Date(alert.end * 1000).toISOString(),
      affected_area: {
        lat,
        lng,
        radius: 50000 // Default 50km radius
      }
    }));
  }
  
  private mapAlertType(event: string): WeatherAlert['type'] {
    const eventLower = event.toLowerCase();
    if (eventLower.includes('storm') || eventLower.includes('thunderstorm')) return 'storm';
    if (eventLower.includes('flood')) return 'flood';
    if (eventLower.includes('fire')) return 'fire';
    if (eventLower.includes('heat')) return 'extreme_heat';
    if (eventLower.includes('cold') || eventLower.includes('freeze')) return 'extreme_cold';
    return 'other';
  }
  
  private mapAlertSeverity(severity: string): WeatherAlert['severity'] {
    const severityLower = severity.toLowerCase();
    if (severityLower.includes('extreme')) return 'extreme';
    if (severityLower.includes('severe')) return 'severe';
    if (severityLower.includes('moderate')) return 'moderate';
    return 'minor';
  }
  
  // ===== MOCK DATA METHODS =====
  
  private getMockWeatherData(lat: number, lng: number): WeatherData {
    // Generate realistic mock data based on location and time
    const now = new Date();
    const hour = now.getHours();
    const dayOfYear = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24));
    
    // Seasonal temperature variation
    const seasonalTemp = 25 + 10 * Math.sin((dayOfYear / 365) * 2 * Math.PI);
    const dailyTemp = seasonalTemp + 5 * Math.sin((hour / 24) * 2 * Math.PI);
    
    return {
      temperature: Math.round(dailyTemp * 10) / 10,
      humidity: 45 + Math.random() * 30,
      pressure: 1013 + Math.random() * 20 - 10,
      wind_speed: Math.random() * 10,
      wind_direction: Math.random() * 360,
      visibility: 10000 + Math.random() * 5000,
      cloud_cover: Math.random() * 50,
      precipitation: Math.random() > 0.8 ? Math.random() * 5 : 0,
      uv_index: Math.max(0, 8 - Math.abs(hour - 12) / 2),
      timestamp: now.toISOString(),
      location: { lat, lng, city: 'Chandigarh', country: 'IN' }
    };
  }
  
  private getMockWeatherForecast(lat: number, lng: number): WeatherForecast {
    const current = this.getMockWeatherData(lat, lng);
    const hourly: WeatherData[] = [];
    const daily: any[] = [];
    
    // Generate hourly forecast
    for (let i = 1; i <= 24; i++) {
      const futureTime = new Date(Date.now() + i * 60 * 60 * 1000);
      const futureData = this.getMockWeatherData(lat, lng);
      futureData.timestamp = futureTime.toISOString();
      hourly.push(futureData);
    }
    
    // Generate daily forecast
    for (let i = 0; i < 7; i++) {
      const futureDate = new Date(Date.now() + i * 24 * 60 * 60 * 1000);
      daily.push({
        date: futureDate.toISOString().split('T')[0],
        min_temp: 20 + Math.random() * 10,
        max_temp: 30 + Math.random() * 10,
        precipitation_probability: Math.random() * 0.3,
        weather_conditions: Math.random() > 0.7 ? 'rain' : 'clear'
      });
    }
    
    return {
      current,
      hourly,
      daily,
      alerts: this.getMockWeatherAlerts(lat, lng)
    };
  }
  
  private getMockWeatherAlerts(lat: number, lng: number): WeatherAlert[] {
    // Generate occasional mock alerts
    if (Math.random() > 0.8) {
      return [{
        id: 'mock-alert-1',
        type: 'storm',
        severity: 'moderate',
        title: 'Thunderstorm Warning',
        description: 'Thunderstorms expected in the area with heavy rain and strong winds.',
        start_time: new Date().toISOString(),
        end_time: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
        affected_area: { lat, lng, radius: 25000 }
      }];
    }
    
    return [];
  }
}

// ===== WEATHER SUBSCRIPTION SERVICE =====

export class WeatherSubscriptionService {
  private subscribers = new Map<string, Set<(data: WeatherData) => void>>();
  private weatherService: WeatherService;
  
  constructor() {
    this.weatherService = new WeatherService();
    this.startPeriodicUpdates();
  }
  
  /**
   * Subscribe to weather updates for a location
   */
  subscribe(locationKey: string, callback: (data: WeatherData) => void): () => void {
    if (!this.subscribers.has(locationKey)) {
      this.subscribers.set(locationKey, new Set());
    }
    
    this.subscribers.get(locationKey)!.add(callback);
    
    // Return unsubscribe function
    return () => {
      const locationSubscribers = this.subscribers.get(locationKey);
      if (locationSubscribers) {
        locationSubscribers.delete(callback);
        if (locationSubscribers.size === 0) {
          this.subscribers.delete(locationKey);
        }
      }
    };
  }
  
  /**
   * Get weather data and notify subscribers
   */
  async updateWeatherForLocation(locationKey: string, lat: number, lng: number): Promise<void> {
    try {
      const weatherData = await this.weatherService.getCurrentWeather(lat, lng);
      const subscribers = this.subscribers.get(locationKey);
      
      if (subscribers) {
        subscribers.forEach(callback => {
          try {
            callback(weatherData);
          } catch (error) {
            console.error('Error in weather subscription callback:', error);
          }
        });
      }
    } catch (error) {
      console.error('Failed to update weather for location:', error);
    }
  }
  
  private startPeriodicUpdates(): void {
    // Update weather data every 10 minutes
    setInterval(async () => {
      for (const [locationKey] of this.subscribers) {
        // Parse location key (format: "lat,lng")
        const [lat, lng] = locationKey.split(',').map(Number);
        if (!isNaN(lat) && !isNaN(lng)) {
          await this.updateWeatherForLocation(locationKey, lat, lng);
        }
      }
    }, 10 * 60 * 1000);
  }
}

// Export singleton instances
export const weatherService = new WeatherService();
export const weatherSubscriptionService = new WeatherSubscriptionService();
