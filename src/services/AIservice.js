const axios = require('axios');

class AIService {
  constructor() {
    this.geminiKey = process.env.GEMINI_API_KEY;
    this.maxRetries = 3;
    this.retryDelay = 2000;
  }

  async generateContent(prompt, provider = 'gemini', tone = 'profesional') {
    try {
      console.log('\n ===== GENERANDO CONTENIDO CON IA =====');
      console.log(' Prompt:', prompt);
      console.log('  Tono:', tone);

      // Validaciones
      if (!this.geminiKey) {
        throw new Error('  GEMINI_API_KEY no configurada');
      }

      if (!prompt || prompt.trim().length < 3) {
        throw new Error('El prompt debe tener al menos 3 caracteres');
      }

      const cleanPrompt = this.cleanPrompt(prompt);
      console.log('🧹 Prompt limpio:', cleanPrompt);

      // Generar con IA REAL (con reintentos)
      const content = await this.generateWithRetry(cleanPrompt, tone);
      
      if (!content || content.length < 300) {
        throw new Error('La IA devolvió contenido demasiado corto');
      }

      console.log('Contenido generado exitosamente');
      console.log(' Longitud:', content.length, 'caracteres');
      console.log(' Tiene <h1>?', content.includes('<h1>'));
      
      return content;

    } catch (error) {
      console.error('\n💥 ERROR CON IA:', error.message);
      
      // SIEMPRE lanzar error - NO generar contenido falso
      throw new Error(`Error de IA: ${error.message}`);
    }
  }

  // ========================
  // GEMINI API CON REINTENTOS
  // ========================
  async generateWithRetry(prompt, tone, retryCount = 0) {
    try {
      console.log(`Intento ${retryCount + 1} de ${this.maxRetries + 1}`);
      
      // Usar el modelo que SÍ funciona (gemini-2.5-flash)
      const model = 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${this.geminiKey}`;
      
      console.log(' Modelo:', model);
      console.log(' URL:', url.substring(0, 80) + '...');

      const systemPrompt = this.getOptimizedPrompt(prompt, tone);
      console.log(' Prompt length:', systemPrompt.length);

      const requestBody = {
        contents: [{
          role: "user",
          parts: [{ text: systemPrompt }]
        }],
        generationConfig: {
          temperature: 0.8,
          maxOutputTokens: 4000,  // Aumentado para contenido más largo
          topP: 0.95,
          topK: 40
        }
      };

      console.log(' Enviando solicitud...');
      const response = await axios.post(url, requestBody, {
        timeout: 45000,  // 45 segundos
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      });

      console.log(' Respuesta recibida (Status:', response.status, ')');
      
      const text = response?.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      
      if (!text) {
        console.error(' Gemini devolvió respuesta vacía');
        console.error('Respuesta completa:', JSON.stringify(response.data, null, 2));
        throw new Error('Respuesta vacía de la API');
      }

      console.log(' Longitud respuesta:', text.length, 'caracteres');
      console.log('Primeros 150 chars:', text.substring(0, 150).replace(/\n/g, ' ') + '...');

      // Validar que tenga HTML básico
      if (!this.isValidHTML(text)) {
        console.warn('  La IA no devolvió HTML válido, formateando...');
        return this.formatAsHTML(text, prompt);
      }

      return text;

    } catch (error) {
      // Verificar si es un error recuperable
      const isRetryableError = 
        error.response?.status === 503 || // Model overloaded
        error.response?.status === 429 || // Rate limit
        error.response?.status === 500 || // Server error
        error.code === 'ECONNABORTED';    // Timeout
      
      if (isRetryableError && retryCount < this.maxRetries) {
        console.log(` Error recuperable (${error.response?.status || error.code}). Reintentando en ${this.retryDelay/1000} segundos...`);
        await this.sleep(this.retryDelay);
        return this.generateWithRetry(prompt, tone, retryCount + 1);
      }
      
      // Lanzar error si no es recuperable
      throw error;
    }
  }

  // ========================
  // FUNCIONES AUXILIARES
  // ========================
  getOptimizedPrompt(prompt, tone) {
  const tones = {
    profesional: "profesional, claro y confiable",
    informal: "cercano, natural y amigable",
    persuasivo: "convincente y orientado a la acción",
    educativo: "didáctico y fácil de entender",
    inspirador: "motivacional y positivo"
  };

  const selectedTone = tones[tone] || tones.profesional;

  return `Eres un redactor experto en blogs para WordPress.

TEMA: "${prompt}"
TONO: ${selectedTone}

INSTRUCCIONES IMPORTANTES:
- Devuelve SOLO HTML (sin <html>, <head> ni <body>)
- Compatible con cualquier tema de WordPress
- Usa etiquetas semánticas estándar
- No uses estilos inline ni <style>
- Usa clases genéricas reutilizables

ESTRUCTURA OBLIGATORIA:

<article class="wp-blog">

<h1>Título atractivo sobre "${prompt}"</h1>

<p>Introducción clara y llamativa.</p>

<h2>Primera sección</h2>
<p>Contenido útil.</p>

<h2>Segunda sección</h2>
<ul>
  <li>Punto clave</li>
  <li>Otro punto</li>
</ul>

<blockquote>Frase destacada o reflexión importante.</blockquote>

<h2>Tercera sección</h2>
<p>Ejemplo práctico.</p>

<div class="wp-cta">
  <strong>Llamado a la acción claro</strong>
</div>

</article>

REGLAS:
- Mínimo 800 palabras
- Contenido útil, realista y original
- No uses Markdown
- No incluyas metadatos
- No incluyas fechas
- No repitas el título

Comienza directamente con <article>.`;
}


  cleanPrompt(prompt) {
    let cleaned = prompt
      .replace(/^(haz|crea|escribe|genera|redacta)\s+(un|una|el|la)?\s*(blog|artículo|contenido|texto)\s+(sobre|de|acerca de)\s*/i, '')
      .trim();
    
    if (!cleaned || cleaned.length < 3) {
      cleaned = prompt.trim();
    }
    
    // Capitalizar primera letra
    if (cleaned.length > 0) {
      cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
    
    return cleaned;
  }

  isValidHTML(text) {
    return text.includes('<h1>') && 
           text.includes('</h1>') && 
           text.includes('<p>') &&
           text.length > 300;
  }

  formatAsHTML(text, originalPrompt) {
    // Si la IA devolvió texto sin HTML, crear estructura básica
    const title = this.generateTitle(originalPrompt);
    const paragraphs = text.split('\n\n').filter(p => p.trim().length > 20);
    
    let html = `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title}</title>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; max-width: 800px; margin: 0 auto; padding: 20px; }
        h1 { color: #2c3e50; border-bottom: 2px solid #3498db; padding-bottom: 10px; }
        h2 { color: #34495e; margin-top: 30px; }
        p { margin-bottom: 15px; }
        .cta { background: #f8f9fa; padding: 20px; border-radius: 5px; margin-top: 30px; }
    </style>
</head>
<body>
    <article class="blog-post">
        <h1>${title}</h1>`;
    
    paragraphs.forEach((para, index) => {
      if (index === 0) {
        html += `\n        <p>${para}</p>`;
      } else if (index < 4) {
        html += `\n        <h2>Sección ${index}</h2>\n        <p>${para}</p>`;
      } else {
        html += `\n        <p>${para}</p>`;
      }
    });
    
    html += `
        <h2>Conclusión</h2>
        <p>Este artículo ha explorado "${originalPrompt}" y sus aspectos más relevantes.</p>
        
        <div class="cta">
            <p><strong>¿Te gustó este contenido?</strong> Compártelo en tus redes sociales.</p>
        </div>
    </article>
</body>
</html>`;
    
    return html;
  }

  generateTitle(prompt) {
    const promptLower = prompt.toLowerCase();
    
    if (promptLower.includes('luis miguel')) {
      return 'Luis Miguel: El Sol de México y su Legado Musical';
    }
    
    if (promptLower.includes('fuerza regida') && promptLower.includes('deble')) {
      return 'Fuerza Regida vs Deble P Records: El Conflicto que Conmocionó la Música Regional';
    }
    
    if (promptLower.includes('ut cancun') || promptLower.includes('ut cancún')) {
      return 'UT Cancún: Excelencia Educativa en el Corazón del Caribe Mexicano';
    }
    
    return prompt.charAt(0).toUpperCase() + prompt.slice(1) + ': Guía Completa';
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  extractTitle(content) {
    const h1Match = content.match(/<h1[^>]*>(.*?)<\/h1>/i);
    if (h1Match && h1Match[1]) {
      return h1Match[1].replace(/<[^>]*>/g, '').trim();
    }
    
    const titleMatch = content.match(/<title[^>]*>(.*?)<\/title>/i);
    if (titleMatch && titleMatch[1]) {
      return titleMatch[1].trim();
    }
    
    const textWithoutTags = content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const firstSentence = textWithoutTags.split('.')[0];
    if (firstSentence && firstSentence.length > 10) {
      return firstSentence.substring(0, 100).trim();
    }
    
    return "Blog Generado";
  }
}

module.exports = new AIService();