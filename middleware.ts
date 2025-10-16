import { NextRequest, NextResponse } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  
  console.log(`[Middleware] Checking path: ${pathname}`);
  
  // Define protected routes that require authentication
  const protectedRoutes = [
    '/dash/police',
    '/dash/fire', 
    '/dash/hospital',
    '/dash/ngo',
    '/dash/user',
    '/admin',
    '/responder'
  ];
  
  // Define public routes that don't require authentication
  const publicRoutes = [
    '/',
    '/sos',
    '/demo',
    '/auth',
    '/api/auth'
  ];
  
  // Allow public routes
  if (publicRoutes.some(route => pathname.startsWith(route))) {
    console.log(`[Middleware] Public route, allowing: ${pathname}`);
    return NextResponse.next();
  }
  
  // Check if the route is protected
  const isProtectedRoute = protectedRoutes.some(route => pathname.startsWith(route));
  
  if (isProtectedRoute) {
    console.log(`[Middleware] Protected route detected: ${pathname}`);
    
    // Extract token from cookies
    const token = request.cookies.get('auth-token')?.value;
    
    if (!token) {
      console.log(`[Middleware] No token found, redirecting to auth`);
      // Redirect to auth page with the intended destination
      const authUrl = new URL('/auth', request.url);
      authUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(authUrl);
    }
    
    console.log(`[Middleware] Token found: ${token.substring(0, 20)}..., allowing access`);
  }
  
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dash/:path*',
    '/admin/:path*',
    '/responder/:path*'
  ],
};
