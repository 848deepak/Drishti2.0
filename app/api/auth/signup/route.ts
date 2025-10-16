import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { encryptionService, authService } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, phone, email, role, password, location, station_metadata } = body;

    // Validation
    if (!name || !phone || !role || !password) {
      return NextResponse.json(
        { success: false, error: 'Name, phone, role, and password are required' },
        { status: 400 }
      );
    }

    // Validate role
    const validRoles = ['user', 'police', 'fire_station', 'ngo', 'admin'];
    if (!validRoles.includes(role)) {
      return NextResponse.json(
        { success: false, error: 'Invalid role' },
        { status: 400 }
      );
    }

    const supabase = getSupabase();

    // Check if user already exists
    const { data: existing } = await supabase
      .from('users')
      .select('id')
      .or(`phone.eq.${phone}${email ? `,email.eq.${email}` : ''}`)
      .single();

    if (existing) {
      return NextResponse.json(
        { success: false, error: 'User with this phone or email already exists' },
        { status: 409 }
      );
    }

    // Hash password
    const passwordHash = encryptionService.hashPassword(password);

    // Generate verification code
    const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();

    // Create user
    const userData: any = {
      name,
      phone,
      email: email || null,
      role,
      password_hash: passwordHash,
      verified: true, // Skip verification for now
      verification_code: null, // No verification code needed
      metadata: station_metadata || {}
    };

    if (location && location.lat && location.lng) {
      userData.location = `SRID=4326;POINT(${location.lng} ${location.lat})`;
    }

    const { data: user, error: userError } = await supabase
      .from('users')
      .insert(userData)
      .select()
      .single();

    if (userError) {
      console.error('Error creating user:', userError);
      return NextResponse.json(
        { success: false, error: 'Failed to create user' },
        { status: 500 }
      );
    }

    // If role is a station type, create responder organization
    if (['police', 'fire_station', 'ngo'].includes(role)) {
      const orgType = role === 'fire_station' ? 'fire' : role;
      const orgData: any = {
        name: station_metadata?.name || `${name}'s ${orgType} Station`,
        org_type: orgType,
        phone: station_metadata?.phone || phone,
        email: station_metadata?.email || email,
        user_id: user.id,
        service_radius_m: station_metadata?.service_radius_m || 10000
      };

      if (location && location.lat && location.lng) {
        orgData.location = `SRID=4326;POINT(${location.lng} ${location.lat})`;
      }

      const { error: orgError } = await supabase
        .from('responder_orgs')
        .insert(orgData);

      if (orgError) {
        console.error('Error creating responder org:', orgError);
        // Don't fail the signup, but log the error
      }
    }

    // Generate JWT token
    const token = authService.generateToken({
      userId: user.id,
      role: role as any,
      permissions: role === 'admin' ? ['admin'] : [role]
    });

    // In production, send verification code via SMS/email
    console.log(`Verification code for ${phone}: ${verificationCode}`);

    return NextResponse.json({
      success: true,
      data: {
        user_id: user.id,
        token,
        verification_required: false // No verification needed
      }
    });

  } catch (error) {
    console.error('Signup error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

