# 🚀 Quick Start Guide

Get the City-Scale Emergency Response Platform running in minutes.

---

## Prerequisites

- Node.js 18+ installed
- Supabase project created
- OpenWeather API key (optional)

---

## Step 1: Database Setup (5 minutes)

### 1.1 Run Schema Migration

```bash
# Option A: Using psql command line
psql -h <your-supabase-host> -U postgres -d postgres -f scripts/city-scale-schema.sql

# Option B: Using Supabase SQL Editor in dashboard
# Copy and paste the contents of scripts/city-scale-schema.sql
# Note: The schema has been fixed to remove unsupported "IF NOT EXISTS" from policies
```

### 1.2 Verify Tables

```sql
-- Check that tables were created
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- Should see: users, digital_twin_tiles, station_coverage, 
-- hazard_predictions, etc.
```

---

## Step 2: Configure Environment (2 minutes)

### 2.1 Copy Environment Template

```bash
cp .env.example .env.local
```

### 2.2 Update Variables

```bash
# .env.local

# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_anon_key
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Security (generate new keys)
JWT_SECRET=your_random_64_char_hex
ENCRYPTION_KEY=your_random_64_char_hex

# Weather API (optional for ML predictions)
OPENWEATHER_API_KEY=your_api_key
```

### 2.3 Generate Security Keys (if needed)

```bash
node scripts/generate-keys.js
```

---

## Step 3: Install & Run (2 minutes)

```bash
# Install dependencies (h3-js already included)
npm install

# Start development server
npm run dev
```

Visit: http://localhost:3000

---

## Step 4: Generate City Grid (3 minutes)

### Option A: Using Script (Recommended)

```bash
npx tsx scripts/generate-city-grid.ts chandigarh
```

**Output:**
```
=== Generating Digital Twin Grid for CHANDIGARH ===

City bounds:
  North: 30.762
  South: 30.704
  East: 76.860
  West: 76.730

Step 1/2: Generating H3 hexagonal tiles...
Inserted 100/2847 tiles
Inserted 200/2847 tiles
...
✓ Created 2847 tiles

Step 2/2: Calculating station coverage...
✓ Created 8541 coverage records

=== Grid Generation Complete ===
```

### Option B: Using API

```bash
curl -X POST http://localhost:3000/api/tiles/generate \
  -H "Content-Type: application/json" \
  -d '{"city_name": "chandigarh"}'
```

---

## Step 5: Create Test Users (3 minutes)

### 5.1 Create Admin User

```bash
curl -X POST http://localhost:3000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Admin User",
    "phone": "+919999900000",
    "role": "admin",
    "password": "admin123",
    "email": "admin@test.com"
  }'
```

**Copy the verification_code from response**

### 5.2 Verify Admin

```bash
curl -X POST http://localhost:3000/api/auth/verify \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "+919999900000",
    "verification_code": "123456"
  }'
```

### 5.3 Create Fire Station

```bash
curl -X POST http://localhost:3000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Central Fire Station",
    "phone": "+919999900001",
    "role": "fire_station",
    "password": "fire123",
    "location": {"lat": 30.742, "lng": 76.785},
    "station_metadata": {
      "name": "Chandigarh Fire Station Sector 17",
      "service_radius_m": 15000
    }
  }'
```

### 5.4 Create Regular User

```bash
curl -X POST http://localhost:3000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test User",
    "phone": "+919999900002",
    "role": "user",
    "password": "user123"
  }'
```

---

## Step 6: Test SOS Flow (2 minutes)

### 6.1 Create SOS Request

```bash
curl -X POST http://localhost:3000/api/sos/request \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Emergency User",
    "phone": "+919999900003",
    "emergencyType": "medical",
    "message": "Heart attack, need ambulance urgently",
    "location": {"lat": 30.742, "lng": 76.785}
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "data": {
    "sosId": "uuid",
    "assigned_station": {
      "id": "uuid",
      "name": "Chandigarh Fire Station Sector 17",
      "org_type": "fire",
      "location": {"lat": 30.742, "lng": 76.785}
    },
    "tile_id": "891f1d4a9ffffff",
    "route": {
      "geojson": {...},
      "distance_m": 1250,
      "duration_seconds": 180
    },
    "eta_seconds": 180,
    "eta_minutes": 3,
    "alternative_stations": [...],
    "classification": {
      "priority": "critical",
      "confidence": 0.9
    }
  }
}
```

### 6.2 Check SOS Status

```bash
curl http://localhost:3000/api/sos/open
```

---

## Step 7: Run ML Predictions (2 minutes)

```bash
curl -X POST http://localhost:3000/api/ml/predict \
  -H "Content-Type: application/json" \
  -d '{"city_name": "chandigarh"}'
```

**Expected:**
```json
{
  "success": true,
  "data": {
    "city_name": "chandigarh",
    "predictions_created": 156
  }
}
```

### Query Predictions

```bash
# Get predictions for a location
curl "http://localhost:3000/api/predictions/latest?lat=30.742&lng=76.785&radius_km=5"

# Get high-risk tiles
curl "http://localhost:3000/api/predictions/latest?min_probability=0.7"
```

---

## Step 8: Test Notifications (2 minutes)

### 8.1 Subscribe to Notifications

```bash
curl -X POST http://localhost:3000/api/notifications/subscribe \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "your-user-uuid",
    "tile_ids": ["891f1d4a9ffffff"],
    "channels": ["push", "sms"],
    "hazard_types": ["flood", "fire"],
    "min_severity": "medium"
  }'
```

### 8.2 Send Test Alert

```bash
curl -X POST http://localhost:3000/api/notifications/send \
  -H "Content-Type: application/json" \
  -d '{
    "tile_ids": ["891f1d4a9ffffff"],
    "hazard_type": "flood",
    "severity": "high",
    "prediction_id": "optional-uuid"
  }'
```

---

## Step 9: Access Admin Dashboard (1 minute)

1. Open browser: http://localhost:3000/admin/dashboard
2. View system statistics
3. Click "Run ML Predictions" to trigger predictions
4. Click "Send Test Alert" to test notifications

---

## Verification Checklist ✅

- [ ] Database schema created successfully
- [ ] Environment variables configured
- [ ] Development server running
- [ ] City grid generated (2000+ tiles)
- [ ] Test users created and verified
- [ ] SOS request created and assigned
- [ ] ML predictions running
- [ ] Notifications subscribed
- [ ] Admin dashboard accessible

---

## Common Issues & Solutions

### Issue: "Supabase URL is missing or invalid"
**Solution:** Check .env.local has correct SUPABASE_URL and NEXT_PUBLIC_SUPABASE_URL

### Issue: "h3-js not found"
**Solution:** Run `npm install h3-js`

### Issue: "Grid generation fails"
**Solution:** Ensure PostGIS extension is enabled in Supabase

### Issue: "No tiles generated"
**Solution:** Check city name matches predefined cities or provide custom bounds

### Issue: "SOS assignment fails"
**Solution:** Ensure grid is generated and stations exist in database

---

## Next Steps

1. **Customize City Bounds**: Add your city to `CITY_BOUNDS` in `lib/h3-grid.ts`
2. **Add More Stations**: Use `/api/stations` endpoint
3. **Configure Weather API**: Add OpenWeather key for better predictions
4. **Set Up Production**: Deploy to Vercel with production env vars
5. **Enable Notifications**: Configure Twilio for SMS

---

## Production Checklist

Before deploying to production:

- [ ] Generate unique JWT_SECRET and ENCRYPTION_KEY
- [ ] Configure Twilio for SMS notifications
- [ ] Set up SendGrid/AWS SES for emails
- [ ] Configure proper CORS settings
- [ ] Enable rate limiting
- [ ] Set up monitoring (Sentry, etc.)
- [ ] Create database backups
- [ ] Test with real stations
- [ ] Train operators on dashboard

---

## Support

**Documentation:**
- API Reference: `docs/API_ENDPOINTS.md`
- Tile System Guide: `docs/TILE_SYSTEM.md`
- Full Implementation: `IMPLEMENTATION_COMPLETE.md`

**Quick Reference:**
```bash
# Start dev server
npm run dev

# Generate grid
npx tsx scripts/generate-city-grid.ts chandigarh

# Run predictions
curl -X POST http://localhost:3000/api/ml/predict \
  -d '{"city_name": "chandigarh"}'
```

---

**Total Setup Time**: ~20 minutes

**Status**: Ready to use! 🎉

