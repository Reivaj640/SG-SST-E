/**
 * Módulo 3.2.3 - Registro y Análisis Estadístico
 * Submódulo de Gestión de la Salud para K+AIR
 */

module.exports = {
  name: 'Registro y Análisis Estadístico',
  code: '3.2.3',
  description: 'Registro y análisis estadístico de incidentes, accidentes de trabajo y enfermedades laborales',
  version: '1.1.0',
  path: 'registro-estadistico',
  files: [
    'registro-estadistico.html',
    'registro-estadistico.css',
    'registro-estadistico.js'
  ],
  dependencies: [
    'chart.js@4' // CDN
  ],
  features: [
    'Carga dinámica de datos vía IPC (empresa activa)',
    'Sin datos de ejemplo: si la lectura del Excel falla la tabla queda vacia',
    'Chip de empresa activa en header',
    'Estados de carga, vacío y contenido (loading/empty/data)',
    'Tabla de datos con 19 columnas (sin Sexo, con Días IT)',
    'Filtros por año, severidad, evento y ciudad',
    'Búsqueda global',
    'Ordenamiento de columnas',
    'Paginación',
    'Modal de detalle al hacer clic en una fila',
    'Exportación CSV con BOM UTF-8',
    'Botón de actualizar datos',
    'Badges de conteo en pestañas',
    'KPIs de eventos',
    'Indicadores SG-SST (IFA, IG, PA)',
    'Panel de alertas',
    '8 gráficos estadísticos',
    'Top 5 mecanismos y lugares',
    'Recomendaciones automáticas',
    'Impresión del tablero estadístico',
    'Conexión con la ARL Colmena (login en el portal y descarga del Excel)',
    'Descarga automática de la ARL (panel emergente: días, hora y última corrida)',
    'Progreso real de la descarga de la ARL en el botón Automática (4 fases)',
    'Última descarga/automatización guardada por empresa y visible tras reiniciar (📦1254)',
    'Reloj de la hora en el panel: chip con rejilla de hora y minuto (📦1249)',
    'API pública window.kairRegistroEstadistico'
  ],
  ipcChannels: [
    'registro-estadistico:cargar-datos',
    'registro-estadistico:carpeta',
    'arl:programacion-estado',
    'arl:programacion-guardar',
    'arl:programacion-correr',
    'arl:ultima-descarga-leer',
    'arl:ultima-descarga-guardar',
    'arl:progreso'
  ]
};
