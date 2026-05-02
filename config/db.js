const mysql = require('mysql2');
require('dotenv').config();

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'admin123',
  database: process.env.DB_NAME || 'adventure_rental',
};

const db = mysql.createConnection({
  host: dbConfig.host,
  port: dbConfig.port,
  user: dbConfig.user,
  password: dbConfig.password,
  database: dbConfig.database,
});

db.connect((err) => {
  if (err) {
    console.error('Database connection failed:', err.message);
    console.error(
      `DB config in use -> host: ${dbConfig.host}, user: ${dbConfig.user}, database: ${dbConfig.database}`
    );
    if (
      err.code === 'ER_NOT_SUPPORTED_AUTH_MODE' ||
      err.message.includes('authentication protocol')
    ) {
      console.error(
        'Tip: This usually means the DB auth plugin is unsupported by the old client. ' +
        'Using mysql2 should fix most cases. If it persists, update DB user auth plugin.'
      );
    }
    process.exit(1);
  }
  console.log(
    `✅ MySQL connected successfully -> host: ${dbConfig.host}, user: ${dbConfig.user}, database: ${dbConfig.database}`
  );
});

module.exports = db;
