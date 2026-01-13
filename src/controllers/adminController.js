const jwt = require('jsonwebtoken');
const Client = require('../models/Client');
const Blog = require('../models/Blog');
const db = require('../config/database');

// IMPORTAR LOS SERVICIOS FALTANTES
const AIService = require('../services/AIService');
const WordPressService = require('../services/WordPressService');

class AdminController {
  // Login admin
  async login(req, res) {
    const { username, password } = req.body;
    
    console.log('Login attempt:', { username, password: password ? '***' : 'empty' });
    
    if (username === 'admin' && password === (process.env.ADMIN_PASSWORD || 'admin123')) {
      const token = jwt.sign(
        { username, role: 'admin' },
        process.env.JWT_SECRET || 'secret_key',
        { expiresIn: '24h' }
      );
      
      console.log('Login successful for user:', username);
      
      return res.json({ 
        success: true, 
        message: 'Login exitoso',
        token 
      });
    }
    
    console.log('Login failed for user:', username);
    res.status(401).json({ 
      success: false, 
      error: 'Credenciales inválidas' 
    });
  }

  // Verificar token
  async verifyToken(req, res) {
    res.json({ 
      success: true, 
      user: req.user,
      message: 'Token válido'
    });
  }

  // Obtener estadísticas
  async getStats(req, res) {
    try {
      console.log('Getting admin stats...');
      
      // Obtener conteo de clientes
      const clientsResult = await db.query(
        'SELECT COUNT(*) as total, COUNT(CASE WHEN status = \'active\' THEN 1 END) as active FROM clients'
      );
      
      // Obtener conteo de blogs
      const blogsResult = await db.query('SELECT COUNT(*) as total FROM blogs');
      
      // Obtener blogs de hoy
      const todayBlogsResult = await db.query(
        'SELECT COUNT(*) as today FROM blogs WHERE DATE(generated_at) = CURRENT_DATE'
      );
      
      const stats = {
        total_clients: parseInt(clientsResult.rows[0]?.total || 0),
        active_clients: parseInt(clientsResult.rows[0]?.active || 0),
        total_blogs: parseInt(blogsResult.rows[0]?.total || 0),
        today_blogs: parseInt(todayBlogsResult.rows[0]?.today || 0)
      };
      
      console.log('Stats calculated:', stats);
      
      res.json({ success: true, data: stats });
    } catch (error) {
      console.error('Error getting stats:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Error al obtener estadísticas' 
      });
    }
  }

  // Obtener todos los clientes
  async getClients(req, res) {
    try {
      console.log('Getting all clients...');
      const clients = await Client.findAll();
      
      console.log(`Found ${clients.length} clients`);
      
      res.json({ 
        success: true, 
        data: clients 
      });
    } catch (error) {
      console.error('Error getting clients:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message 
      });
    }
  }

  // Obtener un cliente específico
  async getClientById(req, res) {
    try {
      const { clientId } = req.params;
      console.log('Getting client by ID:', clientId);
      
      const client = await Client.findById(clientId);
      
      if (!client) {
        return res.status(404).json({
          success: false,
          error: 'Cliente no encontrado'
        });
      }
      
      // Parsear JSON fields
      try {
        if (client.admin_config && typeof client.admin_config === 'string') {
          client.admin_config = JSON.parse(client.admin_config);
        }
        if (client.stats && typeof client.stats === 'string') {
          client.stats = JSON.parse(client.stats);
        }
        if (client.client_config && typeof client.client_config === 'string') {
          client.client_config = JSON.parse(client.client_config);
        }
      } catch (e) {
        console.log('Error parsing JSON fields:', e);
      }
      
      // Extraer campos específicos para facilitar el acceso
      const responseData = {
        ...client,
        frequency: client.admin_config?.frequency || 'daily',
        schedule_time: client.admin_config?.schedule_time || '09:00',
        tone: client.admin_config?.tone || 'profesional',
        post_status: client.admin_config?.post_status || 'draft',
        category: client.admin_config?.category || 1,
        tags: client.admin_config?.tags || ['ai', 'automatico'],
        total_blogs: client.stats?.total_blogs || 0
      };
      
      res.json({
        success: true,
        data: responseData
      });
    } catch (error) {
      console.error('Error getting client by ID:', error);
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  }

  // Agregar cliente manualmente
  async addClient(req, res) {
    try {
      const { site_name, site_url, frequency = 'daily', schedule_time = '09:00' } = req.body;
      
      console.log('Adding new client:', { site_name, site_url, frequency, schedule_time });
      
      if (!site_name || !site_url) {
        return res.status(400).json({ 
          success: false, 
          error: 'Nombre y URL del sitio son requeridos' 
        });
      }
      
      const client = await Client.create(site_url, site_name);
      
      // Actualizar configuración del admin
      if (frequency || schedule_time) {
        const adminConfig = {};
        if (frequency) adminConfig.frequency = frequency;
        if (schedule_time) adminConfig.schedule_time = schedule_time;
        
        await db.query(
          'UPDATE clients SET admin_config = admin_config || $1 WHERE client_id = $2',
          [adminConfig, client.client_id]
        );
      }
      
      console.log('Client created successfully:', client.client_id);
      
      res.json({ 
        success: true, 
        message: 'Cliente agregado exitosamente',
        client_id: client.client_id,
        api_key: client.api_key,
        data: {
          client_id: client.client_id,
          api_key: client.api_key,
          site_url: client.site_url,
          site_name: client.site_name,
          status: client.status,
          created_at: client.created_at
        }
      });
    } catch (error) {
      console.error('Error adding client:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message 
      });
    }
  }

  // Bloquear/activar cliente
  async toggleClientStatus(req, res) {
    try {
      const { clientId } = req.params;
      const { status } = req.body;
      
      console.log('Toggling client status:', { clientId, status });
      
      if (!status || !['active', 'blocked'].includes(status)) {
        return res.status(400).json({ 
          success: false, 
          error: 'Estado inválido. Use "active" o "blocked"' 
        });
      }
      
      await Client.setStatus(clientId, status);
      
      // Registrar en logs
      await db.query(
        'INSERT INTO logs (action, client_id, details) VALUES ($1, $2, $3)',
        ['status_change', clientId, { status }]
      );
      
      console.log('Client status updated successfully');
      
      res.json({ 
        success: true, 
        message: `Cliente ${status === 'active' ? 'activado' : 'bloqueado'}` 
      });
    } catch (error) {
      console.error('Error toggling status:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message 
      });
    }
  }


  // adminController.js - Agregar este método

// Obtener opciones de publicación de WordPress para un cliente
async getPublishingOptions(req, res) {
  try {
    const { clientId } = req.params;
    
    console.log('📊 Obteniendo opciones de publicación para cliente:', clientId);
    
    // Obtener el cliente
    const client = await Client.findById(clientId);
    if (!client) {
      return res.status(404).json({
        success: false,
        error: 'Cliente no encontrado'
      });
    }
    
    // Verificar si tiene credenciales de WordPress
    if (!client.wp_username || !client.wp_password) {
      return res.json({
        success: true,
        options: {
          pages: [],
          categories: [],
          tags: []
        },
        message: 'Cliente no tiene credenciales WordPress configuradas'
      });
    }
    
    // Obtener opciones de WordPress
    const wpService = require('../services/WordPressService');
    const options = await wpService.getPublishingOptions(client);
    
    if (options.success) {
      res.json({
        success: true,
        options: options.options
      });
    } else {
      res.json({
        success: false,
        error: options.error,
        options: {
          pages: [],
          categories: [],
          tags: []
        }
      });
    }
    
  } catch (error) {
    console.error('Error obteniendo opciones de publicación:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
}

  // Actualizar configuración del cliente
async updateClientConfig(req, res) {
  try {
    const { clientId } = req.params;
    const { 
      frequency, 
      schedule_time, 
      tone, 
      post_status, 
      category, 
      tags,
      target_page,        // <-- NUEVO: página destino
      append_method,      // <-- NUEVO: método de agregado
      publish_method      // <-- NUEVO: método de publicación
    } = req.body;
    
    console.log('Actualizando configuración para cliente:', clientId, req.body);
    
    // Verificar que el cliente existe
    const client = await Client.findById(clientId);
    if (!client) {
      return res.status(404).json({
        success: false,
        error: 'Cliente no encontrado'
      });
    }
    
    // Preparar configuración de admin
    const adminConfig = {};
    if (frequency) adminConfig.frequency = frequency;
    if (schedule_time) adminConfig.schedule_time = schedule_time;
    if (tone) adminConfig.tone = tone;
    if (post_status) adminConfig.post_status = post_status;
    if (category !== undefined) {
      adminConfig.category = category ? parseInt(category) : 1; 
    }
    if (tags) adminConfig.tags = Array.isArray(tags) ? tags : [tags];
    
    // NUEVOS CAMPOS para publicación en página específica
    if (target_page !== undefined) {
      adminConfig.target_page = target_page ? parseInt(target_page) : null;
    }
    if (append_method !== undefined) {
      adminConfig.append_method = append_method; // 'prepend' o 'append'
    }
    if (publish_method !== undefined) {
      adminConfig.publish_method = publish_method; // 'page' o 'post'
    }
    
    // Actualizar en base de datos
    await db.query(
      'UPDATE clients SET admin_config = admin_config || $1, updated_at = NOW() WHERE client_id = $2',
      [adminConfig, clientId]
    );
    
    // Registrar en logs
    await db.query(
      'INSERT INTO logs (action, client_id, details) VALUES ($1, $2, $3)',
      ['config_updated', clientId, { 
        config_updated: Object.keys(adminConfig),
        frequency,
        schedule_time,
        has_target_page: !!adminConfig.target_page
      }]
    );
    
    console.log('Configuración actualizada para cliente:', clientId, {
      target_page: adminConfig.target_page || 'ninguna',
      publish_method: adminConfig.publish_method || 'post'
    });
    
    res.json({
      success: true,
      message: 'Configuración actualizada exitosamente',
      config: adminConfig
    });
    
  } catch (error) {
    console.error('Error actualizando configuración:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
}

  // ================================
  // GENERAR BLOG - VERSIÓN CORREGIDA
  // ================================
  async generateBlog(req, res) {
    let clientId = req.params.clientId;
    let client = null;
    let content = null;
    let title = null;
    
    try {
      console.log('\n' + '='.repeat(60));
      console.log(' GENERANDO BLOG MANUALMENTE');
      console.log('='.repeat(60));
      
      console.log(' Información inicial:');
      console.log('   - Client ID:', clientId);
      console.log('   - Custom Prompt:', req.body.custom_prompt || 'No proporcionado');
      console.log('   - Headers:', JSON.stringify(req.headers).substring(0, 200));
      
      // 1. VERIFICAR PARÁMETROS BÁSICOS
      if (!clientId) {
        return res.status(400).json({
          success: false,
          error: 'ID de cliente no proporcionado'
        });
      }

      // 2. OBTENER CLIENTE
      console.log('\n Buscando cliente en base de datos...');
      client = await Client.findById(clientId);
      
      if (!client) {
        console.error('  Cliente no encontrado en DB');
        return res.status(404).json({
          success: false,
          error: 'Cliente no encontrado'
        });
      }
      
      console.log(' Cliente encontrado:');
      console.log('   - Nombre:', client.site_name);
      console.log('   - Estado:', client.status);
      console.log('   - Creado:', client.created_at);

      // 3. VERIFICAR ESTADO DEL CLIENTE
      if (client.status !== 'active') {
        console.error('Cliente bloqueado:', client.status);
        return res.status(403).json({
          success: false,
          error: 'Cliente bloqueado. Actívalo primero.'
        });
      }

      // 4. PARSEAR CONFIGURACIONES
      console.log('\n  Parseando configuraciones...');
      
      let adminConfig = {};
      let clientConfig = {};
      
      try {
        adminConfig = typeof client.admin_config === 'string' 
          ? JSON.parse(client.admin_config) 
          : client.admin_config || {};
          
        clientConfig = typeof client.client_config === 'string'
          ? JSON.parse(client.client_config)
          : client.client_config || {};
          
        console.log(' Configuraciones parseadas:');
        console.log('   - Admin Config:', JSON.stringify(adminConfig));
        console.log('   - Client Config:', JSON.stringify(clientConfig));
      } catch (parseError) {
        console.error('  Error parseando configuraciones:', parseError.message);
        // Continuar con configuraciones vacías
      }

      // 5. DETERMINAR PROMPT FINAL
      const prompt = req.body.custom_prompt || clientConfig.custom_prompt;
      
      if (!prompt) {
        console.error(' No hay prompt disponible');
        return res.status(400).json({
          success: false,
          error: 'No se proporcionó un prompt. Usa custom_prompt en el body.'
        });
      }
      
      console.log('\n PROMPT FINAL:');
      console.log('   "' + prompt + '"');
      console.log('   Longitud:', prompt.length, 'caracteres');

      // 6. VERIFICAR API KEYS
      console.log('\n Verificando API Keys...');
      console.log('   - GEMINI_API_KEY:', process.env.GEMINI_API_KEY ? '  Configurada' : '  Faltante');
      console.log('   - OPENAI_API_KEY:', process.env.OPENAI_API_KEY ? '  Configurada' : '  Faltante');
      
      if (!process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY) {
        console.error('  No hay API Keys configuradas en .env');
        return res.status(500).json({
          success: false,
          error: 'No hay API Keys configuradas. Revisa tu archivo .env'
        });
      }

      // 7. CONFIGURAR PARÁMETROS DE IA
      const provider = adminConfig.api_provider || 'gemini';
      const tone = adminConfig.tone || 'profesional';
      
      console.log('\n CONFIGURACIÓN IA:');
      console.log('   - Proveedor:', provider);
      console.log('   - Tono:', tone);
      console.log('   - Modelo:', provider === 'openai' ? 'gpt-4o-mini' : 'gemini-pro');

      // 8. GENERAR CONTENIDO CON IA
      console.log('\n GENERANDO CONTENIDO CON IA...');
      console.log('USANDO IA REAL (AIService)');
      
      try {
        content = await AIService.generateContent(prompt, provider, tone);
        
        if (!content) {
          throw new Error('La IA devolvió contenido nulo');
        }
        
        console.log(' Contenido generado exitosamente');
        console.log('   - Longitud:', content.length, 'caracteres');
        console.log('   - Primeros 100 chars:', content.substring(0, 100).replace(/\n/g, ' ') + '...');
        
      } catch (iaError) {
        console.error(' ERROR EN IA:', iaError.message);
        console.error('Stack:', iaError.stack);
        
        // Intentar con sistema de respaldo
        console.log('Intentando con sistema de respaldo...');
        try {
          // Llamar al método de respaldo directamente
          content = AIService.generateBackupContent(prompt, tone);
          console.log(' Contenido de respaldo generado');
        } catch (backupError) {
          console.error(' Error incluso en respaldo:', backupError.message);
          throw new Error(`Error de IA: ${iaError.message}`);
        }
      }

      // 9. EXTRAER TÍTULO
      title = AIService.extractTitle(content);
      console.log('\nTÍTULO EXTRAÍDO:');
      console.log('   "' + title + '"');

      // 10. VALIDAR CONTENIDO
      if (!content || content.length < 100) {
        console.error('  Contenido demasiado corto:', content?.length || 0);
        throw new Error('La IA devolvió contenido inválido o demasiado corto');
      }

      // 11. PUBLICAR EN WORDPRESS (OPCIONAL)
    let wpResult = null;

if (client.wp_username && client.wp_password) {
  console.log('\n🌐 PUBLICANDO EN WORDPRESS...');
  console.log('   - Usuario:', client.wp_username);
  console.log('   - URL:', client.site_url);
  
  // Verificar si hay página destino configurada
  const targetPageId = adminConfig.target_page;
  const publishMethod = adminConfig.publish_method || 'post';
  const appendMethod = adminConfig.append_method || 'append';
  
  try {
    if (publishMethod === 'page' && targetPageId) {
      // Publicar en página específica
      console.log('📄 Publicando en página específica:', {
        page_id: targetPageId,
        append_method: appendMethod
      });
      
      wpResult = await WordPressService.publishBlogToPage(
        client.site_url,
        client.wp_username,
        client.wp_password,
        {
          title: title,
          content: content
        },
        targetPageId,
        {
          append_method: appendMethod,
          auto_tags: (adminConfig.tags || ['ai', 'automático']).join(',')
        }
      );
    } else {
      // Crear post separado
      console.log('📝 Creando post separado');
      
      wpResult = await WordPressService.createBlogPost(
        client,
        {
          title: title,
          content: content,
          excerpt: content.substring(0, 200) + '...'
        },
        {
          post_status: adminConfig.post_status || 'publish',
          category: adminConfig.category || 1,
          tags: adminConfig.tags || ['ai', 'automático']
        }
      );
    }
    
    if (wpResult.success) {
      console.log('  Publicado en WordPress:');
      console.log('   - ID:', wpResult.post?.id || wpResult.page?.id);
      console.log('   - Enlace:', wpResult.post?.link || wpResult.page?.link);
      console.log('   - Estado:', wpResult.post?.status || 'published');
    } else {
      console.error('  Error en WordPress:', wpResult.error);
      wpResult = { success: false, error: wpResult.error };
    }
  } catch (wpError) {
    console.error('  Error publicando en WordPress:', wpError.message);
    wpResult = { success: false, error: wpError.message };
  }
} else {
  console.log('⚠️  Sin credenciales de WordPress, omitiendo publicación');
}

      // 12. GUARDAR EN BASE DE DATOS
      console.log('\n💾 GUARDANDO EN BASE DE DATOS...');
      
      const wordCount = content.split(/\s+/).length;
      const excerpt = content.substring(0, 200) + (content.length > 200 ? '...' : '');
      const contentPreview = content.substring(0, 500) + (content.length > 500 ? '...' : '');
      
      const blogResult = await db.query(`
        INSERT INTO blogs (
          client_id, 
          title, 
          excerpt, 
          content_preview, 
          prompt_used,
          wp_post_id, 
          wp_link, 
          status, 
          word_count,
          ai_provider, 
          ai_model, 
          generated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
        RETURNING *
      `, [
        clientId,
        title,
        excerpt,
        contentPreview,
        prompt,
        wpResult?.post?.id || null,
        wpResult?.post?.link || null,
        wpResult?.post?.status || 'draft',
        wordCount,
        provider,
        provider === 'openai' ? 'gpt-4o-mini' : 'gemini-pro'
      ]);

      const blog = blogResult.rows[0];
      console.log('  Blog guardado en DB:');
      console.log('   - ID:', blog.id);
      console.log('   - Palabras:', blog.word_count);
      console.log('   - Creado:', blog.generated_at);

      // 13. ACTUALIZAR ESTADÍSTICAS
      await Client.incrementBlogCount(clientId, wordCount);
      console.log('📊 Estadísticas actualizadas');

      // 14. REGISTRAR EN LOGS
      await db.query(
        'INSERT INTO logs (action, client_id, details) VALUES ($1, $2, $3)',
        ['manual_generation', clientId, {
          blog_id: blog.id,
          title: title,
          word_count: wordCount,
          wp_success: !!wpResult?.success,
          provider: provider
        }]
      );

      // 15. PREPARAR RESPUESTA FINAL
      console.log('\n🎉 BLOG GENERADO EXITOSAMENTE');
      console.log('='.repeat(60));
      
      const response = {
        success: true,
        message: wpResult?.success 
          ? '  Blog generado y publicado en WordPress' 
          : '  Blog generado (guardado localmente)',
        blog: {
          id: blog.id,
          title: blog.title,
          word_count: blog.word_count,
          excerpt: blog.excerpt,
          wp_post_id: wpResult?.post?.id || null,
          wp_link: wpResult?.post?.link || null,
          status: blog.status
        },
        metadata: {
          client: client.site_name,
          prompt_used: prompt,
          provider: provider,
          tone: tone,
          generated_at: new Date().toISOString()
        }
      };

      return res.json(response);

    } catch (error) {
      console.error('\n' + '='.repeat(60));
      console.error('💥 ERROR CRÍTICO EN GENERATE_BLOG');
      console.error('='.repeat(60));
      console.error('Mensaje:', error.message);
      console.error('Stack:', error.stack);
      console.error('Datos relevantes:');
      console.error('   - Client:', client?.site_name || 'No encontrado');
      console.error('   - Content Length:', content?.length || 0);
      console.error('   - Title:', title || 'No generado');
      console.error('='.repeat(60));

      // Registrar error en logs
      try {
        await db.query(
          'INSERT INTO logs (action, client_id, details) VALUES ($1, $2, $3)',
          ['generation_error', clientId || 'unknown', {
            error: error.message,
            stack: error.stack?.substring(0, 500),
            timestamp: new Date().toISOString(),
            client_name: client?.site_name || 'unknown',
            has_content: !!content,
            content_length: content?.length || 0
          }]
        );
      } catch (logError) {
        console.error('  Error registrando log:', logError.message);
      }

      // Enviar respuesta de error detallada
      res.status(500).json({
        success: false,
        error: `Error generando blog: ${error.message}`,
        details: process.env.NODE_ENV === 'development' ? {
          stack: error.stack,
          client: client?.site_name,
          has_api_key: !!(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY)
        } : undefined
      });
    }
  }

  // ================================
  // VERSIÓN SIMPLIFICADA PARA TESTING
  // ================================
  async generateBlogSimple(req, res) {
    try {
      const { clientId } = req.params;
      const { custom_prompt = 'Tecnología de la información' } = req.body;
      
      console.log('🧪 TEST: Generando blog simple para cliente:', clientId);
      
      // Sistema de respaldo inmediato
      const backupContent = `<!DOCTYPE html>
<html>
<body>
<article>
<h1>Blog de Prueba: ${custom_prompt}</h1>
<p>Este es un blog de prueba generado automáticamente.</p>
<p>Tema: ${custom_prompt}</p>
<p>Generado el: ${new Date().toLocaleDateString()}</p>
</article>
</body>
</html>`;
      
      // Guardar en DB
      const blogResult = await db.query(`
        INSERT INTO blogs (
          client_id, title, excerpt, content_preview, prompt_used,
          status, word_count, ai_provider, ai_model, generated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
        RETURNING *
      `, [
        clientId,
        `Test: ${custom_prompt}`,
        'Blog de prueba generado',
        backupContent.substring(0, 500),
        custom_prompt,
        'draft',
        backupContent.split(/\s+/).length,
        'backup',
        'local_system'
      ]);
      
      res.json({
        success: true,
        message: 'Blog de prueba generado',
        blog: {
          id: blogResult.rows[0].id,
          title: blogResult.rows[0].title,
          status: 'draft'
        }
      });
      
    } catch (error) {
      console.error('Error en test simple:', error);
      res.status(500).json({
        success: false,
        error: 'Error simple: ' + error.message
      });
    }
  }

  // Obtener logs del sistema
  async getLogs(req, res) {
    try {
      const { limit = 50 } = req.query;
      
      console.log('Getting logs, limit:', limit);
      
      const result = await db.query(`
        SELECT * FROM logs 
        ORDER BY created_at DESC 
        LIMIT $1
      `, [limit]);
      
      res.json({ 
        success: true, 
        data: result.rows 
      });
    } catch (error) {
      console.error('Error getting logs:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message 
      });
    }
  }
  

  // Agrega este método a tu adminController
async getClientCategories(req, res) {
  try {
    const clientId = req.params.clientId;
    
    // Obtener el cliente
    const client = await Client.findById(clientId);
    if (!client) {
      return res.status(404).json({ 
        success: false, 
        error: 'Cliente no encontrado' 
      });
    }
    
    // Verificar si tiene credenciales de WordPress
    if (!client.wp_username || !client.wp_password) {
      return res.json({
        success: true,
        categories: [],
        message: 'Cliente no tiene credenciales WordPress configuradas'
      });
    }
    
    // Obtener categorías de WordPress
    const wpService = require('../services/WordPressService');
    const categories = await wpService.getCategories(
      client.site_url,
      client.wp_username,
      client.wp_password
    );
    
    res.json({
      success: true,
      categories: categories || []
    });
    
  } catch (error) {
    console.error('Error obteniendo categorías:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
}
  // ================================
  // ENDPOINT DE DIAGNÓSTICO
  // ================================
  async diagnose(req, res) {
    try {
      const { clientId } = req.params;
      
      console.log('🔍 DIAGNÓSTICO DEL SISTEMA');
      
      const diagnostics = {
        timestamp: new Date().toISOString(),
        environment: {
          NODE_ENV: process.env.NODE_ENV,
          PORT: process.env.PORT,
          hasGeminiKey: !!process.env.GEMINI_API_KEY,
          hasOpenAIKey: !!process.env.OPENAI_API_KEY,
          geminiKeyPrefix: process.env.GEMINI_API_KEY?.substring(0, 8) || 'none',
          jwtSecret: !!process.env.JWT_SECRET
        },
        database: {
          connected: false,
          tables: []
        },
        client: null,
        services: {
          AIService: false,
          WordPressService: false
        }
      };
      
      // Verificar base de datos
      try {
        const dbResult = await db.query('SELECT NOW() as time');
        diagnostics.database.connected = true;
        diagnostics.database.time = dbResult.rows[0].time;
        
        // Verificar tablas
        const tablesResult = await db.query(`
          SELECT table_name 
          FROM information_schema.tables 
          WHERE table_schema = 'public'
        `);
        diagnostics.database.tables = tablesResult.rows.map(r => r.table_name);
      } catch (dbError) {
        diagnostics.database.error = dbError.message;
      }
      
      // Verificar cliente
      if (clientId) {
        try {
          const client = await Client.findById(clientId);
          diagnostics.client = {
            exists: !!client,
            name: client?.site_name,
            status: client?.status,
            hasWPCredentials: !!(client?.wp_username && client?.wp_password)
          };
        } catch (clientError) {
          diagnostics.client = { error: clientError.message };
        }
      }
      
      // Verificar servicios
      try {
        diagnostics.services.AIService = !!AIService;
      } catch (e) {
        diagnostics.services.AIService_error = e.message;
      }
      
      try {
        diagnostics.services.WordPressService = !!WordPressService;
      } catch (e) {
        diagnostics.services.WordPressService_error = e.message;
      }
      
      res.json({
        success: true,
        diagnostics: diagnostics
      });
      
    } catch (error) {
      console.error('Error en diagnóstico:', error);
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  }
}

module.exports = new AdminController();