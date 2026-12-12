# CLAUDE.md - Reglas del Proyecto InventarioPro

## 📦 Descripción General
**InventarioPro V4** es una SPA (Single Page App) de gestión de inventario y pedidos.
- **Frontend**: HTML/CSS/JS puro (Vanilla JS), hosteado en GitHub Pages.
- **Backend**: Google Apps Script (`backend/codigo.gs`) sincronizado con Google Sheets.
- **Entorno**: Optimizado para PC (Autoridades/Admin) y PDAs Zebra TC15 / Celulares (Operadores).

## 🚀 Comandos de Despliegue
- **Frontend**: `git add -A && git commit -m "mensaje" && git push origin main`
- **Backend**: `clasp push` (Sube los cambios de `backend/codigo.gs` a la nube de Google).

## 🔓 Libertades y Herramientas (NUEVAS REGLAS)
1. **Backend Autónomo**: Tenés el archivo `backend/codigo.gs` localmente. **Tenés permitido y debés** editarlo cuando sea necesario y ejecutar `clasp push` directamente en la terminal. No me pidas permiso ni me pases bloques de código para copiar a mano.
2. **Uso de Composio**: Tenés conectado Composio vía MCP. Podés usarlo para leer Google Sheets (ej. `Lista_Oficial`, `Estructura`) o auditar datos cuando lo necesites.
3. **Ejecución**: Para cambios chicos (CSS, bugs, ajustes de UI), aplicá el código y hacé commit directo. Para refactorizaciones arquitectónicas gigantes, dame un plan de 3 pasos primero.

## 🚨 Reglas Estrictas (NO ROMPER)
1. **IDs Sagrados**: No renombres ni borres estos IDs en el HTML, `script.js` los necesita:
   `carritoPedido`, `detallePedido`, `inputBusqueda`, `contenedorInventario`, `contenedorHojaSeguimiento`, `detallePedidoSeccion`, `btnMenu`, `sidebarOverlay`.
2. **Filtro Calle 3**: Los artículos con `ubicacion === 'Calle 3'` DEBEN verse en el Inventario General y en los buscadores. Solo se ocultan visualmente en la pestaña "Depósito Calle 3".
3. **Responsive / PDA**: Mantené los `@media (max-width: 768px)`. La app se va a usar en celulares y PDAs Zebra (lectores de código de barras). Los botones en móvil deben ser grandes.
4. **Edición de Código**: Usá tus herramientas de edición (Edit/Write). No uses comandos de PowerShell para modificar archivos.

## 👥 Arquitectura de Roles (En desarrollo)
- **Admin/Operador**: Control total (crear pedidos, stock, reportes).
- **Autoridad/Director**: Solo lectura de los movimientos y pedidos de su propia área (filtrado por su email/área).

## 🧪 Checklist antes de terminar
- [ ] ¿El menú superior (Top Navbar) sigue funcionando bien?
- [ ] ¿Probaste el modo oscuro?
- [ ] Si tocaste el backend, ¿hiciste `clasp push`?