const Client = require('../models/Client');
const Blog = require('../models/Blog');
const AIService = require('../services/AIService');
const WordPressService = require('../services/WordPressService');
const db = require('../config/database');

class ApiController {
  // Registro automático
  async register(req, res) {
    try {
      const { site_url, site_name } = req.body;
      
      console.log('Registrando nuevo cliente:', { site_url, site_name });
      
      if (!site_url || !site_name) {
        return res.status(400).json({
          success: false,
          error: 'URL y nombre del sitio son requeridos'
        });
      }
      
      // Verificar si ya existe
      const existing = await Client.findBySiteUrl(site_url);
      if (existing) {
        console.log('Cliente ya existe:', existing.client_id);
        return res.json({
          success: true,
          client_id: existing.client_id,
          api_key: existing.api_key,
          message: 'Cliente ya registrado'
        });
      }
      
      // Crear nuevo cliente
      const client = await Client.create(site_url, site_name);
      
      console.log('Nuevo cliente creado:', client.client_id);
      
      res.json({
        success: true,
        client_id: client.client_id,
        api_key: client.api_key,
        message: 'Cliente registrado exitosamente'
      });
    } catch (error) {
      console.error('Error en registro:', error);
      res.status(500).json({ 
        success: false, 
        error: error.message 
      });
    }
  }

  // Probar conexión del cliente
  async testConnection(req, res) {
    try {
      const client = req.client;
      
      res.json({
        success: true,
        message: 'Conexión exitosa',
        client: {
          site_name: client.site_name,
          site_url: client.site_url,
          status: client.status
        }
      });
    } catch (error) {
      console.error('Error testing connection:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  // Guardar configuración del cliente
  // Guardar configuración del cliente
async saveClientConfig(req, res) {
  try {
    const { 
      wp_user, 
      wp_password, 
      custom_prompt,
      target_page,     // Nuevo campo
      post_status,     // Nuevo campo
      auto_tags,       // Nuevo campo
      site_url         // Nuevo campo
    } = req.body;
    
    const clientId = req.client.client_id;
    
    console.log('Guardando configuración para cliente:', clientId, { 
      wp_user, 
      wp_password: wp_password ? '***' : 'empty',
      custom_prompt: custom_prompt ? custom_prompt.substring(0, 50) + '...' : 'empty',
      target_page: target_page || 'none',
      post_status: post_status || 'draft',
      auto_tags: auto_tags || 'none'
    });
    
    // Configuración a guardar
    const clientConfig = {
      wp_configured: true,
      custom_prompt: custom_prompt || ''
    };
    
    // Agregar nuevos campos si existen
    if (target_page) {
      clientConfig.target_page = target_page;
    }
    
    if (post_status) {
      clientConfig.post_status = post_status;
    }
    
    if (auto_tags) {
      clientConfig.auto_tags = auto_tags;
    }
    
    // Actualizar credenciales WordPress
    if (wp_user && wp_password) {
      await Client.updateWPCredentials(clientId, wp_user, wp_password);
      
      // Probar conexión con WordPress
      const wpTest = await WordPressService.testConnection(
        req.client.site_url,
        wp_user,
        wp_password
      );
      
      if (!wpTest.success) {
        return res.status(400).json({
          success: false,
          error: 'Credenciales WordPress inválidas: ' + wpTest.error
        });
      }
      
      // Si hay página específica, verificar que existe
      if (target_page && target_page.id) {
        const pageCheck = await WordPressService.getPageById(
          req.client.site_url,
          wp_user,
          wp_password,
          target_page.id
        );
        
        if (!pageCheck.success) {
          return res.status(400).json({
            success: false,
            error: `La página con ID ${target_page.id} no existe o no es accesible`
          });
        }
      }
    }
    
    // Actualizar configuración completa del cliente
    await Client.updateConfig(clientId, clientConfig);
    
    // Registrar en logs
    await db.query(
      'INSERT INTO logs (action, client_id, details) VALUES ($1, $2, $3)',
      ['config_updated', clientId, { 
        wp_user: wp_user ? 'updated' : 'not_updated',
        prompt_updated: !!custom_prompt,
        target_page: !!target_page,
        fields_updated: Object.keys(clientConfig)
      }]
    );
    
    res.json({
      success: true,
      message: 'Configuración guardada exitosamente',
      wp_connected: !!(wp_user && wp_password),
      config_saved: true,
      client_config: clientConfig
    });
  } catch (error) {
    console.error('Error guardando configuración:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Error al guardar configuración: ' + error.message 
    });
  }
}

// Verificar si una página específica existe
static async getPageById(siteUrl, username, password, pageId) {
  try {
    console.log(`🔍 Verificando página ${pageId} en ${siteUrl}`);
    
    const url = `${siteUrl.replace(/\/$/, '')}/wp-json/wp/v2/pages/${pageId}`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64'),
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });
    
    if (!response.ok) {
      if (response.status === 404) {
        return {
          success: false,
          error: 'Página no encontrada'
        };
      }
      return {
        success: false,
        error: `Error HTTP ${response.status}: ${response.statusText}`
      };
    }
    
    const page = await response.json();
    
    return {
      success: true,
      page: {
        id: page.id,
        title: page.title?.rendered || page.title,
        slug: page.slug,
        status: page.status,
        link: page.link
      }
    };
    
  } catch (error) {
    console.error('Error en getPageById:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

// Obtener todas las páginas
static async getPages(siteUrl, username, password) {
  try {
    console.log(`📄 Obteniendo páginas de WordPress: ${siteUrl}`);
    
    const url = `${siteUrl.replace(/\/$/, '')}/wp-json/wp/v2/pages?per_page=100`;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64'),
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });
    
    if (!response.ok) {
      return {
        success: false,
        error: `Error HTTP ${response.status}: ${response.statusText}`
      };
    }
    
    const pages = await response.json();
    
    // Formatear las páginas
    const formattedPages = pages.map(page => ({
      id: page.id,
      title: page.title?.rendered || page.title,
      slug: page.slug,
      status: page.status,
      date: page.date,
      link: page.link,
      content: page.content?.rendered || page.content,
      excerpt: page.excerpt?.rendered || page.excerpt
    }));
    
    return {
      success: true,
      pages: formattedPages
    };
    
  } catch (error) {
    console.error('Error en getPages:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

  // Obtener dashboard del cliente
 // Obtener dashboard del cliente
async getDashboard(req, res) {
  try {
    console.log('📊 Obteniendo dashboard para cliente:', req.client?.client_id);
    
    const client = req.client;
    
    if (!client) {
      console.error('Error: No hay cliente en la request');
      return res.status(500).json({ 
        success: false, 
        error: 'Cliente no disponible' 
      });
    }
    
    // Parsear JSON fields
    let adminConfig = {};
    let clientConfig = {};
    let stats = {};
    
    try {
      adminConfig = typeof client.admin_config === 'string' 
        ? JSON.parse(client.admin_config) 
        : client.admin_config || {};
      console.log('Admin config parsed:', Object.keys(adminConfig));
    } catch (e) {
      console.log(' Error parseando admin_config:', e.message);
      adminConfig = {};
    }
    
    try {
      clientConfig = typeof client.client_config === 'string'
        ? JSON.parse(client.client_config)
        : client.client_config || {};
      console.log(' Client config parsed:', Object.keys(clientConfig));
    } catch (e) {
      console.log(' Error parseando client_config:', e.message);
      clientConfig = {};
    }
    
    try {
      stats = typeof client.stats === 'string'
        ? JSON.parse(client.stats)
        : client.stats || {};
      console.log(' Stats parsed:', stats);
    } catch (e) {
      console.log(' Error parseando stats:', e.message);
      stats = {};
    }
    
    // Obtener blogs recientes
    let recentBlogs = [];
    try {
      console.log(' Buscando blogs recientes...');
      recentBlogs = await Blog.findByClient(client.client_id, 10);
      console.log(' Blogs encontrados:', recentBlogs.length);
    } catch (blogError) {
      console.error('  Error obteniendo blogs:', blogError);
      recentBlogs = [];
    }
    
    const responseData = {
      success: true,
      data: {
        account: {
          site_name: client.site_name || '',
          site_url: client.site_url || '',
          status: client.status || 'unknown',
          created_at: client.created_at || null,
          last_generated: client.last_generated || null
        },
        stats: {
          totals: {
            blogs_generated: parseInt(stats.total_blogs) || 0,
            total_words: parseInt(stats.total_words) || 0
          },
          time_periods: {
            today: parseInt(stats.today_blogs) || 0,
            this_week: parseInt(stats.weekly_blogs) || 0,
            this_month: parseInt(stats.monthly_blogs) || 0
          }
        },
        schedule: {
          frequency: adminConfig.frequency || 'daily',
          schedule_time: adminConfig.schedule_time || '09:00',
          next_generation: this.calculateNextGeneration(adminConfig),
          last_generation: client.last_generated || null
        },
        configuration: {
          wp_configured: clientConfig.wp_configured || false,
          custom_prompt: clientConfig.custom_prompt || ''
        },
        recent_blogs: recentBlogs
      }
    };
    
    console.log('  Dashboard generado exitosamente');
    
    res.json(responseData);
    
  } catch (error) {
    console.error(' Error obteniendo dashboard:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Error interno del servidor: ' + error.message 
    });
  }
}
  // Generar blog
  // Generar blog
async generateBlog(req, res) {
  try {
    const client = req.client;
    
    // Verificar que el cliente esté activo
    if (client.status !== 'active') {
      return res.status(403).json({
        success: false,
        error: 'Cuenta bloqueada o inactiva'
      });
    }
    
    // Parsear configuraciones
    let adminConfig = {};
    let clientConfig = {};
    
    try {
      adminConfig = typeof client.admin_config === 'string' 
        ? JSON.parse(client.admin_config) 
        : client.admin_config || {};
    } catch (e) {
      console.log('Error parseando admin_config:', e.message);
    }
    
    try {
      clientConfig = typeof client.client_config === 'string'
        ? JSON.parse(client.client_config)
        : client.client_config || {};
    } catch (e) {
      console.log('Error parseando client_config:', e.message);
    }
    
    // Obtener prompt
    const prompt = clientConfig.custom_prompt || 
                  'Escribe un blog interesante sobre tecnología y actualidad.';
    
    console.log('Generando blog con prompt:', prompt.substring(0, 100) + '...');
    
    let content, title;
    
    try {
      // Generar con IA
      content = await AIService.generateContent(
        prompt,
        adminConfig.api_provider || 'gemini',
        adminConfig.tone || 'profesional'
      );
      title = AIService.extractTitle(content);
    } catch (aiError) {
      console.error('Error con IA:', aiError);
      title = `Blog generado ${new Date().toLocaleDateString('es-ES')}`;
      content = `# ${title}\n\nEste es un blog generado para ${client.site_name}.\n\nPrompt usado: ${prompt}\n\nContenido generado automáticamente por el sistema.`;
    }
    
    // Publicar en WordPress si hay credenciales
    let wpResult = null;
    if (client.wp_username && client.wp_password) {
      console.log('Publicando en WordPress...');
      
      // Obtener tags del cliente o usar defaults
      const tags = clientConfig.auto_tags ? 
        clientConfig.auto_tags.split(',').map(t => t.trim()) : 
        adminConfig.tags || ['ai', 'automatico'];
      
      // Obtener categoría (usar 1 por defecto si no hay)
      const category = adminConfig.category || 1;
      
      // Determinar estado de publicación
      const postStatus = clientConfig.post_status || adminConfig.post_status || 'draft';
      
      // Si hay página específica configurada, publicar ahí
      if (clientConfig.target_page && clientConfig.target_page.id) {
        console.log(`Publicando en página específica: ${clientConfig.target_page.id}`);
        
        try {
          wpResult = await WordPressService.publishBlogToPage(
            client.site_url,
            client.wp_username,
            client.wp_password,
            {
              title: title,
              content: content,
              tags: tags,
              category: category
            },
            clientConfig.target_page.id,
            {
              status: postStatus,
              include_metadata: true
            }
          );
        } catch (pageError) {
          console.error('Error publicando en página específica:', pageError);
          
          // Fallback a publicación normal
          wpResult = await WordPressService.createBlogPost(
            client,
            title,
            content,
            category,
            tags,
            postStatus
          );
        }
      } else {
        // Publicación normal (post, no página)
        wpResult = await WordPressService.createBlogPost(
          client,
          title,
          content,
          category,
          tags,
          postStatus
        );
      }
      
      if (!wpResult.success) {
        console.error('Error publicando en WordPress:', wpResult.error);
      }
    } else {
      console.log('Cliente no tiene credenciales WordPress, solo guardando en DB');
    }
    
    // Insertar en base de datos
    const blogResult = await db.query(`
      INSERT INTO blogs (
        client_id, title, excerpt, content_preview, prompt_used,
        wp_post_id, wp_link, status, word_count, 
        ai_provider, ai_model, generated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
      RETURNING *
    `, [
      client.client_id,
      title,
      content.substring(0, 200) + '...',
      content.substring(0, 500) + '...',
      prompt,
      wpResult?.post?.id || wpResult?.page?.id || null,
      wpResult?.post?.link || wpResult?.page?.link || null,
      wpResult?.post?.status || wpResult?.page?.status || 'draft',
      content.split(/\s+/).length,
      adminConfig.api_provider || 'gemini',
      'gemini-pro'
    ]);
    
    const blog = blogResult.rows[0];
    
    // Actualizar estadísticas del cliente
    await Client.incrementBlogCount(client.client_id, blog.word_count);
    
    // Registrar en logs
    await db.query(
      'INSERT INTO logs (action, client_id, details) VALUES ($1, $2, $3)',
      ['auto_generation', client.client_id, { 
        blog_id: blog.id,
        wp_post_id: wpResult?.post?.id || wpResult?.page?.id || null,
        title: title,
        wp_success: !!wpResult?.success,
        published_in: clientConfig.target_page ? 'specific_page' : 'post',
        status: wpResult?.post?.status || wpResult?.page?.status || 'draft'
      }]
    );
    
    res.json({
      success: true,
      blog: {
        id: blog.id,
        title: blog.title,
        link: blog.wp_link,
        status: blog.status,
        generated_at: blog.generated_at,
        wp_success: !!wpResult?.success,
        published_in: clientConfig.target_page ? 'page' : 'post'
      }
    });
  } catch (error) {
    console.error('Error generando blog:', error);
    
    // Registrar error en logs
    if (req.client) {
      await db.query(
        'INSERT INTO logs (action, client_id, details) VALUES ($1, $2, $3)',
        ['generation_error', req.client.client_id, { 
          error: error.message,
          timestamp: new Date().toISOString()
        }]
      );
    }
    
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
}

  // Health check endpoint
async health(req, res) {
  try {
    // Probar conexión a la base de datos
    await db.query('SELECT 1');
    
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      services: {
        database: 'connected',
        uptime: process.uptime()
      }
    });
  } catch (error) {
    console.error('Health check failed:', error);
    res.status(500).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error.message
    });
  }
}

// Status endpoint (más simple)
async status(req, res) {
  res.json({ 
    status: 'online',
    timestamp: new Date().toISOString()
  });
}



  // Calcular próxima generación
  calculateNextGeneration(adminConfig) {
    try {
      const now = new Date();
      const scheduleTime = adminConfig.schedule_time || '09:00';
      const [hours, minutes] = scheduleTime.split(':').map(Number);
      
      const nextDate = new Date(now);
      nextDate.setHours(hours, minutes, 0, 0);
      
      // Si ya pasó la hora de hoy, programar para mañana
      if (nextDate < now) {
        nextDate.setDate(nextDate.getDate() + 1);
      }
      
      return nextDate.toISOString();
    } catch (error) {
      return 'No programado';
    }
  }
}



module.exports = new ApiController();