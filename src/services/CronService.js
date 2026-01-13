const cron = require('node-cron');
const Client = require('../models/Client');
const AIService = require('./AIService');
const WordPressService = require('./WordPressService');
const Blog = require('../models/Blog');

class CronService {
  start() {
    console.log('⏰ Iniciando cron jobs...');
    
    // Cada hora
    cron.schedule('0 * * * *', () => {
      this.checkScheduledClients();
    });

    // Limpieza diaria
    cron.schedule('0 3 * * *', () => {
      this.cleanupOldLogs();
    });
  }

  async checkScheduledClients() {
    console.log('⏰ Revisando clientes programados...');
    
    try {
      const db = require('../config/database');
      const now = new Date();
      const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      
      const hourlyClients = await db.query(`
        SELECT * FROM clients 
        WHERE status = 'active' 
        AND admin_config->>'frequency' = 'hourly_test'
      `);

      for (const client of hourlyClients.rows) {
        await this.generateForClient(client);
      }

      const dailyClients = await db.query(`
        SELECT * FROM clients 
        WHERE status = 'active' 
        AND admin_config->>'frequency' = 'daily'
        AND admin_config->>'schedule_time' = $1
      `, [currentTime]);

      for (const client of dailyClients.rows) {
        await this.generateForClient(client);
      }

    } catch (error) {
      console.error('   Error en cron job:', error);
    }
  }

  async generateForClient(client) {
    try {
      console.log(`📝 Generando para: ${client.site_name}`);

      const prompt = client.client_config.custom_prompt || 
        'Escribe un blog interesante sobre tecnología';

      const content = await AIService.generateContent(
        prompt,
        client.admin_config.api_provider || 'gemini',
        client.admin_config.tone || 'profesional'
      );

      const title = AIService.extractTitle(content);
      const wpPost = await WordPressService.publish(client, title, content);

      await Blog.create({
        client_id: client.client_id,
        title,
        excerpt: content.substring(0, 200) + '...',
        content_preview: content.substring(0, 500) + '...',
        prompt_used: prompt,
        wp_post_id: wpPost.id,
        wp_link: wpPost.link,
        status: wpPost.status,
        word_count: content.split(/\s+/).length,
        generation_time: 0,
        ai_provider: client.admin_config.api_provider || 'gemini',
        ai_model: 'gemini-pro',
        tokens_used: 0,
        scheduled_for: new Date()
      });

      await Client.incrementBlogCount(client.client_id, content.split(/\s+/).length);

      console.log(` Blog generado: ${title}`);

    } catch (error) {
      console.error(`   Error generando para ${client.site_name}:`, error.message);
    }
  }

  async cleanupOldLogs() {
    const db = require('../config/database');
    await db.query(`
      DELETE FROM logs 
      WHERE created_at < NOW() - INTERVAL '30 days'
    `);
    console.log('🧹 Logs antiguos limpiados');
  }
}

// 👉 AQUÍ está la clave:
function setupCron() {
  const cronService = new CronService();
  cronService.start();
}

module.exports = { setupCron };
