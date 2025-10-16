/**
 * Location-Based Notification Engine with Simulation-Aware Alerts
 * 
 * Manages multi-channel notifications for hazard warnings, evacuations, and real-time
 * disaster progression alerts with proactive route safety notifications.
 */

import { getSupabase } from './supabase';
import { h3Grid } from './h3-grid';
import { simulationEngine } from './simulation-engine';

export interface NotificationTemplate {
  type: 'alert' | 'warning' | 'evacuate' | 'all_clear' | 'route_unsafe' | 'disaster_approaching' | 'shelter_full';
  message: string;
  title: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
}

export interface NotificationPayload {
  user_id: string;
  tile_id: string;
  prediction_id?: string;
  notification_type: string;
  message: string;
  channels: string[];
}

export interface SimulationAlert {
  simulationId: string;
  alertType: 'disaster_approaching' | 'route_unsafe' | 'evacuation_priority' | 'shelter_full' | 'system_overload';
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  affectedTiles: string[];
  affectedUsers: string[];
  actionRequired: string;
  estimatedTimeToImpact?: number; // minutes
  alternativeRoute?: string;
  safeLocation?: string;
}

export interface RouteSafetyCheck {
  routeId: string;
  userId: string;
  currentLocation: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  estimatedArrivalTime: Date;
  safetyLevel: 'safe' | 'warning' | 'danger' | 'blocked';
  timeUntilUnsafe?: number; // minutes
  alternativeRoute?: string;
}

/**
 * Notification Engine
 */
export class NotificationEngine {
  private templates = {
    alert: {
      title: 'Hazard Alert',
      template: 'ALERT: {hazard_type} risk detected in your area. Stay alert and monitor updates.'
    },
    warning: {
      title: 'Hazard Warning',
      template: 'WARNING: {hazard_type} expected in {time_estimate}. Prepare to evacuate if needed.'
    },
    evacuate: {
      title: 'EVACUATION ORDER',
      template: 'EVACUATE NOW: {hazard_type} imminent in your area. Move to {safe_location}. Route: {route_link}'
    },
    all_clear: {
      title: 'All Clear',
      template: 'ALL CLEAR: {hazard_type} threat has passed. Safe to return.'
    },
    route_unsafe: {
      title: 'Route Safety Alert',
      template: 'ROUTE ALERT: Your current route will be unsafe in {time_until_unsafe} minutes. Alternative route: {alternative_route}'
    },
    disaster_approaching: {
      title: 'Disaster Approaching',
      template: 'DISASTER APPROACHING: {disaster_type} is moving toward your area. Estimated impact in {time_to_impact} minutes. Evacuate now to {safe_location}.'
    },
    shelter_full: {
      title: 'Shelter Capacity Alert',
      template: 'SHELTER FULL: Primary shelter at capacity. Redirecting to {alternative_shelter}. New route: {route_link}'
    }
  };

  private simulationSubscriptions = new Map<string, () => void>();
  
  /**
   * Send hazard notification to affected users
   */
  async sendHazardNotification(
    tileIds: string[],
    hazardType: string,
    severity: string,
    predictionId?: string
  ): Promise<number> {
    try {
      const supabase = getSupabase();
      
      // Get subscribed users for these tiles
      const { data: subscriptions } = await supabase
        .from('notification_subscriptions')
        .select('user_id, tile_ids, notification_channels, hazard_types, min_severity')
        .overlaps('tile_ids', tileIds);
      
      if (!subscriptions || subscriptions.length === 0) {
        console.log('[Notifications] No subscribed users found');
        return 0;
      }
      
      // Filter subscriptions based on hazard type and severity
      const severityMap = { low: 1, medium: 2, high: 3, critical: 4 };
      const currentSeverity = severityMap[severity as keyof typeof severityMap] || 2;
      
      const filteredSubs = subscriptions.filter(sub => {
        const minSeverity = severityMap[sub.min_severity as keyof typeof severityMap] || 2;
        const hasHazardType = !sub.hazard_types || sub.hazard_types.includes(hazardType);
        return hasHazardType && currentSeverity >= minSeverity;
      });
      
      console.log(`[Notifications] Sending to ${filteredSubs.length} users`);
      
      // Determine notification type based on severity
      const notificationType = this.getNotificationType(severity);
      
      // Send notifications
      const notifications = [];
      for (const sub of filteredSubs) {
        const message = this.buildMessage(notificationType, {
          hazard_type: hazardType,
          time_estimate: '1-2 hours',
          safe_location: 'nearest shelter',
          route_link: `${process.env.NEXT_PUBLIC_APP_URL}/evacuation`
        });
        
        const notification = {
          user_id: sub.user_id,
          tile_id: tileIds[0], // Use first tile for reference
          prediction_id: predictionId || null,
          notification_type: notificationType,
          message,
          channels_used: sub.notification_channels || ['push']
        };
        
        notifications.push(notification);
        
        // Send via channels
        await this.sendViaChannels(
          sub.user_id,
          message,
          sub.notification_channels || ['push']
        );
      }
      
      // Log notifications
      if (notifications.length > 0) {
        await supabase.from('notifications_sent').insert(notifications);
      }
      
      return notifications.length;
      
    } catch (error) {
      console.error('[Notifications] Error:', error);
      return 0;
    }
  }
  
  /**
   * Send evacuation notification
   */
  async sendEvacuationNotification(
    location: { lat: number; lng: number },
    radiusKm: number,
    hazardType: string,
    safeLocation: string
  ): Promise<number> {
    try {
      // Get affected tiles
      const tiles = await h3Grid.getTilesInRadius(location.lat, location.lng, radiusKm);
      const tileIds = tiles.map(t => t.tile_id);
      
      if (tileIds.length === 0) {
        return 0;
      }
      
      const supabase = getSupabase();
      
      // Get users in affected tiles
      const { data: subscriptions } = await supabase
        .from('notification_subscriptions')
        .select('user_id, notification_channels')
        .overlaps('tile_ids', tileIds);
      
      if (!subscriptions) return 0;
      
      const message = this.buildMessage('evacuate', {
        hazard_type: hazardType,
        safe_location: safeLocation,
        route_link: `${process.env.NEXT_PUBLIC_APP_URL}/evacuation`
      });
      
      const notifications = [];
      for (const sub of subscriptions) {
        notifications.push({
          user_id: sub.user_id,
          tile_id: tileIds[0],
          notification_type: 'evacuate',
          message,
          channels_used: sub.notification_channels || ['push', 'sms']
        });
        
        await this.sendViaChannels(
          sub.user_id,
          message,
          sub.notification_channels || ['push', 'sms'],
          true // High priority
        );
      }
      
      if (notifications.length > 0) {
        await supabase.from('notifications_sent').insert(notifications);
      }
      
      return notifications.length;
      
    } catch (error) {
      console.error('[Notifications] Evacuation notification error:', error);
      return 0;
    }
  }
  
  /**
   * Subscribe user to notifications
   */
  async subscribe(
    userId: string,
    tileIds: string[],
    channels: string[] = ['push'],
    hazardTypes?: string[],
    minSeverity?: string
  ): Promise<boolean> {
    try {
      const supabase = getSupabase();
      
      const { error } = await supabase
        .from('notification_subscriptions')
        .upsert({
          user_id: userId,
          tile_ids: tileIds,
          notification_channels: channels,
          hazard_types: hazardTypes || ['flood', 'fire', 'storm', 'earthquake'],
          min_severity: minSeverity || 'medium'
        }, {
          onConflict: 'user_id'
        });
      
      return !error;
      
    } catch (error) {
      console.error('[Notifications] Subscribe error:', error);
      return false;
    }
  }
  
  /**
   * Mark notification as acknowledged
   */
  async acknowledge(notificationId: string): Promise<boolean> {
    try {
      const supabase = getSupabase();
      
      const { error } = await supabase
        .from('notifications_sent')
        .update({ acknowledged: true })
        .eq('id', notificationId);
      
      return !error;
      
    } catch (error) {
      console.error('[Notifications] Acknowledge error:', error);
      return false;
    }
  }
  
  /**
   * Get notification type based on severity
   */
  private getNotificationType(severity: string): 'alert' | 'warning' | 'evacuate' | 'all_clear' {
    switch (severity) {
      case 'critical':
        return 'evacuate';
      case 'high':
        return 'warning';
      case 'medium':
      case 'low':
      default:
        return 'alert';
    }
  }
  
  /**
   * Build notification message from template
   */
  private buildMessage(
    type: keyof typeof this.templates,
    params: Record<string, string>
  ): string {
    let message = this.templates[type].template;
    
    for (const [key, value] of Object.entries(params)) {
      message = message.replace(`{${key}}`, value);
    }
    
    return message;
  }
  
  /**
   * Send notification via specified channels
   */
  private async sendViaChannels(
    userId: string,
    message: string,
    channels: string[],
    highPriority: boolean = false
  ): Promise<void> {
    // Priority: push -> sms -> email
    
    if (channels.includes('push')) {
      await this.sendPush(userId, message, highPriority);
    }
    
    if (channels.includes('sms') && highPriority) {
      await this.sendSMS(userId, message);
    }
    
    if (channels.includes('email')) {
      await this.sendEmail(userId, message);
    }
  }
  
  /**
   * Send push notification
   */
  private async sendPush(userId: string, message: string, highPriority: boolean): Promise<void> {
    try {
      // Use existing notification service for push
      const notificationService = await import('./notifications').then(m => m.getNotificationService());
      
      // In production, this would send web push notification
      console.log(`[Push] Sending to user ${userId}: ${message}`);
      
    } catch (error) {
      console.error('[Push] Error:', error);
    }
  }
  
  /**
   * Send SMS notification
   */
  private async sendSMS(userId: string, message: string): Promise<void> {
    try {
      // In production, integrate with Twilio or local SMS gateway
      console.log(`[SMS] Sending to user ${userId}: ${message}`);
      
      // TODO: Implement SMS sending
      // const twilio = require('twilio')(accountSid, authToken);
      // await twilio.messages.create({
      //   body: message,
      //   to: userPhone,
      //   from: twilioPhone
      // });
      
    } catch (error) {
      console.error('[SMS] Error:', error);
    }
  }
  
  /**
   * Send email notification
   */
  private async sendEmail(userId: string, message: string): Promise<void> {
    try {
      // In production, integrate with SendGrid, AWS SES, etc.
      console.log(`[Email] Sending to user ${userId}: ${message}`);
      
      // TODO: Implement email sending
      
    } catch (error) {
      console.error('[Email] Error:', error);
    }
  }

  // ===== SIMULATION-AWARE NOTIFICATION METHODS =====

  /**
   * Subscribe to simulation updates for proactive notifications
   */
  async subscribeToSimulation(simulationId: string): Promise<void> {
    try {
      // Unsubscribe from previous simulation if exists
      if (this.simulationSubscriptions.has(simulationId)) {
        this.simulationSubscriptions.get(simulationId)?.();
      }

      // Subscribe to simulation updates
      const unsubscribe = simulationEngine.subscribeToUpdates(
        simulationId,
        async (update) => {
          await this.processSimulationUpdate(update);
        }
      );

      this.simulationSubscriptions.set(simulationId, unsubscribe);
      console.log(`[Notifications] Subscribed to simulation ${simulationId}`);
    } catch (error) {
      console.error('[Notifications] Simulation subscription error:', error);
    }
  }

  /**
   * Process simulation update and send appropriate notifications
   */
  private async processSimulationUpdate(update: any): Promise<void> {
    try {
      const { simulationId, disasterStates, affectedTiles, routeUpdates } = update;

      // Check for disaster approaching alerts
      await this.checkDisasterApproachingAlerts(simulationId, disasterStates, affectedTiles);

      // Check for route safety updates
      if (routeUpdates && routeUpdates.length > 0) {
        await this.checkRouteSafetyUpdates(simulationId, routeUpdates);
      }

      // Check for shelter capacity updates
      await this.checkShelterCapacityUpdates(simulationId, affectedTiles);

    } catch (error) {
      console.error('[Notifications] Simulation update processing error:', error);
    }
  }

  /**
   * Check for disaster approaching alerts
   */
  private async checkDisasterApproachingAlerts(
    simulationId: string,
    disasterStates: any[],
    affectedTiles: string[]
  ): Promise<void> {
    for (const disasterState of disasterStates) {
      const { disasterType, affectedZone, intensity, timestamp } = disasterState;
      
      // Calculate time to impact for each affected tile
      const timeToImpact = await this.calculateTimeToImpact(affectedZone, affectedTiles);
      
      if (timeToImpact && timeToImpact <= 30) { // Alert if impact within 30 minutes
        const alert: SimulationAlert = {
          simulationId,
          alertType: 'disaster_approaching',
          severity: timeToImpact <= 15 ? 'critical' : 'high',
          message: this.buildMessage('disaster_approaching', {
            disaster_type: disasterType,
            time_to_impact: timeToImpact.toString(),
            safe_location: await this.getNearestSafeLocation(affectedTiles[0])
          }),
          affectedTiles,
          affectedUsers: await this.getUsersInTiles(affectedTiles),
          actionRequired: 'evacuate_immediately',
          estimatedTimeToImpact: timeToImpact,
          safeLocation: await this.getNearestSafeLocation(affectedTiles[0])
        };

        await this.sendSimulationAlert(alert);
      }
    }
  }

  /**
   * Check for route safety updates
   */
  private async checkRouteSafetyUpdates(
    simulationId: string,
    routeUpdates: any[]
  ): Promise<void> {
    for (const routeUpdate of routeUpdates) {
      const { routeId, userId, safetyLevel, timeUntilUnsafe, alternativeRoute } = routeUpdate;
      
      if (safetyLevel === 'danger' || safetyLevel === 'blocked') {
        const alert: SimulationAlert = {
          simulationId,
          alertType: 'route_unsafe',
          severity: safetyLevel === 'blocked' ? 'critical' : 'high',
          message: this.buildMessage('route_unsafe', {
            time_until_unsafe: timeUntilUnsafe?.toString() || '0',
            alternative_route: alternativeRoute || 'Check app for alternatives'
          }),
          affectedTiles: [routeUpdate.affectedTile],
          affectedUsers: [userId],
          actionRequired: 'seek_alternative',
          alternativeRoute
        };

        await this.sendSimulationAlert(alert);
      }
    }
  }

  /**
   * Check for shelter capacity updates
   */
  private async checkShelterCapacityUpdates(
    simulationId: string,
    affectedTiles: string[]
  ): Promise<void> {
    try {
      const supabase = getSupabase();
      
      // Get shelter capacity status
      const { data: shelters } = await supabase
        .from('evacuation_zones')
        .select('id, name, capacity, current_occupancy, access_routes')
        .in('id', await this.getSheltersForTiles(affectedTiles));

      if (!shelters) return;

      for (const shelter of shelters) {
        const occupancyRate = shelter.current_occupancy / shelter.capacity;
        
        if (occupancyRate >= 0.9) { // 90% capacity threshold
          const alert: SimulationAlert = {
            simulationId,
            alertType: 'shelter_full',
            severity: 'medium',
            message: this.buildMessage('shelter_full', {
              alternative_shelter: await this.getAlternativeShelter(shelter.id),
              route_link: `${process.env.NEXT_PUBLIC_APP_URL}/evacuation`
            }),
            affectedTiles,
            affectedUsers: await this.getUsersInTiles(affectedTiles),
            actionRequired: 'seek_alternative',
            safeLocation: await this.getAlternativeShelter(shelter.id)
          };

          await this.sendSimulationAlert(alert);
        }
      }
    } catch (error) {
      console.error('[Notifications] Shelter capacity check error:', error);
    }
  }

  /**
   * Send simulation alert
   */
  private async sendSimulationAlert(alert: SimulationAlert): Promise<void> {
    try {
      const supabase = getSupabase();
      
      // Store alert in database
      const { error: alertError } = await supabase
        .from('simulation_alerts')
        .insert({
          simulation_id: alert.simulationId,
          alert_timestamp: new Date().toISOString(),
          alert_type: alert.alertType,
          severity: alert.severity,
          message: alert.message,
          affected_users: alert.affectedUsers,
          affected_tiles: alert.affectedTiles,
          action_required: alert.actionRequired
        });

      if (alertError) {
        console.error('[Notifications] Alert storage error:', alertError);
        return;
      }

      // Send notifications to affected users
      for (const userId of alert.affectedUsers) {
        await this.sendViaChannels(
          userId,
          alert.message,
          ['push', 'sms'], // High priority for simulation alerts
          true
        );
      }

      console.log(`[Notifications] Sent ${alert.alertType} alert to ${alert.affectedUsers.length} users`);
    } catch (error) {
      console.error('[Notifications] Simulation alert error:', error);
    }
  }

  /**
   * Calculate time to impact for disaster approaching tiles
   */
  private async calculateTimeToImpact(affectedZone: any, tiles: string[]): Promise<number | null> {
    try {
      // Simplified calculation - in production, use actual disaster progression models
      const currentTime = new Date();
      const disasterStartTime = new Date(affectedZone.timestamp || currentTime);
      const timeElapsed = (currentTime.getTime() - disasterStartTime.getTime()) / (1000 * 60); // minutes
      
      // Estimate based on disaster type and progression
      const baseSpreadRate = 2.0; // km/h
      const timeToImpact = Math.max(0, 30 - timeElapsed); // Simplified model
      
      return timeToImpact;
    } catch (error) {
      console.error('[Notifications] Time to impact calculation error:', error);
      return null;
    }
  }

  /**
   * Get users in affected tiles
   */
  private async getUsersInTiles(tiles: string[]): Promise<string[]> {
    try {
      const supabase = getSupabase();
      
      const { data: subscriptions } = await supabase
        .from('notification_subscriptions')
        .select('user_id')
        .overlaps('tile_ids', tiles);

      return subscriptions?.map(sub => sub.user_id) || [];
    } catch (error) {
      console.error('[Notifications] Get users in tiles error:', error);
      return [];
    }
  }

  /**
   * Get nearest safe location for evacuation
   */
  private async getNearestSafeLocation(tileId: string): Promise<string> {
    try {
      const supabase = getSupabase();
      
      const { data: safeLocation } = await supabase
        .from('safe_locations')
        .select('id, type')
        .eq('type', 'shelter')
        .limit(1)
        .single();

      return safeLocation?.id || 'nearest_shelter';
    } catch (error) {
      console.error('[Notifications] Get safe location error:', error);
      return 'nearest_shelter';
    }
  }

  /**
   * Get alternative shelter when primary is full
   */
  private async getAlternativeShelter(primaryShelterId: string): Promise<string> {
    try {
      const supabase = getSupabase();
      
      const { data: alternativeShelter } = await supabase
        .from('evacuation_zones')
        .select('id, name')
        .neq('id', primaryShelterId)
        .eq('zone_type', 'shelter')
        .order('priority_level')
        .limit(1)
        .single();

      return alternativeShelter?.name || 'alternative_shelter';
    } catch (error) {
      console.error('[Notifications] Get alternative shelter error:', error);
      return 'alternative_shelter';
    }
  }

  /**
   * Get shelters for affected tiles
   */
  private async getSheltersForTiles(tiles: string[]): Promise<string[]> {
    try {
      const supabase = getSupabase();
      
      const { data: shelters } = await supabase
        .from('evacuation_zones')
        .select('id')
        .eq('zone_type', 'shelter');

      return shelters?.map(s => s.id) || [];
    } catch (error) {
      console.error('[Notifications] Get shelters error:', error);
      return [];
    }
  }

  /**
   * Check route safety for active evacuations
   */
  async checkRouteSafety(routeId: string, userId: string): Promise<RouteSafetyCheck | null> {
    try {
      // Get current route information
      const supabase = getSupabase();
      
      const { data: route } = await supabase
        .from('active_evacuation_routes')
        .select('*')
        .eq('id', routeId)
        .eq('user_id', userId)
        .single();

      if (!route) return null;

      // Check if route passes through any active hazard zones
      const safetyLevel = await this.assessRouteSafety(route);
      
      const safetyCheck: RouteSafetyCheck = {
        routeId,
        userId,
        currentLocation: route.current_location,
        destination: route.destination,
        estimatedArrivalTime: new Date(route.estimated_arrival_time),
        safetyLevel,
        timeUntilUnsafe: safetyLevel === 'warning' ? 15 : undefined,
        alternativeRoute: safetyLevel === 'danger' ? await this.getAlternativeRoute(route) : undefined
      };

      return safetyCheck;
    } catch (error) {
      console.error('[Notifications] Route safety check error:', error);
      return null;
    }
  }

  /**
   * Assess route safety level
   */
  private async assessRouteSafety(route: any): Promise<'safe' | 'warning' | 'danger' | 'blocked'> {
    try {
      // Simplified safety assessment
      // In production, this would check against active hazard zones
      const currentTime = new Date();
      const routeStartTime = new Date(route.created_at);
      const timeElapsed = (currentTime.getTime() - routeStartTime.getTime()) / (1000 * 60);
      
      // Simulate safety degradation over time
      if (timeElapsed > 60) return 'blocked';
      if (timeElapsed > 45) return 'danger';
      if (timeElapsed > 30) return 'warning';
      return 'safe';
    } catch (error) {
      console.error('[Notifications] Route safety assessment error:', error);
      return 'safe';
    }
  }

  /**
   * Get alternative route when current route is unsafe
   */
  private async getAlternativeRoute(route: any): Promise<string | undefined> {
    try {
      // In production, this would query the routing engine for alternatives
      return `${process.env.NEXT_PUBLIC_APP_URL}/evacuation/alternative`;
    } catch (error) {
      console.error('[Notifications] Get alternative route error:', error);
      return undefined;
    }
  }

  /**
   * Unsubscribe from simulation updates
   */
  async unsubscribeFromSimulation(simulationId: string): Promise<void> {
    const unsubscribe = this.simulationSubscriptions.get(simulationId);
    if (unsubscribe) {
      unsubscribe();
      this.simulationSubscriptions.delete(simulationId);
      console.log(`[Notifications] Unsubscribed from simulation ${simulationId}`);
    }
  }

  /**
   * Cleanup all simulation subscriptions
   */
  cleanup(): void {
    for (const [simulationId, unsubscribe] of this.simulationSubscriptions) {
      unsubscribe();
    }
    this.simulationSubscriptions.clear();
  }
}

// Export singleton instance
export const notificationEngine = new NotificationEngine();


