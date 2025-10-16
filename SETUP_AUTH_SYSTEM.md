# 🔧 Authentication System Setup Guide

## Issue: Auth System Not Working

The authentication system is implemented but not working because:

1. ❌ **Environment variables not configured**
2. ❌ **Database schema not applied to Supabase**
3. ❌ **Users table doesn't exist yet**

---

## Step 1: Configure Environment Variables

### 1.1 Copy Environment Template

```bash
cp env.example .env.local
```

### 1.2 Update .env.local with Your Supabase Credentials

```bash
# .env.local

# Supabase Configuration (REQUIRED)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_anon_key_here
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here

# Security (Already configured in env.example)
JWT_SECRET=318efbbd5c91294e85eaa61e0b6a979d7d6762ec8aa8ab342e1aac6ca64f06b1
ENCRYPTION_KEY=4bcd4ac2c6af25250d6171d82a12d7d471924328e2109e54e4ea32aa62be51a7

# Other settings (optional for now)
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here
OPENWEATHER_API_KEY=66fafec6212639ccbf376dfe808e2813
```

**How to get Supabase credentials:**
1. Go to [supabase.com](https://supabase.com)
2. Create a new project or select existing project
3. Go to Settings → API
4. Copy the URL and keys

---

## Step 2: Apply Database Schema

### 2.1 Using Supabase SQL Editor (Recommended)

1. Go to your Supabase project dashboard
2. Click on "SQL Editor" in the left sidebar
3. Click "New Query"
4. Copy and paste the entire contents of `scripts/city-scale-schema.sql`
5. Click "Run" to execute the schema

### 2.2 Using psql Command Line

```bash
# Install psql if you don't have it
# macOS: brew install postgresql
# Ubuntu: sudo apt-get install postgresql-client

# Run the schema
psql -h db.your-project.supabase.co -U postgres -d postgres -f scripts/city-scale-schema.sql
```

### 2.3 Verify Schema Applied

After running the schema, verify these tables exist:

```sql
-- Check if tables were created
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- Should see: users, digital_twin_tiles, station_coverage, etc.
```

---

## Step 3: Test Authentication System

### 3.1 Start Development Server

```bash
npm run dev
```

### 3.2 Test Signup

```bash
curl -X POST http://localhost:3000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test User",
    "phone": "+919999900000",
    "role": "user",
    "password": "test123"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "data": {
    "user_id": "uuid",
    "token": "jwt_token",
    "verification_required": true,
    "verification_code": "123456"
  }
}
```

### 3.3 Test Login

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+919999900000",
    "password": "test123"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "name": "Test User",
      "phone": "+919999900000",
      "role": "user",
      "verified": false
    },
    "token": "jwt_token"
  }
}
```

### 3.4 Test User Profile

```bash
curl http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

---

## Step 4: Create Test Users for Different Roles

### 4.1 Create Admin User

```bash
curl -X POST http://localhost:3000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Admin User",
    "phone": "+919999900001",
    "email": "admin@test.com",
    "role": "admin",
    "password": "admin123"
  }'
```

### 4.2 Create Fire Station User

```bash
curl -X POST http://localhost:3000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Fire Station 1",
    "phone": "+919999900002",
    "role": "fire_station",
    "password": "fire123",
    "location": {"lat": 30.742, "lng": 76.785},
    "station_metadata": {
      "name": "Central Fire Station",
      "service_radius_m": 15000
    }
  }'
```

### 4.3 Create Police User

```bash
curl -X POST http://localhost:3000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Police Station 1",
    "phone": "+919999900003",
    "role": "police",
    "password": "police123",
    "location": {"lat": 30.750, "lng": 76.790},
    "station_metadata": {
      "name": "Central Police Station",
      "service_radius_m": 20000
    }
  }'
```

---

## Step 5: Verify Everything Works

### 5.1 Check Database Tables

```sql
-- Check users table
SELECT id, name, phone, role, verified FROM users;

-- Check responder_orgs table
SELECT id, name, org_type, user_id FROM responder_orgs;
```

### 5.2 Test All Auth Endpoints

```bash
# Test signup
curl -X POST http://localhost:3000/api/auth/signup -H "Content-Type: application/json" -d '{"name":"Test","phone":"+919999900004","role":"user","password":"test123"}'

# Test login
curl -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"phone":"+919999900004","password":"test123"}'

# Test profile (replace TOKEN with actual token)
curl http://localhost:3000/api/auth/me -H "Authorization: Bearer TOKEN"
```

---

## Troubleshooting

### Issue: "Failed to create user"
**Solution:** Database schema not applied. Run the schema in Supabase SQL Editor.

### Issue: "Invalid credentials"
**Solution:** Check if user exists in database and password is correct.

### Issue: "Account not verified"
**Solution:** This is expected for new users. Use the verification endpoint or check the console for the verification code.

### Issue: "JWT_SECRET and ENCRYPTION_KEY must be set"
**Solution:** Make sure .env.local file exists and has the required environment variables.

### Issue: "relation 'users' does not exist"
**Solution:** The database schema hasn't been applied. Run `scripts/city-scale-schema.sql` in Supabase.

---

## Next Steps After Auth Works

1. **Generate City Grid**: `npx tsx scripts/generate-city-grid.ts chandigarh`
2. **Test SOS Flow**: Create SOS request with location
3. **Run ML Predictions**: Test hazard prediction system
4. **Test Notifications**: Subscribe to notifications

---

## Quick Test Script

Save this as `test-auth-quick.js` and run with `node test-auth-quick.js`:

```javascript
const BASE_URL = 'http://localhost:3000';

async function quickTest() {
  try {
    // Signup
    const signup = await fetch(`${BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Quick Test',
        phone: '+919999999999',
        role: 'user',
        password: 'test123'
      })
    });
    
    const signupData = await signup.json();
    console.log('Signup:', signupData.success ? '✅' : '❌', signupData);
    
    if (signupData.success) {
      // Login
      const login = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: '+919999999999',
          password: 'test123'
        })
      });
      
      const loginData = await login.json();
      console.log('Login:', loginData.success ? '✅' : '❌', loginData);
    }
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

quickTest();
```

---

**Status**: Ready to set up! Follow the steps above to get authentication working.

