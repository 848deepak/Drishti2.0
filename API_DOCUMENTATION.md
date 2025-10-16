# 🚨 AI-Powered Multi-Hazard Emergency Response Platform - API Documentation

## 📋 Overview

This document provides comprehensive API documentation for the AI-powered backend system that integrates real-time weather data, machine learning predictions, and advanced routing algorithms for emergency response coordination.

## 🏗️ System Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend      │    │   API Gateway   │    │   AI Engine     │
│   (Next.js)     │◄──►│   (Express)     │◄──►│   (ML Models)   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                │
                                ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Supabase      │    │   Weather API   │    │   Routing       │
│   (Database)    │◄──►│   (OpenWeather) │◄──►│   (OSRM/A*)     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## 🔗 Base URL

- **Development**: `http://localhost:3000/api`
- **Production**: `https://your-domain.vercel.app/api`

## 🔐 Authentication

All API endpoints require proper authentication headers:

```http
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

## 📡 API Endpoints

### 🤖 AI Prediction Endpoints

#### 1. Fire Spread Prediction

**Endpoint**: `POST /api/ai/fire-predict`

**Description**: Predicts fire spread based on environmental conditions using machine learning models.

**Request Body**:
```json
{
  "wind_speed": 15.5,
  "wind_direction": 270,
  "humidity": 45,
  "temperature": 28,
  "fire_origin": [76.785, 30.742],
  "fuel_type": "dry_grass",
  "terrain_slope": 5,
  "time_since_ignition": 30
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "prediction_id": "fire_1703123456789",
    "input_data": { /* input data */ },
    "predicted_spread_zone": {
      "type": "Polygon",
      "coordinates": [[[76.78, 30.74], [76.79, 30.74], ...]]
    },
    "confidence_score": 0.87,
    "estimated_spread_time": 45,
    "evacuation_zones": [/* GeoJSON polygons */],
    "safe_routes": [/* GeoJSON linestrings */],
    "risk_level": "high",
    "weather_data": { /* current weather */ },
    "recommendations": [
      "High wind speeds detected - Fire may spread unpredictably",
      "Prepare for evacuation - Monitor fire spread closely"
    ]
  }
}
```

#### 2. Flood Risk Assessment

**Endpoint**: `POST /api/ai/flood-predict`

**Description**: Assesses flood risk and identifies safe evacuation points.

**Request Body**:
```json
{
  "rainfall_intensity": 25.5,
  "elevation_map": [[300, 305, 310], [295, 300, 305], [290, 295, 300]],
  "river_proximity": 500,
  "soil_saturation": 75,
  "location": [76.785, 30.742],
  "drainage_capacity": 50,
  "urban_density": 2000
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "prediction_id": "flood_1703123456789",
    "risk_level": "high",
    "flood_probability": 0.75,
    "safe_high_points": [
      {
        "type": "Point",
        "coordinates": [76.790, 30.750],
        "properties": {
          "elevation": 320,
          "safety_score": 0.9
        }
      }
    ],
    "evacuation_priority": 4,
    "estimated_flood_depth": 2.5,
    "affected_area": { /* GeoJSON polygon */ },
    "recommendations": [
      "High flood risk - Prepare for evacuation",
      "Monitor water levels continuously"
    ]
  }
}
```

#### 3. Earthquake Safety Analysis

**Endpoint**: `POST /api/ai/earthquake-safety`

**Description**: Analyzes earthquake safety and identifies safe zones.

**Request Body**:
```json
{
  "earthquake_intensity": 6.5,
  "building_density": 2500,
  "terrain_type": "soil",
  "location": [76.785, 30.742],
  "current_time": "2023-12-21T10:30:00Z",
  "building_age": 25,
  "infrastructure_quality": "good"
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "analysis_id": "earthquake_1703123456789",
    "nearest_safe_zones": [
      {
        "type": "Point",
        "coordinates": [76.790, 30.750],
        "properties": {
          "distance_m": 1200,
          "safety_score": 0.85,
          "zone_type": "park"
        }
      }
    ],
    "stability_score": 0.72,
    "evacuation_route": { /* GeoJSON linestring */ },
    "building_risk_assessment": {
      "high_risk": [/* GeoJSON polygons */],
      "medium_risk": [/* GeoJSON polygons */],
      "low_risk": [/* GeoJSON polygons */]
    },
    "estimated_damage_level": "moderate",
    "recommendations": [
      "STRONG EARTHQUAKE - Assess building damage",
      "Evacuate damaged or unstable buildings"
    ]
  }
}
```

### 🌤️ Weather API Endpoints

#### 1. Current Weather

**Endpoint**: `GET /api/weather/current?lat=30.742&lng=76.785`

**Description**: Get current weather conditions for a location.

**Response**:
```json
{
  "success": true,
  "data": {
    "weather": {
      "temperature": 28.5,
      "humidity": 45,
      "pressure": 1013.25,
      "wind_speed": 15.5,
      "wind_direction": 270,
      "visibility": 10000,
      "cloud_cover": 30,
      "precipitation": 0,
      "uv_index": 8,
      "timestamp": "2023-12-21T10:30:00Z",
      "location": {
        "lat": 30.742,
        "lng": 76.785,
        "city": "Chandigarh",
        "country": "IN"
      }
    },
    "emergency_analysis": {
      "suitable": true,
      "concerns": [],
      "recommendations": [
        "Normal weather conditions - Standard operations"
      ]
    }
  }
}
```

#### 2. Weather Forecast

**Endpoint**: `GET /api/weather/forecast?lat=30.742&lng=76.785`

**Description**: Get weather forecast with emergency planning analysis.

**Response**:
```json
{
  "success": true,
  "data": {
    "forecast": {
      "current": { /* current weather */ },
      "hourly": [/* 24-hour forecast */],
      "daily": [/* 7-day forecast */],
      "alerts": [/* weather alerts */]
    },
    "emergency_planning": {
      "risk_assessment": {
        "overall_risk": "medium",
        "primary_concerns": ["Moderate rainfall - Monitor flood conditions"],
        "time_periods": [
          {
            "start_time": "2023-12-21T14:00:00Z",
            "end_time": "2023-12-21T15:00:00Z",
            "risk_level": "medium",
            "concerns": ["Moderate rainfall"]
          }
        ]
      },
      "recommendations": [
        "MODERATE RISK CONDITIONS - Enhanced monitoring",
        "Monitor drainage systems and flood-prone areas"
      ],
      "preparedness_level": "elevated"
    }
  }
}
```

### 🛣️ Routing API Endpoints

#### 1. Route Optimization

**Endpoint**: `POST /api/routes/optimize`

**Description**: Find optimized routes using A*, Dijkstra, or OSRM algorithms.

**Request Body**:
```json
{
  "origin": {
    "lat": 30.742,
    "lng": 76.785
  },
  "destination": {
    "lat": 30.750,
    "lng": 76.790
  },
  "algorithm": "hybrid",
  "avoid_hazards": true,
  "consider_traffic": true,
  "consider_weather": true,
  "vehicle_type": "emergency",
  "priority": "safest",
  "alternatives": 3
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "routes": [
      {
        "id": "route_1703123456789",
        "algorithm": "hybrid",
        "segments": [
          {
            "id": "seg_1",
            "start": {"lat": 30.742, "lng": 76.785},
            "end": {"lat": 30.745, "lng": 76.787},
            "distance": 500,
            "duration": 120,
            "road_type": "arterial",
            "traffic_factor": 1.2,
            "hazard_level": "low",
            "weather_impact": 0.1
          }
        ],
        "total_distance": 2500,
        "total_duration": 600,
        "total_cost": 720,
        "waypoints": [/* route waypoints */],
        "geojson": { /* GeoJSON LineString */ },
        "metadata": {
          "calculation_time_ms": 150,
          "traffic_aware": true,
          "weather_aware": true,
          "hazard_avoidance": true,
          "confidence_score": 0.92
        }
      }
    ],
    "analysis": {
      "best_route": {
        "index": 0,
        "reason": "Best balanced route considering distance, time, and safety"
      },
      "route_comparison": [
        {
          "index": 0,
          "distance_km": 2.5,
          "duration_minutes": 10.0,
          "cost_score": 720,
          "safety_score": 0.92,
          "efficiency_score": 0.25
        }
      ],
      "recommendations": [
        "Route calculated using hybrid approach combining multiple algorithms",
        "Route optimized for emergency vehicle access"
      ]
    }
  }
}
```

## 🔄 Real-time Updates

### WebSocket Connections

The system supports real-time updates through Supabase Realtime:

```javascript
import { realtimeService } from '@/lib/realtime-service';

// Subscribe to SOS updates
const sosSubscription = realtimeService.subscribeToSOSUpdates((update) => {
  console.log('SOS Update:', update);
});

// Subscribe to responder updates
const responderSubscription = realtimeService.subscribeToResponderUpdates((update) => {
  console.log('Responder Update:', update);
});

// Subscribe to AI prediction updates
const predictionSubscription = realtimeService.subscribeToPredictionUpdates((update) => {
  console.log('Prediction Update:', update);
});

// Cleanup
realtimeService.unsubscribe(sosSubscription);
```

## 📊 Database Schema

### Key Tables

1. **ai_predictions** - Stores AI model predictions
2. **weather_cache** - Caches weather data
3. **optimized_routes** - Stores route calculations
4. **dynamic_hazard_zones** - Real-time hazard information
5. **sos_requests** - Emergency requests
6. **responder_orgs** - Emergency responders
7. **responder_ai_insights** - AI-enhanced responder data

## 🚀 Deployment

### Environment Variables

```bash
# Core Services
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
OPENWEATHER_API_KEY=your_openweather_key

# Optional Services
OSRM_BASE_URL=http://router.project-osrm.org
GOOGLE_MAPS_API_KEY=your_google_maps_key

# Security
JWT_SECRET=your_jwt_secret
ENCRYPTION_KEY=your_encryption_key

# Monitoring
SENTRY_DSN=your_sentry_dsn
```

### Vercel Deployment

1. Connect your GitHub repository to Vercel
2. Set environment variables in Vercel dashboard
3. Deploy automatically on push to main branch

## 📈 Performance Metrics

- **AI Prediction Response Time**: < 2 seconds
- **Route Calculation Time**: < 1 second
- **Weather Data Cache**: 10 minutes
- **Route Cache**: 1 hour
- **Real-time Latency**: < 100ms

## 🔒 Security Features

- JWT-based authentication
- Rate limiting (100 requests/15 minutes)
- Input validation and sanitization
- CORS protection
- API key management
- Encrypted sensitive data

## 🧪 Testing

### Sample Test Requests

```bash
# Test fire prediction
curl -X POST http://localhost:3000/api/ai/fire-predict \
  -H "Content-Type: application/json" \
  -d '{
    "fire_origin": [76.785, 30.742],
    "wind_speed": 15.5,
    "humidity": 45,
    "temperature": 28
  }'

# Test route optimization
curl -X POST http://localhost:3000/api/routes/optimize \
  -H "Content-Type: application/json" \
  -d '{
    "origin": {"lat": 30.742, "lng": 76.785},
    "destination": {"lat": 30.750, "lng": 76.790},
    "algorithm": "hybrid",
    "avoid_hazards": true
  }'
```

## 📞 Support

For technical support or questions about the API:

- **Documentation**: See `AI_BACKEND_ARCHITECTURE.md`
- **Issues**: Create GitHub issues for bugs
- **Features**: Submit feature requests via GitHub

## 🔄 Version History

- **v1.0** - Initial release with core AI prediction modules
- **v1.1** - Added real-time weather integration
- **v1.2** - Enhanced routing algorithms
- **v1.3** - Real-time updates and WebSocket support

---

*This API documentation is automatically generated and updated with each deployment.*
