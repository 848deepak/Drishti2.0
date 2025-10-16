<!-- 6aa444e0-778c-4f31-be90-dd8debf8b754 19d87874-3566-4699-bb0a-01e869a8fe08 -->
# AI-Driven Multi-Hazard Evacuation Optimization MVP

## Tech Stack (Optimized for Vercel)

- **Frontend**: Next.js 14+ (App Router) + TypeScript + Tailwind CSS
- **Mapping**: Mapbox GL JS (professional-grade performance)
- **Backend**: Next.js API Routes (serverless functions)
- **Database**: Supabase (PostgreSQL + PostGIS extension)
- **Routing Engine**: NetworkX (Python) via Next.js API route
- **Deployment**: Vercel + Supabase Cloud
- **Containerization**: Docker (for local dev + future scaling)

## Architecture Overview

```
User → Next.js Frontend (Mapbox) 
       ↓
Next.js API Routes (/api/hazard-simulation, /api/route-optimization)
       ↓
Supabase PostGIS (Road Network) + NetworkX DRTCCR Algorithm
       ↓
Real-time Route Visualization (<1s recalculation)
```

## Implementation Steps

### 1. Project Setup & Configuration

**Files to Create:**

- `package.json` - Next.js 14, TypeScript, Mapbox GL, dependencies
- `next.config.js` - Environment variables, API configuration
- `.env.local` - Supabase URL/Key, Mapbox token
- `docker-compose.yml` - Local Supabase PostGIS setup
- `Dockerfile` - Production containerization
- `tsconfig.json` - TypeScript strict mode
- `.gitignore` - Standard Next.js + environment files

**Key Dependencies:**

```json
{
  "next": "^14.2.0",
  "react": "^18.3.0",
  "mapbox-gl": "^3.0.0",
  "@supabase/supabase-js": "^2.39.0",
  "zustand": "^4.5.0",
  "tailwindcss": "^3.4.0"
}
```

### 2. Database Schema (Supabase PostGIS)

**Tables to Create via Supabase SQL Editor:**

```sql
-- Enable PostGIS extension
CREATE EXTENSION IF NOT EXISTS postgis;

-- Road Network table
CREATE TABLE road_segments (
  id SERIAL PRIMARY KEY,
  segment_name VARCHAR(255),
  geometry GEOGRAPHY(LINESTRING, 4326),
  base_capacity INTEGER DEFAULT 100,
  base_travel_time FLOAT DEFAULT 5.0,
  road_type VARCHAR(50), -- 'highway', 'arterial', 'local'
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_road_segments_geom ON road_segments USING GIST(geometry);

-- Shelters/Hospitals (Destinations)
CREATE TABLE safe_locations (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255),
  location GEOGRAPHY(POINT, 4326),
  type VARCHAR(50), -- 'shelter', 'hospital'
  capacity INTEGER DEFAULT 500,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Hazard Scenarios (Pre-loaded)
CREATE TABLE hazard_scenarios (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255),
  description TEXT,
  affected_segments JSONB, -- {segment_id: {status: 'blocked'|'congested', multiplier: 2.5}}
  hazard_zones JSONB, -- GeoJSON FeatureCollection for visualization
  created_at TIMESTAMP DEFAULT NOW()
);
```

**Seed Data Script:** `scripts/seed-database.sql`

- Sample road network for a 5km x 5km urban grid (50-100 segments)
- 3-5 shelter/hospital locations
- 2 pre-loaded scenarios: "Flood & Fire Scenario Alpha", "Earthquake & Flood Scenario Beta"

### 3. Backend API Routes (Next.js Serverless)

**`app/api/scenarios/route.ts`** (FR 2.0)

- GET `/api/scenarios` - Fetch available hazard scenarios
- Returns: `{id, name, description, hazardZones: GeoJSON}`

**`app/api/hazard-simulation/route.ts`** (FR 3.0)

- POST `/api/hazard-simulation` - Fetch dynamic link statuses for a scenario
- Input: `{scenarioId: string}`
- Output: `{affectedSegments: {segmentId: {status: 'blocked'|'congested', travelTimeMultiplier: number}}}`
- Queries Supabase `hazard_scenarios` table

**`app/api/route-optimization/route.ts`** (FR 5.0, FR 6.0) - **CORE ALGORITHM**

- POST `/api/route-optimization`
- Input: `{origin: [lng, lat], destination: [lng, lat], scenarioId: string}`
- Output: `{route: GeoJSON LineString, metrics: {distance, estimatedTime, segmentsPassed}, kpis: {timeSavedVsStatic: number}}`

**DRTCCR Algorithm Implementation:**

```python
# Pseudocode for NetworkX-based implementation
# File: lib/drtccr-algorithm.py (called via Python subprocess or Pyodide)

import networkx as nx
from geopy.distance import geodesic

def build_dynamic_graph(road_segments, affected_segments):
    G = nx.DiGraph()
    
    for segment in road_segments:
        # Base weight = travel_time
        weight = segment['base_travel_time']
        
        # Apply dynamic hazard multiplier
        if segment['id'] in affected_segments:
            status = affected_segments[segment['id']]['status']
            if status == 'blocked':
                weight = float('inf')  # Impassable
            elif status == 'congested':
                multiplier = affected_segments[segment['id']]['multiplier']
                weight *= multiplier  # Increased travel time
        
        # Add edge with dynamic weight
        G.add_edge(segment['start_node'], segment['end_node'], 
                   weight=weight, segment_id=segment['id'])
    
    return G

def calculate_optimal_route(G, origin_node, destination_node):
    # GNN-inspired: Use A* with hazard-aware heuristic
    path = nx.astar_path(G, origin_node, destination_node, 
                         heuristic=geodesic_heuristic, weight='weight')
    return path
```

**For MVP Speed:** Implement in TypeScript using `graphology` library instead of Python:

- File: `lib/drtccr.ts`
- Uses Dijkstra's algorithm with dynamic edge weights
- Ensures <1s performance by pre-loading road network into memory

### 4. Frontend Components (React + TypeScript)

**`app/page.tsx`** - Main Dashboard

- Layout: Full-screen map (80%) + Control Panel (20% sidebar)

**`components/MapVisualization.tsx`** (FR 1.0, FR 3.0)

- Mapbox GL JS instance
- Layers:
  - Base layer: Road network (static)
  - Hazard zones layer: Dynamic polygons (red = fire, blue = flood)
  - Affected roads layer: Color-coded (red = blocked, orange = congested)
  - Route layer: Optimal path (green line, animated)
- Features:
  - Click to select origin/destination
  - Real-time layer updates on scenario change

**`components/ControlPanel.tsx`** (FR 2.0, FR 4.0)

- Scenario selector dropdown
- Origin/Destination input (click on map or search)
- "Calculate Route" button
- "Simulate Disruption" button (for demo - adds new blocked segment)
- KPI Dashboard (small cards):
  - Time Saved vs Static Route
  - Total Travel Time
  - Segments Avoided
  - Evacuees Capacity Served

**`components/KPIDashboard.tsx`**

- Real-time metrics display
- Animated counter for visual impact

**State Management (Zustand):**

```typescript
// store/useMapStore.ts
interface MapState {
  selectedScenario: Scenario | null;
  origin: [number, number] | null;
  destination: [number, number] | null;
  optimizedRoute: GeoJSON.Feature | null;
  hazardZones: GeoJSON.FeatureCollection | null;
  affectedSegments: Record<string, SegmentStatus>;
  kpis: RouteKPIs | null;
  isCalculating: boolean;
  
  setScenario: (scenario: Scenario) => void;
  calculateRoute: () => Promise<void>;
  simulateDisruption: (segmentId: string) => Promise<void>;
}
```

### 5. Real-Time Route Recalculation (FR 6.0)

**Flow:**

1. User clicks "Simulate Disruption" → Adds new blocked segment to state
2. Frontend automatically triggers `calculateRoute()` via optimistic update
3. API recalculates using updated `affectedSegments`
4. Map animates transition from old route to new route (<1s total)

**Performance Optimization:**

- Pre-load road network graph on component mount
- Debounce recalculation requests (300ms)
- Use Web Workers for client-side graph processing if needed
- Implement route caching with LRU strategy

### 6. Styling & UX (Tailwind CSS)

**Design System:**

- Color Palette:
  - Primary: Emerald (safe routes)
  - Danger: Red (blocked/fire zones)
  - Warning: Orange (congested)
  - Info: Blue (flood zones)
- Typography: Inter font family
- Components: shadcn/ui for consistent UI elements

**Responsive Design:**

- Desktop-first (demo target)
- Mobile: Collapsible control panel

### 7. Sample Use Case Demo Flow

**Pre-configured Demo Button:**

- File: `components/DemoRunner.tsx`
- Automated sequence:

  1. Load "Flood & Fire Scenario Alpha"
  2. Auto-select O/D (trapped neighborhood → shelter)
  3. Calculate Route A
  4. Simulate bridge collapse (block key segment)
  5. Show Route B recalculation in <1s
  6. Display KPI comparison

### 8. Deployment Configuration

**Vercel:**

- `vercel.json` - Serverless function config (increase timeout to 10s for route calculation)
- Environment variables: `NEXT_PUBLIC_MAPBOX_TOKEN`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`

**Supabase:**

- Enable PostGIS extension via dashboard
- Row Level Security (RLS) policies for public read access
- API auto-generated for road_segments query

**Docker (Optional for MLOps):**

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
RUN npm run build
CMD ["npm", "start"]
```

### 9. Testing & Validation

**Performance Benchmarks:**

- Route calculation time: Measure via `console.time()` in API route
- Target: <1000ms for 100-node graph
- Load testing: Artillery.io script for concurrent requests

**Functional Tests:**

- Verify route avoids blocked segments
- Verify route prefers lower-weight (safer) paths
- Verify KPI calculations are accurate

### 10. Documentation

**`README.md`:**

- Project overview
- Setup instructions (Supabase, Mapbox API keys)
- Local development (`npm run dev`)
- Deployment guide
- Architecture diagram
- Sample use case walkthrough

**`ARCHITECTURE.md`:**

- Detailed data flow
- DRTCCR algorithm explanation
- Database schema
- API documentation

## Key Innovation Highlights

1. **Sub-1-Second Recalculation**: Optimized graph algorithm with in-memory caching
2. **Multi-Hazard Visualization**: Layered Mapbox rendering with blend modes
3. **Serverless Scalability**: Vercel edge functions + Supabase connection pooling
4. **Privacy-by-Design**: No user location persistence, stateless API
5. **MLOps-Ready**: Docker containerization for future model deployment

## Future Enhancements (Post-MVP)

- Real-time sensor integration via Supabase Realtime
- Socio-demographic vulnerability weighting
- Choquet Fuzzy Integral for hazard interaction modeling
- NDMIS API integration
- Agent-based modeling (ABM) simulation layer

### To-dos

- [ ] Initialize Next.js 14 project with TypeScript, Tailwind CSS, and configure Vercel deployment settings
- [ ] Create Supabase project, enable PostGIS, set up road_segments, safe_locations, and hazard_scenarios tables with seed data
- [ ] Implement Next.js API routes for scenarios, hazard simulation, and route optimization (DRTCCR algorithm)
- [ ] Build MapVisualization component with Mapbox GL JS, implement dynamic layers for hazards and routes
- [ ] Create ControlPanel and KPIDashboard components with scenario selection and O/D input
- [ ] Integrate Zustand store, connect frontend components to API routes, implement real-time recalculation
- [ ] Build DemoRunner component for automated sample use case presentation
- [ ] Validate <1s route recalculation, optimize graph algorithm, test multi-hazard scenarios
- [ ] Deploy to Vercel, configure environment variables, create Docker container, and prepare demo environment