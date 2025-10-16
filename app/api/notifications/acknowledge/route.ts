import { NextRequest, NextResponse } from 'next/server';
import { notificationEngine } from '@/lib/notification-engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { notification_id } = body;

    if (!notification_id) {
      return NextResponse.json(
        { success: false, error: 'notification_id is required' },
        { status: 400 }
      );
    }

    const success = await notificationEngine.acknowledge(notification_id);

    if (!success) {
      return NextResponse.json(
        { success: false, error: 'Failed to acknowledge notification' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Notification acknowledged'
    });

  } catch (error) {
    console.error('Acknowledge notification error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}


