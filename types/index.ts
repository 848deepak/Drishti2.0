import { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson';

// Core Data Types
export interface RoadSegment {
  id: number;
  segment_name: string;
  geometry: Feature<LineString>;
  base_capacity: number;
  base_travel_time: number;
  road_type: 'highway' | 'arterial' | 'local';
  start_node: string;
  end_node: string;
}

export interface SafeLocation {
  id: number;
  name: string;
  location: Feature<Point>;
  type: 'shelter' | 'hospital';
  capacity: number;
}

export interface HazardScenario {
  id: number;
  name: string;
  description: string;
  affected_segments: Record<string, SegmentStatus>;
  hazard_zones: FeatureCollection<Polygon>;
}

export interface SegmentStatus {
  status: 'blocked' | 'congested' | 'normal';
  multiplier: number;
  hazard_type: 'flood' | 'fire' | 'earthquake';
}

// API Request/Response Types
export interface RouteOptimizationRequest {
  origin: [number, number];
  destination: [number, number];
  scenarioId: string;
}

export interface RouteOptimizationResponse {
  route: Feature<LineString>;
  metrics: {
    distance: number;
    estimatedTime: number;
    segmentsPassed: number;
  };
  kpis: {
    timeSavedVsStatic: number;
    totalEvacueesServed: number;
    riskReduction: number;
  };
}

export interface HazardSimulationRequest {
  scenarioId: string;
}

export interface HazardSimulationResponse {
  affectedSegments: Record<string, SegmentStatus>;
  hazardZones: FeatureCollection<Polygon>;
}

// State Management Types
export interface MapState {
  selectedScenario: HazardScenario | null;
  origin: [number, number] | null;
  destination: [number, number] | null;
  optimizedRoute: Feature<LineString> | null;
  hazardZones: FeatureCollection<Polygon> | null;
  affectedSegments: Record<string, SegmentStatus>;
  kpis: RouteKPIs | null;
  isCalculating: boolean;
  roadSegments: RoadSegment[];
  safeLocations: SafeLocation[];
}

export interface RouteKPIs {
  timeSavedVsStatic: number;
  totalTravelTime: number;
  segmentsAvoided: number;
  evacueesCapacityServed: number;
  riskReduction: number;
}

// Component Props Types
export interface MapVisualizationProps {
  onOriginSelect: (coordinates: [number, number]) => void;
  onDestinationSelect: (coordinates: [number, number]) => void;
  selectedScenario: HazardScenario | null;
  optimizedRoute: Feature<LineString> | null;
  hazardZones: FeatureCollection<Polygon> | null;
  affectedSegments: Record<string, SegmentStatus>;
  roadSegments: RoadSegment[];
  safeLocations: SafeLocation[];
}

export interface ControlPanelProps {
  scenarios: HazardScenario[];
  selectedScenario: HazardScenario | null;
  onScenarioSelect: (scenario: HazardScenario) => void;
  onCalculateRoute: () => void;
  onSimulateDisruption: () => void;
  kpis: RouteKPIs | null;
  isCalculating: boolean;
}

export interface KPIDashboardProps {
  kpis: RouteKPIs | null;
  isCalculating: boolean;
}

// Demo Types
export interface DemoStep {
  id: string;
  title: string;
  description: string;
  action: () => Promise<void>;
  delay?: number;
}

export interface DemoRunnerProps {
  onComplete: () => void;
}
