const cron = require('node-cron');
const Client = require('../models/Client');
const db = require('../config/database');
const AIService = require('./AIService');
const WordPressService = require('./WordPressService');

class SchedulerService {
  constructor() {
    this.jobs = new Map();
    console.log(' SchedulerService inicializado');
  }

  // Iniciar el scheduler
  start() {
    console.log(' Iniciando scheduler de blogs automáticos...');
    
    // Verificar cada minuto (para desarrollo)
    cron.schedule('* * * * *', () => {
      this.checkScheduledBlogs();
    });
    
    console.log(' Scheduler activado (verifica cada minuto)');
  }

  // Verificar blogs programados
  async checkScheduledBlogs() {
    try {
      console.log(' Verificando blogs programados...', new Date().toLocaleTimeString());
      
      // Obtener todos los clientes activos
      const clients = await this.getActiveClients();
      
      console.log(`${clients.length} clientes activos encontrados`);
      
      for (const client of clients) {
        await this.checkClientSchedule(client);
      }
      
    } catch (error) {
      console.error('   Error verificando blogs programados:', error);
    }
  }

  // Obtener clientes activos
  async getActiveClients() {
    try {
      const result = await db.query(`
        SELECT * FROM clients 
        WHERE status = 'active' 
        AND wp_username IS NOT NULL 
        AND wp_password IS NOT NULL
      `);
      
      return result.rows;
    } catch (error) {
      console.error('Error obteniendo clientes activos:', error);
      return [];
    }
  }

  // Verificar programación de un cliente
  async checkClientSchedule(client) {
    try {
      // Parsear configuración
      const adminConfig = typeof client.admin_config === 'string' 
        ? JSON.parse(client.admin_config) 
        : client.admin_config || {};
      
      const clientConfig = typeof client.client_config === 'string'
        ? JSON.parse(client.client_config)
        : client.client_config || {};
      
      const frequency = adminConfig.frequency || 'daily';
      const scheduleTime = adminConfig.schedule_time || '09:00';
      
      // Verificar si es hora de generar
      if (this.shouldGenerateNow(frequency, scheduleTime, client.last_generated)) {
        console.log(`Hora de generar blog para: ${client.site_name}`);
        await this.generateScheduledBlog(client, adminConfig, clientConfig);
      }
      
    } catch (error) {
      console.error(`Error verificando programación para ${client.site_name}:`, error);
    }
  }

  // Determinar si debe generarse ahora
// Determinar si debe generarse ahora
shouldGenerateNow(frequency, scheduleTime, lastGenerated) {
  const now = new Date();
  const currentHour = now.getHours();       // ← DECLARAR AQUÍ
  const currentMinute = now.getMinutes();   // ← DECLARAR AQUÍ
  const [scheduleHour, scheduleMinute] = scheduleTime.split(':').map(Number);
  
  // Crear fecha de programación para hoy
  const scheduledDate = new Date(now);
  scheduledDate.setHours(scheduleHour, scheduleMinute, 0, 0);
  
  // Si ya pasó la hora de hoy, usar mañana
  if (scheduledDate < now) {
    scheduledDate.setDate(scheduledDate.getDate() + 1);
  }
  
  // Verificar según frecuencia
  switch (frequency) {
    case 'hourly_test':
      // Para pruebas: cada hora
      if (!lastGenerated) return true;
      const lastGen = new Date(lastGenerated);
      return (now - lastGen) >= (60 * 60 * 1000); // 1 hora
      
    case 'daily':
      // Diario: verificar hora exacta
      return currentHour === scheduleHour && currentMinute === scheduleMinute;
      
    case 'weekly':
      // Semanal: lunes a la hora programada
      if (now.getDay() === 1) { // Lunes (0=domingo, 1=lunes)
        return currentHour === scheduleHour && currentMinute === scheduleMinute;
      }
      return false;
      
    default:
      return false;
  }
}

  // Generar blog programado
  async generateScheduledBlog(client, adminConfig, clientConfig) {
    try {
      console.log(`Generando blog automático para: ${client.site_name}`);
      
      // Obtener prompt
      const prompt = clientConfig.custom_prompt || 
                    'Escribe un blog interesante sobre temas actuales.';
      
      // Generar contenido
      let content, title;
      try {
        content = await AIService.generateContent(
          prompt,
          adminConfig.api_provider || 'gemini',
          adminConfig.tone || 'profesional'
        );
        title = AIService.extractTitle(content);
        console.log(` Contenido generado: ${title}`);
      } catch (aiError) {
        console.error('Error con IA, usando fallback:', aiError.message);
        title = `Blog automático ${new Date().toLocaleDateString('es-ES')}`;
        content = `# ${title}\n\nGenerado automáticamente para ${client.site_name}`;
      }
      
      // Publicar en WordPress
      let wpResult = null;
      try {
        wpResult = await WordPressService.createBlogPost(
          client,
          title,
          content,
          adminConfig.category || 1,
          adminConfig.tags || []
        );
        
        if (wpResult.success) {
          console.log(` Publicado en WordPress. ID: ${wpResult.post.id}`);
        } else {
          console.error(`   Error WordPress: ${wpResult.error}`);
        }
      } catch (wpError) {
        console.error(`   Error publicando: ${wpError.message}`);
        wpResult = { success: false, error: wpError.message };
      }
      
      // Guardar en base de datos
      const blogResult = await db.query(`
        INSERT INTO blogs (
          client_id, title, excerpt, content_preview, prompt_used,
          wp_post_id, wp_link, status, word_count, 
          ai_provider, ai_model, generated_at, scheduled_for
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
        RETURNING *
      `, [
        client.client_id,
        title,
        content.substring(0, 200) + '...',
        content.substring(0, 500) + '...',
        prompt,
        wpResult?.post?.id || null,
        wpResult?.post?.link || null,
        wpResult?.post?.status || 'draft',
        content.split(/\s+/).length,
        adminConfig.api_provider || 'gemini',
        'gemini-pro'
      ]);
      
      const blog = blogResult.rows[0];
      
      // Actualizar estadísticas
      await this.updateClientStats(client.client_id, blog.word_count);
      
      // Registrar en logs
      await db.query(
        'INSERT INTO logs (action, client_id, details) VALUES ($1, $2, $3)',
        ['auto_generation', client.client_id, { 
          blog_id: blog.id,
          wp_post_id: wpResult?.post?.id || null,
          title: title,
          wp_success: !!wpResult?.success
        }]
      );
      
      console.log(`🎉 Blog automático completado para ${client.site_name}`);
      
    } catch (error) {
      console.error(`   Error generando blog automático para ${client.site_name}:`, error);
      
      // Registrar error
      await db.query(
        'INSERT INTO logs (action, client_id, details) VALUES ($1, $2, $3)',
        ['auto_generation_error', client.client_id, { 
          error: error.message,
          timestamp: new Date().toISOString()
        }]
      );
    }
  }

  // Actualizar estadísticas del cliente
  async updateClientStats(clientId, wordCount) {
    try {
      await db.query(`
        UPDATE clients 
        SET 
          stats = jsonb_set(
            jsonb_set(
              jsonb_set(
                stats, 
                '{total_blogs}', 
                to_jsonb(COALESCE((stats->>'total_blogs')::int, 0) + 1)
              ),
              '{total_words}',
              to_jsonb(COALESCE((stats->>'total_words')::int, 0) + $2)
            ),
            '{last_generated}',
            to_jsonb(NOW())
          ),
          last_generated = NOW(),
          updated_at = NOW()
        WHERE client_id = $1
      `, [clientId, wordCount]);
    } catch (error) {
      console.error('Error actualizando estadísticas:', error);
    }
  }

  // Forzar generación inmediata (para pruebas)
  async forceGenerateForClient(clientId) {
    try {
      const client = await db.query(
        'SELECT * FROM clients WHERE client_id = $1',
        [clientId]
      );
      
      if (client.rows.length === 0) {
        throw new Error('Cliente no encontrado');
      }
      
      console.log(`Forzando generación para: ${client.rows[0].site_name}`);
      await this.generateScheduledBlog(
        client.rows[0],
        JSON.parse(client.rows[0].admin_config || '{}'),
        JSON.parse(client.rows[0].client_config || '{}')
      );
      
      return { success: true, message: 'Generación forzada completada' };
      
    } catch (error) {
      console.error('Error forzando generación:', error);
      return { success: false, error: error.message };
    }
  }
}

module.exports = new SchedulerService();