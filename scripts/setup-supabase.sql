-- Consolidated setup for the Multi-Hazard MVP (GIS + SOS)
-- Run this in Supabase SQL Editor or via CLI.

-- ===== 0) Extensions =====
create extension if not exists postgis;
create extension if not exists pgcrypto;
create extension if not exists "uuid-ossp";

-- ===== 1) Helpers =====
-- Column-specific updated_at trigger function (no args)
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end; $$;

-- ===== 2) Base GIS Schema =====
create table if not exists road_segments (
  id serial primary key,
  segment_name text,
  geometry geography(linestring, 4326) not null,
  base_capacity int default 100,
  base_travel_time numeric default 5.0,
  road_type text check (road_type in ('highway','arterial','local')),
  start_node text not null,
  end_node text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_road_segments_geom on road_segments using gist(geometry);
create index if not exists idx_road_segments_type on road_segments(road_type);

create table if not exists safe_locations (
  id serial primary key,
  name text not null,
  location geography(point, 4326) not null,
  type text not null check (type in ('shelter','hospital')),
  capacity int default 500,
  created_at timestamptz not null default now()
);
create index if not exists idx_safe_locations_loc on safe_locations using gist(location);
create index if not exists idx_safe_locations_type on safe_locations(type);

create table if not exists hazard_scenarios (
  id serial primary key,
  name text not null,
  description text,
  affected_segments jsonb not null default '{}'::jsonb,
  hazard_zones jsonb not null default '{"type":"FeatureCollection","features":[]}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_hazard_scenarios_name on hazard_scenarios(name);

-- ===== 3) SOS Workflow =====
create table if not exists responder_orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  org_type text not null check (org_type in ('police','fire','hospital','ngo')),
  phone text,
  email text,
  location geography(point, 4326) not null,
  service_radius_m int not null default 10000,
  created_at timestamptz not null default now()
);
create index if not exists idx_responder_orgs_loc on responder_orgs using gist(location);
create index if not exists idx_responder_orgs_type on responder_orgs(org_type);

create table if not exists sos_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  name text,
  phone text,
  emergency_type text not null check (emergency_type in ('medical','fire','police','rescue','other')),
  message text,
  location geography(point, 4326) not null,
  status text not null default 'open' check (status in ('open','claimed','resolved','cancelled')),
  priority text not null default 'medium' check (priority in ('low','medium','high','critical')),
  confidence float not null default 0.5 check (confidence >= 0 and confidence <= 1),
  photo_url text,
  voice_note_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- attach updated_at trigger
drop trigger if exists trg_sos_requests_updated_at on sos_requests;
create trigger trg_sos_requests_updated_at before update on sos_requests
for each row execute function set_updated_at();

create table if not exists sos_notifications (
  id bigserial primary key,
  sos_id uuid not null references sos_requests(id) on delete cascade,
  org_id uuid not null references responder_orgs(id) on delete cascade,
  distance_m int not null,
  notified_at timestamptz not null default now(),
  unique (sos_id, org_id)
);

create table if not exists sos_claims (
  id bigserial primary key,
  sos_id uuid not null references sos_requests(id) on delete cascade,
  org_id uuid not null references responder_orgs(id) on delete cascade,
  claimed_at timestamptz not null default now(),
  unique (sos_id)
);

create table if not exists sos_routes (
  id bigserial primary key,
  sos_id uuid not null references sos_requests(id) on delete cascade,
  org_id uuid not null references responder_orgs(id) on delete cascade,
  route_geojson jsonb not null,
  eta_minutes numeric,
  created_at timestamptz not null default now()
);

-- Push notification subscriptions table
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  endpoint text not null,
  p256dh_key text not null,
  auth_key text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

-- attach updated_at trigger
drop trigger if exists trg_push_subscriptions_updated_at on push_subscriptions;
create trigger trg_push_subscriptions_updated_at before update on push_subscriptions
for each row execute function set_updated_at();

-- Chat messages table
create table if not exists sos_chat_messages (
  id uuid primary key default gen_random_uuid(),
  sos_id uuid not null references sos_requests(id) on delete cascade,
  org_id uuid references responder_orgs(id) on delete set null,
  message text not null,
  sender_name text not null,
  timestamp timestamptz not null default now()
);

-- Responder status table
create table if not exists responder_status (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references responder_orgs(id) on delete cascade,
  status text not null default 'available' check (status in ('available', 'busy', 'offline')),
  location geography(point, 4326),
  updated_at timestamptz not null default now(),
  unique (org_id)
);

-- attach updated_at trigger
drop trigger if exists trg_responder_status_updated_at on responder_status;
create trigger trg_responder_status_updated_at before update on responder_status
for each row execute function set_updated_at();

-- ===== 4) RPCs =====
create or replace function nearby_responders(
  p_lon double precision,
  p_lat double precision,
  p_radius_m integer,
  p_type text default null
)
returns table (
  id uuid,
  name text,
  org_type text,
  phone text,
  email text,
  distance_m integer,
  lng double precision,
  lat double precision
)
language sql stable as $$
  select
    r.id, r.name, r.org_type, r.phone, r.email,
    cast(st_distance(r.location, st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography) as int) as distance_m,
    st_x(r.location::geometry) as lng,
    st_y(r.location::geometry) as lat
  from responder_orgs r
  where st_dwithin(
    r.location,
    st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography,
    p_radius_m
  )
  and (p_type is null or r.org_type = p_type)
  order by distance_m asc;
$$;

create or replace function nearest_safe_location(
  p_lon double precision,
  p_lat double precision,
  p_type text default null
)
returns table (
  id int,
  name text,
  type text,
  distance_m integer,
  lng double precision,
  lat double precision
)
language sql stable as $$
  select
    s.id, s.name, s.type,
    cast(st_distance(s.location, st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography) as int) as distance_m,
    st_x(s.location::geometry) as lng,
    st_y(s.location::geometry) as lat
  from safe_locations s
  where (p_type is null or s.type = p_type)
  order by s.location <-> st_setsrid(st_makepoint(p_lon, p_lat), 4326)
  limit 1;
$$;

-- ===== 5) RLS =====
alter table road_segments enable row level security;
alter table safe_locations enable row level security;
alter table hazard_scenarios enable row level security;
alter table responder_orgs enable row level security;
alter table sos_requests enable row level security;
alter table sos_notifications enable row level security;
alter table sos_claims enable row level security;
alter table sos_routes enable row level security;

create policy road_segments_read on road_segments for select using (true);
create policy safe_locations_read on safe_locations for select using (true);
create policy hazard_scenarios_read on hazard_scenarios for select using (true);
create policy responder_orgs_read on responder_orgs for select using (true);

create policy sos_requests_insert on sos_requests for insert with check (true);
create policy sos_requests_select on sos_requests for select using (true);
create policy sos_notifications_insert on sos_notifications for insert with check (true);
create policy sos_notifications_select on sos_notifications for select using (true);
create policy sos_claims_insert on sos_claims for insert with check (true);
create policy sos_claims_select on sos_claims for select using (true);
create policy sos_routes_insert on sos_routes for insert with check (true);
create policy sos_routes_select on sos_routes for select using (true);

-- Use CASCADE to robustly clear FK dependencies among SOS tables
truncate table
  sos_notifications,
  sos_claims,
  sos_routes,
  sos_requests,
  responder_orgs
restart identity cascade;

truncate road_segments restart identity;
insert into road_segments (segment_name, geometry, base_capacity, base_travel_time, road_type, start_node, end_node) values
('Jan Marg',        st_geogfromtext('LINESTRING(76.785 30.742,76.798 30.746)'),120,4.0,'arterial','n2','n3'),
('Sec-17 Road',     st_geogfromtext('LINESTRING(76.773 30.741,76.785 30.742)'),100,5.0,'arterial','n1','n2'),
('Madhya Marg',     st_geogfromtext('LINESTRING(76.773 30.741,76.768 30.751)'), 80,6.0,'local',   'n1','n4'),
('Haryana Link',    st_geogfromtext('LINESTRING(76.768 30.751,76.790 30.755)'), 90,5.5,'local',   'n4','n3');

truncate safe_locations restart identity;
insert into safe_locations (name, location, type, capacity) values
('Sector 17 Shelter', st_setsrid(st_makepoint(76.785,30.742),4326)::geography,'shelter',400),
('GMCH-32 Hospital',  st_setsrid(st_makepoint(76.770,30.730),4326)::geography,'hospital',300);

truncate hazard_scenarios restart identity;
insert into hazard_scenarios (name, description, affected_segments, hazard_zones) values
('Flood & Fire Scenario Alpha',
 'Riverine flood + industrial fire (demo).',
 jsonb_build_object(
   '2', jsonb_build_object('status','congested','multiplier',2.5,'hazard_type','fire'),
   '3', jsonb_build_object('status','blocked','multiplier',0,'hazard_type','flood')
 ),
 jsonb_build_object(
   'type','FeatureCollection',
   'features', jsonb_build_array(
     jsonb_build_object(
       'type','Feature',
       'geometry', jsonb_build_object(
         'type','Polygon',
         'coordinates', jsonb_build_array(
           jsonb_build_array(
             jsonb_build_array(76.77,30.737),
             jsonb_build_array(76.80,30.737),
             jsonb_build_array(76.80,30.748),
             jsonb_build_array(76.77,30.748),
             jsonb_build_array(76.77,30.737)
           )
         )
       ),
       'properties', jsonb_build_object('hazard_type','flood','intensity','medium')
     )
   )
 )
);

insert into responder_orgs (name, org_type, phone, email, location, service_radius_m) values
('Chandigarh Fire Station - Sector 17','fire','+91-172-ABCDE','sector17-fire@example.com',st_setsrid(st_makepoint(76.780,30.740),4326)::geography,15000),
('GMCH-32 Hospital','hospital','+91-172-GMCH','gmch32@example.com',st_setsrid(st_makepoint(76.770,30.730),4326)::geography,20000),
('Chandigarh Police HQ','police','+91-172-POLICE','police-hq@example.com',st_setsrid(st_makepoint(76.790,30.740),4326)::geography,20000),
('NGO Rapid Relief','ngo','+91-172-NGO','rr@example.com',st_setsrid(st_makepoint(76.810,30.750),4326)::geography,25000);

-- ===== 7) Realtime =====
-- Enable Realtime for sos_requests and sos_claims in Supabase UI.

-- Done.

-- ===== 8) Additional Seed (optional) =====
-- More road segments
insert into road_segments (segment_name, geometry, base_capacity, base_travel_time, road_type, start_node, end_node) values
('Sukhna Lake Road', st_geogfromtext('LINESTRING(76.820 30.742,76.835 30.745)'), 110, 5.0, 'arterial', 'n5', 'n6'),
('Airport Link',     st_geogfromtext('LINESTRING(76.790 30.720,76.840 30.710)'), 130, 7.0, 'highway',  'n7', 'n8');

-- More safe locations
insert into safe_locations (name, location, type, capacity) values
('Sector 22 Shelter', st_setsrid(st_makepoint(76.772,30.740),4326)::geography,'shelter',350),
('Civil Hospital Mohali', st_setsrid(st_makepoint(76.707,30.704),4326)::geography,'hospital',450);

-- Second hazard scenario
insert into hazard_scenarios (name, description, affected_segments, hazard_zones) values
('Earthquake Scenario Beta',
 'Aftershock-induced closures and congestion.',
 jsonb_build_object(
   '1', jsonb_build_object('status','congested','multiplier',1.8,'hazard_type','earthquake'),
   '4', jsonb_build_object('status','blocked','multiplier',0,'hazard_type','earthquake')
 ),
 jsonb_build_object(
   'type','FeatureCollection',
   'features', jsonb_build_array(
     jsonb_build_object(
       'type','Feature',
       'geometry', jsonb_build_object(
         'type','Polygon',
         'coordinates', jsonb_build_array(
           jsonb_build_array(
             jsonb_build_array(76.76,30.735),
             jsonb_build_array(76.79,30.735),
             jsonb_build_array(76.79,30.745),
             jsonb_build_array(76.76,30.745),
             jsonb_build_array(76.76,30.735)
           )
         )
       ),
       'properties', jsonb_build_object('hazard_type','earthquake','intensity','high')
     )
   )
 )
);

-- More responder orgs
insert into responder_orgs (name, org_type, phone, email, location, service_radius_m) values
('Mohali Fire Station', 'fire', '+91-172-MOH-FIRE', 'mohali-fire@example.com', st_setsrid(st_makepoint(76.707,30.704),4326)::geography, 20000),
('PGI Hospital', 'hospital', '+91-172-PGI', 'pgi@example.com', st_setsrid(st_makepoint(76.773,30.765),4326)::geography, 25000);

-- Sample SOS requests
insert into sos_requests (id, user_id, name, phone, emergency_type, message, location, status)
values
('11111111-1111-1111-1111-111111111111', null, 'Rahul Gupta', '+91-98150-00001', 'medical', 'Need ambulance near Sector 17 Plaza', st_setsrid(st_makepoint(76.784,30.742),4326)::geography, 'open'),
('22222222-2222-2222-2222-222222222222', null, 'Neha Sharma', '+91-98150-00002', 'fire', 'Fire spotted near Madhya Marg', st_setsrid(st_makepoint(76.770,30.748),4326)::geography, 'open');

-- Notifications to nearby responders (using name/phone lookups)
insert into sos_notifications (sos_id, org_id, distance_m) values
((select id from sos_requests where phone = '+91-98150-00001'), (select id from responder_orgs where name = 'GMCH-32 Hospital'), 1200),
((select id from sos_requests where phone = '+91-98150-00001'), (select id from responder_orgs where name = 'PGI Hospital'), 3500),
((select id from sos_requests where phone = '+91-98150-00002'), (select id from responder_orgs where name = 'Chandigarh Fire Station - Sector 17'), 900),
((select id from sos_requests where phone = '+91-98150-00002'), (select id from responder_orgs where name = 'Mohali Fire Station'), 4800);

-- Claim one SOS by one org
insert into sos_claims (sos_id, org_id)
values
((select id from sos_requests where phone = '+91-98150-00002'), (select id from responder_orgs where name = 'Chandigarh Fire Station - Sector 17'));

-- Store a lightweight route for a claim
insert into sos_routes (sos_id, org_id, route_geojson, eta_minutes)
values
(
  (select id from sos_requests where phone = '+91-98150-00002'),
  (select id from responder_orgs where name = 'Chandigarh Fire Station - Sector 17'),
  jsonb_build_object(
    'type','Feature',
    'geometry', jsonb_build_object(
      'type','LineString',
      'coordinates', jsonb_build_array(
        jsonb_build_array(76.780,30.740),
        jsonb_build_array(76.770,30.748)
      )
    ),
    'properties', jsonb_build_object('note','fastest available path')
  ),
  8.5
);
