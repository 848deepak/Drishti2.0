# API Endpoints Documentation

## City-Scale Emergency Response Platform

Complete API reference for the proactive hazard management and SOS response system.

---

## Authentication

### POST /api/auth/signup
Create a new user account with role-based access.

**Request Body:**
```json
{
  "name": "string (required)",
  "phone": "string (required, unique)",
  "email": "string (optional, unique)",
  "role": "user | police | fire_station | ngo | admin (required)",
  "password": "string (required)",
  "location": {
    "lat": "number (optional)",
    "lng": "number (optional)"
  },
  "station_metadata": {
    "name": "string (for station roles)",
    "phone": "string",
    "email": "string",
    "service_radius_m": "number"
  }
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user_id": "uuid",
    "token": "JWT token",
    "verification_required": true,
    "verification_code": "string (dev only)"
  }
}
```

### POST /api/auth/login
Authenticate user and receive JWT token.

**Request Body:**
```json
{
  "phone": "string (or email)",
  "email": "string (or phone)",
  "password": "string (required)"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "name": "string",
      "phone": "string",
      "email": "string",
      "role": "string",
      "verified": boolean
    },
    "organization": {
      "id": "uuid",
      "name": "string",
      "org_type": "string"
    },
    "token": "JWT token"
  }
}
```

### POST /api/auth/verify
Verify user account with verification code.

**Request Body:**
```json
{
  "phone": "string (required)",
  "verification_code": "string (required)"
}
```

### GET /api/auth/me
Get current user profile (requires authentication).

**Headers:**
```
Authorization: Bearer <JWT_TOKEN>
```

---

## Digital Twin Tiles

### GET /api/tiles/{tile_id}
Get information about a specific tile.

**Response:**
```json
{
  "success": true,
  "data": {
    "tile_id": "string",
    "h3_resolution": 9,
    "center_location": {"lat": number, "lng": number},
    "boundary_polygon": [[lng, lat], ...],
    "nearest_stations": ["uuid", ...],
    "hazard_score": number,
    "population_density": number,
    "elevation_avg": number
  }
}
```

### POST /api/tiles/generate
Generate digital twin grid for a city (admin only).

**Request Body:**
```json
{
  "city_name": "string (required)",
  "bounds": {
    "north": number,
    "south": number,
    "east": number,
    "west": number
  }
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "city_name": "string",
    "tiles_created": number,
    "coverage_records": number
  }
}
```

---

## SOS Emergency Response

### POST /api/sos/request
Create SOS emergency request with automatic station assignment.

**Request Body:**
```json
{
  "name": "string (optional)",
  "phone": "string (optional)",
  "emergencyType": "medical | fire | police | rescue | other (required)",
  "message": "string (optional)",
  "location": {
    "lat": number (required),
    "lng": number (required)
  },
  "photoUrl": "string (optional)",
  "voiceNoteUrl": "string (optional)"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "sosId": "uuid",
    "assigned_station": {
      "id": "uuid",
      "name": "string",
      "org_type": "string",
      "location": {"lat": number, "lng": number}
    },
    "tile_id": "string",
    "route": {
      "geojson": {...},
      "distance_m": number,
      "duration_seconds": number
    },
    "eta_seconds": number,
    "eta_minutes": number,
    "alternative_stations": [
      {"id": "uuid", "name": "string", "eta_seconds": number}
    ],
    "classification": {
      "priority": "low | medium | high | critical",
      "confidence": number,
      "estimatedResponseTime": number,
      "suggestedAgencies": ["string", ...]
    }
  }
}
```

### GET /api/sos/open
Get all open SOS requests.

### GET /api/sos/all
Get all SOS requests (admin only).

### POST /api/sos/claim
Claim an SOS request as a responder.

### POST /api/sos/update-status
Update SOS request status.

### GET /api/sos/status?sosId={id}
Get current status of an SOS request.

---

## ML Hazard Predictions

### POST /api/ml/predict
Run ML prediction pipeline for a city.

**Request Body:**
```json
{
  "city_name": "string (required)"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "city_name": "string",
    "predictions_created": number
  }
}
```

### GET /api/predictions/latest
Get latest hazard predictions.

**Query Parameters:**
- `tile_id` - Get predictions for specific tile
- `lat` & `lng` - Get predictions for location
- `radius_km` - Radius for location query (default: 5km)
- `hazard_type` - Filter by hazard type
- `min_probability` - Minimum probability threshold (default: 0.5)

**Response:**
```json
{
  "success": true,
  "data": {
    "predictions": [
      {
        "tile_id": "string",
        "hazard_type": "flood | fire | storm | earthquake",
        "probability": number,
        "predicted_start": "ISO timestamp",
        "predicted_end": "ISO timestamp",
        "confidence": number,
        "severity": "low | medium | high | critical",
        "metadata": {...}
      }
    ]
  }
}
```

---

## Notifications

### POST /api/notifications/subscribe
Subscribe user to location-based notifications.

**Request Body:**
```json
{
  "userId": "uuid (required)",
  "tile_ids": ["string", ...],
  "channels": ["push", "sms", "email"],
  "hazard_types": ["flood", "fire", "storm", "earthquake"],
  "min_severity": "low | medium | high | critical"
}
```

### POST /api/notifications/send
Send hazard notification to affected users.

**Request Body:**
```json
{
  "tile_ids": ["string", ...],
  "hazard_type": "string (required)",
  "severity": "low | medium | high | critical",
  "prediction_id": "uuid (optional)",
  "type": "standard | evacuation"
}
```

For evacuation:
```json
{
  "type": "evacuation",
  "hazard_type": "string",
  "location": {"lat": number, "lng": number},
  "radius_km": number,
  "safe_location": "string"
}
```

### POST /api/notifications/acknowledge
Acknowledge receipt of notification.

**Request Body:**
```json
{
  "notification_id": "uuid (required)"
}
```

---

## Station Management

### GET /api/stations
List all emergency response stations.

**Query Parameters:**
- `org_type` - Filter by organization type

### POST /api/stations
Create new station (admin only).

**Request Body:**
```json
{
  "name": "string (required)",
  "org_type": "police | fire | hospital | ngo (required)",
  "phone": "string (optional)",
  "email": "string (optional)",
  "location": {
    "lat": number (required),
    "lng": number (required)
  },
  "service_radius_m": number (default: 10000),
  "user_id": "uuid (optional)"
}
```

### PUT /api/stations
Update existing station.

### DELETE /api/stations?id={uuid}
Delete station.

---

## Admin Dashboard

### GET /api/admin/stats
Get system statistics.

**Response:**
```json
{
  "success": true,
  "data": {
    "active_sos": number,
    "high_risk_tiles": number,
    "active_responders": number,
    "recent_predictions": number
  }
}
```

---

## Error Responses

All endpoints return standardized error responses:

```json
{
  "success": false,
  "error": "Error message description"
}
```

**Common HTTP Status Codes:**
- `200` - Success
- `400` - Bad Request (validation error)
- `401` - Unauthorized (missing or invalid token)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found
- `500` - Internal Server Error
- `503` - Service Unavailable

---

## Authentication

Most endpoints require JWT authentication. Include the token in the Authorization header:

```
Authorization: Bearer <JWT_TOKEN>
```

Tokens are obtained from `/api/auth/login` and expire after 24 hours.

---

## Rate Limiting

API rate limits (per IP address):
- General endpoints: 100 requests/minute
- SOS endpoints: 10 requests/minute
- ML prediction: 5 requests/hour

---

## Webhooks (Future Enhancement)

Subscribe to real-time events:
- `sos.created` - New SOS request
- `sos.claimed` - SOS claimed by responder
- `hazard.predicted` - New hazard prediction
- `notification.sent` - Notification delivered

---

## Testing

Use the following test credentials in development:

```
Role: Admin
Phone: +91-9999900000
Password: admin123

Role: User
Phone: +91-9999900001
Password: user123
```

---

## Support

For API support or issues, contact: support@emergency-response.com


