# Plan — Certificados de aptitud de otra empresa (📦1160)

**Fecha:** 2026-12-04
**Estado:** IMPLEMENTADO y verificado (falta el OK del owner para commitear)
**Ronda:** 📦1160 · módulo 3.1.4 Evaluaciones Médicas Ocupacionales

---

## 1. El hallazgo

El owner preguntó qué pasaba si el trabajador del certificado **no es de la empresa
que está activa**. Al buscarlo en el código, el problema era peor que un aviso
faltante:

| Pieza | Qué hace |
|---|---|
| `main/evaluaciones-medicas-bridge.js` — `extraerDatosCertificado` | Lee 8 campos del PDF. **Ninguno era la empresa**: el "Empleador" que trae el PDF se ignoraba. |
| `main/evaluaciones-medicas-bridge.js` — `_handlerGuardar` | Guardaba con `empresa_id` = **la empresa activa**, no la del trabajador. |
| `evaluaciones_medicas_certificados` (tabla) | `empresa_id` = empresa activa. **No existía una columna para la empresa del trabajador.** |

El resultado: un certificado de un trabajador de otra empresa quedaba archivado
**como si fuera de esta empresa**, sin aviso y sin rastro. En 3.1.6 (remisiones)
el problema es aún más explícito: `remisionUtils.forceAfiliacion` pisa la
afiliación del PDF con la empresa que el usuario seleccionó.

Y el caso **ya estaba resuelto en otro módulo**: `medicion-ausentismo.js`
(📦1099/📦1100) tiene un modal "⚠️ Empresa Diferente" que dice *"El empleado X
pertenece a la empresa Y, pero usted está registrado en Z"*. Ese es el patrón a
seguir.

---

## 2. Las decisiones del owner

Preguntadas el 2026-12-04 con `ask_user`:

1. **¿Qué hace la app si el certificado es de otra empresa?** → *Avisar y bloquear
   el guardado.* (No "dejar guardar con confirmación": el owner eligió el corte
   seco.)
2. **¿Se guarda la empresa del trabajador?** → *Sí.* Nueva columna
   `empresa_trabajador` en la tabla de certificados.
3. **Orden** → commitear la 📦1159 y arrancar la 1160. (Commit `c32e1ecf`.)

---

## 3. Las dos fuentes y las reglas

El certificado se contrasta con **dos fuentes**, en este orden:

1. **La base de personal** (`base_personal`, que ya tiene `empresa_id` **y**
   `empresa_usuaria`) — es la fuente de verdad: dice en qué empresas está
   **registrado** el trabajador.
2. **El PDF** (la sección "2. DATOS DEL EMPLEADOR") — dice a qué empresa lo
   emite la IPS.

Las reglas, en el orden en que se aplican (`_resolverEmpresa`):

| # | Situación | Veredicto | ¿Se bloquea? |
|---|---|---|---|
| 1 | El PDF dice "Empresa usuaria (en misión)" y esa es la empresa activa | `ok` | No |
| 2 | La cédula está en la base de la empresa activa (o el trabajador está en **misión** con ella) | `ok` | No |
| 3 | La cédula está en la base de **otras** empresas | `otra_empresa` | **Sí** |
| 4 | No hay dato en la base y el PDF dice otra empresa | `otra_empresa` | **Sí** |
| 5 | No hay dato en la base y el PDF no dice nada | `no_registrado` | No (avisa) |
| 6 | No hay ningún dato | `sin_dato` | No |

**Por qué la base manda sobre el PDF:** la razón social que escribe la IPS
puede no coincidir con la de la app ("ASEPLUS" vs "ASEPLUS CARIBE S.A.S."), y
un trabajador en misión tiene dos empresas. Si la base dice que es nuestro, no
se bloquea: bloquear por un cambio de razón social sería un falso positivo en
cada renaming.

**El nombre se compara por tokens**, no por igualdad: sin tildes, sin NIT, sin
puntos, y sin las palabras que no distinguen una empresa de otra ("EMPRESA",
"SERVICIOS", "S.A.S."...). Se comparan tokens de **4+ letras**: "ASEL" y
"ASEPLUS" son distintas; "ASEPLUS" y "ASEPLUS CARIBE S.A.S." son la misma.

> La app **no guarda NIT** de las empresas (`companies` solo tiene `company_key` y
> `display_name`), así que la comparación por NIT no era una opción: el NIT del
> PDF no se copia a ningún campo.

---

## 4. Lo que se implementó

| Archivo | Qué cambia |
|---|---|
| `main/evaluaciones-medicas-bridge.js` | El extractor lee `empleador` y `empresaUsuaria`. Nuevo `_nombreEmpresa`, `_tokensEmpresa`, `_mismoEmpresa`, `_buscarEnBasePersonal`, `_resolverEmpresa`, `_sinPuntoFinal`, `_empresaDesdeRotulo`. Nuevo canal `evaluaciones-medicas:verificar-empresa`. `_handlerGuardar` **bloquea** con `EMPRESA_DISTINTA` y guarda `empresa_trabajador`. Nueva `MIGRATIONS_SQL`. |
| `modules/gestion-salud/evaluaciones-medicas/evaluaciones-medicas-v2.js` | `verificarEmpresa()` (pregunta al puente al leer el PDF y al escribir la cédula, con retardo de 500 ms), `pintarVeredictoEmpresa()`, `aplicarTonoLectura()`, el botón de guardar se **bloquea**, el detalle muestra "Empresa del Trabajador". |
| `modules/gestion-salud/evaluaciones-medicas/evaluaciones-medicas-v2.css` | La fila del veredicto se separa de las demás (y no deja línea si está vacía). |
| `main.js` | Aplica `EMO_CERT_MIGRATIONS_SQL` al abrir la base (la columna se agrega a las bases ya creadas). |
| `preload.js` | Expone `evaluacionesMedicas.verificarEmpresa`. |
| `index.html` | Sello `?v=` nuevo: `EMO-20261204-v12-empresa-trabajador`. |
| `main/test-evaluaciones-medicas-empresa-1160.js` | **NUEVO** · 46 checks con 8 mordidas. |

**El aviso va DENTRO del modal** (en la caja `.emo-kair-lectura`, fila
`--empresa`), no como toast flotante: es la misma decisión de la 📦1159.

**La fila nueva se identifica por clase y no por id**: el contrato de los **107
ids** del módulo no se toca.

### Qué valor queda guardado en `empresa_trabajador`

- Si el trabajador es **nuestro** (está en la base de la empresa activa), queda el
  nombre de la empresa activa: el registro ya se archiva bajo esa empresa y la
  columna no lo confunde con nadie.
- Si el trabajador es **de otra empresa**, queda el nombre de ESA empresa (la razón
  social que trae la base), que es justo el dato que faltaba.
- Si el trabajador está **en misión** con la empresa activa, queda la empresa
  activa y el aviso lo explica ("Está registrado como trabajador en misión de X"),
  porque el registro se archiva en la empresa activa y es lo coherente.

---

## 5. Lo que NO se hace en esta ronda

- **No** se arregla 3.1.6 (remisiones): su guard mira solo "No. Identificación" y
  "Fecha de Atención"; arreglarlo a medias haría pasar el guard y generaría
  documentos con `NINGUNO`. Se arregla completo, en su propia ronda.
- **No** se agrega un campo de empresa al formulario: el dato se muestra en la
  caja de lectura y se guarda solo.
- **No** se copia el PDF real del owner al repo ni se reproducen sus datos: las
  muestras de los tests son sintéticas.

---

## 6. Verificación

| Qué | Resultado |
|---|---|
| Test propio de la ronda | **46/46** (8 mordidas: 6 del puente + 2 de la vista) |
| Los 3 tests del módulo | 114/114 + 59/59 + 96/96 |
| Batería global | 203 tests, 199 verdes; los 4 "con fallos" son los **mismos de la 📦1159** (3 falsos rojos del runner + 1 real preexistente en `test-cache-bust-anexos-1083.js`, que solo lee `renderer.js` y `config-viewer.html`) |
| Barrido CJK/EOL | 9 archivos, 0 problemas, todos LF |
| **PDF real del owner** | `empleador` = "ASEPLUS CARIBE S.A.S" (sin el NIT), `empresaUsuaria` vacía, los 8 campos siguen leyéndose. Con la empresa activa "ASEPLUS" → `ok`; con "TEMPOSUM" u otra → `otra_empresa` |
| Maqueta visual | El aviso aparece **dentro** del modal, en tono rojo, y el botón "Guardar y Archivar" sale **apagado** (`opacity .55`, comprobado contra un botón de referencia) |

### Un bug que encontró el test

La primera versión comparaba nombres por token y **"EMPRESA DEMO" y "OTRA EMPRESA"
daban la misma empresa**: las dos tenían el token "EMPRESA". Lo detectó el test
propio (B2) y se corrigió con la lista de palabras vacías. Por eso el test
compara nombres que se parecen a propósito ("ASEL" vs "ASEPLUS").
