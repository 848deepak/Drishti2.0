import { NextRequest, NextResponse } from 'next/server';
import { simulationEngine } from '@/lib/simulation-engine';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const simulationId = searchParams.get('simulationId');
    
    if (!simulationId) {
      return NextResponse.json(
        { success: false, error: 'Simulation ID is required' },
        { status: 400 }
      );
    }

    // Create Server-Sent Events stream
    const encoder = new TextEncoder();
    
    const stream = new ReadableStream({
      start(controller) {
        // Send initial connection message
        const initialMessage = `data: ${JSON.stringify({
          type: 'connected',
          simulationId,
          timestamp: new Date().toISOString()
        })}\n\n`;
        controller.enqueue(encoder.encode(initialMessage));

        // Subscribe to simulation updates
        const unsubscribe = simulationEngine.subscribeToUpdates(
          simulationId,
          (update) => {
            const message = `data: ${JSON.stringify({
              type: 'simulation_update',
              simulationId: update.simulationId,
              timestamp: update.timestamp,
              simTime: update.simTime,
              disasterStates: update.disasterStates,
              affectedTiles: update.affectedTiles,
              routeUpdates: update.routeUpdates,
              notifications: update.notifications
            })}\n\n`;
            controller.enqueue(encoder.encode(message));
          }
        );

        // Send periodic heartbeat
        const heartbeatInterval = setInterval(() => {
          const heartbeatMessage = `data: ${JSON.stringify({
            type: 'heartbeat',
            timestamp: new Date().toISOString()
          })}\n\n`;
          controller.enqueue(encoder.encode(heartbeatMessage));
        }, 30000); // Every 30 seconds

        // Cleanup function
        const cleanup = () => {
          clearInterval(heartbeatInterval);
          unsubscribe();
          controller.close();
        };

        // Handle client disconnect
        request.signal.addEventListener('abort', cleanup);
        
        // Store cleanup function for later use
        (controller as any).cleanup = cleanup;
      },
      
      cancel() {
        // Cleanup when stream is cancelled
        if ((this as any).cleanup) {
          (this as any).cleanup();
        }
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Cache-Control'
      }
    });

  } catch (error) {
    console.error('Simulation progress stream error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to create progress stream' 
      },
      { status: 500 }
    );
  }
}
