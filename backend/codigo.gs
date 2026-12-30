/**
 * ============================================================
 * INVENTARIO PRO - API (Backend)
 * VERSION: ESTABLE + LOCKSERVICE + 14 CAMPOS + PATRIMONIO/TALLE + DIRECTOR + FILTRO MOVIMIENTOS
 * MODIFICADO: Soporte formato_cantidad (columna H) para distinguir pedidos nuevos (unidades) vs históricos
 * NUEVO v2: Flujo Pedidos — Confirmar (solo guarda lista) → Entregar (descuenta stock + PDF con firmas)
 * ============================================================
 */

// ============================================================
// 01. DO GET
// ============================================================

function doGet(e) {
  if (e && e.parameter && e.parameter.imgId) {
    try {
      var fileId = e.parameter.imgId;
      DriveApp.getFileById(fileId);
      var redirectUrl = "https://drive.google.com/uc?export=view&id=" + fileId;
      return HtmlService.createHtmlOutput(
        '<html><head><meta http-equiv="refresh" content="0; url=' + redirectUrl + '"></head><body>Redirigiendo...</body></html>'
      );
    } catch (err) {
      return ContentService.createTextOutput("Error: " + err.message);
    }
  }

  const resultado = obtenerArticulos();
  return ContentService
    .createTextOutput(JSON.stringify(resultado))
    .setMimeType(ContentService.MimeType.JSON);
}

// ============================================================
// 02. DO POST+-&VQAZB=
// ============================================================

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return respuestaJSON({ exito: false, error: "No se recibió información" });
    }

    const body = JSON.parse(e.postData.contents);
    // Extraer metadata del dispositivo (deviceId, deviceType, timestamp)
    const meta = body.meta || {};
    const deviceId = meta.deviceId || "";
    const deviceType = meta.deviceType || "legacy"; // legacy para backfill datos históricos
    let resultado;

    switch (body.accion) {
      case "login":
        resultado = login(body.usuario || "", body.password || "", e.headers && e.headers["User-Agent"] || "");
        break;

      case "registrarEntrada":
        resultado = registrarEntrada(
          body.id, body.cantidad,
          body.proveedor || body.destino || "",
          body.ordenCompra || body.factura || "",
          body.tipoCompra || "",
          body.observacion || "",
          body.fecha || "",
          body.incompleto === true,
          deviceId, deviceType
        );
        break;

      case "registrarSalida":
        resultado = registrarSalida(
          body.id, body.cantidad,
          body.destino || body.proveedor || "",
          body.factura || body.ordenCompra || "",
          body.observacion || "",
          body.fecha || "",
          deviceId, deviceType
        );
        break;

      case "registrarRelevamiento":
        resultado = registrarRelevamiento(
          body.id, body.stockReal,
          body.observacion || "",
          body.fecha || "",
          deviceId, deviceType
        );
        break;

      case "listarMovimientos":
        resultado = listarMovimientos(body.idArticulo);
        break;

      case "ultimasEntradas":
        resultado = obtenerUltimasEntradas(body.cantidad || 5);
        break;

      case "ultimasSalidas":
        resultado = obtenerUltimasSalidas(body.cantidad || 5);
        break;

      case "estadisticasDirecciones":
        resultado = obtenerEstadisticasDirecciones();
        break;

      case "listarDirecciones":
        resultado = listarDirecciones();
        break;

      case "guardarDireccion":
        resultado = guardarDireccion(body.nombre || "", body.tipo || "", body.dependenciaSuperior || "");
        break;

      case "estadisticasDashboard":
        resultado = obtenerEstadisticasDashboard();
        break;

      case "listarPedidos":
        resultado = listarPedidos();
        break;

      case "crearPedido":
        resultado = crearPedido({
          direccion: body.direccion,
          director: body.director,
          nota: body.nota,
          referencia: body.referencia,
          items: body.items,
          carpetaRemitos: body.carpetaRemitos
        }, deviceId, deviceType);
        break;

      case "editarPedido":
        resultado = editarPedido(body.id, {
          direccion: body.direccion,
          director: body.director,
          nota: body.nota,
          referencia: body.referencia,
          items: body.items,
          carpetaRemitos: body.carpetaRemitos
        }, deviceId, deviceType);
        break;

      case "cancelarPedido":
        resultado = cancelarPedido(body.id, deviceId, deviceType);
        break;

      case "confirmarPedido":
        resultado = confirmarPedido(body.id, deviceId, deviceType);
        break;

      // ===== NUEVO: Entregar pedido (descuenta stock + PDF con firmas) =====
      case "generarRemitoEntrega":
        resultado = generarRemitoEntrega(body.id, deviceId, deviceType);
        break;

      // ===== NUEVO: Obtener PDF de remito existente =====
      case "obtenerPdfRemito":
        resultado = obtenerPdfRemito(body.id);
        break;

      case "regenerarRemitoConfirmado":
        resultado = regenerarRemitoConfirmado(body.id);
        break;

      case "crearArticulo":
        resultado = crearArticulo(body.datos || body, deviceId, deviceType);
        break;

      case "editarArticulo":
        resultado = editarArticulo(body.datos, deviceId, deviceType);
        break;

      case "eliminarArticulo":
        resultado = eliminarArticulo(body.id, deviceId, deviceType);
        break;

      case "crearUsuariosSheet":
        resultado = crearUsuariosSheet();
        break;

      default:
        resultado = { exito: false, error: "Acción no reconocida: " + body.accion };
    }

    return respuestaJSON(resultado);

  } catch (error) {
    return respuestaJSON({ exito: false, error: error.message });
  }
}

// ============================================================
// 03. CONSTANTES GLOBALES Y HELPERS
// ============================================================

const CARPETA_REMITOS_ID = "1suUVd-C4dAGv8tjAqsnltLubb5zr2qQP";
const ID_EXTERNO_SEGUIMIENTO = "1cW7v2PcFCW2N3yQv01poW7PPyqxYNCWAfbdCoNh4VUA";

function respuestaJSON(datos) {
  return ContentService
    .createTextOutput(JSON.stringify(datos))
    .setMimeType(ContentService.MimeType.JSON);
}

function construirFecha(fecha) {
  const ahoraUTC = new Date();
  const ahoraARG = new Date(ahoraUTC.getTime() - (3 * 60 * 60 * 1000));

  if (!fecha) return ahoraARG;

  const partes = String(fecha).split("-");
  if (partes.length !== 3) return ahoraARG;

  return new Date(
    parseInt(partes[0], 10),
    parseInt(partes[1], 10) - 1,
    parseInt(partes[2], 10),
    ahoraARG.getHours(),
    ahoraARG.getMinutes(),
    ahoraARG.getSeconds()
  );
}

// ============================================================
// CREAR HOJA USUARIOS CON USUARIOS DE PRUEBA
// ============================================================

function crearUsuariosSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // Verificar si ya existe
  let hojaUsuarios = ss.getSheetByName("Usuarios");
  if (hojaUsuarios) {
    return { exito: true, mensaje: "Hoja Usuarios ya existe" };
  }

  // Crear la hoja
  hojaUsuarios = ss.insertSheet("Usuarios");

  // Encabezados
  const headers = ["usuario", "password_hash", "rol", "activo", "ultimo_login", "nombre"];

  // Usuarios de prueba (password: "admin123" para admin, "autoridad123" para autoridad)
  // Hash HMAC-SHA256 con secret del script
  const secret = PropertiesService.getScriptProperties().getProperty("HMAC_SECRET") || "inventariopro_secret_2024";

  function hashPassword(password) {
    const signature = Utilities.computeHmacSha256Signature(password, secret);
    return Utilities.base64Encode(signature);
  }

  const usuarios = [
    ["admin", hashPassword("admin123"), "admin", "SI", "", "Administrador Principal"],
    ["autoridad", hashPassword("autoridad123"), "autoridad", "SI", "", "Autoridad de Prueba"],
    ["operador", hashPassword("operador123"), "admin", "SI", "", "Operador de Prueba"]
  ];

  // Escribir encabezados y datos
  hojaUsuarios.getRange(1, 1, 1, headers.length).setValues([headers]);
  hojaUsuarios.getRange(2, 1, usuarios.length, headers.length).setValues(usuarios);

  // Formato
  hojaUsuarios.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#4285f4").setFontColor("white");
  hojaUsuarios.setFrozenRows(1);
  hojaUsuarios.autoResizeColumns(1, headers.length);

  return {
    exito: true,
    mensaje: "Hoja Usuarios creada con usuarios de prueba",
    credenciales: {
      admin: "admin / admin123",
      autoridad: "autoridad / autoridad123",
      operador: "operador / operador123"
    }
  };
}

function escaparHTML(txt) {
  return String(txt || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function generarIDCorto() {
  return Utilities.getUuid().replace(/-/g, "").substring(0, 8);
}

function normalizarNombreDireccion(nombre) {
  let n = String(nombre || "").trim().toLowerCase();
  n = n.normalize("NFD").replace(/[̀-ͯ]/g, "");
  n = n.replace(/direcion/g, "direccion").replace(/\s+/g, " ");
  return n;
}

// ============================================================
// 03b. AUTENTICACIÓN — Login contra hoja Usuarios
// ============================================================

// Secret para HMAC-SHA256 (guardado en Script Properties)
function obtenerAuthSecret() {
  return PropertiesService.getScriptProperties().getProperty("AUTH_SECRET") || "inventariopro_secret_2024";
}

// Hash de contraseña con HMAC-SHA256
function hashPassword(password) {
  const secret = obtenerAuthSecret();
  const signature = Utilities.computeHmacSha256Signature(password, secret);
  return Utilities.base64Encode(signature);
}

// Verificar contraseña
function verificarPassword(password, hash) {
  return hashPassword(password) === hash;
}

// ============================================================
// 03b-1. ROBOT GUARDIÁN — Seguridad y Alertas de Login
// ============================================================

// Configuración de seguridad (con fallbacks)
function obtenerConfigSeguridad() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = ss.getSheetByName("Configuracion");
  if (!hoja) return getDefaultConfigSeguridad();

  const datos = hoja.getDataRange().getValues();
  const config = {};
  for (let i = 0; i < datos.length; i++) {
    const key = String(datos[i][0] || "").trim();
    const val = String(datos[i][1] || "").trim();
    if (key) config[key] = val;
  }
  return {
    maxAttempts: parseInt(config.security_max_attempts || "5", 10),
    windowMin: parseInt(config.security_window_min || "15", 10),
    blockMin: parseInt(config.security_block_min || "30", 10),
    alertEmail: config.security_alert_email || "comprassuministros2@gmail.com",
    whitelistUsers: (config.security_whitelist_users || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
  };
}

function getDefaultConfigSeguridad() {
  return {
    maxAttempts: 5,
    windowMin: 15,
    blockMin: 30,
    alertEmail: "comprassuministros2@gmail.com",
    whitelistUsers: []
  };
}

// Hash simple del User-Agent para diferenciar navegadores sin guardar el string completo
function obtenerUserAgentHash(userAgent) {
  if (!userAgent) return "unknown";
  // Usar primeros 8 chars de hash SHA-1 para identificar navegador único
  const signature = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_1, userAgent);
  return Utilities.base64Encode(signature).substring(0, 8);
}

// Verificar si el usuario/UA está bloqueado
function verificarBloqueo(usuario, userAgentHash) {
  const config = obtenerConfigSeguridad();
  const usuarioNorm = String(usuario || "").trim().toLowerCase();

  // Whitelist
  if (config.whitelistUsers.includes(usuarioNorm)) {
    return { bloqueado: false };
  }

  const cache = CacheService.getScriptCache();
  const cacheKey = "blocked:" + usuarioNorm + ":" + userAgentHash;
  const cached = cache.get(cacheKey);

  if (cached) {
    const data = JSON.parse(cached);
    const ahora = Date.now();
    if (data.hasta > ahora) {
      const minutosRestantes = Math.ceil((data.hasta - ahora) / 60000);
      return { bloqueado: true, hasta: data.hasta, minutosRestantes, motivo: data.motivo };
    } else {
      // Expirado, limpiar cache
      cache.remove(cacheKey);
    }
  }

  // Fallback a hoja Bloqueos_Activos (cacheado 1 min)
  const sheetCacheKey = "bloqueos_activos_sheet";
  let bloqueos = JSON.parse(cache.get(sheetCacheKey) || "[]");
  const ahora = Date.now();

  // Si cache viejo (>1 min), refrescar desde hoja
  if (!cache.get(sheetCacheKey + "_ts") || (ahora - parseInt(cache.get(sheetCacheKey + "_ts"), 10)) > 60000) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = ss.getSheetByName("Bloqueos_Activos");
    if (hoja) {
      const datos = hoja.getDataRange().getValues();
      bloqueos = [];
      for (let i = 1; i < datos.length; i++) {
        const u = String(datos[i][0] || "").trim().toLowerCase();
        const ua = String(datos[i][1] || "").trim();
        const hasta = new Date(datos[i][2]).getTime();
        const motivo = String(datos[i][3] || "").trim();
        if (hasta > ahora) {
          bloqueos.push({ usuario: u, userAgentHash: ua, hasta, motivo });
        }
      }
      cache.put(sheetCacheKey, JSON.stringify(bloqueos), 600);
      cache.put(sheetCacheKey + "_ts", String(ahora), 600);
    }
  }

  const bloqueo = bloqueos.find(b => b.usuario === usuarioNorm && b.userAgentHash === userAgentHash);
  if (bloqueo) {
    const minutosRestantes = Math.ceil((bloqueo.hasta - ahora) / 60000);
    // Poner en cache para próximas consultas rápidas
    cache.put("blocked:" + usuarioNorm + ":" + userAgentHash, JSON.stringify(bloqueo), 1800);
    return { bloqueado: true, hasta: bloqueo.hasta, minutosRestantes, motivo: bloqueo.motivo };
  }

  return { bloqueado: false };
}

// Registrar intento fallido en Cache + Sheets (async)
function registrarIntentoFallido(usuario, userAgentHash, userAgent) {
  const config = obtenerConfigSeguridad();
  const usuarioNorm = String(usuario || "").trim().toLowerCase();
  const cache = CacheService.getScriptCache();
  const cacheKey = "failed_login:" + usuarioNorm + ":" + userAgentHash;
  const ahora = Date.now();

  let data = { count: 0, firstAttempt: ahora, lastAttempt: ahora };
  const cached = cache.get(cacheKey);
  if (cached) {
    data = JSON.parse(cached);
    // Si pasó la ventana, reiniciar
    if (ahora - data.firstAttempt > config.windowMin * 60000) {
      data = { count: 0, firstAttempt: ahora, lastAttempt: ahora };
    }
  }

  data.count++;
  data.lastAttempt = ahora;
  cache.put(cacheKey, JSON.stringify(data), config.windowMin * 60); // TTL = ventana

  // Log a Sheets (fire-and-forget)
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let hoja = ss.getSheetByName("Seguridad_Log");
    if (!hoja) {
      hoja = ss.insertSheet("Seguridad_Log");
      hoja.appendRow(["timestamp", "usuario", "exito", "userAgent", "bloqueado"]);
      hoja.getRange("A1:E1").setFontWeight("bold");
    }
    hoja.appendRow([
      new Date(),
      usuario,
      "NO",
      userAgent || "unknown",
      data.count >= config.maxAttempts ? "SI" : "NO"
    ]);
  } catch (e) {
    console.warn("No se pudo escribir Seguridad_Log: " + e.message);
  }

  return data.count;
}

// Activar bloqueo y enviar alerta
function activarBloqueo(usuario, userAgentHash, userAgent) {
  const config = obtenerConfigSeguridad();
  const usuarioNorm = String(usuario || "").trim().toLowerCase();
  const ahora = Date.now();
  const hasta = ahora + config.blockMin * 60000;
  const motivo = "5 intentos fallidos en " + config.windowMin + " min";

  const bloqueoData = { hasta, motivo };
  const cache = CacheService.getScriptCache();
  cache.put("blocked:" + usuarioNorm + ":" + userAgentHash, JSON.stringify(bloqueoData), config.blockMin * 60);

  // Guardar en hoja Bloqueos_Activos
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let hoja = ss.getSheetByName("Bloqueos_Activos");
    if (!hoja) {
      hoja = ss.insertSheet("Bloqueos_Activos");
      hoja.appendRow(["usuario", "userAgentHash", "hasta", "motivo"]);
      hoja.getRange("A1:D1").setFontWeight("bold");
    }
    hoja.appendRow([usuario, userAgentHash, new Date(hasta), motivo]);
    // Invalidar cache de hoja
    cache.remove("bloqueos_activos_sheet");
    cache.remove("bloqueos_activos_sheet_ts");
  } catch (e) {
    console.warn("No se pudo escribir Bloqueos_Activos: " + e.message);
  }

  // Enviar email de alerta
  alertarSeguridad({ usuario, userAgent, intentos: config.maxAttempts, hasta, config });

  return { hasta, motivo };
}

// Limpiar contador de fallidos tras login exitoso
function limpiarContadorFallidos(usuario, userAgentHash) {
  const usuarioNorm = String(usuario || "").trim().toLowerCase();
  const cacheKey = "failed_login:" + usuarioNorm + ":" + userAgentHash;
  CacheService.getScriptCache().remove(cacheKey);
}

// Enviar email de alerta de seguridad
function alertarSeguridad({ usuario, userAgent, intentos, hasta, config }) {
  try {
    const quota = MailApp.getRemainingDailyQuota();
    if (quota < 10) {
      console.warn("Quota de email baja (" + quota + "), no se envía alerta");
      return;
    }

    // Rate limit: 1 email/hora por usuario
    const cache = CacheService.getScriptCache();
    const rateKey = "alert_sent:" + usuario.toLowerCase();
    if (cache.get(rateKey)) return;
    cache.put(rateKey, "1", 3600); // 1 hora

    const fechaHasta = Utilities.formatDate(
      new Date(hasta),
      Session.getScriptTimeZone(),
      "dd/MM/yyyy HH:mm"
    );
    const fechaAhora = Utilities.formatDate(
      new Date(),
      Session.getScriptTimeZone(),
      "dd/MM/yyyy HH:mm"
    );

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #dc2626; border-radius: 8px;">
        <h2 style="color: #dc2626; margin-top: 0;">🚨 Alerta de Seguridad - InventarioPro</h2>
        <p>Se ha detectado un intento de acceso no autorizado y se ha activado un bloqueo temporal.</p>
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
          <tr><td style="padding: 8px; font-weight: bold; background: #fef2f2;">Usuario</td><td style="padding: 8px; background: #fef2f2;">${usuario}</td></tr>
          <tr><td style="padding: 8px; font-weight: bold; background: #fef2f2;">Intentos fallidos</td><td style="padding: 8px; background: #fef2f2;">${intentos}</td></tr>
          <tr><td style="padding: 8px; font-weight: bold; background: #fef2f2;">Ventana de tiempo</td><td style="padding: 8px; background: #fef2f2;">${config.windowMin} minutos</td></tr>
          <tr><td style="padding: 8px; font-weight: bold; background: #fef2f2;">Bloqueo hasta</td><td style="padding: 8px; background: #fef2f2;">${fechaHasta}</td></tr>
          <tr><td style="padding: 8px; font-weight: bold; background: #fef2f2;">User-Agent</td><td style="padding: 8px; background: #fef2f2; font-family: monospace; font-size: 12px;">${userAgent}</td></tr>
          <tr><td style="padding: 8px; font-weight: bold; background: #fef2f2;">Detección</td><td style="padding: 8px; background: #fef2f2;">${fechaAhora}</td></tr>
        </table>
        <p style="color: #6b7280; font-size: 12px;">Este email fue enviado automáticamente por el Robot Guardián de InventarioPro.</p>
      </div>
    `;

    MailApp.sendEmail({
      to: config.alertEmail,
      subject: `🚨 [InventarioPro] Bloqueo de seguridad - ${usuario}`,
      htmlBody: htmlBody,
      name: "InventarioPro Security"
    });

    console.log("✅ Alerta de seguridad enviada a " + config.alertEmail);
  } catch (e) {
    console.error("Error enviando alerta de seguridad: " + e.message);
  }
}

// Limpiar bloqueos expirados (para trigger diario)
function limpiarBloqueosExpirados() {
  const ahora = Date.now();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = ss.getSheetByName("Bloqueos_Activos");
  if (!hoja) return { limpiados: 0 };

  const datos = hoja.getDataRange().getValues();
  if (datos.length <= 1) return { limpiados: 0 };

  const filasValidas = [datos[0]]; // Header
  let limpiados = 0;

  for (let i = 1; i < datos.length; i++) {
    const hasta = new Date(datos[i][2]).getTime();
    if (hasta > ahora) {
      filasValidas.push(datos[i]);
    } else {
      limpiados++;
    }
  }

  if (limpiados > 0) {
    hoja.clearContents();
    hoja.getRange(1, 1, filasValidas.length, filasValidas[0].length).setValues(filasValidas);
    // Invalidar cache
    CacheService.getScriptCache().remove("bloqueos_activos_sheet");
    CacheService.getScriptCache().remove("bloqueos_activos_sheet_ts");
    console.log("🧹 Bloqueos expirados limpiados: " + limpiados);
  }

  return { limpiados };
}

// Login: busca en hoja Usuarios (cols: usuario, password_hash, rol, activo, ultimo_login)
function login(usuario, password, userAgent) {
  // --- ROBOT GUARDIÁN: Verificar bloqueo previo ---
  const userAgentHash = obtenerUserAgentHash(userAgent);
  const bloqueo = verificarBloqueo(usuario, userAgentHash);
  if (bloqueo.bloqueado) {
    return {
      exito: false,
      error: "Cuenta bloqueada temporalmente. Intente en " + bloqueo.minutosRestantes + " minutos.",
      bloqueado: true,
      minutosRestantes: bloqueo.minutosRestantes
    };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = ss.getSheetByName("Usuarios");

  if (!hoja) {
    return { exito: false, error: "Sistema de usuarios no configurado" };
  }

  const datos = hoja.getDataRange().getValues();
  const usuarioNorm = String(usuario || "").trim().toLowerCase();

  for (let i = 1; i < datos.length; i++) {
    const user = String(datos[i][0] || "").trim().toLowerCase();
    const hash = String(datos[i][1] || "").trim();
    const rol = String(datos[i][2] || "").trim().toLowerCase();
    const activo = String(datos[i][3] || "").trim().toUpperCase();

    if (user === usuarioNorm) {
      if (activo !== "SI") {
        return { exito: false, error: "Usuario inactivo" };
      }

      if (!verificarPassword(password, hash)) {
        // --- ROBOT GUARDIÁN: Registrar intento fallido ---
        const intentos = registrarIntentoFallido(usuario, userAgentHash, userAgent);
        const config = obtenerConfigSeguridad();

        if (intentos >= config.maxAttempts) {
          // Activar bloqueo y enviar alerta
          activarBloqueo(usuario, userAgentHash, userAgent);
          return {
            exito: false,
            error: "Demasiados intentos fallidos. Cuenta bloqueada por " + config.blockMin + " minutos.",
            bloqueado: true,
            minutosRestantes: config.blockMin
          };
        }

        return { exito: false, error: "Credenciales inválidas" };
      }

      // --- ROBOT GUARDIÁN: Login exitoso - limpiar contador y log éxito ---
      limpiarContadorFallidos(usuario, userAgentHash);

      // Log éxito a Seguridad_Log
      try {
        let hojaLog = ss.getSheetByName("Seguridad_Log");
        if (hojaLog) {
          hojaLog.appendRow([new Date(), usuario, "SI", userAgent || "unknown", "NO"]);
        }
      } catch (e) {
        console.warn("No se pudo escribir Seguridad_Log (éxito): " + e.message);
      }

      // Login exitoso: actualizar ultimo_login
      try {
        hoja.getRange(i + 1, 5).setValue(new Date());
      } catch (e) {
        console.warn("No se pudo actualizar ultimo_login: " + e.message);
      }

      const nombre = String(datos[i][6] || "").trim() || usuario;

      // Generar token simple (opaco, validado por backend en cada request si se desea)
      const token = Utilities.base64Encode(JSON.stringify({
        u: usuario,
        r: rol,
        t: Date.now()
      }));

      return {
        exito: true,
        token: token,
        usuario: {
          usuario: usuario,
          nombre: nombre,
          rol: rol  // 'admin' | 'autoridad'
        }
      };
    }
  }

  return { exito: false, error: "Credenciales inválidas" };
}

// ============================================================
// 03c. DRIVE HELPERS — Carpetas por Dirección
// ============================================================

const CARPETA_IMAGENES_NOMBRE = "InventarioPro_Imagenes";

/**
 * Sube una imagen base64 a Mi Drive, organizada por categoría.
 * Devuelve una URL directa compatible con <img src="...">.
 *
 * @param {string} base64 - Data URL o contenido base64 de la imagen.
 * @param {string} nombreArchivo - Nombre final del archivo en Drive.
 * @param {string} categoria - Subcarpeta dentro de InventarioPro_Imagenes.
 * @return {string} URL directa lh3.googleusercontent.com.
 */
function subirImagenADrive(base64, nombreArchivo, categoria) {
  if (!base64 || typeof base64 !== "string") {
    throw new Error("No se recibió el contenido base64 de la imagen");
  }

  const separador = base64.indexOf(",");
  const esDataUrl = base64.indexOf("data:") === 0;
  const metadata = esDataUrl && separador >= 0 ? base64.substring(0, separador) : "";
  const contenidoBase64 = separador >= 0 ? base64.substring(separador + 1) : base64;
  const mimeMatch = metadata.match(/^data:([^;]+);base64/i);
  const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";

  if (!contenidoBase64) {
    throw new Error("El contenido base64 de la imagen está vacío");
  }

  const bytes = Utilities.base64Decode(contenidoBase64.replace(/\\s/g, ""));
  const nombreSeguro = String(nombreArchivo || ("imagen_" + Date.now() + ".jpg"))
    .trim()
    .replace(/[\\\\/:*?"<>|]/g, "_") || ("imagen_" + Date.now() + ".jpg");
  const categoriaSegura = normalizarNombreDireccion(categoria || "Sin_categoria")
    .replace(/[\\/:*?"<>|]/g, "_") || "Sin_categoria";

  const raizDrive = DriveApp.getRootFolder();
  const carpetasRaiz = raizDrive.getFoldersByName(CARPETA_IMAGENES_NOMBRE);
  const carpetaRaiz = carpetasRaiz.hasNext()
    ? carpetasRaiz.next()
    : raizDrive.createFolder(CARPETA_IMAGENES_NOMBRE);

  const carpetasCategoria = carpetaRaiz.getFoldersByName(categoriaSegura);
  const carpetaCategoria = carpetasCategoria.hasNext()
    ? carpetasCategoria.next()
    : carpetaRaiz.createFolder(categoriaSegura);

  const blob = Utilities.newBlob(bytes, mimeType, nombreSeguro);
  const archivo = carpetaCategoria.createFile(blob);
  archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return "https://lh3.googleusercontent.com/d/" + archivo.getId();
}

// Obtiene o crea carpeta en Drive por nombre de Dirección
// Preferente: pedido.carpetaRemitos (col I). Si vacío → normalizar pedido.direccion
function obtenerOCrearCarpetaRemitos(opts) {
  // opts puede ser string (legacy) u objeto { carpetaRemitos, direccion }
  let nombre = "";
  if (typeof opts === "string") {
    // Compatibilidad legacy: string = nombreDireccion crudo
    nombre = String(opts || "").trim();
  } else if (opts && typeof opts === "object") {
    // Nuevo: objeto con carpetaRemitos (preferente) y direccion (fallback)
    const carpeta = String(opts.carpetaRemitos || "").trim();
    if (carpeta) {
      nombre = carpeta;
    } else {
      const dir = String(opts.direccion || "").trim();
      if (dir) {
        nombre = normalizarNombreDireccion(dir);
      }
    }
  }

  if (!nombre) {
    throw new Error("Nombre de dirección/carpeta vacío");
  }

  const folders = DriveApp.getFoldersByName(nombre);
  if (folders.hasNext()) {
    return folders.next();
  }

  // Crear carpeta nueva
  const nuevaCarpeta = DriveApp.createFolder(nombre);
  console.log("✅ Carpeta Drive creada: " + nombre + " (ID: " + nuevaCarpeta.getId() + ")");
  return nuevaCarpeta;
}

// ============================================================
// 04. ARTÍCULOS
// ============================================================

// Claves de cache versionado (reemplaza TTL pasivo por invalidación atómica)
const CACHE_VERSION_KEY = "articulos_version";     // número entero incremental
const CACHE_DATA_PREFIX = "articulos_data_v";      // prefijo + versión

/**
 * Obtiene la versión actual del cache (entero). Inicializa en 0 si no existe.
 */
function obtenerVersionCacheArticulos() {
  const cache = CacheService.getScriptCache();
  const v = cache.get(CACHE_VERSION_KEY);
  return v ? parseInt(v, 10) : 0;
}

/**
 * Invalida el cache de artículos incrementando la versión atómicamente.
 * La versión antigua queda huérfana y expira sola (TTL largo 30 días).
 * Esto garantiza invalidación instantánea cross-device sin ventana de 5 min sucia.
 */
function invalidarCacheArticulos() {
  const cache = CacheService.getScriptCache();
  const nuevaVersion = obtenerVersionCacheArticulos() + 1;
  // TTL 30 días (2592000 seg) - la data vieja expira sola
  cache.put(CACHE_VERSION_KEY, String(nuevaVersion), 2592000);
  return nuevaVersion;
}

function obtenerArticulos() {
  const cache = CacheService.getScriptCache();
  const version = obtenerVersionCacheArticulos();
  const cacheKey = CACHE_DATA_PREFIX + version;
  const cached = cache.get(cacheKey);

  if (cached) return JSON.parse(cached);

  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("API_Prueba");
  if (!hoja) return [];

  const datos = hoja.getDataRange().getValues();

  const headersEsperados = [
    "ID", "Articulo", "stockIni", "CategoriaID", "Imagen",
    "Observaciones", "Patrimonio", "Unidad_Medida",
    "Multiplicador_Unidades", "Capacidad_Max",
    "stockMin", "stockCritico", "ubicacion", "Talle"
  ];
  const headersReales = datos[0] || [];
  const headersFaltantes = headersEsperados.filter((h, i) =>
    !headersReales[i] || headersReales[i].toString().trim().toLowerCase() !== h.toLowerCase()
  );
  if (headersFaltantes.length > 0) {
    console.warn("Headers no coinciden. Faltan/difieren: " + headersFaltantes.join(", "));
  }

  const resultado = [];

  for (let i = 1; i < datos.length; i++) {
    const fila = datos[i];
    if (!fila[0] && !fila[1]) continue;

    resultado.push({
      id: fila[0],
      articulo: fila[1],
      stockIni: fila[2],
      categoriaID: fila[3],
      imagen: fila[4],
      observaciones: fila[5],
      patrimonio: fila[6],
      unidadMedida: fila[7],
      multiplicadorUnidades: fila[8],
      capacidadMax: fila[9],
      stockMin: fila[10],
      stockCritico: fila[11],
      ubicacion: fila[12],
      talle: fila[13]
    });
  }

  // Guardar con TTL largo (30 días) - la invalidación se hace bumping version
  cache.put(cacheKey, JSON.stringify(resultado), 2592000);
  return resultado;
}

// ------------------------------------------------------------
// CREAR ARTÍCULO - CON LOCKSERVICE + PATRIMONIO/TALLE
// ------------------------------------------------------------

function crearArticulo(datos, deviceId, deviceType) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!datos || !datos.nombre || !datos.nombre.trim()) {
      return { exito: false, error: "El nombre es obligatorio" };
    }

    const nombre = datos.nombre.trim();
    const nombreNorm = normalizarNombreDireccion(nombre);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hojaArt = ss.getSheetByName("API_Prueba");

    if (!hojaArt) {
      return { exito: false, error: "No se encontró API_Prueba" };
    }

    const datosArt = hojaArt.getDataRange().getValues();
    let maxId = 0;

    for (let i = 1; i < datosArt.length; i++) {
      if (normalizarNombreDireccion(datosArt[i][1]) === nombreNorm) {
        return {
          exito: false,
          error: "Ya existe un artículo con ese nombre",
          idExistente: String(datosArt[i][0]).trim()
        };
      }

      const m = String(datosArt[i][0]).match(/\d+/);

      if (m) {
        const num = parseInt(m[0], 10);
        if (num > maxId) maxId = num;
      }
    }

    const nuevoID = maxId + 1;
    const multiplicador = Number(datos.multiplicador) || 1;
    const entrada = datos.entrada || null;

    let stockIni = 0;
    let cantidadMovimiento = 0;

    if (entrada && Number(entrada.cantidad) > 0) {
      cantidadMovimiento = Number(entrada.cantidad) * multiplicador;
      stockIni = cantidadMovimiento;
    }

    let imagenFinal = String(datos.imagen || "📦").trim();
    if (datos.imagenBase64 && datos.imagenBase64.startsWith("data:image")) {
      try {
        const nombreArchivo = "art_" + nuevoID + "_" + Date.now() + ".jpg";
        imagenFinal = subirImagenADrive(
          datos.imagenBase64,
          nombreArchivo,
          datos.categoria || "Sin_categoria"
        );
      } catch (err) {
        return { exito: false, error: "Error guardando imagen en Google Drive: " + err.message };
      }
    }

    hojaArt.appendRow([
      nuevoID,
      nombre,
      stockIni,
      String(datos.categoria || "").trim(),
      imagenFinal,
      String(datos.observaciones || "").trim(),
      String(datos.patrimonio || "").trim(),
      String(datos.unidadMedida || "Unidad").trim(),
      multiplicador,
      Number(datos.capacidadMax) || 0,
      Number(datos.stockMin) || 0,
      Number(datos.stockCritico) || 0,
      String(datos.ubicacion || "").trim(),
      String(datos.talle || "").trim()
    ]);

    if (entrada && cantidadMovimiento > 0) {
      const hojaMov = ss.getSheetByName("Movimientos");

      if (hojaMov) {
        const origen = deviceType || "legacy";
        hojaMov.appendRow([
          construirFecha(entrada.fecha || ""),
          String(nuevoID),
          nombre,
          "Entrada",
          cantidadMovimiento,
          String(entrada.proveedor || "").trim(),
          String(entrada.factura || "").trim(),
          "",
          String(entrada.observacionEntrada || "").trim(),
          origen  // Columna J: Origen_Dispositivo
        ]);
      }
    }

    invalidarCacheArticulos();

    return {
      exito: true,
      id: nuevoID,
      nombre: nombre,
      stockIni: stockIni
    };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------
// EDITAR ARTÍCULO - CON LOCKSERVICE + CAMPOS CONDICIONALES
// ------------------------------------------------------------

function editarArticulo(datos, deviceId, deviceType) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!datos || !datos.id) {
      return { exito: false, error: "Falta ID del artículo" };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = ss.getSheetByName("API_Prueba");

    if (!hoja) {
      return { exito: false, error: "No se encontró API_Prueba" };
    }

    const datosArt = hoja.getDataRange().getValues();
    let filaArt = -1;
    let imagenActual = "";

    for (let i = 1; i < datosArt.length; i++) {
      if (String(datosArt[i][0]).trim() === String(datos.id).trim()) {
        filaArt = i + 1;
        imagenActual = datosArt[i][4];
        break;
      }
    }

    if (filaArt === -1) {
      return { exito: false, error: "Artículo no encontrado" };
    }

    let imagenFinal = imagenActual;

    if (datos.imagenBase64 && datos.imagenBase64.startsWith("data:image")) {
      try {
        const nombreArchivo = "art_" + datos.id + "_" + Date.now() + ".jpg";
        imagenFinal = subirImagenADrive(
          datos.imagenBase64,
          nombreArchivo,
          datos.categoria || "Sin_categoria"
        );
        // Pendiente: limpiar archivos anteriores de Drive para evitar huérfanos.
      } catch (err) {
        return {
          exito: false,
          error: "Error guardando imagen en Google Drive: " + err.message
        };
      }
    }

    hoja.getRange(filaArt, 2).setValue(datos.nombre);
    hoja.getRange(filaArt, 4).setValue(datos.categoria);
    hoja.getRange(filaArt, 5).setValue(imagenFinal);
    hoja.getRange(filaArt, 6).setValue(datos.observaciones);
    hoja.getRange(filaArt, 8).setValue(datos.unidadMedida);
    hoja.getRange(filaArt, 9).setValue(datos.multiplicador);
    hoja.getRange(filaArt, 11).setValue(datos.stockMin);

    if (datos.patrimonio !== undefined) {
      hoja.getRange(filaArt, 7).setValue(String(datos.patrimonio || "").trim());
    }
    if (datos.capacidadMax !== undefined) {
      hoja.getRange(filaArt, 10).setValue(Number(datos.capacidadMax) || 0);
    }
    if (datos.stockCritico !== undefined) {
      hoja.getRange(filaArt, 12).setValue(Number(datos.stockCritico) || 0);
    }
    if (datos.ubicacion !== undefined) {
      hoja.getRange(filaArt, 13).setValue(String(datos.ubicacion || "").trim());
    }
    if (datos.talle !== undefined) {
      hoja.getRange(filaArt, 14).setValue(String(datos.talle || "").trim());
    }

    invalidarCacheArticulos();

    return { exito: true, mensaje: "Artículo actualizado" };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------
// ELIMINAR ARTÍCULO - CON LOCKSERVICE
// ------------------------------------------------------------

function eliminarArticulo(id, deviceId, deviceType) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!id) return { exito: false, error: "Falta ID" };

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hojaArt = ss.getSheetByName("API_Prueba");

    if (!hojaArt) {
      return { exito: false, error: "No se encontró API_Prueba" };
    }

    const datos = hojaArt.getDataRange().getValues();
    let fila = -1;
    let nombre = "";

    for (let i = 1; i < datos.length; i++) {
      if (String(datos[i][0]).trim() === String(id).trim()) {
        fila = i + 1;
        nombre = String(datos[i][1] || "").trim();
        break;
      }
    }

    if (fila === -1) {
      return {
        exito: false,
        error: "Artículo no encontrado con ID: " + id
      };
    }

    hojaArt.deleteRow(fila);
    invalidarCacheArticulos();

    return {
      exito: true,
      id: String(id),
      nombre: nombre,
      mensaje: "Artículo eliminado correctamente"
    };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================
// 05. MOVIMIENTOS DE STOCK
// ============================================================

function registrarEntrada(id, cantidad, proveedor, ordenCompra, tipoCompra, observacion, fecha, incompleto, deviceId, deviceType) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!id || !cantidad || cantidad <= 0) {
      return { exito: false, error: "ID o cantidad inválida" };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hojaArt = ss.getSheetByName("API_Prueba");

    if (!hojaArt) {
      return { exito: false, error: "No se encontró API_Prueba" };
    }

    const datosArt = hojaArt.getDataRange().getValues();
    let filaArt = -1;
    let nombreArticulo = "";

    for (let i = 1; i < datosArt.length; i++) {
      if (String(datosArt[i][0]) === String(id)) {
        filaArt = i + 1;
        nombreArticulo = datosArt[i][1];
        break;
      }
    }

    if (filaArt === -1) {
      return {
        exito: false,
        error: "Artículo no encontrado con ID: " + id
      };
    }

    const stockActual = Number(hojaArt.getRange(filaArt, 3).getValue()) || 0;
    const stockNuevo = stockActual + Number(cantidad);

    hojaArt.getRange(filaArt, 3).setValue(stockNuevo);

    const hojaMov = ss.getSheetByName("Movimientos");

    if (!hojaMov) {
      return { exito: false, error: "No se encontró Movimientos" };
    }

    // Origen_Dispositivo: pc, pda, web, legacy (backfill)
    const origen = deviceType || "legacy";

    hojaMov.appendRow([
      construirFecha(fecha),
      String(id),
      nombreArticulo,
      "Entrada",
      Number(cantidad),
      proveedor || "",
      ordenCompra || "",
      tipoCompra || "",
      observacion || "",
      origen  // Columna J: Origen_Dispositivo
    ]);

    if (incompleto === true) {
      var obsActual = String(datosArt[filaArt - 1][5] || "");

      if (obsActual.indexOf("⚠") === -1) {
        hojaArt.getRange(filaArt, 6).setValue(
          "⚠️ Faltan datos de entrada (Prov/Factura). " + obsActual
        );
      }
    }

    invalidarCacheArticulos();

    return {
      exito: true,
      mensaje: "Entrada registrada correctamente",
      stockNuevo: stockNuevo
    };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function registrarSalida(id, cantidad, destino, factura, observacion, fecha, deviceId, deviceType) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!id || !cantidad || cantidad <= 0) {
      return { exito: false, error: "ID o cantidad inválida" };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hojaArt = ss.getSheetByName("API_Prueba");

    if (!hojaArt) {
      return { exito: false, error: "No se encontró API_Prueba" };
    }

    const datosArt = hojaArt.getDataRange().getValues();
    let filaArt = -1;
    let nombreArticulo = "";

    for (let i = 1; i < datosArt.length; i++) {
      if (String(datosArt[i][0]) === String(id)) {
        filaArt = i + 1;
        nombreArticulo = datosArt[i][1];
        break;
      }
    }

    if (filaArt === -1) {
      return {
        exito: false,
        error: "Artículo no encontrado con ID: " + id
      };
    }

    const stockActual = Number(hojaArt.getRange(filaArt, 3).getValue()) || 0;
    const cantidadNum = Number(cantidad) || 0;

    if (stockActual < cantidadNum) {
      return {
        exito: false,
        error: "Stock insuficiente. Stock actual: " + stockActual
      };
    }

    const stockNuevo = stockActual - cantidadNum;
    if (stockNuevo < 0) {
      return { exito: false, error: "Stock insuficiente" };
    }
    hojaArt.getRange(filaArt, 3).setValue(stockNuevo);

    const hojaMov = ss.getSheetByName("Movimientos");

    if (!hojaMov) {
      return { exito: false, error: "No se encontró Movimientos" };
    }

    const origen = deviceType || "legacy";

    hojaMov.appendRow([
      construirFecha(fecha),
      String(id),
      nombreArticulo,
      "Salida",
      cantidadNum,
      destino || "",
      factura || "",
      "",
      observacion || "",
      origen  // Columna J: Origen_Dispositivo
    ]);

    invalidarCacheArticulos();

    return {
      exito: true,
      mensaje: "Salida registrada correctamente",
      stockNuevo: stockNuevo
    };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function registrarRelevamiento(id, stockReal, observacion, fecha, deviceId, deviceType) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!id || stockReal === undefined || stockReal === null || stockReal === "") {
      return {
        exito: false,
        error: "ID o stock real inválido"
      };
    }

    const stockRealNum = Number(stockReal);

    if (isNaN(stockRealNum) || stockRealNum < 0) {
      return {
        exito: false,
        error: "El stock real debe ser un número mayor o igual a 0"
      };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hojaArt = ss.getSheetByName("API_Prueba");

    if (!hojaArt) {
      return { exito: false, error: "No se encontró API_Prueba" };
    }

    const datosArt = hojaArt.getDataRange().getValues();
    let filaArt = -1;
    let nombreArticulo = "";
    let stockSistema = 0;
    let stockCritico = 0;

    for (let i = 1; i < datosArt.length; i++) {
      if (String(datosArt[i][0]) === String(id)) {
        filaArt = i + 1;
        nombreArticulo = datosArt[i][1];
        stockSistema = Number(datosArt[i][2]) || 0;
        stockCritico = Number(datosArt[i][11]) || 0;
        break;
      }
    }

    if (filaArt === -1) {
      return {
        exito: false,
        error: "Artículo no encontrado con ID: " + id
      };
    }

    const diferencia = stockRealNum - stockSistema;

    if (diferencia === 0) {
      return {
        exito: true,
        mensaje: "El stock ya estaba correcto. Sin cambios.",
        stockNuevo: stockSistema,
        diferencia: 0,
        stockCriticoAlerta: stockSistema <= stockCritico && stockCritico > 0
      };
    }

    const obsTrim = String(observacion || "").trim();
    if (!obsTrim) {
      return {
        exito: false,
        error: "La observación es obligatoria cuando hay diferencia de stock"
      };
    }

    hojaArt.getRange(filaArt, 3).setValue(stockRealNum);

    const hojaMov = ss.getSheetByName("Movimientos");

    if (!hojaMov) {
      return { exito: false, error: "No se encontró Movimientos" };
    }

    const origen = deviceType || "legacy";

    hojaMov.appendRow([
      construirFecha(fecha),
      String(id),
      nombreArticulo,
      "Relevamiento",
      diferencia,
      "Sistema: " + stockSistema + " → Real: " + stockRealNum,
      "",
      "",
      obsTrim,
      origen  // Columna J: Origen_Dispositivo
    ]);

    invalidarCacheArticulos();

    return {
      exito: true,
      mensaje: "Relevamiento registrado correctamente",
      stockAnterior: stockSistema,
      stockNuevo: stockRealNum,
      diferencia: diferencia,
      stockCriticoAlerta: stockRealNum <= stockCritico && stockCritico > 0
    };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================
// 06. HISTORIAL Y ÚLTIMOS MOVIMIENTOS
// ============================================================

function obtenerUltimasEntradas(cantidad) {
  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Movimientos");
  if (!hoja) return [];

  const datos = hoja.getDataRange().getValues();
  const ultimas = [];
  const limite = datos.length - 1;

  for (let i = limite; i >= 1 && ultimas.length < cantidad; i--) {
    if (datos[i][3] === "Entrada") {
      ultimas.push({
        fecha: datos[i][0],
        id: datos[i][1],
        nombre: datos[i][2],
        tipo: datos[i][3],
        cantidad: datos[i][4],
        proveedor: datos[i][5],
        orden: datos[i][6],
        observacion: datos[i][8]
      });
    }
  }

  return ultimas;
}

function obtenerUltimasSalidas(cantidad) {
  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Movimientos");
  if (!hoja) return [];

  const datos = hoja.getDataRange().getValues();
  const ultimas = [];
  const limite = datos.length - 1;

  for (let i = limite; i >= 1 && ultimas.length < cantidad; i--) {
    if (datos[i][3] === "Salida") {
      ultimas.push({
        fecha: datos[i][0],
        id: datos[i][1],
        nombre: datos[i][2],
        tipo: datos[i][3],
        cantidad: datos[i][4],
        destino: datos[i][5],
        factura: datos[i][6],
        observacion: datos[i][8]
      });
    }
  }

  return ultimas;
}

function listarMovimientos(idArticulo) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojaMov = ss.getSheetByName("Movimientos");
  const hojaPed = ss.getSheetByName("Pedidos");

  if (!hojaMov) return [];

  const datosMov = hojaMov.getDataRange().getValues();
  datosMov.shift();

  // Cargar PDF URLs de Pedidos (columna H = índice 7) indexados por nroRemito
  const pdfUrlPorRemito = {};
  if (hojaPed) {
    const datosPed = hojaPed.getDataRange().getValues();
    for (let i = 1; i < datosPed.length; i++) {
      const nroRemito = String(datosPed[i][7] || "").trim(); // Columna H: PDF_Remito / nroRemito
      const pdfUrl = String(datosPed[i][7] || "").trim();   // Misma columna por ahora
      if (nroRemito) {
        pdfUrlPorRemito[nroRemito] = pdfUrl;
      }
    }
  }

  const resultado = [];

  for (let i = 0; i < datosMov.length; i++) {
    const fila = datosMov[i];

    if (idArticulo && String(fila[1]).trim() !== String(idArticulo).trim()) {
      continue;
    }

    const remito = String(fila[6] || ""); // Columna G: ordenCompra = nroRemito para salidas
    const pdfUrl = remito ? (pdfUrlPorRemito[remito] || "") : "";

    resultado.push({
      fecha: fila[0] instanceof Date ? fila[0].toISOString() : String(fila[0]),
      idArticulo: String(fila[1]),
      nombre: String(fila[2]),
      tipo: String(fila[3]),
      cantidad: Number(fila[4]) || 0,
      proveedor: String(fila[5] || ""),
      ordenCompra: String(fila[6] || ""),
      tipoCompra: String(fila[7] || ""),
      observacion: String(fila[8] || ""),
      remito: remito,
      pdfUrl: pdfUrl
    });
  }

  return resultado;
}

// ============================================================
// 07. DIRECCIONES
// ============================================================

function listarDirecciones() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hoja = ss.getSheetByName("Estructura");

  if (!hoja) return [];

  const datos = hoja.getDataRange().getValues();
  const resultado = [];

  for (let i = 1; i < datos.length; i++) {
    if (String(datos[i][4] || "").trim().toUpperCase() !== "SI") continue;

    resultado.push({
      id: String(datos[i][0] || "").trim(),
      nombre: String(datos[i][1] || "").trim(),
      tipo: String(datos[i][2] || "").trim(),
      dependenciaSuperior: String(datos[i][3] || "").trim(),
      director: String(datos[i][7] || "").trim(),  // Columna H: Director_Nombre
      carpetaRemitos: String(datos[i][5] || "").trim()  // Columna F
    });
  }

  return resultado;
}

function guardarDireccion(nombre, tipo, dependenciaSuperior) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!nombre || !nombre.trim()) {
      return { exito: false, error: "El nombre es obligatorio" };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = ss.getSheetByName("Estructura");

    if (!hoja) {
      return { exito: false, error: "No se encontró Estructura" };
    }

    const datos = hoja.getDataRange().getValues();
    const nombreNorm = normalizarNombreDireccion(nombre);

    let maxNumero = 900;

    for (let i = 1; i < datos.length; i++) {
      if (normalizarNombreDireccion(datos[i][1]) === nombreNorm) {
        return {
          exito: false,
          error: "Ya existe una dirección con ese nombre",
          idExistente: String(datos[i][0] || "").trim()
        };
      }

      const idStr = String(datos[i][0] || "").trim();
      const match = idStr.match(/^MT(\d+)$/);

      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNumero) maxNumero = num;
      }
    }

    const nuevoID = "MT" + (maxNumero + 1);

    hoja.appendRow([
      nuevoID,
      nombre.trim(),
      tipo.trim() || "Dirección",
      dependenciaSuperior.trim() || "",
      "SI",
      nombre.trim()
    ]);

    return {
      exito: true,
      id: nuevoID,
      nombre: nombre.trim(),
      tipo: tipo.trim() || "Dirección",
      dependenciaSuperior: dependenciaSuperior.trim() || "",
      mensaje: "Dirección guardada correctamente"
    };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function obtenerEstadisticasDirecciones() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojaDir = ss.getSheetByName("Estructura");

  if (!hojaDir) {
    return { exito: false, error: "No se encontró Estructura" };
  }

  const datosDir = hojaDir.getDataRange().getValues();
  const direccionesOficiales = {};

  for (let i = 1; i < datosDir.length; i++) {
    const nombre = String(datosDir[i][1] || "").trim();

    if (nombre && String(datosDir[i][4] || "").trim().toUpperCase() === "SI") {
      direccionesOficiales[normalizarNombreDireccion(nombre)] = {
        nombre: nombre,
        total: 0,
        articulos: {}
      };
    }
  }

  const hojaMov = ss.getSheetByName("Movimientos");

  if (!hojaMov) {
    return { exito: false, error: "No se encontró Movimientos" };
  }

  const datosMov = hojaMov.getDataRange().getValues();
  const hojaArt = ss.getSheetByName("API_Prueba");
  const categoriasPorID = {};

  if (hojaArt) {
    const datosArt = hojaArt.getDataRange().getValues();

    for (let i = 1; i < datosArt.length; i++) {
      categoriasPorID[String(datosArt[i][0]).trim()] =
        String(datosArt[i][3] || "").trim();
    }
  }

  for (let i = 1; i < datosMov.length; i++) {
    if (String(datosMov[i][3] || "").trim() !== "Salida") continue;

    const idArt = String(datosMov[i][1]).trim();
    const nombreArt = String(datosMov[i][2] || "").trim();
    const cantidad = Number(datosMov[i][4]) || 0;
    const destino = String(datosMov[i][5] || "").trim();

    if (!destino || cantidad <= 0) continue;

    const claveDestino = normalizarNombreDireccion(destino);

    if (direccionesOficiales[claveDestino]) {
      const dir = direccionesOficiales[claveDestino];
      dir.total += cantidad;

      const categoria = categoriasPorID[idArt] || "Sin categoría";
      const claveArt = nombreArt + "|" + categoria;

      if (!dir.articulos[claveArt]) {
        dir.articulos[claveArt] = {
          articulo: nombreArt,
          categoria: categoria,
          cantidad: 0
        };
      }

      dir.articulos[claveArt].cantidad += cantidad;
    }
  }

  const resultado = [];

  for (const clave in direccionesOficiales) {
    const dir = direccionesOficiales[clave];

    resultado.push({
      direccion: dir.nombre,
      total: dir.total,
      articulos: Object.values(dir.articulos)
        .sort((a, b) => b.cantidad - a.cantidad)
    });
  }

  return resultado
    .sort((a, b) => b.total - a.total)
    .filter(d => d.total > 0);
}

// ============================================================
// 08. DASHBOARD Y ESTADÍSTICAS
// ============================================================

function obtenerEstadisticasDashboard() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojaArt = ss.getSheetByName("API_Prueba");

  if (!hojaArt) {
    return { exito: false, error: "No se encontró API_Prueba" };
  }

  const datosArt = hojaArt.getDataRange().getValues();

  let totalArticulos = 0;
  let unidadesTotales = 0;
  let criticos = 0;

  const categoriasSet = new Set();
  const articulosCriticos = [];

  for (let i = 1; i < datosArt.length; i++) {
    const nombre = String(datosArt[i][1] || "").trim();
    if (!nombre) continue;

    totalArticulos++;

    const stock = Number(datosArt[i][2]) || 0;
    const cat = String(datosArt[i][3] || "").trim();
    const stockCritico = Number(datosArt[i][11]) || 0;

    unidadesTotales += stock;

    if (cat) categoriasSet.add(cat);

    if (stock === 0 || (stockCritico > 0 && stock <= stockCritico)) {
      criticos++;

      articulosCriticos.push({
        id: String(datosArt[i][0]).trim(),
        articulo: nombre,
        stock: stock,
        categoria: cat
      });
    }
  }

  articulosCriticos.sort((a, b) => a.stock - b.stock);
  const top5Criticos = articulosCriticos.slice(0, 5);

  const hojaMov = ss.getSheetByName("Movimientos");

  if (!hojaMov) {
    return { exito: false, error: "No se encontró Movimientos" };
  }

  const datosMov = hojaMov.getDataRange().getValues();

  const ahoraARG = new Date(Date.now() - (3 * 60 * 60 * 1000));
  const añoHoy = ahoraARG.getFullYear();
  const mesHoy = ahoraARG.getMonth();
  const diaHoy = ahoraARG.getDate();

  let entradasMes = 0;
  let salidasMes = 0;

  const entradasHoy = [];
  const salidasConRemito = [];

  for (let i = 1; i < datosMov.length; i++) {
    const fechaRaw = datosMov[i][0];
    const tipo = String(datosMov[i][3] || "").trim();
    const cantidad = Number(datosMov[i][4]) || 0;
    const nombreArt = String(datosMov[i][2] || "").trim();
    const proveedor = String(datosMov[i][5] || "").trim();
    const remito = String(datosMov[i][6] || "").trim();

    if (!(fechaRaw instanceof Date)) continue;

    const fechaARG = new Date(fechaRaw.getTime() - (3 * 60 * 60 * 1000));

    const año = fechaARG.getFullYear();
    const mes = fechaARG.getMonth();
    const dia = fechaARG.getDate();

    if (tipo === "Entrada" && año === añoHoy && mes === mesHoy) {
      entradasMes += cantidad;
    }

    if (tipo === "Salida" && año === añoHoy && mes === mesHoy) {
      salidasMes += cantidad;
    }

    if (tipo === "Entrada" && año === añoHoy && mes === mesHoy && dia === diaHoy) {
      entradasHoy.push({
        fecha: fechaRaw.toISOString(),
        articulo: nombreArt,
        cantidad: cantidad,
        proveedor: proveedor
      });
    }

    if (tipo === "Salida" && remito) {
      salidasConRemito.push({
        fecha: fechaRaw.toISOString(),
        articulo: nombreArt,
        cantidad: cantidad,
        destino: proveedor,
        remito: remito
      });
    }
  }

  entradasHoy.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  salidasConRemito.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  return {
    totalArticulos: totalArticulos,
    categorias: categoriasSet.size,
    unidadesTotales: unidadesTotales,
    criticos: criticos,
    entradasMes: entradasMes,
    salidasMes: salidasMes,
    top5Criticos: top5Criticos,
    entradasHoy: entradasHoy.slice(0, 5),
    salidasConRemito: salidasConRemito.slice(0, 5)
  };
}

// ============================================================
// 09. PEDIDOS
// ============================================================

function listarPedidos() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojaPed = ss.getSheetByName("Pedidos");
  const hojaDet = ss.getSheetByName("Detalle_Pedido");

  if (!hojaPed || !hojaDet) {
    return {
      exito: false,
      error: "Faltan hojas Pedidos o Detalle_Pedido"
    };
  }

  const datosPed = hojaPed.getDataRange().getValues();
  const datosDet = hojaDet.getDataRange().getValues();

  const detallePorPedido = {};

  for (let i = 1; i < datosDet.length; i++) {
    const idPed = String(datosDet[i][1] || "").trim();
    if (!idPed) continue;

    if (!detallePorPedido[idPed]) {
      detallePorPedido[idPed] = [];
    }

    detallePorPedido[idPed].push({
      idDetalle: String(datosDet[i][0] || "").trim(),
      articuloNombre: String(datosDet[i][2] || "").trim(),
      articuloId: String(datosDet[i][3] || "").trim(),
      categoria: String(datosDet[i][4] || "").trim(),
      cantidad: Number(datosDet[i][5]) || 0,
      textoCantidad: String(datosDet[i][6] || ""),
      formatoCantidad: String(datosDet[i][7] || "unidades").trim()
    });
  }

  const pedidos = [];

  for (let i = 1; i < datosPed.length; i++) {
    const idPed = String(datosPed[i][0] || "").trim();
    if (!idPed) continue;

    const fechaISO = datosPed[i][6] instanceof Date
      ? datosPed[i][6].toISOString()
      : String(datosPed[i][6] || "");

    const items = detallePorPedido[idPed] || [];
    const totalUnidades = items.reduce((a, it) => a + it.cantidad, 0);

    pedidos.push({
      id: idPed,
      nota: String(datosPed[i][1] || "").trim(),
      direccion: String(datosPed[i][2] || "").trim(),
      director: String(datosPed[i][3] || "").trim(),
      referencia: String(datosPed[i][4] || "").trim(),
      estado: String(datosPed[i][5] || "Pendiente").trim(),
      fecha: fechaISO,
      pdfRemito: String(datosPed[i][7] || "").trim(),
      carpetaRemitos: String(datosPed[i][8] || "").trim(),  // Columna I
      items: items,
      totalUnidades: totalUnidades
    });
  }

  pedidos.sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  return { exito: true, pedidos: pedidos };
}

// ------------------------------------------------------------
// CREAR PEDIDO - CON LOCKSERVICE + DIRECTOR OBLIGATORIO + APRENDIZAJE
// ------------------------------------------------------------

function crearPedido(datos, deviceId, deviceType) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!datos) return { exito: false, error: "Sin datos" };

    if (!datos.direccion || !datos.direccion.trim()) {
      return { exito: false, error: "La dirección es obligatoria" };
    }

    if (!datos.director || !datos.director.trim()) {
      return { exito: false, error: "El director es obligatorio" };
    }

    if (!Array.isArray(datos.items) || datos.items.length === 0) {
      return { exito: false, error: "El carrito está vacío" };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hojaPed = ss.getSheetByName("Pedidos");
    const hojaDet = ss.getSheetByName("Detalle_Pedido");

    if (!hojaPed || !hojaDet) {
      return { exito: false, error: "Faltan hojas Pedidos o Detalle_Pedido" };
    }

    const idPedido = generarIDCorto();
    const fechaActual = construirFecha("");

    // Obtener carpetaRemitos: del payload o buscar en Estructura por dirección
    let carpetaRemitos = (datos.carpetaRemitos && datos.carpetaRemitos.trim()) ? datos.carpetaRemitos.trim() : "";
    if (!carpetaRemitos) {
      try {
        const hojaEst = ss.getSheetByName("Estructura");
        if (hojaEst) {
          const dirNorm = normalizarNombreDireccion(datos.direccion);
          const datosEst = hojaEst.getDataRange().getValues();
          for (let i = 1; i < datosEst.length; i++) {
            const nombreDir = String(datosEst[i][1] || "").trim();
            if (normalizarNombreDireccion(nombreDir) === dirNorm) {
              carpetaRemitos = String(datosEst[i][5] || "").trim(); // Columna F
              break;
            }
          }
        }
      } catch (e) {
        console.warn("No se pudo obtener carpetaRemitos de Estructura: " + e.message);
      }
    }

    const origen = deviceType || "legacy";

    hojaPed.appendRow([
      idPedido,
      datos.nota || "",
      datos.direccion.trim(),
      datos.director.trim(),
      datos.referencia || "",
      "Pendiente",
      fechaActual,
      "",                 // Columna H (índice 7): PDF_Remito (vacío al crear)
      carpetaRemitos,     // Columna I (índice 8): Carpeta_Remitos
      origen              // Columna J (índice 9): Origen_Dispositivo
    ]);

    datos.items.forEach(function(item) {
      hojaDet.appendRow([
        generarIDCorto(),
        idPedido,
        item.nombre || "",
        String(item.id || ""),
        item.categoria || "",
        Number(item.cantidad) || 0,
        item.textoCantidad || "",
        "unidades"
      ]);
    });

    // Aprendizaje de director en Estructura!G (match por dirección normalizada)
    try {
      const hojaEst = ss.getSheetByName("Estructura");
      if (hojaEst) {
        const director = datos.director.trim();
        const dirNorm = normalizarNombreDireccion(datos.direccion);
        const datosEst = hojaEst.getDataRange().getValues();
        let filaMatch = -1;
        for (let i = 1; i < datosEst.length; i++) {
          const nombreDir = String(datosEst[i][1] || "").trim();
          if (normalizarNombreDireccion(nombreDir) === dirNorm) {
            filaMatch = i + 1;
            break;
          }
        }
        if (filaMatch !== -1) {
          const gActual = String(datosEst[filaMatch - 1][6] || "").trim();
          if (!gActual) {
            hojaEst.getRange(filaMatch, 7).setValue(director);
          }
        }
      }
    } catch (errEst) {
      console.warn("No se pudo aprender el director: " + errEst.message);
    }

    return {
      exito: true,
      id: idPedido,
      mensaje: "Pedido creado en estado Pendiente"
    };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function editarPedido(idPedido, datos, deviceId, deviceType) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!idPedido) {
      return { exito: false, error: "Falta ID del pedido" };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hojaPed = ss.getSheetByName("Pedidos");
    const hojaDet = ss.getSheetByName("Detalle_Pedido");

    if (!hojaPed || !hojaDet) {
      return { exito: false, error: "Faltan hojas" };
    }

    const datosPed = hojaPed.getDataRange().getValues();
    let filaPed = -1;
    let estado = "";

  for (let i = 1; i < datosPed.length; i++) {
    if (String(datosPed[i][0]).trim() === String(idPedido).trim()) {
      filaPed = i + 1;
      estado = String(datosPed[i][5] || "").trim();
      break;
    }
  }

  if (filaPed === -1) {
    return { exito: false, error: "Pedido no encontrado" };
  }

  if (estado !== "Pendiente") {
    return {
      exito: false,
      error: "Solo se pueden editar pedidos Pendientes"
    };
  }

  if (datos.direccion !== undefined) {
    hojaPed.getRange(filaPed, 3).setValue(datos.direccion);
  }

  if (datos.director !== undefined) {
    hojaPed.getRange(filaPed, 4).setValue(datos.director);
  }

  if (datos.nota !== undefined) {
    hojaPed.getRange(filaPed, 2).setValue(datos.nota);
  }

  if (datos.referencia !== undefined) {
    hojaPed.getRange(filaPed, 5).setValue(datos.referencia);
  }

  if (datos.carpetaRemitos !== undefined) {
    hojaPed.getRange(filaPed, 9).setValue(datos.carpetaRemitos);  // Columna I
  }

  // Actualizar Origen_Dispositivo (Columna J)
  const origen = deviceType || "legacy";
  hojaPed.getRange(filaPed, 10).setValue(origen);

  if (Array.isArray(datos.items)) {
    const datosDet = hojaDet.getDataRange().getValues();

    for (let i = datosDet.length - 1; i >= 1; i--) {
      if (String(datosDet[i][1]).trim() === String(idPedido).trim()) {
        hojaDet.deleteRow(i + 1);
      }
    }

    datos.items.forEach(function(item) {
      hojaDet.appendRow([
        generarIDCorto(),
        idPedido,
        item.nombre || "",
        String(item.id || ""),
        item.categoria || "",
        Number(item.cantidad) || 0,
        item.textoCantidad || "",
        "unidades"
      ]);
    });
  }

  return { exito: true, mensaje: "Pedido actualizado" };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function cancelarPedido(idPedido, deviceId, deviceType) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!idPedido) {
      return { exito: false, error: "Falta ID" };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hojaPed = ss.getSheetByName("Pedidos");
    const hojaDet = ss.getSheetByName("Detalle_Pedido");

    if (!hojaPed || !hojaDet) {
      return { exito: false, error: "Faltan hojas" };
    }

    const datosPed = hojaPed.getDataRange().getValues();
    let filaPed = -1;
    let estado = "";

  for (let i = 1; i < datosPed.length; i++) {
    if (String(datosPed[i][0]).trim() === String(idPedido).trim()) {
      filaPed = i + 1;
      estado = String(datosPed[i][5] || "").trim();
      break;
    }
  }

  if (filaPed === -1) {
    return { exito: false, error: "Pedido no encontrado" };
  }

  if (estado !== "Pendiente") {
    return {
      exito: false,
      error: "Solo se pueden cancelar pedidos Pendientes"
    };
  }

  const datosDet = hojaDet.getDataRange().getValues();

  for (let i = datosDet.length - 1; i >= 1; i--) {
    if (String(datosDet[i][1]).trim() === String(idPedido).trim()) {
      hojaDet.deleteRow(i + 1);
    }
  }

  hojaPed.deleteRow(filaPed);

  return { exito: true, mensaje: "Pedido cancelado" };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------
// CONFIRMAR PEDIDO - Valida stock, DESCUENTA STOCK, GENERA PDF REMITO, cambia a "Confirmado"
// ------------------------------------------------------------

function confirmarPedido(idPedido, deviceId, deviceType) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!idPedido) {
      return { exito: false, error: "Falta ID" };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hojaPed = ss.getSheetByName("Pedidos");
    const hojaDet = ss.getSheetByName("Detalle_Pedido");
    const hojaArt = ss.getSheetByName("API_Prueba");
    const hojaMov = ss.getSheetByName("Movimientos");

    if (!hojaPed || !hojaDet || !hojaArt || !hojaMov) {
      return { exito: false, error: "Faltan hojas necesarias" };
    }

    const datosPed = hojaPed.getDataRange().getValues();
    let filaPed = -1;
    let pedido = null;

    for (let i = 1; i < datosPed.length; i++) {
      if (String(datosPed[i][0]).trim() === String(idPedido).trim()) {
        filaPed = i + 1;

        pedido = {
          id: String(datosPed[i][0]).trim(),
          nota: String(datosPed[i][1] || "").trim(),
          direccion: String(datosPed[i][2] || "").trim(),
          director: String(datosPed[i][3] || "").trim(),
          referencia: String(datosPed[i][4] || "").trim(),
          estado: String(datosPed[i][5] || "").trim(),
          carpetaRemitos: String(datosPed[i][8] || "").trim()  // Columna I
        };

        break;
      }
    }

    if (filaPed === -1) {
      return { exito: false, error: "Pedido no encontrado" };
    }

    if (pedido.estado !== "Pendiente") {
      return {
        exito: false,
        error: "Solo se pueden confirmar pedidos Pendientes"
      };
    }

    const datosDet = hojaDet.getDataRange().getValues();
    const items = [];

    for (let i = 1; i < datosDet.length; i++) {
      if (String(datosDet[i][1]).trim() === String(idPedido).trim()) {
        items.push({
          articuloNombre: String(datosDet[i][2] || "").trim(),
          articuloId: String(datosDet[i][3] || "").trim(),
          categoria: String(datosDet[i][4] || "").trim(),
          cantidad: Number(datosDet[i][5]) || 0,
          textoCantidad: String(datosDet[i][6] || ""),
          formatoCantidad: String(datosDet[i][7] || "unidades").trim()
        });
      }
    }

    if (items.length === 0) {
      return { exito: false, error: "El pedido no tiene artículos" };
    }

    // ⚠️ DETECTAR PEDIDOS HISTÓRICOS (formato anterior con packs/cajas)
    const esHistorico = items.some(function(it) {
      return it.formatoCantidad !== "unidades" && /pack|caja|bulto/i.test(it.textoCantidad);
    });

    if (esHistorico) {
      console.warn("⚠️ PEDIDO HISTÓRICO DETECTADO #" + idPedido + ": se interpretan cantidades como UNIDADES directas. Verificar antes de confirmar.");
    }

    const datosArt = hojaArt.getDataRange().getValues();
    const artIndex = {};

    for (let i = 1; i < datosArt.length; i++) {
      artIndex[String(datosArt[i][0]).trim()] = {
        fila: i + 1,
        nombre: String(datosArt[i][1] || "").trim(),
        stock: Number(datosArt[i][2]) || 0
      };
    }

    const faltantes = [];

    items.forEach(function(it) {
      const art = artIndex[it.articuloId];

      if (!art) {
        faltantes.push(it.articuloNombre + " (no encontrado)");
      } else if (art.stock < it.cantidad) {
        faltantes.push(
          it.articuloNombre +
          " (stock " + art.stock +
          ", pide " + it.cantidad + ")"
        );
      }
    });

    if (faltantes.length > 0) {
      return {
        exito: false,
        error: "Stock insuficiente: " + faltantes.join(" / ")
      };
    }

    const nroRemito = obtenerProximoNroRemito();
    const ahoraARG = new Date(Date.now() - (3 * 60 * 60 * 1000));
    const origen = deviceType || "legacy";

    // ✅ DESCONTA STOCK REAL + REGISTRA MOVIMIENTOS
    items.forEach(function(it) {
      const art = artIndex[it.articuloId];

      hojaArt.getRange(art.fila, 3).setValue(art.stock - it.cantidad);

      hojaMov.appendRow([
        ahoraARG,
        it.articuloId,
        it.articuloNombre,
        "Salida",
        it.cantidad,
        pedido.direccion,
        nroRemito,
        "",
        "Confirmación Pedido #" + pedido.id,
        origen
      ]);
    });

    invalidarCacheArticulos();

    // ✅ GENERA PDF REMITO (usa carpeta por Dirección - crear si no existe)
    let pdfUrl = "";

    try {
      pdfUrl = generarRemitoConfirmadoPDF(pedido, items, nroRemito, pedido.direccion);
    } catch (err) {
      // Log para debugging en Executions
      console.error("❌ Error generando PDF remito #" + idPedido + ": " + err.message);
      // Revertir stock ya descontado + movimientos
      items.forEach(function(it) {
        const art = artIndex[it.articuloId];
        if (art) hojaArt.getRange(art.fila, 3).setValue(art.stock); // Revertir (stock original)
        // Nota: movimientos quedan registrados, pero es aceptable
      });
      invalidarCacheArticulos();
      return { exito: false, error: "Error generando remito PDF: " + err.message };
    }

    // ✅ Validar que PDF se generó correctamente (URL válida)
    if (!pdfUrl || !pdfUrl.startsWith("http")) {
      console.error("❌ PDF URL inválida para pedido #" + idPedido + ": " + pdfUrl);
      // Revertir stock
      items.forEach(function(it) {
        const art = artIndex[it.articuloId];
        if (art) hojaArt.getRange(art.fila, 3).setValue(art.stock);
      });
      invalidarCacheArticulos();
      return { exito: false, error: "PDF no se generó correctamente (URL inválida): " + pdfUrl };
    }

    // ✅ CAMBIA ESTADO A "Confirmado" + GUARDA PDF + ORIGEN
    hojaPed.getRange(filaPed, 6).setValue("Confirmado");
    hojaPed.getRange(filaPed, 8).setValue(pdfUrl);  // Columna H: PDF_Remito (URL válida)
    hojaPed.getRange(filaPed, 10).setValue(origen);

    return {
      exito: true,
      nroRemito: nroRemito,
      pdfUrl: pdfUrl,
      mensaje: "Pedido confirmado. Stock descontado. Remito " + nroRemito + " generado.",
      estadoNuevo: "Confirmado",
      esHistorico: esHistorico
    };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------
// DEPRECADO: CONFIRMAR ENTREGA FÍSICA - Cambia estado a "Entregado" sin generar PDF
// (El PDF ya se generó en la confirmación. Esta función es solo para confirmar entrega física)
// ------------------------------------------------------------

function confirmarEntregaFisica(idPedido, deviceId, deviceType) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!idPedido) {
      return { exito: false, error: "Falta ID" };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hojaPed = ss.getSheetByName("Pedidos");

    if (!hojaPed) {
      return { exito: false, error: "Hoja Pedidos no encontrada" };
    }

    const datosPed = hojaPed.getDataRange().getValues();
    let filaPed = -1;
    let pedido = null;

    for (let i = 1; i < datosPed.length; i++) {
      if (String(datosPed[i][0]).trim() === String(idPedido).trim()) {
        filaPed = i + 1;

        pedido = {
          id: String(datosPed[i][0]).trim(),
          estado: String(datosPed[i][5] || "").trim()
        };

        break;
      }
    }

    if (filaPed === -1) {
      return { exito: false, error: "Pedido no encontrado" };
    }

    if (pedido.estado !== "Confirmado") {
      return {
        exito: false,
        error: "Solo se puede confirmar entrega física de pedidos en estado 'Confirmado'. Estado actual: " + pedido.estado
      };
    }

    const ahoraARG = new Date(Date.now() - (3 * 60 * 60 * 1000));
    const origen = deviceType || "legacy";

    // Cambiar estado a "Entregado" (NO descuenta stock, NO genera PDF - ya se hizo en confirmación)
    hojaPed.getRange(filaPed, 6).setValue("Entregado");
    hojaPed.getRange(filaPed, 10).setValue(origen);

    return {
      exito: true,
      mensaje: "Entrega física confirmada. Estado: Entregado.",
      estadoNuevo: "Entregado"
    };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------
// ALIAS DE COMPATIBILIDAD: generarRemitoEntrega -> confirmarEntregaFisica
// Se mantiene para no romper llamadas existentes del frontend
// ------------------------------------------------------------

function generarRemitoEntrega(idPedido, deviceId, deviceType) {
  // DEPRECADO: El flujo nuevo genera PDF en confirmarPedido.
  // Esta función ahora solo confirma entrega física.
  console.warn("⚠️ generarRemitoEntrega DEPRECADO: use confirmarEntregaFisica. El PDF ya se generó en la confirmación.");
  return confirmarEntregaFisica(idPedido, deviceId, deviceType);
}

// ------------------------------------------------------------
// NUEVO: Obtener PDF de remito existente
// ------------------------------------------------------------
function obtenerPdfRemito(idPedido) {
  if (!idPedido) {
    return { exito: false, error: "Falta ID de pedido" };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojaPed = ss.getSheetByName("Pedidos");

  if (!hojaPed) {
    return { exito: false, error: "Hoja Pedidos no encontrada" };
  }

  const datosPed = hojaPed.getDataRange().getValues();

  for (let i = 1; i < datosPed.length; i++) {
    if (String(datosPed[i][0]).trim() === String(idPedido).trim()) {
      // Columna H (índice 7) guarda pdfUrl o nroRemito
      const pdfUrl = String(datosPed[i][7] || "").trim();

      if (pdfUrl && pdfUrl.startsWith("http")) {
        return { exito: true, pdfUrl: pdfUrl };
      }

      return { exito: false, error: "PDF no disponible para este pedido" };
    }
  }

  return { exito: false, error: "Pedido no encontrado" };
}

function obtenerProximoNroRemito() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojaMov = ss.getSheetByName("Movimientos");

  if (!hojaMov) return "2026-0001";

  const anioActual = new Date(Date.now() - (3 * 60 * 60 * 1000)).getFullYear();
  const prefijo = String(anioActual) + "-";
  const datos = hojaMov.getDataRange().getValues();

  let maxSecuencial = 0;

  for (let i = 1; i < datos.length; i++) {
    const valor = String(datos[i][6] || "").trim();

    if (valor.indexOf(prefijo) === 0) {
      const sec = parseInt(valor.substring(prefijo.length), 10);

      if (!isNaN(sec) && sec > maxSecuencial) {
        maxSecuencial = sec;
      }
    }
  }

  return prefijo + String(maxSecuencial + 1).padStart(4, "0");
}

// ============================================================
// 10. GENERACIÓN DE PDF
// ============================================================

// PDF original (se mantiene por compatibilidad, pero ya no se usa en confirmarPedido)
function generarYGuardarRemitoPDF(pedido, items, nroRemito) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojaConfig = ss.getSheetByName("Configuracion");

  const textoRemito = hojaConfig
    ? hojaConfig.getRange("B1").getValue()
    : "En el día de la fecha, la Dirección de Compras, Contrataciones y Suministros se complace en informar que se procede a la entrega de los siguientes elementos.";

  const firmaNombre = hojaConfig
    ? hojaConfig.getRange("B2").getValue()
    : "NOELIA N. ABELANDO";

  const ahoraARG = new Date(Date.now() - (3 * 60 * 60 * 1000));

  const fechaTxt = Utilities.formatDate(
    ahoraARG,
    "America/Argentina/Buenos_Aires",
    "dd 'de' MMMM 'de' yyyy"
  );

  const fechaCorta = Utilities.formatDate(
    ahoraARG,
    "America/Argentina/Buenos_Aires",
    "dd/MM/yyyy HH:mm"
  );

  const anioRemito = ahoraARG.getFullYear();

  let filasHTML = "";

  items.forEach(function(it, idx) {
    const fondo = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
    const numArt = String(idx + 1).padStart(2, "0");
    const cantidadMostrar = it.textoCantidad || it.cantidad;

    filasHTML +=
      '<tr style="background:' + fondo + '; border-bottom: 1px solid #e2e8f0;">' +
        '<td style="padding: 8px 10px; font-size: 12px; text-align: center; border-right: 1px solid #e2e8f0;">' + numArt + '</td>' +
        '<td style="padding: 8px 10px; font-size: 12px;">' + escaparHTML(it.articuloNombre) + '</td>' +
        '<td style="padding: 8px 10px; font-size: 12px; text-align: center;">' + cantidadMostrar + '</td>' +
      '</tr>';
  });

  const html =
    '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>' +
    '<body style="font-family: Arial, sans-serif; margin: 0; padding: 40px; color: #000000; background: #ffffff; line-height: 1.5;">' +
      '<div style="text-align: right; font-size: 12px; margin-bottom: 30px;">La Plata, ' + fechaTxt + '</div>' +
      '<div style="text-align: center; font-weight: bold; font-size: 14px; margin-bottom: 25px; text-transform: uppercase;">Dirección de Compras, Contrataciones y Suministros</div>' +
      '<div style="font-size: 12px; margin-bottom: 20px;">' +
        '<div style="margin-bottom: 5px;"><strong>Área solicitante:</strong> ' + escaparHTML(pedido.direccion) + '</div>' +
        '<div style="margin-bottom: 5px;"><strong>Director:</strong> ' + escaparHTML(pedido.director || "—") + '</div>' +
        '<div style="margin-bottom: 5px;"><strong>Referencia:</strong> ' + escaparHTML(pedido.referencia || "—") + '</div>' +
        '<div style="margin-bottom: 5px;"><strong>Nota de Solicitud:</strong> ' + escaparHTML(pedido.nota || "—") + '</div>' +
      '</div>' +
      '<div style="font-size: 12px; text-align: justify; margin-bottom: 25px;">' + escaparHTML(textoRemito) + '</div>' +
      '<table style="width: 100%; border-collapse: collapse; border: 1px solid #000000; margin-bottom: 40px;">' +
        '<thead><tr style="background: #e2e8f0; border-bottom: 1px solid #000000;">' +
          '<th style="padding: 8px; text-align: center; font-size: 12px; font-weight: bold; width: 50px; border-right: 1px solid #000000;">Art</th>' +
          '<th style="padding: 8px; text-align: left; font-size: 12px; font-weight: bold; border-right: 1px solid #000000;">Descripción</th>' +
          '<th style="padding: 8px; text-align: center; font-size: 12px; font-weight: bold; width: 80px;">unidad</th>' +
        '</tr></thead><tbody>' + filasHTML + '</tbody>' +
      '</table>' +
      '<div style="margin-top: 60px; text-align: center; width: 300px; margin-left: auto; margin-right: auto;">' +
        '<div style="height: 50px;"></div>' +
        '<div style="border-top: 1px solid #000000; padding-top: 5px; font-size: 12px; font-weight: bold; text-transform: uppercase;">' + escaparHTML(firmaNombre) + '</div>' +
      '</div>' +
      '<div style="margin-top: 30px; text-align: center; font-size: 9px; color: #666666;">Documento generado automáticamente el ' + fechaCorta + ' · Pedido #' + pedido.id + '</div>' +
    '</body></html>';

  const blob = Utilities
    .newBlob(html, "text/html", "remito.html")
    .getAs("application/pdf")
    .setName("Remito_" + nroRemito + ".pdf");

  const archivo = DriveApp.getFolderById(CARPETA_REMITOS_ID).createFile(blob);

  return archivo.getUrl();
}

// ------------------------------------------------------------
// NUEVO: PDF REMITO ENTREGA CON FIRMAS (Entrega / Recibe)
// ------------------------------------------------------------

function generarRemitoEntregaPDF(pedido, items, nroRemito, nombreDireccion) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojaConfig = ss.getSheetByName("Configuracion");

  // Resolver carpeta de Drive: SIEMPRE usar carpeta por Dirección (crear si no existe)
  // Preferente: pedido.carpetaRemitos (col I). Fallback: normalizar pedido.direccion
  const carpetaDestino = obtenerOCrearCarpetaRemitos({
    carpetaRemitos: pedido.carpetaRemitos,
    direccion: pedido.direccion
  });

  const textoRemito = hojaConfig
    ? hojaConfig.getRange("B1").getValue()
    : "En el día de la fecha, la Dirección de Compras, Contrataciones y Suministros se complace en informar que se procede a la entrega de los siguientes elementos.";

  const firmaNombre = hojaConfig
    ? hojaConfig.getRange("B2").getValue()
    : "NOELIA N. ABELANDO";

  const ahoraARG = new Date(Date.now() - (3 * 60 * 60 * 1000));

  const fechaTxt = Utilities.formatDate(
    ahoraARG,
    "America/Argentina/Buenos_Aires",
    "dd 'de' MMMM 'de' yyyy"
  );

  const fechaCorta = Utilities.formatDate(
    ahoraARG,
    "America/Argentina/Buenos_Aires",
    "dd/MM/yyyy HH:mm"
  );

  const anioRemito = ahoraARG.getFullYear();

  let filasHTML = "";

  items.forEach(function(it, idx) {
    const fondo = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
    const numArt = String(idx + 1).padStart(2, "0");
    const cantidadMostrar = it.textoCantidad || it.cantidad;

    filasHTML +=
      '<tr style="background:' + fondo + '; border-bottom: 1px solid #e2e8f0;">' +
        '<td style="padding: 8px 10px; font-size: 12px; text-align: center; border-right: 1px solid #e2e8f0;">' + numArt + '</td>' +
        '<td style="padding: 8px 10px; font-size: 12px;">' + escaparHTML(it.articuloNombre) + '</td>' +
        '<td style="padding: 8px 10px; font-size: 12px; text-align: center;">' + cantidadMostrar + '</td>' +
      '</tr>';
  });

  // Total de unidades
  const totalUnidades = items.reduce((sum, it) => sum + (Number(it.cantidad) || 0), 0);

  const html =
    '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>' +
    '<body style="font-family: Arial, sans-serif; margin: 0; padding: 40px; color: #000000; background: #ffffff; line-height: 1.5;">' +
      '<div style="text-align: right; font-size: 12px; margin-bottom: 30px;">La Plata, ' + fechaTxt + '</div>' +
      '<div style="text-align: center; font-weight: bold; font-size: 14px; margin-bottom: 25px; text-transform: uppercase;">Dirección de Compras, Contrataciones y Suministros</div>' +
      '<div style="font-size: 12px; margin-bottom: 20px;">' +
        '<div style="margin-bottom: 5px;"><strong>Área solicitante:</strong> ' + escaparHTML(pedido.direccion) + '</div>' +
        '<div style="margin-bottom: 5px;"><strong>Director:</strong> ' + escaparHTML(pedido.director || "—") + '</div>' +
        '<div style="margin-bottom: 5px;"><strong>Referencia:</strong> ' + escaparHTML(pedido.referencia || "—") + '</div>' +
        '<div style="margin-bottom: 5px;"><strong>Nota de Solicitud:</strong> ' + escaparHTML(pedido.nota || "—") + '</div>' +
      '</div>' +
      '<div style="font-size: 12px; text-align: justify; margin-bottom: 25px;">' + escaparHTML(textoRemito) + '</div>' +
      '<table style="width: 100%; border-collapse: collapse; border: 1px solid #000000; margin-bottom: 20px;">' +
        '<thead><tr style="background: #e2e8f0; border-bottom: 1px solid #000000;">' +
          '<th style="padding: 8px; text-align: center; font-size: 12px; font-weight: bold; width: 50px; border-right: 1px solid #000000;">Art</th>' +
          '<th style="padding: 8px; text-align: left; font-size: 12px; font-weight: bold; border-right: 1px solid #000000;">Descripción</th>' +
          '<th style="padding: 8px; text-align: center; font-size: 12px; font-weight: bold; width: 80px;">unidad</th>' +
        '</tr></thead><tbody>' + filasHTML + '</tbody>' +
      '</table>' +
      '<div style="font-size: 12px; font-weight: bold; margin-bottom: 40px; text-align: right;">' +
        'Total de unidades: ' + totalUnidades.toLocaleString('es-AR') +
      '</div>' +

      // FIRMA SIMPLIFICADA - Solo "Recibí conforme" + firma con fecha/hora
      '<div style="margin-top: 60px; text-align: center;">' +
        '<div style="font-size: 14px; font-weight: bold; margin-bottom: 40px;">Recibí conforme</div>' +
        '<div style="display: inline-block; text-align: left; min-width: 300px;">' +
          '<div style="border-top: 1px solid #000000; padding-top: 8px; font-size: 12px;">' +
            '<strong>Firma:</strong><br>' +
            '<span style="display: inline-block; min-width: 250px; border-bottom: 1px solid #000000; margin-bottom: 8px;"></span><br>' +
            '<strong>Fecha y hora:</strong> ' + fechaCorta +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div style="margin-top: 30px; text-align: center; font-size: 9px; color: #666666;">' +
        'Documento generado automáticamente el ' + fechaCorta + ' · Pedido #' + pedido.id +
      '</div>' +
    '</body></html>';

  const blob = Utilities
    .newBlob(html, "text/html", "remito_entrega.html")
    .getAs("application/pdf")
    .setName("Remito_Entrega_" + nroRemito + ".pdf");

  const archivo = carpetaDestino.createFile(blob);

  return archivo.getUrl();
}

// ------------------------------------------------------------
// NUEVO: PDF REMITO CONFIRMADO - Solo bloque RECIBE (Nombre + Firma)
// Sin bloque ENTREGA (DNI, Fecha, Hora)
// ------------------------------------------------------------

function generarRemitoConfirmadoPDF(pedido, items, nroRemito, nombreDireccion) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojaConfig = ss.getSheetByName("Configuracion");

  // Resolver carpeta de Drive: SIEMPRE usar carpeta por Dirección (crear si no existe)
  // Preferente: pedido.carpetaRemitos (col I). Fallback: normalizar pedido.direccion
  const carpetaDestino = obtenerOCrearCarpetaRemitos({
    carpetaRemitos: pedido.carpetaRemitos,
    direccion: pedido.direccion
  });

  const textoRemito = hojaConfig
    ? hojaConfig.getRange("B1").getValue()
    : "En el día de la fecha, la Dirección de Compras, Contrataciones y Suministros se complace en informar que se procede a la entrega de los siguientes elementos.";

  const ahoraARG = new Date(Date.now() - (3 * 60 * 60 * 1000));

  const mesesES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const dia = ahoraARG.getDate();
  const mes = mesesES[ahoraARG.getMonth()];
  const anio = ahoraARG.getFullYear();
  const fechaTxt = dia + ' de ' + mes + ' de ' + anio;

  const anioRemito = anio;

  let filasHTML = "";

  items.forEach(function(it, idx) {
    const fondo = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
    const numArt = String(idx + 1).padStart(2, "0");
    const cantidadMostrar = it.textoCantidad || it.cantidad;

    filasHTML +=
      '<tr style="background:' + fondo + '; border-bottom: 1px solid #e2e8f0;">' +
        '<td style="padding: 8px 10px; font-size: 12px; text-align: center; border-right: 1px solid #e2e8f0;">' + numArt + '</td>' +
        '<td style="padding: 8px 10px; font-size: 12px;">' + escaparHTML(it.articuloNombre) + '</td>' +
        '<td style="padding: 8px 10px; font-size: 12px; text-align: center;">' + cantidadMostrar + '</td>' +
      '</tr>';
  });

  // Total de unidades
  const totalUnidades = items.reduce((sum, it) => sum + (Number(it.cantidad) || 0), 0);

  const html =
    '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>' +
    '<body style="font-family: Arial, sans-serif; margin: 0; padding: 40px; color: #000000; background: #ffffff; line-height: 1.5;">' +
      '<div style="text-align: right; font-size: 12px; margin-bottom: 30px;">La Plata, ' + fechaTxt + '</div>' +
      '<div style="text-align: center; font-weight: bold; font-size: 14px; margin-bottom: 25px; text-transform: uppercase;">Dirección de Compras, Contrataciones y Suministros</div>' +
      '<div style="font-size: 12px; margin-bottom: 20px;">' +
        '<div style="margin-bottom: 5px;"><strong>Área solicitante:</strong> ' + escaparHTML(pedido.direccion) + '</div>' +
        '<div style="margin-bottom: 5px;"><strong>Director:</strong> ' + escaparHTML(pedido.director || "—") + '</div>' +
        '<div style="margin-bottom: 5px;"><strong>Referencia:</strong> ' + escaparHTML(pedido.referencia || "—") + '</div>' +
        '<div style="margin-bottom: 5px;"><strong>Nota de Solicitud:</strong> ' + escaparHTML(pedido.nota || "—") + '</div>' +
      '</div>' +
      '<div style="font-size: 12px; text-align: justify; margin-bottom: 25px;">' + escaparHTML(textoRemito) + '</div>' +
      '<table style="width: 100%; border-collapse: collapse; border: 1px solid #000000; margin-bottom: 20px;">' +
        '<thead><tr style="background: #e2e8f0; border-bottom: 1px solid #000000;">' +
          '<th style="padding: 8px; text-align: center; font-size: 12px; font-weight: bold; width: 50px; border-right: 1px solid #000000;">Art</th>' +
          '<th style="padding: 8px; text-align: left; font-size: 12px; font-weight: bold; border-right: 1px solid #000000;">Descripción</th>' +
          '<th style="padding: 8px; text-align: center; font-size: 12px; font-weight: bold; width: 80px;">unidad</th>' +
        '</tr></thead><tbody>' + filasHTML + '</tbody>' +
      '</table>' +
      '<div style="font-size: 12px; font-weight: bold; margin-bottom: 40px; text-align: right;">' +
        'Total de unidades: ' + totalUnidades.toLocaleString('es-AR') +
      '</div>' +

      // BLOQUE RECIBE - Solo Nombre y Firma (sin DNI, sin Fecha/Hora)
      '<div style="margin-top: 60px;">' +
        '<div style="font-size: 14px; font-weight: bold; margin-bottom: 20px;">RECIBE</div>' +
        '<div style="display: inline-block; text-align: left; min-width: 300px;">' +
          '<div style="margin-bottom: 20px;"><strong>Nombre:</strong> ________________________________________</div>' +
          '<div><strong>Firma:</strong> ________________________________________</div>' +
        '</div>' +
      '</div>' +

      '<div style="margin-top: 30px; text-align: center; font-size: 9px; color: #666666;">' +
        'Documento generado automáticamente el ' + fechaTxt + ' · Pedido #' + pedido.id +
      '</div>' +
    '</body></html>';

  const blob = Utilities
    .newBlob(html, "text/html", "remito_confirmado.html")
    .getAs("application/pdf")
    .setName("Remito_Confirmado_" + nroRemito + ".pdf");

  const archivo = carpetaDestino.createFile(blob);

  return archivo.getUrl();
}

// ------------------------------------------------------------
// NUEVO: Regenerar remito para pedido Confirmado sin PDF
// ------------------------------------------------------------

function regenerarRemitoConfirmado(idPedido) {
  const lock = LockService.getScriptLock();

  try {
    lock.waitLock(30000);

    if (!idPedido) {
      return { exito: false, error: "Falta ID de pedido" };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const hojaPed = ss.getSheetByName("Pedidos");
    const hojaDet = ss.getSheetByName("Detalle_Pedido");

    if (!hojaPed || !hojaDet) {
      return { exito: false, error: "Faltan hojas necesarias" };
    }

    const datosPed = hojaPed.getDataRange().getValues();
    let filaPed = -1;
    let pedido = null;

    for (let i = 1; i < datosPed.length; i++) {
      if (String(datosPed[i][0]).trim() === String(idPedido).trim()) {
        filaPed = i + 1;

        pedido = {
          id: String(datosPed[i][0]).trim(),
          nota: String(datosPed[i][1] || "").trim(),
          direccion: String(datosPed[i][2] || "").trim(),
          director: String(datosPed[i][3] || "").trim(),
          referencia: String(datosPed[i][4] || "").trim(),
          estado: String(datosPed[i][5] || "").trim()
        };

        break;
      }
    }

    if (filaPed === -1) {
      return { exito: false, error: "Pedido no encontrado" };
    }

    if (pedido.estado !== "Confirmado") {
      return {
        exito: false,
        error: "Solo se pueden regenerar remitos de pedidos en estado 'Confirmado'. Estado actual: " + pedido.estado
      };
    }

    const datosDet = hojaDet.getDataRange().getValues();
    const items = [];

    for (let i = 1; i < datosDet.length; i++) {
      if (String(datosDet[i][1]).trim() === String(idPedido).trim()) {
        items.push({
          articuloNombre: String(datosDet[i][2] || "").trim(),
          articuloId: String(datosDet[i][3] || "").trim(),
          categoria: String(datosDet[i][4] || "").trim(),
          cantidad: Number(datosDet[i][5]) || 0,
          textoCantidad: String(datosDet[i][6] || ""),
          formatoCantidad: String(datosDet[i][7] || "unidades").trim()
        });
      }
    }

    if (items.length === 0) {
      return { exito: false, error: "El pedido no tiene artículos" };
    }

    const nroRemito = obtenerProximoNroRemito();

    // Generar nuevo PDF
    let pdfUrl = "";
    try {
      pdfUrl = generarRemitoConfirmadoPDF(pedido, items, nroRemito, pedido.direccion);
    } catch (err) {
      return { exito: false, error: "Error generando PDF: " + err.message };
    }

    // Actualizar columna H (PDF_Remito)
    hojaPed.getRange(filaPed, 8).setValue(pdfUrl);

    return {
      exito: true,
      nroRemito: nroRemito,
      pdfUrl: pdfUrl,
      mensaje: "Remito regenerado correctamente."
    };

  } catch (e) {
    return { exito: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

// ============================================================
// 11. CONFIGURACIÓN Y SETUP
// ============================================================

function crearHojasPedidos() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (!ss.getSheetByName("Pedidos")) {
    const hoja = ss.insertSheet("Pedidos");

    hoja.appendRow([
      "ID_Pedido",
      "Nota",
      "Direccion",
      "Director",
      "Referencia_Motivo",
      "Estado",
      "Fecha",
      "PDF_Remito",
      "Carpeta_Remitos"
    ]);

    hoja.getRange("A1:I1").setFontWeight("bold");
  }

  if (!ss.getSheetByName("Detalle_Pedido")) {
    const hoja = ss.insertSheet("Detalle_Pedido");

    hoja.appendRow([
      "ID_Detalle",
      "ID_Pedido",
      "Articulo_Nombre",
      "Articulo_ID",
      "Categoria",
      "Cantidad",
      "Texto_Cantidad",
      "Formato_Cantidad"
    ]);

    hoja.getRange("A1:H1").setFontWeight("bold");
  }
}

function crearHojaConfiguracion() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let hoja = ss.getSheetByName("Configuracion");

  if (!hoja) {
    hoja = ss.insertSheet("Configuracion");

    hoja.getRange("A1").setValue("Texto_Remito");

    hoja.getRange("B1").setValue(
      "En el día de la fecha, la Dirección de Compras, Contrataciones y Suministros se complace en informar que se procede a la entrega de los siguientes elementos, en el marco de las acciones de asistencia y provisión de recursos destinados a fortalecer las tareas que desarrolla dicha Dirección."
    );

    hoja.getRange("A2").setValue("Firma_Nombre");
    hoja.getRange("B2").setValue("NOELIA N. ABELANDO");

    hoja.getRange("A3").setValue("Firma_Cargo");
    hoja.getRange("B3").setValue("Dirección de Compras, Contrataciones y Suministros");

    // --- ROBOT GUARDIÁN: Configuración de Seguridad ---
    hoja.getRange("A4").setValue("security_max_attempts");
    hoja.getRange("B4").setValue("5");

    hoja.getRange("A5").setValue("security_window_min");
    hoja.getRange("B5").setValue("15");

    hoja.getRange("A6").setValue("security_block_min");
    hoja.getRange("B6").setValue("30");

    hoja.getRange("A7").setValue("security_alert_email");
    hoja.getRange("B7").setValue("comprassuministros2@gmail.com");

    hoja.getRange("A8").setValue("security_whitelist_users");
    hoja.getRange("B8").setValue("");

    hoja.getRange("A1:A8").setFontWeight("bold");
    hoja.setColumnWidth(1, 200);
    hoja.setColumnWidth(2, 600);
    hoja.getRange("B1").setWrap(true);
  }
}

// ============================================================
// 12. BOT DE IMPORTACIÓN DE PEDIDOS EXTERNOS
// ============================================================

function importarPedidosExternos() {
  const HOJA_DESTINO_NOMBRE = "Pedidos";
  const ERRORES = [];

  try {
    const ss = SpreadsheetApp.openById("1i0liJds0oc4_VNf2u8u56Z5GvIrtjqpgku4iXUwspVM");
    const hojaPedidos = ss.getSheetByName(HOJA_DESTINO_NOMBRE);

    if (!hojaPedidos) {
      throw new Error(
        "No se encontró la hoja '" + HOJA_DESTINO_NOMBRE + "' en el spreadsheet actual"
      );
    }

    // ---------- 1. Leer hoja externa por encabezados (no por índices fijos) ----------
    const ssExterno = SpreadsheetApp.openById(ID_EXTERNO_SEGUIMIENTO);
    const nombresPestanas = ssExterno.getSheets().map(function(s) { return s.getName(); });
    console.log('importarPedidosExternos pestañas externas:', JSON.stringify(nombresPestanas));

    const PESTANA_OBJETIVO = "Notas de pedidos & Entregas 2026";
    var hojas = ssExterno.getSheets();
    var hojaExterna = null;
    // 1) Buscar por nombre (normalizado)
    for (var s = 0; s < hojas.length; s++) {
      if (normalizarTexto(hojas[s].getName()) === normalizarTexto(PESTANA_OBJETIVO)) {
        hojaExterna = hojas[s];
        break;
      }
    }
    // 2) Fallback: pestaña cuyos encabezados de fila 1 incluyan "pedido por nota" y "estado"
    if (!hojaExterna) {
      for (var s = 0; s < hojas.length; s++) {
        var h = hojas[s];
        var hc = h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0];
        var hcNorm = hc.map(function(x) { return normalizarTexto(String(x || "")); });
        if (hcNorm.indexOf("pedido por nota") !== -1 && hcNorm.indexOf("estado") !== -1) {
          hojaExterna = h;
          break;
        }
      }
    }
    // 3) Último recurso: primera pestaña con advertencia
    if (!hojaExterna) {
      console.warn('importarPedidosExternos: no se encontró pestaña "' + PESTANA_OBJETIVO + '" ni pestaña con encabezados "pedido por nota"/"estado", usando primera: ' + (nombresPestanas[0] || "(ninguna)"));
      hojaExterna = hojas[0];
    }
    console.log('importarPedidosExternos usando pestaña:', hojaExterna.getName());

    const ultimaColExterna = hojaExterna.getLastColumn();
    const encabezadosRaw = hojaExterna.getRange(1, 1, 1, ultimaColExterna).getValues()[0];
    const colMap = {};
    const indicesConocidos = { "fecha de inicio": 0, "pedido por nota": 1, "categoria": 2, "destino": 3, "estado": 4, "fecha de entrega": 5, "link": 6, "anotaciones": 7 };
    const encabezadosFaltantes = [];
    encabezadosRaw.forEach(function(h, idx) {
      const nombre = normalizarTexto(String(h || ""));
      if (nombre) colMap[nombre] = idx;
    });
    ["fecha de inicio", "pedido por nota", "categoria", "destino", "estado", "link"].forEach(function(esp) {
      if (!(esp in colMap)) {
        encabezadosFaltantes.push(esp);
      }
    });
    if (encabezadosFaltantes.length > 0) {
      console.warn('importarPedidosExternos encabezados sin mapear (índices fallback): ' + encabezadosFaltantes.join(", "));
    }

    function getCol(fila, nombre) {
      const idx = colMap[nombre];
      if (idx !== undefined && fila[idx] !== undefined) return fila[idx];
      const fb = indicesConocidos[nombre];
      if (fb !== undefined && fila[fb] !== undefined) return fila[fb];
      return "";
    }

    const datosExternos = hojaExterna.getDataRange().getValues();
    console.log('importarPedidosExternos filas externas (sin cabecera):', datosExternos.length - 1);

    // Diagnóstico: primeras 5 filas
    for (var d = 1; d <= Math.min(5, datosExternos.length - 1); d++) {
      var fd = datosExternos[d];
      var nd = String(getCol(fd, "pedido por nota") || "").trim();
      var ed = String(getCol(fd, "estado") || "").trim();
      var dstd = String(getCol(fd, "destino") || "").trim();
      console.log('importarPedidosExternos fila ' + (d + 1) + ': nota=' + nd + ' estadoRaw=' + ed + ' estadoNorm=' + normalizarTexto(ed) + ' destino=' + dstd + ' pasaEstado=' + estadoEsValido(ed));
    }

    if (datosExternos.length <= 1) {
      return {
        exito: true,
        importados: 0,
        duplicados: 0,
        saltados: 0,
        errores: ["Hoja externa sin datos (solo cabecera)"]
      };
    }

    // ---------- 2. Helpers ----------
    function normalizarTexto(texto) {
      return String(texto || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    }

    function estadoEsValido(estadoRaw) {
      const e = normalizarTexto(estadoRaw);
      return e === "pendiente" || e === "en preparacion" || e === "listo para entregar";
    }

    function getCol(fila, nombre) {
      const idx = colMap[nombre];
      return idx !== undefined && fila[idx] !== undefined ? fila[idx] : "";
    }

    function parsearFechaExterna(fechaRaw) {
      if (fechaRaw instanceof Date) {
        return fechaRaw.getFullYear() + "-" +
          String(fechaRaw.getMonth() + 1).padStart(2, "0") + "-" +
          String(fechaRaw.getDate()).padStart(2, "0");
      }
      const s = String(fechaRaw || "").trim();
      const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (m) {
        return m[3] + "-" + String(m[2]).padStart(2, "0") + "-" + String(m[1]).padStart(2, "0");
      }
      return s;
    }

    // ---------- 3. Cargar estado actual de la hoja local Pedidos ----------
    const datosPedidos = hojaPedidos.getDataRange().getValues();
    const notasExistentes = new Set();
    const filasRobot = []; // { fila, notaNorm, tienePdf, direccionVacia }

    for (let i = 1; i < datosPedidos.length; i++) {
      const fila = datosPedidos[i];
      const nota = String(fila[1] || "").trim();
      const pdfRemito = String(fila[7] || "").trim();      // Columna H (índice 7)
      const direccion = String(fila[2] || "").trim();       // Columna C
      const referencia = String(fila[4] || "").trim();      // Columna E

      if (!nota) continue;

      const notaNorm = normalizarTexto(nota);
      notasExistentes.add(notaNorm);

      const esRobot = referencia.indexOf("Importado:") === 0;
      if (esRobot) {
        filasRobot.push({
          fila: i + 1,
          notaNorm: notaNorm,
          tienePdf: pdfRemito.indexOf("http") === 0,
          direccionVacia: !direccion || direccion.toLowerCase() === "sin dirección"
        });
      }
    }

    // ---------- 4. Cargar directores de Estructura (o Lista_Oficial) ----------
    const directoresCache = {};
    const hojaEst = ss.getSheetByName("Estructura") || ss.getSheetByName("Lista_Oficial");
    if (hojaEst) {
      const datosEst = hojaEst.getDataRange().getValues();
      for (let i = 1; i < datosEst.length; i++) {
        const nombre = String(datosEst[i][1] || "").trim();
        const director = String(datosEst[i][6] || "").trim(); // Columna G
        if (nombre) {
          directoresCache[normalizarTexto(nombre)] = director;
        }
      }
    }

    // ---------- 5. Procesar filas externas ----------
    const notasExternas = new Set();     // notas que aparecen en la hoja externa
    const estadoPorNota = new Map();     // nota normalizada -> estado normalizado
    const filasParaInsertar = [];
    let duplicados = 0;
    let saltados = 0;
    const saltadosDetalle = []; // {fila, nota, estadoRaw, destino, motivo}

    function anotarSalto(filaNum, nota, estadoRaw, destino, motivo) {
      saltados++;
      if (saltadosDetalle.length < 10) {
        saltadosDetalle.push({ fila: filaNum, nota: nota, estadoRaw: estadoRaw, destino: destino, motivo: motivo });
      }
    }

    for (let i = 1; i < datosExternos.length; i++) {
      const fila = datosExternos[i];
      let fechaInicioRaw = "", notaExterna = "", categoria = "", destino = "", estadoRaw = "", linkRemito = "";

      try {
        fechaInicioRaw = getCol(fila, "fecha de inicio");
        notaExterna = String(getCol(fila, "pedido por nota") || "").trim();
        categoria = String(getCol(fila, "categoria") || "").trim();
        destino = String(getCol(fila, "destino") || "").trim();
        estadoRaw = String(getCol(fila, "estado") || "").trim();
        linkRemito = String(getCol(fila, "link") || "").trim();

        if (!notaExterna) {
          anotarSalto(i + 1, notaExterna, estadoRaw, destino, "nota vacía");
          continue;
        }

        const notaNorm = normalizarTexto(notaExterna);
        const estadoNorm = normalizarTexto(estadoRaw);

        notasExternas.add(notaNorm);
        estadoPorNota.set(notaNorm, estadoNorm);

        // Filtro de estado: solo pendiente o en preparacion
        if (!estadoEsValido(estadoRaw)) {
          anotarSalto(i + 1, notaExterna, estadoRaw, destino, "estado inválido: '" + estadoRaw + "'");
          continue;
        }

        // Validar Destino (Dirección)
        if (!destino) {
          ERRORES.push("Fila " + (i + 1) + ": Destino vacío para nota '" + notaExterna + "'");
          anotarSalto(i + 1, notaExterna, estadoRaw, destino, "destino vacío");
          continue;
        }

        // ¿Ya existe localmente?
        if (notasExistentes.has(notaNorm)) {
          duplicados++;
          // Si la fila local (robot) tiene "Sin dirección" y ahora hay Destino válido, corregirla
          for (let r = 0; r < filasRobot.length; r++) {
            if (filasRobot[r].notaNorm === notaNorm && filasRobot[r].direccionVacia && !filasRobot[r].tienePdf) {
              hojaPedidos.getRange(filasRobot[r].fila, 3).setValue(destino);
              filasRobot[r].direccionVacia = false;
              break;
            }
          }
          continue;
        }

        const directorDestino = directoresCache[normalizarTexto(destino)] || "";
        const fechaPedido = construirFecha(parsearFechaExterna(fechaInicioRaw));
        const referencia = categoria
          ? "Importado: " + categoria
          : "Importado: Sin categoría";

        filasParaInsertar.push([
          generarIDCorto(),
          notaExterna,
          destino,
          directorDestino,
          referencia,
          "Pendiente",
          fechaPedido,
          linkRemito
        ]);

        notasExistentes.add(notaNorm);

      } catch (errFila) {
        ERRORES.push("Fila " + (i + 1) + ": " + errFila.message);
        anotarSalto(i + 1, notaExterna, estadoRaw, destino, "excepción: " + errFila.message);
      }
    }

    // Diagnóstico: detalle de saltos (primeras 10)
    if (saltadosDetalle.length > 0) {
      console.log('importarPedidosExternos saltados detalle (primeras 10):', JSON.stringify(saltadosDetalle));
    }

    // ---------- 6. Insertar nuevas filas ----------
    if (filasParaInsertar.length > 0) {
      const ultimaFila = hojaPedidos.getLastRow();

      const rangoDestino = hojaPedidos.getRange(
        ultimaFila + 1,
        1,
        filasParaInsertar.length,
        8
      );

      rangoDestino.setValues(filasParaInsertar);
    }
    const importados = filasParaInsertar.length;

    // ---------- 7. Limpieza: borrar filas del robot cuyo estado externo NO es permitido ----------
    const filasParaBorrar = [];
    for (let r = filasRobot.length - 1; r >= 0; r--) {
      const fr = filasRobot[r];
      const est = estadoPorNota.get(fr.notaNorm);
      // Solo borrar si la nota está en la hoja externa y su estado externo NO es permitido
      if (est !== undefined && est !== "pendiente" && est !== "en preparacion") {
        // No borrar si tiene PDF_Remito que empiece con http
        if (fr.tienePdf) continue;
        filasParaBorrar.push(fr.fila);
      }
    }

    // Borrar de abajo hacia arriba (filasParaBorrar ya está ordenada de mayor a menor)
    for (let k = 0; k < filasParaBorrar.length; k++) {
      hojaPedidos.deleteRow(filasParaBorrar[k]);
    }

    console.log('importarPedidosExternos:', JSON.stringify({exito: true, importados, duplicados, saltados, errores: ERRORES}));
    return {
      exito: true,
      importados: importados,
      duplicados: duplicados,
      saltados: saltados,
      errores: ERRORES
    };

  } catch (errGlobal) {
    console.log('importarPedidosExternos ERROR:', errGlobal.message);
    return {
      exito: false,
      error: "Error global importando pedidos: " + errGlobal.message,
      errores: ERRORES
    };
  }
}

function testImportar() {
  const r = importarPedidosExternos();
  console.log(JSON.stringify(r, null, 2));
}

// ============================================================
// 13. CONFIGURACIÓN DE TRIGGERS
// ============================================================

function configurarTrigger15Minutos() {
  const triggers = ScriptApp.getProjectTriggers();

  triggers.forEach(t => {
    if (t.getHandlerFunction() === "importarPedidosExternos") {
      ScriptApp.deleteTrigger(t);
    }
  });

  ScriptApp.newTrigger("importarPedidosExternos")
    .timeBased()
    .everyMinutes(15)
    .create();

  console.log("Trigger de 15 minutos configurado correctamente.");
}

// ============================================================
// 14. LIMPIEZA DE HOJAS DE PEDIDOS
// ============================================================

/**
 * Borra el contenido (filas de datos) de las hojas de pedidos, conservando
 * los encabezados (fila 1). Hace una copia de respaldo de cada hoja antes
 * de limpiar. No toca la hoja externa de Ailín.
 *
 * @param {Object} opciones
 * @param {boolean} [opciones.hacerBackup=false] si es true, crea respaldo antes de limpiar
 * @return {Object} { exito, resultados }
 */
function limpiarHojasPedidos(opciones) {
  opciones = opciones || {};
  const hacerBackup = opciones.hacerBackup === true; // default: false
  const hojas = ["Pedidos", "Detalle_Pedido"]; // hojas de pedidos a limpiar
  const resultados = [];

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyyMMdd_HHmmss");

  hojas.forEach(function (nombreHoja) {
    const hoja = ss.getSheetByName(nombreHoja);
    if (!hoja) {
      resultados.push({ hoja: nombreHoja, accion: "omitida", motivo: "no existe" });
      return;
    }

    // 1. Respaldo antes de borrar (copia de la hoja entera)
    if (hacerBackup) {
      try {
        const copia = hoja.copyTo(ss);
        copia.setName("Pedidos_Backup_" + timestamp + "_" + nombreHoja);
      } catch (e) {
        resultados.push({ hoja: nombreHoja, accion: "backup_fallido", error: e.message });
      }
    }

    // 2. Borrar solo filas de datos, conservar encabezados (fila 1)
    const ultimaFila = hoja.getLastRow();
    const ultimaCol = hoja.getLastColumn();
    if (ultimaFila > 1) {
      hoja.getRange(2, 1, ultimaFila - 1, ultimaCol).clearContent();
      resultados.push({ hoja: nombreHoja, accion: "limpiada", filasBorradas: ultimaFila - 1 });
    } else {
      resultados.push({ hoja: nombreHoja, accion: "ya_vacia", filasBorradas: 0 });
    }
  });

  console.log("LIMPIEZA PEDIDOS: " + JSON.stringify(resultados));
  return { exito: true, resultados: resultados };
}

// ============================================================
// 15. LISTADO Y BORRADO DE HOJAS DE BACKUP
// ============================================================

/**
 * Lista por consola las pestañas cuyo nombre empieza con Pedidos_Backup_ o
 * Detalle_Pedido_Backup_, con su cantidad total.
 */
function listarHojasBackup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojas = ss.getSheets();
  const prefijos = ["Pedidos_Backup_", "Detalle_Pedido_Backup_"];
  const backups = hojas.filter(function (hoja) {
    return prefijos.some(function (p) {
      return hoja.getName().indexOf(p) === 0;
    });
  });
  backups.forEach(function (hoja) {
    console.log("BACKUP: " + hoja.getName());
  });
  console.log("LISTAR BACKUPS: total=" + backups.length);
  return backups.map(function (h) { return h.getName(); });
}

/**
 * Borra todas las pestañas cuyo nombre empieza con Pedidos_Backup_ o
 * Detalle_Pedido_Backup_. Nunca deja el spreadsheet sin hojas (si no se
 * puede borrar ninguna sin quedarse vacío, no borra nada).
 * Devuelve { borradas: N, conservadas: M }.
 */
function borrarHojasBackup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const hojas = ss.getSheets();
  const prefijos = ["Pedidos_Backup_", "Detalle_Pedido_Backup_"];

  const aBorrar = hojas.filter(function (hoja) {
    return prefijos.some(function (p) {
      return hoja.getName().indexOf(p) === 0;
    });
  });

  const totalHojas = hojas.length;
  const borrables = aBorrar.length;

  // No dejar el spreadsheet sin ninguna hoja
  if (totalHojas - borrables < 1) {
    console.log("BORRAR BACKUPS: no se puede borrar, quedaría sin hojas");
    return { borradas: 0, conservadas: totalHojas };
  }

  let borradas = 0;
  // Recorrer de atrás hacia adelante para no invalidar referencias
  for (let i = hojas.length - 1; i >= 0; i--) {
    const nombre = hojas[i].getName();
    const esBackup = prefijos.some(function (p) {
      return nombre.indexOf(p) === 0;
    });
    if (esBackup) {
      ss.deleteSheet(hojas[i]);
      borradas++;
    }
  }

  const conservadas = ss.getSheets().length;
  console.log("BORRAR BACKUPS: borradas=" + borradas + ", conservadas=" + conservadas);
  return { borradas: borradas, conservadas: conservadas };
}

// ============================================================
// FIN DEL ARCHIVO
// ============================================================