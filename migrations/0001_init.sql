CREATE TABLE IF NOT EXISTS likes (
  obra_id TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS guestbook (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  ubicacion TEXT NOT NULL DEFAULT '',
  mensaje TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO guestbook (id, nombre, ubicacion, mensaje, created_at)
VALUES (
  1,
  'Tu familia',
  'Martos',
  '¡Bienvenida a tu rincón en internet, Pepi! Aquí lucen todas tus manualidades, poemas y creaciones para que todo el mundo disfrute de tu arte y tu ilusión.',
  '2027-01-01T12:00:00Z'
);
