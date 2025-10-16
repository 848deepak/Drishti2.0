'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getBrowserSupabase } from '@/lib/supabase';
import { useEmergencyWebSocket } from '@/lib/websocket';
import EmergencyMap from '@/components/EmergencyMap';

interface SOSRequest {
  id: string;
  emergency_type: string;
  message: string | null;
  location: any;
  priority?: string;
  confidence?: number;
  status: string;
  created_at: string;
  name: string | null;
  phone: string | null;
  photo_url?: string | null;
  voice_note_url?: string | null;
}

interface ResponderStatus {
  org_id: string;
  org_name: string;
  status: string;
  location: any;
  updated_at: string;
}

export default function AdminDashboardPage() {
  const supabase = useMemo(() => getBrowserSupabase(), []);
  const websocket = useEmergencyWebSocket();
  const [allSOS, setAllSOS] = useState<SOSRequest[]>([]);
  const [responderStatuses, setResponderStatuses] = useState<ResponderStatus[]>([]);
  const [selectedSOS, setSelectedSOS] = useState<SOSRequest | null>(null);
  const [stats, setStats] = useState({
    totalSOS: 0,
    activeSOS: 0,
    resolvedSOS: 0,
    averageResponseTime: 0,
    totalResponders: 0,
    availableResponders: 0
  });
  const subsReady = useRef(false);

  const refresh = async () => {
    try {
      // Fetch all SOS requests
      const sosResponse = await fetch('/api/sos/all');
      const sosData = await sosResponse.json();
      if (sosData.success) {
        setAllSOS(sosData.data || []);
      }

      // Fetch responder statuses
      const responderResponse = await fetch('/api/responders/status');
      const responderData = await responderResponse.json();
      if (responderData.success) {
        setResponderStatuses(responderData.data || []);
      }

      // Calculate stats
      const sosList = sosData.data || [];
      const responders = responderData.data || [];
      
      setStats({
        totalSOS: sosList.length,
        activeSOS: sosList.filter((s: SOSRequest) => s.status === 'open' || s.status === 'claimed').length,
        resolvedSOS: sosList.filter((s: SOSRequest) => s.status === 'resolved').length,
        averageResponseTime: 0, // TODO: Calculate from actual data
        totalResponders: responders.length,
        availableResponders: responders.filter((r: ResponderStatus) => r.status === 'available').length
      });
    } catch (error) {
      console.error('Error refreshing data:', error);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  // Real-time subscriptions
  useEffect(() => {
    if (subsReady.current) return;
    subsReady.current = true;

    // Subscribe to global updates
    websocket.subscribeToGlobalUpdates((message) => {
      switch (message.type) {
        case 'sos_created':
        case 'sos_updated':
          refresh();
          break;
        case 'responder_status':
          refresh();
          break;
      }
    });

    return () => {
      websocket.unsubscribe('global_emergency_updates');
      subsReady.current = false;
    };
  }, [websocket]);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return 'bg-red-600 text-white';
      case 'high': return 'bg-orange-500 text-white';
      case 'medium': return 'bg-yellow-500 text-black';
      case 'low': return 'bg-green-500 text-white';
      default: return 'bg-gray-500 text-white';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-yellow-100 text-yellow-800';
      case 'claimed': return 'bg-blue-100 text-blue-800';
      case 'resolved': return 'bg-green-100 text-green-800';
      case 'cancelled': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getResponderStatusColor = (status: string) => {
    switch (status) {
      case 'available': return 'bg-green-100 text-green-800';
      case 'busy': return 'bg-orange-100 text-orange-800';
      case 'offline': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">🛡️ Emergency Response Admin Dashboard</h1>
        <button 
          onClick={refresh} 
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Refresh Data
        </button>
      </div>

      {/* Statistics Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="flex items-center">
            <div className="p-3 bg-red-100 rounded-full">
              <span className="text-2xl">🚨</span>
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total SOS Requests</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.totalSOS}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="flex items-center">
            <div className="p-3 bg-yellow-100 rounded-full">
              <span className="text-2xl">⏳</span>
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Active Emergencies</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.activeSOS}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="flex items-center">
            <div className="p-3 bg-green-100 rounded-full">
              <span className="text-2xl">✅</span>
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Resolved</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.resolvedSOS}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="flex items-center">
            <div className="p-3 bg-blue-100 rounded-full">
              <span className="text-2xl">👮</span>
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Total Responders</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.totalResponders}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="flex items-center">
            <div className="p-3 bg-green-100 rounded-full">
              <span className="text-2xl">🟢</span>
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Available</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.availableResponders}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="flex items-center">
            <div className="p-3 bg-purple-100 rounded-full">
              <span className="text-2xl">⏱️</span>
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-600">Avg Response Time</p>
              <p className="text-2xl font-semibold text-gray-900">{stats.averageResponseTime}m</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* All SOS Requests */}
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">🚨 All Emergency Requests</h2>
          
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {allSOS.length ? allSOS.map((sos) => (
              <div 
                key={sos.id} 
                className={`border rounded-lg p-4 cursor-pointer transition-colors ${
                  selectedSOS?.id === sos.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'
                }`}
                onClick={() => setSelectedSOS(sos)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-2">
                      <span className="text-lg">
                        {sos.emergency_type === 'medical' ? '🏥' : 
                         sos.emergency_type === 'fire' ? '🔥' : 
                         sos.emergency_type === 'police' ? '👮' : '🚁'}
                      </span>
                      <span className="font-semibold text-gray-800">
                        {sos.emergency_type.toUpperCase()}
                      </span>
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${getPriorityColor(sos.priority || 'medium')}`}>
                        {(sos.priority || 'medium').toUpperCase()}
                      </span>
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${getStatusColor(sos.status)}`}>
                        {sos.status.toUpperCase()}
                      </span>
                    </div>
                    
                    <p className="text-sm text-gray-600 mb-2">
                      {sos.message || 'No description provided'}
                    </p>
                    
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>{new Date(sos.created_at).toLocaleString()}</span>
                      <span>Confidence: {((sos.confidence || 0.5) * 100).toFixed(0)}%</span>
                    </div>
                    
                    {sos.name && (
                      <div className="text-xs text-gray-600 mt-1">
                        Reporter: {sos.name} {sos.phone && `(${sos.phone})`}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )) : (
              <div className="text-center py-8 text-gray-600">
                <div className="text-4xl mb-2">📭</div>
                <p>No emergency requests</p>
              </div>
            )}
          </div>
        </div>

        {/* Responder Status */}
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">👮 Responder Status</h2>
          
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {responderStatuses.length ? responderStatuses.map((responder) => (
              <div key={responder.org_id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-2">
                      <span className="font-semibold text-gray-800">
                        {responder.org_name || responder.org_id}
                      </span>
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${getResponderStatusColor(responder.status)}`}>
                        {responder.status.toUpperCase()}
                      </span>
                    </div>
                    
                    <div className="text-xs text-gray-500">
                      Last updated: {new Date(responder.updated_at).toLocaleString()}
                    </div>
                    
                    {responder.location && (
                      <div className="text-xs text-gray-600 mt-1">
                        Location: {responder.location.coordinates ? 
                          `${responder.location.coordinates[1].toFixed(5)}, ${responder.location.coordinates[0].toFixed(5)}` : 
                          'Unknown'
                        }
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )) : (
              <div className="text-center py-8 text-gray-600">
                <div className="text-4xl mb-2">👮</div>
                <p>No responders online</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Map View */}
      {selectedSOS && (
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-4">📍 Emergency Location Map</h2>
          <EmergencyMap
            center={selectedSOS.location?.coordinates ? {
              lat: selectedSOS.location.coordinates[1],
              lng: selectedSOS.location.coordinates[0]
            } : { lat: 0, lng: 0 }}
            zoom={15}
            sosLocation={selectedSOS.location?.coordinates ? {
              lat: selectedSOS.location.coordinates[1],
              lng: selectedSOS.location.coordinates[0]
            } : undefined}
            className="w-full h-96"
          />
        </div>
      )}
    </div>
  );
}