-- Adventure Rental Platform - SQL Schema
-- Run this file to initialize the database
-- For existing DB upgrades, use backend/config/migration_safe_updates.sql

CREATE DATABASE IF NOT EXISTS adventure_rental;
USE adventure_rental;

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('user', 'provider', 'admin') DEFAULT 'user',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Service types (admin-managed; slug stored on services.type)
CREATE TABLE IF NOT EXISTS service_types (
  id INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  label VARCHAR(120) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT IGNORE INTO service_types (slug, label, sort_order) VALUES
('bike', 'Bike', 10),
('scooty', 'Scooty', 20),
('rafting', 'Rafting', 30),
('camping', 'Camping', 40),
('combo', 'Combo', 50),
('yatra', 'Yatra / Pilgrimage', 55),
('hotel', 'Hotel / Stay', 60);

-- Display / shop names per provider or admin (service title must match one of these)
CREATE TABLE IF NOT EXISTS provider_shops (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(120) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_provider_shop_name (user_id, name)
);

-- Services table
CREATE TABLE IF NOT EXISTS services (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  type VARCHAR(64) NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  location VARCHAR(200) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  image VARCHAR(500),
  description TEXT,
  combo_items TEXT,
  provider_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (provider_id) REFERENCES users(id) ON DELETE CASCADE
);

-- For existing databases, run this once:
-- ALTER TABLE services ADD COLUMN phone VARCHAR(20) NOT NULL DEFAULT '';
-- ALTER TABLE services MODIFY COLUMN type ENUM('bike', 'scooty', 'camping', 'rafting', 'combo') NOT NULL;
-- ALTER TABLE services ADD COLUMN combo_items TEXT NULL;

-- Bookings table
CREATE TABLE IF NOT EXISTS bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_code VARCHAR(24) UNIQUE,
  user_id INT NOT NULL,
  service_id INT NOT NULL,
  date DATE NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  total DECIMAL(10, 2) NOT NULL,
  status ENUM('pending', 'confirmed', 'cancelled') DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_service_id ON bookings(service_id);

-- For existing databases, run this once:
-- ALTER TABLE bookings ADD COLUMN booking_code VARCHAR(24) UNIQUE;
-- CREATE INDEX idx_bookings_user_id ON bookings(user_id);
-- CREATE INDEX idx_bookings_service_id ON bookings(service_id);

-- Sample admin user (password: admin123)
INSERT IGNORE INTO users (name, email, password, role) VALUES
('Admin', 'admin@adventure.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin');
