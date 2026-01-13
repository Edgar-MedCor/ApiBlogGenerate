const db = require('../config/database');

class Blog {
  static async create(blogData) {
    const {
      client_id,
      title,
      excerpt,
      content_preview,
      prompt_used,
      wp_post_id,
      wp_link,
      status,
      word_count,
      generation_time,
      ai_provider,
      ai_model,
      tokens_used,
      scheduled_for
    } = blogData;
    
    const result = await db.query(`
      INSERT INTO blogs (
        client_id, title, excerpt, content_preview, prompt_used,
        wp_post_id, wp_link, status, word_count, generation_time,
        ai_provider, ai_model, tokens_used, scheduled_for
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *
    `, [
      client_id, title, excerpt, content_preview, prompt_used,
      wp_post_id, wp_link, status, word_count, generation_time,
      ai_provider, ai_model, tokens_used, scheduled_for
    ]);
    
    return result.rows[0];
  }

  static async findByClient(clientId, limit = 10) {
    const result = await db.query(`
      SELECT 
        id, title, excerpt, wp_link, status, word_count,
        generated_at, published_at
      FROM blogs 
      WHERE client_id = $1
      ORDER BY generated_at DESC
      LIMIT $2
    `, [clientId, limit]);
    
    return result.rows;
  }

  static async countByClient(clientId) {
    const result = await db.query(`
      SELECT COUNT(*) as total
      FROM blogs 
      WHERE client_id = $1
    `, [clientId]);
    
    return parseInt(result.rows[0].total);
  }
}

module.exports = Blog;