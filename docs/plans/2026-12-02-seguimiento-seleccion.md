# 📦1152 · Seguimiento de procesos de selección (ST-09)

> Ronda del 2 de diciembre de 2026. Reimplementación **al pie** de la especificación
> técnica **ST-09** ("Seguimiento de procesos de selección", Equipo Producto & UX, 47 págs)
> que el owner entregó de nuevo porque la ronda anterior "no quedó bien implementado".
>
> PDF de referencia:
> `…\assets\2026\12\02\16-31-08-185-asset_20261202-163108-185_c41afb4b5ebb_701f75be-kair-seleccion-seguimiento-documento-tecnico.pdf`
>
> Mockup aprobado (fuente visual):
> `%TEMP%\ka-tar-workspace\public\kair-seleccion-seguimiento.html`

---

## 1. Qué se pidió y qué se descartó

El owner entregó el PDF y la frase: *"te entrego nuevamente la guía técnica para que la
sigas al pie ya que no quedó bien implementado"*.

La ronda 📦1151 (la que "no quedó bien") había resuelto el pedido **al revés**: metió 7
columnas nuevas en la tabla `contrataciones` (la del pipeline de ingreso) y dejó la vista
"Selección" como subclase de "Contratación". La Tabla 8.5 de ST-09 dice otra cosa: el
seguimiento es un **dataset propio** (`sel_aspirantes`), con sus propias etapas, sus
propios KPIs y su propio tablero de 6 columnas.

**Lo de 📦1151 queda descartado.** Se conservó de esa ronda solo el trabajo de otra
especificación ("Documentos de Contratación": la pestaña `carpetas` en el módulo 1 y el
rótulo nuevo), que no contradice ST-09.

### Decisiones del owner (2-dic-2026)

1. **Los 3 supuestos del cap. 2.3 quedan CONFIRMADOS**: `APTO` = puntaje · `ESTADO` =
   próximo contacto · `EXA-dd-mm` = exámenes programados.
2. **Fase 3 (tablero) entra en esta ronda.**
3. **WhatsApp con prefijo de Colombia**: `wa.me/57`.

---

## 2. El modelo de datos (cap. 4)

Dos tablas nuevas en `main/gestion-humana-schema-sql.js`:

| Tabla | Qué guarda |
|---|---|
| `sel_aspirantes` | la fila de la hoja: fecha de inicio, nombre, cédula, celular, correo, cargo, próximo contacto, `aptoEstado`, `aptoPuntaje`, observación, **etapas** (JSON) y **etiquetas** (JSON) |
| `sel_eventos` | la línea de tiempo: `tipo`, `etapa`, `fecha`, `texto`, `fuente` (append-only, FK en cascada) |

Índices: `idx_sel_asp_empresa_cedula` (UNIQUE, la clave de deduplicación del cap. 8.4),
`idx_sel_asp_listado`, `idx_sel_ev_asp`. `EXPECTED_TABLES: 19`, `EXPECTED_INDEXES: 57`.

### Las 7 etapas y su estado

`memo · contacto · pruebas · entrevista · apto · examenes · contratacion`
(cap. 4.2). Cada etapa tiene `estado ∈ {pendiente, en_curso, programado, realizado}`.

- **La etapa actual** = la **primera no realizada** del enum (cap. 4.6). Es lo que define
  la columna del tablero.
- **La etapa `apto`** toma su estado del `aptoEstado`: `contratado → realizado`,
  `puntaje → en_curso`, `pendiente → pendiente` (cap. 8.2, columna I).

---

## 3. Los 9 canales (cap. 5 y 7.5)

Nuevo archivo `main/seleccion-seguimiento-bridge.js` (los 82 handlers de
`gestion-humana-bridge.js` no cambian). Nombres reservados al módulo:

| Canal preload | Qué hace |
|---|---|
| `selGetSeguimiento` | lista + KPIs + eventos de un aspirante + períodos |
| `selCreateAspirante` / `selUpdateAspirante` / `selDeleteAspirante` | alta, edición y baja (con cascada de eventos) |
| `selRegistrarAvance` | **la única mutación de etapas** (cap. 7.1) |
| `selSetProximoContacto` | el chip dd-mm (cap. 7.4) |
| `selAgregarObservacion` | observación + etiquetas |
| `selImportarCSV` / `selExportarCSV` | importador y exportador de la hoja |

Todo lo que se registra queda en el log `[K+AIRSEL][SEGUIMIENTO][…]`.

**Los KPIs los calcula el main** (cap. 1, "regla de oro"): el renderer filtra y pinta, no
calcula. Con el fixture dan **7 / 2 / 4 / 4** (aspirantes del mes · pruebas pendientes ·
exámenes por coordinar · contratados), tal como pide la Tabla 15.

---

## 4. La vista (cap. 6)

`modules/gestion-humana/seleccion/` — **ya no es subclase de `ContratacionComponent`**:
es una vista independiente con su propio dataset y su propio KPI strip (los 4 del
cap. 6.2, con los rótulos del mockup aprobado).

- **6.1** KPI strip + toolbar + contenido.
- **6.3** Vista Tabla: 10 columnas (Aspirante · Cédula · Celular · Cargo · Inicio ·
  Avance · Apto · Estado · Observación · Acciones), orden, paginación de 25, debounce de
  260 ms, buscador, filtro de período/cargo/estado, export, import, alta.
- **6.4** Vista Expediente: lista maestra de 300 px + detalle, chips de contacto
  (`tel:`, `mailto:`, `wa.me/57`), línea de tiempo, y las acciones (registrar avance,
  llamar, correo, WhatsApp).
- **6.5** Vista Tablero (Fase 3): 6 columnas, tarjetas con avatar, 4 puntos, chips y
  **arrastrar = registrar avance**.
- **6.6** Estados: skeleton (5 filas, mínimo 550 ms), vacío con sus 2 CTA, "sin
  resultados" con "Limpiar filtros" y tarjeta de error con "Reintentar".
- **6.7** Responsive: 4 KPIs en línea / 2×2 / apilados; la tabla hace scroll interno.

---

## 5. El importador y el exportador (cap. 7.7 y 8)

- **Importar**: modal con archivo o texto pegado → **previsualización** (7 filas detectadas
  + advertencias por fila) → confirmar. El mapeo es el de la Tabla 14.
- **Exportar**: las 11 cabeceras literales, UTF-8 **con BOM**, separador `;`, y las filas
  que el usuario está viendo (búsqueda + filtros + orden).

### La regla de la fila "sucia" de SANGUINO

La fila 8 del Apéndice A trae **12 campos** (un `;` de más): el `30-11` caía en
OBSERVACION. Con el cap. 8.2, si OBSERVACION trae un `dd-mm` y ESTADO está vacío, la
fecha vuelve a su columna **con aviso por fila** ("La fecha de estado venía en la columna
OBSERVACION: se devolvió a su columna"). Es el comportamiento de una hoja sucia, no un
error de la app.

---

## 6. Interpretaciones (para validar con el owner)

Estas son las decisiones donde la spec deja margen. Cada una está en el código, aislada,
y es fácil de cambiar:

1. **El arrastre registra la etapa que la tarjeta DEJA, no la de destino.** El cap. 6.5
   dice "registrarAvance(etapa destino, fecha hoy)", pero con la etapa destino la tarjeta
   **no se mueve**: la etapa actual es la primera no realizada (cap. 4.6), así que marcar
   la etapa destino deja la etapa actual igual y además da por hecha una etapa que el
   usuario no terminó (dejar en "Apto por definir" marcaría el APTO como hecho).
   Implementado: el arrastre marca **la etapa de la columna de origen** como `realizado`
   con la fecha de hoy; así la tarjeta sí pasa a la columna siguiente, que es lo que
   promete el texto del mockup ("arrastra una tarjeta a la columna siguiente para registrar
   el avance"). La confirmación dice las dos cosas ("Mover a Apto por definir registra el
   avance de Pruebas con la fecha de hoy") y trae las advertencias del cap. 7.2.
2. **La previsualización del import no es un canal nuevo**: usa
   `selImportarCSV({previsualizar: true})`. La Tabla 7 fija 9 canales y el cap. 5 deja los
   nombres nuevos reservados al módulo.
3. **El import crea 6 eventos por fila** (alta, contacto, pruebas, entrevista, apto,
   exámenes) y el expediente agrega el ítem fijo de contratación = 7 puntos en la línea de
   tiempo (coincide con QA-06 y con el mockup). El próximo contacto del import **no**
   genera evento: solo el que fija el usuario con `setProximoContacto`.
4. **`eventosResumen`** cuenta los exámenes programados: `proximos7dias` (dentro de ±7
   días) y `vencidos`.
5. **La empresa se resuelve por `companies.id`**, pero el nombre ("Aseplus") también
   sirve de referencia.

---

## 7. Bugs reales que aparecieron en esta ronda

| Bug | Qué era | Cómo se encontró |
|---|---|---|
| `Exámenes por coordinating` | rótulo en inglés en el KPI strip | el test de cards v2, al adaptarlo a la vista nueva |
| `criado()` recursión infinita | **preexistente de 📦1144**: el test de cards v2 llevaba tiempo en rojo porque la muestra usaba `criado(...)` (mal escrito) y el "arreglo" era una función que se llamaba a sí misma | la batería global |
| la mordida del CJK era **vacía** | el ancla `const MOD = ` no existe → la mutación ni siquiera corría, y el archivo tenía CJK literal (prohibido) | el barrido CJK/EOL |
| el arrastre no movía la tarjeta | ver §6.1 | la app real por CDP |
| **la tabla tapaba al tablero** | `_renderEstados()` volvía a mostrar el panel de la tabla y a ocultar el del tablero, así que el botón "Tablero" no cambiaba nada en pantalla | la captura de la app real |

Todos quedan cubiertos por checks y mordidas del test propio.

---

## 8. Archivos tocados

| Archivo | Qué cambia |
|---|---|
| `main/gestion-humana-schema-sql.js` | `sel_aspirantes` + `sel_eventos` + 3 índices |
| `main/seleccion-seguimiento-bridge.js` | **NUEVO** · los 9 canales, las constantes del cap. 7.5, importador y exportador |
| `main.js` | registra el bridge nuevo |
| `preload.js` | expone los 9 métodos `sel*` |
| `modules/gestion-humana/seleccion/index.js` | **reescrito** · la vista de ST-09 |
| `modules/gestion-humana/seleccion/index.html` | la estructura del cap. 6.1 |
| `modules/gestion-humana/seleccion/index.css` | los estilos (solo tokens `--kair-*`) |
| `main/test-gestion-humana-seguimiento-seleccion.js` | **NUEVO** · el test propio |
| `main/test-gestion-humana-seleccion.js` | **reescrito** · la vista en jsdom |
| `main/test-gestion-humana-vistas-cards-v2.js` | adaptado: la vista de Selección ya no usa las cards v2 |
| `main/test-gestion-humana-dos-modulos.js` | el check 26 (el nav del módulo 1 ahora trae 5 vistas) |
| `index.html` | los sellos `?v=GH-20261202-st09` |

---

## 9. Cómo se verifica

1. **Test propio** (`test-gestion-humana-seguimiento-seleccion.js`): **139 checks + 15
   mordidas** — la base con sql.js, la vista con jsdom, y cada mordida rompe una pieza y
   debe poner el test en rojo.
2. **Test de la vista** (`test-gestion-humana-seleccion.js`): **40 checks + 8 mordidas**.
3. **Test de las cards v2** (adaptado): **23 checks + 8 mordidas**.
4. **Batería global**: 102 verdes / 0 rojos.
5. **Barrido CJK/EOL**: 0 problemas.
6. **App real por CDP**: con el fixture del Apéndice A, la tabla muestra las 7 filas con
   los KPIs 7/2/4/4; el tablero reparte las tarjetas **3 → 2, 4 → 1, 5 → 4** (exactamente
   la Tabla 15); el expediente pinta los 7 hitos de la línea de tiempo; el importador por
   el modal previsualiza "7 filas detectadas · 1 advertencias" y al importar da
   "0 creados · 7 actualizados · 0 omitidos" (idempotente, QA-02); el arrastre mueve la
   tarjeta a la columna de destino.
