import { create } from 'zustand';
import { HazardScenario, RoadSegment, SafeLocation, RouteKPIs, SegmentStatus } from '@/types';
import { Feature, LineString } from 'geojson';

interface MapState {
  // Core state
  selectedScenario: HazardScenario | null;
  origin: [number, number] | null;
  destination: [number, number] | null;
  optimizedRoute: Feature<LineString> | null;
  hazardZones: Feature<LineString>[] | null;
  affectedSegments: Record<string, SegmentStatus>;
  kpis: RouteKPIs | null;
  isCalculating: boolean;
  
  // Data
  roadSegments: RoadSegment[];
  safeLocations: SafeLocation[];
  scenarios: HazardScenario[];
  
  // Actions
  setScenario: (scenario: HazardScenario) => void;
  setOrigin: (coordinates: [number, number] | null) => void;
  setDestination: (coordinates: [number, number] | null) => void;
  setOptimizedRoute: (route: Feature<LineString> | null) => void;
  setHazardZones: (zones: Feature<LineString>[] | null) => void;
  setAffectedSegments: (segments: Record<string, SegmentStatus>) => void;
  setKPIs: (kpis: RouteKPIs | null) => void;
  setIsCalculating: (calculating: boolean) => void;
  
  // Data setters
  setRoadSegments: (segments: RoadSegment[]) => void;
  setSafeLocations: (locations: SafeLocation[]) => void;
  setScenarios: (scenarios: HazardScenario[]) => void;
  
  // Complex actions
  calculateRoute: () => Promise<void>;
  simulateDisruption: (segmentId: string) => void;
  reset: () => void;
}

export const useMapStore = create<MapState>((set, get) => ({
  // Initial state
  selectedScenario: null,
  origin: null,
  destination: null,
  optimizedRoute: null,
  hazardZones: null,
  affectedSegments: {},
  kpis: null,
  isCalculating: false,
  roadSegments: [],
  safeLocations: [],
  scenarios: [],

  // Basic setters
  setScenario: (scenario) => set({ selectedScenario: scenario }),
  setOrigin: (coordinates) => set({ origin: coordinates }),
  setDestination: (coordinates) => set({ destination: coordinates }),
  setOptimizedRoute: (route) => set({ optimizedRoute: route }),
  setHazardZones: (zones) => set({ hazardZones: zones }),
  setAffectedSegments: (segments) => set({ affectedSegments: segments }),
  setKPIs: (kpis) => set({ kpis }),
  setIsCalculating: (calculating) => set({ isCalculating: calculating }),
  
  // Data setters
  setRoadSegments: (segments) => set({ roadSegments: segments }),
  setSafeLocations: (locations) => set({ safeLocations: locations }),
  setScenarios: (scenarios) => set({ scenarios }),

  // Complex actions
  calculateRoute: async () => {
    const state = get();
    if (!state.origin || !state.destination || !state.selectedScenario) {
      return;
    }

    set({ isCalculating: true });

    try {
      const response = await fetch('/api/route-optimization', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          origin: state.origin,
          destination: state.destination,
          scenarioId: state.selectedScenario.id.toString(),
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to calculate route');
      }

      const data = await response.json();
      
      set({
        optimizedRoute: data.route,
        kpis: data.kpis,
        isCalculating: false,
      });
    } catch (error) {
      console.error('Error calculating route:', error);
      set({ isCalculating: false });
    }
  },

  simulateDisruption: (segmentId: string) => {
    const state = get();
    const newAffectedSegments = {
      ...state.affectedSegments,
      [segmentId]: {
        status: 'blocked' as const,
        multiplier: 0,
        hazard_type: 'fire' as const,
      },
    };

    set({ affectedSegments: newAffectedSegments });
    
    // Automatically recalculate route
    get().calculateRoute();
  },

  reset: () => set({
    selectedScenario: null,
    origin: null,
    destination: null,
    optimizedRoute: null,
    hazardZones: null,
    affectedSegments: {},
    kpis: null,
    isCalculating: false,
  }),
}));
