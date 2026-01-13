// test-ai-direct.js
require('dotenv').config();
const AIService = require('./src/services/AIservice');

async function test() {
  console.log('🧪 PROBANDO IA DIRECTAMENTE');
  
  try {
    const content = await AIService.generateContent(
      'Haz un blog de Luis Miguel',
      'gemini',
      'informal'
    );
    
    console.log('\n  ÉXITO!');
    console.log('Longitud:', content.length);
    console.log('Título:', AIService.extractTitle(content));
    console.log('\nPrimeras 300 caracteres:');
    console.log(content.substring(0, 300));
    
  } catch (error) {
    console.error('\n  ERROR:', error.message);
  }
}

test();