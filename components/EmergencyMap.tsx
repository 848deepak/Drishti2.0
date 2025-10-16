'use client';

import { useEffect, useRef, useState } from 'react';
import { loadGoogleMaps } from '@/lib/google-maps-loader';

interface EmergencyMapProps {
  center: { lat: number; lng: number };
  zoom?: number;
  sosLocation?: { lat: number; lng: number };
  responderLocation?: { lat: number; lng: number };
  route?: google.maps.DirectionsResult;
  onLocationSelect?: (location: { lat: number; lng: number }) => void;
  className?: string;
}

export default function EmergencyMap({
  center,
  zoom = 15,
  sosLocation,
  responderLocation,
  route,
  onLocationSelect,
  className = 'w-full h-96'
}: EmergencyMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const directionsServiceRef = useRef<google.maps.DirectionsService | null>(null);
  const directionsRendererRef = useRef<google.maps.DirectionsRenderer | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  // Initialize map
  useEffect(() => {
    if (!mapRef.current || isLoaded) return;

    const initMap = () => {
      if (!window.google?.maps) {
        console.error('Google Maps not loaded');
        return;
      }

      const map = new google.maps.Map(mapRef.current!, {
        center,
        zoom,
        mapTypeId: google.maps.MapTypeId.ROADMAP,
        styles: [
          {
            featureType: 'poi',
            elementType: 'labels',
            stylers: [{ visibility: 'off' }]
          }
        ]
      });

      mapInstanceRef.current = map;
      directionsServiceRef.current = new google.maps.DirectionsService();
      directionsRendererRef.current = new google.maps.DirectionsRenderer({
        suppressMarkers: false,
        polylineOptions: {
          strokeColor: '#FF0000',
          strokeWeight: 4,
          strokeOpacity: 0.8
        }
      });
      directionsRendererRef.current.setMap(map);

      // Add click listener for location selection
      if (onLocationSelect) {
        map.addListener('click', (event: google.maps.MapMouseEvent) => {
          if (event.latLng) {
            onLocationSelect({
              lat: event.latLng.lat(),
              lng: event.latLng.lng()
            });
          }
        });
      }

      setIsLoaded(true);
    };

    // Load Google Maps using shared loader
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (apiKey) {
      loadGoogleMaps(apiKey, { libraries: ['places'] })
        .then(initMap)
        .catch((error) => {
          console.error('Failed to load Google Maps:', error);
        });
    } else {
      console.warn('Google Maps API key not found');
    }
  }, [center, zoom, onLocationSelect, isLoaded]);

  // Update map center
  useEffect(() => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setCenter(center);
    }
  }, [center]);

  // Add SOS location marker
  useEffect(() => {
    if (!mapInstanceRef.current || !sosLocation) return;

    const marker = new google.maps.Marker({
      position: sosLocation,
      map: mapInstanceRef.current,
      title: 'Emergency Location',
      icon: {
        url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(`
          <svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="14" fill="#FF0000" stroke="#FFFFFF" stroke-width="2"/>
            <text x="16" y="20" text-anchor="middle" fill="white" font-size="16" font-weight="bold">!</text>
          </svg>
        `),
        scaledSize: new google.maps.Size(32, 32),
        anchor: new google.maps.Point(16, 16)
      }
    });

    const infoWindow = new google.maps.InfoWindow({
      content: `
        <div class="p-2">
          <h3 class="font-semibold text-red-600">🚨 Emergency Location</h3>
          <p class="text-sm text-gray-600">SOS Alert Active</p>
        </div>
      `
    });

    marker.addListener('click', () => {
      infoWindow.open(mapInstanceRef.current, marker);
    });

    return () => {
      marker.setMap(null);
    };
  }, [sosLocation]);

  // Add responder location marker
  useEffect(() => {
    if (!mapInstanceRef.current || !responderLocation) return;

    const marker = new google.maps.Marker({
      position: responderLocation,
      map: mapInstanceRef.current,
      title: 'Responder Location',
      icon: {
        url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(`
          <svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="14" fill="#00FF00" stroke="#FFFFFF" stroke-width="2"/>
            <text x="16" y="20" text-anchor="middle" fill="white" font-size="12" font-weight="bold">R</text>
          </svg>
        `),
        scaledSize: new google.maps.Size(32, 32),
        anchor: new google.maps.Point(16, 16)
      }
    });

    const infoWindow = new google.maps.InfoWindow({
      content: `
        <div class="p-2">
          <h3 class="font-semibold text-green-600">🚑 Responder</h3>
          <p class="text-sm text-gray-600">Emergency Response Team</p>
        </div>
      `
    });

    marker.addListener('click', () => {
      infoWindow.open(mapInstanceRef.current, marker);
    });

    return () => {
      marker.setMap(null);
    };
  }, [responderLocation]);

  // Render route
  useEffect(() => {
    if (!directionsRendererRef.current || !route) return;

    directionsRendererRef.current.setDirections(route);
  }, [route]);

  // Calculate and display route
  const calculateRoute = async (
    origin: { lat: number; lng: number },
    destination: { lat: number; lng: number }
  ): Promise<google.maps.DirectionsResult | null> => {
    if (!directionsServiceRef.current) return null;

    try {
      const result = await directionsServiceRef.current.route({
        origin,
        destination,
        travelMode: google.maps.TravelMode.DRIVING,
        avoidHighways: false,
        avoidTolls: false
      });

      if (directionsRendererRef.current) {
        directionsRendererRef.current.setDirections(result);
      }

      return result;
    } catch (error) {
      console.error('Error calculating route:', error);
      return null;
    }
  };

  // Expose calculateRoute function
  useEffect(() => {
    if (mapInstanceRef.current) {
      (mapInstanceRef.current as google.maps.Map & { calculateRoute?: typeof calculateRoute }).calculateRoute = calculateRoute;
    }
  }, []);

  return (
    <div className={`relative ${className}`}>
      <div ref={mapRef} className="w-full h-full rounded-2xl border border-slate-200 shadow-sm" />
      {!isLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-50 rounded-2xl">
          <div className="text-center">
            <div className="loading-spinner mx-auto mb-3"></div>
            <p className="text-sm text-slate-600 font-medium">Loading emergency map...</p>
          </div>
        </div>
      )}
    </div>
  );
}
