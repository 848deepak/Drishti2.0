import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { authService } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    // Extract token from Authorization header
    const authHeader = request.headers.get('authorization');
    const token = authService.extractTokenFromHeader(authHeader);

    if (!token) {
      return NextResponse.json(
        { success: false, error: 'No token provided' },
        { status: 401 }
      );
    }

    // Verify token
    const payload = authService.verifyToken(token);

    if (!payload) {
      return NextResponse.json(
        { success: false, error: 'Invalid or expired token' },
        { status: 401 }
      );
    }

    const supabase = getSupabase();

    // Get user details
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, name, phone, email, role, verified, location, metadata, created_at')
      .eq('id', payload.userId)
      .single();

    if (userError || !user) {
      return NextResponse.json(
        { success: false, error: 'User not found' },
        { status: 404 }
      );
    }

    // Get associated organization if applicable
    let organization = null;
    if (['police', 'fire_station', 'ngo'].includes(user.role)) {
      const { data: org } = await supabase
        .from('responder_orgs')
        .select('*')
        .eq('user_id', user.id)
        .single();
      
      organization = org;
    }

    return NextResponse.json({
      success: true,
      data: {
        user,
        organization
      }
    });

  } catch (error) {
    console.error('Get user error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}


