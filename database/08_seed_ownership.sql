-- =====================================================================
-- 08_seed_ownership.sql : vessels, companies and ownership records
--
-- All vessels and companies are INVENTED. The IMO numbers deliberately fail
-- the official IMO check-digit rule, so none can belong to a real ship.
-- =====================================================================
USE vcms;

INSERT INTO vessel (vessel_id, imo_number, mmsi, name, type_id, flag_country_id,
                    gross_tonnage, build_year, status) VALUES
(1,  '9900011', '463999001', 'MV Karakoram Pride',   3, 1,  18450.00, 2011, 'Active'),
(2,  '9900022', '463999002', 'FV Noor-e-Sahil',      1, 1,    310.00, 2008, 'Active'),
(3,  '9900033', '620999003', 'FV Blue Marlin Star',  1, 12,   465.00, 1998, 'Active'),
(4,  '9900044', '351999004', 'MT Gulf Horizon',      2, 6,  58200.00, 2003, 'Active'),
(5,  '9900055', '636999005', 'MT Desert Pearl',      2, 7,  61750.00, 2001, 'Active'),
(6,  '9900066', '463999006', 'MV Indus Carrier',     4, 1,  42300.00, 2015, 'Active'),
(7,  '9900077', '417999007', 'FV Golden Tuna',       1, 5,    520.00, 2005, 'Active'),
(8,  '9900088', '538999008', 'MV Silk Route',        5, 8,  35600.00, 2012, 'Active'),
(9,  '9900099', '419999009', 'RV Ocean Sentinel',    8, 4,   2900.00, 2017, 'Active'),
(10, '9900101', '463999010', 'FV Samandar Raja',     1, 1,    280.00, 2010, 'Active'),
(11, '9900112', '351999011', 'MV Coral Breeze',      6, 6,   7400.00, 1996, 'Active'),
(12, '9900123', '620999012', 'FV Red Snapper',       1, 12,   390.00, 1994, 'Active'),
(13, '9900134', '636999013', 'MT Falcon Crest',      2, 7,  54900.00, 2000, 'Active'),
(14, '9900145', '461999014', 'MV Monsoon Trader',    3, 2,  12800.00, 2014, 'Active'),
(15, '9900156', '470999015', 'MV Harbor Queen',      7, 3,   9800.00, 2018, 'Active'),
(16, '9900167', '463999016', 'Tug Keti Bandar',      9, 1,    450.00, 2013, 'Inactive');

-- parent_company_id forms the hierarchy:
--   Meridian Apex Holdings -> Blue Lagoon Trading  -> Crescent Tide Shipping
--                          -> Palm Shore Maritime  -> Sandbar Marine
--                          -> Northern Star Nominees
--   Al Bahr Group          -> Al Bahr Tankers
--   Indus Maritime Group   -> Indus Container Lines, Karachi Coastal Services
INSERT INTO company (company_id, name, registered_country_id, parent_company_id,
                     is_shell_suspected, incorporation_date) VALUES
(1,  'Meridian Apex Holdings',      14, NULL, FALSE, '1999-03-12'),
(2,  'Blue Lagoon Trading Ltd',     6,  1,    TRUE,  '2016-07-01'),
(3,  'Palm Shore Maritime Inc',     8,  1,    TRUE,  '2017-02-20'),
(4,  'Crescent Tide Shipping SA',   7,  2,    TRUE,  '2021-05-14'),
(5,  'Sandbar Marine Ltd',          7,  3,    TRUE,  '2022-01-09'),
(6,  'Northern Star Nominees',      12, 1,    TRUE,  '2023-08-30'),
(7,  'Indus Maritime Group',        1,  NULL, FALSE, '1988-06-05'),
(8,  'Indus Container Lines',       1,  7,    FALSE, '2004-11-17'),
(9,  'Karachi Coastal Services',    1,  7,    FALSE, '2009-04-02'),
(10, 'Al Bahr Group',               3,  NULL, FALSE, '1992-10-25'),
(11, 'Al Bahr Tankers LLC',         3,  10,   FALSE, '2006-03-18'),
(12, 'Makran Fisheries Cooperative',1,  NULL, FALSE, '1995-01-15'),
(13, 'Serendib Ocean Foods',        5,  NULL, FALSE, '2001-09-09'),
(14, 'Straits Bulk Partners',       11, NULL, FALSE, '2010-12-01'),
(15, 'Dhow Coast Logistics',        2,  NULL, FALSE, '2007-05-21'),
(16, 'Arabian Marine Institute',    4,  NULL, FALSE, '1985-08-14');

INSERT INTO ownership (vessel_id, company_id, role, start_date, end_date) VALUES
(1,  9,  'Registered Owner', '2011-06-01', NULL),
(1,  7,  'Operator',         '2011-06-01', NULL),
(2,  12, 'Registered Owner', '2008-04-10', NULL),
-- Blue Marlin Star changed hands three times: a classic way to hide history
(3,  13, 'Registered Owner', '1998-02-01', '2015-06-30'),
(3,  15, 'Registered Owner', '2015-07-01', '2022-03-31'),
(3,  6,  'Registered Owner', '2023-09-15', NULL),
(3,  1,  'Beneficial Owner', '2023-09-15', NULL),
(4,  11, 'Registered Owner', '2006-05-01', '2021-08-31'),
(4,  4,  'Registered Owner', '2021-09-01', NULL),
(4,  2,  'Operator',         '2021-09-01', NULL),
(5,  14, 'Registered Owner', '2001-11-20', '2012-12-31'),
(5,  11, 'Registered Owner', '2013-01-01', '2022-02-28'),
(5,  5,  'Registered Owner', '2022-03-01', NULL),
(5,  3,  'Operator',         '2022-03-01', NULL),
(6,  8,  'Registered Owner', '2015-03-10', NULL),
(6,  7,  'Beneficial Owner', '2015-03-10', NULL),
(7,  13, 'Registered Owner', '2005-07-07', NULL),
(8,  14, 'Registered Owner', '2012-10-01', NULL),
(9,  16, 'Registered Owner', '2017-01-20', NULL),
(10, 12, 'Registered Owner', '2010-09-01', NULL),
(11, 15, 'Registered Owner', '2008-01-01', '2020-10-31'),
(11, 2,  'Registered Owner', '2020-11-01', NULL),
(12, 6,  'Registered Owner', '2023-10-01', NULL),
(13, 10, 'Beneficial Owner', '2009-01-01', NULL),
(13, 11, 'Registered Owner', '2009-01-01', NULL),
(14, 15, 'Registered Owner', '2014-02-14', NULL),
(15, 10, 'Registered Owner', '2018-05-05', NULL),
(16, 9,  'Registered Owner', '2013-08-08', NULL);
