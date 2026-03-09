-- filename: db/seed.sql
-- purpose: Seed data for NGOs, users, sample cases and events.
-- author: RESQ Backend Team

-- NGOs
INSERT INTO ngos (name, registration_id, contact_email, contact_phone, city, zone, specializations, vehicle_types, total_rescues, avg_response_minutes, success_rate)
VALUES
('PFA Mumbai', 'NGO-MH-001', 'contact@pfamumbai.org', '+912212345670', 'Mumbai', 'Andheri', ARRAY['dogs','cats'], ARRAY['two-wheeler','van'], 180, 4.2, 94.5),
('Jeev Daya Trust', 'NGO-MH-002', 'help@jeevdaya.org', '+912212345671', 'Mumbai', 'Bandra', ARRAY['cattle','dogs'], ARRAY['van','ambulance'], 120, 5.1, 89.2),
('CARE India', 'NGO-MH-003', 'info@careindia.org', '+912212345672', 'Mumbai', 'Powai', ARRAY['birds','reptiles'], ARRAY['two-wheeler'], 75, 3.8, 92.1),
('Animal Aid Unlimited', 'NGO-MH-004', 'desk@animalaid.org', '+912212345673', 'Mumbai', 'Thane', ARRAY['dogs','cats','cattle'], ARRAY['van','ambulance'], 210, 4.9, 90.7),
('Friendicoes SECA', 'NGO-MH-005', 'support@friendicoes.org', '+912212345674', 'Mumbai', 'Borivali', ARRAY['dogs','cats'], ARRAY['two-wheeler','van'], 95, 4.5, 88.3);

-- Users (simplified demo hashes: password = 'Password@123' pre-bcrypted externally if desired)
INSERT INTO users (full_name, email, phone, password_hash, role, is_verified, zone)
VALUES
('Aarav Sharma', 'aarav.citizen@example.com', '+919820000001', '$2a$12$3xFQ7VfG0HASHHASHHASHHASHHASHHASHHASH1', 'citizen', TRUE, 'Andheri'),
('Priya Desai', 'priya.citizen@example.com', '+919820000002', '$2a$12$3xFQ7VfG0HASHHASHHASHHASHHASHHASHHASH2', 'citizen', TRUE, 'Bandra'),
('Ravi Kumar', 'ravi.operator@pfamumbai.org', '+919820000003', '$2a$12$3xFQ7VfG0HASHHASHHASHHASHHASHHASHHASH3', 'ngo_operator', TRUE, 'Andheri'),
('Meera Iyer', 'meera.operator@jeevdaya.org', '+919820000004', '$2a$12$3xFQ7VfG0HASHHASHHASHHASHHASHHASHHASH4', 'ngo_operator', TRUE, 'Bandra'),
('Dr. Ananya Mehta', 'ananya.vet@example.com', '+919820000005', '$2a$12$3xFQ7VfG0HASHHASHHASHHASHHASHHASHHASH5', 'vet', TRUE, 'Andheri'),
('Dr. Karan Jain', 'karan.vet@example.com', '+919820000006', '$2a$12$3xFQ7VfG0HASHHASHHASHHASHHASHHASHHASH6', 'vet', TRUE, 'Powai'),
('Admin User', 'admin@resq.local', '+919820000007', '$2a$12$3xFQ7VfG0HASHHASHHASHHASHHASHHASHHASH7', 'admin', TRUE, 'Mumbai'),
('Volunteer Sita', 'sita.volunteer@example.com', '+919820000008', '$2a$12$3xFQ7VfG0HASHHASHHASHHASHHASHHASHHASH8', 'volunteer', TRUE, 'Thane');

-- Link operators to NGOs
INSERT INTO ngo_operators (user_id, ngo_id, role_in_ngo, is_available, vehicle_type, current_lat, current_lng)
SELECT u.id, n.id, 'rescuer', TRUE, 'two-wheeler', 19.1180, 72.8460
FROM users u, ngos n
WHERE u.email = 'ravi.operator@pfamumbai.org' AND n.registration_id = 'NGO-MH-001';

INSERT INTO ngo_operators (user_id, ngo_id, role_in_ngo, is_available, vehicle_type, current_lat, current_lng)
SELECT u.id, n.id, 'coordinator', TRUE, 'van', 19.0540, 72.8400
FROM users u, ngos n
WHERE u.email = 'meera.operator@jeevdaya.org' AND n.registration_id = 'NGO-MH-002';

-- Volunteers
INSERT INTO volunteers (user_id, is_available, current_lat, current_lng, verified_badge, rescues_assisted)
SELECT id, TRUE, 19.0760, 72.8777, TRUE, 5 FROM users WHERE email = 'sita.volunteer@example.com';

-- Sample rescue cases
-- 1: Critical dog in Andheri, dispatched and en route
INSERT INTO rescue_cases (reporter_id, species, description, photo_url, lat, lng, location_name, city_zone, vita_score, severity, ai_notes, current_stage, assigned_ngo_id, assigned_operator_id, assigned_vet_id, dispatch_time, arrival_time)
SELECT
  (SELECT id FROM users WHERE email = 'aarav.citizen@example.com'),
  'dog',
  'Dog hit by bike, limping and bleeding near metro station.',
  '/uploads/sample_dog_andheri.jpg',
  19.1180,
  72.8460,
  'Andheri East, near Metro Station',
  'Andheri',
  88,
  'CRITICAL',
  'Possible spinal trauma and external bleeding. Immediate stabilization required.',
  'EN_ROUTE',
  (SELECT id FROM ngos WHERE registration_id = 'NGO-MH-001'),
  (SELECT id FROM ngo_operators WHERE role_in_ngo = 'rescuer' LIMIT 1),
  (SELECT id FROM users WHERE email = 'ananya.vet@example.com'),
  NOW() - INTERVAL '8 minutes',
  NULL;

-- 2: Urgent cat in Bandra, dispatched
INSERT INTO rescue_cases (reporter_id, species, description, photo_url, lat, lng, location_name, city_zone, vita_score, severity, ai_notes, current_stage, assigned_ngo_id)
SELECT
  (SELECT id FROM users WHERE email = 'priya.citizen@example.com'),
  'cat',
  'Cat stuck on ledge, meowing loudly and unable to climb down.',
  '/uploads/sample_cat_bandra.jpg',
  19.0490,
  72.8400,
  'Bandra West, Hill Road',
  'Bandra',
  65,
  'URGENT',
  'Moderate risk of fall injury and dehydration. Rescue within 30–45 minutes recommended.',
  'DISPATCHED',
  (SELECT id FROM ngos WHERE registration_id = 'NGO-MH-002');

-- 3: Stable bird in Powai, at shelter
INSERT INTO rescue_cases (reporter_id, species, description, photo_url, lat, lng, location_name, city_zone, vita_score, severity, ai_notes, current_stage, assigned_ngo_id, closure_time, response_minutes)
SELECT
  (SELECT id FROM users WHERE email = 'aarav.citizen@example.com'),
  'bird',
  'Kite with injured wing near Powai Lake.',
  '/uploads/sample_bird_powai.jpg',
  19.1170,
  72.9040,
  'Powai Lake, lakeside trail',
  'Powai',
  40,
  'STABLE',
  'Wing injury, low immediate risk. Transport to rehab center completed.',
  'REHABILITATED',
  (SELECT id FROM ngos WHERE registration_id = 'NGO-MH-003'),
  NOW() - INTERVAL '1 hour',
  26.5;

-- Minimal additional cases (placeholders)
INSERT INTO rescue_cases (reporter_id, species, description, lat, lng, location_name, city_zone, vita_score, severity, current_stage)
SELECT
  (SELECT id FROM users WHERE email = 'priya.citizen@example.com'),
  'cattle',
  'Cow limping near highway divider.',
  19.1800,
  72.8400,
  'Western Express Highway, Goregaon',
  'Thane',
  72,
  'URGENT',
  'REPORTED';

-- Rescue chain events
INSERT INTO rescue_chain_events (case_id, from_stage, to_stage, triggered_by, notes)
SELECT rc.id, NULL, 'REPORTED', rc.reporter_id, 'Initial report created'
FROM rescue_cases rc
ORDER BY rc.created_at
LIMIT 4;

INSERT INTO rescue_chain_events (case_id, from_stage, to_stage, triggered_by, notes)
SELECT rc.id, 'REPORTED', 'DISPATCHED', (SELECT id FROM users WHERE email = 'admin@resq.local'), 'Dispatch approved'
FROM rescue_cases rc
WHERE current_stage IN ('DISPATCHED','EN_ROUTE','REHABILITATED');

-- Vet assessments
INSERT INTO vet_assessments (case_id, vet_id, notes, treatment_checklist, recommended_action)
SELECT
  (SELECT id FROM rescue_cases WHERE severity = 'CRITICAL' LIMIT 1),
  (SELECT id FROM users WHERE email = 'ananya.vet@example.com'),
  'Stabilize spine, control external bleeding, transport with rigid support.',
  '{"wound_stabilized": false, "fluids": false, "transport_ready": false}'::jsonb,
  'clinic_admission';

