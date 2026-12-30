const js = require('@eslint/js');

module.exports = [
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: {
        // Navegador / DOM
        window: 'readonly',
        document: 'readonly',
        console: 'readonly',
        localStorage: 'readonly',
        location: 'readonly',
        navigator: 'readonly',
        fetch: 'readonly',
        setTimeout: 'readonly',
        setInterval: 'readonly',
        clearTimeout: 'readonly',
        clearInterval: 'readonly',
        alert: 'readonly',
        // Globales del proyecto (definidos en js/script.js)
        normalizarTexto: 'readonly',
        escapeHtml: 'readonly',
        mostrarCartel: 'readonly',
        mostrarToast: 'readonly',
        abrirModalDetallePedido: 'readonly',
        manejarAccionPedido: 'readonly',
        abrirRemitoPDF: 'readonly',
        apiService: 'readonly',
        generarIDCorto: 'readonly',
        $: 'readonly',
      },
    },
  },
];
