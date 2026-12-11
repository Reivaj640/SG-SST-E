document.addEventListener('DOMContentLoaded', function() {
    initializePortal();
});

async function initializePortal() {
    try {
        await loadStats();
    } catch (error) {
        console.log('[investigacion-home] Error inicializando:', error.message);
    }
}

async function loadStats() {
    try {
        const stats = await callParentAPI('get-investigacion-stats', {});
        if (stats && stats.pendientes !== undefined) {
            const pendientes = Number(stats.pendientes) || 0;
            const completadas = Number(stats.completadas) || 0;
            const total = Number(stats.total) || (pendientes + completadas);

            const elPend = document.getElementById('investigacionesPendientes');
            const elComp = document.getElementById('investigacionesCompletadas');
            if (elPend) elPend.textContent = String(pendientes);
            if (elComp) elComp.textContent = String(completadas);

            // 📦1197 · El chip es el ESTADO de cada indicador y la bajada es el
            // dato: "con informe final" / "sin informe final" es el criterio
            // real del modulo (investigacion_handlers.js), no una frase de adorno.
            const chipPend = document.getElementById('chipInvestigacionesPendientes');
            if (chipPend) {
                chipPend.textContent = pendientes > 0 ? 'Requieren informe' : 'Al día';
                chipPend.className = 'invp-kpi__chip' + (pendientes > 0 ? '' : ' invp-kpi__chip--green');
            }
            const chipComp = document.getElementById('chipInvestigacionesCompletadas');
            if (chipComp) {
                chipComp.textContent = total > 0 ? 'Con informe final' : 'Sin registros';
                chipComp.className = 'invp-kpi__chip' + (total > 0 ? ' invp-kpi__chip--green' : '');
            }

            const subPend = document.getElementById('subInvestigacionesPendientes');
            if (subPend) {
                subPend.textContent = total > 0
                    ? (pendientes > 0
                        ? pendientes + ' de ' + total + ' sin informe final: siguen abiertas.'
                        : 'Ninguna pendiente: todas tienen informe final.')
                    : 'Todavía no hay investigaciones registradas.';
            }
            const subComp = document.getElementById('subInvestigacionesCompletadas');
            if (subComp) {
                subComp.textContent = total > 0
                    ? (completadas > 0
                        ? completadas + ' de ' + total + ' con informe final: cerradas.'
                        : 'Ninguna cerrada todavía.')
                    : 'Todavía no hay investigaciones registradas.';
            }
        }
    } catch (error) {
        console.log('[investigacion-home] Error cargando estadísticas:', error.message);
        _estadisticasSinLeer();
    }
}

// 📦1197 · Si las estadísticas no llegan, la tarjeta DICE que no llegaron:
// un 0 ahí sería una mentira (trampa 374).
function _estadisticasSinLeer() {
    ['investigacionesPendientes', 'investigacionesCompletadas',
     'chipInvestigacionesPendientes', 'chipInvestigacionesCompletadas'].forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.textContent = '\u2014';
    });
    const aviso = 'No se pudieron leer las estadísticas. Recarga la pantalla; si sigue igual, revisa el módulo 3.2.2.';
    const subPend = document.getElementById('subInvestigacionesPendientes');
    if (subPend) subPend.textContent = aviso;
    const subComp = document.getElementById('subInvestigacionesCompletadas');
    if (subComp) subComp.textContent = aviso;
}

function goBackToModule() {
    if (window.parent && window.parent.postMessage) {
        window.parent.postMessage({ type: 'back-to-module-request' }, '*');
    }
}

function realizarInvestigacion() {
    if (window.parent && window.parent.postMessage) {
        window.parent.postMessage({ 
            type: 'investigacion-home-action',
            action: 'realizar-investigacion'
        }, '*');
    }
}

// 📦1197 · El pie de cada card puede pedir un filtro: 'pendiente' o
// 'completada'. Sin filtro, el listado se abre como siempre (todas).
function verInvestigaciones(filtro) {
    if (window.parent && window.parent.postMessage) {
        window.parent.postMessage({
            type: 'investigacion-home-action',
            action: 'ver-investigaciones',
            filtro: filtro || 'todas'
        }, '*');
    }
}

function abrirEstadisticas() {
    alert('Función: Estadísticas\n\nSe abrirá el módulo de estadísticas y gráficos de accidentes e incidentes.');
}

function abrirPlantillas() {
    alert('Función: Plantillas\n\nSe abrirá el gestor de plantillas de informes de investigación.');
}

function exportarDatos() {
    alert('Función: Exportar Datos\n\nSe generará un archivo Excel/PDF con los datos consolidados de investigaciones.');
}

function abrirConfiguracion() {
    if (window.parent && window.parent.postMessage) {
        window.parent.postMessage({
            type: 'investigacion-home-action',
            action: 'abrir-configuracion'
        }, '*');
    }
}

function callParentAPI(type, payload) {
    return new Promise((resolve, reject) => {
        const requestId = `req-${Date.now()}-${Math.random()}`;
        
        const handleResponse = (event) => {
            const response = event.data;
            if (response.type === `${type}-response` && response.requestId === requestId) {
                window.removeEventListener('message', handleResponse);
                
                if (response.payload) {
                    resolve(response.payload);
                } else {
                    reject(new Error('No response payload'));
                }
            }
        };
        
        window.addEventListener('message', handleResponse);
        
        window.parent.postMessage({
            type: `${type}-request`,
            payload,
            requestId
        }, '*');
        
        setTimeout(() => {
            window.removeEventListener('message', handleResponse);
            reject(new Error('Timeout'));
        }, 5000);
    });
}
