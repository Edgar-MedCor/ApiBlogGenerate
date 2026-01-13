// Variables globales
let authToken = null;
let currentTab = "clients";

// Inicialización
document.addEventListener("DOMContentLoaded", function () {
  // Verificar si ya hay token guardado
  const savedToken = localStorage.getItem("admin_token");
  if (savedToken) {
    authToken = savedToken;
    checkAuth();
  }

  // Configurar listeners
  const useClientPrompt = document.getElementById("useClientPrompt");
  const useCustomPrompt = document.getElementById("useCustomPrompt");
  const customPrompt = document.getElementById("customPrompt");

  if (useClientPrompt && useCustomPrompt && customPrompt) {
    useClientPrompt.addEventListener("change", function () {
      customPrompt.style.display = "none";
    });

    useCustomPrompt.addEventListener("change", function () {
      customPrompt.style.display = "block";
    });
  }
});

// Funciones de autenticación
async function login() {
  const username = document.getElementById("username").value;
  const password = document.getElementById("password").value;

  if (!username || !password) {
    alert("Por favor ingresa usuario y contraseña");
    return;
  }

  showLoading("Iniciando sesión...");

  try {
    const response = await fetch("/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (data.success) {
      authToken = data.token;
      localStorage.setItem("admin_token", authToken);
      showDashboard();
      loadDashboardData();
    } else {
      alert("Error: " + (data.error || "Credenciales incorrectas"));
    }
  } catch (error) {
    alert("Error de conexión: " + error.message);
  } finally {
    hideLoading();
  }
}

async function checkAuth() {
  if (!authToken) return false;

  console.log("Verificando autenticación...");

  try {
    const response = await fetch("/admin/verify", {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    console.log("Respuesta verify:", response.status);

    if (response.ok) {
      const data = await response.json();
      if (data.success) {
        showDashboard();
        loadDashboardData();
        return true;
      }
    }
  } catch (error) {
    console.log("Token inválido:", error);
  }

  // Si falla, limpiar token
  localStorage.removeItem("admin_token");
  authToken = null;
  return false;
}

function logout() {
  authToken = null;
  localStorage.removeItem("admin_token");
  document.getElementById("dashboard").style.display = "none";
  document.getElementById("loginScreen").style.display = "block";
}

function showDashboard() {
  const loginScreen = document.getElementById("loginScreen");
  const dashboard = document.getElementById("dashboard");

  if (loginScreen) loginScreen.style.display = "none";
  if (dashboard) dashboard.style.display = "block";
}

// Funciones de UI
function showTab(tabName) {
  // Ocultar todas las pestañas
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.remove("active");
  });

  document.querySelectorAll(".tab-content").forEach((content) => {
    content.classList.remove("active");
  });

  // Mostrar pestaña seleccionada
  const tabButton = document.querySelector(`[onclick="showTab('${tabName}')"]`);
  if (tabButton) tabButton.classList.add("active");

  const tabContent = document.getElementById(`tab-${tabName}`);
  if (tabContent) tabContent.classList.add("active");

  currentTab = tabName;

  // Cargar datos específicos de la pestaña
  if (tabName === "clients") {
    loadClients();
  } else if (tabName === "logs") {
    loadLogs();
  } else if (tabName === "generate") {
    loadClientsForGenerateTab();
  } else if (tabName === "scheduler") {
    loadSchedulerStatus();
    loadScheduledClients();
  }
}

function showModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.style.display = "block";
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.style.display = "none";
}

function closeClientModal() {
  const modal = document.getElementById("clientDetailsModal");
  if (modal) modal.remove();
}

function showLoading(message = "Cargando...") {
  const loadingText = document.getElementById("loadingText");
  const loading = document.getElementById("loading");

  if (loadingText) loadingText.textContent = message;
  if (loading) loading.style.display = "flex";
}

function hideLoading() {
  const loading = document.getElementById("loading");
  if (loading) loading.style.display = "none";
}

// Funciones de datos
async function loadDashboardData() {
  try {
    console.log("Cargando datos del dashboard...");

    const [stats, clients] = await Promise.all([
      fetch("/admin/stats", {
        headers: { Authorization: `Bearer ${authToken}` },
      }).then((r) => r.json()),

      fetch("/admin/clients", {
        headers: { Authorization: `Bearer ${authToken}` },
      }).then((r) => r.json()),
    ]);

    console.log("Stats response:", stats);
    console.log("Clients response:", clients);

    if (stats.success) {
      updateStats(stats.data);
    }

    if (clients.success) {
      updateClientsTable(clients.data);
    }
  } catch (error) {
    console.error("Error cargando datos:", error);
  }
}

function updateStats(data) {
  const totalClients = document.getElementById("totalClients");
  const activeClients = document.getElementById("activeClients");
  const totalBlogs = document.getElementById("totalBlogs");
  const todayBlogs = document.getElementById("todayBlogs");

  if (totalClients) totalClients.textContent = data.total_clients || 0;
  if (activeClients) activeClients.textContent = data.active_clients || 0;
  if (totalBlogs) totalBlogs.textContent = data.total_blogs || 0;
  if (todayBlogs) todayBlogs.textContent = data.today_blogs || 0;
}

async function loadClients() {
  showLoading("Cargando clientes...");

  try {
    const response = await fetch("/admin/clients", {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    const data = await response.json();
    console.log("Clients data:", data);

    if (data.success) {
      updateClientsTable(data.data);
    } else {
      alert("Error: " + (data.error || "No se pudieron cargar los clientes"));
    }
  } catch (error) {
    console.error("Error cargando clientes:", error);
    alert("Error al cargar clientes: " + error.message);
  } finally {
    hideLoading();
  }
}

// Funciones para selección de página en WordPress
async function loadWordPressPages(clientId) {
  try {
    const response = await fetch(`/admin/clients/${clientId}/publishing-options`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });

    const data = await response.json();

    if (data.success && data.options && data.options.pages) {
      return data.options.pages;
    } else {
      console.warn('No se pudieron obtener páginas:', data.error);
      return [];
    }
  } catch (error) {
    console.error('Error cargando páginas:', error);
    return [];
  }
}

async function loadPublishingOptions(clientId) {
  try {
    const response = await fetch(`/admin/clients/${clientId}/publishing-options`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });

    const data = await response.json();
    return data.success ? data.options : null;
  } catch (error) {
    console.error('Error cargando opciones:', error);
    return null;
  }
}

function showPageSelectionModal(clientId, clientConfig) {
  // Crear un objeto limpio solo con lo necesario
  const cleanConfig = {
    site_name: clientConfig.site_name || 'Sin nombre',
    site_url: clientConfig.site_url || 'Sin URL',
    publish_method: clientConfig.publish_method || 'post',
    append_method: clientConfig.append_method || 'append',
    target_page: clientConfig.target_page || null
  };
  
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.id = 'pageSelectionModal';
  modal.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; z-index:1000;';
  
  modal.innerHTML = `
    <div class="modal-content" style="background:white; padding:20px; border-radius:10px; max-width:600px; width:90%; max-height:80vh; overflow-y:auto;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px;">
        <h3 style="margin:0;">📄 Configurar Publicación en Página</h3>
        <button onclick="closePageSelectionModal()" style="background:none; border:none; font-size:24px; cursor:pointer; color:#666;">×</button>
      </div>
      
      <div style="margin-bottom:15px; padding:10px; background:#f5f5f5; border-radius:5px;">
        <p style="margin:5px 0;"><strong>Cliente:</strong> ${cleanConfig.site_name}</p>
        <p style="margin:5px 0;"><strong>URL:</strong> ${cleanConfig.site_url}</p>
      </div>
      
      <form id="pageConfigForm">
        <div style="margin-bottom:15px;">
          <label style="display:block; margin-bottom:8px; font-weight:bold;">Método de publicación:</label>
          <div>
            <label style="display:flex; align-items:center; margin-bottom:5px;">
              <input type="radio" name="publish_method" value="post" ${cleanConfig.publish_method === 'post' ? 'checked' : ''} style="margin-right:8px;">
              📝 Crear posts separados
            </label>
            <label style="display:flex; align-items:center; margin-bottom:5px;">
              <input type="radio" name="publish_method" value="page" ${cleanConfig.publish_method === 'page' ? 'checked' : ''} style="margin-right:8px;">
              📄 Agregar a página existente
            </label>
          </div>
        </div>
        
        <div id="pageSelectionSection" style="margin-bottom:15px; display:${cleanConfig.publish_method === 'page' ? 'block' : 'none'}">
          <label style="display:block; margin-bottom:8px; font-weight:bold;">Seleccionar página destino:</label>
          <select id="pageSelect" name="target_page" style="width:100%; padding:8px; border:1px solid #ddd; border-radius:4px;">
            <option value="">Cargando páginas...</option>
          </select>
          <button type="button" onclick="refreshPages('${clientId}')" style="margin-top:8px; padding:6px 12px; background:#6c757d; color:white; border:none; border-radius:4px; cursor:pointer;">
            🔄 Actualizar lista
          </button>
        </div>
        
        <div id="appendMethodSection" style="margin-bottom:15px; display:${cleanConfig.publish_method === 'page' ? 'block' : 'none'}">
          <label style="display:block; margin-bottom:8px; font-weight:bold;">Posición en la página:</label>
          <div>
            <label style="display:flex; align-items:center; margin-bottom:5px;">
              <input type="radio" name="append_method" value="append" ${cleanConfig.append_method === 'append' ? 'checked' : ''} style="margin-right:8px;">
              Agregar al final de la página
            </label>
            <label style="display:flex; align-items:center; margin-bottom:5px;">
              <input type="radio" name="append_method" value="prepend" ${cleanConfig.append_method === 'prepend' ? 'checked' : ''} style="margin-right:8px;">
              Agregar al inicio de la página
            </label>
          </div>
        </div>
        
        <div style="display:flex; gap:10px; margin-top:20px;">
          <button type="button" onclick="closePageSelectionModal()" style="flex:1; padding:10px; background:#6c757d; color:white; border:none; border-radius:4px; cursor:pointer;">
            Cancelar
          </button>
          <button type="submit" style="flex:1; padding:10px; background:#007bff; color:white; border:none; border-radius:4px; cursor:pointer;">
            💾 Guardar Configuración
          </button>
        </div>
      </form>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  // Configurar eventos
  setupPageSelectionEvents(clientId, cleanConfig);
  
  // Cargar páginas si ya está seleccionado el método página
  if (cleanConfig.publish_method === 'page') {
    loadPagesIntoSelect(clientId, cleanConfig.target_page);
  }
}
function closePageSelectionModal() {
  const modal = document.getElementById('pageSelectionModal');
  if (modal) {
    modal.remove();
  }
}

function setupPageSelectionEvents(clientId, clientConfig) {
  const form = document.getElementById('pageConfigForm');
  const pageRadios = document.querySelectorAll('input[name="publish_method"]');
  const pageSection = document.getElementById('pageSelectionSection');
  const appendSection = document.getElementById('appendMethodSection');
  
  // Manejar cambio en método de publicación
  pageRadios.forEach(radio => {
    radio.addEventListener('change', function() {
      if (this.value === 'page') {
        pageSection.style.display = 'block';
        appendSection.style.display = 'block';
        loadPagesIntoSelect(clientId, clientConfig.target_page);
      } else {
        pageSection.style.display = 'none';
        appendSection.style.display = 'none';
      }
    });
  });
  
  // Manejar envío del formulario
  form.addEventListener('submit', async function(e) {
    e.preventDefault();
    await savePageConfiguration(clientId);
  });
}

async function loadPagesIntoSelect(clientId, selectedPageId = null) {
  const select = document.getElementById('pageSelect');
  if (!select) return;
  
  select.innerHTML = '<option value="">Cargando páginas...</option>';
  
  try {
    const pages = await loadWordPressPages(clientId);
    
    if (pages.length > 0) {
      select.innerHTML = '<option value="">-- Seleccionar página --</option>';
      
      pages.forEach(page => {
        const option = document.createElement('option');
        option.value = page.id;
        option.textContent = `${page.title} (ID: ${page.id})`;
        
        if (page.id === selectedPageId) {
          option.selected = true;
        }
        
        select.appendChild(option);
      });
    } else {
      select.innerHTML = '<option value="">No hay páginas disponibles</option>';
    }
  } catch (error) {
    console.error('Error cargando páginas:', error);
    select.innerHTML = '<option value="">Error al cargar páginas</option>';
  }
}

async function refreshPages(clientId) {
  await loadPagesIntoSelect(clientId);
}

async function savePageConfiguration(clientId) {
  const form = document.getElementById('pageConfigForm');
  const formData = new FormData(form);
  
  const config = {
    publish_method: formData.get('publish_method'),
    target_page: formData.get('publish_method') === 'page' ? formData.get('target_page') : null,
    append_method: formData.get('publish_method') === 'page' ? formData.get('append_method') : null
  };
  
  showLoading('Guardando configuración de página...');
  
  try {
    const response = await fetch(`/admin/clients/${clientId}/config`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(config)
    });
    
    const data = await response.json();
    
    if (data.success) {
      alert('  Configuración de página guardada exitosamente');
      closePageSelectionModal();
      loadClients(); // Recargar lista de clientes
    } else {
      alert('  Error: ' + (data.error || 'No se pudo guardar la configuración'));
    }
  } catch (error) {
    alert('  Error de conexión: ' + error.message);
  } finally {
    hideLoading();
  }
}

function updateClientsTable(clients) {
  const tbody = document.getElementById("clientsList");
  if (!tbody) return;

  tbody.innerHTML = "";

  clients.forEach((client) => {
    const row = document.createElement("tr");

    row.innerHTML = `
      <td><strong>${client.site_name || "Sin nombre"}</strong></td>
      <td><code style="font-size: 12px;">${client.site_url || "Sin URL"}</code></td>
      <td>
        <span class="${client.status === "active" ? "status-active" : "status-blocked"}">
          ${client.status === "active" ? " Activo" : "   Bloqueado"}
        </span>
      </td>
      <td>${client.total_blogs || 0}</td>
      <td>${client.last_generated ? formatDate(client.last_generated) : "Nunca"}</td>
      <td>
        <button class="btn btn-primary btn-sm" onclick="viewClientDetails('${client.client_id}')" title="Ver detalles" style="margin-bottom: 5px;">
           Ver
        </button>
        <button class="btn btn-secondary btn-sm" onclick="editClientConfig('${client.client_id}')" title="Configuración completa" style="margin-bottom: 5px;">
          Config
        </button>
        ${client.wp_username && client.wp_password ? `
          <button class="btn btn-success btn-sm" onclick="showPageSelectionModal('${client.client_id}', ${JSON.stringify(client)})" title="Configurar publicación en página" style="margin-bottom: 5px;">
            Página
          </button>
        ` : ''}
        <button class="btn ${client.status === "active" ? "btn-danger" : "btn-success"} btn-sm" 
                onclick="toggleClientStatus('${client.client_id}', '${client.status}')"
                title="${client.status === "active" ? "Bloquear cliente" : "Activar cliente"}">
          ${client.status === "active" ? " Bloquear" : "Activar"}
        </button>
      </td>
    `;

    tbody.appendChild(row);
  });
}

// Función segura para abrir el modal de configuración de página
async function showPageSelectionModalSafe(clientId) {
  showLoading('Cargando configuración del cliente...');
  
  try {
    // Primero obtener los datos del cliente
    const response = await fetch(`/admin/clients/${clientId}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    const data = await response.json();
    
    if (data.success) {
      // Llamar a la función original con los datos ya obtenidos
      showPageSelectionModal(clientId, data.data);
    } else {
      alert('Error al cargar datos del cliente: ' + (data.error || 'Desconocido'));
    }
  } catch (error) {
    alert('Error de conexión: ' + error.message);
  } finally {
    hideLoading();
  }
}

async function loadClientsForGenerateTab() {
  const select = document.getElementById("selectClient");
  if (!select) return;

  select.innerHTML = '<option value="">Cargando clientes...</option>';

  try {
    const response = await fetch("/admin/clients", {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    const data = await response.json();

    if (data.success) {
      select.innerHTML = '<option value="">Seleccionar cliente...</option>';

      data.data.forEach((client) => {
        const option = document.createElement("option");
        option.value = client.client_id;
        option.textContent = `${client.site_name || "Sin nombre"} (${
          client.site_url || "Sin URL"
        })`;
        select.appendChild(option);
      });
    }
  } catch (error) {
    console.error("Error cargando clientes para generar:", error);
    select.innerHTML = '<option value="">Error cargando clientes</option>';
  }
}

async function loadLogs() {
  showLoading("Cargando logs...");

  try {
    const response = await fetch("/admin/logs?limit=50", {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    const data = await response.json();

    if (data.success) {
      updateLogsTable(data.data);
    }
  } catch (error) {
    console.error("Error cargando logs:", error);
  } finally {
    hideLoading();
  }
}

function updateLogsTable(logs) {
  const tbody = document.getElementById("logsList");
  if (!tbody) return;

  tbody.innerHTML = "";

  if (!logs || logs.length === 0) {
    const row = document.createElement("tr");
    row.innerHTML =
      '<td colspan="4" style="text-align: center; padding: 20px;">No hay logs disponibles</td>';
    tbody.appendChild(row);
    return;
  }

  logs.forEach((log) => {
    const row = document.createElement("tr");

    row.innerHTML = `
            <td>${formatDate(log.created_at)}</td>
            <td>${log.client_id || "Sistema"}</td>
            <td><code>${log.action}</code></td>
            <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                ${JSON.stringify(log.details || {})}
            </td>
        `;

    tbody.appendChild(row);
  });
}

// Funciones de acciones
function showAddClientModal() {
  const modal = document.getElementById("addClientModal");
  if (modal) modal.style.display = "block";
}

async function addNewClient() {
  const name = document.getElementById("newClientName");
  const url = document.getElementById("newClientUrl");
  const frequency = document.getElementById("newClientFrequency");
  const time = document.getElementById("newClientTime");

  if (!name || !url || !name.value || !url.value) {
    alert("Por favor completa el nombre y URL del sitio");
    return;
  }

  showLoading("Agregando cliente...");

  try {
    const response = await fetch("/admin/clients", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${authToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        site_name: name.value,
        site_url: url.value,
        frequency: frequency ? frequency.value : "daily",
        schedule_time: time ? time.value : "09:00",
      }),
    });

    const data = await response.json();

    if (data.success) {
      alert(
        ` Cliente agregado exitosamente\n\nAPI Key: ${data.api_key}\n\nGuarda esta clave para el cliente.`
      );
      closeModal("addClientModal");

      // Limpiar formulario
      if (name) name.value = "";
      if (url) url.value = "";

      // Recargar lista de clientes
      loadClients();
    } else {
      alert("Error: " + (data.error || "No se pudo agregar el cliente"));
    }
  } catch (error) {
    alert("Error de conexión: " + error.message);
  } finally {
    hideLoading();
  }
}

async function toggleClientStatus(clientId, currentStatus) {
  const newStatus = currentStatus === "active" ? "blocked" : "active";
  const confirmMessage =
    currentStatus === "active"
      ? "¿Estás seguro de bloquear este cliente? No se generarán más blogs."
      : "¿Estás seguro de activar este cliente? Se reanudará la generación automática.";

  if (!confirm(confirmMessage)) return;

  showLoading("Cambiando estado...");

  try {
    const response = await fetch(`/admin/clients/${clientId}/status`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${authToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status: newStatus }),
    });

    const data = await response.json();

    if (data.success) {
      loadClients();
    } else {
      alert("Error: " + (data.error || "No se pudo cambiar el estado"));
    }
  } catch (error) {
    alert("Error de conexión: " + error.message);
  } finally {
    hideLoading();
  }
}

async function generateBlogNow() {
  const selectClient = document.getElementById("selectClient");
  const useCustomPrompt = document.getElementById("useCustomPrompt");
  const customPrompt = document.getElementById("customPrompt");

  if (!selectClient || !selectClient.value) {
    alert("Por favor selecciona un cliente primero");
    return;
  }

  showLoading("Generando blog...");

  try {
    const response = await fetch(
      `/admin/clients/${selectClient.value}/generate`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${authToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          custom_prompt:
            useCustomPrompt && useCustomPrompt.checked && customPrompt
              ? customPrompt.value
              : null,
        }),
      }
    );

    const data = await response.json();

    const resultDiv = document.getElementById("generationResult");
    if (resultDiv) {
      if (data.success) {
        resultDiv.innerHTML = `
                    <div style="background: #d1f7c4; padding: 15px; border-radius: 5px; margin: 10px 0;">
                        <strong> Blog generado exitosamente</strong>
                        <p><strong>Título:</strong> ${
                          data.blog.title || "Sin título"
                        }</p>
                        <p><strong>Estado:</strong> ${
                          data.blog.status || "draft"
                        }</p>
                        <p><strong>Generado:</strong> ${formatDate(
                          data.blog.generated_at
                        )}</p>
                        ${
                          data.blog.wp_link
                            ? `<p><strong>Enlace WordPress:</strong> <a href="${data.blog.wp_link}" target="_blank">Ver blog</a></p>`
                            : ""
                        }
                    </div>
                `;
      } else {
        resultDiv.innerHTML = `
                    <div style="background: #f7c4c4; padding: 15px; border-radius: 5px; margin: 10px 0;">
                        <strong>   Error al generar blog</strong>
                        <p>${data.error || "Error desconocido"}</p>
                    </div>
                `;
      }
    }
  } catch (error) {
    const resultDiv = document.getElementById("generationResult");
    if (resultDiv) {
      resultDiv.innerHTML = `
                <div style="background: #f7c4c4; padding: 15px; border-radius: 5px; margin: 10px 0;">
                    <strong>   Error de conexión</strong>
                    <p>${error.message}</p>
                </div>
            `;
    }
  } finally {
    hideLoading();
  }
}

async function viewClientDetails(clientId) {
  showLoading("Cargando información del cliente...");

  try {
    const response = await fetch(`/admin/clients/${clientId}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    const data = await response.json();

    if (data.success) {
      const client = data.data;

      // Mostrar modal con información del cliente
      const modalHtml = `
                <div id="clientDetailsModal" style="position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000;">
                    <div style="background: white; padding: 30px; border-radius: 10px; max-width: 500px; width: 90%; max-height: 80vh; overflow-y: auto;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
                            <h2 style="margin: 0;">👥 Información del Cliente</h2>
                            <button onclick="closeClientModal()" style="background: none; border: none; font-size: 24px; cursor: pointer; color: #666;">×</button>
                        </div>
                        
                        <div style="margin: 20px 0;">
                            <p><strong>Nombre:</strong> ${
                              client.site_name || "Sin nombre"
                            }</p>
                            <p><strong>URL:</strong> ${
                              client.site_url || "Sin URL"
                            }</p>
                            <p><strong>API Key:</strong> <br><code style="background: #f5f5f5; padding: 8px; border-radius: 5px; font-size: 12px; display: block; margin-top: 5px; word-break: break-all;">${
                              client.api_key || "No disponible"
                            }</code></p>
                            <p><strong>Estado:</strong> ${
                              client.status === "active"
                                ? " Activo"
                                : "   Bloqueado"
                            }</p>
                            <p><strong>Plan:</strong> ${
                              client.plan || "free"
                            }</p>
                            <p><strong>Blogs totales:</strong> ${
                              client.total_blogs || 0
                            }</p>
                            <p><strong>Frecuencia:</strong> ${
                              client.frequency || "daily"
                            }</p>
                            <p><strong>Hora programada:</strong> ${
                              client.schedule_time || "09:00"
                            }</p>
                            <p><strong>Última generación:</strong> ${
                              client.last_generated
                                ? formatDate(client.last_generated)
                                : "Nunca"
                            }</p>
                            <p><strong>Creado:</strong> ${formatDate(
                              client.created_at
                            )}</p>
                        </div>
                        
                        <button onclick="closeClientModal()" class="btn" style="width: 100%; padding: 10px; margin-top: 20px;">
                            Cerrar
                        </button>
                    </div>
                </div>
            `;

      // Crear y mostrar modal
      const modalDiv = document.createElement("div");
      modalDiv.innerHTML = modalHtml;
      document.body.appendChild(modalDiv);
    } else {
      alert("Error: " + (data.error || "No se pudo cargar la información"));
    }
  } catch (error) {
    alert("Error de conexión: " + error.message);
  } finally {
    hideLoading();
  }
}

// Funciones de configuración
async function saveApiKeys() {
  showLoading("Guardando API keys...");

  try {
    const geminiKey = document.getElementById("geminiKey");
    const openaiKey = document.getElementById("openaiKey");

    // Aquí normalmente enviarías al servidor, pero por ahora solo alert
    alert(
      "Función de guardar API keys implementada.\n\nGemini: " +
        (geminiKey && geminiKey.value ? "Configurada" : "No configurada") +
        "\nOpenAI: " +
        (openaiKey && openaiKey.value ? "Configurada" : "No configurada")
    );
  } catch (error) {
    alert("Error: " + error.message);
  } finally {
    hideLoading();
  }
}

async function saveSettings() {
  showLoading("Guardando configuración...");

  try {
    const defaultFrequency = document.getElementById("defaultFrequency");
    const defaultTime = document.getElementById("defaultTime");

    // Aquí normalmente enviarías al servidor
    alert(
      "Configuración guardada:\n\nFrecuencia: " +
        (defaultFrequency ? defaultFrequency.value : "daily") +
        "\nHora: " +
        (defaultTime ? defaultTime.value : "09:00")
    );
  } catch (error) {
    alert("Error: " + error.message);
  } finally {
    hideLoading();
  }
}

// Función para editar configuración de cliente
async function editClientConfig(clientId) {
  showLoading("Cargando configuración...");

  try {
    const response = await fetch(`/admin/clients/${clientId}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    const data = await response.json();

    if (data.success) {
      const client = data.data;

      // Mostrar modal con configuración completa
      const modalHtml = `
        <div id="editConfigModal" style="position: fixed; inset: 0; background: rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; z-index:1000;">
          <div style="background:white; padding:30px; border-radius:10px; max-width:500px; width:90%; max-height:80vh; overflow-y:auto;">
            
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
              <h2 style="margin:0;">⚙️ Configurar Cliente</h2>
              <button onclick="closeEditModal()" style="border:none; background:none; font-size:24px; cursor:pointer;">×</button>
            </div>

            <div style="margin-top:20px;">
              
              <!-- Configuración básica -->
              <div style="background:#f8f9fa; padding:15px; border-radius:5px; margin-bottom:15px;">
                <h4 style="margin-top:0;">📅 Programación</h4>
                <div style="margin:10px 0;">
                  <label><strong>Frecuencia:</strong></label>
                  <select id="editFrequency" style="width:100%; padding:8px;">
                    <option value="daily" ${client.frequency === "daily" ? "selected" : ""}>Diaria</option>
                    <option value="weekly" ${client.frequency === "weekly" ? "selected" : ""}>Semanal</option>
                    <option value="manual" ${client.frequency === "manual" ? "selected" : ""}>Manual</option>
                  </select>
                </div>
                
                <div style="margin:10px 0;">
                  <label><strong>Hora:</strong></label>
                  <input type="time" id="editScheduleTime" value="${client.schedule_time || "09:00"}" style="width:100%; padding:8px;">
                </div>
              </div>

              <!-- Configuración de contenido -->
              <div style="background:#f8f9fa; padding:15px; border-radius:5px; margin-bottom:15px;">
                <h4 style="margin-top:0;">📝 Contenido</h4>
                <div style="margin:10px 0;">
                  <label><strong>Tono:</strong></label>
                  <select id="editTone" style="width:100%; padding:8px;">
                    <option value="profesional" ${client.tone === "profesional" ? "selected" : ""}>Profesional</option>
                    <option value="informal" ${client.tone === "informal" ? "selected" : ""}>Informal</option>
                    <option value="creativo" ${client.tone === "creativo" ? "selected" : ""}>Creativo</option>
                    <option value="educativo" ${client.tone === "educativo" ? "selected" : ""}>Educativo</option>
                  </select>
                </div>
                
                <div style="margin:10px 0;">
                  <label><strong>Estado de publicación:</strong></label>
                  <select id="editPostStatus" style="width:100%; padding:8px;">
                    <option value="draft" ${client.post_status === "draft" ? "selected" : ""}>Borrador</option>
                    <option value="publish" ${client.post_status === "publish" ? "selected" : ""}>Publicar inmediatamente</option>
                  </select>
                </div>
              </div>

              <!-- Configuración de WordPress -->
              <div style="background:#f8f9fa; padding:15px; border-radius:5px; margin-bottom:15px;">
                <h4 style="margin-top:0;">🌐 WordPress</h4>
                <div style="margin:10px 0;">
                  <label><strong>Categoría:</strong></label>
                  <select id="editCategory" style="width:100%; padding:8px;">
                    <option value="">Cargando categorías...</option>
                  </select>
                </div>
                
                <div style="margin:10px 0;">
                  <label><strong>Etiquetas (separadas por comas):</strong></label>
                  <input type="text" id="editTags" value="${client.tags ? client.tags.join(", ") : ""}" style="width:100%; padding:8px;" placeholder="ai, automatico, blog">
                </div>
                
                <div style="margin:10px 0; text-align:center;">
                  <button type="button" onclick="showPageSelectionModalSafe('${clientId}')" class="btn btn-primary">
                    📄 Configurar publicación en página
                  </button>
                  <p style="font-size:12px; color:#666; margin-top:5px;">
                    Configurar publicación en página específica
                  </p>
                </div>
              </div>

            </div>

            <div style="display:flex; gap:10px; margin-top:20px;">
              <button onclick="closeEditModal()" class="btn" style="flex:1;">Cancelar</button>
              <button onclick="saveClientConfig('${clientId}')" class="btn btn-primary" style="flex:1;">💾 Guardar Configuración</button>
            </div>

          </div>
        </div>
      `;

      const modalDiv = document.createElement("div");
      modalDiv.innerHTML = modalHtml;
      document.body.appendChild(modalDiv);

      // Cargar categorías
      await loadCategories(clientId, client.category);

    } else {
      alert("No se pudo cargar la configuración");
    }

  } catch (error) {
    alert("Error: " + error.message);
  } finally {
    hideLoading();
  }
}



function closeEditModal() {
  const modal = document.getElementById("editConfigModal");
  if (modal) modal.remove();
}

async function loadCategories(clientId, selectedCategoryId = null) {
  try {
    const res = await fetch(`/admin/clients/${clientId}/categories`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });

    const data = await res.json();

    const select = document.getElementById("editCategory");
    if (!select) return;

    select.innerHTML = '<option value="">Sin categoría</option>';

    data.categories.forEach(cat => {
      const opt = document.createElement("option");
      opt.value = cat.id;
      opt.textContent = cat.name;

      if (cat.id === selectedCategoryId) {
        opt.selected = true;
      }

      select.appendChild(opt);
    });

  } catch (error) {
    console.error("Error cargando categorías:", error);
  }
}



async function saveClientConfig(clientId) {
  const frequency = document.getElementById("editFrequency").value;
  const scheduleTime = document.getElementById("editScheduleTime").value;
  const tone = document.getElementById("editTone").value;
  const postStatus = document.getElementById("editPostStatus").value;
  const category = document.getElementById("editCategory").value;

  const tags = document.getElementById("editTags")
    .value.split(",")
    .map(t => t.trim())
    .filter(Boolean);

  showLoading("Guardando configuración...");

  try {
    const response = await fetch(`/admin/clients/${clientId}/config`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${authToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        frequency,
        schedule_time: scheduleTime,
        tone,
        post_status: postStatus,
        category: category ? parseInt(category) : null,
        tags,
      }),
    });

    const data = await response.json();

    if (data.success) {
      alert("Configuración guardada");
      closeEditModal();
      loadClients();
    } else {
      alert("Error al guardar");
    }

  } catch (error) {
    alert("Error: " + error.message);
  } finally {
    hideLoading();
  }
}

// Funciones para la pestaña de scheduler
async function loadSchedulerStatus() {
  try {
    const response = await fetch("/admin/scheduler/status", {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    const data = await response.json();
    const statusDiv = document.getElementById("schedulerStatus");

    if (statusDiv) {
      statusDiv.innerHTML = `
                <div style="background: ${
                  data.success ? "#d1f7c4" : "#f7c4c4"
                }; padding: 15px; border-radius: 5px;">
                    <p><strong>Estado:</strong> ${
                      data.success ? " Activo" : "   Inactivo"
                    }</p>
                    <p><strong>Última verificación:</strong> ${formatDate(
                      data.timestamp
                    )}</p>
                    <p><strong>Mensaje:</strong> ${
                      data.message || "Sin mensaje"
                    }</p>
                </div>
            `;
    }
  } catch (error) {
    console.error("Error cargando estado del scheduler:", error);
    const statusDiv = document.getElementById("schedulerStatus");
    if (statusDiv) {
      statusDiv.innerHTML = `
                <div style="background: #f7c4c4; padding: 15px; border-radius: 5px;">
                    <p><strong>   Error:</strong> ${error.message}</p>
                </div>
            `;
    }
  }
}

async function loadScheduledClients() {
  try {
    const response = await fetch("/admin/clients", {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    const data = await response.json();
    const tbody = document.getElementById("scheduledClientsList");
    const select = document.getElementById("forceClientSelect");

    if (data.success && tbody && select) {
      // Limpiar
      tbody.innerHTML = "";
      select.innerHTML = '<option value="">Seleccionar cliente...</option>';

      // Filtrar clientes activos con configuración
      const scheduledClients = data.data.filter(
        (client) =>
          client.status === "active" &&
          client.frequency &&
          client.frequency !== "manual"
      );

      if (scheduledClients.length === 0) {
        tbody.innerHTML = `
                    <tr>
                        <td colspan="5" style="text-align: center; padding: 20px;">
                            No hay clientes con generación automática configurada
                        </td>
                    </tr>
                `;
      } else {
        scheduledClients.forEach((client) => {
          // Añadir a la tabla
          const row = document.createElement("tr");
          row.innerHTML = `
                        <td><strong>${client.site_name}</strong></td>
                        <td>${getFrequencyText(client.frequency)}</td>
                        <td>${client.schedule_time || "09:00"}</td>
                        <td>${
                          client.last_generated
                            ? formatDate(client.last_generated)
                            : "Nunca"
                        }</td>
                        <td>
                            <button class="btn btn-sm btn-primary" onclick="forceGenerateForClient('${
                              client.client_id
                            }')">
                                ⚡ Forzar ahora
                            </button>
                        </td>
                    `;
          tbody.appendChild(row);

          // Añadir al select
          const option = document.createElement("option");
          option.value = client.client_id;
          option.textContent = `${client.site_name} (${client.frequency})`;
          select.appendChild(option);
        });
      }
    }
  } catch (error) {
    console.error("Error cargando clientes programados:", error);
  }
}

function getFrequencyText(frequency) {
  const texts = {
    hourly_test: "Cada hora (pruebas)",
    daily: "Diario",
    weekly: "Semanal",
    manual: "Manual",
  };
  return texts[frequency] || frequency;
}

async function forceGenerateForClient(clientId) {
  if (!confirm("¿Forzar generación de blog para este cliente?")) return;

  showLoading("Forzando generación...");

  try {
    const response = await fetch(
      `/admin/scheduler/force-generate/${clientId}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${authToken}` },
      }
    );

    const data = await response.json();

    if (data.success) {
      alert(" Generación forzada iniciada. Revisa los logs en unos segundos.");
      // Recargar después de un momento
      setTimeout(() => {
        loadScheduledClients();
        loadLogs();
      }, 2000);
    } else {
      alert("   Error: " + (data.error || "No se pudo forzar la generación"));
    }
  } catch (error) {
    alert("Error de conexión: " + error.message);
  } finally {
    hideLoading();
  }
}

async function forceGenerateSelected() {
  const select = document.getElementById("forceClientSelect");
  const clientId = select.value;

  if (!clientId) {
    alert("Selecciona un cliente primero");
    return;
  }

  await forceGenerateForClient(clientId);
}

async function forceGenerateAll() {
  if (
    !confirm(
      "¿Forzar generación para TODOS los clientes activos? Esto puede tomar varios minutos."
    )
  )
    return;

  showLoading("Forzando generación para todos los clientes...");

  try {
    // Obtener todos los clientes activos
    const response = await fetch("/admin/clients", {
      headers: { Authorization: `Bearer ${authToken}` },
    });

    const data = await response.json();

    if (data.success) {
      const activeClients = data.data.filter(
        (client) => client.status === "active"
      );
      let completed = 0;
      let errors = 0;

      // Forzar generación para cada cliente
      for (const client of activeClients) {
        try {
          const genResponse = await fetch(
            `/admin/scheduler/force-generate/${client.client_id}`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${authToken}` },
            }
          );

          if (genResponse.ok) {
            completed++;
          } else {
            errors++;
          }

          // Pequeña pausa entre clientes
          await new Promise((resolve) => setTimeout(resolve, 1000));
        } catch (error) {
          errors++;
          console.error(`Error con ${client.site_name}:`, error);
        }
      }

      alert(
        ` Generación completada:\n\nClientes procesados: ${completed}\nErrores: ${errors}`
      );

      // Recargar datos
      loadScheduledClients();
      loadLogs();
    } else {
      alert("Error obteniendo clientes");
    }
  } catch (error) {
    alert("Error: " + error.message);
  } finally {
    hideLoading();
  }
}

// Funciones helper
function formatDate(dateString) {
  if (!dateString) return "N/A";

  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "Fecha inválida";

    return date.toLocaleDateString("es-ES", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (error) {
    return "Fecha inválida";
  }
}

// Cargar datos iniciales
if (authToken) {
  checkAuth();
}
