const axios = require('axios');

class WordPressService {
  // Probar conexión con WordPress
  static async testConnection(siteUrl, username, password) {
    try {
      // Asegurar que la URL termine con /
      const baseUrl = siteUrl.endsWith('/') ? siteUrl : siteUrl + '/';
      const url = `${baseUrl}wp-json/wp/v2/users/me`;
      
      console.log('🔌 Probando conexión WordPress:', url);
      
      const response = await axios.get(url, {
        auth: {
          username,
          password
        },
        timeout: 10000,
        headers: {
          'User-Agent': 'AI-Blog-Generator/1.5.0'
        }
      });
      
      return {
        success: true,
        message: '  Conexión exitosa con WordPress',
        user: {
          id: response.data.id,
          name: response.data.name,
          capabilities: response.data.capabilities
        }
      };
    } catch (error) {
      console.error('  Error testing WordPress connection:', error.message);
      return {
        success: false,
        error: 'No se pudo conectar con WordPress: ' + error.message
      };
    }
  }

  // Obtener páginas de WordPress
// WordPressService.js - Mejorar el método getPages

// Obtener páginas de WordPress con más detalles
static async getPages(siteUrl, username, password, options = {}) {
  try {
    const baseUrl = siteUrl.endsWith('/') ? siteUrl : siteUrl + '/';
    
    // Construir URL con parámetros opcionales
    let url = `${baseUrl}wp-json/wp/v2/pages?per_page=100&status=publish`;
    
    if (options.search) {
      url += `&search=${encodeURIComponent(options.search)}`;
    }
    
    console.log('📋 Obteniendo páginas de WordPress:', {
      site: siteUrl,
      search: options.search || 'todas'
    });
    
    const response = await axios.get(url, {
      auth: {
        username,
        password
      },
      timeout: 10000,
      headers: {
        'User-Agent': 'AI-Blog-Generator/1.5.0'
      }
    });
    
    // Formatear páginas con más detalles
    const pages = response.data.map(page => ({
      id: page.id,
      title: page.title.rendered,
      slug: page.slug,
      date: page.date,
      modified: page.modified,
      url: page.link,
      content: page.content.rendered,
      excerpt: page.excerpt.rendered,
      parent: page.parent,
      menu_order: page.menu_order,
      template: page.template || 'default',
      featured_media: page.featured_media
    }));
    
    // Ordenar por título
    pages.sort((a, b) => a.title.localeCompare(b.title));
    
    console.log(`  ${pages.length} páginas obtenidas`);
    
    return {
      success: true,
      pages: pages
    };
    
  } catch (error) {
    console.error('  Error obteniendo páginas:', error.message);
    return {
      success: false,
      error: 'Error obteniendo páginas: ' + error.message,
      details: error.response?.data
    };
  }
}


// WordPressService.js - Agregar este método

// Obtener opciones de publicación (páginas, categorías, tags)
static async getPublishingOptions(client) {
  try {
    console.log('📊 Obteniendo opciones de publicación para:', client.site_url);
    
    const results = {
      pages: [],
      categories: [],
      tags: []
    };
    
    // Obtener páginas
    try {
      const pagesResult = await this.getPages(
        client.site_url,
        client.wp_username,
        client.wp_password
      );
      
      if (pagesResult.success) {
        results.pages = pagesResult.pages;
      } else {
        console.warn('⚠️  No se pudieron obtener páginas:', pagesResult.error);
      }
    } catch (pagesError) {
      console.error('Error obteniendo páginas:', pagesError.message);
    }
    
    // Obtener categorías
    try {
      const categories = await this.getCategories(
        client.site_url,
        client.wp_username,
        client.wp_password
      );
      results.categories = categories;
    } catch (categoriesError) {
      console.error('Error obteniendo categorías:', categoriesError.message);
    }
    
    // Obtener tags
    try {
      const tagsResult = await this.getTags(
        client.site_url,
        client.wp_username,
        client.wp_password
      );
      results.tags = tagsResult;
    } catch (tagsError) {
      console.error('Error obteniendo tags:', tagsError.message);
    }
    
    console.log('  Opciones de publicación obtenidas:', {
      pages: results.pages.length,
      categories: results.categories.length,
      tags: results.tags.length
    });
    
    return {
      success: true,
      options: results
    };
    
  } catch (error) {
    console.error('  Error obteniendo opciones de publicación:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

// Método para obtener tags (si no existe)
static async getTags(siteUrl, username, password) {
  try {
    const baseUrl = siteUrl.endsWith('/') ? siteUrl : siteUrl + '/';
    const url = `${baseUrl}wp-json/wp/v2/tags?per_page=100`;
    
    console.log('🏷️  Obteniendo tags de WordPress...');
    
    const response = await axios.get(url, {
      auth: {
        username,
        password
      },
      timeout: 10000,
      headers: {
        'User-Agent': 'AI-Blog-Generator/1.5.0'
      }
    });
    
    const tags = response.data.map(tag => ({
      id: tag.id,
      name: tag.name,
      slug: tag.slug,
      count: tag.count
    }));
    
    console.log(`  ${tags.length} tags obtenidos`);
    
    return tags;
    
  } catch (error) {
    console.error('  Error obteniendo tags:', error.message);
    throw new Error(`Error obteniendo tags: ${error.message}`);
  }
}

  // Obtener o crear tag en WordPress
  static async getOrCreateTag(siteUrl, username, password, tagName) {
    try {
      const baseUrl = siteUrl.endsWith('/') ? siteUrl : siteUrl + '/';
      
      // Primero buscar si existe
      const searchUrl = `${baseUrl}wp-json/wp/v2/tags?search=${encodeURIComponent(tagName)}`;
      const searchResponse = await axios.get(searchUrl, {
        auth: { username, password },
        timeout: 10000
      });
      
      // Si existe, retornar el ID
      if (searchResponse.data && searchResponse.data.length > 0) {
        return searchResponse.data[0].id;
      }
      
      // Si no existe, crear nuevo tag
      const createUrl = `${baseUrl}wp-json/wp/v2/tags`;
      const createResponse = await axios.post(createUrl, {
        name: tagName,
        slug: tagName.toLowerCase().replace(/\s+/g, '-')
      }, {
        auth: { username, password },
        timeout: 10000
      });
      
      return createResponse.data.id;
      
    } catch (error) {
      console.error(`  Error con tag "${tagName}":`, error.message);
      return null; // Si falla, retornar null
    }
  }

  // Publicar blog en página específica de WordPress
  static async publishBlogToPage(siteUrl, username, password, blogData, targetPageId, config) {
    try {
      const baseUrl = siteUrl.endsWith('/') ? siteUrl : siteUrl + '/';
      
      // Primero obtener la página actual
      const pageUrl = `${baseUrl}wp-json/wp/v2/pages/${targetPageId}`;
      console.log('📄 Obteniendo página destino:', targetPageId);
      
      const pageResponse = await axios.get(pageUrl, {
        auth: {
          username,
          password
        },
        timeout: 10000
      });
      
      if (!pageResponse.data) {
        throw new Error('No se pudo obtener la página destino');
      }
      
      const currentPage = pageResponse.data;
      const currentContent = currentPage.content.rendered || '';
      
      // Preparar nuevo contenido del blog
      const blogContent = `
        <!-- AI Blog Generator - Blog Automático -->
        <div class="ai-blog-post" data-generated="${new Date().toISOString()}" data-title="${blogData.title}">
          <h2>${blogData.title}</h2>
          <div class="blog-meta">
            <span class="blog-date">Publicado: ${new Date().toLocaleDateString('es-ES')}</span>
            <span class="blog-tags">Tags: ${config.auto_tags || 'ai, automatico'}</span>
          </div>
          <div class="blog-content">
            ${blogData.content}
          </div>
          <div class="blog-footer">
            <em>Artículo generado automáticamente por AI Blog Generator</em>
          </div>
        </div>
        <hr class="blog-separator">
      `;
      
      // Agregar el nuevo blog al contenido existente
      let newContent = '';
      if (config.append_method === 'prepend') {
        // Agregar al inicio
        newContent = blogContent + currentContent;
      } else {
        // Agregar al final (por defecto)
        newContent = currentContent + blogContent;
      }
      
      // Actualizar la página con el nuevo contenido
      const updateUrl = `${baseUrl}wp-json/wp/v2/pages/${targetPageId}`;
      
      console.log('📝 Actualizando página con nuevo blog:', {
        page: currentPage.title.rendered,
        blog_title: blogData.title.substring(0, 50) + '...',
        append_method: config.append_method || 'append'
      });
      
      const updateResponse = await axios.post(updateUrl, {
        content: newContent,
        status: 'publish' // Mantener la página publicada
      }, {
        auth: {
          username,
          password
        },
        timeout: 15000,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'AI-Blog-Generator/1.5.0'
        }
      });
      
      console.log('  Blog agregado a página exitosamente. Página actualizada:', updateResponse.data.id);
      
      return {
        success: true,
        page: updateResponse.data,
        blog: blogData,
        config_used: {
          target_page: targetPageId,
          append_method: config.append_method || 'append',
          auto_tags: config.auto_tags
        },
        message: `Blog publicado en página: "${currentPage.title.rendered}"`
      };
      
    } catch (error) {
      console.error('  Error publicando blog en página:');
      console.error('Error:', error.response?.data || error.message);
      
      return {
        success: false,
        error: 'Error al publicar blog en página: ' + 
               (error.response?.data?.message || error.message),
        details: error.response?.data
      };
    }
  }

  // Crear post separado (alternativa si no se quiere modificar página)
static async createBlogPost(client, blogDataOrTitle, contentOrConfig, categoryOrTags, tags) {
  try {
    let blogData, config;
    
    // DETECTAR TIPO DE LLAMADA
    if (blogDataOrTitle && typeof blogDataOrTitle === 'object') {
      blogData = blogDataOrTitle;
      config = contentOrConfig || {};
    } else if (typeof blogDataOrTitle === 'string') {
      console.log('⚠️  Uso de API antigua detectada, adaptando...');
      blogData = {
        title: blogDataOrTitle,
        content: contentOrConfig || '',
        excerpt: (contentOrConfig || '').substring(0, 200) + '...'
      };
      
      config = {
        post_status: 'publish',
        category: categoryOrTags || 1,
        tags: Array.isArray(tags) ? tags : (tags ? [tags] : [])
      };
    } else {
      throw new Error('Formato de parámetros inválido');
    }

    // Validar datos críticos
    if (!blogData.title || !blogData.content) {
      return {
        success: false,
        error: 'Datos del blog incompletos: falta título o contenido'
      };
    }

    // Validar credenciales
    if (!client.wp_username || !client.wp_password) {
      throw new Error('Cliente no tiene credenciales WordPress configuradas');
    }

    // Crear slug seguro
    const slug = this.createSafeSlug(blogData.title);

    // OBTENER/CREAR TAGS EN WORDPRESS
    let tagIds = [];
    if (config.tags && config.tags.length > 0) {
      console.log('🏷️  Procesando tags:', config.tags);
      
      for (const tagName of config.tags) {
        try {
          const tagId = await this.getOrCreateTag(
            client.site_url,
            client.wp_username,
            client.wp_password,
            tagName.toString().trim()
          );
          
          if (tagId) {
            tagIds.push(tagId);
            console.log(`   - Tag "${tagName}": ID ${tagId}`);
          }
        } catch (tagError) {
          console.warn(`⚠️  No se pudo crear tag "${tagName}":`, tagError.message);
        }
      }
    }

    // Preparar datos del post PARA LA API DE WORDPRESS
    const postData = {
      title: blogData.title,
      content: blogData.content,
      status: config.post_status || 'draft',
      excerpt: blogData.excerpt || blogData.content.substring(0, 200) + '...',
      slug: slug
    };

    // Agregar categoría si está configurada (requiere ID de categoría)
    if (config.category) {
      postData.categories = [parseInt(config.category) || 1];
    }

    // Agregar tags si se obtuvieron IDs
    if (tagIds.length > 0) {
      postData.tags = tagIds; // WordPress espera IDs, no nombres
    }

    console.log('📝 Creando post de blog:', {
      site: client.site_url,
      title: blogData.title.substring(0, 50) + '...',
      slug: slug,
      status: postData.status,
      category: postData.categories?.[0] || 'ninguna',
      tags_count: tagIds.length
    });

    // Enviar a WordPress
    const baseUrl = client.site_url.endsWith('/') ? client.site_url : client.site_url + '/';
    const url = `${baseUrl}wp-json/wp/v2/posts`;
    
    console.log('📤 Enviando a WordPress:', {
      url: url,
      data_length: JSON.stringify(postData).length,
      title_length: postData.title.length,
      content_length: postData.content.length
    });

    const response = await axios.post(url, postData, {
      auth: {
        username: client.wp_username,
        password: client.wp_password
      },
      timeout: 15000,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'AI-Blog-Generator/1.5.0'
      }
    });

    console.log('  Post creado exitosamente. ID:', response.data.id);
    console.log('🔗 Enlace:', response.data.link);

    return {
      success: true,
      post: response.data,
      link: response.data.link,
      id: response.data.id
    };

  } catch (error) {
    console.error('  Error creating blog post:');
    console.error('   - Código:', error.code);
    console.error('   - Mensaje:', error.message);
    
    if (error.response) {
      console.error('   - Status:', error.response.status);
      console.error('   - Data:', JSON.stringify(error.response.data, null, 2));
      console.error('   - Headers:', error.response.headers);
    }
    
    return {
      success: false,
      error: error.message,
      details: error.response?.data,
      status: error.response?.status
    };
  }
}

static async testWordPressConnection(client) {
  try {
    const baseUrl = client.site_url.endsWith('/') ? client.site_url : client.site_url + '/';
    const url = `${baseUrl}wp-json/wp/v2/categories`;
    
    console.log('🔍 Probando conexión WordPress...');
    
    const response = await axios.get(url, {
      auth: {
        username: client.wp_username,
        password: client.wp_password
      },
      timeout: 10000
    });
    
    return {
      success: true,
      categories_count: response.data.length,
      categories: response.data.slice(0, 5).map(cat => ({
        id: cat.id,
        name: cat.name,
        slug: cat.slug
      }))
    };
    
  } catch (error) {
    console.error('  Error en conexión WordPress:', error.message);
    return {
      success: false,
      error: error.message,
      details: error.response?.data
    };
  }
}

// Agrega este método a WordPressService.js, dentro de la clase WordPressService

static async getCategories(siteUrl, username, password) {
  try {
    const baseUrl = siteUrl.endsWith('/') ? siteUrl : siteUrl + '/';
    const url = `${baseUrl}wp-json/wp/v2/categories?per_page=100`;
    
    console.log('📋 Obteniendo categorías de WordPress...');
    
    const response = await axios.get(url, {
      auth: {
        username,
        password
      },
      timeout: 10000,
      headers: {
        'User-Agent': 'AI-Blog-Generator/1.5.0'
      }
    });
    
    // Formatear categorías
    const categories = response.data.map(cat => ({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      count: cat.count,
      parent: cat.parent
    }));
    
    console.log(`  ${categories.length} categorías obtenidas`);
    
    return categories;
    
  } catch (error) {
    console.error('  Error obteniendo categorías:', error.message);
    throw new Error(`Error obteniendo categorías: ${error.message}`);
  }
}

static createSafeSlug(text, maxLength = 50) {
  if (!text || typeof text !== 'string') {
    return `post-${Date.now()}`;
  }
  
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Eliminar acentos
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')    // Solo caracteres alfanuméricos y espacios
    .trim()
    .replace(/\s+/g, '-')            // Espacios a guiones
    .replace(/-+/g, '-')             // Múltiples guiones a uno solo
    .substring(0, maxLength)
    .replace(/-$/, '');              // Eliminar guión final
}


  // Generar y publicar blog automático
  static async generateAndPublishBlog(client, prompt, config = {}) {
    try {
      console.log('🚀 Generando blog automático para cliente:', {
        site: client.site_url,
        page_id: config.target_page,
        prompt_length: prompt.length
      });

      // Aquí integrarías con tu servicio de IA para generar contenido
      // Por ahora, simulamos contenido generado
      const generatedBlog = {
        title: `Blog AI: ${prompt.substring(0, 50)}...`,
        content: `
          <h3>${prompt}</h3>
          <p>Este es un blog generado automáticamente por AI Blog Generator.</p>
          <p>Basado en el prompt: "${prompt}"</p>
          <h4>Sección 1: Introducción</h4>
          <p>Contenido generado automáticamente para la primera sección del blog.</p>
          <h4>Sección 2: Desarrollo</h4>
          <p>Continuación del contenido con información relevante sobre el tema.</p>
          <h4>Conclusión</h4>
          <p>Resumen y puntos clave del blog generado.</p>
        `,
        excerpt: `Blog generado automáticamente sobre: ${prompt.substring(0, 100)}...`
      };

      // Publicar en la página específica
      if (config.target_page) {
        return await this.publishBlogToPage(
          client.site_url,
          client.wp_username,
          client.wp_password,
          generatedBlog,
          config.target_page,
          {
            append_method: config.append_method || 'append',
            auto_tags: config.auto_tags || 'ai,automatico'
          }
        );
      } else {
        // Si no hay página específica, crear post separado
        return await this.createBlogPost(client, generatedBlog, config);
      }

    } catch (error) {
      console.error('  Error en generateAndPublishBlog:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

module.exports = WordPressService;