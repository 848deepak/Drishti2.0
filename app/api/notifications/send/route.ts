import { NextRequest, NextResponse } from 'next/server';
import { notificationEngine } from '@/lib/notification-engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { tile_ids, hazard_type, severity, prediction_id, type } = body;

    if (!tile_ids || !Array.isArray(tile_ids)) {
      return NextResponse.json(
        { success: false, error: 'tile_ids array is required' },
        { status: 400 }
      );
    }

    if (!hazard_type) {
      return NextResponse.json(
        { success: false, error: 'hazard_type is required' },
        { status: 400 }
      );
    }

    let notificationsSent = 0;

    if (type === 'evacuation') {
      // Special handling for evacuation orders
      const { location, radius_km, safe_location } = body;
      
      if (!location || !location.lat || !location.lng) {
        return NextResponse.json(
          { success: false, error: 'location is required for evacuation' },
          { status: 400 }
        );
      }

      notificationsSent = await notificationEngine.sendEvacuationNotification(
        location,
        radius_km || 5,
        hazard_type,
        safe_location || 'nearest shelter'
      );
    } else {
      // Standard hazard notification
      notificationsSent = await notificationEngine.sendHazardNotification(
        tile_ids,
        hazard_type,
        severity || 'medium',
        prediction_id
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        notifications_sent: notificationsSent
      }
    });

  } catch (error) {
    console.error('Send notification error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}


