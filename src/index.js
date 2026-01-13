require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');

// Auth
const { authenticateAdmin, authenticateClient } = require('./middleware/auth');

// Servicios
const schedulerService = require('./services/SchedulerService');
const WordPressService = require('./services/WordPressService');

const app = express();
const PORT = process.env.PORT || 3000;

// ======================
// MIDDLEWARE
// ======================
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:8080', 'http://task.local'],
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ======================
// RUTAS
// ======================
const adminRoutes = require('./routes/admin');
const apiRoutes = require('./routes/api');

app.use('/admin', adminRoutes);
app.use('/api/v1', apiRoutes);

// ======================
// ARCHIVOS ESTÁTICOS
// ======================
app.use(express.static(path.join(__dirname, '..', 'public')));

// ======================
// DASHBOARD ADMIN
// ======================
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'admin', 'index.html'));
});

// ======================
// SCHEDULER
// ======================
app.post('/admin/scheduler/force-generate/:clientId', authenticateAdmin, async (req, res) => {
  try {
    const { clientId } = req.params;
    const result = await schedulerService.forceGenerateForClient(clientId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/admin/scheduler/status', authenticateAdmin, (req, res) => {
  res.json({
    success: true,
    status: 'running',
    timestamp: new Date().toISOString(),
    message: 'Scheduler activo'
  });
});

// ======================
// WORDPRESS ENDPOINTS
// ======================

// Obtener páginas
app.post('/api/v1/wordpress/pages', authenticateClient, async (req, res) => {
  try {
    const { site_url, wp_user, wp_password } = req.body;

    if (!site_url || !wp_user || !wp_password) {
      return res.status(400).json({
        success: false,
        error: 'Datos incompletos'
      });
    }

    const result = await WordPressService.getPages(site_url, wp_user, wp_password);

    if (result.success) {
      res.json({ success: true, pages: result.pages });
    } else {
      res.status(400).json({ success: false, error: result.error });
    }

  } catch (error) {
    console.error('  Error obteniendo páginas:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
});

// Publicar en página específica
app.post('/api/v1/wordpress/publish-to-page', authenticateClient, async (req, res) => {
  try {
    const {
      site_url,
      wp_user,
      wp_password,
      blog_data,
      target_page_id,
      config = {}
    } = req.body;

    if (!site_url || !wp_user || !wp_password || !blog_data || !target_page_id) {
      return res.status(400).json({
        success: false,
        error: 'Datos incompletos'
      });
    }

    const result = await WordPressService.publishBlogToPage(
      site_url,
      wp_user,
      wp_password,
      blog_data,
      target_page_id,
      config
    );

    if (result.success) {
      res.json({
        success: true,
        message: result.message,
        page: result.page,
        blog: result.blog,
        config: result.config_used
      });
    } else {
      res.status(400).json({
        success: false,
        error: result.error,
        details: result.details
      });
    }

  } catch (error) {
    console.error('  Error publicando en página:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno del servidor'
    });
  }
});

// ======================
// HEALTH & ROOT
// ======================
app.get('/', (req, res) => {
  res.json({
    service: 'AI Blog Generator Pro',
    version: '1.0.0',
    status: 'running',
    timestamp: new Date().toISOString(),
    scheduler: 'active'
  });
});

app.get('/health', async (req, res) => {
  try {
    const db = require('./config/database');
    await db.query('SELECT 1');

    res.json({
      status: 'healthy',
      database: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'unhealthy',
      database: 'disconnected',
      error: error.message
    });
  }
});

// ======================
// 404
// ======================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Ruta no encontrada',
    path: req.path,
    method: req.method
  });
});

// ======================
// START SERVER
// ======================
app.listen(PORT, () => {
  console.log(`
🚀 AI Blog Generator Pro
📡 http://localhost:${PORT}
📊 Admin: /admin
📝 API: /api/v1
  `);

  console.log('⏳ Iniciando scheduler...');
  schedulerService.start();
  console.log('  Scheduler activo');
});
