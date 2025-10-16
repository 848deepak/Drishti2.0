import { NextRequest, NextResponse } from 'next/server';
import { simulationEngine } from '@/lib/simulation-engine';
import { getSupabase } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const { simulationId, action, speedMultiplier } = await request.json();
    
    if (!simulationId || !action) {
      return NextResponse.json(
        { success: false, error: 'Simulation ID and action are required' },
        { status: 400 }
      );
    }

    let success = false;
    let message = '';

    switch (action) {
      case 'start':
        success = simulationEngine.resumeSimulation(simulationId);
        message = success ? 'Simulation started' : 'Failed to start simulation';
        break;
        
      case 'pause':
        success = simulationEngine.pauseSimulation(simulationId);
        message = success ? 'Simulation paused' : 'Failed to pause simulation';
        break;
        
      case 'resume':
        success = simulationEngine.resumeSimulation(simulationId);
        message = success ? 'Simulation resumed' : 'Failed to resume simulation';
        break;
        
      case 'stop':
        success = simulationEngine.stopSimulation(simulationId);
        message = success ? 'Simulation stopped' : 'Failed to stop simulation';
        break;
        
      case 'reset':
        // Stop current simulation
        simulationEngine.stopSimulation(simulationId);
        
        // Get simulation state to restart
        const simulationState = simulationEngine.getSimulationState(simulationId);
        if (simulationState) {
          // Restart with same parameters
          const newSimulationId = await simulationEngine.startSimulation(
            simulationState.scenarioId,
            simulationState.speedMultiplier
          );
          success = true;
          message = 'Simulation reset';
        } else {
          success = false;
          message = 'Simulation not found';
        }
        break;
        
      case 'speed':
        if (speedMultiplier && speedMultiplier > 0) {
          // Update speed multiplier in database
          const supabase = getSupabase();
          const { error } = await supabase
            .from('simulation_sessions')
            .update({ speed_multiplier: speedMultiplier })
            .eq('id', simulationId);
          
          success = !error;
          message = success ? `Speed updated to ${speedMultiplier}x` : 'Failed to update speed';
        } else {
          success = false;
          message = 'Invalid speed multiplier';
        }
        break;
        
      default:
        return NextResponse.json(
          { success: false, error: 'Invalid action' },
          { status: 400 }
        );
    }

    // Update simulation status in database
    if (success && action !== 'speed') {
      const supabase = getSupabase();
      const status = action === 'start' || action === 'resume' ? 'running' :
                    action === 'pause' ? 'paused' :
                    action === 'stop' ? 'stopped' : 'running';
      
      await supabase
        .from('simulation_sessions')
        .update({ 
          status,
          updated_at: new Date().toISOString()
        })
        .eq('id', simulationId);
    }

    return NextResponse.json({
      success,
      message,
      simulationId: simulationId
    });

  } catch (error) {
    console.error('Simulation control error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to control simulation' 
      },
      { status: 500 }
    );
  }
}
