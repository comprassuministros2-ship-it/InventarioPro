# Plan: Vista Inventario General Agrupado por Categoría

## Contexto
Reemplazar `renderizarArticulos()` / `_renderInventarioCards()` en `js/script.js` por una vista agrupada por `categoriaID` usando artículos reales. Sin mock data. Sin tocar backend ni lógica de pedidos.

---

## PASO 1 — JS: Nueva función de renderizado agrupado (`renderizarInventarioAgrupado`)

**Archivo**: `js/script.js` (reemplazar `renderizarArticulos` y `_renderInventarioCards`)

**Qué hace**:
1. **Agrupar** artículos por `categoriaID` (orden alfabético).
2. **Por categoría**: mostrar solo 5 tarjetas inicialmente; si hay más, botón **"Ver todos (N)"** / **"Contraer"** con transición suave (`max-height` + `opacity`).
3. **Mobile (≤768px)**: grilla 2 columnas + tarjeta mosaico `"+N más"` al final (click = expandir).
4. **Encabezado sticky** por categoría con:
   - Nombre de categoría
   - Contador: `X artículos` + badges de alerta (ej: `3 sin stock`, `5 stock bajo`)
   - Botón expandir/contraer
4. **Barra de progreso global**: `"Mostrando X de N artículos"` (actualizada al filtrar/expandir).
5. **Badges en tarjetas**:
   - `Sin stock` (rojo) si `stock === 0`
   - `Stock bajo` (ámbar) si `stock > 0 && stock <= stockMinimo` (default 5)
6. **sessionStorage**: guardar `expandedCategories = { [categoria]: true }`; limpiar al cambiar búsqueda o filtro de categoría.
7. **Integración filtros existentes**:
   - `filtrarArticulos(termino)` → ya busca en nombre/categoría/ID/patrimonio (sin tildes).
   - `#selectUbicacion` (filtro categoría) → seguir funcionando.
   - **Auto-expandir** categorías que tengan coincidencias tras filtrar.
   - **Ocultar** categorías sin resultados.
   - **Estado vacío** global si no hay coincidencias en ninguna categoría.
8. **Regla Calle 3**: seguir filtrando `ubicacion !== 'Calle 3'` en inventario general.
9. **IDs sagrados**: mantener `contenedorInventario`, `inputBusqueda`, `selectUbicacion`.

---

## PASO 2 — CSS: Estilos para vista agrupada

**Archivo**: `css/style.css` (añadir al final, antes de media queries finales)

**Nuevas clases**:
- `.inventario-categoria-seccion` — contenedor por categoría
- `.inventario-categoria-header` — encabezado sticky (`position: sticky; top: 0; z-index: 1`)
- `.inventario-categoria-titulo` — nombre + contador + badges
- `.inventario-categoria-toggle` — botón "Ver todos (N)" / "Contraer" (min 48px altura en móvil)
- `.inventario-categoria-grid` — grilla interna (5 cols desktop, 2 cols móvil)
- `.inventario-categoria-mosaico` — tarjeta `"+N más"` (mobile)
- `.inventario-progress-bar` — barra `"Mostrando X de N"`
- `.badge-sin-stock`, `.badge-stock-bajo` — badges en tarjetas
- Transiciones: `max-height 0.3s ease`, `opacity 0.2s`
- Dark mode: usar variables CSS existentes (`--bg-card`, `--text`, `--border`, etc.)

**Responsive**:
- Desktop: 5 columnas fijas en grilla de categoría
- Tablet: 3-4 columnas (auto-fill minmax)
- Mobile (≤768px): 2 columnas + mosaico `"+N más"`
- Botones ≥ 48px touch target en móvil

---

## PASO 3 — Integración, tests y push

1. **Reemplazar** llamada a `renderizarArticulos` en `cargarArticulos()` / navegación a inventario por `renderizarInventarioAgrupado`.
2. **Verificar** que `selectUbicacion` se puebla con categorías reales (únicas de `articulos`).
3. **Probar**:
   - Búsqueda por nombre/categoría/ID/patrimonio → auto-expande categorías con matches
   - Filtro categoría → oculta otras, expande la seleccionada
   - Expandir/contraer persiste en sessionStorage al navegar
   - Cambiar búsqueda/filtro → limpia sessionStorage
   - Mobile: 2 cols + mosaico `+N más`
   - Badges correctos (sin stock / stock bajo)
   - Barra progreso actualizada
   - Modo oscuro OK
   - Calle 3 no aparece en inventario general
4. **Commit + push** a rama actual (`fix/pdf-hide-numero-remito`).
5. **Avisar** para Ctrl+F5.