-- Rakshak database schema (MySQL 8+). Idempotent: safe to run repeatedly.

CREATE TABLE IF NOT EXISTS users (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(100)  NOT NULL,
  email           VARCHAR(190)  NOT NULL,
  password_hash   VARCHAR(100)  NOT NULL,
  role            ENUM('citizen','admin') NOT NULL DEFAULT 'citizen',
  phone           VARCHAR(20)   NULL,
  city            VARCHAR(100)  NULL,
  is_active       TINYINT(1)    NOT NULL DEFAULT 1,
  is_demo         TINYINT(1)    NOT NULL DEFAULT 0,
  reset_token_hash VARCHAR(64)  NULL,
  reset_expires_at DATETIME     NULL,
  last_login_at   DATETIME      NULL,
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS incidents (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED NULL,
  title         VARCHAR(140) NOT NULL,
  category      ENUM('flooding','waterlogging','landslide','pothole','road_damage','fallen_tree','traffic_obstruction','other') NOT NULL,
  description   TEXT NOT NULL,
  severity      ENUM('low','moderate','high','critical') NOT NULL,
  status        ENUM('pending','verified','in_progress','resolved','rejected') NOT NULL DEFAULT 'pending',
  latitude      DECIMAL(10,7) NOT NULL,
  longitude     DECIMAL(10,7) NOT NULL,
  address       VARCHAR(255) NULL,
  occurred_at   DATETIME NOT NULL,
  is_demo       TINYINT(1) NOT NULL DEFAULT 0,
  verified_by   INT UNSIGNED NULL,
  verified_at   DATETIME NULL,
  resolved_at   DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_incidents_status (status),
  KEY idx_incidents_category (category),
  KEY idx_incidents_severity (severity),
  KEY idx_incidents_geo (latitude, longitude),
  KEY idx_incidents_created (created_at),
  KEY idx_incidents_user (user_id),
  CONSTRAINT fk_incidents_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_incidents_verifier FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS incident_images (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  incident_id   INT UNSIGNED NOT NULL,
  file_path     VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NULL,
  mime_type     VARCHAR(60)  NOT NULL,
  size_bytes    INT UNSIGNED NOT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_images_incident (incident_id),
  CONSTRAINT fk_images_incident FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS incident_updates (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  incident_id   INT UNSIGNED NOT NULL,
  user_id       INT UNSIGNED NULL,
  old_status    VARCHAR(20) NULL,
  new_status    VARCHAR(20) NOT NULL,
  note          VARCHAR(500) NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_updates_incident (incident_id, created_at),
  CONSTRAINT fk_updates_incident FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  CONSTRAINT fk_updates_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS saved_locations (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  label       VARCHAR(60)  NOT NULL,
  address     VARCHAR(255) NULL,
  latitude    DECIMAL(10,7) NOT NULL,
  longitude   DECIMAL(10,7) NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_saved_user (user_id),
  CONSTRAINT fk_saved_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED NOT NULL,
  type         ENUM('status_change','nearby_critical','newly_verified','route_warning','new_report','system') NOT NULL,
  title        VARCHAR(140) NOT NULL,
  message      VARCHAR(500) NOT NULL,
  incident_id  INT UNSIGNED NULL,
  is_read      TINYINT(1) NOT NULL DEFAULT 0,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notif_user (user_id, is_read, created_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_incident FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS weather_records (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  latitude         DECIMAL(8,4) NOT NULL,
  longitude        DECIMAL(8,4) NOT NULL,
  temperature_c    DECIMAL(5,2) NULL,
  precipitation_mm DECIMAL(7,2) NULL,
  rain_past_24h_mm DECIMAL(7,2) NULL,
  rain_next_24h_mm DECIMAL(7,2) NULL,
  wind_speed_kmh   DECIMAL(6,2) NULL,
  humidity_pct     DECIMAL(5,2) NULL,
  weather_code     SMALLINT NULL,
  provider         VARCHAR(40) NOT NULL DEFAULT 'open-meteo',
  fetched_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_weather_geo_time (latitude, longitude, fetched_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS route_search_history (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id        INT UNSIGNED NOT NULL,
  origin_label   VARCHAR(255) NOT NULL,
  origin_lat     DECIMAL(10,7) NOT NULL,
  origin_lng     DECIMAL(10,7) NOT NULL,
  dest_label     VARCHAR(255) NOT NULL,
  dest_lat       DECIMAL(10,7) NOT NULL,
  dest_lng       DECIMAL(10,7) NOT NULL,
  distance_m     INT UNSIGNED NULL,
  duration_s     INT UNSIGNED NULL,
  risk_score     TINYINT UNSIGNED NULL,
  hazard_count   SMALLINT UNSIGNED NULL,
  route_count    TINYINT UNSIGNED NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_routes_user (user_id, created_at),
  CONSTRAINT fk_routes_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
