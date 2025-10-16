import { NextRequest, NextResponse } from 'next/server';
import { aiEngine } from '@/lib/ai-engine';
import { getSupabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    // This endpoint is called by Vercel cron jobs to clean up expired data
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;
    
    // Verify this is a legitimate cron request
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const startTime = Date.now();
    const results = {
      ai_predictions_cleaned: 0,
      weather_cache_cleaned: 0,
      routes_cleaned: 0,
      hazard_zones_cleaned: 0,
      total_cleaned: 0
    };

    // Clean up expired AI predictions
    try {
      const aiCleaned = await aiEngine.cleanupExpiredPredictions();
      results.ai_predictions_cleaned = aiCleaned;
    } catch (error) {
      console.error('Failed to cleanup AI predictions:', error);
    }

    // Clean up expired weather cache
    try {
      const supabase = getSupabase();
      const { data: weatherCleaned, error: weatherError } = await supabase
        .from('weather_cache')
        .delete()
        .lt('expires_at', new Date().toISOString())
        .select('id');
      
      if (!weatherError && weatherCleaned) {
        results.weather_cache_cleaned = weatherCleaned.length;
      }
    } catch (error) {
      console.error('Failed to cleanup weather cache:', error);
    }

    // Clean up expired routes
    try {
      const supabase = getSupabase();
      const { data: routesCleaned, error: routesError } = await supabase
        .from('optimized_routes')
        .delete()
        .lt('expires_at', new Date().toISOString())
        .select('id');
      
      if (!routesError && routesCleaned) {
        results.routes_cleaned = routesCleaned.length;
      }
    } catch (error) {
      console.error('Failed to cleanup routes:', error);
    }

    // Clean up expired hazard zones
    try {
      const supabase = getSupabase();
      const { data: hazardZonesCleaned, error: hazardError } = await supabase
        .from('dynamic_hazard_zones')
        .delete()
        .lt('expires_at', new Date().toISOString())
        .select('id');
      
      if (!hazardError && hazardZonesCleaned) {
        results.hazard_zones_cleaned = hazardZonesCleaned.length;
      }
    } catch (error) {
      console.error('Failed to cleanup hazard zones:', error);
    }

    // Calculate total cleaned
    results.total_cleaned = 
      results.ai_predictions_cleaned + 
      results.weather_cache_cleaned + 
      results.routes_cleaned + 
      results.hazard_zones_cleaned;

    const processingTime = Date.now() - startTime;

    // Log cleanup results
    console.log('Cleanup completed:', {
      ...results,
      processing_time_ms: processingTime,
      timestamp: new Date().toISOString()
    });

    return NextResponse.json({
      success: true,
      data: {
        ...results,
        processing_time_ms: processingTime,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Cleanup error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to cleanup expired data' },
      { status: 500 }
    );
  }
}
