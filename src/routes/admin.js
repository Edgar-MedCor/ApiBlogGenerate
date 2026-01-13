const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authenticateAdmin } = require('../middleware/auth');

//  RUTAS PÚBLICAS
router.post('/login', adminController.login);

//  RUTAS PROTEGIDAS
router.get('/verify', authenticateAdmin, adminController.verifyToken);
router.get('/stats', authenticateAdmin, adminController.getStats);
router.get('/clients', authenticateAdmin, adminController.getClients);
router.get('/clients/:clientId', authenticateAdmin, adminController.getClientById);
router.post('/clients', authenticateAdmin, adminController.addClient);
router.put('/clients/:clientId/status', authenticateAdmin, adminController.toggleClientStatus);
router.put('/clients/:clientId/config', authenticateAdmin, adminController.updateClientConfig); //  NUEVA RUTA
router.post('/clients/:clientId/generate', authenticateAdmin, adminController.generateBlog);
router.get('/logs', authenticateAdmin, adminController.getLogs);
router.get('/clients/:clientId/categories', 
  authenticateAdmin, 
  adminController.getClientCategories
);

// routes/admin.js - Agregar estas rutas

// Obtener opciones de publicación de WordPress
router.get('/clients/:clientId/publishing-options', 
  authenticateAdmin, 
  adminController.getPublishingOptions
);

// Obtener páginas de WordPress (para probar conexión)
router.post('/wordpress/pages', authenticateAdmin, async (req, res) => {
  try {
    const { site_url, wp_user, wp_password, search } = req.body;
    
    if (!site_url || !wp_user || !wp_password) {
      return res.status(400).json({
        success: false,
        error: 'Datos incompletos'
      });
    }
    
    const wpService = require('../services/WordPressService');
    const result = await wpService.getPages(site_url, wp_user, wp_password, { search });
    
    if (result.success) {
      res.json({ success: true, pages: result.pages });
    } else {
      res.status(400).json({ success: false, error: result.error });
    }
    
  } catch (error) {
    console.error('Error obteniendo páginas:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Endpoint para forzar generación de blog (scheduler)
router.post('/scheduler/force-generate/:clientId', authenticateAdmin, async (req, res) => {
  try {
    const { clientId } = req.params;
    const schedulerService = require('../services/SchedulerService');
    const result = await schedulerService.forceGenerateForClient(clientId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Obtener estado del scheduler
router.get('/scheduler/status', authenticateAdmin, (req, res) => {
  const schedulerService = require('../services/SchedulerService');
  res.json({
    success: true,
    status: 'running',
    timestamp: new Date().toISOString(),
    scheduler: schedulerService
  });
});

module.exports = router;