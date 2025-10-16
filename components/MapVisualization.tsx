'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useMapStore } from '@/store/useMapStore';
import { loadGoogleMaps } from '@/lib/google-maps-loader';

// ===== TYPE DEFINITIONS =====

interface DisasterProgression {
  id: string;
  type: 'fire' | 'flood' | 'earthquake' | 'storm';
  currentZone: GeoJSON.Polygon;
  intensity: number;
  timestamp: Date;
  animationPhase: number;
}

interface AnimatedLayer {
  id: string;
  type: 'fire' | 'flood' | 'earthquake' | 'storm';
  polygon: google.maps.Polygon;
  animation: google.maps.Animation | null;
  intensity: number;
  timestamp: Date;
}

interface SimulationTimeState {
  currentTime: Date;
  isPlaying: boolean;
  speedMultiplier: number;
}

const MapVisualization: React.FC = () => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [roadPolylines, setRoadPolylines] = useState<google.maps.Polyline[]>([]);
  const [hazardPolygons, setHazardPolygons] = useState<google.maps.Polygon[]>([]);
  const [safeMarkers, setSafeMarkers] = useState<google.maps.Marker[]>([]);
  const [routePolyline, setRoutePolyline] = useState<google.maps.Polyline | null>(null);
  const [originMarker, setOriginMarker] = useState<google.maps.Marker | null>(null);
  const [destinationMarker, setDestinationMarker] = useState<google.maps.Marker | null>(null);
  
  // Simulation-specific state
  const [disasterProgressions, setDisasterProgressions] = useState<DisasterProgression[]>([]);
  const [animatedLayers, setAnimatedLayers] = useState<AnimatedLayer[]>([]);
  const [simulationTime, setSimulationTime] = useState<SimulationTimeState>({
    currentTime: new Date(),
    isPlaying: false,
    speedMultiplier: 1
  });
  const [animationFrame, setAnimationFrame] = useState<number>(0);

  const {
    optimizedRoute,
    hazardZones,
    affectedSegments,
    roadSegments,
    safeLocations,
    origin,
    destination,
    setOrigin,
    setDestination,
  } = useMapStore();

  // ===== SIMULATION ANIMATION METHODS =====

  /**
   * Update disaster progression animations
   */
  const updateDisasterAnimations = useCallback(() => {
    if (!map.current || !isMapLoaded) return;

    // Clear existing animated layers
    animatedLayers.forEach(layer => {
      layer.polygon.setMap(null);
    });

    const newAnimatedLayers: AnimatedLayer[] = [];

    // Process each disaster progression
    disasterProgressions.forEach(progression => {
      const animatedLayer = createAnimatedDisasterLayer(progression);
      if (animatedLayer) {
        newAnimatedLayers.push(animatedLayer);
      }
    });

    setAnimatedLayers(newAnimatedLayers);
  }, [disasterProgressions, isMapLoaded]);

  /**
   * Create animated disaster layer
   */
  const createAnimatedDisasterLayer = (progression: DisasterProgression): AnimatedLayer | null => {
    if (!map.current) return null;

    const coordinates = progression.currentZone.coordinates[0].map((coord: number[]) => ({
      lat: coord[1],
      lng: coord[0]
    }));

    const polygon = new google.maps.Polygon({
      paths: coordinates,
      map: map.current,
      ...getDisasterStyle(progression.type, progression.intensity, progression.animationPhase)
    });

    // Add animation based on disaster type
    const animation = getDisasterAnimation(progression.type, progression.animationPhase);

    return {
      id: progression.id,
      type: progression.type,
      polygon,
      animation,
      intensity: progression.intensity,
      timestamp: progression.timestamp
    };
  };

  /**
   * Get disaster-specific styling
   */
  const getDisasterStyle = (type: string, intensity: number, phase: number) => {
    const baseOpacity = 0.3 + (intensity * 0.4);
    const pulseOpacity = baseOpacity + (Math.sin(phase * 0.1) * 0.2);

    switch (type) {
      case 'fire':
        return {
          fillColor: `hsl(${20 + intensity * 20}, 100%, ${50 + intensity * 30}%)`,
          fillOpacity: pulseOpacity,
          strokeColor: `hsl(${20 + intensity * 20}, 100%, 40%)`,
          strokeOpacity: 0.8,
          strokeWeight: 2 + intensity * 2
        };
      
      case 'flood':
        return {
          fillColor: `hsl(${200 + intensity * 20}, 80%, ${60 + intensity * 20}%)`,
          fillOpacity: pulseOpacity,
          strokeColor: `hsl(${200 + intensity * 20}, 100%, 50%)`,
          strokeOpacity: 0.8,
          strokeWeight: 2 + intensity * 2
        };
      
      case 'earthquake':
        return {
          fillColor: `hsl(${30 + intensity * 30}, 90%, ${40 + intensity * 30}%)`,
          fillOpacity: pulseOpacity,
          strokeColor: `hsl(${30 + intensity * 30}, 100%, 30%)`,
          strokeOpacity: 0.9,
          strokeWeight: 3 + intensity * 3
        };
      
      case 'storm':
        return {
          fillColor: `hsl(${240 + intensity * 20}, 70%, ${50 + intensity * 30}%)`,
          fillOpacity: pulseOpacity,
          strokeColor: `hsl(${240 + intensity * 20}, 100%, 40%)`,
          strokeOpacity: 0.8,
          strokeWeight: 2 + intensity * 2
        };
      
      default:
        return {
          fillColor: '#ff0000',
          fillOpacity: baseOpacity,
          strokeColor: '#cc0000',
          strokeOpacity: 0.8,
          strokeWeight: 2
        };
    }
  };

  /**
   * Get disaster-specific animation
   */
  const getDisasterAnimation = (type: string, phase: number) => {
    // For now, return null as Google Maps doesn't have built-in polygon animations
    // In a real implementation, this would use custom animation libraries
    return null;
  };

  /**
   * Update route animations
   */
  const updateRouteAnimations = useCallback(() => {
    if (!routePolyline) return;

    // Animate route color based on safety level
    const safetyLevel = calculateRouteSafetyLevel();
    const color = getRouteSafetyColor(safetyLevel);
    
    routePolyline.setOptions({
      strokeColor: color,
      strokeOpacity: 0.8 + Math.sin(animationFrame * 0.05) * 0.2
    });
  }, [routePolyline, animationFrame]);

  /**
   * Calculate route safety level
   */
  const calculateRouteSafetyLevel = (): number => {
    // Simplified safety calculation
    // In a real implementation, this would check against disaster zones
    return 0.8; // 0-1 scale
  };

  /**
   * Get route safety color
   */
  const getRouteSafetyColor = (safetyLevel: number): string => {
    if (safetyLevel > 0.8) return '#10b981'; // Green - Safe
    if (safetyLevel > 0.6) return '#f59e0b'; // Yellow - Warning
    if (safetyLevel > 0.4) return '#f97316'; // Orange - Caution
    return '#ef4444'; // Red - Danger
  };

  /**
   * Start simulation animation loop
   */
  const startSimulationAnimation = useCallback(() => {
    if (!simulationTime.isPlaying) return;

    const animate = () => {
      if (!simulationTime.isPlaying) return;

      // Update animation frame
      setAnimationFrame(prev => prev + 1);

      // Update disaster progressions
      setDisasterProgressions(prev => 
        prev.map(progression => ({
          ...progression,
          animationPhase: progression.animationPhase + 0.1,
          intensity: Math.min(1, progression.intensity + 0.01)
        }))
      );

      // Update route animations
      updateRouteAnimations();

      // Continue animation
      requestAnimationFrame(animate);
    };

    requestAnimationFrame(animate);
  }, [simulationTime.isPlaying, updateRouteAnimations]);

  /**
   * Subscribe to simulation updates
   */
  const subscribeToSimulationUpdates = useCallback(() => {
    // This would integrate with the simulation engine
    // For now, we'll simulate updates
    const interval = setInterval(() => {
      if (simulationTime.isPlaying) {
        setDisasterProgressions(prev => 
          prev.map(progression => ({
            ...progression,
            animationPhase: progression.animationPhase + 0.1,
            intensity: Math.min(1, progression.intensity + 0.01)
          }))
        );
      }
    }, 1000 / simulationTime.speedMultiplier);

    return () => clearInterval(interval);
  }, [simulationTime.isPlaying, simulationTime.speedMultiplier]);

  /**
   * Load simulation data
   */
  const loadSimulationData = useCallback(async (simulationId: string) => {
    try {
      const response = await fetch(`/api/simulation/state?simulationId=${simulationId}`);
      if (!response.ok) return;

      const data = await response.json();
      
      // Update simulation time
      setSimulationTime({
        currentTime: new Date(data.currentTime),
        isPlaying: data.status === 'running',
        speedMultiplier: data.speedMultiplier || 1
      });

      // Update disaster progressions
      if (data.disasterStates) {
        const progressions: DisasterProgression[] = data.disasterStates.map((state: any) => ({
          id: state.id,
          type: state.disasterType,
          currentZone: state.affectedZone,
          intensity: state.intensity || 0.5,
          timestamp: new Date(state.timestamp),
          animationPhase: 0
        }));
        setDisasterProgressions(progressions);
      }
    } catch (error) {
      console.error('Failed to load simulation data:', error);
    }
  }, []);

  const setupMapLayers = useCallback(() => {
    if (!map.current) return;

    // Clear existing layers
    roadPolylines.forEach(polyline => polyline.setMap(null));
    hazardPolygons.forEach(polygon => polygon.setMap(null));
    safeMarkers.forEach(marker => marker.setMap(null));

    // Add road network
    const newRoadPolylines = roadSegments.map(segment => {
      const geom = segment.geometry as unknown as { coordinates: number[][] };
      const coordinates = geom.coordinates.map((coord: number[]) => ({
        lat: coord[1],
        lng: coord[0],
      }));

      return new google.maps.Polyline({
        path: coordinates,
        geodesic: true,
        strokeColor: '#64748b',
        strokeOpacity: 1.0,
        strokeWeight: 2,
        map: map.current!,
      });
    });
    setRoadPolylines(newRoadPolylines);

    // Add safe locations
    const newSafeMarkers = safeLocations.map(location => {
      const geom = location.location as unknown as { coordinates: number[] };
      const position = {
        lat: geom.coordinates[1],
        lng: geom.coordinates[0],
      };

      return new google.maps.Marker({
        position,
        map: map.current!,
        title: 'Safe Location',
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 8,
          fillColor: '#10b981',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
        },
      });
    });
    setSafeMarkers(newSafeMarkers);
  }, [roadSegments, safeLocations, hazardZones, affectedSegments, optimizedRoute, origin, destination, isMapLoaded]);

  useEffect(() => {
    if (map.current) return; // Initialize map only once

    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY as string;
    if (!apiKey) {
      console.error('Google Maps API key not found');
      return;
    }

    loadGoogleMaps(apiKey, { version: 'weekly', libraries: ['geometry'] })
      .then(() => {
        if (!mapContainer.current) return;

        // Chandigarh center
        const center = { lat: 30.7333, lng: 76.7794 };
        // Rough Punjab/Chandigarh bounds
        const bounds = new google.maps.LatLngBounds(
          { lat: 29.3, lng: 73.8 }, // SW
          { lat: 32.7, lng: 77.6 }  // NE
        );

        map.current = new google.maps.Map(mapContainer.current, {
          center,
          zoom: 11,
          restriction: { latLngBounds: bounds, strictBounds: true },
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
        });

        map.current.addListener('click', (e: google.maps.MapMouseEvent) => {
          if (!e.latLng) return;
          const coordinates = [e.latLng.lng(), e.latLng.lat()] as [number, number];
          
          // Allow toggling origin/destination or setting new ones
          if (!origin) {
            setOrigin(coordinates);
          } else if (!destination) {
            setDestination(coordinates);
          } else {
            // If both are set, allow clicking to set new origin/destination
            // This allows for dynamic route planning
            setOrigin(coordinates);
            setDestination(null); // Reset destination to allow new selection
          }
        });

        // Add keyboard listener for reset (Escape key)
        const handleKeyPress = (event: KeyboardEvent) => {
          if (event.key === 'Escape') {
            setOrigin(null);
            setDestination(null);
          }
        };
        
        document.addEventListener('keydown', handleKeyPress);
        
        // Store cleanup function
        (map.current as any).cleanup = () => {
          document.removeEventListener('keydown', handleKeyPress);
        };

        setIsMapLoaded(true);
        setupMapLayers();
      })
      .catch((err) => console.error(err));

    return () => {
      if (map.current) {
        // Cleanup handled by component unmount
      }
    };
  }, [setupMapLayers]);

  useEffect(() => {
    if (!map.current || !isMapLoaded) return;

    // Update hazard zones
    hazardPolygons.forEach(polygon => polygon.setMap(null));
    if (hazardZones) {
      const newHazardPolygons = hazardZones.map((zone: unknown) => {
        const typedZone = zone as { geometry: { coordinates: number[][][] }; properties?: { hazard_type?: string } };
        const coordinates = typedZone.geometry.coordinates[0].map((coord: number[]) => ({
          lat: coord[1],
          lng: coord[0],
        }));

        return new google.maps.Polygon({
          paths: coordinates,
          fillColor: typedZone.properties?.hazard_type === 'fire' ? '#ef4444' : '#3b82f6',
          fillOpacity: 0.3,
          strokeColor: typedZone.properties?.hazard_type === 'fire' ? '#dc2626' : '#2563eb',
          strokeOpacity: 0.8,
          strokeWeight: 2,
          map: map.current!,
        });
      });
      setHazardPolygons(newHazardPolygons);
    }

    // Update affected road segments
    roadPolylines.forEach(polyline => {
      const segmentId = polyline.get('segmentId');
      if (segmentId && affectedSegments[segmentId.toString()]) {
        const status = affectedSegments[segmentId.toString()].status;
        polyline.setOptions({
          strokeColor: status === 'blocked' ? '#dc2626' : '#f59e0b',
          strokeWeight: 4,
          strokeOpacity: 0.8,
        });
      } else {
        polyline.setOptions({
          strokeColor: '#64748b',
          strokeWeight: 2,
          strokeOpacity: 1.0,
        });
      }
    });

    // Update optimized route
    if (routePolyline) routePolyline.setMap(null);
    if (optimizedRoute) {
      const coordinates = optimizedRoute.geometry.coordinates.map((coord: number[]) => ({
        lat: coord[1],
        lng: coord[0],
      }));

      const newRoutePolyline = new google.maps.Polyline({
        path: coordinates,
        geodesic: true,
        strokeColor: '#10b981',
        strokeOpacity: 0.9,
        strokeWeight: 6,
        map: map.current!,
      });
      setRoutePolyline(newRoutePolyline);
    }

    // Update origin and destination markers
    if (originMarker) originMarker.setMap(null);
    if (destinationMarker) destinationMarker.setMap(null);

    if (origin) {
      const newOriginMarker = new google.maps.Marker({
        position: { lat: origin[1], lng: origin[0] },
        map: map.current!,
        title: 'Origin',
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 10,
          fillColor: '#3b82f6',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
        },
      });
      setOriginMarker(newOriginMarker);
    }

    if (destination) {
      const newDestinationMarker = new google.maps.Marker({
        position: { lat: destination[1], lng: destination[0] },
        map: map.current!,
        title: 'Destination',
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 10,
          fillColor: '#ef4444',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
        },
      });
      setDestinationMarker(newDestinationMarker);
    }

  }, [hazardZones, affectedSegments, optimizedRoute, origin, destination, isMapLoaded, roadPolylines, hazardPolygons, safeMarkers, routePolyline, originMarker, destinationMarker, setRoadPolylines, setSafeMarkers, setHazardPolygons, setRoutePolyline, setOriginMarker, setDestinationMarker]);

  // ===== SIMULATION ANIMATION EFFECTS =====

  // Start simulation animation when playing
  useEffect(() => {
    if (simulationTime.isPlaying) {
      startSimulationAnimation();
    }
  }, [simulationTime.isPlaying, startSimulationAnimation]);

  // Update disaster animations when progressions change
  useEffect(() => {
    updateDisasterAnimations();
  }, [disasterProgressions, updateDisasterAnimations]);

  // Subscribe to simulation updates
  useEffect(() => {
    const cleanup = subscribeToSimulationUpdates();
    return cleanup;
  }, [subscribeToSimulationUpdates]);

  // Load simulation data when simulationId changes
  useEffect(() => {
    // This would be triggered by a prop or context
    // For now, we'll simulate loading
    const simulationId = 'demo_simulation';
    if (simulationId) {
      loadSimulationData(simulationId);
    }
  }, [loadSimulationData]);

  return (
    <div className="w-full h-full">
      <div ref={mapContainer} className="w-full h-full" />
      
      {/* Map Controls */}
      <div className="absolute top-4 left-4 z-10">
        {/* Selection Status */}
        <div className="bg-white rounded-lg shadow-lg p-4 mb-4">
          <h3 className="text-sm font-medium text-gray-900 mb-2">Route Selection</h3>
          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <div className={`w-3 h-3 rounded-full ${origin ? 'bg-green-500' : 'bg-gray-300'}`}></div>
              <span className="text-sm text-gray-600">
                {origin ? `Origin: ${origin[1].toFixed(4)}, ${origin[0].toFixed(4)}` : 'Click to set origin'}
              </span>
            </div>
            <div className="flex items-center space-x-2">
              <div className={`w-3 h-3 rounded-full ${destination ? 'bg-red-500' : 'bg-gray-300'}`}></div>
              <span className="text-sm text-gray-600">
                {destination ? `Destination: ${destination[1].toFixed(4)}, ${destination[0].toFixed(4)}` : 'Click to set destination'}
              </span>
            </div>
            <div className="text-xs text-gray-500 mt-2">
              Press <kbd className="px-1 py-0.5 bg-gray-200 rounded">Esc</kbd> to reset
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg shadow-lg p-4 space-y-2">
          <h3 className="font-semibold text-gray-900">Map Legend</h3>
          <div className="space-y-1 text-sm">
            <div className="flex items-center space-x-2">
              <div className="w-4 h-1 bg-gray-500"></div>
              <span>Road Network</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-4 h-1 bg-red-500"></div>
              <span>Blocked Roads</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-4 h-1 bg-orange-500"></div>
              <span>Congested Roads</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-4 h-1 bg-green-500"></div>
              <span>Optimal Route</span>
            </div>
            <div className="flex items-center space-x-2">
              <div className="w-3 h-3 bg-green-500 rounded-full"></div>
              <span>Safe Locations</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MapVisualization;
