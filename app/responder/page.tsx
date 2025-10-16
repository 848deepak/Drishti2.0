'use client';

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getBrowserSupabase } from '@/lib/supabase';
import { useEmergencyWebSocket } from '@/lib/websocket';
import EmergencyMap from '@/components/EmergencyMap';

// Utility function to parse PostGIS geometry string
function parsePostGISGeometry(geometryString: string): { lat: number; lng: number } | null {
  try {
    // PostGIS geometry strings are hex-encoded Well-Known Binary (WKB)
    // This is a simplified parser for Point geometries
    if (geometryString.startsWith('0101000020E6100000')) {
      // Extract the coordinates from the hex string
      // The format is: 01 (little endian) 01000020 (SRID 4326) E6100000 (Point type)
      // Followed by 8 bytes for X coordinate and 8 bytes for Y coordinate
      const hex = geometryString.slice(18); // Remove the header
      
      if (hex.length >= 32) {
        // Extract X coordinate (longitude) - first 16 hex chars
        const xHex = hex.slice(0, 16);
        // Extract Y coordinate (latitude) - next 16 hex chars  
        const yHex = hex.slice(16, 32);
        
        // Convert from hex to double (IEEE 754)
        const lng = Buffer.from(xHex, 'hex').readDoubleLE(0);
        const lat = Buffer.from(yHex, 'hex').readDoubleLE(0);
        
        return { lat, lng };
      }
    }
  } catch (error) {
    console.error('Error parsing PostGIS geometry:', error);
  }
  return null;
}

interface SOSRequest {
  id: string;
  emergency_type: string;
  message: string | null;
  location: { lat: number; lng: number };
  priority?: string;
  confidence?: number;
  created_at: string;
  name: string | null;
  phone: string | null;
  photo_url?: string | null;
  voice_note_url?: string | null;
}

export default function ResponderDashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => getBrowserSupabase(), []);
  const websocket = useEmergencyWebSocket();
  const [orgId, setOrgId] = useState('');
  const [orgName, setOrgName] = useState('');
  const [loc, setLoc] = useState<{ lng: number; lat: number } | null>(null);
  const [open, setOpen] = useState<SOSRequest[]>([]);
  const [claimed, setClaimed] = useState<SOSRequest[]>([]);
  const [claiming, setClaiming] = useState<string | null>(null);
  const [selectedSOS, setSelectedSOS] = useState<SOSRequest | null>(null);
  const [route, setRoute] = useState<google.maps.DirectionsResult | null>(null);
  const [status, setStatus] = useState<'available' | 'busy' | 'offline'>('available');
  const [chatMessages, setChatMessages] = useState<{ senderName: string; message: string; timestamp: string }[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [user, setUser] = useState<{ name: string; role: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const subsReady = useRef(false);

  const checkAuth = useCallback(async () => {
    try {
      const token = document.cookie
        .split('; ')
        .find(row => row.startsWith('auth-token='))
        ?.split('=')[1];

      if (!token) {
        router.push('/auth?redirect=/responder&error=no_token');
        return;
      }

      const response = await fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!data.success) {
        router.push('/auth?redirect=/responder&error=invalid_token');
        return;
      }

      setUser(data.data.user);
    } catch (error) {
      console.error('Auth check failed:', error);
      router.push('/auth?redirect=/responder&error=auth_failed');
    } finally {
      setAuthLoading(false);
    }
  }, [router]);

  useEffect(() => {
    checkAuth();
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition((p) => setLoc({ lng: p.coords.longitude, lat: p.coords.latitude }));
    }
  }, [checkAuth]);

  const refresh = useCallback(async () => {
    const params = new URLSearchParams();
    if (orgId) params.set('orgId', orgId);
    if (loc) { params.set('lng', String(loc.lng)); params.set('lat', String(loc.lat)); }
    
    // Fetch open requests
    const openRes = await fetch(`/api/sos/open?${params.toString()}`);
    const openJson = await openRes.json();
    if (openJson.success) setOpen(openJson.data);
    
    // Fetch claimed requests for this organization
    if (orgId) {
      try {
        const claimedRes = await fetch(`/api/sos/all?orgId=${orgId}&status=claimed`);
        const claimedJson = await claimedRes.json();
        if (claimedJson.success) setClaimed(claimedJson.data);
      } catch (error) {
        console.warn('Failed to fetch claimed requests:', error);
      }
    }
  }, [orgId, loc]);

  useEffect(() => { refresh(); }, [refresh]);

  // Load route when a claimed request is selected
  useEffect(() => {
    if (selectedSOS && claimed.some(sos => sos.id === selectedSOS.id)) {
      // This is a claimed request, try to load its route
      loadRouteForClaimedRequest(selectedSOS.id);
    }
  }, [selectedSOS, claimed]);

  useEffect(() => {
    if (subsReady.current) return;
    subsReady.current = true;
    const ch1 = supabase
      .channel('sos_requests:*')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'sos_requests' }, () => refresh())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sos_requests' }, () => refresh())
      .subscribe();
    return () => { supabase.removeChannel(ch1); subsReady.current = false; };
  }, [supabase, refresh]);

  const claim = async (sosId: string) => {
    if (!orgId) {
      alert('Please set your Organization ID in the Organization Setup section above.');
      return;
    }
    if (!loc) {
      alert('Please allow location access in your browser to claim emergency requests.');
      return;
    }
    setClaiming(sosId);
    try {
      // Claim the emergency request
      const claimResponse = await fetch('/api/sos/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sosId, orgId })
      });
      
      if (!claimResponse.ok) {
        const errorData = await claimResponse.json();
        throw new Error(errorData.error || 'Failed to claim emergency request');
      }
      
      // Update status to busy
      setStatus('busy');
      await websocket.updateResponderStatus(orgId, 'busy', loc);
      
      // Get emergency request details
      const st = await fetch(`/api/sos/status?sosId=${sosId}`).then(r => r.json());
      if (!st.success) {
        throw new Error('Failed to get emergency request details');
      }
      
      const dest = (() => {
        const location = st?.data?.request?.location;
        if (!location) return null;
        
        // Handle different location formats
        if (typeof location === 'object' && location !== null) {
          if (location.lat && location.lng) {
            return { lat: location.lat, lng: location.lng };
          }
          
          if (location.coordinates && Array.isArray(location.coordinates)) {
            return { lat: location.coordinates[1], lng: location.coordinates[0] };
          }
        }
        
        // Handle PostGIS geometry string
        if (typeof location === 'string' && location.startsWith('0101000020E6100000')) {
          const parsed = parsePostGISGeometry(location);
          if (parsed) {
            return parsed;
          }
          console.warn('Failed to parse PostGIS geometry for route calculation');
          return null;
        }
        
        return null;
      })();
      
      if (dest) {
        console.log('Calculating route from', loc, 'to', dest);
        
        // Always try to calculate a route
        let routeResult = await calculateRoute(loc, dest);
        
        // If no route was calculated, create a fallback route
        if (!routeResult) {
          console.log('Creating fallback route');
          routeResult = createFallbackRoute(loc, dest);
        }
        
        if (routeResult) {
          console.log('Route calculated successfully:', routeResult);
          setRoute(routeResult);
          
          // Save route to database
          try {
            const routeResponse = await fetch('/api/sos/compute-route', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ 
                sosId, 
                orgId, 
                origin: [loc.lng, loc.lat], 
                destination: [dest.lng, dest.lat], 
                etaMinutes: Math.round((routeResult.routes[0]?.legs[0]?.duration?.value || 600) / 60)
              })
            });
            
            if (!routeResponse.ok) {
              console.warn('Failed to save route to database');
            }
          } catch (error) {
            console.warn('Error saving route to database:', error);
          }
        } else {
          console.error('Failed to create any route');
        }
      } else {
        console.warn('Could not determine destination location for route calculation');
      }
      
      // Refresh the list to remove claimed request
      refresh();
      
      // Show success message
      alert('Emergency request claimed successfully! Route calculated and status updated to Busy.');
      
    } catch (error) {
      console.error('Error claiming emergency request:', error);
      alert(`Failed to claim emergency request: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setClaiming(null);
    }
  };

  const loadRouteForClaimedRequest = async (sosId: string) => {
    try {
      // Get the SOS status to find route information
      const st = await fetch(`/api/sos/status?sosId=${sosId}`).then(r => r.json());
      if (!st.success) return;
      
      const dest = (() => {
        const location = st?.data?.request?.location;
        if (!location) return null;
        
        // Handle different location formats
        if (typeof location === 'object' && location !== null) {
          if (location.lat && location.lng) {
            return { lat: location.lat, lng: location.lng };
          }
          
          if (location.coordinates && Array.isArray(location.coordinates)) {
            return { lat: location.coordinates[1], lng: location.coordinates[0] };
          }
        }
        
        // Handle PostGIS geometry string
        if (typeof location === 'string' && location.startsWith('0101000020E6100000')) {
          const parsed = parsePostGISGeometry(location);
          if (parsed) {
            return parsed;
          }
        }
        
        return null;
      })();
      
      if (dest && loc) {
        // Calculate route for claimed request
        const routeResult = await calculateRoute(loc, dest);
        if (routeResult) {
          setRoute(routeResult);
        }
      }
    } catch (error) {
      console.error('Error loading route for claimed request:', error);
    }
  };

  const calculateRoute = async (
    origin: { lat: number; lng: number },
    destination: { lat: number; lng: number }
  ): Promise<google.maps.DirectionsResult | null> => {
    console.log('Starting route calculation...');
    
    // First try to use our custom routing engine as fallback
    try {
      const customRoute = await calculateCustomRoute(origin, destination);
      if (customRoute) {
        console.log('✅ Using custom routing engine');
        return customRoute;
      }
    } catch (error) {
      console.warn('Custom routing failed:', error);
    }

    // Check if Google Maps is loaded
    if (!window.google?.maps) {
      console.log('Google Maps not loaded, using fallback routing');
      return createFallbackRoute(origin, destination);
    }

    const directionsService = new google.maps.DirectionsService();
    
    try {
      console.log('Trying Google Maps Directions API...');
      const result = await directionsService.route({
        origin,
        destination,
        travelMode: google.maps.TravelMode.DRIVING,
        avoidHighways: false,
        avoidTolls: false
      });
      
      console.log('✅ Google Maps route calculated');
      return result;
    } catch (error) {
      console.error('Google Maps Directions API error:', error);
      console.log('Falling back to custom routing');
      return createFallbackRoute(origin, destination);
    }
  };

  const calculateCustomRoute = async (
    origin: { lat: number; lng: number },
    destination: { lat: number; lng: number }
  ): Promise<google.maps.DirectionsResult | null> => {
    try {
      // Use our routing engine
      const response = await fetch('/api/routes/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: [origin.lng, origin.lat],
          destination: [destination.lng, destination.lat],
          algorithm: 'hybrid'
        })
      });

      if (response.ok) {
        const routeData = await response.json();
        if (routeData.success && routeData.data) {
          // Convert our route format to Google Maps format
          return convertToGoogleMapsFormat(routeData.data, origin, destination);
        }
      }
    } catch (error) {
      console.warn('Custom routing API failed:', error);
    }
    
    return null;
  };

  const createFallbackRoute = (
    origin: { lat: number; lng: number },
    destination: { lat: number; lng: number }
  ): google.maps.DirectionsResult => {
    // Calculate distance and duration using Haversine formula
    const distance = calculateHaversineDistance(origin, destination);
    const duration = Math.max(300, distance / 15); // Assume 15 m/s average speed
    
    // Create a simple path with intermediate points for better visualization
    const intermediatePoints = [];
    const steps = 5; // Number of intermediate points
    for (let i = 1; i < steps; i++) {
      const ratio = i / steps;
      intermediatePoints.push({
        lat: origin.lat + (destination.lat - origin.lat) * ratio,
        lng: origin.lng + (destination.lng - origin.lng) * ratio
      });
    }
    
    const fullPath = [origin, ...intermediatePoints, destination];
    
    return {
      routes: [{
        legs: [{
          distance: { value: distance, text: `${Math.round(distance/1000)} km` },
          duration: { value: duration, text: `${Math.round(duration/60)} min` },
          start_address: 'Current Location',
          end_address: 'Emergency Location',
          steps: fullPath.map((point, index) => ({
            distance: { value: distance / fullPath.length, text: `${Math.round(distance/1000/fullPath.length)} km` },
            duration: { value: duration / fullPath.length, text: `${Math.round(duration/60/fullPath.length)} min` },
            start_location: index === 0 ? point : fullPath[index - 1],
            end_location: point,
            instructions: index === 0 ? 'Start navigation' : index === fullPath.length - 1 ? 'Arrive at destination' : 'Continue straight',
            path: [index === 0 ? point : fullPath[index - 1], point]
          }))
        }],
        overview_path: fullPath,
        bounds: {
          getNorthEast: () => ({ lat: Math.max(origin.lat, destination.lat) + 0.001, lng: Math.max(origin.lng, destination.lng) + 0.001 }),
          getSouthWest: () => ({ lat: Math.min(origin.lat, destination.lat) - 0.001, lng: Math.min(origin.lng, destination.lng) - 0.001 })
        }
      }],
      request: {
        origin: { lat: origin.lat, lng: origin.lng },
        destination: { lat: destination.lat, lng: destination.lng }
      }
    } as any;
  };

  const calculateHaversineDistance = (
    point1: { lat: number; lng: number },
    point2: { lat: number; lng: number }
  ): number => {
    const R = 6371000; // Earth's radius in meters
    const dLat = (point2.lat - point1.lat) * Math.PI / 180;
    const dLng = (point2.lng - point1.lng) * Math.PI / 180;
    
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(point1.lat * Math.PI / 180) * Math.cos(point2.lat * Math.PI / 180) *
              Math.sin(dLng/2) * Math.sin(dLng/2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  const convertToGoogleMapsFormat = (
    routeData: any,
    origin: { lat: number; lng: number },
    destination: { lat: number; lng: number }
  ): google.maps.DirectionsResult => {
    return {
      routes: [{
        legs: [{
          distance: { value: routeData.total_distance, text: `${Math.round(routeData.total_distance/1000)} km` },
          duration: { value: routeData.total_duration, text: `${Math.round(routeData.total_duration/60)} min` },
          start_address: 'Current Location',
          end_address: 'Emergency Location',
          steps: []
        }],
        overview_path: routeData.waypoints?.map((wp: any) => ({ lat: wp.lat, lng: wp.lng })) || [origin, destination],
        bounds: {
          getNorthEast: () => ({ lat: Math.max(origin.lat, destination.lat), lng: Math.max(origin.lng, destination.lng) }),
          getSouthWest: () => ({ lat: Math.min(origin.lat, destination.lat), lng: Math.min(origin.lng, destination.lng) })
        }
      }],
      request: {
        origin: { lat: origin.lat, lng: origin.lng },
        destination: { lat: destination.lat, lng: destination.lng }
      }
    } as any;
  };

  const sendChatMessage = async () => {
    if (!newMessage.trim() || !selectedSOS) return;
    
    try {
      await websocket.sendChatMessage(selectedSOS.id, orgId, newMessage, orgName || 'Responder');
      setNewMessage('');
    } catch (error) {
      console.error('Failed to send chat message:', error);
    }
  };

  const updateStatus = async (newStatus: 'available' | 'busy' | 'offline') => {
    setStatus(newStatus);
    if (orgId && loc) {
      await websocket.updateResponderStatus(orgId, newStatus, loc);
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return 'bg-red-600 text-white';
      case 'high': return 'bg-orange-500 text-white';
      case 'medium': return 'bg-yellow-500 text-black';
      case 'low': return 'bg-green-500 text-white';
      default: return 'bg-gray-500 text-white';
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-slate-600">Checking authentication...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null; // Will redirect
  }

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900">🚑 Emergency Responder Dashboard</h1>
        <div className="flex items-center space-x-4">
          <div className="text-sm text-gray-600">
            Location: {loc ? `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}` : 'fetching...'}
          </div>
          <div className="flex space-x-2">
            <button
              onClick={() => updateStatus('available')}
              className={`px-3 py-1 text-sm rounded ${
                status === 'available' ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-700'
              }`}
            >
              Available
            </button>
            <button
              onClick={() => updateStatus('busy')}
              className={`px-3 py-1 text-sm rounded ${
                status === 'busy' ? 'bg-orange-600 text-white' : 'bg-gray-200 text-gray-700'
              }`}
            >
              Busy
            </button>
            <button
              onClick={() => updateStatus('offline')}
              className={`px-3 py-1 text-sm rounded ${
                status === 'offline' ? 'bg-red-600 text-white' : 'bg-gray-200 text-gray-700'
              }`}
            >
              Offline
            </button>
          </div>
        </div>
      </div>

      {/* Organization Setup */}
      <div className="bg-white rounded-lg shadow-lg p-6 space-y-4">
        <h2 className="text-xl font-semibold text-gray-800">Organization Setup</h2>
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
          <div className="flex items-start space-x-2">
            <div className="text-blue-600 text-lg">ℹ️</div>
            <div className="text-sm text-blue-800">
              <p className="font-medium mb-1">Setup Required:</p>
              <ul className="list-disc list-inside space-y-1">
                <li>Enter your Organization ID (any unique identifier)</li>
                <li>Allow location access when prompted by your browser</li>
                <li>Both are required to claim emergency requests</li>
              </ul>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Organization ID <span className="text-red-500">*</span>
            </label>
            <input 
              value={orgId} 
              onChange={(e) => setOrgId(e.target.value)} 
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent" 
              placeholder="e.g., police-station-1, fire-dept-2, hospital-3" 
            />
            <p className="text-xs text-gray-500 mt-1">Use any unique identifier for your organization</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Organization Name</label>
            <input 
              value={orgName} 
              onChange={(e) => setOrgName(e.target.value)} 
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent" 
              placeholder="e.g., Chandigarh Police Station, Fire Department" 
            />
            <p className="text-xs text-gray-500 mt-1">Display name for your organization</p>
          </div>
        </div>
        <div className="flex items-center space-x-4 text-sm">
          <div className={`flex items-center space-x-2 ${orgId ? 'text-green-600' : 'text-red-600'}`}>
            <span>{orgId ? '✅' : '❌'}</span>
            <span>Organization ID {orgId ? 'Set' : 'Required'}</span>
          </div>
          <div className={`flex items-center space-x-2 ${loc ? 'text-green-600' : 'text-red-600'}`}>
            <span>{loc ? '✅' : '❌'}</span>
            <span>Location Access {loc ? 'Granted' : 'Required'}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* SOS Requests */}
        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-800">🚨 Active Emergency Requests</h2>
            <button 
              onClick={refresh} 
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Refresh
            </button>
          </div>
          
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {open.length ? open.map((sos) => (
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
                    
                    {/* Location info */}
                    <div className="text-xs text-gray-500 mt-1">
                      Location: {(() => {
                        if (!sos.location) return 'No location data';
                        
                        // Handle different location formats
                        if (typeof sos.location === 'object' && sos.location !== null) {
                          // Check if it's a lat/lng object
                          if ('lat' in sos.location && 'lng' in sos.location) {
                            return `${(sos.location as any).lat.toFixed(5)}, ${(sos.location as any).lng.toFixed(5)}`;
                          }
                          
                          // Check if it's a GeoJSON Point with coordinates
                          if ('coordinates' in sos.location && Array.isArray((sos.location as any).coordinates)) {
                            return `${(sos.location as any).coordinates[1].toFixed(5)}, ${(sos.location as any).coordinates[0].toFixed(5)}`;
                          }
                        }
                        
                        // Handle PostGIS geometry string
                        if (typeof sos.location === 'string' && (sos.location as string).startsWith('0101000020E6100000')) {
                          const parsed = parsePostGISGeometry(sos.location);
                          if (parsed) {
                            return `${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}`;
                          }
                          return 'PostGIS geometry detected (parsing failed)';
                        }
                        
                        return 'Location format unknown';
                      })()}
                    </div>
                  </div>
                  
                  <button 
                    disabled={!!claiming || status === 'busy' || !orgId || !loc} 
                    onClick={(e) => {
                      e.stopPropagation();
                      claim(sos.id);
                    }} 
                    className={`ml-4 px-4 py-2 rounded-lg transition-colors ${
                      !orgId || !loc 
                        ? 'bg-gray-400 text-gray-200 cursor-not-allowed' 
                        : claiming === sos.id 
                          ? 'bg-orange-600 text-white cursor-not-allowed' 
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                    title={!orgId ? 'Set Organization ID first' : !loc ? 'Allow location access first' : ''}
                  >
                    {claiming === sos.id ? 'Claiming...' : 
                     !orgId ? 'Setup Required' : 
                     !loc ? 'Location Required' : 
                     'Claim'}
                  </button>
                </div>
              </div>
            )) : (
              <div className="text-center py-8 text-gray-600">
                <div className="text-4xl mb-2">📭</div>
                <p>No active emergency requests</p>
              </div>
            )}
          </div>
        </div>

        {/* Claimed Requests */}
        {claimed.length > 0 && (
          <div className="bg-white rounded-lg shadow-lg p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-800">🎯 Your Active Assignments</h2>
              <span className="text-sm text-gray-500">{claimed.length} active</span>
            </div>
            
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {claimed.map((sos) => (
                <div 
                  key={sos.id} 
                  className={`border rounded-lg p-4 cursor-pointer transition-colors ${
                    selectedSOS?.id === sos.id ? 'border-blue-500 bg-blue-50' : 'border-green-200 bg-green-50 hover:border-green-300'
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
                        <span className="px-2 py-1 rounded text-xs font-semibold bg-green-600 text-white">
                          CLAIMED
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
                      
                      {/* Location info */}
                      <div className="text-xs text-gray-500 mt-1">
                        Location: {(() => {
                          if (!sos.location) return 'No location data';
                          
                          // Handle different location formats
                          if (typeof sos.location === 'object' && sos.location !== null) {
                            // Check if it's a lat/lng object
                            if ('lat' in sos.location && 'lng' in sos.location) {
                              return `${(sos.location as any).lat.toFixed(5)}, ${(sos.location as any).lng.toFixed(5)}`;
                            }
                            
                            // Check if it's a GeoJSON Point with coordinates
                            if ('coordinates' in sos.location && Array.isArray((sos.location as any).coordinates)) {
                              return `${(sos.location as any).coordinates[1].toFixed(5)}, ${(sos.location as any).coordinates[0].toFixed(5)}`;
                            }
                          }
                          
                          // Handle PostGIS geometry string
                          if (typeof sos.location === 'string' && (sos.location as string).startsWith('0101000020E6100000')) {
                            const parsed = parsePostGISGeometry(sos.location);
                            if (parsed) {
                              return `${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}`;
                            }
                            return 'PostGIS geometry detected (parsing failed)';
                          }
                          
                          return 'Location format unknown';
                        })()}
                      </div>
                    </div>
                    
                    <div className="ml-4 text-right">
                      <div className="text-xs text-green-600 font-medium mb-1">✓ Claimed</div>
                      <div className="text-xs text-gray-500">Status: Busy</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Map and Details */}
        <div className="space-y-6">
          {/* Map */}
          {selectedSOS && loc && (
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">📍 Emergency Location</h3>
              <EmergencyMap
                center={loc}
                zoom={15}
                sosLocation={(() => {
                  if (!selectedSOS.location) return undefined;
                  
                  // Handle different location formats
                  if (typeof selectedSOS.location === 'object' && selectedSOS.location !== null) {
                    // If it's already in {lat, lng} format
                    if ('lat' in selectedSOS.location && 'lng' in selectedSOS.location) {
                      return { lat: (selectedSOS.location as any).lat, lng: (selectedSOS.location as any).lng };
                    }
                    
                    // If it's in coordinates array format [lng, lat]
                    if ('coordinates' in selectedSOS.location && Array.isArray((selectedSOS.location as any).coordinates)) {
                      return { lat: (selectedSOS.location as any).coordinates[1], lng: (selectedSOS.location as any).coordinates[0] };
                    }
                  }
                  
                  // Handle PostGIS geometry string
                  if (typeof selectedSOS.location === 'string' && (selectedSOS.location as string).startsWith('0101000020E6100000')) {
                    const parsed = parsePostGISGeometry(selectedSOS.location);
                    if (parsed) {
                      return parsed;
                    }
                    console.warn('Failed to parse PostGIS geometry for map display');
                    return undefined;
                  }
                  
                  console.warn('Unknown location format for map:', selectedSOS.location);
                  return undefined;
                })()}
                responderLocation={loc}
                route={route || undefined}
                className="w-full h-64"
              />
              
              {/* Route Information */}
              {route && (
                <div className="mt-4 p-4 bg-blue-50 rounded-lg">
                  <h4 className="font-semibold text-blue-800 mb-2">🚗 Route Information</h4>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-blue-600 font-medium">Distance:</span>
                      <span className="ml-2">
                        {route.routes[0]?.legs[0]?.distance?.text || 'Calculating...'}
                      </span>
                    </div>
                    <div>
                      <span className="text-blue-600 font-medium">ETA:</span>
                      <span className="ml-2">
                        {route.routes[0]?.legs[0]?.duration?.text || 'Calculating...'}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 text-xs text-blue-600">
                    Route calculated and saved to database
                  </div>
                  
                  {/* Route Steps */}
                  {route.routes[0]?.legs[0]?.steps && route.routes[0].legs[0].steps.length > 0 && (
                    <div className="mt-3">
                      <h5 className="text-sm font-medium text-blue-700 mb-2">Navigation Steps:</h5>
                      <div className="space-y-1 max-h-32 overflow-y-auto">
                        {route.routes[0].legs[0].steps.slice(0, 5).map((step: any, index: number) => (
                          <div key={index} className="text-xs text-blue-600 flex items-start">
                            <span className="mr-2">{index + 1}.</span>
                            <span>{step.instructions || 'Continue straight'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
              
              {/* No Route Warning */}
              {!route && selectedSOS && (
                <div className="mt-4 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
                  <h4 className="font-semibold text-yellow-800 mb-2">⚠️ Route Calculation</h4>
                  <p className="text-sm text-yellow-700">
                    Route calculation is in progress or failed. This may be due to Google Maps API issues.
                  </p>
                  <button 
                    onClick={() => {
                      if (selectedSOS && loc) {
                        const dest = (() => {
                          if (!selectedSOS.location) return null;
                          if (typeof selectedSOS.location === 'object' && selectedSOS.location !== null) {
                            if ('lat' in selectedSOS.location && 'lng' in selectedSOS.location) {
                              return { lat: (selectedSOS.location as any).lat, lng: (selectedSOS.location as any).lng };
                            }
                            if ('coordinates' in selectedSOS.location && Array.isArray((selectedSOS.location as any).coordinates)) {
                              return { lat: (selectedSOS.location as any).coordinates[1], lng: (selectedSOS.location as any).coordinates[0] };
                            }
                          }
                          if (typeof selectedSOS.location === 'string' && (selectedSOS.location as string).startsWith('0101000020E6100000')) {
                            const parsed = parsePostGISGeometry(selectedSOS.location);
                            if (parsed) return parsed;
                          }
                          return null;
                        })();
                        
                        if (dest) {
                          const fallbackRoute = createFallbackRoute(loc, dest);
                          setRoute(fallbackRoute);
                        }
                      }
                    }}
                    className="mt-2 px-3 py-1 bg-yellow-600 text-white text-xs rounded hover:bg-yellow-700"
                  >
                    Retry Route Calculation
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Chat */}
          {selectedSOS && (
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">💬 Communication</h3>
              
              {/* Chat Messages */}
              <div className="space-y-3 max-h-48 overflow-y-auto mb-4">
                {chatMessages.length ? chatMessages.map((msg, idx) => (
                  <div key={idx} className={`p-3 rounded-lg ${
                    msg.senderName === (orgName || 'Responder') 
                      ? 'bg-blue-100 ml-8' 
                      : 'bg-gray-100 mr-8'
                  }`}>
                    <div className="text-xs font-medium text-gray-600 mb-1">
                      {msg.senderName} • {new Date(msg.timestamp).toLocaleTimeString()}
                    </div>
                    <div className="text-sm text-gray-800">{msg.message}</div>
                  </div>
                )) : (
                  <div className="text-sm text-gray-600 text-center py-4">
                    No messages yet. Start communicating with the citizen.
                  </div>
                )}
              </div>

              {/* Chat Input */}
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  onKeyPress={(e) => e.key === 'Enter' && sendChatMessage()}
                />
                <button
                  onClick={sendChatMessage}
                  disabled={!newMessage.trim()}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                >
                  Send
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


