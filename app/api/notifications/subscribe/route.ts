import { NextRequest, NextResponse } from 'next/server';
import { getNotificationService } from '@/lib/notifications';
import { notificationEngine } from '@/lib/notification-engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { userId, subscription, userAgent, tile_ids, channels, hazard_types, min_severity } = body;

    if (!userId) {
      return NextResponse.json({ 
        success: false, 
        error: 'userId is required' 
      }, { status: 400 });
    }

    // Handle push subscription if provided
    if (subscription && subscription.endpoint && subscription.keys) {
      const notificationService = getNotificationService();
      await notificationService.registerPushSubscription(
        userId,
        subscription,
        userAgent
      );
    }

    // Handle notification preferences subscription
    if (tile_ids || channels || hazard_types || min_severity) {
      const success = await notificationEngine.subscribe(
        userId,
        tile_ids || [],
        channels || ['push'],
        hazard_types,
        min_severity
      );

      if (!success) {
        return NextResponse.json({ 
          success: false, 
          error: 'Failed to subscribe to notifications' 
        }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error('Error in push subscription API:', error);
    return NextResponse.json({ 
      success: false, 
      error: 'Internal server error' 
    }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ 
        success: false, 
        error: 'userId is required' 
      }, { status: 400 });
    }

    // Check if user has push notifications enabled
    const notificationService = getNotificationService();
    const permission = await notificationService.requestPermission();

    return NextResponse.json({ 
      success: true, 
      data: { 
        permission,
        supported: 'Notification' in (typeof window !== 'undefined' ? window : globalThis)
      } 
    });

  } catch (error) {
    console.error('Error in push notification check API:', error);
    return NextResponse.json({ 
      success: false, 
      error: 'Internal server error' 
    }, { status: 500 });
  }
}
