// ============================================================
// INVENTARIO PRO — AUTENTICACIÓN (PWA + sessionStorage)
// ============================================================
// Login contra Google Apps Script → hoja Usuarios en Google Sheets
// Token en sessionStorage (expira al cerrar pestaña/navegador)
// Roles: 'admin' | 'autoridad'
// ============================================================

const Auth = (function() {
    'use strict';

    const TOKEN_KEY = 'ip_token';
    const USER_KEY = 'ip_user';
    const TOKEN_EXPIRY_KEY = 'ip_token_expiry'; // opcional: expiración en ms (ej. 8h)
    const SESSION_DURATION_MS = 8 * 60 * 60 * 1000; // 8 horas de sesión activa

    let usuarioActual = null;
    let loginResolve = null;
    let loginReject = null;

    // ---------- UTILIDADES ----------
    function ahora() {
        return Date.now();
    }

    function tokenExpirado(tokenData) {
        if (!tokenData || !tokenData.exp) return true;
        return ahora() > tokenData.exp;
    }

    function crearTokenPayload(usuario) {
        return {
            sub: usuario.usuario,
            nombre: usuario.nombre,
            rol: usuario.rol,
            iat: ahora(),
            exp: ahora() + SESSION_DURATION_MS
        };
    }

    function parseJWT(token) {
        try {
            const base64Url = token.split('.')[1];
            const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
            const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
            return JSON.parse(jsonPayload);
        } catch (e) {
            return null;
        }
    }

    // ---------- STORAGE (sessionStorage) ----------
    function guardarSesion(token, usuario) {
        const payload = crearTokenPayload(usuario);
        const tokenCompleto = btoa(JSON.stringify({ header: { typ: 'JWT', alg: 'HS256' } })) + '.' +
                              btoa(JSON.stringify(payload)) + '.' +
                              'signature'; // firma simple; backend valida el token real

        sessionStorage.setItem(TOKEN_KEY, tokenCompleto);
        sessionStorage.setItem(USER_KEY, JSON.stringify({
            nombre: usuario.nombre,
            rol: usuario.rol,
            usuario: usuario.usuario
        }));
        usuarioActual = { nombre: usuario.nombre, rol: usuario.rol, usuario: usuario.usuario };
        window.usuarioActual = usuarioActual;
    }

    function cargarSesion() {
        const token = sessionStorage.getItem(TOKEN_KEY);
        const userStr = sessionStorage.getItem(USER_KEY);

        if (!token || !userStr) return null;

        try {
            const payload = parseJWT(token);
            if (!payload || tokenExpirado(payload)) {
                limpiarSesion();
                return null;
            }
            usuarioActual = JSON.parse(userStr);
            window.usuarioActual = usuarioActual;
            return usuarioActual;
        } catch (e) {
            limpiarSesion();
            return null;
        }
    }

    function limpiarSesion() {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(USER_KEY);
        usuarioActual = null;
        window.usuarioActual = null;
    }

    function obtenerUsuarioActual() {
        return usuarioActual;
    }

    function tieneRol(rolRequerido) {
        if (!usuarioActual) return false;
        if (rolRequerido === 'admin') return usuarioActual.rol === 'admin';
        if (rolRequerido === 'autoridad') return usuarioActual.rol === 'autoridad' || usuarioActual.rol === 'admin';
        return false;
    }

    function puede(accion) {
        // Acciones que requieren rol admin
        const soloAdmin = [
            'crearArticulo', 'editarArticulo', 'eliminarArticulo',
            'gestionarDirecciones', 'verConfiguracion', 'verReportesAvanzados'
        ];
        if (soloAdmin.includes(accion)) return tieneRol('admin');
        // Acciones permitidas para ambos roles
        const ambos = [
            'verInventario', 'registrarEntrada', 'registrarSalida', 'registrarRelevamiento',
            'verMovimientos', 'verPedidos', 'crearPedido', 'confirmarPedido', 'entregarPedido',
            'verDashboard', 'verDirecciones'
        ];
        if (ambos.includes(accion)) return usuarioActual !== null;
        return false;
    }

    // ---------- UI: MODAL LOGIN ----------
    function crearModalLogin() {
        // Verificar si ya existe
        if (document.getElementById('modalLogin')) return;

        const modalHTML = `
            <div id="modalLogin" class="modal-overlay modal-login-overlay" role="dialog" aria-modal="true" aria-labelledby="modalLoginTitle" style="display: flex;">
                <div class="modal-login" role="document">
                    <div class="modal-login-header">
                        <div class="modal-login-brand">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>
                            </svg>
                            <span>InventarioPro</span>
                        </div>
                        <p class="modal-login-subtitle">Iniciá sesión para continuar</p>
                    </div>
                    <form id="formLogin" class="modal-login-form" novalidate>
                        <div class="form-group">
                            <label for="loginUsuario">USUARIO</label>
                            <input type="text" id="loginUsuario" name="usuario" autocomplete="username" required placeholder="Tu usuario" aria-describedby="loginUsuarioError">
                            <p class="form-error" id="loginUsuarioError" aria-live="polite"></p>
                        </div>
                        <div class="form-group">
                            <label for="loginPassword">CONTRASEÑA</label>
                            <div class="password-wrapper">
                                <input type="password" id="loginPassword" name="password" autocomplete="current-password" required placeholder="Tu contraseña" aria-describedby="loginPasswordError">
                                <button type="button" class="btn-toggle-password" aria-label="Mostrar/ocultar contraseña" tabindex="-1">
                                    <svg class="icon-eye" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                                    <svg class="icon-eye-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                                </button>
                            </div>
                            <p class="form-error" id="loginPasswordError" aria-live="polite"></p>
                        </div>
                        <p class="form-error form-error-global" id="loginErrorGlobal" aria-live="assertive" style="display:none;"></p>
                        <button type="submit" class="btn-login-submit" id="btnLoginSubmit">
                            <span class="btn-text">Ingresar</span>
                            <span class="btn-loading" style="display:none;">⏳ Verificando...</span>
                        </button>
                    </form>
                    <div class="modal-login-footer">
                        <p class="modal-login-version">InventarioPro V4 · Suministros</p>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHTML);
        bindLoginEvents();
    }

    function bindLoginEvents() {
        const form = document.getElementById('formLogin');
        const inputUsuario = document.getElementById('loginUsuario');
        const inputPassword = document.getElementById('loginPassword');
        const btnToggle = document.querySelector('#formLogin .btn-toggle-password');
        const btnSubmit = document.getElementById('btnLoginSubmit');

        // Toggle password visibility
        if (btnToggle) {
            btnToggle.addEventListener('click', function() {
                const type = inputPassword.type === 'password' ? 'text' : 'password';
                inputPassword.type = type;
                btnToggle.querySelector('.icon-eye').style.display = type === 'password' ? 'block' : 'none';
                btnToggle.querySelector('.icon-eye-off').style.display = type === 'password' ? 'none' : 'block';
            });
        }

        // Submit form
        form.addEventListener('submit', async function(e) {
            e.preventDefault();
            await intentarLogin(inputUsuario.value.trim(), inputPassword.value);
        });

        // Enter en inputs
        [inputUsuario, inputPassword].forEach(input => {
            input.addEventListener('keydown', function(e) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    form.dispatchEvent(new Event('submit'));
                }
            });
        });

        // Limpiar errores al escribir
        inputUsuario.addEventListener('input', () => limpiarError('loginUsuarioError'));
        inputPassword.addEventListener('input', () => limpiarError('loginPasswordError'));
    }

    function limpiarError(id) {
        const el = document.getElementById(id);
        if (el) el.textContent = '';
        const global = document.getElementById('loginErrorGlobal');
        if (global) global.style.display = 'none';
    }

    function mostrarError(id, mensaje) {
        const el = document.getElementById(id);
        if (el) el.textContent = mensaje;
    }

    function mostrarErrorGlobal(mensaje) {
        const el = document.getElementById('loginErrorGlobal');
        if (el) {
            el.textContent = mensaje;
            el.style.display = 'block';
        }
    }

    function setLoading(loading) {
        const btn = document.getElementById('btnLoginSubmit');
        if (!btn) return;
        const texto = btn.querySelector('.btn-text');
        const loadingEl = btn.querySelector('.btn-loading');
        if (loading) {
            btn.disabled = true;
            texto.style.display = 'none';
            loadingEl.style.display = 'inline';
        } else {
            btn.disabled = false;
            texto.style.display = 'inline';
            loadingEl.style.display = 'none';
        }
    }

    async function intentarLogin(usuario, password) {
        if (!usuario || !password) {
            mostrarErrorGlobal('Completá usuario y contraseña');
            return;
        }

        setLoading(true);
        limpiarError('loginUsuarioError');
        limpiarError('loginPasswordError');

        try {
            const resultado = await apiService.post({
                accion: 'login',
                usuario: usuario,
                password: password
            });

            if (!resultado || resultado.exito === false) {
                throw new Error(resultado?.error || 'Credenciales inválidas');
            }

            // Login exitoso
            const userData = resultado.usuario;
            guardarSesion(resultado.token, userData);
            ocultarModalLogin();

            // Resolver promesa si hay una esperando
            if (loginResolve) {
                loginResolve(userData);
                loginResolve = null;
                loginReject = null;
            }

            // Inicializar app (llamar desde script.js)
            if (typeof inicializarApp === 'function') {
                inicializarApp();
            } else if (typeof window.inicializarApp === 'function') {
                window.inicializarApp();
            }

            mostrarToast(`Bienvenid@, ${userData.nombre}`, 'exito');

        } catch (error) {
            console.error('Error login:', error);
            const msg = error.message || 'Error de conexión';
            if (msg.toLowerCase().includes('usuario') || msg.toLowerCase().includes('credencial')) {
                mostrarError('loginUsuarioError', msg);
                mostrarError('loginPasswordError', msg);
            } else {
                mostrarErrorGlobal(msg);
            }
        } finally {
            setLoading(false);
        }
    }

    function mostrarModalLogin() {
        crearModalLogin();
        const modal = document.getElementById('modalLogin');
        if (modal) {
            modal.style.display = 'flex';
            // Focus en usuario después de la animación
            setTimeout(() => {
                const input = document.getElementById('loginUsuario');
                if (input) input.focus();
            }, 300);
        }
        return new Promise((resolve, reject) => {
            loginResolve = resolve;
            loginReject = reject;
        });
    }

    function ocultarModalLogin() {
        const modal = document.getElementById('modalLogin');
        if (modal) {
            modal.style.display = 'none';
            const form = document.getElementById('formLogin');
            if (form) form.reset();
        }
    }

    // ---------- LOGOUT ----------
    function logout() {
        limpiarSesion();
        // Recargar página para resetear estado completo
        window.location.reload();
    }

    function crearBotonLogout() {
        // Agregar botón de logout en el brandbar (settings)
        const brandbarActions = document.querySelector('.brandbar-actions');
        if (!brandbarActions) return;

        // Verificar si ya existe
        if (document.getElementById('btnLogout')) return;

        const logoutBtn = document.createElement('button');
        logoutBtn.id = 'btnLogout';
        logoutBtn.className = 'icon-btn';
        logoutBtn.setAttribute('aria-label', 'Cerrar sesión');
        logoutBtn.title = 'Cerrar sesión';
        logoutBtn.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                <polyline points="16 17 21 12 16 7"/>
                <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
        `;
        logoutBtn.addEventListener('click', function(e) {
            e.preventDefault();
            logout();
        });

        // Insertar antes del settings (último hijo)
        const settingsLink = brandbarActions.querySelector('a[aria-label="Configuración"]');
        if (settingsLink) {
            brandbarActions.insertBefore(logoutBtn, settingsLink);
        } else {
            brandbarActions.appendChild(logoutBtn);
        }
    }

    // ---------- VERIFICACIÓN INICIAL ----------
    async function verificarSesion() {
        const user = cargarSesion();
        if (user) {
            // Sesión válida en sessionStorage
            crearBotonLogout();
            return user;
        }

        // No hay sesión → mostrar modal login (bloqueante)
        await mostrarModalLogin();
        return obtenerUsuarioActual();
    }

    // ---------- API PÚBLICA ----------
    return {
        verificarSesion,
        obtenerUsuarioActual,
        tieneRol,
        puede,
        logout,
        limpiarSesion,
        mostrarModalLogin,
        ocultarModalLogin
    };
})();

// Exponer globalmente para script.js
window.Auth = Auth;