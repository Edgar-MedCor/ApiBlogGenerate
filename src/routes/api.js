const express = require('express');
const router = express.Router();
const apiController = require('../controllers/apiController');
const { authenticateClient } = require('../middleware/auth');

// Ruta para que el cliente pruebe conexión
router.get('/client/test', authenticateClient, apiController.testConnection);

// Ruta para que el cliente guarde sus credenciales WordPress
router.post('/client/config', authenticateClient, apiController.saveClientConfig);

// Ruta para que el cliente obtenga su dashboard
router.get('/client/dashboard', authenticateClient, apiController.getDashboard);

// Ruta para que el sistema genere blogs automáticamente
router.post('/client/generate', authenticateClient, apiController.generateBlog);

// Ruta para registro automático (cuando instala plugin)
router.post('/register', apiController.register);

module.exports = router;