require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cron = require('node-cron');
const cors = require('cors');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());


// Cargar configuración desde variables de entorno
let config = {
  prompt: process.env.DEFAULT_PROMPT || "Escribe un blog educativo sobre tecnología e inteligencia artificial",
  interval: process.env.DEFAULT_INTERVAL || "0 */2 * * *",
  isActive: process.env.DEFAULT_ACTIVE === 'true' || false,
  apiProvider: process.env.DEFAULT_PROVIDER || "gemini",
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  wordpressUrl: process.env.WORDPRESS_URL || '',
  wordpressUser: process.env.WORDPRESS_USER || '',
  wordpressPassword: process.env.WORDPRESS_PASSWORD || ''
};

let generatedBlogs = [];
let scheduledJob = null;

console.log('\nCONFIGURACIÓN CARGADA DESDE .env:');
console.log('========================================');
console.log(` Proveedor: ${config.apiProvider}`);
console.log(`Gemini API Key: ${config.geminiApiKey ? 'CONFIGURADA' : 'NO CONFIGURADA'}`);
console.log(`OpenAI API Key: ${config.openaiApiKey ? 'CONFIGURADA' : 'NO CONFIGURADA'}`);
console.log(`WordPress URL: ${config.wordpressUrl || 'NO CONFIGURADA'}`);
console.log(`WordPress User: ${config.wordpressUser || 'NO CONFIGURADA'}`);
console.log(`WordPress Pass: ${config.wordpressPassword ? 'CONFIGURADA' : 'NO CONFIGURADA'}`);
console.log('========================================\n');


// FUNCIONES DE GENERACIÓN DE CONTENIDO

async function generateWithOpenAI(prompt) {
  try {
    if (!config.openaiApiKey) {
      throw new Error('OpenAI API key no configurada en el archivo .env');
    }

    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: "Eres un escritor profesional de blogs en español. Genera contenido original, bien estructurado y de alta calidad. Incluye un título atractivo usando # en markdown."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        max_tokens: 2000,
        temperature: 0.8
      },
      {
        headers: {
          'Authorization': `Bearer ${config.openaiApiKey}`,
          'Content-Type': 'application/json'
        },
        timeout: 60000
      }
    );
    
    return response.data.choices[0].message.content;
  } catch (error) {
    console.error('❌ Error con OpenAI:', error.response?.data || error.message);
    throw new Error(`OpenAI Error: ${error.response?.data?.error?.message || error.message}`);
  }
}

async function generateWithGemini(prompt) {
  try {
    if (!config.geminiApiKey) {
      throw new Error('Gemini API key no configurada en el archivo .env');
    }
   
    const model = "Gemini 2.5 Flash";
    
    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${config.geminiApiKey}`,
      {
        contents: [{
          parts: [{
            text: `Eres un escritor profesional de blogs en español. Escribe contenido original, bien estructurado y de alta calidad.

Instrucciones específicas:
1. INICIA con un título atractivo usando # (ejemplo: # Mi Título)
2. Escribe en español neutro
3. Sé conversacional pero profesional
4. Usa subtítulos con ## para organizar
5. Incluye 3-5 puntos clave
6. Termina con una conclusión motivadora
7. NO uses emojis en el texto
8. Formato markdown simple

Tema específico del blog:
${prompt}

Genera un blog completo de 800-1200 palabras en formato markdown:`
          }]
        }],
        generationConfig: {
          temperature: 0.8,
          topK: 40,
          topP: 0.95,
          maxOutputTokens: 2048,
        },
        safetySettings: [
          {
            category: "HARM_CATEGORY_HARASSMENT",
            threshold: "BLOCK_NONE"
          },
          {
            category: "HARM_CATEGORY_HATE_SPEECH",
            threshold: "BLOCK_NONE"
          }
        ]
      },
      {
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 60000
      }
    );
    
    if (!response.data.candidates || response.data.candidates.length === 0) {
      throw new Error('Gemini no devolvió respuesta');
    }
    
    return response.data.candidates[0].content.parts[0].text;
  } catch (error) {
    console.error('❌ Error con Gemini:', error.response?.data || error.message);
    throw new Error(`Gemini Error: ${error.response?.data?.error?.message || error.message}`);
  }
}

// FUNCIÓN PARA PUBLICAR EN WORDPRESS - ACTUALIZADA
async function publishToWordPress(title, content) {
  try {
    if (!config.wordpressUrl) {
      throw new Error('WORDPRESS_URL no configurado en .env');
    }
    
    if (!config.wordpressUser) {
      throw new Error('WORDPRESS_USER no configurado en .env');
    }
    
    if (!config.wordpressPassword) {
      throw new Error('WORDPRESS_PASSWORD no configurado en .env');
    }

    console.log(`Conectando a WordPress: ${config.wordpressUrl}`);
    console.log(` Usuario: ${config.wordpressUser}`);
    
    const auth = Buffer.from(`${config.wordpressUser}:${config.wordpressPassword}`).toString('base64');
    
    // Convertir markdown a HTML 
    let htmlContent = content;
    
    // Procesar encabezados
    htmlContent = htmlContent.replace(/^# (.+)$/gm, '<h1>$1</h1>');
    htmlContent = htmlContent.replace(/^## (.+)$/gm, '<h2>$1</h2>');
    htmlContent = htmlContent.replace(/^### (.+)$/gm, '<h3>$1</h3>');
    
    // Procesar negritas y cursivas
    htmlContent = htmlContent.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    htmlContent = htmlContent.replace(/\*(.+?)\*/g, '<em>$1</em>');
    
    // Dividir en párrafos
    const paragraphs = htmlContent.split(/\n\n+/);
    htmlContent = paragraphs.map(p => {
      p = p.trim();
      if (!p) return '';
      // Si ya es un encabezado, dejarlo como está
      if (p.startsWith('<h')) {
        return p;
      }
      // Si es una lista, formatearla
      if (p.match(/^[-*•]\s/)) {
        const listItems = p.split('\n').filter(item => item.trim());
        const listHtml = listItems.map(item => 
          `<li>${item.replace(/^[-*•]\s*/, '').trim()}</li>`
        ).join('');
        return `<ul>${listHtml}</ul>`;
      }
      // Convertir saltos de línea simples a <br> dentro del párrafo
      return `<p>${p.replace(/\n/g, '<br>')}</p>`;
    }).filter(p => p).join('\n');

    console.log('📤 Enviando a WordPress API...');
    
    const response = await axios.post(
      `${config.wordpressUrl}/wp-json/wp/v2/posts`,
      {
        title: title,
        content: htmlContent,
        status: 'draft',  
        excerpt: content.substring(0, 150) + '...',
        author: 1,
        categories: [1] 
      },
      {
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        timeout: 120000 
      }
    );
    
    console.log(` WordPress respondió: ID ${response.data.id}`);
    console.log(`Título: ${response.data.title.rendered}`);
    console.log(`Enlace: ${response.data.link}`);
    
    return response.data;
  } catch (error) {
    console.error('Error detallado de WordPress:');
    console.error('  Mensaje:', error.message);
    console.error('  URL:', error.config?.url);
    console.error('  Método:', error.config?.method);
    console.error('  Status:', error.response?.status);
    console.error('  Data:', error.response?.data);
    
    if (error.code === 'ECONNREFUSED') {
      throw new Error(`No se puede conectar a WordPress en ${config.wordpressUrl}. Verifica la URL y que el sitio esté activo.`);
    } else if (error.response?.status === 401 || error.response?.status === 403) {
      throw new Error('Autenticación fallida. Verifica el usuario y contraseña de aplicación.');
    } else if (error.response?.status === 404) {
      throw new Error('REST API no encontrada. Asegúrate de que WordPress tenga la REST API habilitada.');
    } else if (error.code === 'ECONNABORTED') {
      throw new Error('Timeout al conectar con WordPress. El servidor está tardando demasiado en responder.');
    }
    
    throw new Error(`WordPress Error: ${error.response?.data?.message || error.message}`);
  }
}



async function generateAndPublishBlog() {
  console.log('\n' + '='.repeat(60));
  console.log('🤖 INICIANDO GENERACIÓN DE BLOG');
  console.log('='.repeat(60));
  
  try {
    // Validar configuración básica
    console.log('Validando configuración...');
    
    if (!config.wordpressUrl) {
      throw new Error('WORDPRESS_URL no configurado en .env');
    }
    
    if (!config.wordpressUser) {
      throw new Error('WORDPRESS_USER no configurado en .env');
    }
    
    if (!config.wordpressPassword) {
      throw new Error('WORDPRESS_PASSWORD no configurado en .env');
    }
    
    if (config.apiProvider === 'gemini' && !config.geminiApiKey) {
      throw new Error('GEMINI_API_KEY no configurada en .env');
    }
    
    if (config.apiProvider === 'openai' && !config.openaiApiKey) {
      throw new Error('OPENAI_API_KEY no configurada en .env');
    }
    
    console.log('Configuración validada correctamente');
    console.log(`Generando con: ${config.apiProvider.toUpperCase()}`);
    console.log(`Prompt: "${config.prompt.substring(0, 80)}..."`);
    
    const startTime = Date.now();
    let content;
    
    // Generar contenido
    console.log('Generando contenido con IA...');
    if (config.apiProvider === 'openai') {
      content = await generateWithOpenAI(config.prompt);
    } else {
      content = await generateWithGemini(config.prompt);
    }
    
    const generationTime = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`Contenido generado en ${generationTime}s (${content.length} caracteres)`);
    
    // Extraer título
    const lines = content.split('\n').filter(line => line.trim());
    let title = `Blog generado - ${new Date().toLocaleDateString()}`;
    
    for (let line of lines) {
      const cleanLine = line.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim();
      if (cleanLine.length > 10 && cleanLine.length < 100 && !cleanLine.includes('```')) {
        title = cleanLine;
        break;
      }
    }
    
    console.log(`Título extraído: "${title}"`);
    
    // Publicar en WordPress
    console.log('Publicando en WordPress...');
    const wpPost = await publishToWordPress(title, content);
    
    // Guardar registro
    const blog = {
      id: Date.now(),
      title: title,
      excerpt: content.substring(0, 200) + '...',
      createdAt: new Date().toISOString(),
      wordpressId: wpPost.id,
      wordpressLink: wpPost.link,
      status: wpPost.status,
      provider: config.apiProvider
    };
    
    generatedBlogs.unshift(blog);
    
    // Mantener solo los últimos 50 registros
    if (generatedBlogs.length > 50) {
      generatedBlogs = generatedBlogs.slice(0, 50);
    }
    
    console.log('BLOG PUBLICADO EXITOSAMENTE!');
    console.log(`Enlace: ${wpPost.link}`);
    console.log(`Estado: ${wpPost.status} | ID: ${wpPost.id}`);
    console.log('='.repeat(60));
    console.log('');
    
    return blog;
  } catch (error) {
    console.error('\n❌ ERROR EN GENERACIÓN:');
    console.error('='.repeat(60));
    console.error(error.message);
    console.error('='.repeat(60));
    console.error('');
    throw error;
  }
}

// PROGRAMACIÓN (CRON JOBS)


function updateSchedule() {
  if (scheduledJob) {
    scheduledJob.stop();
    scheduledJob = null;
    console.log('Scheduler detenido');
  }
  
  // Iniciar nuevo job si está activo
  if (config.isActive && config.wordpressUrl) {
    try {
      scheduledJob = cron.schedule(config.interval, () => {
        console.log(` Ejecución programada (${new Date().toLocaleString()})`);
        generateAndPublishBlog().catch(err => {
          console.error(' Error en generación programada:', err.message);
        });
      });
      
      console.log('');
      console.log('SCHEDULER ACTIVADO');
      console.log(`Frecuencia: ${config.interval}`);
      console.log(`Proveedor: ${config.apiProvider.toUpperCase()}`);
      console.log('');
    } catch (error) {
      console.error('Error configurando scheduler:', error.message);
    }
  }
}


// ENDPOINTS DE LA API


// Health check mejorado
app.get('/', (req, res) => {
  res.json({
    status: 'online',
    version: '2.1.0',
    service: 'AI Blog Generator API',
    config: {
      isActive: config.isActive,
      provider: config.apiProvider,
      hasWordPress: !!(config.wordpressUrl && config.wordpressUser && config.wordpressPassword)
    },
    server: {
      geminiKey: config.geminiApiKey ? ' Configurada' : ' No configurada',
      openaiKey: config.openaiApiKey ? 'Configurada' : ' No configurada',
      wordpressUrl: config.wordpressUrl ? ' ' + config.wordpressUrl : ' No configurada',
      wordpressUser: config.wordpressUser ? ' Configurado' : ' No configurado'
    }
  });
});

// Test de conexión a WordPress detallado
app.post('/api/test-wp-connection', async (req, res) => {
  try {
    console.log('Probando conexión a WordPress...');
    
    if (!config.wordpressUrl || !config.wordpressUser || !config.wordpressPassword) {
      return res.status(400).json({
        success: false,
        error: 'Configuración de WordPress incompleta en .env'
      });
    }
    
    const auth = Buffer.from(`${config.wordpressUser}:${config.wordpressPassword}`).toString('base64');
    
    console.log(`Probando URL: ${config.wordpressUrl}`);
    
    // Probar conexión básica al sitio
    let siteResponse;
    try {
      siteResponse = await axios.get(config.wordpressUrl, { timeout: 10000 });
    } catch (siteError) {
      return res.status(500).json({
        success: false,
        error: `No se puede acceder a ${config.wordpressUrl}`,
        details: siteError.message
      });
    }
    
    // Probar REST API
    console.log('Probando REST API...');
    let apiResponse;
    try {
      apiResponse = await axios.get(`${config.wordpressUrl}/wp-json`, { timeout: 10000 });
    } catch (apiError) {
      return res.status(500).json({
        success: false,
        error: 'REST API no disponible',
        details: apiError.response?.data || apiError.message
      });
    }
    
    // Probar autenticación
    console.log('Probando autenticación...');
    let authResponse;
    try {
      authResponse = await axios.get(
        `${config.wordpressUrl}/wp-json/wp/v2/users/me`,
        {
          headers: { 
            'Authorization': `Basic ${auth}`,
            'Accept': 'application/json'
          },
          timeout: 15000
        }
      );
    } catch (authError) {
      return res.status(500).json({
        success: false,
        error: 'Autenticación fallida',
        details: {
          status: authError.response?.status,
          message: authError.response?.data?.message || authError.message
        }
      });
    }
    
    res.json({
      success: true,
      message: 'Conexión exitosa a WordPress',
      tests: {
        siteAccessible: true,
        restApiEnabled: true,
        authenticationValid: true,
        user: authResponse.data.name,
        role: authResponse.data.capabilities,
        postPermissions: authResponse.data.capabilities?.edit_posts || false,
        publishPermissions: authResponse.data.capabilities?.publish_posts || false
      },
      urls: {
        site: config.wordpressUrl,
        api: `${config.wordpressUrl}/wp-json`,
        postsEndpoint: `${config.wordpressUrl}/wp-json/wp/v2/posts`
      }
    });
  } catch (error) {
    console.error('❌ Error en prueba de conexión:', error.message);
    res.status(500).json({
      success: false,
      error: 'Error inesperado en la prueba de conexión',
      details: error.message
    });
  }
});

// Obtener configuración actual
app.get('/api/config', (req, res) => {
  const safeConfig = { ...config };
  
  // No enviar información sensible al cliente
  safeConfig.geminiApiKey = config.geminiApiKey ? '***configurada***' : '';
  safeConfig.openaiApiKey = config.openaiApiKey ? '***configurada***' : '';
  safeConfig.wordpressPassword = config.wordpressPassword ? '***configurada***' : '';
  
  res.json({
    success: true,
    config: safeConfig,
    serverInfo: {
      geminiConfigured: !!config.geminiApiKey,
      openaiConfigured: !!config.openaiApiKey,
      wordpressConfigured: !!(config.wordpressUrl && config.wordpressUser && config.wordpressPassword)
    }
  });
});

// Actualizar configuración desde WordPress
app.post('/api/config', (req, res) => {
  try {
    const {
      prompt,
      interval,
      isActive,
      apiProvider
    } = req.body;
    
    console.log(' Recibiendo nueva configuración desde WordPress...');
    
    // Validar proveedor
    if (apiProvider === 'gemini' && !config.geminiApiKey) {
      throw new Error('Gemini API key no configurada en el archivo .env');
    }
    
    if (apiProvider === 'openai' && !config.openaiApiKey) {
      throw new Error('OpenAI API key no configurada en el archivo .env');
    }
    
    // Actualizar configuración
    if (prompt !== undefined) config.prompt = prompt;
    if (interval !== undefined) config.interval = interval;
    if (isActive !== undefined) config.isActive = isActive;
    if (apiProvider !== undefined) config.apiProvider = apiProvider;
    
    // Actualizar scheduler
    updateSchedule();
    
    console.log('Configuración actualizada desde WordPress:');
    console.log(`   Proveedor: ${config.apiProvider}`);
    console.log(`   Prompt: ${config.prompt.substring(0, 50)}...`);
    console.log(`   Intervalo: ${config.interval}`);
    console.log(`   Activo: ${config.isActive}`);
    
    res.json({
      success: true,
      message: 'Configuración actualizada exitosamente',
      note: 'Usando API keys y credenciales de WordPress desde el archivo .env'
    });
  } catch (error) {
    console.error('Error al actualizar configuración:', error.message);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Generar blog manualmente
app.post('/api/generate', async (req, res) => {
  try {
    console.log('SOLICITUD DE GENERACIÓN MANUAL');
    const blog = await generateAndPublishBlog();
    
    res.json({
      success: true,
      message: 'Blog generado exitosamente',
      blog: blog
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Obtener lista de blogs generados
app.get('/api/blogs', (req, res) => {
  res.json({
    success: true,
    blogs: generatedBlogs,
    total: generatedBlogs.length
  });
});

// Obtener estadísticas
app.get('/api/stats', (req, res) => {
  res.json({
    success: true,
    stats: {
      totalBlogs: generatedBlogs.length,
      isActive: config.isActive,
      lastGenerated: generatedBlogs.length > 0 ? generatedBlogs[0].createdAt : null,
      apiProvider: config.apiProvider,
      hasWordPressConfig: !!(config.wordpressUrl && config.wordpressUser && config.wordpressPassword),
      hasApiKeys: !!(config.geminiApiKey || config.openaiApiKey)
    }
  });
});


// INICIAR SERVIDOR


const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor ejecutándose en: http://localhost:${PORT}`);
  console.log(`   Puerto: ${PORT}`);
  console.log(`   Proveedor activo: ${config.apiProvider.toUpperCase()}`);
  console.log(`   WordPress: ${config.wordpressUrl ? ' CONECTADO' : ' NO CONFIGURADO'}`);
  console.log('');
  // console.log(' ENDPOINTS DISPONIBLES:');
  // console.log('   GET  /                      - Health check');
  // console.log('   GET  /api/config            - Obtener configuración');
  // console.log('   POST /api/config            - Guardar configuración');
  // console.log('   POST /api/generate          - Generar blog ahora');
  // console.log('   GET  /api/blogs             - Listar blogs');
  // console.log('   GET  /api/stats             - Estadísticas');
  // console.log('   POST /api/test-wp-connection - Test WordPress detallado');
 
  
  // Iniciar scheduler si está activo
  updateSchedule();
});