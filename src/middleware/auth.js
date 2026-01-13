const jwt = require('jsonwebtoken');

function authenticateAdmin(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'Token requerido' });
  }
  
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Token inválido' });
  }
}

function authenticateClient(req, res, next) {
  try {
    const apiKey = req.headers['x-api-key'] || req.query.api_key;
    
    console.log('🔑 Autenticando cliente. API Key recibida:', 
      apiKey ? apiKey.substring(0, 10) + '...' : 'NO HAY API KEY');
    
    if (!apiKey) {
      console.error('  Error: No se proporcionó API Key');
      return res.status(401).json({ 
        success: false,
        error: 'API key requerida' 
      });
    }
    
    // Limpiar API Key
    const cleanApiKey = apiKey.replace(/^Bearer\s+/i, '');
    
    // Verificar API key en base de datos
    const Client = require('../models/Client');
    
    Client.findByApiKey(cleanApiKey).then(client => {
      console.log(' Resultado de búsqueda:', 
        client ? `Cliente encontrado: ${client.client_id}` : 'Cliente NO encontrado');
      
      if (!client) {
        console.error('  Error: API key no encontrada en base de datos');
        return res.status(401).json({ 
          success: false,
          error: 'API key inválida' 
        });
      }
      
      if (client.status !== 'active') {
        console.error('  Error: Cliente no activo. Estado:', client.status);
        return res.status(403).json({ 
          success: false,
          error: 'Cuenta bloqueada o inactiva' 
        });
      }
      
      console.log('  Cliente autenticado exitosamente:', {
        client_id: client.client_id,
        site_name: client.site_name,
        status: client.status
      });
      
      req.client = client;
      next();
    }).catch(error => {
      console.error(' Error en authenticateClient:', error);
      res.status(500).json({ 
        success: false,
        error: 'Error de autenticación: ' + error.message 
      });
    });
  } catch (error) {
    console.error('Error general en authenticateClient:', error);
    res.status(500).json({ 
      success: false,
      error: 'Error de autenticación: ' + error.message 
    });
  }
}

module.exports = { authenticateAdmin, authenticateClient };