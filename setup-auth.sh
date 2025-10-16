#!/bin/bash

echo "🔧 Setting up Authentication System..."
echo ""

# Check if .env.local exists
if [ ! -f ".env.local" ]; then
    echo "📝 Creating .env.local from template..."
    cp env.example .env.local
    echo "✅ Created .env.local"
    echo ""
    echo "⚠️  IMPORTANT: Please update .env.local with your Supabase credentials:"
    echo "   - NEXT_PUBLIC_SUPABASE_URL"
    echo "   - SUPABASE_ANON_KEY"
    echo "   - SUPABASE_SERVICE_ROLE_KEY"
    echo ""
    echo "   Get these from: https://supabase.com/dashboard/project/YOUR_PROJECT/settings/api"
    echo ""
    read -p "Press Enter after updating .env.local..."
else
    echo "✅ .env.local already exists"
fi

# Check if required environment variables are set
echo "🔍 Checking environment variables..."

if grep -q "your_supabase_url_here" .env.local; then
    echo "❌ Please update .env.local with your actual Supabase credentials"
    echo "   Edit .env.local and replace placeholder values"
    exit 1
fi

echo "✅ Environment variables configured"

# Check if server is running
echo ""
echo "🚀 Starting development server..."
npm run dev &
SERVER_PID=$!

# Wait for server to start
echo "⏳ Waiting for server to start..."
sleep 10

# Test if server is responding
if curl -s http://localhost:3000/api/auth/signup > /dev/null; then
    echo "✅ Server is running"
else
    echo "❌ Server failed to start. Check the logs above."
    kill $SERVER_PID 2>/dev/null
    exit 1
fi

echo ""
echo "🧪 Testing authentication system..."

# Test signup
echo "Testing signup..."
SIGNUP_RESPONSE=$(curl -s -X POST http://localhost:3000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","phone":"+919999900000","role":"user","password":"test123"}')

echo "Signup response: $SIGNUP_RESPONSE"

if echo "$SIGNUP_RESPONSE" | grep -q '"success":true'; then
    echo "✅ Signup test passed"
    
    # Test login
    echo "Testing login..."
    LOGIN_RESPONSE=$(curl -s -X POST http://localhost:3000/api/auth/login \
      -H "Content-Type: application/json" \
      -d '{"phone":"+919999900000","password":"test123"}')
    
    echo "Login response: $LOGIN_RESPONSE"
    
    if echo "$LOGIN_RESPONSE" | grep -q '"success":true'; then
        echo "✅ Login test passed"
        echo ""
        echo "🎉 Authentication system is working!"
        echo ""
        echo "Next steps:"
        echo "1. Apply database schema in Supabase SQL Editor"
        echo "2. Generate city grid: npx tsx scripts/generate-city-grid.ts chandigarh"
        echo "3. Test SOS flow and other features"
    else
        echo "❌ Login test failed"
        echo "Response: $LOGIN_RESPONSE"
    fi
else
    echo "❌ Signup test failed"
    echo "Response: $SIGNUP_RESPONSE"
    echo ""
    echo "This usually means:"
    echo "1. Database schema not applied (run scripts/city-scale-schema.sql in Supabase)"
    echo "2. Environment variables not configured correctly"
    echo "3. Supabase connection issues"
fi

# Clean up
echo ""
echo "🛑 Stopping development server..."
kill $SERVER_PID 2>/dev/null

echo ""
echo "📚 For detailed setup instructions, see: SETUP_AUTH_SYSTEM.md"

