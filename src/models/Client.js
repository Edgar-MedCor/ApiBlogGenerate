const db = require('../config/database');
const crypto = require('crypto');

class Client {
  static async create(siteUrl, siteName) {
    const clientId = crypto.randomBytes(16).toString('hex');
    const apiKey = crypto.randomBytes(32).toString('hex');
    
    const result = await db.query(`
      INSERT INTO clients (client_id, site_url, site_name, api_key)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [clientId, siteUrl, siteName, apiKey]);
    
    return result.rows[0];
  }

  static async findByApiKey(apiKey) {
    console.log('🔍 Buscando cliente con API Key:', apiKey.substring(0, 10) + '...');
    
    try {
      const result = await db.query(`
        SELECT 
          *,
          COALESCE(admin_config, '{}'::jsonb) as admin_config,
          COALESCE(client_config, '{}'::jsonb) as client_config,
          COALESCE(stats, '{}'::jsonb) as stats
        FROM clients 
        WHERE api_key = $1
      `, [apiKey]);
      
      console.log('📊 Resultado de findByApiKey:', {
        found: result.rows.length > 0,
        rowCount: result.rowCount,
        client_id: result.rows[0]?.client_id
      });
      
      return result.rows[0];
    } catch (error) {
      console.error('  Error en findByApiKey:', error);
      throw error;
    }
  }

  static async findById(clientId) {
    const result = await db.query(`
      SELECT * FROM clients 
      WHERE client_id = $1
    `, [clientId]);
    
    return result.rows[0];
  }
  
  static async findBySiteUrl(siteUrl) {
    const result = await db.query(`
      SELECT * FROM clients 
      WHERE site_url = $1
    `, [siteUrl]);
    
    return result.rows[0];
  }
  
  static async findAll() {
    const result = await db.query(`
      SELECT 
        client_id, 
        site_url, 
        site_name, 
        status, 
        plan,
        (stats->>'total_blogs')::int as total_blogs,
        last_generated, 
        created_at,
        admin_config->>'frequency' as frequency,
        admin_config->>'schedule_time' as schedule_time
      FROM clients
      ORDER BY created_at DESC
    `);
    
    return result.rows;
  }

  static async updateConfig(clientId, config) {
    const result = await db.query(`
      UPDATE clients 
      SET client_config = COALESCE(client_config, '{}'::jsonb) || $1::jsonb, 
          updated_at = NOW()
      WHERE client_id = $2
      RETURNING *
    `, [JSON.stringify(config), clientId]);
    
    return result.rows[0];
  }

  static async updateWPCredentials(clientId, wpUser, wpPassword) {
    const result = await db.query(`
      UPDATE clients 
      SET wp_username = $1, 
          wp_password = $2,
          client_config = COALESCE(client_config, '{}'::jsonb) || '{"wp_configured": true}'::jsonb,
          updated_at = NOW()
      WHERE client_id = $3
      RETURNING *
    `, [wpUser, wpPassword, clientId]);
    
    return result.rows[0];
  }

  static async setStatus(clientId, status) {
    const result = await db.query(`
      UPDATE clients 
      SET status = $1, updated_at = NOW()
      WHERE client_id = $2
      RETURNING *
    `, [status, clientId]);
    
    return result.rows[0];
  }

  static async incrementBlogCount(clientId, wordCount) {
    try {
      // Primero obtener estadísticas actuales
      const currentStats = await db.query(`
        SELECT stats FROM clients WHERE client_id = $1
      `, [clientId]);
      
      let stats = currentStats.rows[0]?.stats || {};
      
      // Si stats es string, convertirlo a objeto
      if (typeof stats === 'string') {
        stats = JSON.parse(stats);
      }
      
      // Actualizar estadísticas
      const result = await db.query(`
        UPDATE clients 
        SET 
          stats = $1::jsonb,
          last_generated = NOW(),
          updated_at = NOW()
        WHERE client_id = $2
        RETURNING *
      `, [
        JSON.stringify({
          total_blogs: (stats.total_blogs || 0) + 1,
          total_words: (stats.total_words || 0) + (wordCount || 0),
          monthly_blogs: (stats.monthly_blogs || 0) + 1,
          weekly_blogs: (stats.weekly_blogs || 0) + 1,
          today_blogs: (stats.today_blogs || 0) + 1,
          average_words: Math.round(((stats.total_words || 0) + (wordCount || 0)) / ((stats.total_blogs || 0) + 1))
        }),
        clientId
      ]);
      
      return result.rows[0];
    } catch (error) {
      console.error('Error en incrementBlogCount:', error);
      throw error;
    }
  }
}

module.exports = Client;