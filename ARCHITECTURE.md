# Architecture Documentation

## System Overview

The AI-Driven Multi-Hazard Evacuation Optimization system is built as a serverless web application that provides real-time route optimization for disaster scenarios. The architecture emphasizes performance, scalability, and real-time capabilities.

## Data Flow

```
1. User Interaction
   ↓
2. Frontend State Management (Zustand)
   ↓
3. Next.js API Routes (Serverless Functions)
   ↓
4. Supabase PostGIS Database
   ↓
5. DRTCCR Algorithm Processing
   ↓
6. Real-time Route Visualization
```

## Component Architecture

### Frontend Layer

**Next.js 14+ App Router**
- Server-side rendering for initial page load
- Client-side routing for smooth navigation
- API routes for backend functionality

**Mapbox GL JS Integration**
- Professional-grade mapping performance
- Custom layer rendering for hazards and routes
- Real-time layer updates
- Interactive map controls

**State Management (Zustand)**
```typescript
interface MapState {
  selectedScenario: HazardScenario | null;
  origin: [number, number] | null;
  destination: [number, number] | null;
  optimizedRoute: Feature<LineString> | null;
  hazardZones: Feature<LineString>[] | null;
  affectedSegments: Record<string, SegmentStatus>;
  kpis: RouteKPIs | null;
  isCalculating: boolean;
}
```

### Backend Layer

**Next.js API Routes**
- `/api/scenarios` - Fetch hazard scenarios
- `/api/hazard-simulation` - Get dynamic link statuses
- `/api/route-optimization` - Core DRTCCR algorithm

**Serverless Function Configuration**
```javascript
// vercel.json
{
  "functions": {
    "app/api/route-optimization/route.ts": {
      "maxDuration": 10
    }
  }
}
```

### Database Layer

**Supabase PostGIS**
```sql
-- Road Network
CREATE TABLE road_segments (
  id SERIAL PRIMARY KEY,
  geometry GEOGRAPHY(LINESTRING, 4326),
  base_capacity INTEGER,
  base_travel_time FLOAT,
  road_type VARCHAR(50)
);

-- Safe Locations
CREATE TABLE safe_locations (
  id SERIAL PRIMARY KEY,
  location GEOGRAPHY(POINT, 4326),
  type VARCHAR(50),
  capacity INTEGER
);

-- Hazard Scenarios
CREATE TABLE hazard_scenarios (
  id SERIAL PRIMARY KEY,
  affected_segments JSONB,
  hazard_zones JSONB
);
```

## DRTCCR Algorithm

### Core Implementation

The Dynamic Real-Time Capacity Constrained Routing algorithm is implemented using the Graphology library for efficient graph operations:

```typescript
export class DRTCCRAlgorithm {
  private graph: Graph;
  private roadSegments: RoadSegment[];
  
  // Build dynamic graph with hazard-aware weights
  public updateDynamicWeights(affectedSegments: Record<string, SegmentStatus>): void {
    // Reset to base weights
    this.graph.forEachEdge((edge, attributes) => {
      attributes.weight = segment.base_travel_time;
    });
    
    // Apply hazard multipliers
    Object.entries(affectedSegments).forEach(([segmentId, status]) => {
      if (status.status === 'blocked') {
        attributes.weight = Infinity; // Impassable
      } else if (status.status === 'congested') {
        attributes.weight *= status.multiplier; // Increased travel time
      }
    });
  }
  
  // Calculate optimal route using Dijkstra's algorithm
  public calculateOptimalRoute(origin: [number, number], destination: [number, number]): RouteResult {
    const path = dijkstra(this.graph, originNode, destinationNode, 'weight');
    return this.processRouteResult(path);
  }
}
```

### Performance Optimizations

1. **In-Memory Graph Caching**: Road network loaded once and cached
2. **Incremental Updates**: Only affected edges are recalculated
3. **Efficient Data Structures**: Graphology for O(log n) operations
4. **Debounced Requests**: 300ms debounce for rapid updates

### Algorithm Complexity

- **Time Complexity**: O(E log V) where E = edges, V = vertices
- **Space Complexity**: O(V + E) for graph storage
- **Target Performance**: <1000ms for 100-node graphs

## Real-Time Capabilities

### Sub-1-Second Recalculation

The system achieves sub-1-second route recalculation through:

1. **Pre-loaded Graph**: Road network cached in memory
2. **Incremental Updates**: Only affected segments recalculated
3. **Optimized Algorithms**: Dijkstra's with hazard-aware heuristics
4. **Efficient Data Structures**: Graphology for fast graph operations

### Dynamic Layer Updates

```typescript
// Mapbox GL JS layer updates
useEffect(() => {
  if (hazardZones && map.current.getSource('hazard-zones')) {
    (map.current.getSource('hazard-zones') as mapboxgl.GeoJSONSource)
      .setData({
        type: 'FeatureCollection',
        features: hazardZones
      });
  }
}, [hazardZones]);
```

## Security & Privacy

### Privacy-by-Design

- **No Location Persistence**: User coordinates not stored
- **Stateless API**: No session data retention
- **Anonymous Usage**: No user identification required

### Data Protection

- **Row Level Security**: Supabase RLS policies
- **Environment Variables**: Sensitive data in environment
- **HTTPS Only**: All communications encrypted

## Scalability Considerations

### Serverless Architecture

- **Vercel Edge Functions**: Global distribution
- **Auto-scaling**: Automatic scaling based on demand
- **Cold Start Optimization**: Minimal dependencies

### Database Optimization

- **PostGIS Indexing**: Spatial queries optimized
- **Connection Pooling**: Supabase connection management
- **Query Optimization**: Efficient spatial operations

### Performance Monitoring

```typescript
// Performance tracking in API routes
const startTime = Date.now();
// ... algorithm execution ...
const calculationTime = Date.now() - startTime;

return NextResponse.json({
  data: result,
  performance: {
    calculationTimeMs: calculationTime,
    underOneSecond: calculationTime < 1000
  }
});
```

## Deployment Architecture

### Vercel Deployment

```
GitHub Repository
       ↓
Vercel Build Process
       ↓
Edge Function Deployment
       ↓
Global CDN Distribution
```

### Environment Configuration

```bash
# Production Environment Variables
NEXT_PUBLIC_MAPBOX_TOKEN=your_token
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_anon_key
```

### Docker Containerization

```dockerfile
FROM node:20-alpine AS base
# Multi-stage build for production optimization
# Minimal runtime image for security
```

## Monitoring & Analytics

### Performance Metrics

- Route calculation time
- API response times
- Error rates
- User interaction patterns

### Key Performance Indicators

- **Recalculation Latency**: <1 second target
- **Multi-Hazard Integration**: Visual demonstration
- **Route Efficiency**: Time saved vs static routes
- **System Reliability**: Uptime and error rates

## Future Architecture Considerations

### MLOps Integration

- **Model Versioning**: ML model lifecycle management
- **A/B Testing**: Algorithm performance comparison
- **Model Monitoring**: Performance drift detection

### Advanced Features

- **Real-time Sensors**: IoT data integration
- **Agent-based Modeling**: Complex behavioral simulation
- **Federated Learning**: Distributed model training

## Troubleshooting

### Common Issues

1. **Mapbox Token**: Ensure valid token in environment
2. **Supabase Connection**: Verify URL and key configuration
3. **PostGIS Extension**: Must be enabled in Supabase
4. **Performance**: Check network latency and database queries

### Debug Mode

```typescript
// Enable debug logging
const DEBUG = process.env.NODE_ENV === 'development';
if (DEBUG) {
  console.log('DRTCCR Algorithm Debug:', {
    graphNodes: this.graph.order,
    graphEdges: this.graph.size,
    calculationTime: performance.now() - startTime
  });
}
```
