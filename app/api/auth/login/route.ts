import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { encryptionService, authService } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { phone, email, password } = body;

    // Validation
    if ((!phone && !email) || !password) {
      return NextResponse.json(
        { success: false, error: 'Phone/email and password are required' },
        { status: 400 }
      );
    }

    const supabase = getSupabase();

    // Find user
    let query = supabase.from('users').select('*');
    
    if (phone) {
      query = query.eq('phone', phone);
    } else if (email) {
      query = query.eq('email', email);
    }

    const { data: user, error: userError } = await query.single();

    if (userError || !user) {
      return NextResponse.json(
        { success: false, error: 'Invalid credentials' },
        { status: 401 }
      );
    }

    // Verify password
    const isValidPassword = encryptionService.verifyPassword(password, user.password_hash);

    if (!isValidPassword) {
      return NextResponse.json(
        { success: false, error: 'Invalid credentials' },
        { status: 401 }
      );
    }

    // Skip verification check for now
    // if (!user.verified) {
    //   return NextResponse.json(
    //     { success: false, error: 'Account not verified', verification_required: true },
    //     { status: 403 }
    //   );
    // }

    // Generate JWT token
    const token = authService.generateToken({
      userId: user.id,
      role: user.role,
      permissions: user.role === 'admin' ? ['admin'] : [user.role]
    });

    // Get associated organization if applicable
    let organization = null;
    if (['police', 'fire_station', 'ngo'].includes(user.role)) {
      const { data: org } = await supabase
        .from('responder_orgs')
        .select('id, name, org_type')
        .eq('user_id', user.id)
        .single();
      
      organization = org;
    }

    return NextResponse.json({
      success: true,
      data: {
        user: {
          id: user.id,
          name: user.name,
          phone: user.phone,
          email: user.email,
          role: user.role,
          verified: user.verified
        },
        organization,
        token
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}


