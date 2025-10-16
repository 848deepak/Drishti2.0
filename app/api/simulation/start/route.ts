import { NextRequest, NextResponse } from 'next/server';
import { simulationEngine } from '@/lib/simulation-engine';
import { getSupabase } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const { scenarioId, speedMultiplier = 1.0, userId } = await request.json();
    
    if (!scenarioId) {
      return NextResponse.json(
        { success: false, error: 'Scenario ID is required' },
        { status: 400 }
      );
    }

    // Validate scenario exists
    const supabase = getSupabase();
    const { data: scenario, error: scenarioError } = await supabase
      .from('hazard_scenarios')
      .select('id, name')
      .eq('id', scenarioId)
      .single();

    if (scenarioError || !scenario) {
      return NextResponse.json(
        { success: false, error: 'Scenario not found' },
        { status: 404 }
      );
    }

    // Start simulation
    const simulationId = await simulationEngine.startSimulation(
      scenarioId,
      speedMultiplier,
      userId
    );

    // Store simulation session in database
    const { error: sessionError } = await supabase
      .from('simulation_sessions')
      .insert({
        id: simulationId,
        scenario_id: scenarioId,
        start_time: new Date().toISOString(),
        current_sim_time: new Date().toISOString(),
        speed_multiplier: speedMultiplier,
        status: 'running',
        created_by: userId
      });

    if (sessionError) {
      console.error('Failed to store simulation session:', sessionError);
      // Continue anyway as simulation is already started
    }

    return NextResponse.json({
      success: true,
      simulationId,
      message: `Simulation started for scenario: ${scenario.name}`
    });

  } catch (error) {
    console.error('Simulation start error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to start simulation' 
      },
      { status: 500 }
    );
  }
}
