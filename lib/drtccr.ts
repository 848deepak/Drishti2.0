import Graph from 'graphology';
import dijkstra from 'graphology-shortest-path/dijkstra';
import { RoadSegment, SegmentStatus } from '@/types';

export class DRTCCRAlgorithm {
  private graph: Graph;
  private roadSegments: RoadSegment[];
  private nodeCoordinates: Map<string, [number, number]> = new Map();

  constructor(roadSegments: RoadSegment[]) {
    this.roadSegments = roadSegments;
    this.graph = new Graph();
    this.buildGraph();
  }

  private buildGraph(): void {
    // Clear existing graph
    this.graph.clear();

    // Add nodes and edges from road segments
    this.roadSegments.forEach(segment => {
      const startNode = segment.start_node;
      const endNode = segment.end_node;
      
      // Add nodes if they don't exist
      if (!this.graph.hasNode(startNode)) {
        this.graph.addNode(startNode);
      }
      if (!this.graph.hasNode(endNode)) {
        this.graph.addNode(endNode);
      }

      // Add edge with base weight
      this.graph.addEdge(startNode, endNode, {
        weight: segment.base_travel_time,
        segmentId: segment.id,
        capacity: segment.base_capacity,
        roadType: segment.road_type
      });
    });
  }

  public updateDynamicWeights(affectedSegments: Record<string, SegmentStatus>): void {
    // Reset all edge weights to base values
    this.graph.forEachEdge((edge, attributes) => {
      const segmentId = attributes.segmentId;
      const segment = this.roadSegments.find(s => s.id === segmentId);
      if (segment) {
        attributes.weight = segment.base_travel_time;
      }
    });

    // Apply dynamic hazard multipliers
    Object.entries(affectedSegments).forEach(([segmentId, status]) => {
      this.graph.forEachEdge((edge, attributes) => {
        if (attributes.segmentId === parseInt(segmentId)) {
          if (status.status === 'blocked') {
            attributes.weight = Infinity; // Impassable
          } else if (status.status === 'congested') {
            attributes.weight *= status.multiplier; // Increased travel time
          }
        }
      });
    });
  }

  public calculateOptimalRoute(
    origin: [number, number], 
    destination: [number, number],
    affectedSegments: Record<string, SegmentStatus>
  ): { path: string[]; totalWeight: number; segments: number[] } | null {
    
    // Update dynamic weights based on current hazard status
    this.updateDynamicWeights(affectedSegments);

    // Find closest nodes to origin and destination
    const originNode = this.findClosestNode(origin);
    const destinationNode = this.findClosestNode(destination);

    if (!originNode || !destinationNode) {
      return null;
    }

    try {
      // Use Dijkstra's algorithm for shortest path
      const path = dijkstra.bidirectional(this.graph, originNode, destinationNode, 'weight');
      
      if (!path || path.length === 0) {
        return null;
      }

      // Calculate total weight and collect segment IDs
      let totalWeight = 0;
      const segments: number[] = [];
      
      for (let i = 0; i < path.length - 1; i++) {
        const edge = this.graph.edge(path[i], path[i + 1]);
        if (edge) {
          const edgeAttributes = this.graph.getEdgeAttributes(edge);
          totalWeight += edgeAttributes.weight;
          segments.push(edgeAttributes.segmentId);
        }
      }

      return {
        path,
        totalWeight,
        segments
      };
    } catch (error) {
      console.error('Error calculating route:', error);
      return null;
    }
  }

  private findClosestNode(coordinates: [number, number]): string | null {
    let closestNode: string | null = null;
    let minDistance = Infinity;

    this.graph.forEachNode((node) => {
      const nodeCoords = this.getNodeCoordinates(node);
      if (nodeCoords) {
        const distance = this.calculateDistance(coordinates, nodeCoords);
        if (distance < minDistance) {
          minDistance = distance;
          closestNode = node;
        }
      }
    });

    return closestNode;
  }

  private getNodeCoordinates(node: string): [number, number] | null {
    // For MVP, we'll use a simple approach
    // In production, this would query the actual node coordinates from the database
    if (this.nodeCoordinates.has(node)) {
      return this.nodeCoordinates.get(node)!;
    }

    // Generate mock coordinates for demo purposes
    // In real implementation, these would come from the database
    const mockCoords: [number, number] = [
      -74.0 + Math.random() * 0.1, // Mock longitude
      40.7 + Math.random() * 0.1   // Mock latitude
    ];
    
    this.nodeCoordinates.set(node, mockCoords);
    return mockCoords;
  }

  private calculateDistance(
    coord1: [number, number], 
    coord2: [number, number]
  ): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.deg2rad(coord2[1] - coord1[1]);
    const dLon = this.deg2rad(coord2[0] - coord1[0]);
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(this.deg2rad(coord1[1])) * Math.cos(this.deg2rad(coord2[1])) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  private deg2rad(deg: number): number {
    return deg * (Math.PI/180);
  }

  public calculateStaticRoute(
    origin: [number, number], 
    destination: [number, number]
  ): { path: string[]; totalWeight: number; segments: number[] } | null {
    // Calculate route without any hazard effects (baseline)
    return this.calculateOptimalRoute(origin, destination, {});
  }

  public getRouteMetrics(
    route: { path: string[]; totalWeight: number; segments: number[] },
    staticRoute: { path: string[]; totalWeight: number; segments: number[] }
  ) {
    const timeSaved = staticRoute.totalWeight - route.totalWeight;
    const riskReduction = route.segments.length / staticRoute.segments.length;
    
    return {
      distance: route.totalWeight * 0.1, // Rough conversion to km
      estimatedTime: route.totalWeight,
      segmentsPassed: route.segments.length,
      timeSavedVsStatic: timeSaved,
      riskReduction: Math.max(0, 1 - riskReduction),
      totalEvacueesServed: route.segments.length * 50 // Mock calculation
    };
  }
}
