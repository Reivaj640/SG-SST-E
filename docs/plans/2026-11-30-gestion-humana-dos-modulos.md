# Gestión Humana en dos módulos principales — Propuesta

**Fecha:** 2026-11-30
**Estado:** Reparto **propuesto por el owner** el 30-nov (3 decisiones abiertas, ver §6)
**Alcance:** sidebar, registro de módulos, permisos por usuario, home de cada módulo y la vista nueva "Selección"
**No toca:** base de datos (salvo una migración de permisos), bridges IPC, vistas internas de las áreas

---

## 1. Qué hay hoy (verificado en el código)

### 1.1 El sidebar tiene dos niveles

`renderer.js:40-63` define las secciones:

```js
const SIDEBAR_SECCIONES = [
  { id: "sst", label: "Seguridad y Salud en el Trabajo", modulos: [ 7 módulos ] },
  { id: "gh",  label: "Gestión Humana",                    modulos: ["Gestión Humana"] }  // ← 1 solo
];
```

La sección **se llama** "Gestión Humana" (línea 58) y su **único módulo también se llama** "Gestión Humana" (línea 61). Por eso al entrar a la sección aparece una tarjeta que repite el nombre y al hacer clic se abre el home que ya construimos.

No es un error de diseño: es que la sección "Gestión Humana" **nunca se Pensó como un grupo de módulos**, sino como un contenedor con un solo hijo. La sección "Seguridad y Salud en el Trabajo" sí agrupa 7.

### 1.2 Qué hay realmente dentro del módulo Gestión Humana

Dos capas distintas conviven hoy:

| Capa | Qué es | Dónde |
|---|---|---|
| **Registro de módulos** | Solo 2 submódulos "de verdad": `Base de Personal` y `Contratación` | `renderer.js:157-160` (`RESOURCES_SUBMODULES`) |
| **Home del módulo** | 10 pestañas y 9 "áreas" montadas por un array **estático** | `modules/gestion-humana/gestion-humana-home.js:14-66` y `:509-547` |

Las 9 áreas y su componente real (`_renderViewInto`, `gestion-humana-home.js:322-358`):

| # | Área | Componente | Qué hace |
|---|---|---|---|
| 1 | Dashboard | `DashboardComponent` | KPIs del módulo, distribuciones, accesos rápidos |
| 2 | Base de Personal | `BasePersonalComponent` |Trabajadores activos/inactivos, CRUD completo |
| 3 | Contratación | `ContratacionComponent` | Pipeline de 6 pasos de onboarding |
| 4 | Carpetas | `CarpetasComponent` | Expediente digital por trabajador |
| 5 | Firma electrónica | `FirmaElectronicaComponent` | Centro de control del proceso de firma |
| 6 | Afiliaciones (eliminada) | — | **Se elimina del módulo el 30-nov** (decisión del owner): el dato y los certificados quedan en la ficha del trabajador |
| 7 | Vacaciones | `VacacionesComponent` | Solicitudes, aprobaciones, programación |
| 8 | Permisos y Estados | `PermisosComponent` | Incapacidades, maternidad, paternidad, luto |
| 9 | Comunicación | `ComunicacionComponent` | Tablón de anuncios y mensajes directos |

**Dato importante:** el home **no filtra** las áreas por permiso. Recibe `submodules` (línea 72) y no lo usa; el rótulo "9 vistas" **era** texto fijo (línea 503); **ya no lo es** desde el 📦1133: sale de `CARDS.length`, y el módulo tiene **8 áreas** (la de Afiliaciones se eliminó). Quien ve el módulo ve las 8 áreas.

### 1.3 Los permisos: dónde está el riesgo real

Cadena verificada:

```
isSubmoduleAllowed(roleName, moduleName, submoduleName)      renderer.js:304-317
  ├─ rol con allowAll (administrador, administrador del sistema, sst)  → todo
  ├─ override explícito del USUARIO para ese módulo   → manda ese booleano
  └─ si no hay override → matriz por rol (ROLE_UI_RULES) + SUBMODULE_PERMISSION_MAP_UI
        ├─ gerencia          → gestion-integral.*, verificacion.*, mejoramiento.*
        └─ recursos humanos  → recursos.afiliacion, recursos.capacitaciones, recursos.inducciones,
                                salud.evaluaciones-medicas, salud.restricciones-medicas, salud.ausentismo
```

De ahí se derivan tres hechos que mandan en la propuesta:

1. **El override explícito está indexado por NOMBRE de módulo** (`usuario_modulos.modulo`, `main.js:2043`), se edita en Configuración → Gestión de Usuario con la lista `MODULOS_USUARIO` (`config-viewer.html:6249`) y el backend la valida contra una lista blanca `MODULOS_VALIDOS` (`main.js:2024`).
2. **`MODULOS_POR_ROL['Recursos Humanos']` incluye "Gestión Humana"** (`config-viewer.html:6258`): un usuario de RH nace con el override explícito del módulo.
3. **`filterModulesByPermissions` desaparece el módulo entero si ninguno de sus submódulos está permitido** (`renderer.js:319-330`).

**Consecuencia directa:** si se parte Gestión Humana en dos módulos **con nombres nuevos**, el override guardado (`"Gestión Humana" => true`) deja de coincidir con el nombre del módulo nuevo → `isSubmoduleAllowed` cae a la matriz por rol → el rol "recursos humanos" no tiene ningún recurso `gestion-humana.*` → **el módulo se le desaparece a ese usuario**. Eso es exactamente el cliente que tiene hoy desplegada la app con el rol "gestión humana".

### 1.4 Los otros lugares que nombran el módulo

| Archivo | Qué hay | Qué pasa al partirlo |
|---|---|---|
| `renderer.js:31` | Tarjeta del sidebar | Agregar la segunda |
| `renderer.js:58-61` | Sección `gh` | Cambiar `modulos: [...]` |
| `renderer.js:157-160` | `RESOURCES_SUBMODULES["Gestión Humana"]` | Registrar los dos perfiles |
| `renderer.js:252-253` | 2 claves de permiso (`gestion-humana.base-personal`, `.contratacion`) | Una clave por vista |
| `renderer.js:5832` | Rama del router del home | Elegir home por módulo |
| `renderer.js:6496, 6510` | Ramas de `showSubmoduleContent` | Hoy solo 2 de las 9 vistas pasan por acá |
| `main.js:2024` | `MODULOS_VALIDOS` (lista blanca del backend) | Agregar el nombre nuevo |
| `config-viewer.html:6249-6259` | `MODULOS_USUARIO` y `MODULOS_POR_ROL` | Agregar el nombre nuevo |
| `shared/sidebar-icons.js` | Ícono por nombre de módulo | Ícono para el nuevo |
| `main/test-sidebar-secciones.js` | **Test que ya existe** y nombra GH 9 veces (checks 3, 10, 14, 16, 20, 21) | **Se actualiza en el mismo commit** |
| `renderer.js:5247-5255` | Fallback de la grilla "Módulos del Sistema" del Inicio | Hoy **no incluye** Gestión Humana: no hay que cambiarlo, pero hay que decidir si entra |

Los "83 usos de la cadena *Gestión Humana* en 32 archivos" que aparecen en una búsqueda son, en su mayoría, textos ("Coordinador de Gestión Humana" como responsable de un indicador) o rutas de carpeta. **Solo los 11 de la tabla de arriba son estructura.**

---

### 1.5 Revisión del 30-nov: ¿Afiliaciones está sobrando?

**Observación del owner:** "la sección de afiliaciones es casi lo mismo o lo puedo ver o validar desde la sección de base de personal con sus botones de acciones".

**Es correcta en el dato, no en la función.** Verificado:

| Afirmación | Estado | Evidencia |
|---|---|---|
| Los 4 datos (EPS, Pensión, ARL, Caja) ya se ven y editan en Base de Personal | Verdadero | Pestaña "Afiliaciones" del modal (`base-personal/index.js:1890`), con 4 tarjetas que muestran **y editan** (`afilCard`, `:1829-1837`) |
| La vista Afiliaciones no aporta nada sobre esos datos | Parcialmente | Aporta la vista **transversal**: 5 KPIs (Completos 4/4, Sin EPS, Sin Pensión, Sin ARL, Sin Caja) + tabla de toda la plantilla (`afiliaciones/index.js:5-8`, `:126`) |
| La vista Afiliaciones no aporta nada más | Sí | Los **4 certificados PDF** por slot (ver / subir / reemplazar / eliminar). Los canales `ghListDocumentosAfiliaciones`, `ghSubirDocumentoAfiliacion`, `ghAbrirDocumentoAfiliacion` y `ghEliminarDocumentoAfiliacion` se usan **únicamente** en ese archivo (verificado en todo el repo). La pestaña "Documentos" de Base de Personal (`base-personal/index.js:1861`) es otro tipo de documento: los del expediente, no los certificados de seguridad social |

**Por qué la vista transversal no es redundante:** Base de Personal es **por trabajador**. Para saber quién no tiene ARL hay que abrir 773 fichas una por una; la vista Afiliaciones lo responde de una. Es la pregunta de un auditor, no de quien está mirando una ficha.

**Decisión del owner (30-nov, tarde): ELIMINAR la sección, no fusionarla.** («Siento que está de más, y eso lo puedo ver y validar desde base de personal».) Esta versión del plan proponía **fusionar** (mantener la vista transversal como destino de un pie); el owner eligió la otra: la vista **se borra**, y lo único que no estaba duplicado —los 4 certificados PDF— se reubica en la ficha del trabajador.

1. La **pestaña "Afiliaciones" de Base de Personal** gana los 4 certificados (mismos canales, mismo dato, **cero backend y cero migración**): un solo lugar por trabajador para el dato y su certificado. **[HECHO en el 📦1133]**
2. El **área "Afiliaciones" desaparece del grid** del home (9 áreas → 8). **[HECHO en el 📦1133]**
3. La vista transversal **se borra**: se pierde la pantalla de "quién falta qué" de toda la plantilla. Es lo que el owner aceptó: el dato sigue existiendo y se ve trabajador por trabajador.

**Alternativas descartadas:** (B) dejar Afiliaciones como área y volver solo lectura su pestaña en Base de Personal: se pierde la validación desde la ficha, que es justo lo que el owner quiere. (C) borrar Afiliaciones: se pierde la vista transversal —**así lo decidió el owner**, y los certificados NO quedan sin casa: se reubican en la ficha del trabajador.

**Efecto sobre el reparto de los dos módulos:** el módulo 2 queda con **2 áreas** (Carpetas + Firma electrónica). Sigue siendo un módulo válido (hoy "Mejoramiento" tiene un solo submódulo). La tarjeta "Seguridad social" ya **no** puede apoyarse en la vista transversal: se calcula desde `ghListPersonal` (los 4 datos viven en `base_personal`).

**Aviso honesto sobre las 3 tarjetas del módulo 2:** de las tres candidatas, dos se calculan hoy sin tocar el backend ("expedientes incompletos", desde `ghListExpedientes`, que ya trae el estado por expediente; "sin afiliar", desde `ghListPersonal`). La tercera, "firmas por responder", **no**: la vista de firma no tiene un listado agregado (calcula por trabajador con `ghGetSignRequest`), así que esa tarjeta pediría **un endpoint nuevo**. Hay que decidir eso antes de prometerla.

---

### 1.6 Garantía: qué NO se toca (acoples verificados)

El owner pidió no comprometer lo ya implementado. Mapa de acoples verificado contra el schema y los handlers:

| Tabla | Qué guarda | Quién la usa |
|---|---|---|
| `base_personal` | El trabajador, con `eps`, `pension`, `arl`, `caja_compensacion` | Base de Personal y el chart de EPS del Dashboard |
| `gh_documentos_afiliaciones` | **1 certificado PDF por slot** (`UNIQUE(empresa_id, trabajador_id, tipo_afiliacion)`, schema `:288-306`) | **Base de Personal** (pestaña "Afiliaciones" de la ficha del trabajador), por los 4 canales `gh:*DocumentoAfiliacion` |
| `contrataciones` | El pipeline de 6 pasos (el paso 5 es la marca de afiliación) | Contratación, Dashboard y las 3 tarjetas del home |
| `gh_contratacion_soportes` | Los archivos que se suben en cada paso (N por paso, schema `:337-351`) | Contratación (los sube) y **Carpetas (los abre, solo lectura)** |
| `gh_carpetas_categorias` / `_expedientes` / `_documentos` | El expediente digital | Carpetas |

**Lo que sí toca Carpetas (y no se va a tocar):** `CarpetasComponent.prototype._abrirSoporteContratacion` (`carpetas/index.js:660-671`) abre un soporte del flujo de Contratación, y el propio código lo declara: *"read-only — fuente de verdad sigue ahí"*. **Carpetas no lee datos de afiliación**: en todo `carpetas/index.js` no hay ni `eps`, ni `arl`, ni `pension`, ni `cajaCompensacion` (solo nombre, cédula, ingreso, tipo de contrato y el estado del expediente).

**Por qué eliminar la vista no puede romper nada:** se borra **dónde se pinta** el certificado, no dónde vive. La tabla `gh_documentos_afiliaciones` no se toca, los 4 canales no se tocan y el `UNIQUE` de 1 documento por slot sigue igual (subir un certificado nuevo **reemplaza** el anterior, no lo duplica). No hay migración, no hay backfill, no hay datos que recalcular.

**Lista de lo que NO se toca en esta iniciativa (el contrato de la ronda):**

- `CarpetasComponent` y su CSS.
- `ContratacionComponent` y su CSS.
- `AfiliacionesComponent` **se borra** (decisión del owner del 30-nov, aplicada en el 📦1133). Lo que no se borra es su **dato** ni sus **certificados**: quedan en la ficha del trabajador, con los mismos 4 canales y la misma tabla.
- Cualquier tabla de la base (0 migraciones).
- `main/gestion-humana-bridge.js` (0 handlers nuevos, 0 cambiados).
- Los canales IPC existentes (los 4 de certificados se siguen usando igual).
- La pantalla de Configuración y la de anexos por empresa.

**Cómo se protege cada ronda:** una ronda = un concern + su test propio + verificación visual. Si algo de lo anterior se ve afectado, se revierte **ese** commit; no se "arregla" a ojo ni se mezcla con el resto.

---

## 2. La frontera del owner (30-nov)

El owner revisó la repartición y la dejó así:

- **Módulo 1 — "Selección y Contratación"**: el frente de **entrada**. Todo lo que pasa antes de que el trabajador sea parte de la empresa.
- **Módulo 2**: el frente de **la vida del trabajador**. Una vez dentro: su ficha, su expediente, sus ausencias y los avisos.

**Por qué esta frontera es más limpia que la que propuso el agente:** separa por **el momento del vínculo**. Todo lo que está antes del ingreso (candidato, documentos, firma, afiliación, activación) vive del lado 1; todo lo que es del trabajador ya incorporado, del lado 2. Con eso **Base de Personal cae junto a Carpetas** (los dos son "la ficha del trabajador": sus datos y su expediente) y **Firma electrónica cae junto a Contratación** (la firma es el paso 4 del pipeline). Así las dos áreas que la propuesta anterior dejaba sueltas (Firma en el 2, con un módulo de apenas 2 áreas) encuentran su casa natural.

### Módulo 1 — "Selección y Contratación"

| Área | Razón de estar aquí |
|---|---|
| Dashboard | KPIs del módulo y accesos rápidos |
| **Selección** (NUEVA) | El registro del proceso y de los datos de los candidatos mientras están en selección (etapas 1-3) |
| Contratación | El pipeline de ingreso, del paso 4 (Firma) al 6 (Activación S400) |
| Firma electrónica | El paso 4 del pipeline y el control de firmas |

### Módulo 2 — "Gestión del Personal"

| Área | Razón de estar aquí |
|---|---|
| Base de Personal | El padrón de trabajadores: la ficha con los datos y los certificados de seguridad social |
| Carpetas | El expediente digital por trabajador |
| Vacaciones | Ausentismo programado |
| Permisos y Estados | Incapacidades, maternidad, luto |
| Comunicación | Anuncios y mensajes |
| Afiliaciones | **No entra en ningún módulo: se elimina del módulo** (decisión del owner del 30-nov, 📦1133). El dato y los certificados quedan en la ficha del trabajador; la vista transversal no se traslada |

### Por qué esta frontera y no otra

1. **Agrupa 4 + 5.** Los dos grupos tienen un perfil reconocible: "entrar" y "estar".
2. **El paso 5 del pipeline es la costura entre los dos módulos.** Los 6 pasos son: 1 Memo/Correo, 2 Contacto Aspirante, 3 Exámenes Médicos, 4 Firma de Documentos, 5 Afiliaciones, 6 Activación S400 (`contratacion/index.js`, `static get PASOS()`). Con el 📦1133 el **dato** del paso 5 vive en Base de Personal (módulo 2) y la **marca** vive en el pipeline (módulo 1): ese paso es el puente entre los dos módulos, y puede llevar "Ir a la ficha del trabajador".
3. **La vista "Selección" se puede hacer SIN backend nuevo.** `gh:list-contrataciones` hace `SELECT * FROM contrataciones` y `_rowToContratacion` ya devuelve **`pasoActual`** (`paso_actual`), además de `memoFecha`, `contactoFecha`, `examenesFecha`, `documentosFecha`, `afiliacionesFecha` y `s400Fecha`. Filtrar por etapa (pasos 1-3 contra 4-6) es **front**: no hace falta tabla nueva ni endpoint nuevo. Si "Selección" llegara a ser "vacantes y postulaciones", en cambio, sí sería un módulo nuevo de verdad (hoy no hay ninguna tabla de vacantes).
4. **El Dashboard hay que reorientarlo (no es un trasteo).** Hoy el Dashboard saca sus KPIs de **cuatro** fuentes: `ghListContrataciones`, `ghListPersonal`, `ghListVacaciones` y `ghListPermisos`. Si vive en el módulo 1, **sus KPIs de vacaciones y permisos sobran ahí** (son del módulo 2) y los del módulo 2 se quedan sin dónde verse. Ver §6, decisión 3.
5. **Firma electrónica es de las dos.** La vista lista **por trabajador** (`ghGetSignRequest`, buscador por nombre, cédula o ID de solicitud) y además usa `ghListTrabajadoresConContratacionActiva`. Es "el control de las firmas del ingreso", que es del módulo 1, aunque el trabajador que firme ya pertenezca al módulo 2. Es el precio de la frontera y se acepta: el módulo 1 tiene su propia lista de candidatos.
6. **Los enlaces cruzados hay que revisarlos.** El bus `gh-shell-navigate` lo usa el Dashboard (`dashboard/index.js:433`) para apuntar a vistas de su propio módulo: con dos módulos, sus 4 destinos se reparten y hay que decidir a qué módulo apuntan los que cruzan.

### Fases para implementarlo (cada fase = una ronda, con su concern, su test y su verificación visual)

| Fase | Qué hace | Puntos de toque (verificados) | Riesgo |
|---|---|---|---|
| **A · Andamiaje** | Registra los 2 módulos y deja el home parametrizado, **sin tocar ninguna vista** | `main.js:2024` (`MODULOS_VALIDOS`), `renderer.js:40` (`SIDEBAR_SECCIONES`), `renderer.js:214-324` (`ALL_SUBMODULES` + cadena `isSubmoduleAllowed` → `filterModulesByPermissions` → `ROLE_UI_RULES`), `renderer.js:620` (`RESOURCES_SUBMODULES`), `usuario_modulos` (migración), `test-sidebar-secciones.js:94-98` (el test del sidebar, que se actualiza **en el mismo commit**) | 🔴 El RH del cliente se queda sin acceso si la migración no copia bien sus módulos. Mitigación: los 2 módulos **nacen activados** para quien ya tenía "Gestión Humana", y un test lo comprueba |
| **B · Selección** | La vista nueva: el tablero de candidatos en las etapas 1-3, con su estado por paso y sus datos | `modules/gestion-humana/seleccion/` (nuevo), `gh:list-contrataciones` (ya devuelve `paso_actual` y los flags), el home del módulo 1 con sus 3 tarjetas | 🟢 0 backend: la tabla y los datos ya existen |
| **C · Dashboard por módulo** | Dos dashboards: ingreso (módulo 1) y personal/ausencias (módulo 2) | `modules/gestion-humana/dashboard/` (hoy lee 4 fuentes y tiene 4 atajos a un solo módulo), `dashboard/index.js:433` (bus `gh-shell-navigate`) | 🟡 Los KPIs de ausencias se mudan de módulo: hay que decidir si el Dashboard del 1 los pierde o los conserva |
| **D · Costura y enlaces** | El paso 5 (Afiliaciones) lleva "Ir a la ficha del trabajador", y los enlaces cruzados se reparten | `contratacion/index.js` (el detalle de los 6 pasos), `gh-shell-navigate` | 🟡 Un enlace mal repartido manda al usuario a un módulo donde no tiene permiso |
| **E · Candidatos (opcional)** | Registrar postulaciones **antes** del memo | Tabla `gh_candidatos` + endpoints + "crear contratación" que nazca de un candidato | 🔴 Es una iniciativa nueva, no un ajuste de la división |

**El orden no es negociable:** la Fase A es la bisagra (sin los 2 módulos registrados no hay fase B). Y **cada ronda es un commit con su concern, su test propio y su verificación visual**: si algo de lo ya implementado se ve afectado, se revierte ese commit, no se "arregla" a ojo.

---

## 3. Cómo se construye sin romper nada

### 3.1 Un solo home, parametrizado (no dos clases)

El home actual ya tiene todo el engranaje: barra de pestañas, `switch` de vistas, bus `gh-shell-navigate`, KPI de Contratación. **Duplicarlo en dos clases serían ~700 líneas repetidas y el doble de mantenimiento.**

La propuesta: el home recibe un **perfil** (qué áreas y qué tarjetas son suyas) y todo lo demás sigue igual.

```
GestionHumanaHome(contenedor, moduleName, submodules, companyName)
   └── perfil = PERFILES[moduleName]   ← NUEVO: un archivo de datos
         ├── areas:    ['dashboard','personal','contratacion', ...]
         ├── metricas: [ {clave,label,value,chip,curva,pie}, ... ]
         └── hero:    { rotulo, titular, cifra }
```

El archivo de perfiles (`modules/gestion-humana/gestion-humana-perfiles.js`) **sustituye el array estático de la línea 509** y el `GESTION_HUMANA_NAV` de la línea 14: las pestañas de cada módulo salen de su perfil, no de una lista global.

**Consecuencia:** las 9 áreas, sus 9 componentes, sus CSS y sus bridges **no se tocan**. Solo cambia de dónde se lee la lista.

### 3.2 Los 7 puntos de toque

| # | Archivo | Cambio |
|---|---|---|
| 1 | `renderer.js` → `SIDEBAR_BUTTONS` | Agregar la tarjeta del módulo 2 (ícono + subtítulo) |
| 2 | `renderer.js` → `SIDEBAR_SECCIONES.gh.modulos` | `["Gestión Humana", "Gestión Humana - Expediente"]` |
| 3 | `renderer.js` → `RESOURCES_SUBMODULES` | Registrar los dos perfiles con sus submódulos |
| 4 | `renderer.js` → `SUBMODULE_PERMISSION_MAP_UI` | 9 claves: una por vista (`gestion-humana.*`, `gestion-humana-expediente.*`) |
| 5 | `renderer.js` → `showModuleHome` | Una rama que monta el mismo home con el perfil del módulo |
| 6 | `main.js` → `MODULOS_VALIDOS` · `config-viewer.html` → `MODULOS_USUARIO` / `MODULOS_POR_ROL` | Agregar el nombre del módulo 2 |
| 7 | `main.js` → migración de `usuario_modulos` + alias en `isSubmoduleAllowed` | **Nadie pierde acceso** (ver 3.3) |

### 3.3 La red de seguridad de permisos (lo más importante)

Dos mecanismos, ambos necesarios:

**a) Migración de una vez.** Al abrir la base, si el usuario tenía `"Gestión Humana" => 1` en `usuario_modulos`, se inserta también `"Gestión Humana - Expediente" => 1`. Con eso, la fila guardada vuelve a ser la fuente de verdad y el checkbox del admin aparece marcado.

**b) Alias en el runtime.** En `isSubmoduleAllowed`, antes de mirar el override, se resuelve el nombre del módulo contra un mapa de alias:

```js
const MODULO_ALIAS = { 'Gestión Humana - Expediente': 'Gestión Humana' };
```

Si el override tiene la clave original, el módulo nuevo también queda permitido. Esto cubre el caso en que un usuario edite sus permisos **antes** de que corra la migración, y evita que un rollback deje a alguien sin acceso.

Con las dos, el módulo 2 es **accesible para quien ya tenía el módulo 1** (no se pierde nada), y a partir de ahí el admin puede quitarlo usuario por usuario desde Configuración.

### 3.4 Las conexiones que se mantienen

| Conexión | Estado |
|---|---|
| Los 9 componentes y sus CSS | Intactos: no se reescribe una línea de las vistas |
| Los 16 canales `gh:*` del bridge | Intactos: no se toca `main/gestion-humana-bridge.js` |
| La base SQLite (8 tablas) | Intacta: no hay migración de datos |
| `gh-shell-navigate` (bus de navegación interna) | Sigue funcionando; se le agrega el caso "la vista está en otro módulo" |
| El Dashboard → 4 accesos rápidos | Los 4 destinos quedan en el módulo 1 |
| El paso 6 del pipeline → crear trabajador | Sigue dentro de Contratación (módulo 1) |
| El usuario de RH del cliente | Mantiene acceso a los dos módulos (migración + alias) |
| La pantalla de Configuración → Firma Electrónica | No se toca (los anexos son por empresa, `firma-operador`) |

### 3.5 La conexión nueva (mejora)

El paso 4 (Firma de documentos) y el paso 5 (Afiliaciones) del pipeline de Contratación gana un botón **"Ir al expediente"** que abre el módulo 2 en la ficha de ese trabajador. No es un requisito para partir: es el beneficio de partir bien.

---

## 4. Plan por fases

### Fase 1 · Andamiaje y permisos (el cambio estructural, sin diseño nuevo)

- Perfiles en un archivo de datos; el home los consume.
- Los dos módulos en el sidebar, en el registro, en permisos y en la lista del backend.
- Migración de `usuario_modulos` + alias de seguridad.
- Actualizar `main/test-sidebar-secciones.js` (los checks 3, 10, 14, 16, 20, 21) y agregar checks nuevos: que la sección muestre 2 módulos, que el override legado habilite ambos, que un módulo sin permiso no aparezca.
- **Test propio** de la ronda, como manda `PROMPT.md` §7.

**Se ve así:** la sección "Gestión Humana" muestra 2 tarjetas. La segunda abre un home con las 3 áreas de su perfil. Nadie pierde nada.

### Fase 2 · Las 3 tarjetas del módulo 2

- Mismas 3 métricas con el diseño "card dentro de card" ya aprobado (📦1113-📦1132): valor + chip + bajada + curva + pie.
- Candidatas, **a confirmar contra las vistas** (no se inventan números):
  - *Expedientes incompletos* (Carpetas ya deriva completo / incompleto / crítico)
  - *Firmas por responder* (Firma ya tiene estados agregados)
  - *Trabajadores sin afiliación completa* (los 4 datos están en `base_personal`; se calcula con `ghListPersonal`)
- Curvas de 12 meses por el dato real de cada una (regla de la casa: en un home la curva es evolución, no desglose).

### Fase 3 · Enlaces cruzados

- Paso 4 y paso 5 del pipeline → módulo 2.
- Módulo 2 → ficha del trabajador (módulo 1).
- Revisión de los accesos rápidos del Dashboard por si alguno debe cambiar de módulo.

---

## 5. Riesgos y cómo se neutralizan

| # | Riesgo | Estado | Mitigación |
|---|---|---|---|
| 1 | El usuario de RH del cliente **pierde el acceso** al módulo | 🔴 Alto | Migración de `usuario_modulos` + alias en `isSubmoduleAllowed` (3.3) + test que lo comprueba |
| 2 | El módulo nuevo desaparece para roles restringidos | 🔴 Alto | Clave de recurso propia (`gestion-humana-expediente.*`) + `gestion-humana.*` agregado a la matriz de "recursos humanos" |
| 3 | El test del sidebar queda rojo | 🟡 Medio | Se actualiza **en el mismo commit** (regla de la casa: un sello o un nombre que sube, se busca quién lo tiene escrito) |
| 4 | El backend rechaza el nombre nuevo | 🟡 Medio | `MODULOS_VALIDOS` se actualiza en el mismo commit |
| 5 | Se duplica el home y se vuelve inmantenible | 🟡 Medio | Un solo home parametrizado (3.1); las vistas no se tocan |
| 6 | La lista de pestañas se desincroniza del perfil | 🟢 Bajo | Las pestañas se derivan del perfil, no se escriben a mano |
| 7 | El conteo "9 vistas" queda duro | 🟢 Bajo | **Resuelto en el 📦1133**: el conteo sale de `CARDS.length`, no de un texto fijo |

---

## 6. Decisiones que necesito

1. **Nombre del módulo 2.** **RESUELTO el 30-nov: "Gestión del Personal".** Es la clave del override, de la lista del backend y del checkbox de permisos: ese texto tiene que quedar **idéntico** en `main.js` (`MODULOS_VALIDOS`, línea 2024), en `renderer.js` (`SIDEBAR_SECCIONES` línea 40 y `ALL_SUBMODULES`), en la clave de recursos (`gestion-personal.*`) y en `usuario_modulos.modulo`. El módulo 1 se llama **"Selección y Contratación"** (`seleccion-contratacion.*`).
   - Propuesta: **"Gestión Humana - Expediente"**
   - Alternativas: "Expediente del trabajador", "Gestión Humana - Documentación"
2. ~~¿Afiliaciones en el módulo 1 o en el 2?~~ **RESUELTA el 30-nov: no entra en ninguno.** El owner decidió eliminar la sección entera (📦1133). El módulo 2 queda con 2 áreas.
3. **¿El Dashboard se duplica en los dos módulos o vive solo en el 1?** **RESUELTO el 30-nov: cada módulo tiene el suyo.** El del 1 con las métricas de ingreso (candidatos por etapa, contrataciones cerradas, plazo memo → ingreso); el del 2 con las de personal, vacaciones y permisos. El Dashboard de hoy lee `ghListContrataciones`, `ghListPersonal`, `ghListVacaciones` y `ghListPermisos`, y sus 4 atajos apuntan a vistas de un solo módulo: hay que separarlo en dos (Fase C).
4. **¿El admin puede quitarle el módulo 2 a un usuario sin tocarle el 1?** Mi propuesta: sí (es el punto de separar); el módulo 2 nace activado para quien ya tenía el 1, y de ahí en adelante es decisión del admin.
5. ~~¿Se fusiona Afiliaciones en Base de Personal?~~ **RESUELTA el 30-nov: la sección se ELIMINA** (📦1133). Los certificados (PDF) pasaron a la pestaña "Afiliaciones" de la ficha del trabajador; la vista transversal no se traslada y se acepta su pérdida.
6. **¿Qué es exactamente la vista "Selección"?** **RESUELTO el 30-nov:** *"módulo nuevo donde se registra el estado del proceso de contratación y los datos de los candidatos durante su proceso de selección"*.
   **Dato verificado: ese registro YA EXISTE.** La tabla `contrataciones` tiene `paso_actual` (1-6) y, por cada paso, su **booleano + fecha + notas** (`memo_recibido`/`memo_fecha`/`memo_notas`, `contacto_realizado`/`contacto_fecha`/`contacto_notas`, `examenes_programados`/`examenes_fecha`/`examenes_ips`/`examenes_notas`, `documentos_firmados`/…, `afiliaciones_completadas`/…, `s400_activado`/…) más los **datos del candidato** (`nombres`, `apellidos`, `cedula`, `telefono`, `cargo`, `salario`, `fecha_ingreso`, `sede_id`, `empresa_usuaria`). Es decir: **"estado del proceso" + "datos del candidato" ya están guardados**.
   **Lo que se construye (Fase B):** el tablero de **Selección** = los candidatos en las etapas 1-3 (Memo, Contacto, Exámenes), con su estado por paso y sus datos, y de ahí el paso al tablero de Contratación (etapas 4-6 + completados). **0 backend**: se apoya en `gh:list-contrataciones` y filtra por `paso_actual`. El detalle del expediente sigue mostrando los 6 pasos.
   **Lo que NO se construye ahora (Fase E, opcional):** registrar a un candidato **antes** del memo (una postulación que todavía no entra al proceso). Hoy el proceso arranca en el memo (paso 1, "Recepción del memo con datos del trabajador"): eso sí necesita **una tabla nueva** (`gh_candidatos`) y que "crear contratación" nazca de un candidato. Es otra iniciativa, de otro tamaño, y no bloquea la división.
   - **(a) Etapa del pipeline**: "Selección" = los candidatos en los pasos 1-3 (Memo, Contacto, Exámenes) y "Contratación" = los de los pasos 4-6 + los completados. **0 backend**: se filtra por `pasoActual`, que ya viene. El detalle del expediente sigue mostrando los 6 pasos.
   - **(b) Vacantes y postulaciones**: un módulo de reclutamiento de verdad. **Tabla y endpoints nuevos**: hoy no existe ninguna tabla de vacantes ni de candidatos postulados (el pipeline arranca con el memo, paso 1). Es una iniciativa aparte, de otro tamaño.
   - **(c) Un filtro dentro de Contratación**: "Selección" no es un área, es un filtro/atajo. Lo más barato, pero entonces el módulo 1 queda con 3 áreas reales.
7. **El nombre del módulo 2** es lo que queda abierto de la lista original (decisión 1): con Base de Personal, Carpetas, Vacaciones, Permisos y Comunicación dentro, describe "la vida del trabajador en la empresa". Candidatos: "Gestión Humana - Personal", "Gestión Humana - Mi Equipo", "Personal y Expediente", "Gestión del Personal". **Ojo:** ese nombre es la clave del override de permisos, de la lista del backend y del checkbox de permisos: se elige una vez y no se cambia después.

---

## 7. Lo que NO cambia en esta iniciativa

> El detalle de los acoples verificados y la lista completa de lo que no se toca están en la sección **1.6**.

- Las 8 vistas que quedan tras el 📦1133, sus componentes, sus CSS y sus estilos (más la vista nueva "Selección", que sí es vista nueva).
- Los 16 canales IPC `gh:*` y las 8 tablas de SQLite.
- El módulo "Seguridad y Salud en el Trabajo" y sus 7 módulos.
- La pantalla de Configuración y la gestión de anexos por empresa.
- El dashboard del Inicio (hoy Gestión Humana no aparece en su grilla de módulos: se decide aparte si debe entrar).
