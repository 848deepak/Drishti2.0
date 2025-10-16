import { NextRequest, NextResponse } from 'next/server';
import { getHazardScenarios } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const scenarios = await getHazardScenarios();
    
    return NextResponse.json({
      success: true,
      data: scenarios,
    });
  } catch (error) {
    console.error('Error fetching scenarios:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to fetch scenarios' 
      },
      { status: 500 }
    );
  }
}
