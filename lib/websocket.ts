import { getBrowserSupabase } from './supabase';

export interface WebSocketMessage {
  type: 'sos_created' | 'sos_claimed' | 'sos_updated' | 'responder_status' | 'route_update' | 'chat_message';
  data: any;
  timestamp: string;
  sosId?: string;
  orgId?: string;
}

export class EmergencyWebSocketManager {
  private supabase: any;
  private channels: Map<string, any> = new Map();
  private messageHandlers: Map<string, ((message: WebSocketMessage) => void)[]> = new Map();

  constructor() {
    this.supabase = getBrowserSupabase();
  }

  // Subscribe to SOS-specific updates
  subscribeToSOS(sosId: string, onMessage: (message: WebSocketMessage) => void) {
    const channelName = `sos_${sosId}`;
    
    if (this.channels.has(channelName)) {
      this.addMessageHandler(channelName, onMessage);
      return;
    }

    const channel = this.supabase
      .channel(channelName)
      .on('postgres_changes', 
        { event: '*', schema: 'public', table: 'sos_requests', filter: `id=eq.${sosId}` },
        (payload: any) => {
          this.handleMessage({
            type: 'sos_updated',
            data: payload.new,
            timestamp: new Date().toISOString(),
            sosId
          });
        }
      )
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sos_claims', filter: `sos_id=eq.${sosId}` },
        (payload: any) => {
          this.handleMessage({
            type: 'sos_claimed',
            data: payload.new,
            timestamp: new Date().toISOString(),
            sosId
          });
        }
      )
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sos_routes', filter: `sos_id=eq.${sosId}` },
        (payload: any) => {
          this.handleMessage({
            type: 'route_update',
            data: payload.new,
            timestamp: new Date().toISOString(),
            sosId
          });
        }
      )
      .subscribe();

    this.channels.set(channelName, channel);
    this.addMessageHandler(channelName, onMessage);
  }

  // Subscribe to organization-specific updates
  subscribeToOrganization(orgId: string, onMessage: (message: WebSocketMessage) => void) {
    const channelName = `org_${orgId}`;
    
    if (this.channels.has(channelName)) {
      this.addMessageHandler(channelName, onMessage);
      return;
    }

    const channel = this.supabase
      .channel(channelName)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sos_requests' },
        (payload: any) => {
          this.handleMessage({
            type: 'sos_created',
            data: payload.new,
            timestamp: new Date().toISOString(),
            sosId: payload.new.id
          });
        }
      )
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sos_requests' },
        (payload: any) => {
          this.handleMessage({
            type: 'sos_updated',
            data: payload.new,
            timestamp: new Date().toISOString(),
            sosId: payload.new.id
          });
        }
      )
      .subscribe();

    this.channels.set(channelName, channel);
    this.addMessageHandler(channelName, onMessage);
  }

  // Subscribe to global emergency updates (for admin dashboard)
  subscribeToGlobalUpdates(onMessage: (message: WebSocketMessage) => void) {
    const channelName = 'global_emergency_updates';
    
    if (this.channels.has(channelName)) {
      this.addMessageHandler(channelName, onMessage);
      return;
    }

    const channel = this.supabase
      .channel(channelName)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'sos_requests' },
        (payload: any) => {
          this.handleMessage({
            type: 'sos_updated',
            data: payload.new,
            timestamp: new Date().toISOString(),
            sosId: payload.new.id
          });
        }
      )
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'sos_claims' },
        (payload: any) => {
          this.handleMessage({
            type: 'sos_claimed',
            data: payload.new,
            timestamp: new Date().toISOString(),
            sosId: payload.new.sos_id
          });
        }
      )
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'sos_routes' },
        (payload: any) => {
          this.handleMessage({
            type: 'route_update',
            data: payload.new,
            timestamp: new Date().toISOString(),
            sosId: payload.new.sos_id
          });
        }
      )
      .subscribe();

    this.channels.set(channelName, channel);
    this.addMessageHandler(channelName, onMessage);
  }

  // Send chat message
  async sendChatMessage(sosId: string, orgId: string, message: string, senderName: string) {
    try {
      // Check if orgId is a valid UUID format
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      
      if (uuidRegex.test(orgId)) {
        // If it's a UUID, proceed with normal database operations
        const { error } = await this.supabase
          .from('sos_chat_messages')
          .insert({
            sos_id: sosId,
            org_id: orgId,
            message,
            sender_name: senderName,
            timestamp: new Date().toISOString()
          });

        if (error) throw error;
      } else {
        // If it's not a UUID, skip database operations for demo purposes
        console.warn('Non-UUID orgId provided, skipping chat message save:', orgId);
      }

      // Always broadcast chat message (even for non-UUID orgIds)
      this.handleMessage({
        type: 'chat_message',
        data: {
          sosId,
          orgId,
          message,
          senderName,
          timestamp: new Date().toISOString()
        },
        timestamp: new Date().toISOString(),
        sosId
      });
    } catch (error) {
      console.error('Failed to send chat message:', error);
    }
  }

  // Update responder status
  async updateResponderStatus(orgId: string, status: 'available' | 'busy' | 'offline', location?: { lng: number; lat: number }) {
    try {
      // Check if orgId is a valid UUID format
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      
      if (uuidRegex.test(orgId)) {
        // If it's a UUID, proceed with normal database operations
        const { error } = await this.supabase
          .from('responder_status')
          .upsert({
            org_id: orgId,
            status,
            location: location ? `SRID=4326;POINT(${location.lng} ${location.lat})` : null,
            updated_at: new Date().toISOString()
          });

        if (error) throw error;
      } else {
        // If it's not a UUID, create a demo status record
        console.log(`Demo mode: Updating status for orgId "${orgId}" to "${status}"`);
        
        // For demo purposes, we can still broadcast the status update
        // without storing in database
      }

      // Always broadcast status update (even for non-UUID orgIds)
      this.handleMessage({
        type: 'responder_status',
        data: {
          orgId,
          status,
          location,
          timestamp: new Date().toISOString()
        },
        timestamp: new Date().toISOString(),
        orgId
      });
    } catch (error) {
      console.error('Failed to update responder status:', error);
    }
  }

  private addMessageHandler(channelName: string, handler: (message: WebSocketMessage) => void) {
    if (!this.messageHandlers.has(channelName)) {
      this.messageHandlers.set(channelName, []);
    }
    this.messageHandlers.get(channelName)!.push(handler);
  }

  private handleMessage(message: WebSocketMessage) {
    // Send to all relevant channels
    this.messageHandlers.forEach((handlers, channelName) => {
      if (channelName.includes('global') || 
          (message.sosId && channelName.includes(message.sosId)) ||
          (message.orgId && channelName.includes(message.orgId))) {
        handlers.forEach(handler => handler(message));
      }
    });
  }

  // Unsubscribe from a specific channel
  unsubscribe(channelName: string) {
    const channel = this.channels.get(channelName);
    if (channel) {
      this.supabase.removeChannel(channel);
      this.channels.delete(channelName);
      this.messageHandlers.delete(channelName);
    }
  }

  // Unsubscribe from all channels
  unsubscribeAll() {
    this.channels.forEach((channel, channelName) => {
      this.supabase.removeChannel(channel);
    });
    this.channels.clear();
    this.messageHandlers.clear();
  }

  // Get connection status
  getConnectionStatus() {
    return {
      connected: this.supabase.getChannels().length > 0,
      activeChannels: Array.from(this.channels.keys()),
      totalHandlers: Array.from(this.messageHandlers.values()).reduce((sum, handlers) => sum + handlers.length, 0)
    };
  }
}

// Singleton instance
let websocketManager: EmergencyWebSocketManager | null = null;

export function getWebSocketManager(): EmergencyWebSocketManager {
  if (!websocketManager) {
    websocketManager = new EmergencyWebSocketManager();
  }
  return websocketManager;
}

// React hook for WebSocket management
export function useEmergencyWebSocket() {
  const manager = getWebSocketManager();
  
  return {
    subscribeToSOS: manager.subscribeToSOS.bind(manager),
    subscribeToOrganization: manager.subscribeToOrganization.bind(manager),
    subscribeToGlobalUpdates: manager.subscribeToGlobalUpdates.bind(manager),
    sendChatMessage: manager.sendChatMessage.bind(manager),
    updateResponderStatus: manager.updateResponderStatus.bind(manager),
    unsubscribe: manager.unsubscribe.bind(manager),
    unsubscribeAll: manager.unsubscribeAll.bind(manager),
    getConnectionStatus: manager.getConnectionStatus.bind(manager)
  };
}
