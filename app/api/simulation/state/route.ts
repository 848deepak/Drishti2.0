import { NextRequest, NextResponse } from 'next/server';
import { simulationEngine } from '@/lib/simulation-engine';
import { getSupabase } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const simulationId = searchParams.get('simulationId');
    const timestamp = searchParams.get('timestamp');
    
    if (!simulationId) {
      return NextResponse.json(
        { success: false, error: 'Simulation ID is required' },
        { status: 400 }
      );
    }

    // Get simulation state
    let simulationState;
    
    if (timestamp) {
      // Get state at specific timestamp
      simulationState = await simulationEngine.getSimulationStateAtTime(
        simulationId,
        new Date(timestamp)
      );
    } else {
      // Get current state
      simulationState = simulationEngine.getSimulationState(simulationId);
    }

    if (!simulationState) {
      return NextResponse.json(
        { success: false, error: 'Simulation not found' },
        { status: 404 }
      );
    }

    // Get additional data from database
    const supabase = getSupabase();
    
    // Get simulation session details
    const { data: session } = await supabase
      .from('simulation_sessions')
      .select('*')
      .eq('id', simulationId)
      .single();

    // Get latest metrics
    const { data: metrics } = await supabase
      .from('simulation_metrics')
      .select('*')
      .eq('simulation_id', simulationId)
      .order('timestamp', { ascending: false })
      .limit(1)
      .single();

    // Get recent events
    const { data: events } = await supabase
      .from('simulation_events')
      .select('*')
      .eq('simulation_id', simulationId)
      .order('event_timestamp', { ascending: false })
      .limit(10);

    // Get disaster progression states
    const { data: disasterStates } = await supabase
      .from('disaster_progression_states')
      .select('*')
      .eq('simulation_id', simulationId)
      .order('sim_timestamp', { ascending: false })
      .limit(5);

    return NextResponse.json({
      success: true,
      simulation: {
        id: simulationState.id,
        scenarioId: simulationState.scenarioId,
        status: simulationState.status,
        startTime: simulationState.startTime,
        currentTime: simulationState.currentSimTime,
        speedMultiplier: simulationState.speedMultiplier,
        metrics: simulationState.metrics,
        disasterStates: simulationState.disasterStates,
        affectedTiles: simulationState.affectedTiles,
        evacuationZones: simulationState.evacuationZones
      },
      session,
      latestMetrics: metrics,
      recentEvents: events,
      disasterStates
    });

  } catch (error) {
    console.error('Simulation state error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to get simulation state' 
      },
      { status: 500 }
    );
  }
}
