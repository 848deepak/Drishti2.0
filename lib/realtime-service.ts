/**
 * Real-time Service for Multi-Hazard Emergency Response Platform
 * 
 * Manages real-time updates using Supabase Realtime and WebSocket connections
 * for live emergency coordination and AI prediction updates.
 */

import { getBrowserSupabase } from './supabase';
import { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';

// ===== TYPE DEFINITIONS =====

export interface RealtimeSubscription {
  id: string;
  channel: RealtimeChannel;
  type: 'sos' | 'responder' | 'prediction' | 'weather' | 'route';
  callback: (payload: any) => void;
  active: boolean;
}

export interface SOSUpdate {
  id: string;
  status: 'open' | 'claimed' | 'resolved' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'critical';
  location: { lat: number; lng: number };
  updated_at: string;
  responder_id?: string;
  ai_prediction_id?: string;
}

export interface ResponderUpdate {
  id: string;
  status: 'available' | 'busy' | 'offline';
  location: { lat: number; lng: number };
  updated_at: string;
  current_sos_id?: string;
}

export interface PredictionUpdate {
  id: string;
  disaster_type: 'fire' | 'flood' | 'earthquake';
  confidence_score: number;
  predicted_spread_zone: any;
  created_at: string;
  sos_id?: string;
}

export interface WeatherUpdate {
  location: { lat: number; lng: number };
  temperature: number;
  humidity: number;
  wind_speed: number;
  precipitation: number;
  timestamp: string;
  alerts: any[];
}

export interface RouteUpdate {
  id: string;
  sos_id: string;
  responder_id: string;
  route_geojson: any;
  eta_minutes: number;
  status: 'calculating' | 'ready' | 'active' | 'completed';
  updated_at: string;
}

// ===== REALTIME SERVICE CLASS =====

export class RealtimeService {
  private subscriptions: Map<string, RealtimeSubscription> = new Map();
  private supabase: any;
  private connectionStatus: 'connected' | 'disconnected' | 'connecting' = 'disconnected';
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;

  constructor() {
    try {
      this.supabase = getBrowserSupabase();
      this.setupConnectionMonitoring();
    } catch (error) {
      console.warn('Realtime service initialization failed, using mock mode:', error);
      this.connectionStatus = 'disconnected';
    }
  }

  /**
   * Subscribe to SOS request updates
   */
  subscribeToSOSUpdates(callback: (update: SOSUpdate) => void): string {
    const subscriptionId = `sos_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    if (!this.supabase) {
      console.warn('Supabase not available, returning mock subscription ID');
      return subscriptionId;
    }
    
    try {
      const channel = this.supabase
      .channel(`sos_updates_${subscriptionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sos_requests'
        },
        (payload: RealtimePostgresChangesPayload<any>) => {
          const update: SOSUpdate = {
            id: (payload.new as any)?.id || (payload.old as any)?.id,
            status: (payload.new as any)?.status || (payload.old as any)?.status,
            priority: (payload.new as any)?.priority || (payload.old as any)?.priority,
            location: this.parseLocation((payload.new as any)?.location || (payload.old as any)?.location),
            updated_at: (payload.new as any)?.updated_at || (payload.old as any)?.updated_at,
            responder_id: (payload.new as any)?.responder_id,
            ai_prediction_id: (payload.new as any)?.ai_prediction_id
          };
          
          callback(update);
        }
      )
      .subscribe((status: string) => {
        console.log('SOS subscription status:', status);
        this.updateConnectionStatus(status);
      });

      const subscription: RealtimeSubscription = {
        id: subscriptionId,
      channel,
      type: 'sos',
      callback,
      active: true
    };

      this.subscriptions.set(subscriptionId, subscription);
    } catch (error) {
      console.warn('Failed to create SOS subscription:', error);
    }
    
    return subscriptionId;
  }

  /**
   * Subscribe to responder status updates
   */
  subscribeToResponderUpdates(callback: (update: ResponderUpdate) => void): string {
    const subscriptionId = `responder_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const channel = this.supabase
      .channel(`responder_updates_${subscriptionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'responder_status'
        },
        (payload: RealtimePostgresChangesPayload<any>) => {
          const update: ResponderUpdate = {
            id: (payload.new as any)?.org_id || (payload.old as any)?.org_id,
            status: (payload.new as any)?.status || (payload.old as any)?.status,
            location: this.parseLocation((payload.new as any)?.location || (payload.old as any)?.location),
            updated_at: (payload.new as any)?.updated_at || (payload.old as any)?.updated_at,
            current_sos_id: (payload.new as any)?.current_sos_id
          };
          
          callback(update);
        }
      )
      .subscribe((status: string) => {
        console.log('Responder subscription status:', status);
        this.updateConnectionStatus(status);
      });

    const subscription: RealtimeSubscription = {
      id: subscriptionId,
      channel,
      type: 'responder',
      callback,
      active: true
    };

    this.subscriptions.set(subscriptionId, subscription);
    return subscriptionId;
  }

  /**
   * Subscribe to AI prediction updates
   */
  subscribeToPredictionUpdates(callback: (update: PredictionUpdate) => void): string {
    const subscriptionId = `prediction_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const channel = this.supabase
      .channel(`prediction_updates_${subscriptionId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'ai_predictions'
        },
        (payload: RealtimePostgresChangesPayload<any>) => {
          const update: PredictionUpdate = {
            id: (payload.new as any).id,
            disaster_type: (payload.new as any).disaster_type,
            confidence_score: (payload.new as any).confidence_score,
            predicted_spread_zone: (payload.new as any).predicted_spread_zone,
            created_at: (payload.new as any).created_at,
            sos_id: (payload.new as any).sos_id
          };
          
          callback(update);
        }
      )
      .subscribe((status: string) => {
        console.log('Prediction subscription status:', status);
        this.updateConnectionStatus(status);
      });

    const subscription: RealtimeSubscription = {
      id: subscriptionId,
      channel,
      type: 'prediction',
      callback,
      active: true
    };

    this.subscriptions.set(subscriptionId, subscription);
    return subscriptionId;
  }

  /**
   * Subscribe to weather updates for a specific location
   */
  subscribeToWeatherUpdates(
    location: { lat: number; lng: number },
    callback: (update: WeatherUpdate) => void
  ): string {
    const subscriptionId = `weather_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const channel = this.supabase
      .channel(`weather_updates_${subscriptionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'weather_cache'
        },
        (payload: RealtimePostgresChangesPayload<any>) => {
          // Check if this update is for the requested location
          const updateLocation = this.parseLocation((payload.new as any)?.location || (payload.old as any)?.location);
          const distance = this.calculateDistance(location, updateLocation);
          
          if (distance < 10000) { // Within 10km
            const weatherData = (payload.new as any)?.weather_data || (payload.old as any)?.weather_data;
            const update: WeatherUpdate = {
              location: updateLocation,
              temperature: weatherData?.temperature || 0,
              humidity: weatherData?.humidity || 0,
              wind_speed: weatherData?.wind_speed || 0,
              precipitation: weatherData?.precipitation || 0,
              timestamp: (payload.new as any)?.created_at || (payload.old as any)?.created_at,
              alerts: weatherData?.alerts || []
            };
            
            callback(update);
          }
        }
      )
      .subscribe((status: string) => {
        console.log('Weather subscription status:', status);
        this.updateConnectionStatus(status);
      });

    const subscription: RealtimeSubscription = {
      id: subscriptionId,
      channel,
      type: 'weather',
      callback,
      active: true
    };

    this.subscriptions.set(subscriptionId, subscription);
    return subscriptionId;
  }

  /**
   * Subscribe to route updates for a specific SOS request
   */
  subscribeToRouteUpdates(
    sosId: string,
    callback: (update: RouteUpdate) => void
  ): string {
    const subscriptionId = `route_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const channel = this.supabase
      .channel(`route_updates_${subscriptionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sos_routes'
        },
        (payload: RealtimePostgresChangesPayload<any>) => {
          // Check if this update is for the requested SOS
          if ((payload.new as any)?.sos_id === sosId || (payload.old as any)?.sos_id === sosId) {
            const update: RouteUpdate = {
              id: (payload.new as any)?.id || (payload.old as any)?.id,
              sos_id: (payload.new as any)?.sos_id || (payload.old as any)?.sos_id,
              responder_id: (payload.new as any)?.org_id || (payload.old as any)?.org_id,
              route_geojson: (payload.new as any)?.route_geojson || (payload.old as any)?.route_geojson,
              eta_minutes: (payload.new as any)?.eta_minutes || (payload.old as any)?.eta_minutes,
              status: 'ready', // Default status
              updated_at: (payload.new as any)?.created_at || (payload.old as any)?.created_at
            };
            
            callback(update);
          }
        }
      )
      .subscribe((status: string) => {
        console.log('Route subscription status:', status);
        this.updateConnectionStatus(status);
      });

    const subscription: RealtimeSubscription = {
      id: subscriptionId,
      channel,
      type: 'route',
      callback,
      active: true
    };

    this.subscriptions.set(subscriptionId, subscription);
    return subscriptionId;
  }

  /**
   * Unsubscribe from a specific subscription
   */
  unsubscribe(subscriptionId: string): boolean {
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription) {
      return false;
    }

    subscription.channel.unsubscribe();
    subscription.active = false;
    this.subscriptions.delete(subscriptionId);
    
    console.log(`Unsubscribed from ${subscription.type} updates: ${subscriptionId}`);
    return true;
  }

  /**
   * Unsubscribe from all subscriptions
   */
  unsubscribeAll(): void {
    for (const [id, subscription] of this.subscriptions) {
      subscription.channel.unsubscribe();
      subscription.active = false;
    }
    this.subscriptions.clear();
    console.log('Unsubscribed from all real-time updates');
  }

  /**
   * Get connection status
   */
  getConnectionStatus(): 'connected' | 'disconnected' | 'connecting' {
    return this.connectionStatus;
  }

  /**
   * Get active subscriptions count
   */
  getActiveSubscriptionsCount(): number {
    return Array.from(this.subscriptions.values()).filter(sub => sub.active).length;
  }

  /**
   * Get subscription info
   */
  getSubscriptionInfo(): Array<{
    id: string;
    type: string;
    active: boolean;
  }> {
    return Array.from(this.subscriptions.values()).map(sub => ({
      id: sub.id,
      type: sub.type,
      active: sub.active
    }));
  }

  // ===== PRIVATE METHODS =====

  private setupConnectionMonitoring(): void {
    // Connection monitoring will be handled by Supabase automatically
    this.connectionStatus = 'connected';
  }

  private updateConnectionStatus(status: string): void {
    if (status === 'SUBSCRIBED') {
      this.connectionStatus = 'connected';
      this.reconnectAttempts = 0;
    } else if (status === 'CHANNEL_ERROR') {
      this.connectionStatus = 'disconnected';
    }
  }

  private attemptReconnect(): void {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      this.connectionStatus = 'connecting';
      
      console.log(`Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);
      
      setTimeout(() => {
        // Reconnect by resubscribing to all active subscriptions
        this.reconnectSubscriptions();
      }, this.reconnectDelay * this.reconnectAttempts);
    } else {
      console.error('Max reconnection attempts reached. Manual intervention required.');
    }
  }

  private reconnectSubscriptions(): void {
    const activeSubscriptions = Array.from(this.subscriptions.values()).filter(sub => sub.active);
    
    for (const subscription of activeSubscriptions) {
      // Recreate the subscription
      subscription.channel.unsubscribe();
      
      // This would need to be implemented based on the specific subscription type
      // For now, we'll just log the attempt
      console.log(`Reconnecting subscription: ${subscription.type} (${subscription.id})`);
    }
  }

  private parseLocation(locationString: string): { lat: number; lng: number } {
    try {
      // Parse PostGIS POINT format: "SRID=4326;POINT(lng lat)"
      const match = locationString.match(/POINT\(([^)]+)\)/);
      if (match) {
        const [lng, lat] = match[1].split(' ').map(Number);
        return { lat, lng };
      }
    } catch (error) {
      console.error('Failed to parse location:', error);
    }
    
    return { lat: 0, lng: 0 };
  }

  private calculateDistance(point1: { lat: number; lng: number }, point2: { lat: number; lng: number }): number {
    const R = 6371000; // Earth's radius in meters
    const dLat = (point2.lat - point1.lat) * Math.PI / 180;
    const dLng = (point2.lng - point1.lng) * Math.PI / 180;
    
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(point1.lat * Math.PI / 180) * Math.cos(point2.lat * Math.PI / 180) *
              Math.sin(dLng/2) * Math.sin(dLng/2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }
}

// ===== REALTIME MANAGER =====

export class RealtimeManager {
  private realtimeService: RealtimeService;
  private eventListeners: Map<string, Set<string>> = new Map();

  constructor() {
    this.realtimeService = new RealtimeService();
    this.setupGlobalEventHandlers();
  }

  /**
   * Subscribe to emergency updates (combines multiple real-time feeds)
   */
  subscribeToEmergencyUpdates(
    location: { lat: number; lng: number },
    callback: (update: {
      type: 'sos' | 'responder' | 'prediction' | 'weather' | 'route';
      data: any;
      timestamp: string;
    }) => void
  ): string {
    const subscriptionId = `emergency_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Subscribe to all relevant updates
    const sosSubId = this.realtimeService.subscribeToSOSUpdates((update) => {
      callback({
        type: 'sos',
        data: update,
        timestamp: new Date().toISOString()
      });
    });

    const responderSubId = this.realtimeService.subscribeToResponderUpdates((update) => {
      callback({
        type: 'responder',
        data: update,
        timestamp: new Date().toISOString()
      });
    });

    const predictionSubId = this.realtimeService.subscribeToPredictionUpdates((update) => {
      callback({
        type: 'prediction',
        data: update,
        timestamp: new Date().toISOString()
      });
    });

    const weatherSubId = this.realtimeService.subscribeToWeatherUpdates(location, (update) => {
      callback({
        type: 'weather',
        data: update,
        timestamp: new Date().toISOString()
      });
    });

    // Store subscription IDs for cleanup
    this.eventListeners.set(subscriptionId, new Set([sosSubId, responderSubId, predictionSubId, weatherSubId]));

    return subscriptionId;
  }

  /**
   * Unsubscribe from emergency updates
   */
  unsubscribeFromEmergencyUpdates(subscriptionId: string): boolean {
    const subIds = this.eventListeners.get(subscriptionId);
    if (!subIds) {
      return false;
    }

    // Unsubscribe from all individual subscriptions
    for (const subId of subIds) {
      this.realtimeService.unsubscribe(subId);
    }

    this.eventListeners.delete(subscriptionId);
    return true;
  }

  private setupGlobalEventHandlers(): void {
    // Handle page visibility changes
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          console.log('Page hidden - maintaining real-time connections');
        } else {
          console.log('Page visible - checking real-time connections');
          this.checkConnectionHealth();
        }
      });

      // Handle online/offline events
      window.addEventListener('online', () => {
        console.log('Network connection restored');
        this.reconnectAll();
      });

      window.addEventListener('offline', () => {
        console.log('Network connection lost');
      });
    }
  }

  private checkConnectionHealth(): void {
    const status = this.realtimeService.getConnectionStatus();
    if (status === 'disconnected') {
      console.log('Realtime connection is disconnected - attempting to reconnect');
      this.reconnectAll();
    }
  }

  private reconnectAll(): void {
    // This would implement reconnection logic for all subscriptions
    console.log('Reconnecting all real-time subscriptions...');
  }

  /**
   * Get real-time service instance
   */
  getRealtimeService(): RealtimeService {
    return this.realtimeService;
  }
}

// Export singleton instances
export const realtimeService = new RealtimeService();
export const realtimeManager = new RealtimeManager();
