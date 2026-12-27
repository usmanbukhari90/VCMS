-- =====================================================================
-- VCMS - Vessel Compliance Monitoring System
-- 01_schema.sql : database and all CREATE TABLE statements
--
-- 15 entities from the ER diagram + 2 supporting tables
-- (app_user for login, system_setting for configurable thresholds).
-- All timestamps are stored in UTC.
-- =====================================================================

DROP DATABASE IF EXISTS vcms;
CREATE DATABASE vcms CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE vcms;

-- ---------------------------------------------------------------------
-- Reference entities
-- ---------------------------------------------------------------------
CREATE TABLE country (
    country_id  INT UNSIGNED AUTO_INCREMENT,
    name        VARCHAR(80) NOT NULL,
    iso_code    CHAR(2)     NOT NULL,
    CONSTRAINT pk_country      PRIMARY KEY (country_id),
    CONSTRAINT uq_country_name UNIQUE (name),
    CONSTRAINT uq_country_iso  UNIQUE (iso_code),
    CONSTRAINT ck_country_iso  CHECK (REGEXP_LIKE(iso_code, '^[A-Z]{2}$', 'c'))
) ENGINE = InnoDB;

CREATE TABLE vessel_type (
    type_id     INT UNSIGNED AUTO_INCREMENT,
    type_name   VARCHAR(50)  NOT NULL,
    description VARCHAR(255),
    CONSTRAINT pk_vessel_type      PRIMARY KEY (type_id),
    CONSTRAINT uq_vessel_type_name UNIQUE (type_name)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- Vessels, companies, ownership
-- ---------------------------------------------------------------------
CREATE TABLE vessel (
    vessel_id       INT UNSIGNED AUTO_INCREMENT,
    imo_number      CHAR(7)      NOT NULL,
    mmsi            CHAR(9)      NOT NULL,
    name            VARCHAR(100) NOT NULL,
    type_id         INT UNSIGNED NOT NULL,
    flag_country_id INT UNSIGNED NOT NULL,
    gross_tonnage   DECIMAL(10,2),
    build_year      SMALLINT UNSIGNED,
    status          ENUM('Active','Inactive','Detained','Decommissioned') NOT NULL DEFAULT 'Active',
    CONSTRAINT pk_vessel         PRIMARY KEY (vessel_id),
    CONSTRAINT uq_vessel_imo     UNIQUE (imo_number),
    CONSTRAINT uq_vessel_mmsi    UNIQUE (mmsi),
    CONSTRAINT fk_vessel_type    FOREIGN KEY (type_id)         REFERENCES vessel_type (type_id),
    CONSTRAINT fk_vessel_flag    FOREIGN KEY (flag_country_id) REFERENCES country (country_id),
    CONSTRAINT ck_vessel_imo     CHECK (REGEXP_LIKE(imo_number, '^[0-9]{7}$')),
    CONSTRAINT ck_vessel_mmsi    CHECK (REGEXP_LIKE(mmsi, '^[0-9]{9}$')),
    CONSTRAINT ck_vessel_tonnage CHECK (gross_tonnage > 0),
    CONSTRAINT ck_vessel_year    CHECK (build_year BETWEEN 1900 AND 2100)
) ENGINE = InnoDB;

CREATE TABLE company (
    company_id            INT UNSIGNED AUTO_INCREMENT,
    name                  VARCHAR(120) NOT NULL,
    registered_country_id INT UNSIGNED NOT NULL,
    parent_company_id     INT UNSIGNED NULL,          -- recursive 1:N, NULL = top-level owner
    is_shell_suspected    BOOLEAN      NOT NULL DEFAULT FALSE,
    incorporation_date    DATE,
    CONSTRAINT pk_company         PRIMARY KEY (company_id),
    CONSTRAINT uq_company_name    UNIQUE (name, registered_country_id),
    CONSTRAINT fk_company_country FOREIGN KEY (registered_country_id) REFERENCES country (country_id),
    CONSTRAINT fk_company_parent  FOREIGN KEY (parent_company_id)     REFERENCES company (company_id)
) ENGINE = InnoDB;

CREATE TABLE ownership (
    ownership_id INT UNSIGNED AUTO_INCREMENT,
    vessel_id    INT UNSIGNED NOT NULL,
    company_id   INT UNSIGNED NOT NULL,
    role         ENUM('Registered Owner','Beneficial Owner','Operator') NOT NULL,
    start_date   DATE NOT NULL,
    end_date     DATE NULL,                           -- NULL = current
    CONSTRAINT pk_ownership         PRIMARY KEY (ownership_id),
    CONSTRAINT uq_ownership_start   UNIQUE (vessel_id, role, start_date),
    CONSTRAINT fk_ownership_vessel  FOREIGN KEY (vessel_id)  REFERENCES vessel (vessel_id),
    CONSTRAINT fk_ownership_company FOREIGN KEY (company_id) REFERENCES company (company_id),
    CONSTRAINT ck_ownership_dates   CHECK (end_date IS NULL OR end_date >= start_date)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- Positions, zones, ports
-- ---------------------------------------------------------------------
CREATE TABLE position_ping (
    ping_id     BIGINT UNSIGNED AUTO_INCREMENT,
    vessel_id   INT UNSIGNED NOT NULL,
    ping_time   DATETIME     NOT NULL,
    latitude    DECIMAL(8,5) NOT NULL,
    longitude   DECIMAL(8,5) NOT NULL,
    speed_knots DECIMAL(5,2),
    heading     DECIMAL(5,2),
    CONSTRAINT pk_ping         PRIMARY KEY (ping_id),
    CONSTRAINT uq_ping_vessel  UNIQUE (vessel_id, ping_time),
    CONSTRAINT fk_ping_vessel  FOREIGN KEY (vessel_id) REFERENCES vessel (vessel_id),
    CONSTRAINT ck_ping_lat     CHECK (latitude  BETWEEN -90  AND 90),
    CONSTRAINT ck_ping_lon     CHECK (longitude BETWEEN -180 AND 180),
    CONSTRAINT ck_ping_speed   CHECK (speed_knots BETWEEN 0 AND 80),
    CONSTRAINT ck_ping_heading CHECK (heading >= 0 AND heading < 360)
) ENGINE = InnoDB;

CREATE TABLE protected_zone (
    zone_id           INT UNSIGNED AUTO_INCREMENT,
    name              VARCHAR(120) NOT NULL,
    zone_type         ENUM('Marine Reserve','Exclusion Zone','Fishing Restricted','Military Zone') NOT NULL,
    min_lat           DECIMAL(8,5) NOT NULL,
    max_lat           DECIMAL(8,5) NOT NULL,
    min_lon           DECIMAL(8,5) NOT NULL,
    max_lon           DECIMAL(8,5) NOT NULL,
    max_silence_hours DECIMAL(5,2) NOT NULL DEFAULT 2,  -- stricter gap threshold inside the zone
    CONSTRAINT pk_zone         PRIMARY KEY (zone_id),
    CONSTRAINT uq_zone_name    UNIQUE (name),
    CONSTRAINT ck_zone_lat     CHECK (min_lat >= -90  AND max_lat <= 90  AND min_lat < max_lat),
    CONSTRAINT ck_zone_lon     CHECK (min_lon >= -180 AND max_lon <= 180 AND min_lon < max_lon),
    CONSTRAINT ck_zone_silence CHECK (max_silence_hours > 0)
) ENGINE = InnoDB;

CREATE TABLE port (
    port_id    INT UNSIGNED AUTO_INCREMENT,
    name       VARCHAR(100) NOT NULL,
    country_id INT UNSIGNED NOT NULL,
    latitude   DECIMAL(8,5) NOT NULL,
    longitude  DECIMAL(8,5) NOT NULL,
    CONSTRAINT pk_port         PRIMARY KEY (port_id),
    CONSTRAINT uq_port_name    UNIQUE (name, country_id),
    CONSTRAINT fk_port_country FOREIGN KEY (country_id) REFERENCES country (country_id),
    CONSTRAINT ck_port_lat     CHECK (latitude  BETWEEN -90  AND 90),
    CONSTRAINT ck_port_lon     CHECK (longitude BETWEEN -180 AND 180)
) ENGINE = InnoDB;

CREATE TABLE port_visit (
    visit_id       INT UNSIGNED AUTO_INCREMENT,
    vessel_id      INT UNSIGNED NOT NULL,
    port_id        INT UNSIGNED NOT NULL,
    arrival_time   DATETIME NOT NULL,
    departure_time DATETIME NULL,                     -- NULL = still in port
    CONSTRAINT pk_visit        PRIMARY KEY (visit_id),
    CONSTRAINT uq_visit        UNIQUE (vessel_id, arrival_time),
    CONSTRAINT fk_visit_vessel FOREIGN KEY (vessel_id) REFERENCES vessel (vessel_id),
    CONSTRAINT fk_visit_port   FOREIGN KEY (port_id)   REFERENCES port (port_id),
    CONSTRAINT ck_visit_times  CHECK (departure_time IS NULL OR departure_time > arrival_time)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- Detected behaviour
-- ---------------------------------------------------------------------
CREATE TABLE signal_gap (
    gap_id         INT UNSIGNED AUTO_INCREMENT,
    vessel_id      INT UNSIGNED    NOT NULL,
    last_ping_id   BIGINT UNSIGNED NOT NULL,
    next_ping_id   BIGINT UNSIGNED NULL,              -- NULL while the vessel is still silent
    gap_start      DATETIME NOT NULL,
    gap_end        DATETIME NULL,
    duration_hours DECIMAL(8,2) GENERATED ALWAYS AS
                   (TIMESTAMPDIFF(MINUTE, gap_start, gap_end) / 60) STORED,
    zone_id        INT UNSIGNED NULL,
    CONSTRAINT pk_gap           PRIMARY KEY (gap_id),
    CONSTRAINT uq_gap_last_ping UNIQUE (last_ping_id),
    CONSTRAINT uq_gap_next_ping UNIQUE (next_ping_id),
    CONSTRAINT uq_gap_vessel    UNIQUE (gap_id, vessel_id),   -- target of the composite FK in alert
    CONSTRAINT fk_gap_vessel    FOREIGN KEY (vessel_id)    REFERENCES vessel (vessel_id),
    CONSTRAINT fk_gap_last_ping FOREIGN KEY (last_ping_id) REFERENCES position_ping (ping_id),
    CONSTRAINT fk_gap_next_ping FOREIGN KEY (next_ping_id) REFERENCES position_ping (ping_id),
    CONSTRAINT fk_gap_zone      FOREIGN KEY (zone_id)      REFERENCES protected_zone (zone_id),
    CONSTRAINT ck_gap_times     CHECK (gap_end IS NULL OR gap_end > gap_start)
) ENGINE = InnoDB;

CREATE TABLE encounter (
    encounter_id    INT UNSIGNED AUTO_INCREMENT,
    vessel_a_id     INT UNSIGNED NOT NULL,
    vessel_b_id     INT UNSIGNED NOT NULL,
    start_time      DATETIME     NOT NULL,
    end_time        DATETIME     NOT NULL,
    latitude        DECIMAL(8,5) NOT NULL,
    longitude       DECIMAL(8,5) NOT NULL,
    signal_off_flag BOOLEAN      NOT NULL DEFAULT FALSE,
    CONSTRAINT pk_encounter       PRIMARY KEY (encounter_id),
    CONSTRAINT uq_encounter       UNIQUE (vessel_a_id, vessel_b_id, start_time),
    CONSTRAINT fk_encounter_a     FOREIGN KEY (vessel_a_id) REFERENCES vessel (vessel_id),
    CONSTRAINT fk_encounter_b     FOREIGN KEY (vessel_b_id) REFERENCES vessel (vessel_id),
    CONSTRAINT ck_encounter_order CHECK (vessel_a_id < vessel_b_id),   -- one row per pair
    CONSTRAINT ck_encounter_times CHECK (end_time > start_time),
    CONSTRAINT ck_encounter_lat   CHECK (latitude  BETWEEN -90  AND 90),
    CONSTRAINT ck_encounter_lon   CHECK (longitude BETWEEN -180 AND 180)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- Enforcement
-- ---------------------------------------------------------------------
CREATE TABLE authority (
    authority_id INT UNSIGNED AUTO_INCREMENT,
    name         VARCHAR(120) NOT NULL,
    country_id   INT UNSIGNED NOT NULL,
    CONSTRAINT pk_authority         PRIMARY KEY (authority_id),
    CONSTRAINT uq_authority_name    UNIQUE (name, country_id),
    CONSTRAINT fk_authority_country FOREIGN KEY (country_id) REFERENCES country (country_id)
) ENGINE = InnoDB;

CREATE TABLE inspection (
    inspection_id   INT UNSIGNED AUTO_INCREMENT,
    vessel_id       INT UNSIGNED NOT NULL,
    authority_id    INT UNSIGNED NOT NULL,
    port_id         INT UNSIGNED NULL,                -- NULL = inspected at sea
    inspection_date DATE NOT NULL,
    outcome         ENUM('Passed','Minor Deficiencies','Failed','Detained') NOT NULL,
    notes           TEXT,
    CONSTRAINT pk_inspection           PRIMARY KEY (inspection_id),
    CONSTRAINT uq_inspection           UNIQUE (vessel_id, authority_id, inspection_date),
    CONSTRAINT fk_inspection_vessel    FOREIGN KEY (vessel_id)    REFERENCES vessel (vessel_id),
    CONSTRAINT fk_inspection_authority FOREIGN KEY (authority_id) REFERENCES authority (authority_id),
    CONSTRAINT fk_inspection_port      FOREIGN KEY (port_id)      REFERENCES port (port_id)
) ENGINE = InnoDB;

CREATE TABLE risk_score (
    score_id             INT UNSIGNED AUTO_INCREMENT,
    vessel_id            INT UNSIGNED NOT NULL,
    computed_at          DATETIME     NOT NULL,
    gap_component        DECIMAL(5,2) NOT NULL DEFAULT 0,   -- silence + zone violations, max 40
    encounter_component  DECIMAL(5,2) NOT NULL DEFAULT 0,   -- max 25
    inspection_component DECIMAL(5,2) NOT NULL DEFAULT 0,   -- max 20
    ownership_component  DECIMAL(5,2) NOT NULL DEFAULT 0,   -- max 15
    score                DECIMAL(5,2) GENERATED ALWAYS AS
        (gap_component + encounter_component + inspection_component + ownership_component) STORED,
    CONSTRAINT pk_risk         PRIMARY KEY (score_id),
    CONSTRAINT uq_risk_vessel  UNIQUE (vessel_id, computed_at),
    CONSTRAINT fk_risk_vessel  FOREIGN KEY (vessel_id) REFERENCES vessel (vessel_id),
    CONSTRAINT ck_risk_gap     CHECK (gap_component        BETWEEN 0 AND 40),
    CONSTRAINT ck_risk_enc     CHECK (encounter_component  BETWEEN 0 AND 25),
    CONSTRAINT ck_risk_insp    CHECK (inspection_component BETWEEN 0 AND 20),
    CONSTRAINT ck_risk_own     CHECK (ownership_component  BETWEEN 0 AND 15)
) ENGINE = InnoDB;

CREATE TABLE alert (
    alert_id     INT UNSIGNED AUTO_INCREMENT,
    vessel_id    INT UNSIGNED NOT NULL,
    gap_id       INT UNSIGNED NULL,
    encounter_id INT UNSIGNED NULL,
    alert_type   ENUM('Signal Gap','Zone Gap','Encounter','Dark Encounter',
                      'Failed Inspection','High Risk') NOT NULL,
    severity     ENUM('Low','Medium','High','Critical') NOT NULL,
    created_at   DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
    status       ENUM('Open','Under Review','Resolved') NOT NULL DEFAULT 'Open',
    CONSTRAINT pk_alert           PRIMARY KEY (alert_id),
    CONSTRAINT uq_alert_gap       UNIQUE (gap_id, vessel_id),
    CONSTRAINT uq_alert_encounter UNIQUE (encounter_id, vessel_id),
    CONSTRAINT fk_alert_vessel    FOREIGN KEY (vessel_id) REFERENCES vessel (vessel_id),
    -- composite FK: an alert can only point at a gap of the SAME vessel
    CONSTRAINT fk_alert_gap       FOREIGN KEY (gap_id, vessel_id)
                                  REFERENCES signal_gap (gap_id, vessel_id) ON DELETE CASCADE,
    CONSTRAINT fk_alert_encounter FOREIGN KEY (encounter_id) REFERENCES encounter (encounter_id),
    CONSTRAINT ck_alert_source    CHECK (gap_id IS NULL OR encounter_id IS NULL)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- Supporting tables (not domain entities)
-- ---------------------------------------------------------------------
CREATE TABLE app_user (
    user_id       INT UNSIGNED AUTO_INCREMENT,
    username      VARCHAR(40)  NOT NULL,
    full_name     VARCHAR(100) NOT NULL,
    password_hash CHAR(60)     NOT NULL,              -- bcrypt hash, never plain text
    role          ENUM('Admin','Analyst','Inspector','Viewer') NOT NULL DEFAULT 'Viewer',
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
    last_login    DATETIME     NULL,
    CONSTRAINT pk_user          PRIMARY KEY (user_id),
    CONSTRAINT uq_user_username UNIQUE (username)
) ENGINE = InnoDB;

CREATE TABLE system_setting (
    setting_key   VARCHAR(40)   NOT NULL,
    setting_value DECIMAL(10,2) NOT NULL,
    description   VARCHAR(255)  NOT NULL,
    CONSTRAINT pk_setting          PRIMARY KEY (setting_key),
    CONSTRAINT ck_setting_positive CHECK (setting_value >= 0)
) ENGINE = InnoDB;
