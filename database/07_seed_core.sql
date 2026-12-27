-- =====================================================================
-- 07_seed_core.sql : settings, demo users, countries, vessel types
-- =====================================================================
USE vcms;

INSERT INTO system_setting (setting_key, setting_value, description) VALUES
('gap_threshold_hours',      6,   'Hours without a ping before a signal gap is recorded (outside zones)'),
('critical_gap_hours',       12,  'A gap this long or longer is graded one severity level higher'),
('encounter_distance_km',    0.5, 'Maximum distance between two vessels in an encounter (km)'),
('encounter_min_minutes',    120, 'Minimum time two vessels must stay together (minutes)'),
('encounter_match_minutes',  15,  'Pings of two vessels are compared if this close in time (minutes)'),
('encounter_merge_minutes',  90,  'Breaks up to this long stay part of the same encounter (minutes)'),
('port_radius_km',           5,   'Meetings within this distance of a port are ignored (km)'),
('near_zone_km',             50,  'Default distance for the "went dark near a zone" report (km)'),
('medium_risk_score',        25,  'Scores from this value are Medium risk'),
('high_risk_score',          50,  'Scores from this value are High risk and raise an alert'),
('risk_window_days',         90,  'Days of gaps, zone violations and encounters used in the score'),
('inspection_window_days',   730, 'Days of inspection history used in the score');

-- Demo accounts. Password for all of them: Vcms@2026 (stored as a bcrypt hash)
SET @pw = '$2b$10$1WVnw7PtTNM0wuZffE90f.Zk2qcVr.FCZxDSBfhKU/zgHyIjbz8na';
INSERT INTO app_user (username, full_name, password_hash, role, is_active) VALUES
('admin',      'System Administrator', @pw, 'Admin',     TRUE),
('analyst',    'Demo Analyst',         @pw, 'Analyst',   TRUE),
('inspector',  'Demo Inspector',       @pw, 'Inspector', TRUE),
('viewer',     'Demo Viewer',          @pw, 'Viewer',    TRUE),
('analyst2',   'Night Shift Analyst',  @pw, 'Analyst',   TRUE),
('analyst3',   'Zone Watch Analyst',   @pw, 'Analyst',   TRUE),
('inspector2', 'Harbour Inspector',    @pw, 'Inspector', TRUE),
('inspector3', 'Boarding Inspector',   @pw, 'Inspector', TRUE),
('viewer2',    'Conservation Partner', @pw, 'Viewer',    TRUE),
('former',     'Former Employee',      @pw, 'Viewer',    FALSE);

INSERT INTO country (country_id, name, iso_code) VALUES
(1,  'Pakistan',             'PK'), (2,  'Oman',             'OM'),
(3,  'United Arab Emirates', 'AE'), (4,  'India',            'IN'),
(5,  'Sri Lanka',            'LK'), (6,  'Panama',           'PA'),
(7,  'Liberia',              'LR'), (8,  'Marshall Islands', 'MH'),
(9,  'Maldives',             'MV'), (10, 'Kenya',            'KE'),
(11, 'Singapore',            'SG'), (12, 'Comoros',          'KM'),
(13, 'Qatar',                'QA'), (14, 'Malta',            'MT');

INSERT INTO vessel_type (type_id, type_name, description) VALUES
(1,  'Fishing Vessel',     'Commercial fishing boats and trawlers'),
(2,  'Oil Tanker',         'Carries crude oil or refined products'),
(3,  'Cargo Ship',         'General cargo carrier'),
(4,  'Container Ship',     'Carries standard shipping containers'),
(5,  'Bulk Carrier',       'Carries unpackaged dry cargo such as grain, coal and ore'),
(6,  'Refrigerated Cargo', 'Reefer that carries frozen goods, often fish received at sea'),
(7,  'Passenger Ship',     'Ferries and cruise ships'),
(8,  'Research Vessel',    'Ocean survey and scientific work'),
(9,  'Tug',                'Tows or pushes other vessels'),
(10, 'Chemical Tanker',    'Carries liquid chemicals in bulk'),
(11, 'LNG Carrier',        'Carries liquefied natural gas');
