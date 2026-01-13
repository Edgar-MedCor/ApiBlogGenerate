// verify-key.js
require('dotenv').config();
const axios = require('axios');

async function verifyAPIKey() {
  console.log('🔍 VERIFICANDO API KEY DE GEMINI');
  console.log('='.repeat(50));
  
  const key = process.env.GEMINI_API_KEY;
  
  if (!key) {
    console.error('  ERROR: No hay GEMINI_API_KEY en .env');
    console.log('\n📝 Agrega esta línea a tu .env:');
    console.log('GEMINI_API_KEY=tu_key_aqui');
    return;
  }
  
  console.log('🔑 Key encontrada:', key.substring(0, 15) + '...');
  console.log('Longitud:', key.length, 'caracteres');
  console.log('¿Comienza con AIza?:', key.startsWith('AIza') ? '  SI' : '  NO - PROBLEMA!');
  
  if (!key.startsWith('AIza')) {
    console.error('\n🔴 ERROR CRÍTICO: La key no tiene formato válido');
    console.error('Debe comenzar con "AIzaSy"');
    console.error('\n🔧 SOLUCIÓN: Obtén una NUEVA key en:');
    console.error('https://makersuite.google.com/app/apikey');
    return;
  }
  
  // Probar la key
  console.log('\n🧪 Probando conexión con Gemini API...');
  
  // Probar endpoint de listar modelos primero
  try {
    const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`;
    const listResponse = await axios.get(listUrl, { timeout: 10000 });
    
    const models = listResponse.data.models || [];
    console.log(`  Key VÁLIDA - ${models.length} modelos disponibles`);
    
    // Buscar modelos que soporten generateContent
    const generateModels = models.filter(m => 
      m.supportedGenerationMethods?.includes('generateContent')
    );
    
    if (generateModels.length > 0) {
      console.log(`📊 ${generateModels.length} modelos soportan generateContent:`);
      generateModels.slice(0, 3).forEach(model => {
        const name = model.name.split('/').pop();
        console.log(`   - ${name} (${model.displayName || 'Sin nombre'})`);
      });
      
      // Probar generación con el primer modelo
      const testModel = generateModels[0].name.split('/').pop();
      console.log(`\n🧪 Probando generación con: ${testModel}`);
      
      const generateUrl = `https://generativelanguage.googleapis.com/v1beta/models/${testModel}:generateContent?key=${key}`;
      
      const request = {
        contents: [{
          role: "user",
          parts: [{ text: "Escribe un párrafo sobre tecnología educativa." }]
        }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 100
        }
      };
      
      const generateResponse = await axios.post(generateUrl, request, { timeout: 15000 });
      const text = generateResponse?.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      
      if (text) {
        console.log('🎉 ¡TODO FUNCIONA PERFECTAMENTE!');
        console.log('Respuesta de prueba:', text);
        console.log('\n  Tu API Key está lista para usar.');
        console.log('\n📝 Para usar en tu proyecto:');
        console.log(`Modelo: ${testModel}`);
        console.log(`Versión: v1beta`);
      }
      
    } else {
      console.error('  No hay modelos que soporten generateContent');
    }
    
  } catch (error) {
    console.error('  ERROR probando la API Key:');
    
    if (error.response) {
      console.error('   Status:', error.response.status);
      console.error('   Mensaje:', error.response.data?.error?.message);
      
      if (error.response.status === 400 || error.response.status === 403) {
        console.error('\n🔴 TU API KEY ES INVÁLIDA O NO TIENE PERMISOS');
        console.error('\n🔧 PASOS PARA SOLUCIONAR:');
        console.error('1. Ve a: https://makersuite.google.com/app/apikey');
        console.error('2. Genera una NUEVA API Key');
        console.error('3. Copia la key COMPLETA (debe comenzar con AIzaSy...)');
        console.error('4. Abre tu archivo .env');
        console.error('5. Reemplaza la línea GEMINI_API_KEY con la nueva key');
        console.error('6. Guarda y vuelve a ejecutar esta prueba');
        
        console.error('\n⚠️  También verifica que la API esté habilitada:');
        console.error('https://console.cloud.google.com/apis/api/generativelanguage.googleapis.com');
      }
    } else {
      console.error('   Error:', error.message);
    }
  }
}

// Verificar variables de entorno
console.log('📁 Revisando archivo .env...');
const fs = require('fs');
try {
  const envContent = fs.readFileSync('.env', 'utf8');
  const hasKey = envContent.includes('GEMINI_API_KEY');
  console.log('¿Tiene GEMINI_API_KEY?:', hasKey ? '  SI' : '  NO');
} catch (e) {
  console.log('⚠️  No se pudo leer .env:', e.message);
}

console.log('\n' + '='.repeat(50));
verifyAPIKey().catch(console.error);