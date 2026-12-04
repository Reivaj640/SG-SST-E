# 📦1159 · Lectura de certificados de aptitud médica: el formato nuevo de Comfamiliar Atlántico

> Ronda del 4 de diciembre de 2026. **Esto es solo el plan: no se implementó nada.**
>
> **Actualización (4-dic-2026, tarde).** El owner dijo *"procede con la implementación
> del plan"*, así que la ronda **quedó implementada y verificada** con las
> recomendaciones de §8: solo 3.1.4 · regla conservadora para el tipo de evaluación ·
> `MANEJO EPS/ARL` e `INCLUIR SVE` afuera (como hoy) · aviso de campos faltantes. El
> plan se conserva tal como se escribió; lo implementado se documenta en el cierre de
> la ronda.
>
> Insumo: un certificado real de **COMFAMILIAR ATLANTICO** (layout nuevo, 1 página) que el
> owner adjuntó. **No entra al repo y sus datos no se reproducen acá**: trae nombre, cédula,
> dirección, EPS/ARL y diagnóstico (datos personales y sensibles, Ley 1581).

---

## 1. Qué se pidió

*"agregar o actualizar el metodo para la interpretación de los certificados de aptitud medica
del personal, revisa el documento adjunto para que sepas como esta estructurado y poder
agregar la actualizacion en nuestro script en la app, busca el metodo o funcion que lo realiza
primero planifica y crea un plan para la integracion de este nuevo insumo para la app"*

Traducido a tres pasos: (1) encontrar el método que hoy lee estos certificados, (2) entender
cómo está estructurado el PDF nuevo, (3) entregar un plan. **Sin implementar.**

---

## 2. El método que lo hace hoy (ubicado y verificado contra el código)

| Pieza | Dónde | Qué hace |
|---|---|---|
| **El extractor** | `sgsst-electron-app/main/evaluaciones-medicas-bridge.js:398` — `extraerDatosCertificado(text)` | 8 campos: `trabajador, cedula, cargo, tipo, ips, fechaExamen, conceptoDb, recomendaciones` |
| El canal | mismo archivo, `470` — `evaluaciones-medicas:extraer-certificado` → `_handlerExtraer` (`425`) | lee el PDF, extrae y devuelve `{success, data}` |
| El texto del PDF | `sgsst-electron-app/utils/remisionUtils.js:27` — `extractTextFromPDF` (pdf-parse vía `pdfjs-shim`) | **la MISMA lectura de PDF que usa 3.1.6** |
| El consumidor | `modules/gestion-salud/evaluaciones-medicas/evaluaciones-medicas-v2.js:1105` — `rellenarDesdePdf(pdfPath)` | pre-llena **solo los campos vacíos** y avisa con un toast |
| Los catálogos | `evaluaciones-medicas-bridge.js:57` (`TIPOS_VALIDOS`) y `:61` (`CONCEPTOS_VALIDOS`) | lo que la base acepta |
| La validación | mismo archivo, `_validar` (`149`) | `tipo`, `fecha_examen` y `concepto` son obligatorios |
| El test | `main/test-evaluaciones-medicas-v2.js:274-310` (sección D, 📦768) | unidad del extractor con una muestra del **formato viejo** |
| El contrato | `sgsst-electron-app/AGENTS.md:811-821` (📦768) | "probado con Comfamiliar Atlántico", sello `EMO-20260918-v5-lectura-pdf` |

**Dos cosas que parecen el método y NO lo son** (verificado, §5.9):

- `sgsst-electron-app/utils/evaluacionPdfParser.js` — es del **SG-SST inicial** (Ministerio / ARL
  Res. 0312), no de certificados médicos. Descartado.
- `sgsst-electron-app/Portear/src/process_pdf_cli.py` — el extractor Python **no se invoca desde
  la app**: el único rastro en todo `*.js` es el docstring de `remisionUtils.js:3`. El extractor
  vivo es el portado a JS. No se toca.

---

## 3. Cómo está estructurado el PDF nuevo

Volcado con **la propia función de la app** (`RemisionUtils.extractTextFromPDF`): 1 página,
2 432 caracteres. Los valores reales van reemplazados por marcadores.

```
001 |COMFAMILIAR ATLANTICO|                        ← la IPS
003 |ORDEN Nº|
005 |<numero de orden>|
007 |Nit: <nit> Código De Habilitación: <codigo>|
009 |FECHA DE ATENCIÓN|                            ← rótulo SOLO, sin dos puntos
011 |Dirección: ... Teléfono: ...|
013 |<dd/mm/aaaa>|                                 ← la fecha llega 4 líneas después
015 |Email: ...|
016 |CONCEPTO MÉDICO OCUPACIONAL|                  ← título del documento
018 |TIPO DE EVALUACIÓN REALIZADA|
020 |X Ingreso Periódica programada Cambio de ocupación Retorno laboral
     Post incapacidad Egreso Seguimiento|          ← CASILLAS en una sola línea
022 |Departamento de la evaluación: ... Ciudad de la evaluación: ... Cargo: <CARGO>|
024 |1. DATOS DEL PACIENTE|
025 |PACIENTE: <NOMBRE> DOCUMENTO: CC <CEDULA>|    ← los dos datos en la MISMA línea
027 |FECHA DE NAC: <dd/mm/aaaa> EDAD: ... GENERO: ...|
029 |ESTADO CIVIL: ... ETNIA: ... DISCAPACITADO: ...|
032 |DIRECCIÓN: ... BARRIO: ...|
040 |EPS: ... AFP (pensiones): ... ARL: ...|
042 |2. DATOS DEL EMPLEADOR|
047 |3. EXÁMENES REALIZADOS|
057 |4. RECOMENDACIONES LABORALES|                 ← sin dos puntos
059-067 | <recomendaciones, dos párrafos> |
069 |MANEJO EPS/ARL: <texto>|
071 |INCLUIR SVE:|
072 |<texto>|
073 |6. CONCEPTO MÉDICO OCUPACIONAL|               ← con tilde, con numeral, sin dos puntos
074 |Concepto Médico: Sin restricciones para el cargo|   ← el valor en la línea siguiente
076-080 | bloque de firmas |
082 |Página 1 de 1|
```

**Lo que cambia respecto del formato que la app ya leía:** el rótulo de la fecha ya no lleva
dos puntos ni el valor en la misma línea; el tipo de evaluación pasó de un texto
(`Evaluación Ocupacional: Evaluación Médica de Ingreso`) a **casillas**; el nombre y la cédula
quedaron en la **misma línea**; las recomendaciones y el concepto ya no llevan dos puntos; y el
concepto se llama `CONCEPTO MÉDICO OCUPACIONAL` (con tilde) y su valor vive en otra línea con
un segundo rótulo (`Concepto Médico:`).

---

## 4. Diagnóstico campo por campo (medido, no supuesto)

Lo que devuelve **hoy** `extraerDatosCertificado` con el texto real del PDF:

```json
{ "trabajador":     "<NOMBRE> DOCUMENTO: CC <CEDULA>",   ← CONTAMINADO
  "cedula":         "<CEDULA>",                          ← ok
  "cargo":          "<CARGO>",                           ← ok
  "tipo":           "",                                  ← vacío
  "ips":            "<IPS>",                             ← ok
  "fechaExamen":    "",                                  ← vacío
  "conceptoDb":     "",                                  ← vacío
  "recomendaciones":"" }                                 ← vacío
```

**3 de 8 correctos · 1 contaminado · 4 vacíos.**

| Campo | Regex actual | Por qué falla |
|---|---|---|
| `trabajador` | `/PACIENTE\s*:\s*([^\n]+)/i` (`:404`) | Captura **hasta el fin de línea**: se come `DOCUMENTO: CC <CEDULA>`. En el formato viejo eso no pasaba porque el nombre cerraba la línea. |
| `cedula` | `/DOCUMENTO\s*:\s*([A-Za-z]{1,3})[\s.]*([\d.,]+)/i` (`:403`) | **Funciona.** |
| `cargo` | `/Cargo\s*:\s*([^\n]+?)…/i` (`:405`) | **Funciona** (`Cargo:` sí trae dos puntos). |
| `tipo` | `/Evaluaci[oó]n Ocupacional\s*:\s*…/i` (`:406`) | El PDF no dice "Evaluación Ocupacional": dice `TIPO DE EVALUACIÓN REALIZADA` + casillas. |
| `fechaExamen` | `/Fecha de atenci[oó]n\s*:\s*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4})/i` (`:407`) | Exige los **dos puntos** y la fecha **en la misma línea**. Acá el rótulo va solo y la fecha llega 4 líneas después. |
| `recomendaciones` | `/RECOMENDACIONES LABORALES\s*:\s*…/i` (`:408`) | El PDF **no trae los dos puntos**. |
| `conceptoDb` | `/CONCEPTO MEDICO OCUPACIONAL\s*:\s*([^\n]+)/i` (`:411`) | Exige sin tilde y con dos puntos. El PDF trae `6. CONCEPTO MÉDICO OCUPACIONAL` y el valor en la línea siguiente, con otro rótulo. |
| `ips` | primera línea del texto (`:419-420`) | **Funciona.** (Corrección: en una primera lectura del PDF con otra herramienta el título parecía la primera línea y supuse que la IPS se perdía; con el texto real de la app la IPS **sí** se detecta, porque el título está en la línea 016.) |

### 4.1 El defecto de fondo: el extractor no avisa

`_handlerExtraer` (`:435`) solo devuelve `FORMATO_NO_RECONOCIDO` cuando **no hay ni nombre ni
cédula**. Como la cédula sí se lee, hoy devuelve `success: true` y la vista pre-llena con el
nombre contaminado y muestra un toast **verde** de "Datos leídos del PDF".

`_validar` (`:149`) no lo frena: el nombre no está vacío y parece válido. **Es el único dato que
se guarda mal sin que nada lo detecte** — y ensucia el historial del trabajador y la búsqueda por
nombre.

Los otros 4 vacíos sí se notan, pero **tarde y sin causa**: `tipo`, `fecha_examen` y `concepto`
son obligatorios (`:162`, `:166`, `:167`), así que el botón de guardar se bloquea con un mensaje
genérico que no dice que el PDF no se pudo leer.

### 4.2 El bug latente que se destapa al arreglar el concepto

El mapeo actual (`:415`) trata **cualquier** texto con `RESTRICCIONES` como
`APTO CON RECOMENDACIONES`. El PDF nuevo dice `Sin restricciones para el cargo`, que es
exactamente la descripción que el catálogo de la vista usa para **APTO**
(`evaluaciones-medicas-v2.js:62`).

Si se arregla solo el rótulo y no el mapeo, el certificado quedaría clasificado como "Apto con
recomendaciones" — y `_validar` (`:172`) además exigiría recomendaciones, que vendrían vacías si
no se lee el bloque. **El orden de los chequeos importa: `SIN RESTRICCIONES` va antes que
`RESTRICCIONES`.**

---

## 5. Alcance

### Entra en esta ronda

1. `extraerDatosCertificado`: los 8 campos, **formato nuevo y formato viejo** (el viejo no puede
   romperse: su muestra ya vive en el test).
2. `_handlerExtraer`: devolver **qué campos no se pudieron leer**, para que la vista pueda
   decirlo.
3. `rellenarDesdePdf`: el aviso pasa de "lo que se llenó" a "lo que se llenó **y lo que falta
   revisar**".
4. Test propio con mordidas.

### No entra (y por qué)

- **3.1.6 Remisiones** (`utils/remisionUtils.js` → `extractDataFromText`). Es **otro** extractor
  (21 campos, 4 formatos) y hoy **falla seguro** con este PDF: devuelve `Fecha de Atención` vacía
  → `validateCriticalData` falso → `main.js:21149` responde `success: false` y
  `enviar-remision-v2.js:405` no avanza al paso 2 (solo avanza con `success && data`).
  🔴 **Ojo si algún día se toca:** ese guard mira **solo dos campos** (`No. Identificación` y
  `Fecha de Atención`). Arreglarle únicamente la fecha haría pasar el guard y el documento se
  generaría con `Concepto Medico: NINGUNO`, `Restricciones Laborales: NINGUNO` y `Cargo` vacío.
  **3.1.6 se arregla completo o no se toca**, y en su propia ronda (un concern por ronda).
- **El Python** `Portear/src/process_pdf_cli.py`: muerto en la app (§2).
- **`utils/evaluacionPdfParser.js`**: es del SG-SST inicial (§2).
- **El PDF del owner**: no entra al repo.

---

## 6. Cómo se leería cada campo (propuesta técnica)

| Campo | Regla propuesta | Si no se puede leer |
|---|---|---|
| `trabajador` | `/PACIENTE\s*:\s*([^\n]+?)\s*(?:DOCUMENTO\s*:|\n|$)/i` — no codicioso: corta en `DOCUMENTO:` o en el fin de línea. Cubre los dos órdenes (el formato viejo trae `DOCUMENTO :` **antes** de `PACIENTE:`). **Más una red de seguridad:** si el texto capturado trae `DOCUMENTO` o una corrida de dígitos, se descarta y queda vacío. | vacío + entra en `faltantes` |
| `cedula` | sin cambio | — |
| `cargo` | sin cambio | — |
| `tipo` | Buscar la línea que sigue a `TIPO DE EVALUACIÓN REALIZADA`; las 7 opciones conocidas en su orden; el marcador (`X`, `x`, `✓`, `☑`, `[X]`) tiene que ir **pegado** a la opción. Mapear: Ingreso→`Preingreso` (ya lo hace `_normalizarTipo`), Periódica programada→`Periódico`, Cambio de ocupación→`Cambio de Ocupación`, Retorno laboral→`Retorno al Trabajo`, Post incapacidad→`Post-Incapacidad`, Egreso→`Retiro`, Seguimiento→`Seguimiento`. | **0 marcadores o más de 1 → vacío. Nunca se adivina** (un `tipo` equivocado se guarda sin que nada lo frene y cambia el vencimiento y los indicadores) |
| `fechaExamen` | Rótulo `FECHA DE ATENCI[OÓ]N` con dos puntos **opcionales**; ventana acotada desde el rótulo hasta `1. DATOS DEL PACIENTE`, `FECHA DE NAC` o 400 caracteres (lo que primero ocurra); la **primera** fecha `dd/mm/aaaa` de esa ventana → `_fechaAISO`. **Nunca** "la primera fecha del documento": la de nacimiento está 14 líneas más abajo. | vacío + `faltantes` |
| `recomendaciones` | Rótulo `RECOMENDACIONES\s+LABORALES` con dos puntos opcionales; bloque hasta `MANEJO EPS`, `CONCEPTO M[EÉ]DICO` o `\d+\.\s*CONCEPTO`; **tope de seguridad** (N líneas, o hasta `FIRMA` / `Página`) para que un PDF sin `MANEJO EPS` no se trague el bloque de firmas. | vacío + `faltantes` |
| `conceptoDb` | Dos rótulos: `CONCEPTO M[EÉ]DICO OCUPACIONAL:?` y `Concepto M[eé]dico:`; el valor puede estar en la misma línea o en la siguiente no vacía. Mapeo **en este orden**: `NO APTO` → NO APTO · `APLAZADO` → APLAZADO · **`SIN RESTRICCIONES` → APTO** · `RECOMENDACIONES`/`RESTRICCIONES` → APTO CON RECOMENDACIONES · `APTO` → APTO · cualquier otra cosa → vacío. | vacío + `faltantes` |
| `ips` | Hoy funciona. **Mejora opcional y barata:** descartar como IPS las líneas que son rótulos (`ORDEN`, `NIT`, `FECHA DE ATENCIÓN`, `CONCEPTO`, `DIRECCIÓN`, `EMAIL`, `PÁGINA`), para que un PDF que empiece por `ORDEN Nº` no guarde "ORDEN Nº" como IPS. Hoy no rompe; evita el mismo tipo de dato malo silencioso mañana. | vacío + `faltantes` |

### 6.1 El contrato nuevo: cobertura

`_handlerExtraer` devuelve, además de `data`, la lista de campos que **no** pudo leer
(`faltantes`) o un `completo: false`. La regla de `FORMATO_NO_RECONOCIDO` sigue siendo la de hoy
(sin nombre **ni** cédula), porque con la red de seguridad del nombre un nombre contaminado ya
no llega a la vista.

### 6.2 El riesgo abierto del `tipo`

Solo hay **una** muestra, y la casilla marcada es **la primera** (`X Ingreso`). No se sabe cómo
sale el texto cuando la marcada es otra: podría ser `Ingreso X Periódica programada …`, podría
venir el marcador en otra línea, o podría ser un glifo distinto. Por eso la regla es
conservadora y **falla a vacío**. Ver la decisión 2 de §8.

---

## 7. La vista (lo mínimo)

- `rellenarDesdePdf` (`evaluaciones-medicas-v2.js:1150-1156`): el toast de hoy dice
  *"Datos leídos del PDF: \<nombre\> · nombre, cédula, cargo, IPS"*. Pasa a decir **qué se leyó y
  qué falta revisar**: *"Leí del PDF: nombre, cédula, cargo, IPS. Falta revisar: tipo de
  evaluación, fecha, concepto."*
- Si `conceptoDb` queda vacío, no se marca ninguna card de concepto (ya es así) y el aviso lo
  dice.
- Toca `evaluaciones-medicas-v2.js` → **sello `?v=`** en `index.html` (§5.3). Hoy el `.js`
  (línea 446) y el `.css` (línea 23) de este módulo llevan `EMO-20261128-v9-cards`; el token
  nuevo tiene que ser **distinto**, formato `?v=AAAAMMDD-descripcion`. (La regla de "el mismo
  token a propósito" es de la bandeja, no de este módulo: si solo se toca el `.js`, se sube solo
  ese.)
- Si al final **no** se toca la vista (solo el puente), **no hay sello que subir**: el puente
  corre en el proceso principal.

---

## 8. Decisiones que necesito del owner

1. **Alcance:** ¿solo 3.1.4 (recomendado) o también 3.1.6? — 3.1.6 hoy falla seguro y avisando;
   arreglarla es una ronda completa aparte (§5).
2. **Muestras para el `tipo`:** ¿pasás dos certificados más con **otra** casilla marcada
   (Periódica, Egreso…)? Sin eso, el `tipo` se lee solo cuando la marca es inequívoca y en el
   resto queda vacío para que lo elija el usuario. **Nunca se adivina.**
3. **`MANEJO EPS/ARL` + `INCLUIR SVE`:** ¿entran en el campo de recomendaciones o quedan afuera
   (como hoy)? Hoy se pierden; el `INCLUIR SVE` es información clínicamente relevante.
4. **El aviso de campos faltantes:** ¿querés que el toast diga qué no se pudo leer
   (recomendado), o preferís que siga diciendo solo lo que se llenó?
5. **Número de ronda:** el bump usó 📦1158 y Contratación quedó como 📦1159. Si esta ronda va
   primero, esta es **📦1159** y Contratación pasa a 📦1160.

---

## 9. Pruebas (con mordidas)

- **Test propio nuevo**: `sgsst-electron-app/main/test-evaluaciones-medicas-certificado-<n>.js`
  (nombre con `test-` al principio y el número al final, en `main/`, §7).
- **Muestra sintética** del formato nuevo, con nombre y cédula **ficticios** y declarados como
  ilustrativos. El PDF real no se commitea.
- **No regresión**: la muestra del formato viejo que ya vive en
  `test-evaluaciones-medicas-v2.js:283` tiene que **seguir pasando**.
- **Casos**: los 8 campos del formato nuevo · el nombre sin `DOCUMENTO` · la `X` en cada una de
  las 7 opciones · sin `X` → vacío · dos `X` → vacío · la fecha 4 líneas después · la fecha en
  la misma línea (formato viejo) · `FECHA DE NAC` no se confunde · `Sin restricciones` → APTO ·
  `Apto con recomendaciones` → APTO CON RECOMENDACIONES · `No apto` → NO APTO · `Aplazado` →
  APLAZADO · texto desconocido → vacío · recomendaciones sin dos puntos y con corte en
  `MANEJO EPS` · el tope de seguridad del bloque · una IPS que en realidad es un rótulo.
- **Mordidas** (§7.2, con el guard de mutante vacío y contando los vacíos aparte): sobre el
  código real del extractor, en memoria — quitar la rama `SIN RESTRICCIONES`, volver codicioso
  el nombre, abrir la ventana de la fecha, sacar el tope del bloque de recomendaciones, borrar
  la red de seguridad del nombre contaminado. **Cada una tiene que poner el test en rojo.**
- **Batería global**: `node tools/run-all-tests.js` desde `sgsst-electron-app` (corre con el
  Node de Electron), con el test del módulo en verde.
- **Barrido**: `node main/_barrido-cjk-eol.js` → 0 problemas (el plan y el test van en LF).
- **App real**: de punta a punta, adjuntando el PDF del owner en 3.1.4 y mirando el formulario
  pre-llenado y el toast (sin commitear el PDF).

---

## 10. Orden de trabajo

1. Confirmar las 5 decisiones de §8.
2. Conseguir las muestras para el `tipo`, si el owner las tiene.
3. Escribir el test propio **primero** (en rojo) — §9.
4. Implementar el extractor (formato nuevo + viejo) y el contrato de cobertura.
5. Ajustar el toast de la vista y subir el sello `?v=`.
6. Verificar: test propio, test del módulo, batería global, barrido CJK/EOL y app real.
7. Documentar (`Historial.md`, `sgsst-electron-app/AGENTS.md`, `sgsst-electron-app/BITACORA.md`)
   y **pedir el OK para commitear**.

---

## 11. Archivos que se tocarían

| Archivo | Qué cambia |
|---|---|
| `sgsst-electron-app/main/evaluaciones-medicas-bridge.js` | el extractor + el contrato de cobertura (LF, lo fija §5.4) |
| `sgsst-electron-app/modules/gestion-salud/evaluaciones-medicas/evaluaciones-medicas-v2.js` | el aviso de campos faltantes |
| `sgsst-electron-app/index.html` | el sello `?v=` del `.js` del módulo |
| `sgsst-electron-app/main/test-evaluaciones-medicas-certificado-<n>.js` | **NUEVO** · el test propio con mordidas |
| `sgsst-electron-app/main/test-evaluaciones-medicas-v2.js` | solo si hay que ajustar la sección D |
| `Historial.md`, `sgsst-electron-app/AGENTS.md`, `sgsst-electron-app/BITACORA.md` | el cierre de la ronda |

---

## 12. Lo que NO se hace en esta ronda

- No se implementa nada: esto es el plan.
- No se copia el PDF al repo ni se reproducen sus datos.
- No se toca 3.1.6 ni el extractor Python.
- No se bumpea la versión (§5.2: solo con frase explícita del owner).
- No se commitea nada sin la palabra del owner.
