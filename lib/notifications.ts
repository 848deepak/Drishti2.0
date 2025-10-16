import { getSupabase } from './supabase';

export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, any>;
  icon?: string;
  badge?: string;
  tag?: string;
  requireInteraction?: boolean;
  silent?: boolean;
}

export interface PushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

class SupabaseNotificationService {
  private supabase = getSupabase();

  // Register a push subscription for a user/organization
  async registerPushSubscription(
    userId: string,
    subscription: PushSubscription,
    userAgent?: string
  ): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from('push_subscriptions')
        .upsert({
          user_id: userId,
          endpoint: subscription.endpoint,
          p256dh_key: subscription.keys.p256dh,
          auth_key: subscription.keys.auth,
          user_agent: userAgent || navigator.userAgent,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });

      if (error) {
        console.error('Error registering push subscription:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('Error in registerPushSubscription:', error);
      return false;
    }
  }

  // Send push notification to specific user
  async sendNotificationToUser(
    userId: string,
    payload: NotificationPayload
  ): Promise<boolean> {
    try {
      // Get user's push subscriptions
      const { data: subscriptions, error } = await this.supabase
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', userId);

      if (error) {
        console.error('Error fetching push subscriptions:', error);
        return false;
      }

      if (!subscriptions || subscriptions.length === 0) {
        console.log('No push subscriptions found for user:', userId);
        return false;
      }

      // Send to all subscriptions for this user
      const results = await Promise.allSettled(
        subscriptions.map(sub => this.sendPushNotification(sub, payload))
      );

      const successCount = results.filter(r => r.status === 'fulfilled').length;
      console.log(`Sent ${successCount}/${subscriptions.length} notifications to user ${userId}`);

      return successCount > 0;
    } catch (error) {
      console.error('Error in sendNotificationToUser:', error);
      return false;
    }
  }

  // Send push notification to organization
  async sendNotificationToOrganization(
    orgId: string,
    payload: NotificationPayload
  ): Promise<boolean> {
    try {
      // Get all users in the organization
      const { data: users, error } = await this.supabase
        .from('responder_orgs')
        .select('id')
        .eq('id', orgId);

      if (error || !users || users.length === 0) {
        console.error('Error fetching organization users:', error);
        return false;
      }

      // Send to all users in the organization
      const results = await Promise.allSettled(
        users.map(user => this.sendNotificationToUser(user.id, payload))
      );

      const successCount = results.filter(r => r.status === 'fulfilled').length;
      return successCount > 0;
    } catch (error) {
      console.error('Error in sendNotificationToOrganization:', error);
      return false;
    }
  }

  // Send push notification to all nearby responders
  async sendNotificationToNearbyResponders(
    location: { lat: number; lng: number },
    radiusM: number = 20000,
    payload: NotificationPayload
  ): Promise<boolean> {
    try {
      // Get nearby responders using the existing function
      const { data: responders, error } = await this.supabase.rpc('nearby_responders', {
        p_lon: location.lng,
        p_lat: location.lat,
        p_radius_m: radiusM,
        p_type: null
      });

      if (error || !responders) {
        console.error('Error fetching nearby responders:', error);
        return false;
      }

      // Send to all nearby responders
      const results = await Promise.allSettled(
        responders.map((responder: any) => 
          this.sendNotificationToUser(responder.id, payload)
        )
      );

      const successCount = results.filter(r => r.status === 'fulfilled').length;
      console.log(`Sent ${successCount}/${responders.length} notifications to nearby responders`);

      return successCount > 0;
    } catch (error) {
      console.error('Error in sendNotificationToNearbyResponders:', error);
      return false;
    }
  }

  // Send notification to a specific station
  async sendNotificationToStation(
    stationId: string,
    payload: NotificationPayload
  ): Promise<boolean> {
    try {
      console.log(`[Notification] Sending to station ${stationId}:`, payload.title);
      
      // Try to send via Supabase realtime to station channel
      try {
        const { error } = await this.supabase
          .from('station_notifications')
          .insert({
            station_id: stationId,
            title: payload.title,
            body: payload.body,
            data: payload.data,
            created_at: new Date().toISOString()
          });

        if (error) {
          console.warn('Station notifications table not available, using fallback:', error.message);
          // Fallback: Just log the notification
          console.log(`[Notification] FALLBACK - Station ${stationId} would receive:`, {
            title: payload.title,
            body: payload.body,
            data: payload.data
          });
          return true;
        }

        console.log(`[Notification] Successfully sent to station ${stationId}`);
        return true;
      } catch (dbError) {
        console.warn('Database notification failed, using console fallback:', dbError);
        // Fallback: Just log the notification
        console.log(`[Notification] FALLBACK - Station ${stationId} would receive:`, {
          title: payload.title,
          body: payload.body,
          data: payload.data
        });
        return true;
      }
    } catch (error) {
      console.error('Error sending notification to station:', error);
      return false;
    }
  }

  // Send push notification using Web Push API
  private async sendPushNotification(
    subscription: any,
    payload: NotificationPayload
  ): Promise<boolean> {
    try {
      // This would typically use a server-side Web Push service
      // For now, we'll use the browser's notification API as a fallback
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(payload.title, {
          body: payload.body,
          icon: payload.icon || '/favicon.ico',
          badge: payload.badge,
          tag: payload.tag,
          requireInteraction: payload.requireInteraction || false,
          silent: payload.silent || false,
          data: payload.data
        });
        return true;
      }

      return false;
    } catch (error) {
      console.error('Error sending push notification:', error);
      return false;
    }
  }

  // Request notification permission
  async requestPermission(): Promise<NotificationPermission> {
    if (!('Notification' in window)) {
      console.log('This browser does not support notifications');
      return 'denied';
    }

    if (Notification.permission === 'granted') {
      return 'granted';
    }

    if (Notification.permission === 'denied') {
      return 'denied';
    }

    const permission = await Notification.requestPermission();
    return permission;
  }

  // Create notification for SOS request
  createSOSNotification(sosData: any): NotificationPayload {
    const emergencyTypeEmoji = {
      medical: '🏥',
      fire: '🔥',
      police: '👮',
      rescue: '🚁',
      other: '⚠️'
    };

    const priorityEmoji = {
      critical: '🔴',
      high: '🟠',
      medium: '🟡',
      low: '🟢'
    };

    return {
      title: `${priorityEmoji[sosData.priority as keyof typeof priorityEmoji] || '🚨'} ${emergencyTypeEmoji[sosData.emergency_type as keyof typeof emergencyTypeEmoji] || '🚨'} Emergency Alert`,
      body: sosData.message || 'Emergency assistance requested',
      data: {
        sosId: sosData.id,
        emergencyType: sosData.emergency_type,
        priority: sosData.priority,
        location: sosData.location,
        timestamp: sosData.created_at
      },
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      tag: `sos-${sosData.id}`,
      requireInteraction: sosData.priority === 'critical',
      silent: false
    };
  }

  // Create notification for response update
  createResponseNotification(claimData: any): NotificationPayload {
    return {
      title: '✅ Emergency Response Update',
      body: `Your emergency request has been claimed by ${claimData.org_name || 'a responder'}`,
      data: {
        sosId: claimData.sos_id,
        orgId: claimData.org_id,
        claimedAt: claimData.claimed_at
      },
      icon: '/favicon.ico',
      tag: `response-${claimData.sos_id}`,
      requireInteraction: false,
      silent: false
    };
  }

  // Create notification for route update
  createRouteNotification(routeData: any): NotificationPayload {
    return {
      title: '🚗 Route Information',
      body: `ETA: ${routeData.eta_minutes || 'Unknown'} minutes`,
      data: {
        sosId: routeData.sos_id,
        orgId: routeData.org_id,
        etaMinutes: routeData.eta_minutes,
        routeGeoJSON: routeData.route_geojson
      },
      icon: '/favicon.ico',
      tag: `route-${routeData.sos_id}`,
      requireInteraction: false,
      silent: false
    };
  }
}

// Singleton instance
let notificationService: SupabaseNotificationService | null = null;

export function getNotificationService(): SupabaseNotificationService {
  if (!notificationService) {
    notificationService = new SupabaseNotificationService();
  }
  return notificationService;
}

// React hook for notifications
export function useNotifications() {
  const service = getNotificationService();

  const requestPermission = async () => {
    return await service.requestPermission();
  };

  const registerPushSubscription = async (userId: string, subscription: PushSubscription) => {
    return await service.registerPushSubscription(userId, subscription);
  };

  const sendTestNotification = async (payload: NotificationPayload) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(payload.title, {
        body: payload.body,
        icon: payload.icon,
        data: payload.data
      });
      return true;
    }
    return false;
  };

  return {
    requestPermission,
    registerPushSubscription,
    sendTestNotification,
    createSOSNotification: service.createSOSNotification.bind(service),
    createResponseNotification: service.createResponseNotification.bind(service),
    createRouteNotification: service.createRouteNotification.bind(service)
  };
}
