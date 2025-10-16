import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const supabase = getSupabase();

    // Get active SOS count
    const { count: activeSOS } = await supabase
      .from('sos_requests')
      .select('*', { count: 'exact', head: true })
      .in('status', ['open', 'claimed']);

    // Get high risk tiles count
    const { count: highRiskTiles } = await supabase
      .from('hazard_predictions')
      .select('*', { count: 'exact', head: true })
      .gte('probability', 0.7)
      .gte('predicted_end', new Date().toISOString());

    // Get active responders count
    const { count: activeResponders } = await supabase
      .from('responder_status')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'available');

    // Get recent predictions count (last 24 hours)
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: recentPredictions } = await supabase
      .from('hazard_predictions')
      .select('*', { count: 'exact', head: true })
      .gte('created_at', yesterday);

    return NextResponse.json({
      success: true,
      data: {
        active_sos: activeSOS || 0,
        high_risk_tiles: highRiskTiles || 0,
        active_responders: activeResponders || 0,
        recent_predictions: recentPredictions || 0
      }
    });

  } catch (error) {
    console.error('Admin stats error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}


