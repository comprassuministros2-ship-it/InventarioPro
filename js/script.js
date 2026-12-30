// ============================================================
// INVENTARIO PRO — LÓGICA PRINCIPAL
// ============================================================
// ÍNDICE DE CONTENIDO:
// 00. TOAST — Notificaciones flotantes
// 01. ESTADO GLOBAL Y UTILIDADES
// 02. NAVEGACIÓN ENTRE PÁGINAS
// 03. CARGA DE ARTÍCULOS
// 04. RENDERIZADO DE INVENTARIO
// 05. UTILIDADES DE BÚSQUEDA, FILTROS Y PRESENTACIÓN
// 06. SELECT DE CATEGORÍAS
// 07. BUSCADORES CON DROPDOWN
// 08. VISTA PREVIA DEL ARTÍCULO
// 09. REGISTRO DE ENTRADAS
// 10. REGISTRO DE SALIDAS
// 11. ÚLTIMAS ENTRADAS Y SALIDAS
// 12. MOVIMIENTOS
// 13. MENÚ LATERAL COLAPSABLE
// 14. DIRECCIONES OFICIALES
// 15. REGISTRAR RELEVAMIENTO
// 16. DIRECCIONES — Ranking y detalle
// 17. DASHBOARD
// 18. PEDIDOS — Gestión y acciones
// 19. PEDIDOS — Pestañas, seguimiento y carrito
// 20. CARTEL DE ACCIÓN
// 21. MODAL NUEVO ARTÍCULO
// 22. ELIMINAR ARTÍCULO
// 23. TEMA CLARO / OSCURO
// 24. INICIALIZACIÓN
// ============================================================

// ============================================================
// INVENTARIO PRO — LÓGICA PRINCIPAL
// ============================================================

// ============================================================
// 0. TOAST - Notificación flotante
// ============================================================
function mostrarToast(mensaje, tipo = 'exito') {
    const toast = document.getElementById('toast');
    if (!toast) return;

    const mensajeEl = toast.querySelector('.toast-mensaje');
    const iconoEl = toast.querySelector('.toast-icono');
    if (!mensajeEl || !iconoEl) return;
    mensajeEl.textContent = mensaje;
    iconoEl.textContent = tipo === 'error' ? '✕' : '✓';

    toast.classList.toggle('toast-error', tipo === 'error');
    toast.classList.add('visible');

    clearTimeout(window._toastTimeout);
    window._toastTimeout = setTimeout(() => {
        toast.classList.remove('visible');
    }, 3000);
}

// ============================================================
// 1. ESTADO GLOBAL + UTILIDADES
// ============================================================
let articulos = [];
let filtroActivo = "todos";
let movimientos = [];
let modoCreacionArticulo = null;

// Array global para almacenar instancias de Dropdown y limpiarlas al navegar
let dropdownInstances = [];

// ============================================================
// UTILIDADES REMITO — Botones unificados y apertura de PDF
// ============================================================
/**
 * Crea un botón unificado para acceder al PDF de remito.
 * @param {string|number} pedidoId - ID del pedido
 * @param {Object} opciones - Opciones de configuración
 * @param {string} opciones.estado - Estado del pedido ('Pendiente', 'Confirmado', 'Entregado', etc.)
 * @param {string} opciones.pdfUrl - URL del PDF si ya existe
 * @param {boolean} opciones.disabled - Si el botón debe estar deshabilitado
 * @param {string} opciones.tooltip - Texto de tooltip cuando está disabled
 * @param {string} opciones.variante - 'primario' | 'secundario' | 'icono'
 * @param {string} opciones.texto - Texto personalizado (opcional)
 * @param {string} opciones.ariaLabel - Etiqueta de accesibilidad
 * @returns {HTMLButtonElement}
 */
function crearBotonRemito(pedidoId, opciones = {}) {
    const {
        estado = '',
        pdfUrl = '',
        disabled = false,
        tooltip = '',
        variante = 'primario',
        texto = '',
        ariaLabel = 'Ver remito de entrega'
    } = opciones;

    const esPendiente = estado === 'Pendiente';
    const tienePdf = pdfUrl && pdfUrl.startsWith('http');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.pedidoId = pedidoId;
    btn.dataset.pdfUrl = pdfUrl;

    // Clases base
    const clasesBase = ['btn-remito'];
    if (variante === 'secundario') clasesBase.push('btn-remito-secundario');
    if (esPendiente) clasesBase.push('pendiente');
    if (tienePdf && !esPendiente) clasesBase.push('generado');
    btn.className = clasesBase.join(' ');

    // Estado disabled
    if (disabled || esPendiente) {
        btn.disabled = true;
    }

    // Tooltip / título
    if (tooltip) {
        btn.title = tooltip;
    } else if (esPendiente) {
        btn.title = 'Generar remito al confirmar/entregar el pedido';
    } else if (!tienePdf) {
        btn.title = 'Remito no disponible';
    }

    // Accesibilidad
    btn.setAttribute('aria-label', ariaLabel);
    if (btn.disabled) btn.setAttribute('aria-disabled', 'true');

    // Contenido del botón
    const iconoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`;

    const textoBoton = texto || (variante === 'icono' ? '' : 'Ver Remito');
    const spanTexto = textoBoton ? `<span class="btn-text">${textoBoton}</span>` : '';

    btn.innerHTML = `${iconoSvg}${spanTexto}`;

    // Handler de click
    btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        abrirRemitoPDF(pedidoId, pdfUrl, btn);
    });

    return btn;
}

/**
 * Abre el PDF del remito en una nueva pestaña.
 * Si no hay pdfUrl, intenta obtenerla del backend (para compatibilidad).
 * @param {string|number} pedidoId - ID del pedido
 * @param {string} pdfUrl - URL conocida del PDF (opcional)
 * @param {HTMLButtonElement} btn - Botón que disparó la acción (para loading state)
 */
async function abrirRemitoPDF(pedidoId, pdfUrl = '', btn = null) {
    // Si ya tenemos la URL, abrir directamente
    if (pdfUrl && pdfUrl.startsWith('http')) {
        window.open(pdfUrl, '_blank', 'noopener,noreferrer');
        return;
    }

    // Mostrar loading en el botón si se proporciona
    if (btn) {
        btn.disabled = true;
        const originalHtml = btn.innerHTML;
        btn.innerHTML = `<span class="spinner" aria-hidden="true"></span><span class="btn-text">Cargando...</span>`;
        btn.setAttribute('aria-busy', 'true');

        try {
            // Intentar obtener el PDF desde el backend
            const r = await apiService.post({ accion: 'obtenerPdfRemito', id: pedidoId });
            if (r && r.pdfUrl && r.pdfUrl.startsWith('http')) {
                window.open(r.pdfUrl, '_blank', 'noopener,noreferrer');
            } else {
                mostrarToast('PDF no disponible', 'error');
            }
        } catch (e) {
            mostrarToast('Error al obtener PDF: ' + e.message, 'error');
        } finally {
            btn.innerHTML = originalHtml;
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
        }
    } else {
        // Fallback sin botón (para compatibilidad)
        try {
            const r = await apiService.post({ accion: 'obtenerPdfRemito', id: pedidoId });
            if (r && r.pdfUrl && r.pdfUrl.startsWith('http')) {
                window.open(r.pdfUrl, '_blank', 'noopener,noreferrer');
            } else {
                mostrarToast('PDF no disponible', 'error');
            }
        } catch (e) {
            mostrarToast('Error al obtener PDF: ' + e.message, 'error');
        }
    }
}

/**
 * Muestra modal post-entrega con botones "Ver Remito" y "Continuar"
 * @param {Object} resultado - Respuesta del backend con nroRemito y pdfUrl
 * @param {Object} pedido - Objeto pedido original
 */
function mostrarModalPostEntrega(resultado, pedido) {
    const { nroRemito, pdfUrl } = resultado;

    // Crear overlay modal
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay modal-post-entrega';
    overlay.style.cssText = `
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,0.6);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10000;
        padding: 1rem;
        animation: fadeIn 0.2s ease;
    `;

    const modal = document.createElement('div');
    modal.className = 'modal-post-entrega-contenido';
    modal.style.cssText = `
        background: var(--bg-card);
        border-radius: var(--radius-lg);
        padding: 2rem;
        max-width: 420px;
        width: 100%;
        text-align: center;
        box-shadow: var(--shadow-xl);
        animation: slideUp 0.3s ease;
    `;

    const iconoExito = `<svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="var(--success)" stroke-width="1.5" style="margin-bottom: 1rem;"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

    modal.innerHTML = `
        ${iconoExito}
        <h3 style="margin: 0 0 0.5rem; font-size: 1.25rem; color: var(--text);">¡Entrega registrada!</h3>
        <p style="margin: 0 0 1.5rem; color: var(--text-muted);">Remito <strong>#${nroRemito}</strong> generado con firmas.</p>
        <div style="display: flex; gap: 0.75rem; justify-content: center; flex-wrap: wrap;">
            <button id="btnVerRemitoPost" class="btn-remito" style="flex: 1; min-width: 160px;">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                <span class="btn-text">Ver Remito</span>
            </button>
            <button id="btnContinuarPost" class="btn-remito-secundario" style="flex: 1; min-width: 160px;">
                <span class="btn-text">Continuar</span>
            </button>
        </div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';

    // Handlers
    const btnVerRemito = modal.querySelector('#btnVerRemitoPost');
    const btnContinuar = modal.querySelector('#btnContinuarPost');

    const cerrar = () => {
        overlay.remove();
        document.body.style.overflow = '';
    };

    btnVerRemito.addEventListener('click', () => {
        if (pdfUrl && pdfUrl.startsWith('http')) {
            window.open(pdfUrl, '_blank', 'noopener,noreferrer');
        } else {
            abrirRemitoPDF(pedido.id, pdfUrl, btnVerRemito);
        }
    });

    btnContinuar.addEventListener('click', cerrar);
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) cerrar();
    });

    // Focus management
    btnVerRemito.focus();
}

// Estilos de animación para el modal post-entrega (inyectados una vez)
if (!document.getElementById('modal-post-entrega-styles')) {
    const style = document.createElement('style');
    style.id = 'modal-post-entrega-styles';
    style.textContent = `
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        @media (max-width: 768px) {
            .modal-post-entrega-contenido {
                padding: 1.5rem !important;
                margin: 1rem !important;
            }
            .modal-post-entrega-contenido > div:last-child {
                flex-direction: column !important;
            }
            .modal-post-entrega-contenido button {
                width: 100% !important;
            }
        }
    `;
    document.head.appendChild(style);
}

// ============================================================
// PWA INSTALL BUTTON — Instalación en escritorio (Desktop)
// ============================================================
let deferredInstallPrompt = null;
const isStandalone = window.matchMedia('(display-mode: standalone)').matches
                  || window.navigator.standalone === true;

// Listener para el evento de instalación (se dispara cuando la PWA es instalable)
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // Evita el banner automático del navegador
    deferredInstallPrompt = e;
    mostrarBotonInstalarPWA();
});

// Detectar si ya se instaló la app
window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    ocultarBotonInstalarPWA();
    document.body.classList.add('standalone'); // Para CSS fallback iOS Safari
    if (typeof mostrarToast === 'function') {
        mostrarToast('✅ App instalada correctamente', 'exito');
    }
});

// También detectar si ya está en modo standalone al cargar (p.ej. user abre desde icono)
if (isStandalone) {
    document.body.classList.add('standalone');
}

function mostrarBotonInstalarPWA() {
    // El botón debe estar disponible aunque el navegador todavía no haya
    // disparado beforeinstallprompt: en ese caso mostramos una instrucción
    // alternativa al hacer clic.
    if (isStandalone) {
        ocultarBotonInstalarPWA();
        return;
    }

    const brandbarActions = document.querySelector('.brandbar-actions');
    if (!brandbarActions || document.getElementById('btnInstallPWA')) return;

    const btn = document.createElement('button');
    btn.id = 'btnInstallPWA';
    btn.className = 'icon-btn btn-install-pwa';
    btn.type = 'button';
    btn.title = 'Instalar aplicación en este dispositivo';
    btn.setAttribute('aria-label', 'Instalar aplicación en este dispositivo');
    btn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
        <span class="btn-install-text">Instalar</span>
    `;
    btn.addEventListener('click', instalarPWA);

    // Insertar DESPUÉS del botón de tema (modo oscuro/claro).
    const themeToggle = brandbarActions.querySelector('#themeToggle');
    if (themeToggle) {
        themeToggle.insertAdjacentElement('afterend', btn);
    } else {
        brandbarActions.appendChild(btn);
    }
}

function ocultarBotonInstalarPWA() {
    const btn = document.getElementById('btnInstallPWA');
    if (btn) btn.remove();
}

async function instalarPWA() {
    if (!deferredInstallPrompt) {
        if (typeof mostrarToast === 'function') {
            mostrarToast('Abrí el menú ⋮ del navegador → Instalar aplicación', 'info');
        }
        return;
    }

    const btn = document.getElementById('btnInstallPWA');
    if (btn) btn.disabled = true;

    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;

    if (outcome === 'accepted') {
        console.log('Usuario aceptó la instalación PWA');
    } else {
        console.log('Usuario rechazó la instalación PWA');
    }

    deferredInstallPrompt = null;
    ocultarBotonInstalarPWA();
}

// Exponer globalmente para debugging
window.instalarPWA = instalarPWA;
window.mostrarBotonInstalarPWA = mostrarBotonInstalarPWA;

// Mostrar el botón desde el inicio; beforeinstallprompt puede dispararse
// más tarde o no dispararse en algunos navegadores.
mostrarBotonInstalarPWA();

// Inicializar listener de actualización del Service Worker (banner PWA)
inicializarActualizacionPWA();

// ============================================================
// PWA DEBUG — Verificar estado de instalabilidad
// ============================================================
function verificarEstadoPWA() {
    const swRegistered = 'serviceWorker' in navigator && navigator.serviceWorker.controller !== null;
    const hasManifest = !!document.querySelector('link[rel="manifest"]');
    const isSecureContext = window.isSecureContext;
    const isStandaloneMode = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    const hasBeforeInstallPrompt = 'onbeforeinstallprompt' in window || deferredInstallPrompt !== null;

    const status = {
        'Service Worker': swRegistered ? '✅ Activo' : '❌ No registrado',
        'Manifest': hasManifest ? '✅ Presente' : '❌ Falta',
        'HTTPS/Secure': isSecureContext ? '✅ Sí' : '❌ No (requerido para PWA)',
        'Modo Standalone': isStandaloneMode ? '✅ Ya instalada' : '❌ En navegador',
        'beforeinstallprompt': hasBeforeInstallPrompt ? '✅ Disponible' : '⏳ No disparado aún',
        'deferredInstallPrompt': deferredInstallPrompt ? '✅ Capturado' : '❌ Null'
    };

    console.group('🔍 PWA Installability Check');
    Object.entries(status).forEach(([key, val]) => console.log(`${key}: ${val}`));
    console.groupEnd();

    // Mostrar toast con resumen
    const problemas = [];
    if (!isSecureContext) problemas.push('No HTTPS');
    if (!hasManifest) problemas.push('Sin manifest');
    if (!swRegistered) problemas.push('SW no activo');
    if (isStandaloneMode) problemas.push('Ya instalada (standalone)');

    let msg = problemas.length
        ? `⚠️ PWA: ${problemas.join(', ')}`
        : '✅ PWA lista para instalar (esperando beforeinstallprompt)';

    if (typeof mostrarToast === 'function') {
        mostrarToast(msg, problemas.length ? 'error' : 'exito');
    }

    return status;
}

// ============================================================
// PWA UPDATE — Notificar y aplicar nueva versión del Service Worker
// ============================================================
let swActualizando = false;
let swEsperando = null;

function inicializarActualizacionPWA() {
    if (!('serviceWorker' in navigator)) return;

    const banner = document.getElementById('swUpdateBanner');
    const btnAhora = document.getElementById('swUpdateAhora');
    const btnDespues = document.getElementById('swUpdateDespues');

    if (!banner || !btnAhora || !btnDespues) return;

    // Ocultar banner al iniciar
    function ocultarBanner() {
        banner.classList.add('oculto');
        banner.style.display = 'none';
        swActualizando = false;
        swEsperando = null;
    }

    // Mostrar banner de actualización
    function mostrarBanner() {
        if (swActualizando) return;
        banner.classList.remove('oculto');
        banner.style.display = 'flex';
    }

    // Auto-actualizar silenciosamente: enviar SKIP_WAITING y recargar
    function autoActualizar() {
        navigator.serviceWorker.getRegistration().then((reg) => {
            if (reg && reg.waiting) {
                swEsperando = reg.waiting;
                swActualizando = true;
                btnAhora.disabled = true;
                btnDespues.disabled = true;
                swEsperando.postMessage({ type: 'SKIP_WAITING' });
                sessionStorage.setItem('pwa-reloaded', '1');
                setTimeout(() => {
                    location.reload();
                }, 400);
            }
        });
    }

    // Mensaje del SW: nueva versión lista para instalarse
    navigator.serviceWorker.addEventListener('message', (event) => {
        if (!event.data) return;
        if (event.data.type === 'UPDATE_AVAILABLE') {
            const yaRecargo = sessionStorage.getItem('pwa-reloaded') === '1';
            if (yaRecargo) {
                // Ya recargó una vez en esta sesión: mostrar banner como fallback
                navigator.serviceWorker.getRegistration().then((reg) => {
                    if (reg && reg.waiting) {
                        swEsperando = reg.waiting;
                        mostrarBanner();
                    }
                });
            } else {
                // Primera vez: auto-actualizar silenciosamente
                autoActualizar();
            }
        }
        if (event.data.type === 'SW_UPDATED') {
            // El nuevo SW tomó el control: recargar para aplicar cambios
            location.reload();
        }
    });

    // Detectar SW waiting al cargar la página (caso: ya estaba esperando)
    navigator.serviceWorker.ready.then((reg) => {
        if (reg.waiting && !swEsperando) {
            const yaRecargo = sessionStorage.getItem('pwa-reloaded') === '1';
            if (yaRecargo) {
                swEsperando = reg.waiting;
                mostrarBanner();
            } else {
                swEsperando = reg.waiting;
                autoActualizar();
            }
        }
    });

    // "Actualizar ahora": activar el SW waiting y recargar (fallback manual)
    btnAhora.addEventListener('click', () => {
        if (!swEsperando) return;
        swActualizando = true;
        btnAhora.disabled = true;
        btnDespues.disabled = true;
        swEsperando.postMessage({ type: 'SKIP_WAITING' });
        // Pequeña pausa para que el SW procese skipWaiting antes de recargar
        setTimeout(() => {
            location.reload();
        }, 400);
    });

    // "Después": ocultar el banner
    btnDespues.addEventListener('click', () => {
        ocultarBanner();
    });

    // Escuchar controllerchange: el SW anterior fue reemplazado
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        location.reload();
    });
}

// Forzar mostrar botón de instalar (para testing)
function forzarBotonInstalarPWA() {
    if (isStandalone) {
        console.log('Ya en modo standalone, no se muestra botón');
        if (typeof mostrarToast === 'function') mostrarToast('Ya estás en la app instalada', 'info');
        return;
    }
    // Simular que tenemos el prompt para mostrar el botón
    deferredInstallPrompt = {
        prompt: async () => {},
        userChoice: Promise.resolve({ outcome: 'dismissed' })
    };
    mostrarBotonInstalarPWA();
    if (typeof mostrarToast === 'function') mostrarToast('🔧 Botón de instalar forzado (modo test)', 'info');
}

// Exponer para debugging en consola
window.verificarEstadoPWA = verificarEstadoPWA;
window.forzarBotonInstalarPWA = forzarBotonInstalarPWA;

// Verificar automáticamente tras cargar (después de 3s para dar tiempo al SW)
setTimeout(verificarEstadoPWA, 3000);

// Atajo de teclado: Ctrl+Shift+P para verificar estado PWA
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key === 'P') {
        e.preventDefault();
        verificarEstadoPWA();
    }
});

// También verificar cuando la página esté completamente cargada
if (document.readyState === 'complete') {
    setTimeout(verificarEstadoPWA, 1000);
} else {
    window.addEventListener('load', () => setTimeout(verificarEstadoPWA, 1000));
}

function escapeHtml(texto) {
    return String(texto ?? '').replace(/[&<>"']/g, caracter => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[caracter]));
}

function obtenerFechaLocal() {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
}

// ============================================================
// 2. NAVEGACIÓN ENTRE PÁGINAS
// ============================================================
function navegarAPagina(nombre) {
    document.querySelectorAll('.pagina').forEach(p => p.classList.remove('activa'));
    const target = document.getElementById('pagina-' + nombre);
    if (target) target.classList.add('activa');

    // Actualizar nav tabs (nueva navegación top-navbar)
    document.querySelectorAll('.nav-tab[data-page], .nav-dropdown-item[data-page]').forEach(e => {
        e.removeAttribute('aria-current');
    });
    const activo = document.querySelector(`.nav-tab[data-page="${nombre}"], .nav-dropdown-item[data-page="${nombre}"]`);
    if (activo) activo.setAttribute('aria-current', 'page');

    // Cerrar dropdowns abiertos al navegar
    document.querySelectorAll('.nav-dropdown[open], .nav-more[open]').forEach(d => d.removeAttribute('open'));

    // Inicializar buscadores según la página (anti-doble-init dentro de cada función)
    if (nombre === 'entradas') {
        configurarBuscadorDropdown('inputArticulo', 'articuloId', 'listaArticulosCustom', 'vistaPreviaContenido');
    }
    if (nombre === 'salidas') {
        configurarBuscadorDropdown('inputArticuloSalida', 'articuloIdSalida', 'listaArticulosCustomSalida', 'vistaPreviaContenidoSalida');
        configurarBuscadorDestinos();
    }
    if (nombre === 'pedidos') {
        cambiarTabPedidos('nuevo');
        cargarPedidos();
        configurarBuscadorArticulosPedido();
        configurarBuscadorDireccionesPedido();
    }
    if (nombre === 'relevamiento') {
        configurarBuscadorDropdownRelevamiento();
    }

    if (nombre === 'inventario') cargarArticulos();
    if (nombre === 'movimientos') cargarMovimientos();
    if (nombre === 'direcciones') cargarDirecciones();
    if (nombre === 'dashboard') cargarDashboard();
    if (nombre === 'calle3') {
        cargarArticulosCalle3();
        configurarBuscadorCalle3();
    }
}

function configurarNavegacion() {
    // Navegación principal: nav tabs y dropdown items
    document.querySelectorAll('.nav-tab[data-page], .nav-dropdown-item[data-page], .nav-new[data-page]').forEach(e => {
        e.addEventListener('click', function(ev) {
            ev.preventDefault();
            const page = this.dataset.page;
            if (page) navegarAPagina(page);
        });
    });
    const hash = window.location.hash.replace('#', '');
    if (hash) navegarAPagina(hash);
}

// Navegar a inventario filtrando solo stock crítico (desde Dashboard)
function irAStockCritico() {
    navegarAPagina('inventario');
    filtroActivo = 'criticos';
    const select = document.getElementById('selectUbicacion');
    if (select) select.value = 'criticos';
    renderizarArticulos(aplicarFiltro(articulos));
}

// ============================================================
// 3. CARGA DE ARTÍCULOS
// ============================================================
async function cargarArticulos() {
    try {
        const datos = await articulosService.obtenerArticulos();
        articulos = Array.isArray(datos) ? datos : [];
        renderizarArticulos(aplicarFiltro(articulos));
        renderizarSelectCategorias();
        return articulos;
    } catch (error) {
        console.error("Error cargando artículos:", error);
        const contenedor = document.getElementById("contenedorInventario");
        if (contenedor) {
            contenedor.innerHTML = `<p class="placeholder">Error al cargar inventario: ${escapeHtml(error.message)}</p>`;
        }
        return [];
    }
}

// Cargar artículos del Depósito Calle 3
async function cargarArticulosCalle3() {
    try {
        const datos = await articulosService.obtenerArticulos();
        articulos = Array.isArray(datos) ? datos : [];
        const filtrados = articulos.filter(item => String(item.ubicacion || '').trim() === 'Calle 3');
        renderizarArticulosCalle3(filtrados);
        return filtrados;
    } catch (error) {
        console.error("Error cargando artículos Calle 3:", error);
        const contenedor = document.getElementById("contenedorCalle3");
        if (contenedor) {
            contenedor.innerHTML = `<p class="placeholder">Error al cargar Depósito Calle 3: ${escapeHtml(error.message)}</p>`;
        }
        return [];
    }
}

function renderizarArticulosCalle3(datos) {
    const contenedor = document.getElementById("contenedorCalle3");
    if (!contenedor) return;

    _renderInventarioCards(datos, contenedor, 'No hay artículos en el Depósito Calle 3.');
}

// ============================================================
// 4. RENDERIZADO DE INVENTARIO AGRUPADO POR CATEGORÍA
// ============================================================

// Clave para sessionStorage
const STORAGE_EXPANDED_CATEGORIES = 'inventarioExpandedCategories';

function renderizarArticulos(datos) {
    const contenedor = document.getElementById("contenedorInventario");
    if (!contenedor) return;

    // Per CLAUDE.md regla 2: los artículos de Calle 3 se ven en Inventario General.
    // Solo se ocultan visualmente en la pestaña "Depósito Calle 3" (ruta separada).
    renderizarInventarioAgrupado(datos, contenedor);
}

/**
 * Renderiza el inventario agrupado por categoría con expandir/contraer
 * @param {Array} datos - Artículos ya filtrados (sin Calle 3)
 * @param {HTMLElement} contenedor - Contenedor principal (#contenedorInventario)
 */
function renderizarInventarioAgrupado(datos, contenedor) {
    // Agrupar por categoría, colapsando variantes/typografía conocida en una
    // sola tarjeta (p. ej. "Seguridad Vial" y "Seguridad Viall" son la misma).
    const ALIAS_CATEGORIA = {
        "seguridad viall": "seguridad vial",
    };
    const NOMBRE_CATEGORIA = {
        "seguridad vial": "Seguridad Vial",
    };

    function claveCategoria(cat) {
        return ALIAS_CATEGORIA[normalizarTexto(cat || "")] || normalizarTexto(cat || "");
    }

    const grupos = {};
    datos.forEach(item => {
        const catRaw = (item.categoriaID || 'Sin categoría').trim();
        const cat = claveCategoria(catRaw);
        if (!grupos[cat]) {
            grupos[cat] = { items: [], nombre: NOMBRE_CATEGORIA[cat] || catRaw };
        }
        grupos[cat].items.push(item);
    });

    // Ordenar categorías alfabéticamente
    const categoriasOrdenadas = Object.keys(grupos).sort((a, b) => a.localeCompare(b, 'es'));

    // Leer estado expandido de sessionStorage
    let expandedCategories = {};
    try {
        const stored = sessionStorage.getItem(STORAGE_EXPANDED_CATEGORIES);
        if (stored) expandedCategories = JSON.parse(stored);
    } catch (e) {}

    // Detectar si hay búsqueda activa o filtro de categoría (para auto-expandir)
    const inputBusqueda = document.getElementById('inputBusqueda');
    const selectUbicacion = document.getElementById('selectUbicacion');
    const hayBusqueda = inputBusqueda && inputBusqueda.value.trim() !== '';
    const hayFiltroCategoria = selectUbicacion && selectUbicacion.value !== 'todos' && selectUbicacion.value !== 'criticos';

    // Contadores globales
    let totalMostrados = 0;
    let totalFiltrados = datos.length;
    const contadorMostradosEl = document.getElementById('contadorMostrados');
    const contadorTotalEl = document.getElementById('contadorTotal');
    if (contadorMostradosEl) contadorMostradosEl.textContent = '0';
    if (contadorTotalEl) contadorTotalEl.textContent = totalFiltrados;

    // Si no hay datos tras filtrar
    if (totalFiltrados === 0) {
        contenedor.innerHTML = '<p class="placeholder">No se encontraron artículos que coincidan con la búsqueda.</p>';
        return;
    }

    // Construir HTML por categoría
    let html = '<div class="inventario-categorias-container">';

    categoriasOrdenadas.forEach(cat => {
        const items = grupos[cat].items;
        if (!items.length) return; // No mostrar categorías vacías

        const totalEnCat = items.length;
        const sinStock = items.filter(i => obtenerStock(i) === 0).length;
        const stockBajo = items.filter(i => {
            const s = obtenerStock(i);
            const min = (i.stockMinimo && i.stockMinimo > 0) ? i.stockMinimo : 5;
            return s > 0 && s <= min;
        }).length;

        // Solo mostrar 5 inicialmente, el resto se oculta
        const MOSTRAR_INICIAL = 5;
        const itemsVisibles = items.slice(0, MOSTRAR_INICIAL);
        const itemsOcultos = items.slice(MOSTRAR_INICIAL);
        const hayMas = itemsOcultos.length > 0;

        // Determinar si esta categoría está expandida
        // Auto-expandir si hay búsqueda/filtro y hay coincidencias en esta categoría
        const categoriaExpandida = expandedCategories[cat] === true ||
            (hayBusqueda || hayFiltroCategoria) && items.some(item => {
                const termino = inputBusqueda?.value?.trim() || '';
                const terminoNorm = normalizarTexto(termino);
                const filtroCat = selectUbicacion?.value || 'todos';
                // Verificar si el item coincide con la búsqueda actual
                if (terminoNorm) {
                    const idCoincide = normalizarTexto(item.id) === terminoNorm;
                    const camposParciales = [item.articulo, item.categoriaID, item.patrimonio];
                    const coincideParcial = camposParciales.some(c => normalizarTexto(c).includes(terminoNorm));
                    if (!(idCoincide || coincideParcial)) return false;
                }
                // Verificar si coincide con filtro categoría
                if (filtroCat !== 'todos' && filtroCat !== 'criticos') {
                    if (normalizarTexto(item.categoriaID) !== normalizarTexto(filtroCat)) return false;
                }
                return true;
            });

        // Contar cuántos se muestran realmente (para el contador "Mostrando X de N")
        const mostradosEnCat = categoriaExpandida ? totalEnCat : Math.min(MOSTRAR_INICIAL, totalEnCat);
        totalMostrados += mostradosEnCat;

        // Badges de alerta para el header de categoría
        let badgesHtml = '';
        if (sinStock > 0) badgesHtml += `<span class="badge-alerta badge-sin-stock">${sinStock} sin stock</span>`;
        if (stockBajo > 0) badgesHtml += `<span class="badge-alerta badge-stock-bajo">${stockBajo} stock bajo</span>`;

        // HTML de tarjetas de esta categoría
        let tarjetasHtml = '';
        itemsVisibles.forEach(item => {
            tarjetasHtml += renderizarTarjetaAgrupada(item);
        });

        // Items ocultos (se mostrarán al expandir)
        let tarjetasOcultasHtml = '';
        if (hayMas) {
            itemsOcultos.forEach(item => {
                tarjetasOcultasHtml += renderizarTarjetaAgrupada(item);
            });
        }

        // Mosaico "+N más" para móvil
        let mosaicoHtml = '';
        if (hayMas && !categoriaExpandida) {
            mosaicoHtml = `
                <article class="inventario-categoria-mosaico" data-categoria="${escapeHtml(cat)}" tabindex="0" role="button" aria-label="Ver ${itemsOcultos.length} artículos más de ${escapeHtml(cat)}">
                    <span class="mosaico-contenido">+${itemsOcultos.length} más</span>
                </article>
            `;
        }

        html += `
            <section class="inventario-categoria-seccion" data-categoria="${escapeHtml(cat)}">
                <header class="inventario-categoria-header" role="heading" aria-level="2">
                    <div class="inventario-categoria-titulo">
                        <span class="categoria-nombre">${escapeHtml(grupos[cat].nombre)}</span>
                        <span class="categoria-contador">${totalEnCat} artículo${totalEnCat !== 1 ? 's' : ''}</span>
                        <div class="categoria-badges">${badgesHtml}</div>
                    </div>
                    ${hayMas ? `
                        <button type="button" class="inventario-categoria-toggle" data-categoria="${escapeHtml(cat)}" aria-expanded="${categoriaExpandida}" aria-controls="grid-${escapeHtml(cat)}">
                            <span class="toggle-texto">${categoriaExpandida ? 'Contraer' : `Ver todos (${itemsOcultos.length})`}</span>
                            <svg class="toggle-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
                        </button>
                    ` : ''}
                </header>
                <div class="inventario-categoria-grid" id="grid-${escapeHtml(cat)}" role="list" style="${!categoriaExpandida && hayMas ? 'max-height: 0; overflow: hidden;' : ''}" aria-hidden="${!categoriaExpandida && hayMas}">
                    ${tarjetasHtml}
                    ${categoriaExpandida ? tarjetasOcultasHtml : ''}
                    ${mosaicoHtml}
                </div>
            </section>
        `;
    });

    html += '</div>';
    contenedor.innerHTML = html;

    // Actualizar contador global
    const contadorEl = document.getElementById('contadorMostrados');
    if (contadorEl) contadorEl.textContent = totalMostrados;

    // Event listeners para expandir/contraer
    contenedor.querySelectorAll('.inventario-categoria-toggle').forEach(btn => {
        btn.addEventListener('click', function() {
            const cat = this.dataset.categoria;
            const grid = document.getElementById(`grid-${cat}`);
            const isExpanded = this.getAttribute('aria-expanded') === 'true';
            toggleCategoria(cat, grid, this, !isExpanded);
        });
    });

    // Event listener para mosaico "+N más" (mobile)
    contenedor.querySelectorAll('.inventario-categoria-mosaico').forEach(mosaico => {
        mosaico.addEventListener('click', function(e) {
            e.stopPropagation();
            const cat = this.dataset.categoria;
            const btn = contenedor.querySelector(`.inventario-categoria-toggle[data-categoria="${cat}"]`);
            const grid = document.getElementById(`grid-${cat}`);
            if (btn && grid) {
                toggleCategoria(cat, grid, btn, true); // Siempre expandir, nunca toggle
                renderizarInventarioAgrupado(datos, contenedor); // Re-render: muestra todos los items y oculta el mosaico
            }
        });
        mosaico.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                this.click();
            }
        });
    });

    // Click en tarjeta -> abrir modal detalle
    contenedor.querySelectorAll('.inventario-card').forEach(card => {
        card.addEventListener('click', function(e) {
            const id = this.dataset.id;
            if (id) abrirModalDetalleArticulo(id);
        });
    });
}

/**
 * Renderiza una tarjeta individual para la vista agrupada (incluye badges de stock)
 */
function renderizarTarjetaAgrupada(item) {
    const stock = obtenerStock(item);
    const stockClase = _obtenerClaseStock(stock, item);
    const ubicacion = (item.ubicacion || 'Central').trim() || 'Central';

    // Badge de stock para la tarjeta
    let stockBadgeHtml = '';
    if (stock === 0) {
        stockBadgeHtml = `<span class="badge-stock badge-sin-stock">Sin stock</span>`;
    } else {
        const min = (item.stockMinimo && item.stockMinimo > 0) ? item.stockMinimo : 5;
        if (stock <= min) {
            stockBadgeHtml = `<span class="badge-stock badge-stock-bajo">Stock bajo</span>`;
        }
    }

    // Imagen/emoji del artículo
    const imgData = (item.imagen || '').trim();
    let contenidoVisual = '';

    function esUrlImagenSegura(url) {
        return url.startsWith('https://') || url.startsWith('http://') || url.startsWith('data:image/');
    }

    if (imgData.startsWith('img/')) {
        const urlGitHub = `https://raw.githubusercontent.com/comprassuministros2-ship-it/InventarioPro/main/${imgData}`;
        if (esUrlImagenSegura(urlGitHub)) {
            contenidoVisual = `<img src="${escapeHtml(urlGitHub)}" alt="${escapeHtml(item.articulo)}" loading="eager">`;
        }
    } else if (esUrlImagenSegura(imgData)) {
        contenidoVisual = `<img src="${escapeHtml(imgData)}" alt="${escapeHtml(item.articulo)}" loading="lazy" onerror="this.style.display='none';">`;
    } else if (imgData !== '') {
        contenidoVisual = `<span class="emoji-articulo">${escapeHtml(imgData)}</span>`;
    } else {
        contenidoVisual = `<span class="emoji-articulo">📦</span>`;
    }

    const ubicacionClass = ubicacion.toLowerCase().includes('calle 3') ? 'calle3' : 'central';

    return `
        <article class="inventario-card" data-id="${item.id}" role="listitem">
            <div class="inventario-card-image-wrapper">
                ${contenidoVisual}
                ${stockBadgeHtml}
            </div>
            <div class="inventario-card-content">
                <h3 class="inventario-card-name">${escapeHtml(item.articulo)}</h3>
                <div class="inventario-card-stock-row">
                    <span class="inventario-card-stock-number ${stockClase}">${stock}</span>
                    <span class="inventario-card-stock-unit">${escapeHtml(item.unidadMedida || 'unidades')}</span>
                    ${ubicacion !== 'Central' ? `<span class="inventario-card-location ${ubicacionClass}">${escapeHtml(ubicacion)}</span>` : ''}
                </div>
            </div>
        </article>
    `;
}

/**
 * Alterna la expansión/contracción de una categoría con animación suave
 */
function toggleCategoria(cat, grid, btn, expandir) {
    const itemsOcultos = grid.querySelectorAll('.inventario-card:not([style*="display: none"])'); // Todos los que no están ocultos manualmente
    // En realidad necesitamos los items que están en el HTML pero ocultos por max-height
    const allCards = grid.querySelectorAll('.inventario-card');
    const initialCount = 5;
    const hiddenCards = Array.from(allCards).slice(initialCount);

    if (expandir) {
        // Expandir: mostrar items ocultos
        grid.style.maxHeight = grid.scrollHeight + 'px';
        // Forzar reflow
        grid.offsetHeight;
        grid.style.maxHeight = 'none';
        grid.style.overflow = 'visible';
        grid.setAttribute('aria-hidden', 'false');
        btn.setAttribute('aria-expanded', 'true');
        btn.querySelector('.toggle-texto').textContent = 'Contraer';
        btn.querySelector('.toggle-icon').style.transform = 'rotate(180deg)';

        // Actualizar sessionStorage
        setExpandedCategory(cat, true);
    } else {
        // Contraer: animar a 0
        grid.style.maxHeight = grid.scrollHeight + 'px';
        grid.offsetHeight;
        grid.style.maxHeight = '0';
        grid.style.overflow = 'hidden';
        // Esperar a que termine la transición
        setTimeout(() => {
            if (btn.getAttribute('aria-expanded') === 'false') {
                grid.setAttribute('aria-hidden', 'true');
            }
        }, 300);
        btn.setAttribute('aria-expanded', 'false');
        btn.querySelector('.toggle-texto').textContent = `Ver todos (${hiddenCards.length})`;
        btn.querySelector('.toggle-icon').style.transform = 'rotate(0deg)';

        // Actualizar sessionStorage
        setExpandedCategory(cat, false);
    }

    // Actualizar contador global "Mostrando X de N"
    actualizarContadorGlobal();
}

/**
 * Guarda/quita categoría expandida en sessionStorage
 */
function setExpandedCategory(cat, expandir) {
    let expanded = {};
    try {
        const stored = sessionStorage.getItem(STORAGE_EXPANDED_CATEGORIES);
        if (stored) expanded = JSON.parse(stored);
    } catch (e) {}
    if (expandir) {
        expanded[cat] = true;
    } else {
        delete expanded[cat];
    }
    try {
        sessionStorage.setItem(STORAGE_EXPANDED_CATEGORIES, JSON.stringify(expanded));
    } catch (e) {}
}

/**
 * Limpia el sessionStorage de categorías expandidas (al cambiar búsqueda/filtro)
 */
function limpiarExpandedCategories() {
    try {
        sessionStorage.removeItem(STORAGE_EXPANDED_CATEGORIES);
    } catch (e) {}
}

/**
 * Actualiza el contador "Mostrando X de N"
 */
function actualizarContadorGlobal() {
    const contenedor = document.getElementById('contenedorInventario');
    if (!contenedor) return;

    const visibleCards = contenedor.querySelectorAll('.inventario-card:not([hidden])');
    const contadorEl = document.getElementById('contadorMostrados');
    const totalEl = document.getElementById('contadorTotal');
    if (contadorEl && totalEl) {
        contadorEl.textContent = visibleCards.length;
    }
}

// -------------------------------------------------------------------------
// Determinar clase CSS según stock y umbrales
// -------------------------------------------------------------------------
function _obtenerClaseStock(stock, item) {
    if (stock === 0) return 'stock-cero';
    if (item.stockCritico > 0 && stock <= item.stockCritico) return 'stock-critico';
    if (item.stockMinimo > 0 && stock <= item.stockMinimo) return 'stock-bajo';
    return 'stock-ok';
}

function obtenerCeldaArticuloHTML(articulo) {
    const imgData = (articulo.imagen || '').trim();
    let contenidoVisual = '';

    // Validar que la URL de imagen sea segura (http/https/data:image) para prevenir XSS
    function esUrlImagenSegura(url) {
        return url.startsWith('https://') || url.startsWith('http://') || url.startsWith('data:image/');
    }

    if (imgData.startsWith('img/')) {
        const urlGitHub = `https://raw.githubusercontent.com/comprassuministros2-ship-it/InventarioPro/main/${imgData}?v=${new Date().getTime()}`;
        if (esUrlImagenSegura(urlGitHub)) {
            contenidoVisual = `<img src="${escapeHtml(urlGitHub)}" alt="" style="width: 100%; height: 100%; object-fit: cover; border-radius: 8px;">`;
        }
    } else if (esUrlImagenSegura(imgData)) {
        contenidoVisual = `<img src="${escapeHtml(imgData)}" alt="" style="width: 100%; height: 100%; object-fit: cover; border-radius: 8px;" onerror="this.style.display='none'; this.parentElement.style.background='transparent';">`;
    } else if (imgData !== '') {
        contenidoVisual = `<span class="emoji-articulo">${escapeHtml(imgData)}</span>`;
    }

    const obs = articulo.observaciones || '';
    const alertaHTML = obs.includes('⚠️') ? `<span title="${escapeHtml(obs)}" style="margin-left: 8px; font-size: 1.1rem; cursor: help; color: #dc2626;">⚠️</span>` : '';

    return `
        <div class="articulo-celda">
            <div class="articulo-imagen">${contenidoVisual}</div>
            <div class="articulo-info"><span class="articulo-nombre">${escapeHtml(articulo.articulo)} ${alertaHTML}</span></div>
        </div>
    `;
}

// ============================================================
// 5. UTILIDADES DE BÚSQUEDA Y FILTROS
// ============================================================
function normalizarTexto(valor) {
    return (valor ?? "").toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function filtrarArticulos(termino) {
    const terminoNormalizado = normalizarTexto(termino);
    if (!terminoNormalizado) return articulos;
    return articulos.filter(item => {
        const idCoincideExacto = normalizarTexto(item.id) === terminoNormalizado;
        const camposParciales = [item.articulo, item.categoriaID, item.patrimonio];
        const coincideParcial = camposParciales.some(campo => normalizarTexto(campo).includes(terminoNormalizado));
        return idCoincideExacto || coincideParcial;
    });
}

function obtenerStock(item) {
    const valor = item?.stockIni;
    if (typeof valor === "number") return Number.isFinite(valor) ? valor : 0;
    const stock = Number.parseFloat(String(valor ?? "").trim().replace(",", "."));
    return Number.isFinite(stock) ? stock : 0;
}

function obtenerMultiplicadorUnidades(item) {
    const valor = Number.parseInt(item?.multiplicadorUnidades ?? item?.multiplicador, 10);
    return Number.isFinite(valor) && valor > 0 ? valor : 1;
}

function obtenerNombrePresentacion(item) {
    return String(item?.unidadMedida || 'Caja').trim() || 'Caja';
}

function formatearUnidades(cantidad) {
    return Number(cantidad || 0).toLocaleString('es-AR');
}

// ============================================================
// EXPORTAR INVENTARIO A CSV
// ============================================================
function exportarInventarioCSV() {
    // Detectar qué página está activa
    const paginaInventario = document.getElementById('pagina-inventario');
    const paginaCalle3 = document.getElementById('pagina-calle3');
    const esInventarioGeneral = paginaInventario?.classList.contains('activa');
    const esCalle3 = paginaCalle3?.classList.contains('activa');

    if (!esInventarioGeneral && !esCalle3) {
        mostrarToast('La exportación solo está disponible en Inventario General o Depósito Calle 3', 'error');
        return;
    }

    // Obtener el término de búsqueda actual
    const inputBusqueda = esInventarioGeneral
        ? document.getElementById('inputBusqueda')
        : document.getElementById('inputBusquedaCalle3');
    const terminoBusqueda = inputBusqueda?.value?.trim() || '';

    // Obtener el filtro de categoría/estado activo
    const filtroCategoria = filtroActivo || 'todos';

    // Filtrar artículos según la página
    let datos = [...articulos];

    if (esCalle3) {
        // Calle 3: solo artículos con ubicación "Calle 3"
        datos = datos.filter(item => String(item.ubicacion || '').trim() === 'Calle 3');
    } else {
        // Inventario General: excluir Calle 3
        datos = datos.filter(item => String(item.ubicacion || '').trim() !== 'Calle 3');
    }

    // Aplicar búsqueda
    if (terminoBusqueda) {
        const terminoNormalizado = normalizarTexto(terminoBusqueda);
        datos = datos.filter(item => {
            const idCoincideExacto = normalizarTexto(item.id) === terminoNormalizado;
            const camposParciales = [item.articulo, item.categoriaID, item.patrimonio];
            const coincideParcial = camposParciales.some(campo => normalizarTexto(campo).includes(terminoNormalizado));
            return idCoincideExacto || coincideParcial;
        });
    }

    // Aplicar filtro de categoría/estado (misma lógica que aplicarFiltro)
    datos = datos.filter(item => {
        const stock = obtenerStock(item);
        if (filtroCategoria === "disponibles") return stock > 0;
        if (filtroCategoria === "stock-bajo") return stock >= 1 && stock <= 5;
        if (filtroCategoria === "sin-stock") return stock === 0;
        if (filtroCategoria === "criticos") return stock === 0 || (item.stockCritico > 0 && stock <= item.stockCritico);
        if (filtroCategoria === "todos" || !filtroCategoria) return true;
        const categoriaItem = normalizarTexto(item.categoriaID);
        const categoriaFiltro = normalizarTexto(filtroCategoria);
        return categoriaItem === categoriaFiltro || categoriaItem.includes(categoriaFiltro) || categoriaFiltro.includes(categoriaItem);
    });

    if (datos.length === 0) {
        mostrarToast('No hay artículos para exportar con los filtros actuales', 'error');
        return;
    }

    // Calcular estado para cada artículo
    const calcularEstado = (item) => {
        const stock = obtenerStock(item);
        if (stock === 0) return 'Sin Stock';
        if (item.stockCritico > 0 && stock <= item.stockCritico) return 'Crítico';
        return 'Disponible';
    };

    // Escapar valores para CSV (proteger contra CSV Injection y comillas)
    const escapeCsv = (val) => {
        let str = String(val ?? '').replace(/"/g, '""');
        if (/^[=+\-@]/.test(str)) str = "'" + str;
        return `"${str}"`;
    };

    // Encabezados
    const headers = ['ID', 'Artículo', 'Stock', 'Categoría', 'Ubicación', 'Estado'];

    // Filas
    const rows = datos.map(item => {
        const stock = obtenerStock(item);
        const ubicacion = (item.ubicacion || 'Central').trim() || 'Central';
        const estado = calcularEstado(item);

        return [
            escapeCsv(item.id),
            escapeCsv(item.articulo),
            escapeCsv(stock),
            escapeCsv(item.categoriaID || '—'),
            escapeCsv(ubicacion),
            escapeCsv(estado)
        ].join(';');
    });

    // BOM UTF-8 (﻿) para que Excel lea tildes y ñ correctamente
    const csvContent = '﻿' + headers.join(';') + '\n' + rows.join('\n');

    // Descargar
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
    const paginaNombre = esCalle3 ? 'Calle3' : 'General';
    link.download = `Inventario_${paginaNombre}_${timestamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    mostrarToast(`${datos.length} artículos exportados a CSV`, 'exito');
}

// Configurar listeners de los botones Exportar
function configurarBtnExportarInventario() {
    // Botón en Inventario General
    const btnInventario = document.querySelector('#pagina-inventario .btn-exportar');
    if (btnInventario) {
        btnInventario.addEventListener('click', exportarInventarioCSV);
    }

    // Botón en Depósito Calle 3
    const btnCalle3 = document.querySelector('#pagina-calle3 .btn-exportar');
    if (btnCalle3) {
        btnCalle3.addEventListener('click', exportarInventarioCSV);
    }
}

function actualizarCalculoEntrada() {
    const id = document.getElementById('articuloId')?.value;
    const articulo = articulos.find(item => String(item.id) === String(id));
    const multiplicador = obtenerMultiplicadorUnidades(articulo);
    const presentacion = obtenerNombrePresentacion(articulo);
    const packs = Math.max(0, Number.parseInt(document.getElementById('cantidadPacksEntrada')?.value, 10) || 0);
    const sueltas = Math.max(0, Number.parseInt(document.getElementById('cantidadSueltasEntrada')?.value, 10) || 0);
    const total = packs * multiplicador + sueltas;
    const stockActual = obtenerStock(articulo);

    const cantidad = document.getElementById('cantidad');
    const totalEl = document.getElementById('textoCalculoEntrada');
    const stockEl = document.getElementById('textoStockFuturoEntrada');
    if (cantidad) cantidad.value = String(total);

    if (totalEl) {
        const unidadesLabel = total === 1 ? 'unidad' : 'unidades';
        if (multiplicador > 1) {
            const presentacionBase = presentacion.toLowerCase();
            const presentacionLabel = packs === 1 ? presentacionBase : `${presentacionBase}s`;
            const sueltasLabel = sueltas === 1 ? 'suelta' : 'sueltas';
            totalEl.innerHTML = `
                ${formatearUnidades(packs)} ${escapeHtml(presentacionLabel)} × ${formatearUnidades(multiplicador)} + ${formatearUnidades(sueltas)} ${sueltasLabel} =<br>
                <span class="numero-grande">${formatearUnidades(total)}</span> ${unidadesLabel}
            `;
        } else {
            totalEl.innerHTML = `<span class="numero-grande">${formatearUnidades(total)}</span> ${unidadesLabel}`;
        }
    }

    if (stockEl) {
        let texto = `Stock: ${formatearUnidades(stockActual)} → ${formatearUnidades(stockActual + total)}`;
        if (multiplicador > 1) {
            const cajasEquivalentes = Math.floor(stockActual / multiplicador);
            const sueltasEquivalentes = stockActual - (cajasEquivalentes * multiplicador);
            const presentacionBase = presentacion.toLowerCase();
            const presentacionLabel = cajasEquivalentes === 1 ? presentacionBase : `${presentacionBase}s`;
            const sueltasLabel = sueltasEquivalentes === 1 ? 'suelta' : 'sueltas';
            texto += ` (hoy equivale a ${formatearUnidades(cajasEquivalentes)} ${presentacionLabel} y ${formatearUnidades(sueltasEquivalentes)} ${sueltasLabel})`;
        }
        stockEl.textContent = texto;
    }
}

function actualizarPresentacionEntrada(articulo) {
    const multiplicador = obtenerMultiplicadorUnidades(articulo);
    const presentacion = obtenerNombrePresentacion(articulo);
    const aviso = document.getElementById('avisoPresentacionEntrada');
    const texto = document.getElementById('textoPresentacionEntrada');
    const contenedorPacks = document.getElementById('contenedorPacksEntrada');
    const etiquetaPacks = document.getElementById('labelPacksEntrada');
    const grilla = document.getElementById('cantidadEntradaGrid');
    const packs = document.getElementById('cantidadPacksEntrada');

    if (!articulo || multiplicador === 1) {
        if (aviso) aviso.hidden = true;
        if (contenedorPacks) contenedorPacks.hidden = true;
        if (grilla) grilla.classList.add('unidad-simple');
        if (packs) packs.value = '0';
    } else {
        if (aviso) aviso.hidden = false;
        if (texto) texto.textContent = `${presentacion} de ${formatearUnidades(multiplicador)} unidades`;
        if (contenedorPacks) contenedorPacks.hidden = false;
        if (etiquetaPacks) etiquetaPacks.textContent = `${presentacion.toUpperCase()}S (×${formatearUnidades(multiplicador)})`;
        if (grilla) grilla.classList.remove('unidad-simple');
    }

    actualizarCalculoEntrada();
}

function actualizarPresentacionSalida(articulo) {
    const multiplicador = obtenerMultiplicadorUnidades(articulo);
    const aviso = document.getElementById('avisoPresentacionSalida');
    const texto = document.getElementById('textoStockActualSalida');
    const select = document.getElementById('selectTipoSalida');
    const optPack = document.getElementById('optPackSalida');

    if (!articulo || multiplicador === 1) {
        if (aviso) aviso.hidden = true;
        if (select) {
            select.style.display = 'none';
            select.value = 'unidad';
        }
        return;
    }

    const stock = obtenerStock(articulo);
    const equivalencia = stock / multiplicador;
    const presentacion = obtenerNombrePresentacion(articulo);
    if (texto) {
        texto.textContent = `${formatearUnidades(stock)} unidades (equivale a ${formatearUnidades(equivalencia)} ${presentacion}${equivalencia === 1 ? '' : 's'})`;
    }
    if (aviso) aviso.hidden = false;
    
    if (select) {
        select.style.display = 'block';
        if (optPack) {
            optPack.textContent = `${presentacion}s (x${multiplicador})`;
        }
    }
}

function sincronizarCantidadSalida() {
    const input = document.getElementById('cantidadUnidadesSalida');
    const hidden = document.getElementById('cantidadSalida');
    if (input && hidden) hidden.value = input.value;
}

function restablecerCantidadEntrada() {
    const packs = document.getElementById('cantidadPacksEntrada');
    const sueltas = document.getElementById('cantidadSueltasEntrada');
    const cantidad = document.getElementById('cantidad');
    const aviso = document.getElementById('avisoPresentacionEntrada');
    const contenedorPacks = document.getElementById('contenedorPacksEntrada');
    const grilla = document.getElementById('cantidadEntradaGrid');
    if (packs) packs.value = '0';
    if (sueltas) sueltas.value = '0';
    if (cantidad) cantidad.value = '0';
    if (aviso) aviso.hidden = true;
    if (contenedorPacks) contenedorPacks.hidden = true;
    if (grilla) grilla.classList.add('unidad-simple');
    actualizarCalculoEntrada();
}

function restablecerCantidadSalida() {
    const cantidad = document.getElementById('cantidadUnidadesSalida');
    const hidden = document.getElementById('cantidadSalida');
    const aviso = document.getElementById('avisoPresentacionSalida');
    const select = document.getElementById('selectTipoSalida');
    if (cantidad) cantidad.value = '1';
    if (hidden) hidden.value = '1';
    if (aviso) aviso.hidden = true;
    if (select) {
        select.style.display = 'none';
        select.value = 'unidad';
    }
}

function aplicarFiltro(datos) {
    if (!Array.isArray(datos)) return [];
    return datos.filter(item => {
        const stock = obtenerStock(item);
        if (filtroActivo === "disponibles") return stock > 0;
        if (filtroActivo === "stock-bajo") return stock >= 1 && stock <= 5;
        if (filtroActivo === "sin-stock") return stock === 0;
        if (filtroActivo === "criticos") return stock === 0 || (item.stockCritico > 0 && stock <= item.stockCritico);
        if (filtroActivo === "todos" || !filtroActivo) return true;
        const categoriaItem = normalizarTexto(item.categoriaID);
        const categoriaFiltro = normalizarTexto(filtroActivo);
        return categoriaItem === categoriaFiltro || categoriaItem.includes(categoriaFiltro) || categoriaFiltro.includes(categoriaItem);
    });
}

function configurarBuscador() {
    const input = document.getElementById("inputBusqueda");
    if (!input) return;
    let timeoutBusqueda = null;
    input.addEventListener("input", () => {
        clearTimeout(timeoutBusqueda);
        timeoutBusqueda = setTimeout(() => {
            const valor = input.value;
            // Limpiar estado expandido al cambiar búsqueda
            limpiarExpandedCategories();
            const resultados = aplicarFiltro(filtrarArticulos(valor));
            renderizarArticulos(resultados);
        }, 300);
    });
}

function configurarBuscadorGlobal() {
    const input = document.getElementById("globalSearch");
    if (!input) return;
    let timeoutBusqueda = null;
    input.addEventListener("input", () => {
        clearTimeout(timeoutBusqueda);
        timeoutBusqueda = setTimeout(() => {
            const termino = input.value.trim();
            const paginaActiva = document.querySelector('.pagina.activa')?.id?.replace('pagina-', '') || 'inventario';

            if (paginaActiva === 'inventario' || paginaActiva === 'calle3') {
                // Limpiar estado expandido al cambiar búsqueda global
                if (paginaActiva === 'inventario') limpiarExpandedCategories();
                const resultados = aplicarFiltro(filtrarArticulos(termino));
                renderizarArticulos(resultados);
                // Sincronizar input local si existe
                const inputLocal = document.getElementById('inputBusqueda');
                if (inputLocal && inputLocal !== input) inputLocal.value = termino;
            } else if (paginaActiva === 'pedidos') {
                filtroBusquedaPedidos = termino;
                renderizarHojaSeguimiento();
                // Sincronizar input local si existe (por compatibilidad)
                const inputLocal = document.getElementById('inputBusquedaPedidos');
                if (inputLocal && inputLocal !== input) inputLocal.value = termino;
            } else if (paginaActiva === 'movimientos') {
                cargarMovimientos({ busqueda: termino });
            }
        }, 300);
    });
}

function configurarBuscadorCalle3() {
    const input = document.getElementById("inputBusquedaCalle3");
    if (!input) return;
    let timeoutBusqueda = null;
    input.addEventListener("input", () => {
        clearTimeout(timeoutBusqueda);
        timeoutBusqueda = setTimeout(() => {
            const termino = input.value;
            const terminoNormalizado = normalizarTexto(termino);
            let filtrados = articulos.filter(item => String(item.ubicacion || '').trim() === 'Calle 3');
            if (terminoNormalizado) {
                filtrados = filtrados.filter(item => {
                    const idCoincideExacto = normalizarTexto(item.id) === terminoNormalizado;
                    const camposParciales = [item.articulo, item.categoriaID, item.patrimonio];
                    const coincideParcial = camposParciales.some(campo => normalizarTexto(campo).includes(terminoNormalizado));
                    return idCoincideExacto || coincideParcial;
                });
            }
            renderizarArticulosCalle3(filtrados);
        }, 300);
    });
}

// ============================================================
// 6. SELECT DE CATEGORÍAS
// ============================================================
function renderizarSelectCategorias() {
    const select = document.getElementById('selectUbicacion');
    if (!select) return;

    const valorActual = select.value || 'todos';
    select.innerHTML = '<option value="todos">Todas las categorías</option>' +
        '<option value="criticos">⚠️ Solo Stock Crítico</option>';

    const categorias = new Set();
    articulos.forEach(item => {
        if (item.categoriaID && item.categoriaID.trim() !== '') {
            categorias.add(item.categoriaID.trim());
        }
    });

    Array.from(categorias).sort().forEach(cat => {
        const option = document.createElement('option');
        option.value = cat;
        option.textContent = cat;
        select.appendChild(option);
    });

    if (Array.from(select.options).some(o => o.value === valorActual)) {
        select.value = valorActual;
    }

    if (!select.dataset.listener) {
        select.addEventListener('change', () => {
            filtroActivo = select.value;
            // Limpiar estado expandido al cambiar filtro de categoría
            limpiarExpandedCategories();
            const resultados = aplicarFiltro(articulos);
            renderizarArticulos(resultados);
        });
        select.dataset.listener = 'true';
    }
}

// ============================================================
// 7. BUSCADORES CON DROPDOWN — Componente Unificado
// ============================================================
/**
 * Dropdown - Componente unificado para buscadores con lista desplegable
 * Reemplaza las 5 implementaciones duplicadas anteriores
 */
class Dropdown {
    constructor(options) {
        this.input = options.input;
        this.dropdown = options.dropdown;
        this.hidden = options.hidden || null;
        this.dataSource = options.dataSource;
        this.filter = options.filter || this.defaultFilter;
        this.renderItem = options.renderItem;
        this.onSelect = options.onSelect;
        this.onClose = options.onClose || (() => {});
        this.maxResults = options.maxResults || 0;
        this.allowFreeText = options.allowFreeText || false;
        this.freeTextLabel = options.freeTextLabel || 'Usar: <strong>${value}</strong> <span class="id-articulo">(texto libre)</span>';
        this.keyboardNav = options.keyboardNav !== false;
        this.clickOutsideSelector = options.clickOutsideSelector || '.buscador-articulo-group';
        this.minChars = options.minChars || 1;
        this.debounceMs = options.debounceMs || 0;

        this.selectedIndex = -1;
        this.debounceTimer = null;
        this.abortController = null;
        this.isOpen = false;

        // Guardar referencias a handlers para poder removerlos en destroy()
        this._handlers = {
            focus: null,
            input: null,
            keydownNav: null,
            keydownEscape: null,
            clickOutside: null
        };

        this.init();
    }

    defaultFilter(items, termino) {
        // 1. Normalizar el término de búsqueda (quitar tildes, minúsculas)
        // 2. Convertir guiones o barras en espacios para unificar
        const terminoLimpio = normalizarTexto(termino).replace(/[-_/]/g, ' ');
        if (!terminoLimpio) return [];

        // Separar la búsqueda en palabras (ej: "coca cola" -> ["coca", "cola"])
        const palabras = terminoLimpio.split(/\s+/).filter(p => p.length > 0);

        return items.filter(item => {
            // Preparar el texto del artículo y la categoría de la misma forma
            const textoArticulo = normalizarTexto(item.articulo || item.nombre || '').replace(/[-_/]/g, ' ');
            const textoCategoria = normalizarTexto(item.categoriaID || '').replace(/[-_/]/g, ' ');
            const textoCompleto = textoArticulo + ' ' + textoCategoria;

            // Devolver true solo si TODAS las palabras buscadas están presentes
            return palabras.every(palabra => textoCompleto.includes(palabra));
        });
    }

    init() {
        if (!this.input || !this.dropdown) return;

        // Focus event - show dropdown if there's content
        this._handlers.focus = () => {
            const valor = this.input.value.trim();
            if (valor.length >= this.minChars) {
                this.filtrar(valor);
            }
        };
        this.input.addEventListener('focus', this._handlers.focus);

        // Input event with optional debounce
        this._handlers.input = (e) => {
            const valor = e.target.value.trim();

            if (this.hidden) {
                this.hidden.value = valor;
            }

            if (this.debounceMs > 0) {
                clearTimeout(this.debounceTimer);
                this.debounceTimer = setTimeout(() => {
                    this.filtrar(valor);
                }, this.debounceMs);
            } else {
                this.filtrar(valor);
            }
        };
        this.input.addEventListener('input', this._handlers.input);

        // Keyboard navigation
        if (this.keyboardNav) {
            this._handlers.keydownNav = (e) => this.handleKeydown(e);
            this.input.addEventListener('keydown', this._handlers.keydownNav);
        }

        // Click outside to close
        this._handlers.clickOutside = (e) => {
            if (!e.target.closest(this.clickOutsideSelector)) {
                this.close();
            }
        };
        document.addEventListener('click', this._handlers.clickOutside);

        // Escape key to close
        this._handlers.keydownEscape = (e) => {
            if (e.key === 'Escape') {
                this.close();
            }
        };
        this.input.addEventListener('keydown', this._handlers.keydownEscape);
    }

    filtrar(texto) {
        if (texto.length < this.minChars) {
            this.close();
            return;
        }

        // Cancel any pending async operation
        if (this.abortController) {
            this.abortController.abort();
        }
        this.abortController = new AbortController();

        const items = typeof this.dataSource === 'function'
            ? this.dataSource()
            : this.dataSource;

        let resultados = this.filter(items, texto);

        if (this.maxResults > 0) {
            resultados = resultados.slice(0, this.maxResults);
        }

        this.render(resultados, texto);
    }

    render(resultados, textoOriginal) {
        this.dropdown.innerHTML = '';
        this.selectedIndex = -1;

        if (resultados.length === 0) {
            if (this.allowFreeText && textoOriginal.length >= this.minChars) {
                this.addFreeTextOption(textoOriginal);
            } else {
                this.addNoResultsItem();
            }
            this.open();
            return;
        }

        resultados.forEach((item, index) => {
            const li = document.createElement('li');
            li.innerHTML = this.renderItem(item);
            li.dataset.index = index;
            li.dataset.id = item.id || '';
            li.addEventListener('click', () => this.selectItem(item));
            this.dropdown.appendChild(li);
        });

        if (this.allowFreeText && textoOriginal.length >= this.minChars) {
            this.addFreeTextOption(textoOriginal);
        }

        this.open();
    }

    addNoResultsItem() {
        const li = document.createElement('li');
        li.textContent = 'No se encontraron resultados';
        li.style.color = 'var(--text-muted)';
        li.style.fontStyle = 'italic';
        li.style.cursor = 'default';
        this.dropdown.appendChild(li);
    }

    addFreeTextOption(valor) {
        const li = document.createElement('li');
        li.innerHTML = this.freeTextLabel.replace('${value}', escapeHtml(valor));
        li.addEventListener('click', () => {
            if (this.hidden) this.hidden.value = valor;
            this.close();
            this.onSelect({ freeText: true, value: valor }, this.input, this.hidden, this.dropdown);
        });
        this.dropdown.appendChild(li);
    }

    selectItem(item) {
        this.input.value = item.articulo || item.nombre || '';
        if (this.hidden) this.hidden.value = item.id || '';
        this.close();
        this.onSelect(item, this.input, this.hidden, this.dropdown);
    }

    handleKeydown(e) {
        const items = this.dropdown.querySelectorAll('li');
        if (items.length === 0) return;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            this.selectedIndex = (this.selectedIndex + 1) % items.length;
            this.updateSelection(items);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            this.selectedIndex = (this.selectedIndex - 1 + items.length) % items.length;
            this.updateSelection(items);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (this.selectedIndex >= 0 && items[this.selectedIndex]) {
                items[this.selectedIndex].click();
            }
        }
    }

    updateSelection(items) {
        items.forEach((li, i) => li.classList.toggle('seleccionado', i === this.selectedIndex));
    }

    open() {
        this.dropdown.classList.add('visible');
        this.isOpen = true;
    }

    close() {
        this.dropdown.classList.remove('visible');
        this.isOpen = false;
        this.selectedIndex = -1;
        this.onClose();
    }

    destroy() {
        // Limpiar timeout de debounce
        clearTimeout(this.debounceTimer);
        this.debounceTimer = null;

        // Cancelar cualquier operación async pendiente
        if (this.abortController) {
            this.abortController.abort();
            this.abortController = null;
        }

        // Remover event listeners del input
        if (this.input) {
            if (this._handlers.focus) this.input.removeEventListener('focus', this._handlers.focus);
            if (this._handlers.input) this.input.removeEventListener('input', this._handlers.input);
            if (this._handlers.keydownNav) this.input.removeEventListener('keydown', this._handlers.keydownNav);
            if (this._handlers.keydownEscape) this.input.removeEventListener('keydown', this._handlers.keydownEscape);
        }

        // Remover event listener global de click outside
        if (this._handlers.clickOutside) {
            document.removeEventListener('click', this._handlers.clickOutside);
        }

        // Limpiar referencias
        this._handlers = {
            focus: null,
            input: null,
            keydownNav: null,
            keydownEscape: null,
            clickOutside: null
        };
    }
}

// Función helper para mantener compatibilidad
function configurarBuscadorDropdown(inputId, hiddenId, dropdownId, previewId) {
    const input = document.getElementById(inputId);
    const hidden = document.getElementById(hiddenId);
    const dropdown = document.getElementById(dropdownId);
    if (!input || !hidden || !dropdown) return;

    // Anti-doble init: si ya está inicializado, no hacer nada
    if (input.dataset.dropdownInit === 'true') return;
    input.dataset.dropdownInit = 'true';

    const instance = new Dropdown({
        input,
        dropdown,
        hidden,
        dataSource: () => articulos,
        minChars: 1,
        debounceMs: 150,
        keyboardNav: true,
        clickOutsideSelector: '.buscador-articulo-group',
        renderItem: (item) => `${escapeHtml(item.articulo)}`,
        onSelect: (item) => {
            if (item.freeText) return;
            input.value = item.articulo;
            hidden.value = item.id;
            if (previewId) mostrarVistaPrevia(item.id, previewId);
        }
    });
    dropdownInstances.push(instance);
}

function configurarBuscadorDropdownRelevamiento() {
    const input = document.getElementById('inputArticuloRelevamiento');
    const hidden = document.getElementById('articuloIdRelevamiento');
    const dropdown = document.getElementById('listaArticulosCustomRelevamiento');
    if (!input || !hidden || !dropdown) return;

    // Anti-doble init
    if (input.dataset.dropdownInit === 'true') return;
    input.dataset.dropdownInit = 'true';

    const instance = new Dropdown({
        input,
        dropdown,
        hidden,
        dataSource: () => articulos,
        minChars: 1,
        debounceMs: 150,
        keyboardNav: true,
        clickOutsideSelector: '.buscador-articulo-group',
        renderItem: (item) => `${escapeHtml(item.articulo)}`,
        onSelect: (item) => {
            if (item.freeText) return;
            input.value = item.articulo;
            hidden.value = item.id;
            mostrarStockSistemaRelevamiento(item.id);
        },
        onClose: () => {
            if (!hidden.value) {
                document.getElementById('stockSistema').value = '—';
                document.getElementById('diferencia').value = '—';
                document.getElementById('vistaPreviaContenidoRelevamiento').innerHTML = '<p class="placeholder">Seleccioná un artículo para ver su stock actual</p>';
            }
        }
    });
    dropdownInstances.push(instance);
}

// ============================================================
// 8. VISTA PREVIA DEL ARTÍCULO
// ============================================================
function mostrarVistaPrevia(id, contenedorId) {
    const item = articulos.find(a => String(a.id) === String(id));
    if (!item) return;
    const stock = obtenerStock(item);
    let estadoClase = 'badge-disponible';
    let estadoTexto = 'Disponible';
    if (stock === 0) { estadoClase = 'badge-sin-stock'; estadoTexto = 'Sin stock'; }
    else if (stock <= 5) { estadoClase = 'badge-critico'; estadoTexto = 'Crítico'; }
    else if (stock <= 10) { estadoClase = 'badge-bajo'; estadoTexto = 'Bajo'; }

    const multiplicador = obtenerMultiplicadorUnidades(item);
    const presentacion = obtenerNombrePresentacion(item);
    const presentacionHTML = multiplicador > 1
        ? `<div style="margin-top: 15px; font-size: 0.85rem; color: var(--text-muted);">Presentación: ${escapeHtml(presentacion)} de ${formatearUnidades(multiplicador)}</div>`
        : '';

    const contenedor = document.getElementById(contenedorId);
    if (!contenedor) return;
    contenedor.innerHTML = `
        <div class="articulo-preview">
            <div class="nombre">${escapeHtml(item.articulo)}</div>
            <div class="stock-grande">${stock}</div>
            <div style="color: var(--text-muted);">unidades actuales</div>
            <div class="detalle">
                <span class="badge ${estadoClase}">${estadoTexto}</span>
                ${item.stockMin ? `<span style="color:var(--text-muted);font-size:0.85rem;">Mínimo: ${item.stockMin}</span>` : ''}
            </div>
            ${presentacionHTML}
        </div>
    `;
}

// ============================================================
// 9. REGISTRO DE ENTRADAS
// ============================================================
async function registrarEntrada(e) {
    e.preventDefault();
    const id = document.getElementById("articuloId").value;
    actualizarCalculoEntrada();
    const cantidad = Number.parseInt(document.getElementById("cantidad").value, 10);
    
    const proveedor = document.getElementById("proveedor").value.trim();
    const factura = document.getElementById("factura").value.trim();
    const tipoCompra = document.getElementById("tipoCompra").value.trim();
    const observaciones = document.getElementById("observaciones").value.trim();
    const fecha = document.getElementById("fechaEntrada").value || obtenerFechaLocal();

    if (!id) { mostrarToast('Seleccioná un artículo', 'error'); return; }
    if (isNaN(cantidad) || cantidad <= 0) { mostrarToast('Cantidad inválida', 'error'); return; }

    const hayDatosFaltantes = !proveedor || !factura || !tipoCompra;

    const btn = document.getElementById('btnRegistrar');
    btn.disabled = true;
    btn.textContent = 'Registrando...';
    try {
        const payload = {
            accion: 'registrarEntrada',
            id: id,
            cantidad: cantidad,
            proveedor: proveedor || 'S/D',
            ordenCompra: factura || 'S/D',
            tipoCompra: tipoCompra || 'S/D',
            observacion: observaciones,
            fecha: fecha,
            incompleto: hayDatosFaltantes
        };
        
        const resultado = await apiService.post(payload);
        if (resultado && resultado.exito === false) throw new Error(resultado.error || 'Error desconocido');

        const articuloSel = articulos.find(a => String(a.id) === String(id));
        const nombreArticulo = articuloSel ? articuloSel.articulo : ('ID ' + id);
        
        mostrarCartel('⬆️', 'ENTRADA REGISTRADA', `${nombreArticulo} · +${cantidad} unidades`, 'entrada');

        document.getElementById('formEntrada').reset();
        document.getElementById('articuloId').value = '';
        document.getElementById('vistaPreviaContenido').innerHTML = '<p class="placeholder">Seleccioná un artículo para ver su stock actual</p>';
        document.getElementById('registradoPor').value = 'Samuel Steves';
        restablecerCantidadEntrada();
        await cargarArticulos();
        await cargarUltimasEntradas();
        movimientos = [];
    } catch (error) {
        mostrarToast(`Error: ${error.message}`, 'error');
        console.error(error);
    } finally {
        btn.disabled = false;
        btn.textContent = 'Registrar entrada';
    }
}

// ============================================================
// 10. REGISTRO DE SALIDAS
// ============================================================
async function registrarSalida(e) {
    e.preventDefault();
    const id = document.getElementById("articuloIdSalida").value;
    
    const inputCantidad = document.getElementById("cantidadUnidadesSalida");
    const selectTipo = document.getElementById("selectTipoSalida");
    const cantIngresada = Number.parseInt(inputCantidad.value, 10);
    const tipoSeleccionado = selectTipo ? selectTipo.value : 'unidad';
    
    if (!validarDestinoSalida()) {
        mostrarToast('Ingresá el destino o dirección', 'error');
        return;
    }
    
    const destino = document.getElementById("destinoSalida").value.trim();
    const factura = document.getElementById("facturaSalida").value.trim();
    let observaciones = document.getElementById("observacionesSalida").value.trim();
    const fecha = document.getElementById("fechaSalida").value;

    if (!id) { mostrarToast('Seleccioná un artículo', 'error'); return; }
    if (isNaN(cantIngresada) || cantIngresada <= 0) { mostrarToast('Cantidad inválida', 'error'); return; }

    const articuloSel = articulos.find(a => String(a.id) === String(id));
    const multiplicador = obtenerMultiplicadorUnidades(articuloSel);
    const nombreArticulo = articuloSel ? articuloSel.articulo : ('ID ' + id);
    
    let cantidadUnidadesReales = cantIngresada;
    if (tipoSeleccionado === 'pack' && multiplicador > 1) {
        cantidadUnidadesReales = cantIngresada * multiplicador;
        const textoPack = `[Salida: ${cantIngresada} ${obtenerNombrePresentacion(articuloSel)}(s)]`;
        observaciones = observaciones ? `${textoPack} ${observaciones}` : textoPack;
    }

    // Validación de stock en frontend antes de enviar al backend
    const stockActual = obtenerStock(articuloSel);
    if (cantidadUnidadesReales > stockActual) {
        mostrarToast(`Stock insuficiente: ${stockActual} unidades disponibles, ${cantidadUnidadesReales} solicitadas`, 'error');
        return;
    }

    const btn = document.getElementById('btnRegistrarSalida');
    btn.disabled = true;
    btn.textContent = 'Registrando...';
    try {
        const payload = {
            accion: 'registrarSalida',
            id: id,
            cantidad: cantidadUnidadesReales,
            destino: destino,
            factura: factura,
            observacion: observaciones,
            fecha: fecha
        };
        const resultado = await apiService.post(payload);
        
        if (resultado && resultado.exito === false) {
            if (resultado.error && resultado.error.toLowerCase().includes('stock insuficiente')) {
                mostrarToast(resultado.error, 'error');
            } else {
                throw new Error(resultado.error || 'Error desconocido');
            }
            return;
        }

        mostrarCartel('⬇️', 'SALIDA REGISTRADA', `${nombreArticulo} · -${cantidadUnidadesReales} unidades`, 'salida');

        document.getElementById('formSalida').reset();
        document.getElementById('articuloIdSalida').value = '';
        document.getElementById('vistaPreviaContenidoSalida').innerHTML = '<p class="placeholder">Seleccioná un artículo para ver su stock actual</p>';
        document.getElementById('registradoPorSalida').value = 'Samuel Steves';
        
        restablecerCantidadSalida();
        await cargarArticulos();
        await cargarUltimasSalidas();
        movimientos = [];
    } catch (error) {
        mostrarToast(`Error: ${error.message}`, 'error');
        console.error(error);
    } finally {
        btn.disabled = false;
        btn.textContent = 'Registrar salida';
    }
}

// ============================================================
// 11. ÚLTIMAS ENTRADAS Y SALIDAS
// ============================================================
async function cargarUltimasEntradas() {
    const contenedor = document.getElementById('ultimasEntradasContenido');
    if (!contenedor) return;
    try {
        const resultado = await apiService.post({ accion: 'ultimasEntradas', cantidad: 5 });
        if (resultado && resultado.exito === false) throw new Error(resultado.error);
        const datos = Array.isArray(resultado) ? resultado : [];
        if (datos.length === 0) {
            contenedor.innerHTML = '<p class="placeholder">Sin movimientos recientes</p>';
            return;
        }
        let html = '<ul class="lista-entradas">';
        datos.forEach(mov => {
            const fecha = mov.fecha ? new Date(mov.fecha).toLocaleDateString('es-AR') : '';
            const proveedor = mov.proveedor || '—';
            const orden = mov.orden || '';
            const cantidad = mov.cantidad || 0;
            const nombre = mov.nombre || mov.articulo || `ID ${mov.id}`;
            html += `
                <li>
                    <div class="item-nombre">${escapeHtml(nombre)}</div>
                    <div class="item-detalle">${fecha} · ${escapeHtml(proveedor)} ${orden ? '· '+escapeHtml(orden) : ''}</div>
                    <div class="item-cantidad">+${cantidad}</div>
                </li>
            `;
        });
        html += '</ul>';
        contenedor.innerHTML = html;
    } catch (error) {
        console.error('Error cargando últimas entradas:', error);
        contenedor.innerHTML = `<p class="placeholder">⚠️ Error al cargar: ${escapeHtml(error.message)}</p>`;
    }
}

async function cargarUltimasSalidas() {
    const contenedor = document.getElementById('ultimasSalidasContenido');
    if (!contenedor) return;
    try {
        const resultado = await apiService.post({ accion: 'ultimasSalidas', cantidad: 5 });
        if (resultado && resultado.exito === false) throw new Error(resultado.error);
        const datos = Array.isArray(resultado) ? resultado : [];
        if (datos.length === 0) {
            contenedor.innerHTML = '<p class="placeholder">Sin movimientos recientes</p>';
            return;
        }
        let html = '<ul class="lista-salidas">';
        datos.forEach(mov => {
            const fecha = mov.fecha ? new Date(mov.fecha).toLocaleDateString('es-AR') : '';
            const destino = mov.destino || '—';
            const factura = mov.factura || '';
            const cantidad = mov.cantidad || 0;
            const nombre = mov.nombre || mov.articulo || `ID ${mov.id}`;
            html += `
                <li>
                    <div class="item-nombre">${escapeHtml(nombre)}</div>
                    <div class="item-detalle">${fecha} · ${escapeHtml(destino)} ${factura ? '· '+escapeHtml(factura) : ''}</div>
                    <div class="item-cantidad" style="color: #dc2626;">-${cantidad}</div>
                </li>
            `;
        });
        html += '</ul>';
        contenedor.innerHTML = html;
    } catch (error) {
        console.error('Error cargando últimas salidas:', error);
        contenedor.innerHTML = `<p class="placeholder">⚠️ Error al cargar: ${escapeHtml(error.message)}</p>`;
    }
}

// ============================================================
// 12. MOVIMIENTOS
// ============================================================
const MOV_POR_LOTE = 100;
let movimientosFiltrados = [];
let movimientosVisibles = 0;

async function cargarMovimientos() {
    const contenedor = document.getElementById('contenedorMovimientos');
    if (!contenedor) return;

    if (movimientos.length > 0) {
        renderizarMovimientos(movimientos);
        return;
    }

    contenedor.innerHTML = '<p class="placeholder">Cargando movimientos...</p>';

    try {
        const resultado = await apiService.post({ accion: 'listarMovimientos' });
        if (resultado && resultado.exito === false) {
            throw new Error(resultado.error || 'Error al obtener movimientos');
        }
        movimientos = Array.isArray(resultado) ? resultado : [];

        prepararTimestampsMovimientos(movimientos);

        renderizarMovimientos(movimientos);
    } catch (error) {
        console.error('Error cargando movimientos:', error);
        contenedor.innerHTML = `<p class="placeholder">⚠️ Error al cargar: ${escapeHtml(error.message)}</p>`;
    }
}

function prepararTimestampsMovimientos(datos) {
    datos.forEach(m => {
        m._ts = m.fecha ? new Date(m.fecha).getTime() : 0;
    });
}

function renderizarMovimientos(datos) {
    const contenedor = document.getElementById('contenedorMovimientos');
    if (!contenedor) return;

    const texto = (document.getElementById('inputBusquedaMov')?.value || '').trim().toLowerCase();
    const tipo = document.getElementById('selectTipoMov')?.value || 'todos';

    let filtrados = datos;

    if (tipo !== 'todos') {
        filtrados = filtrados.filter(m => m.tipo === tipo);
    }

    if (texto) {
        const t = normalizarTexto(texto);
        filtrados = filtrados.filter(m => {
            const campos = [
                m.nombre,
                m.idArticulo,
                m.proveedor,
                m.destino,
                m.observacion,
                m.ordenCompra,
                m.factura
            ].filter(Boolean);
            return campos.some(c => normalizarTexto(c).includes(t));
        });
    }

    filtrados = [...filtrados].sort((a, b) => (b._ts ?? 0) - (a._ts ?? 0));

    if (filtrados.length === 0) {
        movimientosFiltrados = [];
        movimientosVisibles = 0;
        contenedor.innerHTML = '<p class="placeholder">No hay movimientos para mostrar.</p>';
        return;
    }

    movimientosFiltrados = filtrados;
    movimientosVisibles = Math.min(MOV_POR_LOTE, filtrados.length);

    const filas = generarFilasMovimientos(filtrados.slice(0, movimientosVisibles));
    const hayMas = filtrados.length > movimientosVisibles;

    contenedor.innerHTML = `
        <p class="placeholder" style="margin: 0.5rem 0;">Mostrando ${movimientosVisibles} de ${filtrados.length} movimientos</p>
        <div class="inventario-tabla-wrapper">
            <table class="inventario-tabla">
                <thead>
                    <tr>
                        <th>Fecha</th>
                        <th>Tipo</th>
                        <th>Artículo</th>
                        <th>Cantidad</th>
                        <th>Origen / Destino</th>
                        <th>Detalle</th>
                        <th>Remito</th>
                    </tr>
                </thead>
                <tbody>${filas}</tbody>
            </table>
        </div>
        ${hayMas ? `
        <div style="text-align: center; margin: 1rem 0;">
            <button class="btn-exportar" id="btnVerMasMov" type="button">Ver más (${filtrados.length - movimientosVisibles} restantes)</button>
        </div>` : ''}
    `;

    const btnVerMas = document.getElementById('btnVerMasMov');
    if (btnVerMas) {
        btnVerMas.addEventListener('click', verMasMovimientos);
    }

    // Event delegation para botones "Ver Remito" en la tabla
    const tabla = contenedor.querySelector('.inventario-tabla');
    if (tabla) {
        tabla.addEventListener('click', (e) => {
            const btn = e.target.closest('.btn-ver-remito');
            if (btn && !btn.disabled) {
                const pdfUrl = btn.dataset.pdfUrl;
                const pedidoId = btn.dataset.pedidoId;
                const remito = btn.dataset.remito;
                if (pdfUrl && pdfUrl.startsWith('http')) {
                    window.open(pdfUrl, '_blank', 'noopener,noreferrer');
                } else if (pedidoId) {
                    abrirRemitoPDF(pedidoId, pdfUrl, btn);
                } else if (remito) {
                    mostrarToast(`Remito: ${remito} (PDF no disponible)`, 'error');
                }
            }
        });
    }
}

function generarFilasMovimientos(datos) {
    let filas = '';
    datos.forEach(m => {
        const fecha = m.fecha ? new Date(m.fecha).toLocaleString('es-AR', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        }) : '—';

        const esEntrada = m.tipo === 'Entrada';
        const tipoClase = esEntrada ? 'badge-disponible' : 'badge-sin-stock';
        const tipoTexto = m.tipo || '—';

        const origenDestino = esEntrada
            ? (m.proveedor || '—')
            : (m.destino || m.proveedor || '—');

        const nota = m.ordenCompra || m.factura || '—';
        const detalle = m.observacion || '—';

        let cantTexto = '';
        let cantColor = '#dc2626';

        if (m.tipo === 'Entrada') {
            cantTexto = `+${m.cantidad}`;
            cantColor = '#16a34a';
        } else if (m.tipo === 'Salida') {
            cantTexto = `-${m.cantidad}`;
            cantColor = '#dc2626';
        } else if (m.tipo === 'Relevamiento') {
            const dif = Number(m.cantidad) || 0;
            cantTexto = dif > 0 ? `+${dif}` : `${dif}`;
            cantColor = dif > 0 ? '#16a34a' : '#dc2626';
        } else {
            cantTexto = String(m.cantidad);
        }

        // Columna Remito: botón "Ver Remito" para salidas con remito
        let remitoHtml = '<span class="sin-remito">—</span>';
        if (m.tipo === 'Salida' && m.remito) {
            const pdfUrl = m.pdfUrl || '';
            const tienePdf = pdfUrl && pdfUrl.startsWith('http');
            const remitoLabel = tienePdf ? 'Ver Remito' : `Remito: ${escapeHtml(m.remito)}`;
            const ariaLabel = tienePdf ? 'Ver remito de entrega' : `Remito ${escapeHtml(m.remito)} (PDF no disponible)`;

            remitoHtml = `
                <button type="button" class="btn-ver-remito${tienePdf ? '' : ' sin-remito'}"
                        data-pedido-id="${escapeHtml(m.idPedido || '')}"
                        data-pdf-url="${escapeHtml(pdfUrl)}"
                        data-remito="${escapeHtml(m.remito)}"
                        aria-label="${ariaLabel}"
                        ${!tienePdf ? 'disabled' : ''}
                        title="${tienePdf ? 'Ver remito en nueva pestaña' : 'PDF no disponible'}">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:16px;height:16px;margin-right:0.35rem;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                    <span class="btn-text">${remitoLabel}</span>
                </button>
            `;
        }

        filas += `
            <tr>
                <td>${fecha}</td>
                <td><span class="badge ${tipoClase}">${tipoTexto}</span></td>
                <td><strong>${escapeHtml(m.nombre || m.idArticulo || '—')}</strong></td>
                <td style="font-weight:700;color:${cantColor};">${cantTexto}</td>
                <td>${escapeHtml(origenDestino)}</td>
                <td>${escapeHtml(nota)}${detalle !== '—' ? ' · ' + escapeHtml(detalle) : ''}</td>
                <td>${remitoHtml}</td>
            </tr>
        `;
    });
    return filas;
}

function verMasMovimientos() {
    const contenedor = document.getElementById('contenedorMovimientos');
    if (!contenedor) return;

    const total = movimientosFiltrados.length;

    const nuevos = movimientosFiltrados.slice(movimientosVisibles, movimientosVisibles + MOV_POR_LOTE);
    if (nuevos.length === 0) return;

    const tbody = contenedor.querySelector('.inventario-tabla tbody');
    if (!tbody) return;

    tbody.insertAdjacentHTML('beforeend', generarFilasMovimientos(nuevos));
    movimientosVisibles += nuevos.length;

    const contador = contenedor.querySelector('.placeholder');
    if (contador) contador.textContent = `Mostrando ${movimientosVisibles} de ${total} movimientos`;

    const btn = document.getElementById('btnVerMasMov');
    if (btn) {
        if (movimientosVisibles >= total) {
            btn.closest('div').remove();
        } else {
            btn.textContent = `Ver más (${total - movimientosVisibles} restantes)`;
        }
    }
}

function configurarMovimientos() {
    const inputBusqueda = document.getElementById('inputBusquedaMov');
    const selectTipo = document.getElementById('selectTipoMov');
    const btnActualizar = document.getElementById('btnActualizarMov');

    if (inputBusqueda) {
        inputBusqueda.addEventListener('input', () => {
            clearTimeout(window._movBusquedaTimeout);
            window._movBusquedaTimeout = setTimeout(() => {
                renderizarMovimientos(movimientos);
            }, 300);
        });
    }
    if (selectTipo) {
        selectTipo.addEventListener('change', () => renderizarMovimientos(movimientos));
    }
    if (btnActualizar) {
        btnActualizar.addEventListener('click', () => {
            movimientos = [];
            cargarMovimientos();
        });
    }
}

// ============================================================
// 13. MENÚ LATERAL COLAPSABLE
// ============================================================
// NOTA: La lógica del menú (hamburguesa + overlay en TODAS las pantallas)
// ahora está en js/sidebar.js para evitar conflictos.
// Esta función queda vacía por compatibilidad (se llama desde DOMContentLoaded).
function configurarMenu() {
    // No-op: sidebar.js maneja el toggle del menú y overlay
}

// ============================================================
// 14. DIRECCIONES OFICIALES
// ============================================================
let direccionesOficiales = [];

async function cargarDireccionesOficiales() {
    try {
        const resultado = await apiService.post({ accion: 'listarDirecciones' });
        if (resultado && resultado.exito === false) throw new Error(resultado.error);
        direccionesOficiales = Array.isArray(resultado) ? resultado : [];
    } catch (error) {
        console.error('Error cargando direcciones oficiales:', error);
        direccionesOficiales = [];
    }
    configurarBuscadorDestinos();
}

function configurarBuscadorDestinos() {
    const input = document.getElementById('inputDestinoSalida');
    const hidden = document.getElementById('destinoSalida');
    const dropdown = document.getElementById('listaDestinosCustom');
    if (!input || !hidden || !dropdown) return;

    // Anti-doble init
    if (input.dataset.dropdownInit === 'true') return;
    input.dataset.dropdownInit = 'true';

    const instance = new Dropdown({
        input,
        dropdown,
        hidden,
        dataSource: () => direccionesOficiales || [],
        minChars: 1,
        debounceMs: 150,
        keyboardNav: false,
        clickOutsideSelector: '.destino-input-wrapper',
        allowFreeText: true,
        maxResults: 0,
        renderItem: (dir) => `${escapeHtml(dir.nombre)} <span class="id-articulo">${escapeHtml(dir.tipo || '')}</span>`,
        freeTextLabel: `Usar: <strong>\${value}</strong> <span class="id-articulo">(texto libre)</span>`,
        filter: (items, termino) => {
            const terminoNorm = normalizarTexto(termino);
            if (!terminoNorm) return [];
            const palabras = terminoNorm.split(/\s+/).filter(p => p.length > 0);
            return items.filter(item => {
                const textoCompleto = normalizarTexto((item.nombre || '') + ' ' + (item.tipo || '')).replace(/[-_/]/g, ' ');
                return palabras.every(palabra => textoCompleto.includes(palabra));
            });
        },
        onSelect: (item) => {
            if (item.freeText) {
                hidden.value = item.value;
                return;
            }
            input.value = item.nombre;
            hidden.value = item.nombre;
        }
    });
    dropdownInstances.push(instance);
}

function validarDestinoSalida() {
    const hidden = document.getElementById('destinoSalida');
    const input = document.getElementById('inputDestinoSalida');
    if (!hidden || !input) return false;
    const valor = (hidden.value || input.value || '').trim();
    return valor.length > 0;
}

function configurarModalDireccion() {
    const btnAbrir = document.getElementById('btnAgregarDireccion');
    const modal = document.getElementById('modalNuevaDireccion');
    const btnCerrar = document.getElementById('cerrarModalDireccion');
    const btnCancelar = document.getElementById('cancelarModalDireccion');
    const btnGuardar = document.getElementById('guardarModalDireccion');
    const errorEl = document.getElementById('modalDireccionError');
    if (!btnAbrir || !modal) return;

    function abrir() {
        if (errorEl) errorEl.textContent = '';
        modal.style.display = 'flex';
        const nombre = document.getElementById('nuevaDireccionNombre');
        if (nombre) nombre.focus();
    }
    function cerrar() {
        modal.style.display = 'none';
    }

    btnAbrir.addEventListener('click', abrir);
    if (btnCerrar) btnCerrar.addEventListener('click', cerrar);
    if (btnCancelar) btnCancelar.addEventListener('click', cerrar);

    if (btnGuardar) {
        btnGuardar.addEventListener('click', async function() {
            const nombre = document.getElementById('nuevaDireccionNombre').value.trim();
            const tipo = document.getElementById('nuevaDireccionTipo').value;
            const superior = document.getElementById('nuevaDireccionSuperior').value.trim();

            if (!nombre) {
                if (errorEl) errorEl.textContent = 'El nombre es obligatorio';
                return;
            }

            btnGuardar.disabled = true;
            btnGuardar.textContent = 'Guardando...';
            try {
                const resultado = await apiService.post({
                    accion: 'guardarDireccion',
                    nombre: nombre,
                    tipo: tipo,
                    dependenciaSuperior: superior
                });
                if (resultado && resultado.exito === false) {
                    throw new Error(resultado.error || 'Error al guardar');
                }
                mostrarToast('Dirección guardada correctamente', 'exito');
                cerrar();
                document.getElementById('nuevaDireccionNombre').value = '';
                document.getElementById('nuevaDireccionSuperior').value = '';
                await cargarDireccionesOficiales();

                const input = document.getElementById('inputDestinoSalida');
                const hidden = document.getElementById('destinoSalida');
                if (input) input.value = nombre;
                if (hidden) hidden.value = nombre;
            } catch (error) {
                if (errorEl) errorEl.textContent = error.message;
            } finally {
                btnGuardar.disabled = false;
                btnGuardar.textContent = 'Guardar dirección';
            }
        });
    }
}

// ============================================================
// 15. REGISTRAR RELEVAMIENTO
// ============================================================
async function registrarRelevamiento(e) {
    e.preventDefault();

    const id = document.getElementById("articuloIdRelevamiento").value;
    const stockReal = parseFloat(document.getElementById("stockReal").value);
    const observaciones = document.getElementById("observacionesRelevamiento").value.trim();
    const fecha = obtenerFechaLocal();

    if (!id) { mostrarToast('Seleccioná un artículo', 'error'); return; }
    if (isNaN(stockReal) || stockReal < 0) { mostrarToast('El stock real debe ser un número mayor o igual a 0', 'error'); return; }

    const btn = document.getElementById('btnRegistrarRelevamiento');
    btn.disabled = true;
    btn.textContent = 'Registrando...';

    try {
        const payload = {
            accion: 'registrarRelevamiento',
            id: id,
            stockReal: stockReal,
            observacion: observaciones,
            fecha: fecha
        };

        const resultado = await apiService.post(payload);

        if (resultado && resultado.exito === false) {
            throw new Error(resultado.error || 'Error desconocido');
        }

        const dif = resultado.diferencia || 0;
        if (dif === 0) {
            mostrarToast('El stock ya estaba correcto. Sin cambios.', 'exito');
        } else {
            const signo = dif > 0 ? '+' : '';
            const articuloSel = articulos.find(a => String(a.id) === String(id));
            const nombreArticulo = articuloSel ? articuloSel.articulo : ('ID ' + id);
            mostrarCartel('📋', 'RELEVAMIENTO REGISTRADO',
                `${nombreArticulo} · ajuste ${signo}${dif}`, 'relevamiento');
        }

        document.getElementById('formRelevamiento').reset();
        document.getElementById('articuloIdRelevamiento').value = '';
        document.getElementById('stockSistema').value = '—';
        document.getElementById('diferencia').value = '—';
        document.getElementById('registradoPorRelevamiento').value = 'Samuel Steves';
        document.getElementById('vistaPreviaContenidoRelevamiento').innerHTML =
            '<p class="placeholder">Seleccioná un artículo para ver su stock actual</p>';

        await cargarArticulos();
        movimientos = [];

    } catch (error) {
        mostrarToast(`Error: ${error.message}`, 'error');
        console.error(error);
    } finally {
        btn.disabled = false;
        btn.textContent = 'Registrar relevamiento';
    }
}

function actualizarDiferencia() {
    const stockSistemaInput = document.getElementById('stockSistema');
    const stockRealInput = document.getElementById('stockReal');
    const diferenciaInput = document.getElementById('diferencia');
    if (!stockSistemaInput || !stockRealInput || !diferenciaInput) return;

    const sistema = parseFloat(stockSistemaInput.value);
    const real = parseFloat(stockRealInput.value);

    if (isNaN(sistema) || isNaN(real)) {
        diferenciaInput.value = '—';
        diferenciaInput.style.color = 'var(--text-muted)';
        return;
    }

    const dif = real - sistema;
    const signo = dif > 0 ? '+' : '';

    diferenciaInput.value = `${signo}${dif}`;

    if (dif > 0) {
        diferenciaInput.style.color = '#16a34a';
    } else if (dif < 0) {
        diferenciaInput.style.color = '#dc2626';
    } else {
        diferenciaInput.style.color = 'var(--text-muted)';
    }
}

function mostrarStockSistemaRelevamiento(id) {
    const item = articulos.find(a => String(a.id) === String(id));
    if (!item) return;

    const stock = obtenerStock(item);
    const input = document.getElementById('stockSistema');
    if (input) input.value = stock;

    mostrarVistaPrevia(id, 'vistaPreviaContenidoRelevamiento');
    actualizarDiferencia();
}

function irARelevamientoConArticulo(id) {
    navegarAPagina('relevamiento');

    setTimeout(() => {
        const item = articulos.find(a => String(a.id) === String(id));
        if (!item) return;

        const input = document.getElementById('inputArticuloRelevamiento');
        const hidden = document.getElementById('articuloIdRelevamiento');
        // ✅ Sin (ID X)
        if (input) input.value = item.articulo;
        if (hidden) hidden.value = item.id;

        mostrarStockSistemaRelevamiento(item.id);

        const stockReal = document.getElementById('stockReal');
        if (stockReal) {
            stockReal.focus();
            stockReal.value = '';
        }
    }, 100);
}

// ============================================================
// 16. DIRECCIONES - Ranking y detalle
// ============================================================
async function cargarDirecciones() {
    const contenedor = document.getElementById('contenedorRankingDirecciones');
    if (!contenedor) return;

    contenedor.innerHTML = '<p class="placeholder">Cargando ranking...</p>';

    let direccionesReales = [];

    try {
        const resultado = await apiService.post({ accion: 'estadisticasDirecciones' });

        if (resultado && resultado.exito === false) {
            throw new Error(resultado.error || 'Error al obtener direcciones');
        }

        direccionesReales = Array.isArray(resultado) ? resultado : [];

    } catch (error) {
        console.error('Error cargando direcciones:', error);
        contenedor.innerHTML = `<p class="placeholder">⚠️ Error al cargar: ${escapeHtml(error.message)}</p>`;
        return;
    }

    if (direccionesReales.length === 0) {
        contenedor.innerHTML = '<p class="placeholder">Todavía no hay salidas registradas con direcciones oficiales.</p>';
        return;
    }

    const maxTotal = Math.max(...direccionesReales.map(d => d.total));

    let filas = '';
    direccionesReales.slice(0, 10).forEach((dir, index) => {
        const porcentaje = maxTotal > 0 ? (dir.total / maxTotal) * 100 : 0;
        filas += `
            <tr data-direccion="${escapeHtml(dir.direccion)}">
                <td><span class="ranking-numero">${index + 1}</span></td>
                <td><strong>${escapeHtml(dir.direccion)}</strong></td>
                <td>
                    <div class="ranking-barra-wrapper">
                        <div class="ranking-barra">
                            <div class="ranking-barra-relleno" style="width: ${porcentaje}%"></div>
                        </div>
                        <span class="ranking-valor">${dir.total}</span>
                    </div>
                </td>
            </tr>
        `;
    });

    contenedor.innerHTML = `
        <table class="ranking-tabla">
            <thead>
                <tr>
                    <th style="width: 60px;">#</th>
                    <th>Dirección</th>
                    <th>Unidades recibidas</th>
                </tr>
            </thead>
            <tbody>${filas}</tbody>
        </table>
    `;

    const primeraFila = contenedor.querySelector('tbody tr');
    if (primeraFila) primeraFila.classList.add('activo');

    contenedor.querySelectorAll('tbody tr').forEach(tr => {
        tr.addEventListener('click', function() {
            const nombre = this.dataset.direccion;
            const dir = direccionesReales.find(d => d.direccion === nombre);
            if (!dir) return;

            contenedor.querySelectorAll('tbody tr').forEach(r => r.classList.remove('activo'));
            this.classList.add('activo');

            mostrarDetalleDireccion({
                nombre: dir.direccion,
                total: dir.total,
                articulos: dir.articulos
            });
        });
    });

    const primera = direccionesReales[0];
    mostrarDetalleDireccion({
        nombre: primera.direccion,
        total: primera.total,
        articulos: primera.articulos
    });

    const fechaEl = document.getElementById('fechaActualDirecciones');
    if (fechaEl) {
        fechaEl.textContent = new Date().toLocaleDateString('es-AR', {
            weekday: 'long', day: 'numeric', month: 'short', year: 'numeric'
        });
    }
}

function mostrarDetalleDireccion({ nombre, total, articulos }) {
    const contenedor = document.getElementById('contenedorDetalleDirecciones');
    if (!contenedor) return;

    let filasArticulos = '';
    (articulos || []).forEach(a => {
        filasArticulos += `
            <tr>
                <td><strong>${escapeHtml(a.articulo)}</strong></td>
                <td><span class="badge-categoria">${escapeHtml(a.categoria || '—')}</span></td>
                <td style="font-weight: 700; color: #16a34a;">+${a.cantidad}</td>
            </tr>
        `;
    });

    if (!articulos || articulos.length === 0) {
        filasArticulos = `<tr><td colspan="3"><p class="placeholder">Sin artículos registrados.</p></td></tr>`;
    }

    contenedor.innerHTML = `
        <div class="detalle-direccion">
            <h3 class="detalle-direccion-nombre">${escapeHtml(nombre)}</h3>
            <p class="detalle-direccion-total">
                Total: <strong>${total}</strong> unidades recibidas
            </p>
            <div class="inventario-tabla-wrapper">
                <table class="inventario-tabla">
                    <thead>
                        <tr>
                            <th>Artículo</th>
                            <th>Categoría</th>
                            <th>Cantidad</th>
                        </tr>
                    </thead>
                    <tbody>${filasArticulos}</tbody>
                </table>
            </div>
        </div>
    `;
}

// ============================================================
// 17. DASHBOARD
// ============================================================
async function cargarDashboard() {
    const contenedor = document.getElementById('pagina-dashboard');
    if (!contenedor) return;

    const fechaEl = document.getElementById('fechaActualDashboard');
    if (fechaEl) {
        fechaEl.textContent = new Date().toLocaleDateString('es-AR', {
            weekday: 'long', day: 'numeric', month: 'short', year: 'numeric'
        });
    }

    let datos;
    try {
        datos = await apiService.post({ accion: 'estadisticasDashboard' });

        if (datos && datos.exito === false) {
            throw new Error(datos.error || 'Error al obtener estadísticas');
        }
    } catch (error) {
        console.error('Error cargando Dashboard:', error);
        mostrarToast('Error al cargar el Dashboard', 'error');
        return;
    }

    if (!datos) return;

    document.getElementById('dashTotalArticulos').textContent = datos.totalArticulos || 0;
    document.getElementById('dashCategorias').textContent =
        `${datos.categorias || 0} categorías · ${(datos.unidadesTotales || 0).toLocaleString('es-AR')} ud. totales`;

    document.getElementById('dashCriticos').textContent = datos.criticos || 0;

    document.getElementById('dashEntradasMes').textContent = (datos.entradasMes || 0).toLocaleString('es-AR');
    document.getElementById('dashSalidasMes').textContent = (datos.salidasMes || 0).toLocaleString('es-AR');

    renderizarDashArticulosCriticos(datos.top5Criticos || []);
    renderizarDashStockMes(datos.entradasMes || 0, datos.salidasMes || 0);
    renderizarUltimosMovimientosUnificados(datos.entradasHoy || [], datos.salidasConRemito || []);
}

function renderizarDashUltimosMovimientos(entradas) {
    const contenedor = document.getElementById('dashUltimosMovimientos');
    if (!contenedor) return;

    if (entradas.length === 0) {
        contenedor.innerHTML = '<p class="placeholder">No hay entradas registradas hoy.</p>';
        return;
    }

    let html = '<ul class="dash-mov-lista">';
    entradas.forEach(e => {
        html += `
            <li>
                <div class="dash-mov-icono entrada">⬆️</div>
                <div class="dash-mov-info">
                    <div class="dash-mov-nombre">${escapeHtml(e.articulo)}</div>
                    <div class="dash-mov-detalle">${escapeHtml(e.proveedor || '—')}</div>
                </div>
                <div class="dash-mov-cantidad entrada">+${e.cantidad}</div>
            </li>
        `;
    });
    html += '</ul>';
    contenedor.innerHTML = html;
}

// ===== NUEVAS FUNCIONES DASHBOARD =====

function renderizarDashStockMes(entradasMes, salidasMes) {
    const contenedor = document.getElementById('dashStockMes');
    if (!contenedor) return;

    const neto = entradasMes - salidasMes;
    const netoClase = neto >= 0 ? 'positivo' : 'negativo';
    const netoSigno = neto >= 0 ? '+' : '';

    contenedor.innerHTML = `
        <div class="stock-mes-grid">
            <div class="stock-mes-item">
                <span class="stock-mes-label">Entradas</span>
                <span class="stock-mes-valor entrada">${entradasMes.toLocaleString('es-AR')} uds</span>
            </div>
            <div class="stock-mes-item">
                <span class="stock-mes-label">Salidas</span>
                <span class="stock-mes-valor salida">${salidasMes.toLocaleString('es-AR')} uds</span>
            </div>
            <div class="stock-mes-item total">
                <span class="stock-mes-label">Neto</span>
                <span class="stock-mes-valor ${netoClase}">${netoSigno}${neto.toLocaleString('es-AR')} uds</span>
            </div>
        </div>
    `;
}

function renderizarUltimosMovimientosUnificados(entradasHoy, salidasConRemito) {
    const contenedor = document.getElementById('dashUltimosMovimientosUnificados');
    if (!contenedor) return;

    // Combinar y ordenar por fecha descendente
    const todos = [
        ...(entradasHoy || []).map(e => ({
            fecha: e.fecha,
            tipo: 'entrada',
            icono: '⬆️',
            articulo: e.articulo,
            cantidad: e.cantidad,
            detalle: e.proveedor || '—',
            clase: 'entrada',
            signo: '+'
        })),
        ...(salidasConRemito || []).map(s => ({
            fecha: s.fecha,
            tipo: 'salida',
            icono: '⬇️',
            articulo: s.articulo,
            cantidad: s.cantidad,
            detalle: s.destino || '—',
            remito: s.remito,
            clase: 'salida',
            signo: '-'
        }))
    ].sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
    .slice(0, 10); // Solo los 10 más recientes

    if (todos.length === 0) {
        contenedor.innerHTML = '<p class="placeholder">No hay movimientos recientes.</p>';
        return;
    }

    let filas = '';
    todos.forEach(m => {
        const fecha = m.fecha ? new Date(m.fecha).toLocaleString('es-AR', {
            day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
        }) : '—';
        const remitoHtml = m.remito ? `<br><span class="mov-remito">Remito: ${escapeHtml(m.remito)}</span>` : '';

        filas += `
            <tr class="mov-fila mov-${m.clase}">
                <td class="mov-fecha">${fecha}</td>
                <td class="mov-tipo">
                    <span class="mov-icono">${m.icono}</span>
                    <span class="mov-tipo-texto">${m.tipo === 'entrada' ? 'Entrada' : 'Salida'}</span>
                </td>
                <td class="mov-articulo">
                    <strong>${escapeHtml(m.articulo)}</strong>
                </td>
                <td class="mov-detalle">${escapeHtml(m.detalle)}${remitoHtml}</td>
                <td class="mov-cantidad ${m.clase}">${m.signo}${Number(m.cantidad).toLocaleString('es-AR')} uds</td>
            </tr>
        `;
    });

    contenedor.innerHTML = `
        <div class="movimientos-tabla-wrapper">
            <table class="movimientos-tabla">
                <thead>
                    <tr>
                        <th>Fecha / Hora</th>
                        <th>Tipo</th>
                        <th>Artículo</th>
                        <th>Detalle / Remito</th>
                        <th class="text-right">Cantidad</th>
                    </tr>
                </thead>
                <tbody>${filas}</tbody>
            </table>
        </div>
    `;
}

function renderizarDashArticulosCriticos(criticos) {
    const contenedor = document.getElementById('dashArticulosCriticos');
    if (!contenedor) return;

    if (criticos.length === 0) {
        contenedor.innerHTML = '<p class="placeholder">No hay artículos críticos.</p>';
        return;
    }

    let html = '<ul class="dash-critico-lista">';
    criticos.forEach(c => {
        const badgeClase = c.stock === 0 ? 'sin-stock' : 'critico';
        const badgeTexto = c.stock === 0 ? 'Sin stock' : `Crítico (${c.stock})`;

        html += `
            <li>
                <div class="dash-critico-nombre">${escapeHtml(c.articulo)}</div>
                <div class="dash-critico-badge ${badgeClase}">${badgeTexto}</div>
            </li>
        `;
    });
    html += '</ul>';
    contenedor.innerHTML = html;
}

function renderizarDashSalidasConRemito(salidas) {
    const contenedor = document.getElementById('dashSalidasConRemito');
    if (!contenedor) return;

    if (salidas.length === 0) {
        contenedor.innerHTML = '<p class="placeholder">No hay salidas con remito registradas.</p>';
        return;
    }

    let filas = '';
    salidas.forEach(s => {
        const fecha = s.fecha ? new Date(s.fecha).toLocaleDateString('es-AR') : '—';
        filas += `
            <tr>
                <td>${fecha}</td>
                <td><strong>${escapeHtml(s.articulo)}</strong></td>
                <td>${escapeHtml(s.destino || '—')}</td>
                <td><span class="badge-categoria">${escapeHtml(s.remito)}</span></td>
                <td style="font-weight: 700; color: #dc2626;">-${s.cantidad}</td>
            </tr>
        `;
    });

    contenedor.innerHTML = `
        <div style="overflow-x: auto;">
            <table class="dash-remito-tabla">
                <thead>
                    <tr>
                        <th>Fecha</th>
                        <th>Artículo</th>
                        <th>Destino</th>
                        <th>N° Remito</th>
                        <th>Cantidad</th>
                    </tr>
                </thead>
                <tbody>${filas}</tbody>
            </table>
        </div>
    `;
}

function configurarDashboard() {
    document.querySelectorAll('.dashboard-btn-accion').forEach(btn => btn.addEventListener('click', function() {
        const destino = this.dataset.nav;
        if (!destino) return;
        navegarAPagina(destino);
        if (destino === 'pedidos') cambiarTabPedidos('nuevo');
    }));
}

// ============================================================
// 18. PEDIDOS — Frontend real
// ============================================================
// Estructura: { id, nombre, categoria, cantidad_unidades }
let carritoPedido = [];
let pedidoSeleccionado = null;
let pedidosCache = [];
let modoEdicionPedido = null;

async function cargarPedidos() {
    const fechaEl = document.getElementById('fechaActualPedidos');
    if (fechaEl) {
        fechaEl.textContent = new Date().toLocaleDateString('es-AR', {
            weekday: 'long', day: 'numeric', month: 'short', year: 'numeric'
        });
    }
    await cargarListaPedidos();
    renderizarCarrito();
    renderizarHojaSeguimiento();
}

async function cargarListaPedidos() {
    try {
        const r = await apiService.post({ accion: 'listarPedidos' });
        if (!r || r.exito === false) throw new Error(r?.error || 'Error al listar');
        pedidosCache = r.pedidos || [];
    } catch (e) {
        console.error('Error cargando pedidos:', e);
    }
}

function renderizarDetallePedido() {
    const contenedor = document.getElementById('detallePedido');
    const seccion = document.getElementById('detallePedidoSeccion');
    if (!contenedor) return;
    
    if (!pedidoSeleccionado) { 
        if (seccion) seccion.hidden = true; 
        contenedor.innerHTML = '<p class="placeholder">Seleccioná un pedido para ver el detalle.</p>'; 
        return; 
    }
    
    const p = pedidosCache.find(x => String(x.id) === String(pedidoSeleccionado));
    if (!p) { if (seccion) seccion.hidden = true; return; }
    if (seccion) seccion.hidden = false;
    
    const filas = (p.items || []).map(it => `
        <tr>
            <td>${escapeHtml(it.articuloNombre)}</td>
            <td><span class="badge-categoria">ID ${escapeHtml(it.articuloId)}</span></td>
            <td style="font-weight:700;">${Number(it.cantidad) || 0} unidades</td>
        </tr>
    `).join('') || '<tr><td colspan="3"><p class="placeholder">Sin artículos.</p></td></tr>';
    
    const esPendiente = p.estado === 'Pendiente';
    
    const fechaTxt = p.fecha ? new Date(p.fecha).toLocaleDateString('es-AR', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }) : '—';
    
    const estadoClase = normalizarTexto(p.estado || '').replace(/\s+/g, '-');
    
    contenedor.innerHTML = `
        <div class="detalle-pedido-card">
            
            <div class="detalle-pedido-grid">
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Pedido</span>
                    <span class="detalle-pedido-valor">#${escapeHtml(p.id)}</span>
                </div>
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Dirección</span>
                    <span class="detalle-pedido-valor">${escapeHtml(p.direccion)}</span>
                </div>
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Solicitado por</span>
                    <span class="detalle-pedido-valor">${escapeHtml(p.director || '—')}</span>
                </div>
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Referencia</span>
                    <span class="detalle-pedido-valor">${escapeHtml(p.referencia || '—')}</span>
                </div>
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Fecha</span>
                    <span class="detalle-pedido-valor fecha">${fechaTxt}</span>
                </div>
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Estado</span>
                    <div><span class="detalle-pedido-valor">${escapeHtml(p.estado)}</span></div>
                </div>
            </div>

            <div class="detalle-pedido-acciones">
                ${esPendiente ? `
                    <button class="btn-detalle editar" data-accion="editar">➕ Seguir agregando al carrito</button>
                    <button class="btn-detalle cancelar" data-accion="cancelar">🗑️ Cancelar</button>
                    <button class="btn-detalle primario" data-accion="confirmar">✅ Confirmar pedido</button>
                ` : (p.estado === 'Confirmado' ? `
                    <button class="btn-detalle primario" data-accion="entregar">📦 Generar remito / Entregar</button>
                    <button class="btn-detalle" data-accion="pdf">📄 Descargar PDF</button>
                ` : `
                    <button class="btn-detalle primario" data-accion="pdf">📄 Descargar PDF</button>
                `)}
            </div>
        </div>
        
        <div class="inventario-tabla-wrapper" style="margin-top: 0;">
            <table class="inventario-tabla">
                <thead><tr><th>Artículo</th><th>ID</th><th>Cantidad</th></tr></thead>
                <tbody>${filas}</tbody>
            </table>
        </div>
    `;
    
    contenedor.querySelectorAll('[data-accion]').forEach(btn => btn.addEventListener('click', () => manejarAccionPedido(btn.dataset.accion, p)));
}

async function manejarAccionPedido(accion, pedido) {
    if (accion === 'editar') {
        cerrarModalDetallePedido();
        modoEdicionPedido = pedido.id;
        cambiarTabPedidos('nuevo');
        document.getElementById('directorPedido').value = pedido.director || '';
        // Limpiar prefijo "Importado:" al precargar referencia (robot/import)
        const refLimpia = (pedido.referencia || '').replace(/^Importado:\s*/i, '').trim();
        document.getElementById('referenciaPedido').value = refLimpia;
        document.getElementById('inputDireccionPedido').value = pedido.direccion || '';
        document.getElementById('direccionPedido').value = pedido.direccion || '';
        document.getElementById('carpetaRemitosPedido').value = pedido.carpetaRemitos || '';

        // Detectar si es pedido histórico (formato anterior con packs/cajas/bultos en textoCantidad)
        const esHistorico = (pedido.items || []).some(it =>
            it.textoCantidad && /pack|caja|bulto/i.test(it.textoCantidad)
        );

        carritoPedido = (pedido.items || []).map(it => ({
            id: it.articuloId,
            nombre: it.articuloNombre,
            categoria: it.categoria,
            cantidad_unidades: it.cantidad  // Asumimos que ahora SIEMPRE son unidades
        }));

        document.getElementById('btnConfirmarPedido').textContent = 'Guardar cambios';
        renderizarCarrito();
        window.scrollTo({ top: 0, behavior: 'smooth' });

        if (esHistorico) {
            // Modal de advertencia para pedidos históricos
            setTimeout(async () => {
                const confirmado = await confirmModal.confirmarSimple(
                    '⚠️ Pedido histórico',
                    'Este pedido fue creado con el formato anterior (packs/cajas).\n\nLas cantidades cargadas se interpretan ahora como UNIDADES INDIVIDUALES.\n\nVerificá que las cantidades sean correctas antes de guardar.',
                    true  // danger = true para variante roja
                );
                if (confirmado) {
                    mostrarToast('Revisá las cantidades antes de confirmar', 'error');
                }
            }, 300);
        } else {
            mostrarToast('Editando pedido #' + pedido.id, 'exito');
        }
        return;
    }

    if (accion === 'cancelar') {
        const confirmado = await confirmModal.confirmarAccion({
            titulo: 'Cancelar pedido',
            mensaje: '¿Cancelar el pedido #' + pedido.id + '?',
            danger: true,
            textoConfirmar: 'Sí, cancelar'
        });
        if (!confirmado) return;
        try {
            const r = await apiService.post({ accion: 'cancelarPedido', id: pedido.id });
            if (!r || r.exito === false) throw new Error(r?.error || 'Error');

            mostrarCartel('🗑️', 'PEDIDO CANCELADO',
                `#${pedido.id} · ${pedido.direccion || ''}`, 'pedido-cancel');

            cerrarModalDetallePedido();
            await cargarListaPedidos();
            renderizarDetallePedido();
        } catch (e) {
            mostrarToast('Error: ' + e.message, 'error');
        }
        return;
    }

    if (accion === 'confirmar') {
        // Preparar items para el modal
        const itemsModal = (pedido.items || []).map(it => ({
            nombre: it.articuloNombre,
            cantidad: `${Number(it.cantidad).toLocaleString('es-AR')} uds`
        }));

        const confirmado = await confirmModal.confirmarAccion({
            titulo: 'Confirmar pedido',
            mensaje: 'Se descontará el stock y se generará el remito PDF. ¿Confirmar?',
            items: itemsModal,
            direccion: pedido.direccion || '',
            solicitante: pedido.director || '',
            danger: true
        });
        if (!confirmado) return;
        try {
            const r = await apiService.post({ accion: 'confirmarPedido', id: pedido.id });
            if (!r || r.exito === false) throw new Error(r?.error || 'Error');

            console.log("✅ Pedido confirmado:", r); // Debug log

            // ✅ Nuevo backend: confirma, DESCUENTA STOCK, GENERA PDF REMITO
            if (r.esHistorico) {
                mostrarCartel('⚠️', 'PEDIDO CONFIRMADO', `Remito ${r.nroRemito} generado · ⚠️ Era pedido histórico`, 'pedido-ok');
                mostrarToast('Pedido confirmado. Remito generado. Verificá cantidades.', 'exito');
            } else {
                mostrarCartel('✅', 'PEDIDO CONFIRMADO', `Remito ${r.nroRemito} generado. Stock descontado.`, 'pedido-ok');
                mostrarToast('Pedido confirmado. Remito PDF generado.', 'exito');
            }

            // Redirigir a pestaña de seguimiento (todos los pedidos)
            cambiarTabPedidos('seguimiento');
            filtroSeguimiento = 'confirmados';
            renderizarHojaSeguimiento();

            await cargarListaPedidos();
            await cargarArticulos();
            renderizarHojaSeguimiento();
            renderizarDetallePedido();
        } catch (e) {
            console.error("❌ Error confirmando pedido:", e); // Debug log
            mostrarToast('Error: ' + e.message, 'error');
        }
        return;
    }

    // ===== NUEVO: GENERAR REMITO ENTREGA =====
    if (accion === 'entregar') {
        // Preparar items para el modal
        const itemsModal = (pedido.items || []).map(it => ({
            nombre: it.articuloNombre,
            cantidad: `${Number(it.cantidad).toLocaleString('es-AR')} uds`
        }));

        const confirmado = await confirmModal.confirmarAccion({
            titulo: 'Generar remito de entrega',
            mensaje: 'Se descontará el stock y se generará el PDF con firmas (Entrega / Recibe). ¿Confirmar?',
            items: itemsModal,
            direccion: pedido.direccion || '',
            solicitante: pedido.director || '',
            danger: true
        });
        if (!confirmado) return;

        try {
            const r = await apiService.post({ accion: 'generarRemitoEntrega', id: pedido.id });
            if (!r || r.exito === false) throw new Error(r?.error || 'Error');

            const pdfFallo = typeof r.pdfUrl === 'string' && r.pdfUrl.startsWith('ERROR_PDF');

            if (pdfFallo) {
                const detalleError = (r.pdfUrl || '').replace('ERROR_PDF:', '').trim() || 'error desconocido';
                mostrarCartel('⚠️', 'ENTREGA REGISTRADA', `Stock descontado · Falló el PDF (${r.nroRemito})`, 'pedido-cancel');
                mostrarToast('Stock descontado, pero falló el remito: ' + detalleError, 'error');
            } else {
                // Mostrar modal post-entrega con botones "Ver Remito" y "Continuar"
                mostrarModalPostEntrega(r, pedido);
            }

            cerrarModalDetallePedido();
            await cargarListaPedidos();
            await cargarArticulos();
            renderizarDetallePedido();
        } catch (e) {
            mostrarToast('Error: ' + e.message, 'error');
        }
        return;
    }

    // ===== NUEVO: REGENERAR REMITO PARA CONFIRMADO SIN PDF =====
    if (accion === 'regenerar-remito') {
        const confirmado = await confirmModal.confirmarAccion({
            titulo: 'Regenerar remito',
            mensaje: 'El pedido está confirmado pero no tiene remito. ¿Generar ahora?',
            danger: false
        });
        if (!confirmado) return;
        try {
            const r = await apiService.post({ accion: 'regenerarRemitoConfirmado', id: pedido.id });
            if (!r || r.exito === false) throw new Error(r?.error || 'Error');

            mostrarToast('Remito regenerado correctamente.', 'exito');
            await cargarListaPedidos();
            await cargarArticulos();
            renderizarHojaSeguimiento();
            renderizarDetallePedido();
        } catch (e) {
            mostrarToast('Error: ' + e.message, 'error');
        }
        return;
    }

    if (accion === 'pdf') {
        if (pedido.pdfRemito && pedido.pdfRemito.startsWith('http')) {
            window.open(pedido.pdfRemito, '_blank');
        } else {
            mostrarToast('PDF no disponible', 'error');
        }
    }
}

// ============================================================
// MODAL DETALLE PEDIDO - Fullscreen
// ============================================================

function renderizarContenidoModalDetallePedido(pedido, contenedor) {
    if (!contenedor || !pedido) return;

    const filas = (pedido.items || []).map(it => `
        <tr>
            <td>${escapeHtml(it.articuloNombre)}</td>
            <td><span class="badge-categoria">ID ${escapeHtml(it.articuloId)}</span></td>
            <td style="font-weight:700;">${Number(it.cantidad) || 0} unidades</td>
        </tr>
    `).join('') || '<tr><td colspan="3"><p class="placeholder">Sin artículos.</p></td></tr>';

    const esPendiente = pedido.estado === 'Pendiente';

    const fechaTxt = pedido.fecha ? new Date(pedido.fecha).toLocaleDateString('es-AR', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }) : '—';

    const estadoClase = normalizarTexto(pedido.estado || '').replace(/\s+/g, '-');

    contenedor.innerHTML = `
        <div class="detalle-pedido-card">

            <div class="detalle-pedido-grid">
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Pedido</span>
                    <span class="detalle-pedido-valor">#${escapeHtml(pedido.id)}</span>
                </div>
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Nota</span>
                    <span class="detalle-pedido-valor">${escapeHtml(pedido.nota || '—')}</span>
                </div>
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Dirección</span>
                    <span class="detalle-pedido-valor">${escapeHtml(pedido.direccion)}</span>
                </div>
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Solicitado por</span>
                    <span class="detalle-pedido-valor">${escapeHtml(pedido.director || '—')}</span>
                </div>
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Referencia</span>
                    <span class="detalle-pedido-valor">${escapeHtml(String(pedido.referencia || '').replace(/^Importado:\s*/i, '') || '—')}</span>
                </div>
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Fecha</span>
                    <span class="detalle-pedido-valor fecha">${fechaTxt}</span>
                </div>
                <div class="detalle-pedido-item">
                    <span class="detalle-pedido-label">Estado</span>
                    <div><span class="detalle-pedido-valor">${escapeHtml(pedido.estado)}</span></div>
                </div>
            </div>

            <div class="detalle-pedido-acciones" id="detallePedidosAcciones">
                ${esPendiente ? `
                    <button class="btn-detalle editar" data-accion="editar">➕ Seguir agregando al carrito</button>
                    <button class="btn-detalle cancelar" data-accion="cancelar">🗑️ Cancelar</button>
                    <button class="btn-detalle primario" data-accion="confirmar">✅ Confirmar pedido</button>
                    <button type="button" class="btn-remito pendiente" disabled title="Generar remito al confirmar el pedido" aria-label="Ver remito (no disponible hasta confirmar)">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                        <span class="btn-text">Ver Remito</span>
                    </button>
                ` : (pedido.estado === 'Confirmado' ? `
                    ${(pedido.pdfRemito && pedido.pdfRemito.startsWith('http')) ? `
                        <button type="button" class="btn-remito generado btn-detalle primario" data-pedido-id="${escapeHtml(pedido.id)}" data-pdf-url="${escapeHtml(pedido.pdfRemito)}" aria-label="Ver remito PDF" title="Ver remito PDF">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                            <span class="btn-text">📦 Ver Remito PDF</span>
                        </button>
                    ` : `
                        <button type="button" class="btn-detalle primario" data-accion="regenerar-remito" data-pedido-id="${escapeHtml(pedido.id)}" aria-label="Regenerar remito" title="Remito no disponible - Regenerar">
                            <span>⚠️ Regenerar Remito</span>
                        </button>
                        <button type="button" class="btn-remito sin-remito" disabled title="Remito no disponible" aria-label="Remito no disponible">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                            <span class="btn-text">Ver Remito</span>
                        </button>
                    `}
                ` : `
                    ${(pedido.pdfRemito && pedido.pdfRemito.startsWith('http')) ? `
                        <button type="button" class="btn-remito generado" data-pedido-id="${escapeHtml(pedido.id)}" data-pdf-url="${escapeHtml(pedido.pdfRemito)}" aria-label="Ver remito de entrega" title="Ver remito en nueva pestaña">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                            <span class="btn-text">Ver Remito</span>
                        </button>
                    ` : `
                        <button type="button" class="btn-remito sin-remito" disabled title="Remito no disponible" aria-label="Remito no disponible">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                            <span class="btn-text">Ver Remito</span>
                        </button>
                    `}
                `)}
            </div>
        </div>

        <div class="inventario-tabla-wrapper" style="margin-top: 0;">
            <table class="inventario-tabla">
                <thead><tr><th>Artículo</th><th>ID</th><th>Cantidad</th></tr></thead>
                <tbody>${filas}</tbody>
            </table>
        </div>
    `;

    // Event listeners para botones de acción tradicionales (editar, cancelar, confirmar, entregar)
    contenedor.querySelectorAll('[data-accion]').forEach(btn => btn.addEventListener('click', () => manejarAccionPedido(btn.dataset.accion, pedido)));

    // Event listeners para botones de remito unificados
    contenedor.querySelectorAll('.btn-remito').forEach(btn => {
        if (!btn.disabled) {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const pedidoId = btn.dataset.pedidoId;
                const pdfUrl = btn.dataset.pdfUrl;
                abrirRemitoPDF(pedidoId, pdfUrl, btn);
            });
        }
    });
}

function abrirModalDetallePedido(pedido) {
    pedidoSeleccionado = pedido.id;  // Mantener para compatibilidad con otras funciones
    const modal = document.getElementById('modalDetallePedido');
    const contenedor = document.getElementById('modalDetallePedidoContenido');
    if (!modal || !contenedor) return;

    renderizarContenidoModalDetallePedido(pedido, contenedor);

    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';  // Prevenir scroll de fondo
}

function cerrarModalDetallePedido() {
    const modal = document.getElementById('modalDetallePedido');
    if (modal) {
        modal.style.display = 'none';
        document.body.style.overflow = '';
    }
    pedidoSeleccionado = null;
}

// Renderizado simplificado del carrito: solo unidades, stock visible, input con max=stock
function renderizarCarrito() {
    const contenedor = document.getElementById('carritoPedido');
    const resumenEl = document.querySelector('.carrito-resumen .carrito-total-label');
    if (!contenedor) return;

    if (carritoPedido.length === 0) {
        contenedor.innerHTML = '<p class="placeholder">El carrito está vacío. Buscá un artículo arriba para agregarlo.</p>';
        if (resumenEl) resumenEl.textContent = '0 artículos en el pedido';
        return;
    }

    contenedor.innerHTML = carritoPedido.map((it, idx) => {
        const articulo = articulos.find(a => String(a.id) === String(it.id));
        const stock = articulo ? obtenerStock(articulo) : 0;
        const imgData = (articulo?.imagen || '').trim();

        let imgHTML = '📦';
        if (imgData.startsWith('img/')) {
            imgHTML = `<img src="https://raw.githubusercontent.com/comprassuministros2-ship-it/InventarioPro/main/${imgData}" alt="" style="width: 24px; height: 24px; object-fit: cover; border-radius: 4px;">`;
        } else if (imgData !== '') {
            imgHTML = escapeHtml(imgData);
        }

        const cantidad = Number(it.cantidad_unidades) || 1;
        const maxVal = stock > 0 ? stock : 1; // Si stock 0, max=1 para permitir edición manual
        const stockColor = stock > 0 ? '#16a34a' : '#dc2626'; // Verde si hay stock, rojo si 0
        const stockLabel = stock > 0 ? `Stock: ${stock.toLocaleString('es-AR')}` : 'Stock: 0 ⚠️';

        return `
            <div class="carrito-item-simple" style="display: flex; align-items: center; gap: 12px; padding: 10px; background: var(--bg-card); border-radius: 8px; margin-bottom: 8px;">
                <span class="carrito-item-emoji" style="font-size: 1.5rem;">${imgHTML}</span>
                <div style="flex: 1; min-width: 0;">
                    <div class="carrito-item-nombre" style="font-weight: 600; margin-bottom: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(it.nombre)}</div>
                    <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                        <span class="carrito-badge-unidades" style="background: var(--accent-soft); color: var(--accent); padding: 2px 8px; border-radius: 4px; font-size: 0.75rem; font-weight: 600;">Unidades</span>
                        <span class="carrito-stock-badge" style="color: ${stockColor}; font-weight: 700; font-size: 0.85rem;">${stockLabel}</span>
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                    <input
                        type="number"
                        inputmode="numeric"
                        class="carrito-input-cantidad"
                        data-idx="${idx}"
                        value="${cantidad}"
                        min="1"
                        max="${maxVal}"
                        style="width: 88px; height: 52px;"
                    >
                </div>
                <button type="button" class="carrito-btn-quitar" data-quitar="${idx}" title="Quitar artículo" style="width: 32px; height: 32px; border: none; background: transparent; color: var(--text-muted); cursor: pointer; font-size: 1.2rem; border-radius: 6px;" aria-label="Quitar">✕</button>
            </div>`;
    }).join('');

    // Actualizar resumen: "X artículos en el pedido"
    if (resumenEl) resumenEl.textContent = `${carritoPedido.length} artículo${carritoPedido.length !== 1 ? 's' : ''} en el pedido`;

    // Event listeners
    contenedor.querySelectorAll('.carrito-input-cantidad').forEach(input => {
        input.addEventListener('change', (e) => {
            const idx = Number(e.target.dataset.idx);
            let val = parseInt(e.target.value);
            const articulo = articulos.find(a => String(a.id) === String(carritoPedido[idx]?.id));
            const stock = articulo ? obtenerStock(articulo) : 999999;
            if (isNaN(val) || val < 1) val = 1;
            if (val > stock) val = stock;
            carritoPedido[idx].cantidad_unidades = val;
            renderizarCarrito();
        });
    });

    contenedor.querySelectorAll('[data-quitar]').forEach(btn => btn.addEventListener('click', () => {
        carritoPedido.splice(Number(btn.dataset.quitar), 1);
        renderizarCarrito();
        actualizarReferenciaPedido();
    }));
}

function configurarPedidos() {
    document.querySelectorAll('[data-tab-pedidos]').forEach(btn => btn.addEventListener('click', () => cambiarTabPedidos(btn.dataset.tabPedidos)));
    document.querySelectorAll('[data-filtro-seguimiento]').forEach(btn => btn.addEventListener('click', () => { filtroSeguimiento = btn.dataset.filtroSeguimiento; document.querySelectorAll('[data-filtro-seguimiento]').forEach(chip => chip.classList.toggle('activo', chip === btn)); renderizarHojaSeguimiento(); }));
    const form = document.getElementById('formPedido');
    if (form) form.addEventListener('submit', manejarSubmitPedido);

    // Detectar edición manual del campo Referencia
    const refInput = document.getElementById('referenciaPedido');
    if (refInput) {
        refInput.addEventListener('input', () => {
            refInput.dataset.manualEdit = 'true';
        });
    }

    // Detectar edición manual del campo Director / Solicitante
    const directorInput = document.getElementById('directorPedido');
    if (directorInput) {
        directorInput.addEventListener('input', () => {
            directorInput.dataset.manualEdit = 'true';
        });
    }

    configurarBuscadorArticulosPedido();
    configurarBuscadorDireccionesPedido();

    // Mobile UX improvements
    initCarritoBottomSheet();

    cambiarTabPedidos('seguimiento');
    cargarPedidos();

    // Listeners del modal detalle pedido
    document.getElementById('cerrarModalDetallePedido')?.addEventListener('click', cerrarModalDetallePedido);
    document.getElementById('modalDetallePedido')?.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) cerrarModalDetallePedido();  // Click en overlay cierra
    });
}

// Escape key para cerrar modal detalle pedido
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const modal = document.getElementById('modalDetallePedido');
        if (modal && modal.style.display === 'flex') {
            cerrarModalDetallePedido();
        }
    }
});

async function manejarSubmitPedido(e) {
    e.preventDefault();

    const direccion = document.getElementById('direccionPedido')?.value
        || document.getElementById('inputDireccionPedido')?.value?.trim();
    const director = document.getElementById('directorPedido')?.value?.trim() || '';
    const referencia = document.getElementById('referenciaPedido')?.value?.trim() || '';
    const carpetaRemitos = document.getElementById('carpetaRemitosPedido')?.value?.trim() || '';

    if (!direccion) {
        mostrarToast('Seleccioná una dirección', 'error');
        return;
    }
    // Director/Solicitante ahora es opcional (modo prueba)
    // if (!director) { ... }

    if (!Array.isArray(carritoPedido) || carritoPedido.length === 0) {
        mostrarToast('El carrito está vacío', 'error');
        return;
    }

    // Validaciones: al menos uno con cantidad > 0, ninguna supera stock
    let hayConCantidad = false;
    for (const it of carritoPedido) {
        const articulo = articulos.find(a => String(a.id) === String(it.id));
        const stock = articulo ? obtenerStock(articulo) : 0;
        const cant = Number(it.cantidad_unidades) || 0;

        // Paso 3: stock = 0 → item inválido, no se puede confirmar
        if (stock === 0) {
            mostrarToast(`${it.nombre} quedó sin stock y no se puede confirmar`, 'error');
            return;
        }

        if (cant > 0) hayConCantidad = true;
        if (cant > stock) {
            mostrarToast(`Stock insuficiente para ${it.nombre}: disponible ${stock}, pediste ${cant}`, 'error');
            return;
        }
    }

    if (!hayConCantidad) {
        mostrarToast('Ingresá al menos una cantidad mayor a cero', 'error');
        return;
    }

    const btn = document.getElementById('btnConfirmarPedido');
    const txtOriginal = btn?.textContent || 'Confirmar pedido';

    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Guardando...';
    }

    try {
        // Enviar SOLO unidades individuales
        const items = carritoPedido.map(it => {
            const articulo = articulos.find(a => String(a.id) === String(it.id));
            const cantidadUnidades = Math.max(1, Number(it.cantidad_unidades) || 1);

            return {
                id: it.id,
                nombre: it.nombre,
                categoria: it.categoria,
                cantidad: cantidadUnidades,  // ✅ Unidades directas
                textoCantidad: `${cantidadUnidades.toLocaleString('es-AR')} unidades`
            };
        });

        const payload = { direccion, director, referencia, items, carpetaRemitos };

        const resultado = modoEdicionPedido
            ? await apiService.post({ accion: 'editarPedido', id: modoEdicionPedido, ...payload })
            : await apiService.post({ accion: 'crearPedido', ...payload });

        if (!resultado || resultado.exito === false) {
            throw new Error(resultado?.error || 'No se pudo guardar el pedido');
        }

        const estabaEditando = Boolean(modoEdicionPedido);
        const nuevoPedidoId = resultado.id || resultado.pedidoId || resultado.idPedido;

        if (estabaEditando) {
            mostrarToast('Pedido actualizado', 'exito');
            carritoPedido = [];
            modoEdicionPedido = null;
            document.getElementById('formPedido')?.reset();
            document.getElementById('direccionPedido').value = '';
            document.getElementById('directorPedido').value = '';
            document.getElementById('referenciaPedido').value = '';
            document.getElementById('carpetaRemitosPedido').value = '';
            document.getElementById('referenciaPedido').dataset.manualEdit = 'false';
            if (btn) btn.textContent = 'Confirmar pedido';
            renderizarCarrito();
            await cargarListaPedidos();
        } else {
            // NUEVO PEDIDO: ir a Seguimiento y seleccionar el pedido recién creado
            mostrarToast('Pedido creado - redirigiendo a seguimiento...', 'exito');
            carritoPedido = [];
            modoEdicionPedido = null;
            document.getElementById('formPedido')?.reset();
            document.getElementById('direccionPedido').value = '';
            document.getElementById('directorPedido').value = '';
            document.getElementById('referenciaPedido').value = '';
            document.getElementById('carpetaRemitosPedido').value = '';
            document.getElementById('referenciaPedido').dataset.manualEdit = 'false';
            if (btn) btn.textContent = 'Confirmar pedido';
            renderizarCarrito();

            // Cambiar a pestaña Seguimiento y esperar a que cargue la lista
            cambiarTabPedidos('seguimiento');
            await cargarListaPedidos();

            // Seleccionar el pedido recién creado en la lista
            if (nuevoPedidoId) {
                pedidoSeleccionado = String(nuevoPedidoId);
                renderizarHojaSeguimiento(); // Renderiza la hoja de seguimiento con el nuevo pedido
                renderizarDetallePedido(); // Muestra el detalle con botones Confirmar/PDF
            }
        }
    } catch (err) {
        console.error('❌ Error guardando pedido:', err);
        mostrarToast('Error: ' + (err?.message || 'No se pudo guardar el pedido'), 'error');
        if (btn) btn.textContent = txtOriginal;
    } finally {
        if (btn) btn.disabled = false;
    }
}

function configurarBuscadorArticulosPedido() {
    const input = document.getElementById('inputArticuloPedido');
    if (!input) return;

    // Anti-doble init
    if (input.dataset.dropdownInit === 'true') return;
    input.dataset.dropdownInit = 'true';

    // Al hacer clic en el campo, abrir el modal catálogo en lugar del dropdown simple
    input.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        abrirModalCatalogo();
    });

    // Botón "Agregar artículo" (lupa o wrapper) también abre el modal
    const wrapper = input.closest('.buscador-wrapper');
    if (wrapper) {
        const lupa = wrapper.querySelector('.icono-lupa');
        if (lupa) {
            lupa.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopImmediatePropagation();
                abrirModalCatalogo();
            });
        }
    }
}

/* ============================================================
   MODAL CATÁLOGO — Vista Catálogo para agregar artículos al carrito
   ============================================================ */

let catalogoFiltroCategoria = '';   // Categoría seleccionada (filtro)
let catalogoCambiosSinGuardar = false; // Flag para confirmación al cerrar

function abrirModalCatalogo() {
    const modal = document.getElementById('modalCatalogo');
    const inputBuscar = document.getElementById('inputBuscarCatalogo');
    const btnCerrar = document.getElementById('cerrarModalCatalogo');
    const btnVolver = document.getElementById('btnVolverPedidoCatalogo');
    const selectCat = document.getElementById('selectCategoriaCatalogo');
    const chipsContainer = document.getElementById('catalogoChips');

    if (!modal || !inputBuscar) return;

    // Detectar PDA / móvil para evitar abrir teclado virtual
    const esMovil = window.matchMedia('(max-width: 768px)').matches;

    // Restaurar carrito desde sessionStorage si existe
    restaurarCarritoSession();

    // Resetear filtros
    catalogoFiltroCategoria = '';
    if (selectCat) selectCat.value = '';
    if (chipsContainer) {
        chipsContainer.querySelectorAll('.catalogo-chip').forEach(c => c.classList.remove('activo'));
    }
    inputBuscar.value = '';

    // Mostrar modal PRIMERO para que el layout de la grilla se calcule correctamente
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';

    // Renderizar categorías y artículos
    renderizarCategoriasCatalogo();
    renderizarCatalogo(filtrarCatalogo('', catalogoFiltroCategoria));

    // Autofocus en buscador (PDA: inputmode none para no abrir teclado virtual)
    setTimeout(() => {
        inputBuscar.focus();
        if (esMovil) {
            inputBuscar.setAttribute('inputmode', 'none');
        }
    }, 100);

    // Listeners
    btnCerrar.onclick = () => cerrarModalCatalogo();
    btnVolver.onclick = () => cerrarModalCatalogo();

    inputBuscar.oninput = (e) => {
        renderizarCatalogo(filtrarCatalogo(e.target.value, catalogoFiltroCategoria));
    };

    inputBuscar.onkeydown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const items = filtrarCatalogo(e.target.value, catalogoFiltroCategoria);
            if (items.length > 0) {
                // Si coincide exacto con un id, agregar directo sin mostrar grilla
                const termNorm = normalizarTexto(e.target.value || '');
                const exacto = articulos.find(a => normalizarTexto(String(a.id)) === termNorm);
                if (exacto) {
                    agregarAlCatalogo(exacto, 1);
                } else {
                    agregarAlCatalogo(items[0], 1);
                }
                inputBuscar.value = '';
                renderizarCatalogo(filtrarCatalogo('', catalogoFiltroCategoria));
            }
        }
    };

    // Clic fuera del contenido para cerrar
    modal.onclick = (e) => {
        if (e.target === modal) cerrarModalCatalogo();
    };

    // Listener del select de categoría (móvil)
    if (selectCat) {
        selectCat.onchange = (e) => {
            catalogoFiltroCategoria = e.target.value;
            renderizarCatalogo(filtrarCatalogo(inputBuscar.value, catalogoFiltroCategoria));
        };
    }
}

function cerrarModalCatalogo() {
    const modal = document.getElementById('modalCatalogo');
    if (!modal) return;

    // Si hay cambios sin guardar, pedir confirmación
    if (catalogoCambiosSinGuardar && carritoPedido.length > 0) {
        const mensaje = `¿Volver al pedido con ${carritoPedido.length} artículo${carritoPedido.length !== 1 ? 's' : ''} agregado${carritoPedido.length !== 1 ? 's' : ''}?`;

        let confirmado = false;
        if (typeof confirmModal !== 'undefined' && confirmModal.confirmarAccion) {
            confirmModal.confirmarAccion({
                titulo: '¿Salir del catálogo?',
                mensaje: mensaje,
                textoConfirmar: 'Sí, volver',
                textoCancelar: 'Seguir en catálogo'
            }).then((res) => {
                if (res) cerrarModalCatalogoDefinitivo();
            });
        } else {
            if (window.confirm(mensaje)) cerrarModalCatalogoDefinitivo();
        }
        return;
    }

    cerrarModalCatalogoDefinitivo();
}

function cerrarModalCatalogoDefinitivo() {
    const modal = document.getElementById('modalCatalogo');
    if (!modal) return;

    // Guardar carrito en sessionStorage
    guardarCarritoSession();

    modal.style.display = 'none';
    document.body.style.overflow = '';

    const inputBuscar = document.getElementById('inputBuscarCatalogo');
    if (inputBuscar) inputBuscar.value = '';

    catalogoCambiosSinGuardar = false;
}

function guardarCarritoSession() {
    try {
        sessionStorage.setItem('carritoPedido', JSON.stringify(carritoPedido));
    } catch (e) {}
}

function restaurarCarritoSession() {
    try {
        const stored = sessionStorage.getItem('carritoPedido');
        if (stored) {
            carritoPedido = JSON.parse(stored);
            catalogoCambiosSinGuardar = carritoPedido.length > 0;
        }
    } catch (e) {}
}

function renderizarCategoriasCatalogo() {
    const chipsContainer = document.getElementById('catalogoChips');
    const selectContainer = document.getElementById('selectCategoriaCatalogo');
    if (!chipsContainer && !selectContainer) return;

    const cats = new Set();
    (articulos || []).forEach(a => {
        if (a.categoriaID && String(a.categoriaID).trim()) cats.add(String(a.categoriaID).trim());
    });
    const categorias = Array.from(cats).sort();

    // Chips (PC)
    if (chipsContainer) {
        chipsContainer.innerHTML = '';
        categorias.forEach(cat => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'catalogo-chip';
            chip.textContent = escapeHtml(cat);
            chip.onclick = () => {
                catalogoFiltroCategoria = cat;
                document.querySelectorAll('.catalogo-chip').forEach(c => c.classList.toggle('activo', c === chip));
                const inputBuscar = document.getElementById('inputBuscarCatalogo');
                renderizarCatalogo(filtrarCatalogo(inputBuscar ? inputBuscar.value : '', catalogoFiltroCategoria));
            };
            chipsContainer.appendChild(chip);
        });
    }

    // Select (móvil)
    if (selectContainer) {
        selectContainer.innerHTML = '<option value="">Todas las categorías</option>';
        categorias.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = escapeHtml(cat);
            selectContainer.appendChild(opt);
        });
    }
}

function filtrarCatalogo(termino, categoria) {
    const termNorm = normalizarTexto(termino || '');
    return (articulos || []).filter(item => {
        // Filtro por categoría
        if (categoria && item.categoriaID && String(item.categoriaID).trim() !== categoria) return false;

        // Si no hay término, mostrar todo
        if (!termNorm) return true;

        // Coincidencia exacta con el id
        const idCoincide = normalizarTexto(String(item.id)) === termNorm;

        // Coincidencia parcial en nombre, categoría o patrimonio
        const campos = [item.articulo, item.categoriaID, item.patrimonio];
        const coincideParcial = campos.some(c => normalizarTexto(c || '').includes(termNorm));

        return idCoincide || coincideParcial;
    });
}

function renderizarCatalogo(articulosFiltrados) {
    const grid = document.getElementById('catalogoGrid');
    const cargando = document.getElementById('catalogoCargando');
    const sinResultados = document.getElementById('catalogoSinResultados');

    if (!grid) return;

    // Ocultar estados
    if (cargando) cargando.style.display = 'none';
    if (sinResultados) sinResultados.style.display = 'none';

    if (!articulosFiltrados || articulosFiltrados.length === 0) {
        grid.innerHTML = '';
        if (sinResultados) sinResultados.style.display = 'block';
        actualizarResumenCatalogo();
        return;
    }

    try {
        grid.innerHTML = articulosFiltrados.map(item => {
            const stock = obtenerStock ? obtenerStock(item) : 0;
            const existente = carritoPedido.find(x => String(x.id) === String(item.id));
            const enCarrito = existente ? Number(existente.cantidad_unidades || 0) : 0;
            const stockMin = (item.stockMinimo && item.stockMinimo > 0) ? item.stockMinimo : 5;
            const stockClase = stock === 0 ? 'sin-stock' : (stock <= stockMin ? 'stock-bajo' : '');
            const yaEnCarrito = enCarrito > 0;
            const esSinStock = stock === 0;
            const unidad = item.unidadMedida || 'unidades';

            // Imagen
            let contenidoVisual = '';
            const imgData = (item.imagen || '').trim();
            if (imgData.startsWith('img/')) {
                const urlGitHub = `https://raw.githubusercontent.com/comprassuministros2-ship-it/InventarioPro/main/${imgData}`;
                contenidoVisual = `<img src="${escapeHtml(urlGitHub)}" alt="${escapeHtml(item.articulo)}" loading="eager">`;
            } else if (imgData.startsWith('http://') || imgData.startsWith('https://') || imgData.startsWith('data:image/')) {
                contenidoVisual = `<img src="${escapeHtml(imgData)}" alt="${escapeHtml(item.articulo)}" loading="eager" onerror="this.style.display='none'; this.parentElement.querySelector('.catalogo-img-placeholder')?.style.display='flex';">`;
            } else if (imgData !== '') {
                contenidoVisual = `<span class="catalogo-img-placeholder">${escapeHtml(imgData)}</span>`;
            } else {
                contenidoVisual = `<span class="catalogo-img-placeholder">📦</span>`;
            }

            return `
                <article class="catalogo-card ${yaEnCarrito ? 'catalogo-card--agregado' : ''} ${esSinStock ? 'catalogo-card--sin-stock' : ''}" data-id="${escapeHtml(String(item.id))}" role="listitem">
                    <div class="catalogo-card-imagen">
                        ${contenidoVisual}
                        ${esSinStock ? '<span class="catalogo-card-badge-stock sin-stock">Sin stock</span>' : ''}
                        ${stockClase === 'stock-bajo' ? '<span class="catalogo-card-badge-stock stock-bajo">Stock bajo</span>' : ''}
                        ${yaEnCarrito ? `<span class="catalogo-card-badge-carrito">En carrito: ${enCarrito}</span>` : ''}
                    </div>
                    <div class="catalogo-card-contenido">
                        <h3 class="catalogo-card-nombre">${escapeHtml(item.articulo)}</h3>
                        <div class="catalogo-card-categoria">${escapeHtml(item.categoriaID || 'Sin categoría')}</div>
                        <div class="catalogo-card-stock">Stock: ${stock} ${unidad}</div>
                        <div class="catalogo-card-cantidad">
                            <input type="number" inputmode="decimal" class="catalogo-input-cantidad"
                                data-id="${escapeHtml(String(item.id))}"
                                value="${yaEnCarrito ? enCarrito : 1}"
                                min="${esSinStock ? 0 : 1}"
                                max="${stock}"
                                ${esSinStock ? 'disabled' : ''}>
                        </div>
                        <button type="button" class="catalogo-card-btn ${yaEnCarrito ? 'actualizar' : ''}"
                            data-id="${escapeHtml(String(item.id))}"
                            ${esSinStock ? 'disabled' : ''}
                            data-accion="${yaEnCarrito ? 'actualizar' : 'agregar'}">
                            ${yaEnCarrito ? 'Actualizar' : esSinStock ? 'Sin stock' : 'Agregar'}
                        </button>
                    </div>
                </article>
            `;
        }).join('');
    } catch (e) {
        grid.innerHTML = '<div class="catalogo-estado"><p>Error renderizando catálogo.</p></div>';
        console.error('[Catalogo] Error renderizando tarjetas:', e);
        return;
    }

    // Listeners de botones Agregar/Actualizar
    grid.querySelectorAll('.catalogo-card-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const id = btn.dataset.id;
            const item = articulos.find(a => String(a.id) === String(id));
            if (!item) return;

            const tarjeta = btn.closest('.catalogo-card');
            const input = tarjeta.querySelector('.catalogo-input-cantidad');
            let cantidad = parseInt(input.value) || 1;

            const stock = obtenerStock ? obtenerStock(item) : 0;
            if (cantidad > stock) cantidad = stock;
            if (cantidad < 1) cantidad = 1;
            input.value = cantidad;

            agregarAlCatalogo(item, cantidad);

            // Resaltar tarjeta brevemente
            tarjeta.classList.add('catalogo-card--agregado');
            setTimeout(() => tarjeta.classList.remove('catalogo-card--agregado'), 600);

            mostrarToast('Agregado', 'exito');
            actualizarResumenCatalogo();
        });
    });

    // Listeners de inputs de cantidad: seleccionar todo al hacer foco
    grid.querySelectorAll('.catalogo-input-cantidad').forEach(input => {
        input.addEventListener('focus', () => {
            input.select();
        });
        input.addEventListener('change', (e) => {
            let val = parseInt(e.target.value) || 1;
            const id = e.target.dataset.id;
            const item = articulos.find(a => String(a.id) === String(id));
            const stock = obtenerStock ? obtenerStock(item) : 0;
            if (val > stock) val = stock;
            if (val < 1) val = 1;
            e.target.value = val;

            const btn = e.target.closest('.catalogo-card').querySelector('.catalogo-card-btn');
            btn.disabled = val < 1 || val > stock || stock === 0;
        });
    });

    actualizarResumenCatalogo();
}

function actualizarResumenCatalogo() {
    const label = document.getElementById('catalogoResumenLabel');
    if (!label) return;

    const totalArticulos = carritoPedido.length;
    const totalUnidades = carritoPedido.reduce((sum, it) => sum + (Number(it.cantidad_unidades) || 0), 0);
    label.textContent = `${totalArticulos} artículo${totalArticulos !== 1 ? 's' : ''} · ${totalUnidades} unidad${totalUnidades !== 1 ? 's' : ''}`;
}

function agregarAlCatalogo(item, cantidad) {
    const stock = obtenerStock ? obtenerStock(item) : 0;
    if (stock === 0) {
        mostrarToast('⚠️ Sin stock disponible', 'advertencia');
        return;
    }

    // Validar stock máximo y autocorregir
    if (cantidad > stock) {
        cantidad = stock;
        mostrarToast(`Cantidad ajustada al stock disponible: ${stock}`, 'advertencia');
    }

    const existente = carritoPedido.find(x => String(x.id) === String(item.id));

    if (existente) {
        existente.cantidad_unidades = cantidad;
    } else {
        carritoPedido.push({
            id: item.id,
            nombre: item.articulo,
            categoria: item.categoriaID || '',
            cantidad_unidades: cantidad
        });
    }

    catalogoCambiosSinGuardar = true;
    guardarCarritoSession();

    // Actualizar carrito en el pedido principal (si se está viendo)
    if (typeof renderizarCarrito === 'function') renderizarCarrito();

    actualizarResumenCatalogo();

    // Re-renderizar catálogo para reflejar badges actualizados
    const inputBuscar = document.getElementById('inputBuscarCatalogo');
    renderizarCatalogo(filtrarCatalogo(inputBuscar ? inputBuscar.value : '', catalogoFiltroCategoria));
}

/* ============================================================
   FIN MODAL CATÁLOGO
   ============================================================ */

/* ============================================================
   MOBILE UX: Nuevo Pedido — Bottom Sheet
   ============================================================ */


/**
 * Inicializa el bottom-sheet del carrito (tap/drag en carrito-resumen)
 */
function initCarritoBottomSheet() {
    const carrito = document.getElementById('carritoPedido');
    const handle = document.querySelector('.carrito-resumen');
    if (!carrito || !handle) return;

    let startY = 0;
    let isOpen = false;

    const open = () => {
        carrito.classList.add('open');
        handle.classList.add('open');
        isOpen = true;
    };
    const close = () => {
        carrito.classList.remove('open');
        handle.classList.remove('open');
        isOpen = false;
    };
    const toggle = () => (isOpen ? close() : open());

    // Click on handle (but not on the Confirmar button)
    handle.addEventListener('click', (e) => {
        if (e.target.closest('button')) return; // Don't toggle on Confirmar button
        toggle();
    });

    // Touch drag: drag up to open, drag down to close
    handle.addEventListener('touchstart', (e) => {
        startY = e.touches[0].clientY;
    }, { passive: true });

    handle.addEventListener('touchend', (e) => {
        const deltaY = startY - e.changedTouches[0].clientY;
        if (deltaY > 30) open();      // Drag up → open
        else if (deltaY < -30) close(); // Drag down → close
    }, { passive: true });
}

function agregarAlCarrito(item, cantidad = 1) {
    const art = articulos.find(a => String(a.id) === String(item.id));
    const stock = art ? obtenerStock(art) : 0;

    if (stock === 0) {
        mostrarToast('⚠️ Stock 0: no hay unidades disponibles', 'advertencia');
    }

    const existente = carritoPedido.find(x => String(x.id) === String(item.id));

    if (existente) {
        existente.cantidad_unidades += cantidad;
    } else {
        carritoPedido.push({
            id: item.id,
            nombre: item.articulo,
            categoria: item.categoriaID || '',
            cantidad_unidades: cantidad
        });
    }
    renderizarCarrito();
    actualizarReferenciaPedido();
}

function actualizarReferenciaPedido() {
    const refInput = document.getElementById('referenciaPedido');
    if (!refInput) return;

    // Si el usuario ya escribió algo manualmente, no sobrescribir
    if (refInput.dataset.manualEdit === 'true') return;

    if (carritoPedido.length === 0) {
        refInput.value = '';
        return;
    }

    // Obtener categorías únicas del carrito
    const categorias = [...new Set(carritoPedido.map(it => it.categoria).filter(c => c && c.trim()))];

    let valor = '';
    if (categorias.length === 1) {
        // Todos los artículos tienen la misma categoría -> usar esa
        valor = categorias[0];
    } else if (categorias.length > 1) {
        // Múltiples categorías -> usar la del primer artículo
        valor = carritoPedido[0].categoria || '';
    }

    // Limpiar prefijo "Importado:" si existe
    if (valor.startsWith('Importado:')) {
        valor = valor.replace('Importado:', '').trim();
    }

    refInput.value = valor;
}

function configurarBuscadorDireccionesPedido() {
    const input = document.getElementById('inputDireccionPedido');
    const hidden = document.getElementById('direccionPedido');
    const dropdown = document.getElementById('listaDireccionesPedido');
    if (!input || !hidden || !dropdown) return;

    // Anti-doble init
    if (input.dataset.dropdownInit === 'true') return;
    input.dataset.dropdownInit = 'true';

    const instance = new Dropdown({
        input,
        dropdown,
        hidden,
        dataSource: () => direccionesOficiales || [],
        minChars: 1,
        debounceMs: 150,
        keyboardNav: false,
        clickOutsideSelector: '#inputDireccionPedido',
        allowFreeText: true,
        maxResults: 10,
        renderItem: (dir) => `${escapeHtml(dir.nombre)} <span class="id-articulo">${escapeHtml(dir.tipo || '')}</span>`,
        freeTextLabel: `Usar: <strong>\${value}</strong> <span class="id-articulo">(texto libre)</span>`,
        filter: (items, termino) => {
            const terminoNorm = normalizarTexto(termino);
            if (!terminoNorm) return [];
            // Fuzzy search tolerante: si el término es muy corto (≤3 chars),
            // buscamos coincidencia parcial simple sin requerir que todas las palabras matcheen
            const palabras = terminoNorm.split(/\s+/).filter(p => p.length > 0);
            const esMuyCorto = terminoNorm.length <= 3 && palabras.length === 1;

            return items.filter(item => {
                const textoCompleto = normalizarTexto((item.nombre || '') + ' ' + (item.tipo || '')).replace(/[-_/]/g, ' ');
                if (esMuyCorto) {
                    // Búsqueda simple: el término está contenido en cualquier parte
                    return textoCompleto.includes(terminoNorm);
                }
                // Búsqueda normal: todas las palabras deben estar presentes
                return palabras.every(palabra => textoCompleto.includes(palabra));
            });
        },
        onSelect: (item) => {
            if (item.freeText) {
                hidden.value = item.value;
                // Buscar director en caché para texto libre también
                const dirLibre = item.value.trim();
                if (dirLibre) autocompletarDirectorPorDireccion(dirLibre);
                // Limpiar carpetaRemitos para texto libre
                const carpetaInput = document.getElementById('carpetaRemitosPedido');
                if (carpetaInput) carpetaInput.value = '';
                return;
            }
            input.value = item.nombre;
            hidden.value = item.nombre;
            // Guardar carpetaRemitos de la dirección seleccionada
            const carpetaInput = document.getElementById('carpetaRemitosPedido');
            if (carpetaInput && item.carpetaRemitos) {
                carpetaInput.value = item.carpetaRemitos;
            }
            // Auto-aprendizaje: usar director de la dirección si existe, sino fallback a historial
            // PERO no sobrescribir si el usuario editó manualmente el director
            const directorInput = document.getElementById('directorPedido');
            const directorEditadoManual = directorInput && directorInput.dataset.manualEdit === 'true';

            if (!directorEditadoManual) {
                if (item.director && item.director.trim() && directorInput) {
                    directorInput.value = item.director.trim();
                } else {
                    autocompletarDirectorPorDireccion(item.nombre);
                }
            }
        },
        onClose: () => {
            // Limpieza en cascada: si el usuario borró la dirección, limpiar director y carpetaRemitos
            if (!input.value.trim()) {
                hidden.value = '';
                const directorInput = document.getElementById('directorPedido');
                if (directorInput) {
                    directorInput.value = '';
                    delete directorInput.dataset.manualEdit; // Resetear flag de edición manual
                }
                const carpetaInput = document.getElementById('carpetaRemitosPedido');
                if (carpetaInput) carpetaInput.value = '';
            }
        }
    });
    dropdownInstances.push(instance);

    // Paso 2: Listener adicional para detectar borrado directo (tecla Backspace/Delete sin usar dropdown)
    input.addEventListener('input', () => {
        if (!input.value.trim()) {
            hidden.value = '';
            const directorInput = document.getElementById('directorPedido');
            if (directorInput) {
                directorInput.value = '';
                delete directorInput.dataset.manualEdit;
            }
            const carpetaInput = document.getElementById('carpetaRemitosPedido');
            if (carpetaInput) carpetaInput.value = '';
        }
    });
}

// Busca en pedidosCache el último director que pidió en esa dirección y lo pone en #directorPedido
function autocompletarDirectorPorDireccion(direccion) {
    if (!direccion) return;
    const directorInput = document.getElementById('directorPedido');
    if (!directorInput) return;

    // Normalizar y expandir abreviaturas comunes para match fuzzy
    const expandirAbreviaturas = (txt) => {
        let t = normalizarTexto(txt);
        // Reemplazar abreviaturas comunes
        t = t.replace(/\bdp\b/g, 'dir prov');
        t = t.replace(/\bdir\b/g, 'direccion');
        t = t.replace(/\bprov\b/g, 'provincia');
        t = t.replace(/\bsubsec\b/g, 'subsecretaria');
        t = t.replace(/\bsec\b/g, 'secretaria');
        t = t.replace(/\bdept\b/g, 'departamento');
        t = t.replace(/\badmin\b/g, 'administracion');
        t = t.replace(/\bcoord\b/g, 'coordinacion');
        t = t.replace(/\bjef\b/g, 'jefatura');
        t = t.replace(/\bdir\.?\s*prov\.?/g, 'dir prov');
        t = t.replace(/\bdir\.?\s*gral\.?/g, 'dir gral');
        t = t.replace(/\bgral\.?/g, 'general');
        return t;
    };

    const dirBuscada = expandirAbreviaturas(direccion);

    // Buscar el pedido más reciente con esa misma dirección (match fuzzy)
    const pedidoConDireccion = [...pedidosCache]
        .sort((a, b) => new Date(b.fecha || 0) - new Date(a.fecha || 0))
        .find(p => p.direccion && expandirAbreviaturas(p.direccion) === dirBuscada);

    if (pedidoConDireccion && pedidoConDireccion.director) {
        directorInput.value = pedidoConDireccion.director;
    } else {
        // Si no hay historial, dejar vacío para que el operario lo escriba
        directorInput.value = '';
    }
}

// ============================================================
// 19. PEDIDOS — Pestañas, seguimiento y cantidades del carrito
// ============================================================
let filtroSeguimiento = 'pendientes';
let filtroBusquedaPedidos = '';

function filtrarPedidosPorBusqueda(pedidos, termino) {
    const lista = Array.isArray(pedidos) ? pedidos : [];
    const terminoNormalizado = normalizarTexto(termino);
    if (!terminoNormalizado) return lista;
    return lista.filter(p => {
        const nota = normalizarTexto(p.nota || `#${p.id}`);
        const direccion = normalizarTexto(p.direccion || '');
        return nota.includes(terminoNormalizado) || direccion.includes(terminoNormalizado);
    });
}

function cambiarTabPedidos(tab) {
    const seleccionado = tab === 'nuevo' ? 'nuevo' : 'seguimiento';
    document.querySelectorAll('[data-tab-pedidos]').forEach(btn => {
        const activo = btn.dataset.tabPedidos === seleccionado;
        btn.classList.toggle('activo', activo);
        btn.setAttribute('aria-selected', String(activo));
    });
    const nuevo = document.getElementById('pedidosTabNuevo');
    const seguimiento = document.getElementById('pedidosTabSeguimiento');
    if (nuevo) nuevo.hidden = seleccionado !== 'nuevo';
    if (seguimiento) seguimiento.hidden = seleccionado !== 'seguimiento';
}

// Simplificado: ya no se usa, el resumen se actualiza en renderizarCarrito()
function actualizarTotalCarrito() {
    // No-op: el resumen "X artículos en el pedido" se maneja en renderizarCarrito()
}

function fechaLocalPedido(pedido) {
    if (!pedido || !pedido.fecha) return null;
    const fecha = new Date(pedido.fecha);
    if (Number.isNaN(fecha.getTime())) return null;
    return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
}

function inicioDiaPedido(fecha = new Date()) {
    return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
}

// ✅ Filtro único de seguimiento: hoy | pendientes | todos
function filtrarPedidosSeguimiento(pedidos, filtro) {
    const lista = Array.isArray(pedidos) ? pedidos : [];
    if (filtro === 'pendientes') {
        return lista.filter(p => p.estado === 'Pendiente');
    }
    if (filtro === 'confirmados') {
        return lista.filter(p => p.estado === 'Confirmado');
    }
    return lista;
}

function calcularContadoresEstado(pedidos, soloHoy = false) {
    const lista = Array.isArray(pedidos) ? pedidos : [];
    const hoy = soloHoy ? inicioDiaPedido() : null;
    const filtrados = soloHoy
        ? lista.filter(p => { const f = fechaLocalPedido(p); return f && f.getTime() === hoy.getTime(); })
        : lista;
    const pendientes = filtrados.filter(p => p.estado === 'Pendiente');
    const confirmados = filtrados.filter(p => p.estado === 'Confirmado');
    return {
        pendientes: filtrados.length,
        pendientesHoy: pendientes.length,
        unidadesPendientesHoy: pendientes.reduce((total, p) => total + (Number(p.totalUnidades) || (p.items || []).reduce((suma, item) => suma + (Number(item.cantidad) || 0), 0)), 0),
        confirmadosHoy: confirmados.length
    };
}

// ✅ RESTAURADO: Pendientes se agrupan bajo HOY
function agruparPedidosPorDia(pedidos) {
    const grupos = new Map();
    [...(Array.isArray(pedidos) ? pedidos : [])].sort((a, b) => new Date(b.fecha || 0) - new Date(a.fecha || 0)).forEach(p => {
        const fecha = fechaLocalPedido(p);
        if (!fecha) return;
        const clave = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
        if (!grupos.has(clave)) grupos.set(clave, { fecha, pedidos: [] });
        grupos.get(clave).pedidos.push(p);
    });
    return [...grupos.values()].sort((a, b) => b.fecha.getTime() - a.fecha.getTime());
}

function formatearFechaDia(fecha) {
    const dia = inicioDiaPedido(fecha);
    const hoy = inicioDiaPedido();
    const ayer = new Date(hoy);
    ayer.setDate(ayer.getDate() - 1);
    const fechaTxt = dia.toLocaleDateString('es-AR', { day: 'numeric', month: 'long' });
    if (dia.getTime() === hoy.getTime()) return `HOY · ${dia.toLocaleDateString('es-AR', { weekday: 'long' }).toLowerCase()} ${fechaTxt}`;
    if (dia.getTime() === ayer.getTime()) return `AYER · ${fechaTxt}`;
    return `${dia.toLocaleDateString('es-AR', { weekday: 'long' }).toUpperCase()} · ${fechaTxt}`;
}


function renderizarHojaSeguimiento() {
    const contenedor = document.getElementById('contenedorHojaSeguimiento');
    if (!contenedor) return;
    const hoy = inicioDiaPedido();
    const filtrados = filtrarPedidosPorBusqueda(filtrarPedidosSeguimiento(pedidosCache, filtroSeguimiento), filtroBusquedaPedidos);
    contenedor.innerHTML = agruparPedidosPorDia(filtrados).map(grupo => `
        <section class="pedidos-grupo-dia">
            <h2 class="pedidos-grupo-titulo">${escapeHtml(formatearFechaDia(grupo.fecha))}</h2>
            <table class="pedidos-tabla-seguimiento">
                <thead><tr><th>FECHA</th><th>DIRECCIÓN</th><th>SOLICITANTE</th><th>ITEMS</th><th>UNIDADES</th><th>ESTADO</th><th>ACCIONES</th></tr></thead>
                <tbody>${grupo.pedidos.length > 0 ? grupo.pedidos.map(p => {
                    const fecha = p.fecha ? new Date(p.fecha) : null;
                    const hora = fecha && !Number.isNaN(fecha.getTime()) ? fecha.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '—';
                    const fp = fechaLocalPedido(p);
                    const esPendienteViejo = (p.estado === 'Pendiente') && fp && fp.getTime() !== hoy.getTime();
                    const items = (p.items || []).map(item => `${escapeHtml(item.articuloNombre || 'Artículo')} (${Number(item.cantidad) || 0} ud.)`).join(', ') || 'Sin artículos';
                    const unidades = Number(p.totalUnidades) || (p.items || []).reduce((suma, item) => suma + (Number(item.cantidad) || 0), 0);
                    const estadoClase = normalizarTexto(p.estado || '').replace(/\s+/g, '-');
                    const esPendiente = p.estado === 'Pendiente';
                    const esEntregado = p.estado === 'Entregado';
                    const estadoRobot = p.estadoRobot;
                    const robotClase = estadoRobot ? `badge-robot badge-robot-${normalizarTexto(estadoRobot).replace(/\s+/g, '-')}` : '';
                    const robotBadge = estadoRobot ? `<span class="${robotClase}">${escapeHtml(estadoRobot)}</span>` : '';
                    const tienePdf = p.pdfRemito && p.pdfRemito.startsWith('http');
                    const pdfUrl = p.pdfRemito || '';

                    // Acciones: ojo (ver) + confirmar (solo Pendiente) + ver-pdf (solo Confirmado con PDF) + regenerar (Confirmado sin PDF) + PDF (solo Entregado con PDF)
                    const btnVer = `<button type="button" class="pedidos-acciones-icono" data-pedido-accion="ver" data-pedido-id="${escapeHtml(p.id)}" aria-label="Ver detalle" title="Ver detalle">👁️</button>`;
                    const btnConfirmar = esPendiente
                        ? `<button type="button" class="pedidos-acciones-icono" data-pedido-accion="confirmar" data-pedido-id="${escapeHtml(p.id)}" aria-label="Confirmar pedido" title="Confirmar pedido">✅</button>`
                        : '';
                    const esConfirmado = p.estado === 'Confirmado';
                    const btnVerPdf = esConfirmado && tienePdf
                        ? `<button type="button" class="pedidos-acciones-icono btn-remito generado" data-pedido-accion="ver-pdf" data-pedido-id="${escapeHtml(p.id)}" data-pdf-url="${escapeHtml(pdfUrl)}" aria-label="Ver remito PDF" title="Ver remito PDF">📦</button>`
                        : '';
                    const btnRegenerar = esConfirmado && !tienePdf
                        ? `<button type="button" class="pedidos-acciones-icono" data-pedido-accion="regenerar-remito" data-pedido-id="${escapeHtml(p.id)}" aria-label="Regenerar remito" title="Remito no disponible - Regenerar">⚠️</button>`
                        : '';
                    const btnPdf = esEntregado && tienePdf
                        ? `<button type="button" class="pedidos-acciones-icono btn-remito generado" data-pedido-accion="pdf" data-pedido-id="${escapeHtml(p.id)}" data-pdf-url="${escapeHtml(pdfUrl)}" aria-label="Ver remito de entrega" title="Ver remito en nueva pestaña">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:18px;height:18px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                        </button>`
                        : '';

                    const acciones = `${btnVer}${btnConfirmar}${btnVerPdf}${btnRegenerar}${btnPdf}`;
                    return `<tr data-pedido-id="${escapeHtml(p.id)}"><td><span class="pedidos-fecha-hora">${escapeHtml(hora)}</span></td><td><strong class="pedidos-direccion">${escapeHtml(p.direccion || 'Sin dirección')}</strong><span class="pedidos-codigo">${escapeHtml(p.nota || `#${p.id}`)}</span></td><td>${escapeHtml(p.director || '—')}</td><td><span class="pedidos-items-resumen">${items}</span></td><td><strong class="pedidos-unidades">${unidades}</strong><span class="pedidos-unidades-label">ud.</span></td><td><span class="badge-estado ${estadoClase}">${escapeHtml(p.estado || 'Sin estado')}</span>${robotBadge}${esPendienteViejo ? `<span class="badge-pendiente-viejo">Pendiente desde ${fp.getDate()}/${String(fp.getMonth()+1).padStart(2,'0')}</span>` : ''}</td><td><div class="pedidos-acciones">${acciones}</div></td></tr>`;
                }).join('') : ''}</tbody>
            </table>
        </section>
    `).join('');

    // Delegación de eventos en tbody: click en fila abre modal detalle, click en botones NO
    contenedor.querySelectorAll('tbody').forEach(tbody => {
        tbody.addEventListener('click', (e) => {
            // Si el click fue en un botón (o dentro de uno), no hacemos nada: que maneje su propio listener
            if (e.target.closest('button')) return;

            const tr = e.target.closest('tr[data-pedido-id]');
            if (!tr) return;

            const pedidoId = tr.dataset.pedidoId;
            const pedido = pedidosCache.find(p => String(p.id) === String(pedidoId));
            if (!pedido) return;

            abrirModalDetallePedido(pedido);
        });
    });

    // Botones de acciones (ojito, confirmar, ver-pdf, pdf, regenerar-remito) mantienen su listener propio
    contenedor.querySelectorAll('[data-pedido-accion]').forEach(btn => btn.addEventListener('click', (e) => {
        e.stopPropagation(); // Evita que el click burbujee al tbody
        const pedido = pedidosCache.find(p => String(p.id) === String(btn.dataset.pedidoId));
        if (!pedido) return;
        if (btn.dataset.pedidoAccion === 'ver') {
            abrirModalDetallePedido(pedido);
        } else if ((btn.dataset.pedidoAccion === 'pdf' || btn.dataset.pedidoAccion === 'ver-pdf') && btn.classList.contains('btn-remito')) {
            // Botón PDF unificado (Entregado) y Ver Remito PDF (Confirmado)
            const pdfUrl = btn.dataset.pdfUrl;
            abrirRemitoPDF(pedido.id, pdfUrl, btn);
        } else {
            manejarAccionPedido(btn.dataset.pedidoAccion, pedido);
        }
    }));
}

// ============================================================
// 20. CARTEL DE ACCIÓN
// ============================================================
function mostrarCartel(icono, titulo, subtitulo, tipo = 'exito') {
    const cartel = document.getElementById('cartelAccion');
    if (!cartel) return;

    const iconoEl = document.getElementById('cartelIcono');
    const tituloEl = document.getElementById('cartelTitulo');
    const subEl = document.getElementById('cartelSubtitulo');
    if (!iconoEl || !tituloEl || !subEl) return;

    iconoEl.textContent = icono;
    tituloEl.textContent = titulo;
    subEl.textContent = subtitulo || '';
    subEl.style.display = subtitulo ? '' : 'none';

    cartel.classList.remove(
        'tipo-entrada', 'tipo-salida', 'tipo-relevamiento',
        'tipo-pedido-ok', 'tipo-pedido-cancel'
    );
    if (tipo && tipo !== 'exito') {
        cartel.classList.add('tipo-' + tipo);
    }

    cartel.classList.remove('visible');
    void cartel.offsetWidth;
    cartel.classList.add('visible');

    clearTimeout(window._cartelTimeout);
    window._cartelTimeout = setTimeout(() => {
        cartel.classList.remove('visible');
    }, 2500);
}

// ============================================================
// 21. MODAL NUEVO ARTÍCULO
// ============================================================
function abrirModalArticulo(origen = null) {
    modoCreacionArticulo = origen;
    const modal = document.getElementById('modalNuevoArticulo');
    if (!modal) return;

    document.getElementById('nuevoArtNombre').value = '';
    document.getElementById('nuevoArtCategoria').value = '';
    document.getElementById('nuevoArtImagen').value = '📦';
    const fileInputReset = document.getElementById('nuevoArtImagenFile');
    if (fileInputReset) fileInputReset.value = '';
    const nuevoPreview = document.getElementById('nuevoArtImagenPreview');
    if (nuevoPreview) nuevoPreview.innerHTML = '<span class="foto-loading" aria-hidden="true">⏳ Cargando imagen...</span>';
    document.getElementById('nuevoArtUnidad').value = 'Unidad';
    document.getElementById('nuevoArtMultiplicador').value = 1;
    document.getElementById('nuevoArtCantidad').value = 1;
    document.getElementById('nuevoArtStockMin').value = 0;
    document.getElementById('nuevoArtStockCritico').value = 0;
    document.getElementById('nuevoArtObservaciones').value = '';
    document.getElementById('nuevoArtError').textContent = '';

    const esModoEntrada = origen && origen.origen === 'entrada';

    const aviso = document.getElementById('nuevoArtAvisoEntrada');
    aviso.style.display = esModoEntrada ? 'block' : 'none';

    const bloqueCant = document.getElementById('nuevoArtBloqueCantidad');
    if (bloqueCant) {
        bloqueCant.style.display = esModoEntrada ? 'block' : 'none';
    }

    if (esModoEntrada && origen.nombreSugerido) {
        document.getElementById('nuevoArtNombre').value = origen.nombreSugerido;
    }

    const datalist = document.getElementById('listaCategorias');
    datalist.innerHTML = '';
    const cats = new Set();
    articulos.forEach(a => {
        if (a.categoriaID && a.categoriaID.trim()) cats.add(a.categoriaID.trim());
    });
    Array.from(cats).sort().forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        datalist.appendChild(opt);
    });

    document.getElementById('guardarModalArticulo').textContent =
        esModoEntrada ? 'Crear y registrar entrada' : 'Crear artículo';

    actualizarEquivalenciaArticulo();
    modal.style.display = 'flex';
    setTimeout(() => document.getElementById('nuevoArtNombre').focus(), 100);
}

function actualizarEquivalenciaArticulo() {
    const unidad = document.getElementById('nuevoArtUnidad').value;
    const mult = parseInt(document.getElementById('nuevoArtMultiplicador').value) || 1;
    const label = document.getElementById('nuevoArtEquivalencia');
    if (mult > 1) {
        label.textContent = `1 ${unidad} = ${mult} unidades`;
    } else {
        label.textContent = `1 ${unidad} = 1 unidad`;
    }

    const cantUnidad = document.getElementById('nuevoArtCantidadUnidad');
    if (cantUnidad) {
        cantUnidad.textContent = mult > 1 ? unidad.toLowerCase() + 's' : 'unidades';
    }

    actualizarTotalIngreso();
}

function actualizarTotalIngreso() {
    const mult = parseInt(document.getElementById('nuevoArtMultiplicador').value) || 1;
    const cantInput = document.getElementById('nuevoArtCantidad');
    const cant = parseInt(cantInput?.value) || 1;
    const total = cant * mult;

    const caja = document.getElementById('nuevoArtTotalCaja');
    if (!caja) return;

    if (mult > 1) {
        caja.innerHTML = `<strong>📦 Ingresarán ${total.toLocaleString('es-AR')} unidades</strong> (${cant} × ${mult})`;
    } else {
        caja.innerHTML = `<strong>📦 Ingresarán ${total.toLocaleString('es-AR')} unidades</strong>`;
    }
}

function cerrarModalArticulo() {
    document.getElementById('modalNuevoArticulo').style.display = 'none';
    modoCreacionArticulo = null;
    const fileInputReset = document.getElementById('nuevoArtImagenFile');
    if (fileInputReset) fileInputReset.value = '';
    const nuevoPreview = document.getElementById('nuevoArtImagenPreview');
    if (nuevoPreview) nuevoPreview.innerHTML = '<span class="foto-loading" aria-hidden="true">⏳ Cargando imagen...</span>';
}

async function guardarNuevoArticulo() {
    const nombre = document.getElementById('nuevoArtNombre').value.trim();
    const categoria = document.getElementById('nuevoArtCategoria').value.trim();
    const imagenTexto = document.getElementById('nuevoArtImagen').value.trim() || '📦';
    const unidadMedida = document.getElementById('nuevoArtUnidad').value;
    const multiplicador = parseInt(document.getElementById('nuevoArtMultiplicador').value) || 1;
    const stockMin = parseInt(document.getElementById('nuevoArtStockMin').value) || 0;
    const stockCritico = parseInt(document.getElementById('nuevoArtStockCritico').value) || 0;
    const observaciones = document.getElementById('nuevoArtObservaciones').value.trim();
    const errorEl = document.getElementById('nuevoArtError');

    if (!nombre) { errorEl.textContent = 'El nombre es obligatorio'; return; }
    if (!categoria) { errorEl.textContent = 'La categoría es obligatoria'; return; }
    if (multiplicador < 1) { errorEl.textContent = 'El multiplicador debe ser ≥ 1'; return; }

    const btn = document.getElementById('guardarModalArticulo');
    const txtOrig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Guardando...';
    errorEl.textContent = '';

    let imagenBase64 = null;
    const fileInput = document.getElementById('nuevoArtImagenFile');
    if (fileInput.files && fileInput.files[0]) {
        try {
            imagenBase64 = await procesarYReducirImagen(fileInput.files[0]);
        } catch (e) {
            errorEl.textContent = 'Error al procesar la imagen';
            btn.disabled = false; btn.textContent = 'Crear artículo'; return;
        }
    }

    const datos = {
        nombre, categoria, imagen: imagenTexto, observaciones, imagenBase64,
        unidadMedida, multiplicador,
        stockMin, stockCritico,
        capacidadMax: 0
    };

    const esModoEntrada = modoCreacionArticulo && modoCreacionArticulo.origen === 'entrada';
    if (esModoEntrada) {
        const cantidadModal = parseInt(document.getElementById('nuevoArtCantidad').value) || 1;
        datos.entrada = {
            cantidad: cantidadModal,
            proveedor: '',
            factura: '',
            observacionEntrada: '',
            fecha: ''
        };
    }

    try {
        const r = await apiService.post({ accion: 'crearArticulo', datos });
        if (!r || r.exito === false) throw new Error(r?.error || 'Error al crear el artículo');

        const stockFinal = (typeof r.stockIni === 'number') ? r.stockIni : 0;

        mostrarCartel('📦', 'ARTÍCULO CREADO',
            `${nombre} · stock ${stockFinal} unidades`, 'exito');

        cerrarModalArticulo();

        await cargarArticulos();

        if (esModoEntrada) {
            document.getElementById('formEntrada').reset();
            document.getElementById('articuloId').value = '';
            document.getElementById('vistaPreviaContenido').innerHTML =
                '<p class="placeholder">Seleccioná un artículo para ver su stock actual</p>';
            document.getElementById('registradoPor').value = 'Samuel Steves';
            await cargarUltimasEntradas();
            movimientos = [];
        }

    } catch (err) {
        errorEl.textContent = err.message;
    } finally {
        btn.disabled = false;
        btn.textContent = txtOrig;
    }
}

function configurarModalArticulo() {
    document.getElementById('nuevoArtUnidad')?.addEventListener('change', actualizarEquivalenciaArticulo);
    document.getElementById('nuevoArtMultiplicador')?.addEventListener('input', actualizarEquivalenciaArticulo);
    document.getElementById('nuevoArtCantidad')?.addEventListener('input', actualizarTotalIngreso);
    document.getElementById('cerrarModalArticulo')?.addEventListener('click', cerrarModalArticulo);
    document.getElementById('cancelarModalArticulo')?.addEventListener('click', cerrarModalArticulo);
    document.getElementById('guardarModalArticulo')?.addEventListener('click', guardarNuevoArticulo);

    document.getElementById('nuevoArtImagenFile')?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const preview = document.getElementById('nuevoArtImagenPreview');
        if (!preview) return;
        const reader = new FileReader();
        reader.onload = () => {
            preview.innerHTML = `<img src="${reader.result}" style="width:100%; height:100%; object-fit:cover; border-radius:8px; pointer-events:none;">`;
        };
        reader.readAsDataURL(file);
    });

    document.querySelector('.btn-nuevo')?.addEventListener('click', () => abrirModalArticulo());
}

// ============================================================
// 22. ELIMINAR ARTÍCULO
// ============================================================
async function eliminarArticulo(id) {
    const item = articulos.find(a => String(a.id) === String(id));
    if (!item) return;

    const nombre = item.articulo || `ID ${id}`;
    const stock = obtenerStock(item);

    let mensaje = `¿Eliminar el artículo?\n\n"${nombre}"\n\nStock actual: ${stock} unidades\n\nEsta acción no se puede deshacer.`;

    if (stock > 0) {
        mensaje += `\n\n⚠️ El artículo todavía tiene stock. Si lo eliminás, perdés el registro del stock actual.`;
    }

    const confirmado = await confirmModal.confirmarAccion({
        titulo: 'Eliminar artículo',
        mensaje: mensaje,
        danger: true,
        textoConfirmar: 'Sí, eliminar'
    });
    if (!confirmado) return;

    try {
        const r = await apiService.post({ accion: 'eliminarArticulo', id: id });
        if (!r || r.exito === false) throw new Error(r?.error || 'Error al eliminar');

        mostrarCartel('🗑️', 'ARTÍCULO ELIMINADO', nombre, 'pedido-cancel');

        await cargarArticulos();
        movimientos = [];

    } catch (e) {
        mostrarToast('Error: ' + e.message, 'error');
    }
}

// ============================================================
// 23. TEMA CLARO / OSCURO
// ============================================================
function aplicarTema(tema) {
    const html = document.documentElement;
    html.setAttribute('data-theme', tema);
    try { localStorage.setItem('inventario-tema', tema); } catch (e) {}
    actualizarBotonTema(tema);
}

function actualizarBotonTema(tema) {
    // No hacemos nada: el CSS maneja el icono via [data-theme="light"] .icon-sun/.icon-moon
    // Esta función se mantiene por compatibilidad si se necesita lógica extra en el futuro
}

function inicializarTema() {
    let tema = 'light';
    try {
        const guardado = localStorage.getItem('inventario-tema');
        if (guardado === 'dark' || guardado === 'light') {
            tema = guardado;
        } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
            tema = 'dark';
        }
    } catch (e) {}

    aplicarTema(tema);

    const btn = document.querySelector('#themeToggle');
    if (btn) {
        btn.addEventListener('click', () => {
            const actual = document.documentElement.getAttribute('data-theme');
            aplicarTema(actual === 'dark' ? 'light' : 'dark');
        });
    }
}

// ============================================================
// 24. REPORTES - FILTROS Y ACCIONES (FASE 2)
// ============================================================
// Variable global para guardar el último reporte generado y exportarlo a CSV
let ultimoReporteGenerado = [];

function inicializarFiltrosReportes() {
    // Poblar select de Categoría con categorías únicas de los artículos
    const selectCategoria = document.getElementById('reporteCategoria');
    if (selectCategoria) {
        const categorias = [...new Set(articulos.map(a => a.categoriaID).filter(Boolean))].sort();
        selectCategoria.innerHTML = '<option value="">Todas las categorías</option>' +
            categorias.map(cat => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join('');
    }

    // Poblar select de Dirección con nombres de direcciones oficiales
    const selectDireccion = document.getElementById('reporteDireccion');
    if (selectDireccion) {
        const direcciones = (direccionesOficiales || []).map(d => d.nombre).filter(Boolean).sort();
        selectDireccion.innerHTML = '<option value="">Todas las direcciones</option>' +
            direcciones.map(dir => `<option value="${escapeHtml(dir)}">${escapeHtml(dir)}</option>`).join('');
    }

    // Fechas por defecto: desde = 1er día del mes actual, hasta = hoy
    const hoy = obtenerFechaLocal(); // YYYY-MM-DD
    const primerDiaMes = hoy.slice(0, 8) + '01'; // YYYY-MM-01

    const inputDesde = document.getElementById('reporteFechaDesde');
    const inputHasta = document.getElementById('reporteFechaHasta');
    if (inputDesde && !inputDesde.value) inputDesde.value = primerDiaMes;
    if (inputHasta && !inputHasta.value) inputHasta.value = hoy;
}

// Listener para botón "Generar Reporte"
function configurarBtnGenerarReporte() {
    const btn = document.getElementById('btnGenerarReporte');
    if (!btn) return;

    btn.addEventListener('click', async () => {
        // Validación de entrada (defense-in-depth)
        const fechaDesdeRaw = document.getElementById('reporteFechaDesde')?.value || '';
        const fechaHastaRaw = document.getElementById('reporteFechaHasta')?.value || '';
        const categoriaRaw = document.getElementById('reporteCategoria')?.value || '';
        const direccionRaw = document.getElementById('reporteDireccion')?.value || '';

        // Validar formato fecha YYYY-MM-DD
        const fechaRegex = /^\d{4}-\d{2}-\d{2}$/;
        const fechaDesde = fechaRegex.test(fechaDesdeRaw) ? fechaDesdeRaw : '';
        const fechaHasta = fechaRegex.test(fechaHastaRaw) ? fechaHastaRaw : '';

        // Validar categoría contra valores conocidos
        const categoriasValidas = new Set(articulos.map(a => a.categoriaID).filter(Boolean));
        const categoria = categoriasValidas.has(categoriaRaw) ? categoriaRaw : '';

        // Validar dirección contra direcciones oficiales
        const direccionesValidas = new Set((direccionesOficiales || []).map(d => d.nombre).filter(Boolean));
        const direccion = direccionesValidas.has(direccionRaw) ? direccionRaw : '';

        const contenedor = document.getElementById('contenedorResultadosReportes');
        if (!contenedor) return;

        // Asegurar que los movimientos estén cargados
        if (!movimientos || movimientos.length === 0) {
            contenedor.innerHTML = '<div class="placeholder" style="padding: 2rem; text-align: center;">Cargando movimientos...</div>';
            await cargarMovimientos();
        }

        // Filtrar movimientos
        let filtrados = [...movimientos];

        // Filtro por fecha desde
        if (fechaDesde) {
            filtrados = filtrados.filter(m => m.fecha && m.fecha >= fechaDesde);
        }

        // Filtro por fecha hasta
        if (fechaHasta) {
            filtrados = filtrados.filter(m => m.fecha && m.fecha <= fechaHasta + 'T23:59:59');
        }

        // Filtro por categoría (buscar ID de artículos que tengan esa categoría)
        if (categoria) {
            const idsCategoria = articulos
                .filter(a => a.categoriaID === categoria)
                .map(a => String(a.id));
            filtrados = filtrados.filter(m => idsCategoria.includes(String(m.idArticulo)));
        }

        // Filtro por dirección (buscar en destino o proveedor)
        if (direccion) {
            const dirNorm = normalizarTexto(direccion);
            filtrados = filtrados.filter(m => {
                const destino = normalizarTexto(m.destino || '');
                const proveedor = normalizarTexto(m.proveedor || '');
                return destino.includes(dirNorm) || proveedor.includes(dirNorm);
            });
        }

        // Ordenar por fecha descendente
        filtrados.sort((a, b) => (b._ts ?? 0) - (a._ts ?? 0));

        // Guardar para exportación
        ultimoReporteGenerado = filtrados;

        // Renderizar tabla
        if (filtrados.length === 0) {
            contenedor.innerHTML = '<div class="placeholder" style="padding: 3rem; text-align: center;">No se encontraron movimientos con los filtros seleccionados.</div>';
            return;
        }

        let filas = '';
        filtrados.forEach(m => {
            const fecha = m.fecha ? new Date(m.fecha).toLocaleDateString('es-AR') : '—';
            const articulo = m.nombre || `ID ${m.idArticulo || '—'}`;
            const tipo = m.tipo || '—';
            const cantidad = Number(m.cantidad) || 0;
            const esEntrada = tipo === 'Entrada';
            const cantTexto = esEntrada ? `+${cantidad}` : `-${cantidad}`;
            const cantColor = esEntrada ? '#16a34a' : '#dc2626';
            const origenDestino = esEntrada ? (m.proveedor || '—') : (m.destino || m.proveedor || '—');

            filas += `
                <tr>
                    <td>${escapeHtml(fecha)}</td>
                    <td>${escapeHtml(articulo)}</td>
                    <td><span class="badge ${esEntrada ? 'badge-disponible' : 'badge-sin-stock'}">${escapeHtml(tipo)}</span></td>
                    <td style="font-weight:700; color:${cantColor};">${escapeHtml(cantTexto)}</td>
                    <td>${escapeHtml(origenDestino)}</td>
                </tr>
            `;
        });

        contenedor.innerHTML = `
            <p class="placeholder" style="margin: 0.5rem 0;">${filtrados.length} movimiento${filtrados.length !== 1 ? 's' : ''} encontrado${filtrados.length !== 1 ? 's' : ''}</p>
            <div class="inventario-tabla-wrapper">
                <table class="inventario-tabla">
                    <thead>
                        <tr>
                            <th>Fecha</th>
                            <th>Artículo</th>
                            <th>Tipo</th>
                            <th>Cantidad</th>
                            <th>Destino / Proveedor</th>
                        </tr>
                    </thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>
        `;
    });
}

// Listener para botón "Exportar a Excel"
function configurarBtnExportarExcel() {
    const btn = document.getElementById('btnExportarExcel');
    if (!btn) return;

    btn.addEventListener('click', () => {
        if (!ultimoReporteGenerado || ultimoReporteGenerado.length === 0) {
            mostrarToast('Generá un reporte primero', 'error');
            return;
        }

        // Encabezados CSV con separador punto y coma
        const headers = ['Fecha', 'Artículo', 'Tipo', 'Cantidad', 'Destino / Proveedor'];

        const rows = ultimoReporteGenerado.map(m => {
            const fecha = m.fecha ? new Date(m.fecha).toLocaleDateString('es-AR') : '—';
            const articulo = m.nombre || `ID ${m.idArticulo || '—'}`;
            const tipo = m.tipo || '—';
            const cantidad = Number(m.cantidad) || 0;
            const esEntrada = tipo === 'Entrada';
            const cantTexto = esEntrada ? `+${cantidad}` : `-${cantidad}`;
            const origenDestino = esEntrada ? (m.proveedor || '—') : (m.destino || m.proveedor || '—');

            // Escapar comillas dobles Y neutralizar prefijos de fórmula (= + - @) para prevenir CSV Injection
            const escapeCsv = (val) => {
                let str = String(val).replace(/"/g, '""');
                // Prefijar con comilla simple para forzar interpretación como texto en Excel/Sheets
                if (/^[=+\-@]/.test(str)) str = "'" + str;
                return `"${str}"`;
            };
            return [fecha, articulo, tipo, cantTexto, origenDestino].map(v => escapeCsv(v)).join(';');
        });

        // BOM UTF-8 (﻿) para que Excel lea tildes y ñ correctamente
        const csvContent = '﻿' + headers.join(';') + '\n' + rows.join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'Reporte_Inventario.csv';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        mostrarToast('Reporte exportado a CSV', 'exito');
    });
}

// ============================================================
// SYNC MANAGER — Refresco automático y sincronización cross-device
// ============================================================
class SyncManager {
    static #refrescos = new Map(); // pagina -> { fn, intervalo, timerId }
    static #ultimoRefresco = 0;
    static get DEBOUNCE_MS() { return 500; }

    /**
     * Registra una función de refresco para una página.
     * @param {string} pagina - Identificador de la página (ej: 'inventario', 'pedidos', 'dashboard')
     * @param {Function} fnRefresco - Función async que refresca los datos de esa página
     * @param {number|null} intervaloMs - Intervalo en ms para polling periódico (null = sin polling)
     */
    static registrarRefresco(pagina, fnRefresco, intervaloMs = null) {
        // Limpiar timer anterior si existe
        if (this.#refrescos.has(pagina)) {
            const prev = this.#refrescos.get(pagina);
            if (prev.timerId) clearInterval(prev.timerId);
        }

        let timerId = null;
        if (intervaloMs && intervaloMs > 0) {
            timerId = setInterval(() => {
                if (!document.hidden) fnRefresco();
            }, intervaloMs);
        }

        this.#refrescos.set(pagina, { fn: fnRefresco, intervalo: intervaloMs, timerId });
    }

    /**
     * Ejecuta el refresco de la página actual (según hash actual).
     */
    static refrescarPaginaActual() {
        const ahora = Date.now();
        if (ahora - this.#ultimoRefresco < this.DEBOUNCE_MS) return;
        this.#ultimoRefresco = ahora;

        const hash = window.location.hash.replace('#', '') || 'inventario';
        const pagina = this.#mapearPagina(hash);
        const entry = this.#refrescos.get(pagina);
        if (entry?.fn) {
            entry.fn().catch(err => console.warn('[SyncManager] Error refrescando', pagina, err));
        }
    }

    static #mapearPagina(hash) {
        // Mapear hashes a páginas registradas
        const mapa = {
            'inventario': 'inventario',
            'entradas': 'inventario',
            'salidas': 'inventario',
            'movimientos': 'inventario',
            'relevamiento': 'inventario',
            'calle3': 'inventario',
            'pedidos': 'pedidos',
            'dashboard': 'dashboard',
            'reportes': 'dashboard',
            'direcciones': 'direcciones',
            'configuracion': 'configuracion'
        };
        return mapa[hash] || 'inventario';
    }

    /**
     * Inicializa listeners globales: visibilitychange, focus, online.
     */
    static inicializar() {
        // Refrescar al volver a la pestaña (visibilitychange)
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) this.refrescarPaginaActual();
        });

        // Refrescar al ganar foco (ventana)
        window.addEventListener('focus', () => {
            // Debounce extra por si focus y visibilitychange disparan juntos
            setTimeout(() => this.refrescarPaginaActual(), this.DEBOUNCE_MS);
        });

        // Sincronizar cola offline al recuperar conexión (Fase 2 preparará la cola)
        window.addEventListener('online', () => {
            this.refrescarPaginaActual();
            // TODO Fase 2: SyncManager.procesarColaOffline()
        });

        console.log('[SyncManager] Inicializado - listeners: visibilitychange, focus, online');
    }

    /**
     * Limpia todos los timers (útil para testing o logout).
     */
    static destruir() {
        for (const entry of this.#refrescos.values()) {
            if (entry.timerId) clearInterval(entry.timerId);
        }
        this.#refrescos.clear();
    }
}

// ============================================================
// 25. INICIALIZACIÓN
// ============================================================
// Función principal de inicialización de la app (se llama tras login exitoso)
async function inicializarApp() {
    // Marcar body como logueado para CSS
    document.body.classList.add('usuario-logueado');

    // Aplicar clase de rol para CSS (ocultar elementos solo-admin si es autoridad)
    if (window.usuarioActual?.rol === 'autoridad') {
        document.body.classList.add('usuario-autoridad');
    }

    inicializarTema();

    configurarNavegacion();
    configurarMenu();
    configurarBuscador();
    configurarBuscadorGlobal();
    configurarCerrarDropdownsNav();
    configurarMovimientos();
    configurarModalDireccion();
    configurarModalArticulo();
    inicializarDragAndDropImagen();
    configurarBtnExportarInventario();

    configurarBuscadorDropdown(
        'inputArticulo', 'articuloId',
        'listaArticulosCustom', 'vistaPreviaContenido'
    );
    configurarBuscadorDropdown(
        'inputArticuloSalida', 'articuloIdSalida',
        'listaArticulosCustomSalida', 'vistaPreviaContenidoSalida'
    );
    configurarBuscadorDropdownRelevamiento();

    cargarDashboard();
    configurarDashboard();
    configurarPedidos();

    await cargarDireccionesOficiales();

    const formEntrada = document.getElementById('formEntrada');
    if (formEntrada) formEntrada.addEventListener('submit', registrarEntrada);

    const formSalida = document.getElementById('formSalida');
    if (formSalida) formSalida.addEventListener('submit', registrarSalida);

    const cantidadPacksEntrada = document.getElementById('cantidadPacksEntrada');
    const cantidadSueltasEntrada = document.getElementById('cantidadSueltasEntrada');
    const cantidadUnidadesSalida = document.getElementById('cantidadUnidadesSalida');
    if (cantidadPacksEntrada) cantidadPacksEntrada.addEventListener('input', actualizarCalculoEntrada);
    if (cantidadSueltasEntrada) cantidadSueltasEntrada.addEventListener('input', actualizarCalculoEntrada);
    if (cantidadUnidadesSalida) cantidadUnidadesSalida.addEventListener('input', sincronizarCantidadSalida);
    restablecerCantidadEntrada();
    restablecerCantidadSalida();

    const formRelevamiento = document.getElementById('formRelevamiento');
    if (formRelevamiento) formRelevamiento.addEventListener('submit', registrarRelevamiento);

    const stockRealInput = document.getElementById('stockReal');
    if (stockRealInput) stockRealInput.addEventListener('input', actualizarDiferencia);

    const fechaEntrada = document.getElementById('fechaEntrada');
    if (fechaEntrada) fechaEntrada.value = obtenerFechaLocal();
    const fechaSalida = document.getElementById('fechaSalida');
    if (fechaSalida) fechaSalida.value = obtenerFechaLocal();

    const f1 = document.getElementById('fechaActual');
    if (f1) f1.textContent = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
    const f2 = document.getElementById('fechaActualSalidas');
    if (f2) f2.textContent = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
    const f3 = document.getElementById('fechaActualRelevamiento');
    if (f3) f3.textContent = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });

    await cargarArticulos();

    // ============================================================
    // SYNC MANAGER — Registro de refrescos por página
    // ============================================================
    SyncManager.inicializar();

    // Inventario (incluye entradas, salidas, relevamiento, calle3, movimientos)
    SyncManager.registrarRefresco('inventario', async () => {
        await cargarArticulos();
    });

    // Pedidos - polling cada 30s en Hoja de Seguimiento
    SyncManager.registrarRefresco('pedidos', async () => {
        await cargarListaPedidos();
    }, 30000);

    // Dashboard - polling cada 60s
    SyncManager.registrarRefresco('dashboard', async () => {
        await cargarDashboard();
    }, 60000);

    // Direcciones
    SyncManager.registrarRefresco('direcciones', async () => {
        await cargarDireccionesOficiales();
    });

    // Inicializar filtros de reportes (requiere articulos y direccionesOficiales cargados)
    inicializarFiltrosReportes();
    configurarBtnGenerarReporte();
    configurarBtnExportarExcel();

    await cargarUltimasEntradas();
    await cargarUltimasSalidas();
}

// Entry point: verificar sesión primero, luego inicializar app
document.addEventListener('DOMContentLoaded', async () => {
    // Verificar autenticación (bloqueante: muestra modal login si no hay sesión)
    if (window.Auth && typeof Auth.verificarSesion === 'function') {
        await Auth.verificarSesion();
    }
    // Si hay usuario (login exitoso o sesión válida), inicializar app
    if (window.usuarioActual) {
        await inicializarApp();
    }
});

    const hash = window.location.hash.replace('#', '');
    if (hash === 'direcciones') cargarDirecciones();
    if (hash === 'dashboard') cargarDashboard();

    // ============================================================
    // Dropdowns Nav — posicionamiento fixed (evita stacking context)
    // ============================================================
    function posicionarDropdownNav() {
        document.querySelectorAll('details.nav-dropdown[open], details.nav-more[open]').forEach(details => {
            const summary = details.querySelector('summary.nav-tab');
            const menu = details.querySelector('.nav-dropdown-menu');
            if (!summary || !menu) return;

            const rect = summary.getBoundingClientRect();
            menu.style.top = `${rect.bottom + 4}px`;
            menu.style.left = `${rect.left}px`;
        });
    }

    function configurarDropdownsNav() {
        // Reposicionar al abrir/cerrar
        document.querySelectorAll('details.nav-dropdown, details.nav-more').forEach(details => {
            details.addEventListener('toggle', () => {
                if (details.open) {
                    // Pequeño delay para que el layout se estabilice
                    requestAnimationFrame(posicionarDropdownNav);
                }
            });
        });

        // Reposicionar al hacer scroll/resize
        let rafPending = false;
        const scheduleReposition = () => {
            if (!rafPending) {
                rafPending = true;
                requestAnimationFrame(() => {
                    posicionarDropdownNav();
                    rafPending = false;
                });
            }
        };
        window.addEventListener('scroll', scheduleReposition, { passive: true });
        window.addEventListener('resize', scheduleReposition);

        // Cerrar otros dropdowns al abrir uno (name="nav" ya hace esto nativamente en <details>)
    }

    // Cierra dropdowns nav al hacer click fuera
    function configurarCerrarDropdownsNav() {
        document.addEventListener('click', (e) => {
            // Si el click NO está dentro de un <details> nav-dropdown/nav-more, cerrar todos
            const dentroDeDropdown = e.target.closest('details.nav-dropdown, details.nav-more');
            if (!dentroDeDropdown) {
                document.querySelectorAll('details.nav-dropdown[open], details.nav-more[open]').forEach(d => d.removeAttribute('open'));
            }
        }, true); // capture phase para interceptar antes que otros handlers
    }

    configurarDropdownsNav();
    configurarCerrarDropdownsNav();

    // ============================================================
    // Atajos de teclado globales (Hotkeys)
    // ============================================================
    document.addEventListener('keydown', (e) => {
        // Ignorar si el usuario está escribiendo en un input/textarea/select
        const target = e.target;
        const esInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
        if (esInput) return;

        // Escape: cerrar todos los modales
        if (e.key === 'Escape') {
            const modales = document.querySelectorAll('.modal-overlay[style*="display: flex"], .modal-overlay[style*="display:flex"], .modal-overlay.visible');
            modales.forEach(m => m.style.display = 'none');
            // También cerrar sidebar móvil si está abierto
            const sidebar = document.getElementById('sidebar');
            if (sidebar) sidebar.classList.remove('open');
            const overlay = document.getElementById('sidebarOverlay');
            if (overlay) overlay.classList.remove('show');
        }

        // Tecla "N": en pestaña Pedidos -> ir a "Nuevo Pedido"
        if (e.key === 'n' || e.key === 'N') {
            const paginaPedidos = document.getElementById('pagina-pedidos');
            if (paginaPedidos && paginaPedidos.classList.contains('activa')) {
                cambiarTabPedidos('nuevo');
            }
        }
    });

// ============================================================
// 25. EDITAR ARTÍCULO Y SUBIR FOTO
// ============================================================
function toggleMenuAcciones(btn) {
    const dropdown = btn.nextElementSibling;
    document.querySelectorAll('.menu-acciones-dropdown').forEach(m => { if (m !== dropdown) m.classList.remove('visible'); });
    dropdown.classList.toggle('visible');
}
document.addEventListener('click', (e) => {
    if (!e.target.closest('.acciones-wrapper')) {
        document.querySelectorAll('.menu-acciones-dropdown').forEach(m => m.classList.remove('visible'));
    }
});

function abrirModalEditarArticulo(id) {
    const art = articulos.find(a => String(a.id) === String(id));
    if (!art) return;

    document.getElementById('editArtId').value = art.id;
    document.getElementById('editArtNombre').value = art.articulo || '';
    document.getElementById('editArtCategoria').value = art.categoriaID || '';
    document.getElementById('editArtUnidad').value = art.unidadMedida || 'Unidad';
    document.getElementById('editArtMultiplicador').value = art.multiplicadorUnidades || 1;
    document.getElementById('editArtStockMin').value = art.stockMin || 0;
    document.getElementById('editArtObservaciones').value = art.observaciones || '';
    document.getElementById('editArtUbicacion').value = art.ubicacion || '';
    document.getElementById('editArtError').textContent = '';
    document.getElementById('editArtImagenFile').value = '';

    const preview = document.getElementById('editArtImagenPreview');
    const imgData = (art.imagen || '').trim();

    // Validar que la URL de imagen sea segura (http/https/data:image) para prevenir XSS
    function esUrlImagenSegura(url) {
        return url.startsWith('https://') || url.startsWith('http://') || url.startsWith('data:image/');
    }

    // Mostrar estado de carga inicial
    preview.innerHTML = `<span class="foto-loading" aria-hidden="true">⏳ Cargando imagen...</span>`;

    if (imgData.startsWith('img/')) {
        // URL limpia SIN parámetro ?v= para aprovechar caché del navegador
        const urlGitHub = `https://raw.githubusercontent.com/comprassuministros2-ship-it/InventarioPro/main/${imgData}`;
        if (esUrlImagenSegura(urlGitHub)) {
            const img = new Image();
            img.onload = function() {
                // Solo mostramos la imagen cuando terminó de cargar
                preview.innerHTML = `<img src="${escapeHtml(urlGitHub)}" style="width:100%; height:100%; object-fit:cover;">`;
            };
            img.onerror = function() {
                // Fallback si falla la carga
                preview.textContent = '📦';
            };
            img.src = urlGitHub;
        } else {
            preview.textContent = '📦';
        }
    } else if (esUrlImagenSegura(imgData)) {
        const img = new Image();
        img.onload = function() {
            preview.innerHTML = `<img src="${escapeHtml(imgData)}" style="width:100%; height:100%; object-fit:cover;">`;
        };
        img.onerror = function() {
            preview.textContent = '📦';
        };
        img.src = imgData;
    } else if (imgData !== '') {
        preview.textContent = escapeHtml(imgData);
    } else {
        preview.textContent = '📦';
    }
    document.getElementById('modalEditarArticulo').style.display = 'flex';
}

// ============================================================
// 25b. MODAL DETALLE ARTÍCULO (Rediseñado - 2 columnas + Acciones)
// ============================================================
function abrirModalDetalleArticulo(id) {
    const art = articulos.find(a => String(a.id) === String(id));
    if (!art) return;

    const stock = obtenerStock(art);
    const stockClase = _obtenerClaseStock(stock, art);
    const ubicacion = (art.ubicacion || 'Central').trim() || 'Central';

    // Poblar título
    document.getElementById('detalleArtTitulo').textContent = escapeHtml(art.articulo);

    // Poblar columna izquierda - Imagen
    const imgEl = document.getElementById('detalleArtImagenGrande');
    const imgData = (art.imagen || '').trim();

    function esUrlImagenSegura(url) {
        return url.startsWith('https://') || url.startsWith('http://') || url.startsWith('data:image/');
    }

    if (imgData.startsWith('img/')) {
        const urlGitHub = `https://raw.githubusercontent.com/comprassuministros2-ship-it/InventarioPro/main/${imgData}`;
        if (esUrlImagenSegura(urlGitHub)) {
            imgEl.src = urlGitHub;
            imgEl.alt = escapeHtml(art.articulo);
            imgEl.style.display = 'block';
        } else {
            imgEl.style.display = 'none';
        }
    } else if (esUrlImagenSegura(imgData)) {
        imgEl.src = imgData;
        imgEl.alt = escapeHtml(art.articulo);
        imgEl.style.display = 'block';
    } else {
        imgEl.style.display = 'none';
    }

    // Poblar botones de acción con data-id
    document.querySelectorAll('.detalle-btn[data-id]').forEach(btn => {
        btn.dataset.id = id;
    });

    // Poblar columna derecha - Datos
    document.getElementById('detalleArtId').textContent = escapeHtml(art.id);
    document.getElementById('detalleArtCategoria').textContent = escapeHtml(art.categoriaID || '—');
    document.getElementById('detalleArtNombreDetalle').textContent = escapeHtml(art.articulo);

    const stockEl = document.getElementById('detalleArtStockDetalle');
    stockEl.textContent = `${stock} ${escapeHtml(art.unidadMedida || 'unidades')}`;
    stockEl.className = `stock-colored ${stockClase}`;

    document.getElementById('detalleArtUnidad').textContent = escapeHtml(art.unidadMedida || 'Unidad');
    document.getElementById('detalleArtStockMinDetalle').textContent = art.stockMin || 0;
    document.getElementById('detalleArtStockCritDetalle').textContent = art.stockCritico || 0;
    document.getElementById('detalleArtObsDetalle').textContent = escapeHtml(art.observaciones || '—');

    // Cargar movimientos (Paso 3 - limitado a 5)
    cargarMovimientosDetalleArticulo(id);

    // Mostrar modal
    document.getElementById('modalDetalleArticulo').style.display = 'flex';
}

// Event listeners para botones de acción del modal detalle
(function() {
    // Delegación en el modal para botones de acción
    const modal = document.getElementById('modalDetalleArticulo');
    if (modal) {
        modal.addEventListener('click', async function(e) {
            const btn = e.target.closest('.detalle-btn');
            if (!btn) return;

            const id = btn.dataset.id;
            if (!id) return;

            if (btn.classList.contains('detalle-btn-editar')) {
                cerrarModalDetalleArticulo();
                abrirModalEditarArticulo(id);
            } else if (btn.classList.contains('detalle-btn-relevar')) {
                cerrarModalDetalleArticulo();
                irARelevamientoConArticulo(id);
            } else if (btn.classList.contains('detalle-btn-eliminar')) {
                const confirmado = await confirmModal.confirmarAccion({
                    titulo: 'Eliminar artículo',
                    mensaje: '¿Eliminar este artículo? Esta acción no se puede deshacer.',
                    danger: true,
                    textoConfirmar: 'Sí, eliminar'
                });
                if (confirmado) {
                    cerrarModalDetalleArticulo();
                    eliminarArticulo(id);
                }
            }
        });

        // Botón "Ver historial completo"
        const btnVerCompleto = document.getElementById('detalleBtnVerHistorialCompleto');
        if (btnVerCompleto) {
            btnVerCompleto.addEventListener('click', function() {
                const id = this.dataset.id;
                cerrarModalDetalleArticulo();
                navegarAPagina('movimientos');
                const input = document.getElementById('inputBusquedaMov');
                if (input) {
                    input.value = id;
                    input.dispatchEvent(new Event('input'));
                }
            });
        }
        // Clic fuera del contenido (en el overlay oscuro) cierra el modal
        modal.addEventListener('click', function(e) {
            if (e.target === modal) {
                cerrarModalDetalleArticulo();
            }
        });
    }
})();

function cerrarModalDetalleArticulo() {
    document.getElementById('modalDetalleArticulo').style.display = 'none';
}

async function cargarMovimientosDetalleArticulo(id) {
    const contenedor = document.getElementById('detalleArtMovimientos');
    const contadorEl = document.getElementById('detalleHistorialCount');
    const btnVerCompleto = document.getElementById('detalleBtnVerHistorialCompleto');
    if (!contenedor) return;

    contenedor.innerHTML = '<p class="placeholder">Cargando movimientos...</p>';
    if (contadorEl) contadorEl.textContent = '';
    if (btnVerCompleto) btnVerCompleto.style.display = 'none';

    try {
        const resultado = await apiService.post({ accion: 'listarMovimientos', idArticulo: id });
        if (resultado && resultado.exito === false) throw new Error(resultado.error || 'Error al obtener movimientos');
        const datos = Array.isArray(resultado) ? resultado : [];

        if (datos.length === 0) {
            contenedor.innerHTML = '<p class="placeholder">Sin movimientos registrados</p>';
            return;
        }

        // Ordenar por fecha descendente (más reciente primero)
        datos.sort((a, b) => new Date(b.fecha || 0) - new Date(a.fecha || 0));

        const total = datos.length;
        const mostrar = datos.slice(0, 5); // Solo últimos 5

        // Actualizar contador: "5 de 23"
        if (contadorEl) {
            contadorEl.textContent = `(${mostrar.length} de ${total})`;
        }

        // Mostrar botón "Ver historial completo" si hay más de 5
        if (btnVerCompleto && total > 5) {
            btnVerCompleto.dataset.id = id; // Guardar ID para el click handler
            btnVerCompleto.style.display = 'inline-flex';
        }

        let html = '<ul class="lista-movimientos-detalle">';
        mostrar.forEach(m => {
            const fecha = m.fecha ? new Date(m.fecha).toLocaleString('es-AR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
            }) : '—';

            const esEntrada = m.tipo === 'Entrada';
            const tipoClase = esEntrada ? 'badge-disponible' : 'badge-sin-stock';
            const tipoTexto = m.tipo || '—';

            const origenDestino = esEntrada
                ? (m.proveedor || '—')
                : (m.destino || m.proveedor || '—');

            let cantTexto = '';
            let cantColor = '#dc2626';

            if (m.tipo === 'Entrada') {
                cantTexto = `+${m.cantidad}`;
                cantColor = '#16a34a';
            } else if (m.tipo === 'Salida') {
                cantTexto = `-${m.cantidad}`;
                cantColor = '#dc2626';
            } else if (m.tipo === 'Relevamiento') {
                const dif = Number(m.cantidad) || 0;
                cantTexto = dif > 0 ? `+${dif}` : `${dif}`;
                cantColor = dif > 0 ? '#16a34a' : '#dc2626';
            } else {
                cantTexto = String(m.cantidad);
            }

            html += `
                <li>
                    <div class="mov-detalle-header">
                        <span class="mov-detalle-fecha">${fecha}</span>
                        <span class="badge ${tipoClase}">${tipoTexto}</span>
                    </div>
                    <div class="mov-detalle-body">
                        <span class="mov-detalle-origen">${escapeHtml(origenDestino)}</span>
                        <span class="mov-detalle-cantidad" style="color: ${cantColor}; font-weight: 700;">${cantTexto} uds</span>
                    </div>
                    ${m.observacion ? `<div class="mov-detalle-obs">${escapeHtml(m.observacion)}</div>` : ''}
                </li>
            `;
        });
        html += '</ul>';
        contenedor.innerHTML = html;
    } catch (error) {
        console.error('Error cargando movimientos del artículo:', error);
        contenedor.innerHTML = `<p class="placeholder">Error al cargar: ${escapeHtml(error.message)}</p>`;
    }
}

async function guardarEdicionArticulo() {
    const id = document.getElementById('editArtId').value;
    const nombre = document.getElementById('editArtNombre').value.trim();
    const categoria = document.getElementById('editArtCategoria').value.trim();
    const unidadMedida = document.getElementById('editArtUnidad').value;
    const multiplicador = parseInt(document.getElementById('editArtMultiplicador').value) || 1;
    const stockMin = parseInt(document.getElementById('editArtStockMin').value) || 0;
    const observaciones = document.getElementById('editArtObservaciones').value.trim();
    const fileInput = document.getElementById('editArtImagenFile');
    const errorEl = document.getElementById('editArtError');
    const btn = document.getElementById('btnGuardarEdicionArticulo');

    if (!nombre || !categoria) { errorEl.textContent = 'Nombre y categoría son obligatorios'; return; }
    btn.disabled = true; btn.textContent = 'Guardando...'; errorEl.textContent = '';

    let base64Image = null;
    if (fileInput.files && fileInput.files[0]) {
        try {
            base64Image = await procesarYReducirImagen(fileInput.files[0]);
        } catch (e) {
            errorEl.textContent = 'Error al procesar la imagen';
            btn.disabled = false; btn.textContent = 'Guardar cambios'; return;
        }
    }

    const ubicacion = document.getElementById('editArtUbicacion').value;
    const datos = { id, nombre, categoria, unidadMedida, multiplicador, stockMin, observaciones, imagenBase64: base64Image, ubicacion };

    try {
        const r = await apiService.post({ accion: 'editarArticulo', datos });
        if (!r || r.exito === false) throw new Error(r?.error || 'Error al editar');
        mostrarToast('Artículo actualizado', 'exito');
        document.getElementById('modalEditarArticulo').style.display = 'none';
        await cargarArticulos();
    } catch (err) {
        errorEl.textContent = err.message;
    } finally {
        btn.disabled = false; btn.textContent = 'Guardar cambios';
    }
}

const MAX_IMAGEN_BYTES = 10 * 1024 * 1024;
const MAX_IMAGEN_COMPRIMIDA_BYTES = 400 * 1024;

// Determina el formato de salida según el archivo de entrada.
// - PNG: se preserva para mantener transparencia / canal alfa.
// - WebP: se intenta preservar; si el navegador no lo soporta, se cae a JPEG.
// - JPEG y cualquier otro: salida JPEG con compresión progresiva de calidad.
function formatoSalidaPara(file) {
    if (file.type === 'image/png') return 'image/png';
    if (file.type === 'image/webp') return 'image/webp';
    return 'image/jpeg';
}

// Compresión progresiva (JPEG/WebP): prueba calidad 0.7 → 0.6 → 0.5 → 0.4 → 0.3
// hasta bajar de 400 KB; 0.3 es el piso para no destruir la imagen.
// Devuelve el data URL resultante (último candidato si ninguno cumple el límite).
function comprimirProgresivo(canvas, tipo, calidades = [0.7, 0.6, 0.5, 0.4, 0.3]) {
    let resultado = null;
    for (const c of calidades) {
        const candidato = canvas.toDataURL(tipo, c);
        const contenidoBase64 = candidato.split(',')[1] || '';
        const bytes = Math.ceil(contenidoBase64.length * 3 / 4);
        if (bytes <= MAX_IMAGEN_COMPRIMIDA_BYTES) {
            resultado = candidato;
            break;
        }
        resultado = candidato;
    }
    return resultado;
}

function procesarYReducirImagen(file) {
    if (!file.type.startsWith('image/')) return Promise.reject(new Error('Solo se permiten imágenes'));
    if (file.size > MAX_IMAGEN_BYTES) return Promise.reject(new Error('Máximo 10MB.'));
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = function(e) {
            const img = new Image();
            img.onload = function() {
                // Pre-escalar si la imagen es muy grande en dimensiones (evita OOM en canvas)
                let width = img.width; let height = img.height;
                const maxDimension = 1200;

                // Calcular factor de escala para que ninguna dimensión supere maxDimension
                let scale = 1;
                if (width > maxDimension || height > maxDimension) {
                    scale = Math.min(maxDimension / width, maxDimension / height);
                    width = Math.round(width * scale);
                    height = Math.round(height * scale);
                }

                const canvas = document.createElement('canvas');
                canvas.width = width; canvas.height = height;
                const ctx = canvas.getContext('2d');

                // Usar imageSmoothingQuality para mejor calidad al reducir
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, 0, 0, width, height);

                // Salida multi-formato: preservar PNG/WebP cuando corresponda, JPEG como fallback.
                const tipoSalida = formatoSalidaPara(file);

                if (tipoSalida === 'image/png') {
                    // PNG: sin parámetro de calidad (sin pérdida). Si supera 400 KB, fallback a JPEG.
                    const candidatoPng = canvas.toDataURL('image/png');
                    const contenidoPng = candidatoPng.split(',')[1] || '';
                    const bytesPng = Math.ceil(contenidoPng.length * 3 / 4);
                    if (bytesPng <= MAX_IMAGEN_COMPRIMIDA_BYTES) {
                        resolve(candidatoPng);
                    } else {
                        resolve(comprimirProgresivo(canvas, 'image/jpeg'));
                    }
                } else {
                    // JPEG / WebP: compresión progresiva de calidad.
                    // Si el navegador no soporta codificación WebP, toDataURL devuelve PNG → fallback a JPEG.
                    let resultado = comprimirProgresivo(canvas, tipoSalida);
                    if (tipoSalida === 'image/webp' && resultado && !resultado.startsWith('data:image/webp')) {
                        resultado = comprimirProgresivo(canvas, 'image/jpeg');
                    }
                    resolve(resultado);
                }
            };
            img.onerror = () => reject(new Error('Archivo no válido'));
            img.src = e.target.result;
        };
        reader.onerror = () => reject(new Error('Error leyendo archivo'));
        reader.readAsDataURL(file);
    });
}

function inicializarDragAndDropImagen() {
    const dropZone = document.getElementById('editArtImagenPreview');
    const fileInput = document.getElementById('editArtImagenFile');
    if (!dropZone || !fileInput) return;

    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => { e.preventDefault(); e.stopPropagation(); }, false);
    });

['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => { dropZone.style.borderColor = 'var(--accent)'; dropZone.style.backgroundColor = 'var(--accent-soft)'; }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => { dropZone.style.borderColor = 'var(--border)'; dropZone.style.backgroundColor = 'var(--bg-hover)'; }, false);
    });

    dropZone.addEventListener('drop', (e) => {
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            const file = files[0];
            if (!file.type.startsWith('image/')) { mostrarToast('Solo se permiten imágenes', 'error'); return; }
            if (file.size > MAX_IMAGEN_BYTES) { mostrarToast('La imagen es muy pesada. Máximo 10MB.', 'error'); return; }
            fileInput.files = files;
            actualizarPreviewImagen(file, dropZone);
        }
    });

    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            const file = e.target.files[0];
            if (!file.type.startsWith('image/')) { mostrarToast('Solo se permiten imágenes', 'error'); e.target.value=''; return; }
            if (file.size > MAX_IMAGEN_BYTES) { mostrarToast('La imagen es muy pesada. Máximo 10MB.', 'error'); e.target.value=''; return; }
            actualizarPreviewImagen(file, dropZone);
        }
    });

    function actualizarPreviewImagen(file, contenedor) {
        const reader = new FileReader();
        reader.onload = function(e) {
            contenedor.innerHTML = `<img src="${e.target.result}" style="width:100%; height:100%; object-fit:cover; border-radius:8px; pointer-events:none;">`;
        };
        reader.readAsDataURL(file);
    }
}
