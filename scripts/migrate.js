const fs = require('fs');
const path = require('path');
const db = require('../src/config/database');

async function runMigrations() {
  try {
    console.log('🔄 Ejecutando migraciones...');
    
    const sqlPath = path.join(__dirname, '../migrations/001_init.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    
    const statements = sql.split(';').filter(stmt => stmt.trim());
    
    for (const stmt of statements) {
      if (stmt.trim()) {
        await db.query(stmt);
        console.log(`Ejecutado: ${stmt.substring(0, 50)}...`);
      }
    }
    
    console.log(' Migraciones completadas');
  } catch (error) {
    console.error('Error en migraciones:', error.message);
    process.exit(1);
  }
}

runMigrations();