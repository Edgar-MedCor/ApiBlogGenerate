-- Tabla de clientes
CREATE TABLE clients (
    id SERIAL PRIMARY KEY,
    client_id VARCHAR(50) UNIQUE NOT NULL,
    site_url VARCHAR(500) UNIQUE NOT NULL,
    site_name VARCHAR(200) NOT NULL,
    api_key VARCHAR(100) UNIQUE NOT NULL,
    status VARCHAR(20) DEFAULT 'active',
    plan VARCHAR(20) DEFAULT 'free',
    
    -- Configuración ADMIN
    admin_config JSONB DEFAULT '{
        "frequency": "daily",
        "schedule_time": "09:00",
        "tone": "profesional",
        "category": 1,
        "tags": ["ai", "automatico"],
        "post_status": "draft"
    }',
    
    -- Configuración CLIENTE
    client_config JSONB DEFAULT '{
        "custom_prompt": "",
        "language": "es",
        "wp_configured": false
    }',
    
    -- Credenciales WordPress
    wp_username VARCHAR(100),
    wp_password TEXT,
    
    -- Métricas
    stats JSONB DEFAULT '{
        "total_blogs": 0,
        "monthly_blogs": 0,
        "weekly_blogs": 0,
        "today_blogs": 0,
        "total_words": 0,
        "average_words": 0,
        "success_rate": 100,
        "last_7_days": [0,0,0,0,0,0,0]
    }',
    
    -- Timestamps
    first_blog_date TIMESTAMP,
    last_generated TIMESTAMP,
    last_success TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Tabla de blogs
CREATE TABLE blogs (
    id SERIAL PRIMARY KEY,
    client_id VARCHAR(50) REFERENCES clients(client_id) ON DELETE CASCADE,
    title VARCHAR(500) NOT NULL,
    excerpt TEXT,
    content_preview TEXT,
    prompt_used TEXT,
    wp_post_id INTEGER,
    wp_link VARCHAR(500),
    status VARCHAR(20) DEFAULT 'draft',
    word_count INTEGER,
    generation_time INTEGER,
    ai_provider VARCHAR(20),
    ai_model VARCHAR(50),
    tokens_used INTEGER,
    scheduled_for TIMESTAMP,
    generated_at TIMESTAMP DEFAULT NOW(),
    published_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Tabla de logs
CREATE TABLE logs (
    id SERIAL PRIMARY KEY,
    action VARCHAR(50) NOT NULL,
    client_id VARCHAR(50),
    details JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Índices
CREATE INDEX idx_clients_api_key ON clients(api_key);
CREATE INDEX idx_clients_status ON clients(status);
CREATE INDEX idx_blogs_client_id ON blogs(client_id);
CREATE INDEX idx_blogs_generated_at ON blogs(generated_at DESC);
CREATE INDEX idx_logs_created_at ON logs(created_at DESC);

-- Insertar admin por defecto (solo para pruebas)
INSERT INTO clients (client_id, site_url, site_name, api_key, status, plan) 
VALUES (
    'admin_master',
    'https://admin.dashboard',
    'Admin Dashboard',
    'admin_key_' || gen_random_uuid(),
    'active',
    'enterprise'
) ON CONFLICT DO NOTHING;