# Bitacora historica de K+AIR

Relato de bugs, incidentes, trampas y releases. No es un archivo de reglas: se busca con `grep`, no se lee entero.

Las reglas operativas viven en `AGENTS.md`.

## 🐗 El comentario que se cerraba antes de tiempo (📦1047, 2026-11-10)

### El botón "Enviar por correo" que estaba muerto y nadie veía

El botón de enviar la remisión por correo **no funcionaba ni en el instalador ni en
desarrollo**. No había ningún error visible: el usuario pretaba "no envía", y el log
del servidor de Google era el único que decía algo. La causa estaba en la cabecera
de `shared/env-loader.js`:

```js
/*  1. POR QUÉ NO ESTÁ EN `utils/`. `package.json` mete `**/utils/**` en
 *    `asarUnpack`: ...
```

El patrón de archivos `**/utils/**` **contiene `*/`**. Dentro de un comentario de
bloque, ese `*/` **cierra el comentario antes de tiempo**: todo lo que venía
después dejó de ser comentario y **se ejecutó como código**. La primera sentencia
que se ejecutó fue `utils/...`, que no está definido → `ReferenceError: utils is not
defined` **al importar el módulo**.

Y aquí está la parte que cuesta: **`node --check` pasa**. No es un error de
sintaxis; el archivo es JavaScript válido. El fallo solo aparece cuando alguien
**importa** el módulo. Por eso 2 494 tests en verde no lo cazaron: el test de
este repo (`main/test-email-env-931.js`) leía el archivo **como texto** y buscaba
cadenas. Buscaba el texto correcto en un archivo que al cargarse reventaba.

### La regla

1. **Un test que lee el archivo como texto no prueba que el archivo funcione.**
   Si el módulo se importa en runtime, el test tiene que **importarlo**
   (`require`) y afirmar que no lanza. El fix son **2 checks**:
   `shared/env-loader.js SE CARGA` y `utils/emailSender.js SE CARGA`.
2. **Dentro de un comentario de bloque no puede haber `*/`.** El fix fue
   **describir el patrón con palabras** ("la carpeta `utils/**`") en vez de
   escribirlo: el patrón completo, en el comentario, cerraba el comentario.
3. **El guard va en el build, no solo en el test.** `main/_verificar-credenciales-build.js`
   ahora **corta el build** si el cargador no carga: el síntoma ("error de Gmail que
   no menciona K+AIR") es el peor posible, porque el que lo ve es el cliente final.
4. **Un comentario no puede romper el archivo que documenta.** Si el archivo que
   se carga es el que explica por qué el archivo que se carga funciona, el
   comentario **es** código: un error de sintaxis ahí es un incidente de
   producción disfrazado de documentación.

### Lo que se hizo

`shared/env-loader.js` corregido (el `*/` del patrón se partió para que no cierre
el comentario); `main/test-email-env-931.js` ahora **carga** el cargador y el
sender (**33/33 OK**); `main/_verificar-credenciales-build.js` corta el build si
el cargador no carga. Verificado con un envío real por cada una de las 5 empresas
(TEMPOACTIVA, TEMPOSUM, ASEPLUS, ASEL, COOTRACOM): **5/5 OK**, cada uno con su
Message-ID.

## 🐗 Un escaneo de secretos que no distingue una huella de un token (📦1047, 2026-11-10)

### 46 "secretos" que eran mitades de hashes

Al barrer el árbol en busca de secretos, el patrón flojo `[a-z0-9]{32}` marcó **46
coincidencias**: **todas** eran **las mitades de hashes SHA-256 de 64 hexes**, que
son las huellas legítimas de los anexos. Un escaneo que no distingue lo que el repo
hace de lo que se busca produce un informe que **nadie puede usar** y que entrena
al equipo a ignorar el reporte.

### La regla

1. **Un escaneo se calibra contra los falsos positivos que produce.** Cada
   coincidencia se mira **una por una** y se clasifica: o es un secreto, o es una
   huella, o es prosa.
2. **La prosa castellana tiene 16 letras en 4 palabras.** "cada html sean byte",
   "solo esta capa deja" tienen exactamente la forma de una app password de
   Google. Por eso la regla de texto libre exige **delimitadores** (comillas,
   backticks) **y** al menos una letra que no aparece en las palabras
   corrientes (`k`, `q`, `w`, `z`).
3. **La regla precisa es la de ASIGNACIÓN**, no la de texto libre: un valor con
   forma de app password **asignado a un campo** que se llama `password`,
   `secret`, `token`, `clave` o `contrasena` es un secreto, y ahí no hay falsos
   positivos. Ahí es donde vivieron P11 y P12.
4. **El detector nunca imprime el valor.** Dice archivo, línea y regla: el log de
   un build no puede ser el lugar donde queda el secreto.

Lo que quedó: `main/detector-secretos.js` (las reglas) y
`main/test-secretos-1047.js` (**16/16**), hooked en
`main/_verificar-credenciales-build.js`: **el build se corta** si un secreto vuelve
a un archivo versionado.

## 🐗 El script que no miraba donde debía (📦930, 2026-10-22)

### El "nada que mover" que no significaba nada

La purga del rastro de prueba dejó un PDF huérfano en producción:
`storage/pdfs/originales/SIGN-2026-020330.pdf`, sin firma en la base. Para
recogerlo ya existía `scripts/cleanup-orphan-pdfs.js`, que **mueve** (nunca
borra) y deja un manifiesto con el SHA-256. En el servidor el script salía con
`BD no encontrada` y listo: exit 2.

La causa era una línea de rutas. El script tenía la base y el storage fijos al
layout local (`<app>/data/firma.sqlite`, `<app>/storage/pdfs`), y en
`kair-server` la base está en `/opt/kair-firma/data/` y el storage en
`/opt/kair-firma/storage/`: son **hermanos** de `app/`, no hijos. El mensaje
"nada que mover" no significaba que no hubiera nada: significaba que el script
no miró donde debía. Un script que no encuentra lo que busca **no puede
diferenciar "no hay" de "no miré"**.

El otro defecto era el hard-block: `NODE_ENV=production` exigía `--yes`, y el
`--yes` **mueve**. O sea, en producción no había forma de *ver* qué se iba a
mover sin hacerlo. Eso obliga a mover a ciegas, que es exactamente lo que un
script de archivo no debe.

### La regla

**El dry-run tiene que poder correr en producción.** Mover es escribir; un
dry-run que no escribe nada no es un riesgo, es la única forma de ver el
efecto antes de producirlo. Y **"nada que mover" no puede significar "está
limpio"**: si hay huérfanos fuera de la lista objetivo, el script tiene que
nombrarlos, o el que lo lee se lleva una seguridad que no existe.

Y las rutas de un script de operación salen **del entorno**, igual que
`src/config.js`: `DB_PATH` y `PDF_STORAGE_PATH`, resueltas contra la raíz del
servicio cuando son relativas.

### El detalle que casi no se ve: root y los archivos `-wal`

La base en producción está en WAL, y una base en WAL a la que no se le puede
crear el `-shm` **no se abre en solo lectura**. El plan B de siempre es abrirla
en modo normal, avisando: el script solo hace SELECT.

Ese plan B tiene una trampa: en modo normal, **SQLite escribe**, y como root
deja los archivos `-wal` y `-shm` con dueño root en el directorio de datos. El
servicio corre como `kairfirma` y ya no puede escribir en ellos. Un script de
solo lectura, mal escrito, **rompe el servicio que venía a limpiar**.

El plan B correcto: como root, **negarse** y pedir que se corra como el usuario
del servicio (`sudo -u kairfirma`). Los directorios que el script crea en el
archivo heredan el dueño del storage, para que después el servicio pueda
administrarlos.

### Lo que se hizo

`scripts/cleanup-orphan-pdfs.js` reescrito: rutas del entorno, `main(argv)` que
devuelve el código de salida (testeable sin spawns), dry-run permitido en
producción, **aviso** de los huérfanos fuera de la lista, manifiesto que
**acumula** entre ejecuciones del mismo día, escaneo de los cuatro árboles de
PDF (`originales`, `firmados`, `constancias` y `papel`) y el plan B de la base
blindado contra root. **23 tests** y **13 mutaciones verificadas**: degradar
las rutas al layout local, quitar el aviso, hacer que el dry-run mueva, quitar
el `readonly`, hacer que el manifiesto se pise — **las trece tienen que caerse y
caen**.

## 🐗 La tecla que el parser de Node no entregaba (📦929, 2026-10-22)

### El ESC que no hacía nada

El panel de firmas es un tablero de tres vistas: el tablero general, el panel de la
empresa y el detalle de una firma. La navegación es con flechas y con `Esc` para volver.
Instalado en el servidor, el owner probó que **`Esc` no lo devolvía**: el panel se
quedaba quieto.

No era el script: era **el parser de Node**. `readline.emitKeypressEvents` **no emite
ningún evento `keypress` cuando lo que llega es una ESC sola**. El parser ve el `\x1b` y
espera a ver si lo que sigue es una secuencia de escape (las flechas empiezan por `ESC [`);
si no llega nada más, no emite nada. Reproducido en Node v26:

```
ESC sola                  -> NINGUN keypress
ESC ESC                   -> NINGUN keypress
flecha arriba (ESC [ A)   -> ch=undefined name=up
Enter                     -> ch="\r" name=return
```

O sea: **la tecla "volver" era inalcanzable**, y ningún test lo podía delatar: el test
miraba `key.name === 'escape'`, un valor que el runtime jamás produce. El test pasaba con
la tecla inexistente.

### La regla

**Una tecla que el runtime no entrega no es una tecla: es un caso que no se puede probar.**
El parser de Node no es un traductor de teclado, es un reconocedor de secuencias ANSI, y
frente a una ESC ambigua su respuesta es "no sé qué es". Un TUI que dependa de `Esc` tiene
que **decodificar los bytes él mismo**: una ESC que no llega seguida de nada en 50 ms es
ESC; una ESC seguida de `[` u `O` es una secuencia.

### Lo que se hizo

`crearLectorTeclado()` decodifica los bytes a mano, y la lógica de navegación se movió a
`aplicarTecla()`, una función **pura** (no dibuja, no lee la base) para que "qué tecla abre
qué" se pueda probar sin terminal. Ese movimiento también sacó a la luz un bug que ningún
test cubría: el despacho de `--empresa` comparaba `opts.vista` donde debía comparar
`datos.vista`, así que caía al tablero general. Salió de **correr** el script, no de
leerlo.

## 🐗 El endpoint que se colgaba y nadie lo había probado (📦918, 2026-10-20)

### El router que no estaba montado

`POST /internal/admin/empresas` (y sus hermanos) existían en el código, con su
autenticación y su validación, y **no estaban en `makeApp()`**: el router de
empresas no se montaba en la app de pruebas. Lo que pasaba es que el handler
llamaba a `adminApiAuth` **sin invocarlo** (le faltaba el `()`), así que la
petición se iba por `next()` sin autenticación y el endpoint respondía… nada:
se quedaba colgado.

Nadie lo notó en meses de operación. Y no era un bug de una línea: era **un
router sin montar más un middleware sin llamar**, que se refuerzan. El test
que lo habría encontrado no existía porque el router no estaba en la app de
pruebas.

### La regla

**Un middleware que se usa sin invocar no es un middleware: es una línea
muerta que finge proteger.** Y **un router que no está montado en la app de
pruebas no se ejercita nunca**: no hay ningún rojo que lo delate, porque no
hay ningún rojo.

Las dos mitades se arreglan juntas: montar el router en `makeApp()` (y en
`server.js`, que es donde vive de verdad) **y** fixear el `adminApiAuth()`. Con
solo una de las dos, el otro defecto sigue ahí, invisible.

### Y el aviso general

El mismo día, el `GET /internal/admin/empresas` que sí estaba montado devolvió
un `500` con un error de sintaxis SQL: la consulta tenía `SELECT` **después**
del `WHERE`. Un `SELECT` que va después del `WHERE` no es un error de sintaxis
visible en el editor: es una frase que se lee bien y no compila. Lo que lo
delató fue un test que, por suerte, sí existía.

## 🐗 La tabla que nadie limpiaba, y el test que dependía del orden (📦919, 2026-10-20)

### El `resetDb()` que no conocía las tablas nuevas

La 9A agregó dos tablas: `gh_firma_medios_trabajador` y
`gh_firma_firmas_papel`. `resetDb()` limpia una lista **escrita a mano** de
tablas, así que las dos nuevas quedaron fuera.

El síntoma no fue un fallo: fue un **resultado falso**. El test pedía la firma
en papel de una solicitud nueva, la ruta veía que ya existía una fila para ese
`firma_id` y **devolvía la fila vieja** —la de un test anterior, con otra
solicitud y otro `id_solicitud`— y el test pasaba mirando el resultado
equivocado. La fila vieja tenía `estado: 'SOLICITADO'`, así que la aserción
"pedí el papel" era cierta… para otra solicitud.

Lo destapó el `UNIQUE (firma_id)` de la tabla de papel: la segunda llamada a
`papel.solicitar()` en la misma corrida devolvió la fila que ya existía, y el
`id_solicitud` de esa fila no era el de la prueba.

### La regla

**Cuando agregás una tabla, la limpieza entre tests es parte de la tabla.** La
lista de `resetDb()` es un contrato implícito: si la tabla no está en la
lista, el test que la usa hereda el estado del test anterior.

Y el detalle que cuesta: **el `UNIQUE` convierte el aislamiento en un
resultado incorrecto, no en un error**. Sin el `UNIQUE`, dos filas y el test
pasaba igual de contento mirando la primera. Con el `UNIQUE`, la fila vieja se
presenta como si fuera la nueva.

El mismo día pasó con el `D-02`: los `medios` que la Empresa declara se
registraban en la tabla de medios, que tampoco estaba en la lista de limpieza.

## 🐗 La regla nueva que se comió la prioridad del reenvío (📦921, 2026-10-20)

### El `resolveCorreoOtp` que decide por todos

El D-02 cambió **de dónde** se resuelve el correo del OTP: antes salía de
`resolveCorreo(signRequest)`, que prioriza la columna `correo_verificacion`;
después, `resolveCorreoOtp` le suma la regla del medio declarado.

El reenvío del OTP (`/api/sign/:token/resend-otp`) tenía su **propia**
resolución, con otra prioridad: primero el `correo_verificacion` del
**consentimiento**, y solo si no había, el de la fila. Ese orden estaba
documentado y había un test que lo fijaba.

El `resolveCorreoOtp` se aplicó encima y **lo sobrescribió**: el reenvío pasó
a usar el correo de la columna, y el test que fijaba la prioridad del
consentimiento se puso rojo.

### La regla

**Cuando cambiás de dónde se resuelve un dato, el que lo usaba con otra
prioridad ahora resuelve otra cosa** — y no falla con un error, falla con un
correo distinto. El síntoma es un test rojo de un flujo que nadie tocó, en una
ruta que "no debería verse afectada".

El arreglo fue el inverso del que se suele hacer: en vez de que el `resolve`
nuevo le ganara al viejo, el viejo **le pasa su resultado** al nuevo
(`resolveCorreoOtp(signRequest, null, correoBase)`). La regla del D-2 cambia
**el destino**, no **la prioridad de resolución**: son dos cosas distintas, y
mezclarlas hace que un cambio de destino se lleve por delante una regla que
nada tenía que ver.

## 🐗 El número que nadie cifraba, y el campo que se perdía en silencio (📦917, 2026-10-20)

### El 10.5(a) se cumplía para el trabajador y no para el representante

El numeral 10.5(a) dice que el número del documento de identidad "se conserva
únicamente [como] esa huella, no el número en texto claro". Para el **trabajador**
eso era cierto: el número se convertía en seudónimo y no se archivaba. Para el
**representante legal**, no: su número de documento se guardaba **en texto
claro** dentro de `representante_legal_snapshot`, y además la constancia
consolidada lo imprimía completo.

La primera reacción fue hashearlo, igual que al trabajador. Es la reacción
equivocada, y el owner la corrigió: el número del representante es **prueba de
la representación**. Puede necesitarse en una constancia o en un certificado de
existencia y representación legal, y una huella no se puede presentar como
prueba. **Se cifra, no se hashea**: AES-256-GCM, con la clave derivada por HKDF
del anillo de llaves, con el ámbito de la Empresa, y con la **versión de llave
dentro del sobre** para que rotar el anillo no vuelva ilegibles los números ya
cifrados.

### La ley de hierro que se rompió al cifrar: el hash se calculaba sobre el sobre

Cifrar el snapshot rompió la firma dual en un punto que no se vio venir. La
firma de la Empresa (el hijo) **se dispara al final del commit del
trabajador**, y para entonces el snapshot del padre ya está cifrado. La huella
de identificación del representante se calculaba con `sha256(numero)`, y el
seudónimo de su consentimiento con el mismo número. Con el snapshot cifrado,
ambos se habrían calculado **sobre el sobre**, no sobre el número: el
representante no habría podido identificarse en la mini-app, y la fila de su
consentimiento habría guardado la huella de un valor que no es el número de
nadie.

La regla que sale de ahí: **cuando se cifra algo que antes se hasheaba, hay que
buscar todos los que leían ese valor, no solo el que lo archivaba.** Los dos
lectores estaban a cuatro archivos de distancia del que escribía, y ninguno de
los dos tenía un test que fallara: la firma dual solo se probaba de punta a
punta, y el test no miraba la huella.

### El campo que la app mandaba desde hace meses y que nunca llegó a la base

`correo_empresa` es el canal de copia del **8.4**: sin él, la constancia sale
sin el correo de la Empresa. La app lo mandaba desde hace meses y **zod lo
eliminaba en silencio**: el esquema no lo declaraba, y un esquema sin `.strict()`
descarta lo desconocido sin decir nada. El dato se perdía en cada firma, y
nadie se enteró porque el contrato de la API lo daba por optional.

Encontrarlo fue efecto secundario de otra cosa: la **lista blanca** de
`metadata`. Con lista blanca, una clave que no está en la lista se **rechaza
con 400 nombrándola**. Ahí se vio que `correo_empresa` llevaba meses viajando
en el aire y cayendo al piso.

La trampa de la trampa: al declararla, el esquema la rechazaba, porque la app
manda `correo_empresa: ''` **siempre**, incluso cuando no hay correo. Con el
`.strict()` encima, **cada firma del site B caía en 400**. Una cadena vacía es
una ausencia de dato, no un dato inválido.

### Lo que el sistema no debe hacer para "ser más listo"

Para saber si un documento trae datos de salud, lo natural sería leerlo. Es
justo lo que no se puede hacer: **escanear el PDF es tratar el dato sensible
antes del consentimiento**. La inferencia es por **tipo de documento**, la
Empresa puede **subir** la clasificación pero nunca bajarla, y el aviso queda
**fijado al crear** (texto, hash y versión): si el aviso se compusiera en cada
visita, un cambio de redacción cambiaría lo que el Titular "aceptó" sin que
nadie lo notara.

### Lo que NO se tocó, y por qué eso también es una decisión

El bloque «Empresa que solicita tu firma» del **1.2** muestra la identificación
del representante legal **completa**, y esa no se tocó. Porque ese dato no viene
del snapshot de la firma: viene del **registro mercantil** que la Empresa cargó
en `gh_firma_empresas`. Lo que se cifra es el snapshot, que es lo que el cliente
declaró al pedir la firma. El texto legal aprobado manda, y cambiarlo es un
asunto del abogado, no del código.

Y una regla de proceso que sale de todo esto: **un dato que se deja de guardar
no es un dato que se dejó de exponer.** Las filas anteriores a la 8B siguen
guardando el número en claro. El script que las re-cifra existe y está probado,
pero **no se ejecuta**: es una migración de datos y depende de la Compuerta 0.

## 🐗 El token que el Acuerdo decía que no existía (📦916, 2026-10-19)

### La promesa del 3.6(e) y la copia que la desmentía

El numeral 3.6(e) del Acuerdo de uso dice que el token de acceso "se conserva
únicamente en forma de huella digital". El código cumplía la mitad: guardaba el
HMAC-SHA-256 con clave secreta (correcto) y además guardaba el token **cifrado**
con AES-256-GCM en `metadata._server_metadata.token_encrypted`, con un endpoint
interno que lo devolvía **en texto claro**.

Cifrado no es lo mismo que "no recuperable": con la llave, el token se
recuperaba. La promesa del Acuerdo era sobre la *forma* en que el dato existe,
no sobre si alguien con la base podía reconstruirlo. Y quien tenía la base y
la llave tenía un enlace de firma válido.

### Por qué la salida no fue "una excepción"

Había dos caminos y uno estaba descartado desde el principio: **declarar una
excepción en el texto** ("el token se conserva cifrado para poder recuperarlo").
Un Acuerdo es un documento con huella digital que no se modifica una vez
publicado: cambiarlo obliga a publicar una versión nueva y a romper las firmas
en curso. Un parche de texto que además dice "acá no cumplimos lo que dijimos
dos párrafos antes" no era un parche: era una admitidencia.

La salida fue un **mecanismo**: la rotación. Cuando la Empresa necesita el
enlace otra vez —el caso real es "perdió la respuesta de creación"— se emite
un token **nuevo**, se guarda su huella y se devuelve **una sola vez**. Los
anteriores siguen valiendo hasta su vencimiento, con un tope de tres vivos por
solicitud.

La regla que salió de ahí, y que aplica más allá del firmador: **cuando un
documento promete una propiedad del dato, el arreglo es un mecanismo que
cumple la promesa, no una salvedad que la explica.**

### Los tres consumidores que nadie había mirado

`getTokenForRecovery()` tenía tres llamadores, y **dos no necesitaban el
token**:

| Consumidor | Para qué usaba el token |
|---|---|
| `GET /internal/sign-requests/:id/link` | devolverlo (el caso legítimo) |
| `POST /internal/sign-requests/:id/resend-otp` | **encontrar** la solicitud, que ya tenía por id |
| Invitación al representante (firma dual) | **encontrar** la solicitud que acababa de crear |

Los dos últimos solo lo usaban como atajo para llegar a un registro que ya
tenían en la mano. Se rompió el primero (ahora responde 410 con
`rotacion_requerida`) y los otros dos se corrigieron por la vía que les
correspondía: el `resend-otp` trabaja sobre la solicitud, y la invitación al
representante usa el token que **está en memoria** en ese instante.

**La lección:** al cambiar una credencial, hay que auditar a todos los que la
leen, no solo al que la expone. Y hay que preguntarle a cada uno *qué necesita
de verdad*: si necesita el registro, pásale el registro.

### El tope de tres vivos, y por qué el sistema no revoca solo

La primera versión del tope revocaba por su cuenta el token más viejo para
poder emitir el cuarto. Es lo rápido, y es lo equivocado: **un enlace que
alguien ya tiene en el teléfono no se le rompe a escondidas**, y el que revoca
tiene que ser quien sabe que ese enlace se perdió.

Quedó así: al llegar al tope, `409 TOKEN_LIMIT_REACHED` con las emisiones
vivas, y `revocar_anteriores: true` para revocar y emitir en la misma
operación. Revocar es una decisión, y las decisiones tienen autor.

> **Esto fue así hasta el 23-oct-2026 (📦933) y ya no es.** El 3.4(c) de la v1.1
> exige que *cada* reemisión deje sin efecto el token anterior y que no haya
> más de un token vigente por solicitud: la reemisión revoca siempre, y
> `revocar_anteriores` quedó obsoleto. La lección de esta entrada tampoco era
> del todo correcta: la decisión de revocar no era solo de quien llama, era
> también del **Acuerdo**. Ver la entrada del 📦933 al final del archivo.

---

## 🐗 La tabla que no se podía limpiar, y la suite que dependía del orden (📦915, 2026-10-19)

### El síntoma

La 5B (la supresión de los datos vencidos) añadió la tabla `gh_firma_purgadas`
con triggers append-only: `UPDATE` y `DELETE` abortan, porque si la supresión
borrara su propio rastro no habría forma de demostrar qué se suprimió.

El efecto colateral: `resetDb()` —que borra las tablas entre tests para que
cada uno arranque de cero— **no podía borrar la lápida**. Los tests veían
lápidas de corridas anteriores y contaban de más.

### El arreglo que NO era el arreglo

El primer impulso era un `try/catch` alrededor del `DELETE` (el mismo patrón
que ya usaban las tablas de la 020). Eso **esconde** el problema: el `DELETE`
seguía fallando y la tabla seguía sin limpiarse, solo que sin quejarse.

El arreglo real tenía dos partes, y las dos ya existían en el repo:

1. **El trigger va en su propia migración** con `-- @skip-when-env test` —el
   patrón de la 020, que existe exactamente por esto. En producción se
   aplica; en el ambiente de test no, y por eso la limpieza sí funciona.
2. **La garantía se prueba contra el archivo real**, en una base de datos
   aislada, con un test de mutación que demuestra que **sin** el trigger la
   lápida sí se podría alterar y borrar.

### Lo que se estaba escondiendo debajo

Al arreglar el `DELETE` apareció el problema de verdad: las tablas de la
ventana de purga (migración 020) **no existen en el ambiente de test**, porque
esa migración tampoco se aplica ahí. Los servicios de conservación y supresión
las usan, así que los tests que los tocaban **dependían de que otro archivo de
test las hubiera creado primero**, en su `before`.

Eso significa que **reordenar los archivos de test rompía la suite**, sin que
nadie hubiera tocado el código de producción. Un bug de la suite que se
presentaba como un bug del servicio.

La garantía se movió al `resetDb()` compartido (`asegurarTablasPurga()` en
`tests/helpers.js`): ahora es idempotente, es barata (si la tabla existe no
hace nada) y **no depende del orden**.

**La lección:** cuando un ambiente salta una migración, las tablas que ella
crea **no se crean solas**. Si un test depende de ellas, la dependencia tiene
que estar en el helper compartido, no en el `before` de quien lo toque primero.

---

## 🐗 Cerrar el Capítulo I: lo que la norma NO exigía (📦905)

### La pregunta que dio origen a todo

El dueño preguntó si era obligatorio poner el domicilio de Gesstiar S.A.S. dentro del Acuerdo.
La respuesta intuitiva es que sí, porque un acuerdo de voluntades identifica a las partes. La
correcta resultó ser la contraria, y solo se encontró verificando.

El artículo que supuestamente regularía el contenido del acuerdo es el **2.2.2.47.2** del Decreto
1074 de 2015. Al buscarlo resultó ser **"NEUTRALIDAD TECNOLÓGICA E IGUALDAD DE TRATAMIENTO DE LAS
TECNOLOGÍAS"**, no una lista de requisitos de contenido. Los artículos 2.2.2.47.1 a 47.8 regulan
definiciones, neutralidad, requisitos de la firma, criterios de confiabilidad, elementos, atributos,
presunción y grado de seguridad. **Ninguno dice qué debe contener el acuerdo.**

Y aunque lo exigiera, poner el domicilio en el texto sería un error de diseño, no un cumplimiento:
el Acuerdo tiene huella y no se modifica una vez publicado. **Cada cambio de dirección obligaría a
publicar una versión nueva y a romper las firmas en curso con 409.** Congelar un dato que cambia en
la dirección de una calle dentro de un documento inmutable es un problema esperando.

La respuesta fue un numeral nuevo, el **1.5**, simétrico al 1.2: el 1.4 nombra al operador (dato fijo),
el 1.5 dice dónde están sus datos volátiles y **explica por qué no están en el texto**. Sin esa
explicación el numeral parece un hueco.

### Lo que destapó la auditoría del Capítulo II

Las tres citas del capítulo 2 están **correctas**, verificadas una por una en fuente oficial:
2.2.2.47.1 numeral 1, 2.2.2.47.7, el parágrafo del 2.2.1.1.9 y el 2.2.1.1.13 (este último lo
agregó el **Decreto 526 de 2021**, así que la referencia está al día).

El problema no es una cita mala. Es que el numeral 2.2 dice que el Acuerdo "se rige por el artículo
2.2.1.1.13" **sin enumerar los tres requisitos que ese artículo impone**:

1. La vigencia de la firma corresponde a la del contrato.
2. No tiene ningún costo para el trabajador.
3. Al finalizar la relación laboral el contrato firmado no pierde validez ni fuerza probatoria.

Los tres se cumplen hoy. Y esa es exactamente la parte incómoda: **se cumplen por inercia**. No hay
código que borre los PDF firmados porque nunca se escribió, no porque alguien decidió conservarlos.
Las únicas llamadas a `deletePdf()` están en el manejo de errores, limpiando PDF huérfanos cuando
una transacción falla.

Si mañana alguien agrega una "política de retención" y borra los contratos firmados al pasar cierto
tiempo, rompe el numeral 3 sin que nadie se entere. Lo que hoy se cumple por casualidad es una
obligación que nadie declaró. Por eso el capítulo II queda **auditado pero con redacción pendiente**:
falta desarrollar los tres requisitos y declarar la conservación del documento firmado.

El parágrafo del 2.2.1.1.13 apunta al **2.2.2.47.4**, que es el mismo de los dos criterios de
confiabilidad que el Capítulo III declara cumplir. El Capítulo II importa esa deuda sin verla venir.

### La corrección de proceso que vale más que los cambios

El Historial cerraba la jornada anterior con tres pendientes, y uno era **"publicar la v1.1 del
Acuerdo"**. El dueño lo corrigió: *no se puede publicar un texto que todavía se está revisando*.
Publicar no es una tarea atrasada, es la **consecuencia** de terminar la auditoría. Anotarlo como
deuda convertía una consecuencia natural en una culpa permanente, y hacía que el trabajo se
midiera contra un entregable arbitrario en vez de contra el criterio de fondo.

La lección para el Historial: una lista de pendientes que mezcla **acciones ejecutables** con
**consecuencias automáticas** se vuelve un semillero de culpa falsa. Las acciones van con responsable;
las consecuencias no.

---

## 🐗 El bloque de la empresa que solicita la firma, y tres cosas que solo se ven probando (📦904)

### 1. El hallazgo que justificaba todo el trabajo

El Capítulo I del Acuerdo hablaba de «la Empresa» en genérico, y el flujo de firma le mostraba al
trabajador un documento, un Acuerdo y tres casillas, **sin decir nunca en qué empresa estaba
firmando**. El único identificador que viajaba era `id_empresa`, que en la práctica es el NIT: un
código, no una identificación verificable.

La solución no fue meter el nombre y el NIT dentro del texto del Acuerdo. Si el texto llevara los
datos, cada empresa necesitaría su propia versión con su propia huella. La respuesta fue una tabla
`gh_firma_empresas` (uno por empresa, no por clave de API, porque una empresa puede tener varias),
un bloque en pantalla antes del PDF, y un **snapshot con huella propia** archivado en el
consentimiento.

El detalle que manda en todo el diseño: el bloque identifica a la **empresa que solicita la firma**,
no a K+AIR ni a su operador. El operador ya aparece en el capítulo 1.4. Confundir los dos fue el
error conceptual que casi se cometió, y se evitó porque el capítulo 1.4 ya existía.

### 2. La trampa: tres caminos abren el mismo modal

La primera versión del bloque se cableó en las dos funciones quePreparan el modal de
Configuración de Empresa. El dueño abrió el modal por el **tercer** camino —el botón «Nueva
Empresa»— y reportó que los botones de más y menos no hacían nada y que la caja de la vista previa
salía vacía.

Los dos síntomas eran el mismo bug: la función que ata los listeners es la misma que pinta la caja,
y esa ruta nunca la llamaba. Tres llamadas a `openLinkModal()`, un solo enganche. La corrección fue
mover el enganche **adentro de `openLinkModal()`**, que es el punto por donde pasan las tres rutas,
y dejarlo idempotente con un flag en `dataset`.

`_wireEscenarioUI()` tiene además un flag `stepperWired` justamente porque, al llamarla desde
varios sitios, sin guarda cada clic sumaría varias veces y el campo se desbordaría.

### 3. El bug más grave que salió de revisar el anterior

`agregarNuevaEmpresa()` limpiaba los campos viejos del formulario pero **no** los datos de firma
que ese mismo turno se habían agregado. Consecuencia: al crear una empresa nueva, el formulario
conservaba el NIT, el domicilio y los canales de la empresa anterior y se los guardaba como si
fueran suyos.

Es la ironía exacta de lo que se estaba construyendo: la función agregada para que el trabajador
viera con claridad quién le pedía firmar era la que filtraba la identidad de la empresa
equivocada. Todo form de alta tiene que limpiar todo lo que hay debajo del botón guardar.

### 4. El hueco en el propio chequeo de caracteres

Se colaron **caracteres árabes** (`U+064A U+0631 U+0627`) en una cadena de la Constancia, donde
debía decir «se le mostró». El barrido previo no los detectó porque solo buscaba CJK, cirílico y
hangul. El rango se amplió a árabe, hebreo, devanagari, tailandés y Hangul, y se pasó sobre los
20 archivos tocados: los 20 limpios.

La lección no es el carácter concreto: es que **el filtro de verificación era más estrecho que el
problema**. Un chequeo que solo mira tres scripts no es un chequeo.

### 5. Dos archivos con el mismo nombre NO son el mismo archivo

Al actualizar los documentos legales se vio que `sitio/anexo-encargo.html` y
`sgsst-electron-app/legal/anexo-encargo.html` eran el mismo documento en dos carpetas. Se
asumieron copias idénticas y se sobrescribió una con la otra: **15.651 bytes contra 14.420**.
Se perdieron ~1.200 bytes de contenido de la copia de `legal/`.

Se detectó comparando tamaños, se restauró con `git checkout` desde HEAD y se reaplicaron solo los
cambios puntuales. El diff final quedó en 40 inserciones y 45 borrados, que es lo que debía ser.

Antes de sincronizar dos archivos hay que **comparar su tamaño en HEAD**. Si difieren, no son
copias: son dos documentos que comparten nombre.

### 6. El nombre de la entidad

El cambio de JRFSoluciones a **Gesstiar S.A.S.** (doble `s`) se aplicó a 78 lugares en los seis
documentos legales y en el capítulo 1.4. El reemplazo textual dejó **puntos dobles**
(`Gesstiar S.A.S..`) donde el nombre cerraba oración: 6 corregidos a mano.

Los avisos de «pendiente de legalización» se sustituyeron por «por diligenciar». La diferencia no
es de forma: la entidad existe, lo que falta son datos de contacto. Un aviso que dice que la
empresa no está constituida, cuando sí lo está, es un aviso que hay que borrar.

---

## 🆕 Menú nativo de Electron oculto (Loop 47b, 📦579, v0.1.130)

La **Bandeja Integrada** (cliente Gmail integrado en K+AIR) sigue un patrón DIFERENTE al de las vistas de submódulos. En lugar de integrarse al sistema de vistas existentes, se carga como un **iframe aislado** dentro del header principal.

### Estructura de archivos
```
sgsst-electron-app/
├── renderer/bandeja-integrada/
│   ├── index.html          # UI principal
│   ├── app.js              # Toda la lógica (~3,400 líneas)
│   ├── styles.css          # BEM Gmail-style (~3,300 líneas)
│   ├── data.js             # D.ICONS (Lucide) + datos mock fallback
│   └── README.md           # Doc interna
└── (consumido desde renderer.js con iframe + cache-bust)
```

### Cómo se monta el iframe
En `renderer.js`, cuando el user hace click en el botón "Bandeja Integrada" del header:
```js
var bandejaIntegradaFrame = document.createElement('iframe');
bandejaIntegradaFrame.src = 'renderer/bandeja-integrada/index.html?v=' + currentVersion;
document.body.appendChild(bandejaIntegradaFrame);
```

**Cache-bust dinámico (`?v=N`):** cada vez que se cambia código de la Bandeja Integrada, hay que bumpear el `currentVersion` (actualmente en `v=695`) en `renderer.js` **línea ~1131** (verificado 2026-09; la referencia vieja "línea ~1044 / v=617" quedó obsoleta). Sin esto, el navegador cachea la versión vieja y no se ven los cambios.

### Comunicación iframe ↔ renderer principal
- **renderer → Bandeja**: `bandejaIntegradaFrame.contentWindow.postMessage({ type: 'bandeja-integrada-toggle' }, '*')`
- **Bandeja → renderer**: `window.parent.postMessage({ type: 'bandeja-integrada-back' }, '*')`
- **3 formas de salir de la Bandeja**:
  1. Botón "X" (toggle) en el header principal
  2. FAB "← Volver" flotante arriba a la izquierda
  3. Tecla `ESC` (con flag para evitar cierre accidental al escribir en inputs)

### Reglas específicas de la Bandeja Integrada
- **Coexiste con K+AIR Calendar**: NO lo reemplaza. Ambos funcionan en paralelo.
- **OAuth Gmail + SQLite cache**: el cache local está en `kair.db` (mismo archivo que usa el resto de la app).
- **BEM refactor 4 componentes**: `.email-row`, `.thread-header`, `.quoted-thread`, `.compose-panel` (con tokens CSS en `:root`).
- **Sin Tailwind**: el archivo `styles.css` NO debe tener `@import "tailwindcss"`. Si lo ves, elimínalo (causa `ERR_FILE_NOT_FOUND` en consola).
- **Patrón IIFE + window export**: igual que las vistas de submódulos, pero todo dentro del iframe.
- **SIEMPRE usar `getMailDisplayContact(mail)`** para resolver el "contacto visible" de un mail (línea 301). En **INBOX** es el `sender` (a quien respondés), en **SENT** es el primer item de `to_list` o `participants_list` excluyendo al user (el destinatario original, a quien le enviaste). **NUNCA** usar `mail.senderEmail` directamente para el "Para" del reply — en SENT eso es tu propio email, y el chip se trunca a 180px mostrando solo la primera letra ("m" o similar). Bug arreglado en v0.1.173 (📦701-fix12).
- **Permisos por usuario** (desde v0.1.175, 📦702): el acceso a la Bandeja Integrada se gatea con `users.bandeja_integrada_enabled` (default 0). El admin puede condicionar el acceso desde **Configuración > Gestión de Usuario** con el toggle "Acceso a Bandeja Integrada". **Admin global SIEMPRE forzado a `enabled: true`** por el backend (no se puede deshabilitar a sí mismo ni a otros admins). Los tokens de Gmail NO se ven afectados — siguen en `email_connections` por empresa.
  - **Visibilidad del botón en el header** (Step 5): el botón del sobre en el header se **oculta** para users sin acceso. Función `applyBandejaIntegradaVisibility(allowed)` en `renderer.js:1179` con fail-**CLOSED** (oculta si no se puede determinar). Se llama al cargar la app (oculta), después del login (chequea y aplica), y después del logout (oculta). El gate de `checkBandejaIntegradaAccess()` queda como defensa en profundidad. **NO usar fail-open acá** — si el chequeo falla, mejor ocultar que mostrar algo no autorizado.
- **Capacitaciones en el calendario requieren hora** (v0.1.175): el calendario de la Bandeja Integrada **solo muestra** las capacitaciones que tengan fecha **Y** hora persistida en el sidecar. Las que solo tienen fecha se excluyen del calendario pero siguen en el Listado del módulo Capacitaciones (la UI avisa con un toast al cargar el año).
  - **Persistencia de hora**: NO está en el Excel. La columna HORA del Listado es un `<input type="time">` en el modal de crear/editar (`capacitaciones-view.html:268`). Se persiste en `localStorage` con key `kair-cap-horas` (mapa `{nombreCapacitacion: 'HH:MM'}`) y se expone en `window.kairCapHoras` (getter) por `capacitaciones-logic.js:37`.
  - **Filtro del backend**: `main.js:5377-5380` en `_leerCapacitacionesDeEmpresa` — `if (!start || !end) { skippedNoHora++; continue; }`. Log: `[CAL-CAP] N eventos... (omitidas: Y sin nombre, Z sin fecha, W sin hora)`.
  - **Adapter del calendario**: `shared/kair-calendar-adapter.js:159-174` lee `window.kairCapHoras` (1ª opción) o `localStorage.getItem('kair-cap-horas')` (fallback). El fallback es importante porque el componente CapacitacionesComponent corre en un iframe y `window.kairCapHoras` del iframe no es accesible desde el adapter del parent.
  - **Para quitar la hora**: en el modal de editar, click 🗑️ al lado del input Hora → input se vacía → Actualizar → `_setHora(name, '')` borra la key del sidecar → cap desaparece del calendario.
  - **Bug latente** (no resuelto): `colDuracion` referenciada pero no definida en `main.js:5359-5363` → `durH` siempre queda en 2h. Afecta el `end` del evento.

- **Cumplido en Bandeja Integrada se desmarca solo ~60s después de marcar** (v0.1.176, 🐛 fix): bug visible del user donde el ✓ aparecía al marcar un `gcal-*` pero desaparecía ~1 minuto después en el `autoRefreshInterval`. La BD SÍ tenía el registro. **Causa raíz**: el adapter (`shared/kair-calendar-adapter.js`) SÍ construye un `cumMap` interno con los IDs `gcal-*` y enriquece su lista base con `cumplido: true` cuando hay match, **PERO el adapter NO incluye los eventos de Google Calendar en su lista base** — esos llegan DESPUÉS via `loadEventsFromGoogle()` (en `loadEventsFromIPC`) y se concatenan al `state.events` sin enriquecer → quedan con `cumplido: undefined` → `renderBigCalendar()` no muestra el ✓. **Fix en 3 archivos**:
  1. **`shared/kair-calendar-adapter.js:290`** — el adapter ahora expone el `cumMap` en la respuesta: `return { success: true, data: merged, cumMap: cumplidosMap }`. Cambio **backward-compatible**: el KairCalendar embebido (`kair-calendar.js:1380`) y KairAlerts (`kair-alerts.js:189`) solo leen `res.data` e ignoran el campo nuevo. Version bump 1.2.0 → 1.3.0.
  2. **`renderer/bandeja-integrada/app.js:1158`** (loadEventsFromIPC) — captura `var cumMapFromAdapter = (result && result.cumMap) || {}` después de `adapter.list()`.
  3. **`renderer/bandeja-integrada/app.js:1185-1198`** (loadEventsFromIPC) — después de obtener `gcalEvents` via `loadEventsFromGoogle()`, los enriquece con `cumplido: true` si su `id` está en el `cumMapFromAdapter`. Funciona porque los IDs de Google (`gcal-...`) matchean los `evento_id` que devuelve el bridge `eventos-cumplidos:listar`.
  - **Fix complementario** (era parte del problema raíz): `eventos-cumplidos-bridge.js:180-186` — el UPSERT ahora incluye `empresa_id = excluded.empresa_id` (antes solo actualizaba `cumplido_en` y `nota`, así que si el frontend pasaba `empresaId=null` después de un valor real, el registro quedaba con `empresa_id=NULL` y la query `WHERE empresa_id = 'X'` nunca matcheaba). `eventos-cumplidos-bridge.js:99-122` — migración one-shot en `_ensureSchemaMigrated` que infiere la empresa del prefijo del `evento_id` para los NULLs (`SUBSTR + INSTR`, idempotente). `_refreshCumplidosEnCalendario()` huérfano del 📦694-fix4 ahora se llama desde el handler de marcar cumplido (`app.js:2278-2286`) como defensa en profundidad.
  - **Patrón cross-project a recordar** (guardado en agent memory): cuando un adapter/componente calcula un enrichment (cumMap, colorMap, etc.) para su lista interna, **EXPONER ese enrichment en la respuesta** si hay OTROS consumidores (Google, sync, otros módulos) que también quieren enriquecer. Si no se expone, los demás consumidores duplican lógica o quedan sin enrichment. **Firma recomendada**: `return { success, data, derivedMaps }` en vez de `return { success, data }`. El cambio es backward-compatible: los callers que no necesitan el enrichment simplemente ignoran el campo nuevo.

### Cómo extender la Bandeja Integrada
1. Modificar archivos en `renderer/bandeja-integrada/`
2. Bumpear cache-bust en `renderer.js` (línea ~1131: `?v=N+1`, hoy `?v=695`)
3. Si agregás un IPC handler nuevo en `main.js`, exponerlo en `preload.js`
4. Si agregás un módulo SQLite nuevo, actualizar `main/email-schema-sql.js` + `main/email-db.js` + `main/email-sync.js`
5. NO commitear sin autorización explícita del usuario

---

## 🆕 Update UX completo (Loop 1-10, 📦581, v0.1.131)

A partir de **v0.1.131** el sistema de actualizaciones de K+AIR se rediseñó completamente siguiendo el patrón Claude/opencode: **no invasivo, footer-anchored, discoverable solo si hay update**. 10 loops de iteración visual con el user.

**Componentes**:

1. **Botón-dot en el footer** (`#footer-update-btn`) — al lado de `#app-version`. Dot de 8px con 3 estados visuales:
   - **OCULTO** (atributo `hidden`): al día, no hay ruido visual
   - **AZUL con pulse** (`.footer-update-available`): hay update disponible
   - **VERDE con halo** (`.footer-update-ready`): update descargado, listo para reiniciar
2. **Dropdown anclado al dot** (`#kair-update-dropdown`) — `position: fixed` en el body, abre HACIA ARRIBA del dot del footer. Header azul claro (#e8f0fe), 2 botones de acción (Reiniciar / Más tarde) + link "Ver información de versión". Z-index 500001 (escapa del `isolation: isolate` del header).
3. **Modal "Información de actualizaciones"** (`#kair-update-modal-overlay`) — user-invoked, abre con el link del dropdown. Badge de estado con dot animado, grid con versión instalada / última versión / última verificación / canal, botón "Buscar actualizaciones ahora" con feedback de "Buscando…".
4. **Panel "Actualizaciones" en Configuración** — pestaña "Acerca de la App". Grid con la misma info + 6 estados (idle / checking / not-available / available / downloaded / error) + botón de check manual + botón "Reiniciar e Instalar".
5. **Disclaimer "Se instalará al cerrar la app"** — al lado del dot del footer, solo visible cuando hay update. Cambia a "Lista para reiniciar" cuando está descargado.
6. **Release notes desde GitHub API** — IPC handler `get-release-notes` en `main.js` con cache de 1h, render en formato monospace con scroll interno en el modal.

**Cambios de arquitectura**:

- **Toasts invasivos removidos**: `notifyAvailable()`, `notifyDownloaded()`, `updateProgress()` ahora son no-ops (solo loguean). El UI muestra el dot del footer en su lugar. `notifyError()` se mantiene (errores merecen notificación).
- **Botón del header eliminado**: se quitó `<button id="header-update-btn">` del header y 200+ líneas de CSS legacy. La versión ya está en el footer, no tiene sentido duplicarla.
- **Dropdown positioning con footer como referencia**: el cálculo usa el `top` del `#app-footer` (no el del dot) y setea `max-height` dinámico. Si el contenido es más grande, hace scroll interno en el body. Fix del bug donde el dropdown invadía el footer.

**Archivos modificados**: `index.html`, `styles.css`, `renderer.js`, `main.js`, `preload.js`, `components/config/config-viewer.html`, `assets/js/update-notifications.js`.

**Tests**: 158/158 OK en `main/test-fixes-loop48.js`.

**Para validar visualmente**:

```js
// Simular el dot azul (update disponible)
const b = document.getElementById('footer-update-btn');
b.hidden = false;
b.className = 'footer-update-btn footer-update-available';
b.click();  // abre el dropdown anclado arriba del dot
```

## 🎨 Footer minimalista: solo en pantalla de inicio, blanco sobre Vanta (📦701-fix9, v0.1.171)

A partir de **v0.1.171** el footer negro con copyright y versión se quitó de la app principal y de la Bandeja Integrada. Ahora solo aparece en la pantalla de inicio (splash + login + selección de empresa) flotando sobre el Vanta con texto blanco.

### Patrón de implementación con CSS `:has()`

El selector original `.vanta-fullscreen #app-footer { display: none; }` **NUNCA funcionó** porque la clase `vanta-fullscreen` se aplica a `.main-container` (sibling del footer, no ancestro). Por eso veías el footer negro en la app principal — la regla de ocultarlo nunca matcheó.

**Solución con `:has()` (selector moderno, soportado en Electron 37 / Chromium 118+):**

```css
/* Default: footer oculto en la app principal */
#app-footer {
  display: none !important;
}

/* Cuando #app tiene un descendiente con vanta-fullscreen, mostrar el footer */
#app:has(.vanta-fullscreen) #app-footer {
  display: flex !important;
  position: fixed !important;
  bottom: 0 !important;
  left: 0 !important;
  right: 0 !important;
  z-index: 50 !important;
  background-color: transparent !important;
  color: rgba(255, 255, 255, 0.85) !important;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5) !important;
  padding: var(--spacer-sm) var(--spacer-lg) !important;
  justify-content: space-between !important;
  border-top: none !important;
}
```

**Por qué `:has()`** en vez de modificar el JS:
- `vanta-fullscreen` se togglea en 7 lugares del `renderer.js`
- Con `:has()` desde el padre común (`#app`), una sola regla CSS cubre los 7 casos
- Cero cambios al JS = cero riesgo de regresión

### Reglas para IAs que extiendan el patrón

1. **Usar `:has()` para elementos siblings del que togglea la clase**: cuando una clase se aplica a un elemento y querés afectar a sus siblings, `:has()` desde el ancestro común es la solución CSS-only.
2. **`text-shadow` siempre en texto sobre fondos variables**: el Vanta es animado, el color cambia. Sin text-shadow el texto blanco se pierde en zonas claras. Usar `text-shadow: 0 1px 3px rgba(0, 0, 0, 0.5)` para legibilidad consistente.
3. **`position: fixed` + `bottom: 0` para elementos que overlay contenido**: el footer sigue en el DOM, pero con `position: fixed` no toma espacio en el flow y overlay el contenido (el Vanta en este caso).
4. **Trade-off del update dot**: el dot de updates vivía en el footer. Al ocultarlo, perdimos el indicador visible. Sigue accesible desde Configuración > Acerca de la App. Si querés re-ubicarlo (botón flotante, header), es un cambio pequeño.

### Bandeja Integrada — patrón más simple

Para la Bandeja Integrada (que es un iframe con su propio scope), la solución fue más simple porque no hay selector de padre:

```css
/* renderer/bandeja-integrada/styles.css */
.kair-footer {
  display: none !important;
}
```

El HTML y el JS no se tocaron — el DOM se sigue actualizando (`#footer-events-count`, `#footer-company`, `#footer-view`), solo se oculta visualmente. Si querés recuperarlo, comentás la línea y todo vuelve a funcionar.

## 🆕 Release flow automatizado (📦585, v0.1.131+)

A partir de **v0.1.131+** el flujo de release está automatizado. Antes había que acordarse de hacer `git tag` + `git push origin <tag>` antes de correr `electron-builder --publish=always`, y si se olvidaba, GitHub devolvía **422 "Published releases must have a valid tag"** y el release quedaba roto con assets huérfanos.

### `scripts/release.ps1` (7.6 KB)

Ejecuta el flujo completo de release en 7 pasos. **El paso crítico es el 5: `git push origin v<version>` ANTES del build** — eso es lo que evita el 422.

```powershell
# flujo completo (con tests):
.\scripts\release.ps1

# flujo sin tests:
.\scripts\release.ps1 -SkipTests
```

**Pasos del script**:

1. **Pre-checks** — Verifica `GH_TOKEN` en environment, branch actual = `Dev-Pc` (configurable con `-Branch`), working tree limpio (advierte y pide confirmación si hay cambios).
2. **Tests** (opcional) — Corre `main/test-fixes-loop48.js` si existe. Falla rápido si hay tests rotos.
3. **`git push origin Dev-Pc`** — Sube los commits pendientes al remoto.
4. **Crea tag `v<version>` local** — Lee la versión de `package.json`. Si el tag ya existe local, pregunta si lo borra.
5. **`git push origin v<version>`** ← **EL PASO QUE EVITA EL 422**
6. **Verifica visibilidad del tag en GitHub** — Hace `GET /repos/{owner}/{repo}/git/refs/tags/{tag}`. Si no está visible, espera 5s.
7. **`npx electron-builder --win --publish=always`** — Build completo. Si falla, llama a `fix-release.ps1` automáticamente.

### `scripts/fix-release.ps1` (7.8 KB) — Fallback

Si `electron-builder` falla (típicamente por timeout al subir el `.exe` de 264 MB), `release.ps1` llama automáticamente a este script. También se puede correr manual:

```powershell
# Usa la version de package.json:
.\scripts\fix-release.ps1

# Version especifica:
.\scripts\fix-release.ps1 -Version 0.1.133
```

**6 pasos del fix**:

1. **Verifica archivos locales** — `.exe` y `.blockmap` en `dist/`. Falla si no existen.
2. **SHA512 + latest.yml** — Calcula el hash real del `.exe` local y regenera `dist/latest.yml` con el formato que espera `electron-updater`.
3. **Obtiene o crea el release** — `GET /repos/{owner}/{repo}/releases/tags/v{version}`. Si no existe, lo crea.
4. **Borra assets huérfanos** — Recorre los assets existentes y borra los que tienen el nombre viejo (`sgsst-electron-app-setup-*`).
5. **Sube assets con curl** — `.exe`, `.blockmap`, `latest.yml` con `& curl.exe -X POST` directo a `uploads.github.com`. Cada upload muestra OK/FAIL.
6. **PATCH name + body** — `PATCH /releases/{id}` con el nombre `v{version}` y un body minimalista con link al CHANGELOG.

### Bugs del fix manual que el script ya corrige

Durante los intentos manuales de v0.1.131/132/133 descubrimos 2 bugs en el shell scripting que el script ya tiene arreglados:

1. **Regex glotona**: `"\?.*$"` se comía el `}` final del `upload_url`, dejando `assets{` que curl rechazaba como "Bad hostname". **Fix**: usar `\{[^}]*\}` (una sola pasada, no glotona).
2. **PowerShell wildcard**: `"$uploadBase?name=..."` se parseaba como `"$uploadBase?` (variable con 1 char extra) + `name=...` porque `?` es wildcard. **Fix**: delimitar con `{}` → `"${uploadBase}?name=..."`.

### Cero impacto en runtime

Los scripts son **solo para el build pipeline**, no se importan en la app. `package.json` no los referencia. Se pueden commitear al repo sin riesgo.

## 🆕 Menú nativo de Electron oculto (Loop 47b, 📦579, v0.1.130)

A partir de **v0.1.130** la barra de menú nativa de Windows (File / Edit / View / Window / Help) ya **no se muestra** por defecto en la app. Comportamiento idéntico a Discord, Slack, VSCode:

- **Modo DESARROLLO** (`npm start`): menú OCULTO por defecto. Aparece temporalmente al presionar la tecla **Alt** (comportamiento estándar de Windows). Útil para acceder a Reload, DevTools, etc. sin saturar la UI.
- **Modo PRODUCCIÓN** (app empaquetada con `.exe`): menú OCULTO TOTAL. Ni siquiera aparece con Alt. La app se ve limpia, sin elementos del sistema operativo que el cliente no necesita.

### Implementación

- **En `main.js` BrowserWindow**: `autoHideMenuBar: true` (opción NATIVA de Electron).
- **En `main.js` `app.whenReady()`**: bloque condicional `if (app.isPackaged) { Menu.setApplicationMenu(null); }` que en producción lo oculta TOTALMENTE.
- **Import necesario**: `const { ..., Menu } = require('electron');` (la línea 3 de main.js ya lo incluye).

### Reglas para IAs que extiendan la app

- **NO cambiar el comportamiento** sin preguntarle al usuario. El patrón está validado y funciona bien.
- Si necesitás exponer un menú custom (ej. para una feature de debug), usá `Menu.buildFromTemplate([...])` y `Menu.setApplicationMenu(menu)` — pero **solo en modo dev** (`if (!app.isPackaged)`).
- Los atajos de teclado del menú nativo (F12, Ctrl+R, Ctrl+Shift+I) **siguen funcionando** aunque el menú esté oculto, porque Electron los mantiene registrados internamente.

---

## 🆕 Seguimiento de Incapacidades con SQLite (📦701+705+706+702+703+704, v0.1.166-170)

A partir de **v0.1.166** el submódulo 3.3.6 (Medición del Ausentismo por Causa Médica) tiene un **flujo completo de seguimiento de incapacidades (PRIC)** que respalda los datos en SQLite (kair.db) en paralelo al Excel legacy PRI.xlsx. Se entregó en 5 iteraciones:

### Evolución por versión

| Versión | Commit | Foco |
|---------|--------|------|
| v0.1.166 | `📦701` | **FASE 1**: schema SQLite + bridge IPC. Tabla `seguimiento_incapacidad_caso` (~80 cols, UNIQUE empresa+cedula+fechas) + `seguimiento_incapacidad_registro` (FK CASCADE). 6 handlers: `guardar`/`listar`/`obtener`/`eliminar`/`exportarExcel`/`exportarTodos`. Sincronización bidireccional SQLite ↔ Excel con botón "Exportar a Excel" desde la UI. |
| v0.1.167 | `📦702+703+704` | **FASE 2+3**: banner BD con 4 estados visuales (is-unsaved/saved/exported/error), lista de casos en BD con badges, auto-hide header después de 30s de inactividad. |
| v0.1.168 | `📦701+705+706+fix3+4+5` | **Bugfixes críticos**: schema con columnas duplicadas (origen_dx2/dx3 en 2 secciones), error "[object Object]" al guardar, búsqueda primero en BD, tabla refleja seguimientos nuevos, estado actualizado, botón Siguiente inteligente (considera secciones atenuadas), mapeo de IDs reales del HTML, alias de export en el bridge. |
| v0.1.169 | `📦701+fix6+fix7` | **Informe PRI**: casos de BD incluidos con sus seguimientos (query separada a `seguimiento_incapacidad_registro WHERE caso_id = ?`). Mapeo: fecha en `colIdx[seguimiento N]`, descripción en `colIdx + 1` (columna adyacente sin header). Timezone fix en `formatDate` (YYYY-MM-DD + T00:00:00 para local). `determinarEstadoCaso` considera el caso de BD. |
| v0.1.170 | `📦701-fix8` | **Cédula display vs BD**: normalización en 2 capas (renderer + bridge) para que la query matchee siempre. Lección: cualquier query de BD con cédulas/documentos del display debe normalizar antes. |

### Estructura de archivos clave

```
sgsst-electron-app/
├── main/
│   ├── seguimiento-incapacidad-bridge.js  # 6 handlers IPC + schema SQL
│   └── db-instance.js                     # Singleton de la BD
├── preload.js                             # Expone window.electronAPI.seguimientoIncapacidad
├── modules/gestion-salud/ausentismo/
│   ├── medicion-ausentismo.js             # Renderer: flujo completo de seguimiento
│   └── informe-pri-builder.html           # Informe PRI (incluye casos de BD)
└── main.js                                # get-pri-seguimiento-data con casos de BD
```

### Patrón del bridge IPC (6 handlers)

```js
// 1. Schema SQL (idempotente, en try/catch)
const SEG_INC_SCHEMA_SQL = `CREATE TABLE IF NOT EXISTS seguimiento_incapacidad_caso (...)`;
const SEG_INC_REG_SCHEMA_SQL = `CREATE TABLE IF NOT EXISTS seguimiento_incapacidad_registro (...)`;

// 2. Helpers de transformación
function _aplanarCaso(caso) { /* frontend JSON → DB row */ }
function _expandirCaso(row, regs) { /* DB row → frontend JSON anidado {trabajador, incapacidad, pric, ...} */ }

// 3. Handlers
ipcMain.handle('seguimiento-incapacidad:guardar', (event, { empresaId, data }) => _handlerGuardar(empresaId, data));
ipcMain.handle('seguimiento-incapacidad:listar', (event, { empresaId }) => _handlerListar(empresaId));
ipcMain.handle('seguimiento-incapacidad:buscarPorCedula', (event, { empresaId, cedula }) => _handlerBuscarPorCedula(empresaId, cedula));
// ... + obtener, eliminar, exportarExcel
```

### Reglas para IAs que extiendan el flujo

1. **Patrón "tabla principal + tabla de detalles"**: `seguimiento_incapacidad_caso` (1 fila por caso) + `seguimiento_incapacidad_registro` (N filas con FK CASCADE). NO asumas que el caso tiene un array embebido de seguimientos — query separada.
2. **Patrón "Excel column header + adyacente sin header"**: el Excel legacy tiene `SEGUIMIENTO 1` en col N y la descripción en col N+1 (sin header propio). Al mapear de BD a Excel, setea por índice directo: `newRow[colIdx[seguimiento N]] = fecha` y `newRow[colIdx[seguimiento N] + 1] = descripcion`. Verifica `idxDesc < totalCols` antes de escribir.
3. **Patrón "defense in depth en 2 capas"**: cualquier input de display que vaya a query de BD debe normalizarse TANTO en el renderer (caller) COMO en el bridge (handler). La cédula display `1,044,392,755` no matchea con la BD `1044392755` — `.replace(/,/g, '').replace(/\./g, '').trim()` en ambos lados.
4. **Patrón "YYYY-MM-DD nativo en backend"**: el `formatDate()` del renderer espera ISO o Date nativo. Si mandas DD/MM/YYYY retorna "Invalid Date". El backend SIEMPRE envía YYYY-MM-DD, el frontend formatea para display.
5. **Patrón "sección ya capturada"**: cuando un caso ya tiene datos guardados, marcar `seccion1YaCapturada = true` para bypass de validación al reabrir. Caso nuevo → sección 1 (capturar), caso existente → sección 2 (continuar seguimiento).
6. **Patrón "botón Siguiente inteligente"**: considerar no solo "es la última sección" sino "hay siguiente VISIBLE (no atenuada)?" para el caso seguimiento simple.
7. **Patrón "exportar alias largo + corto"**: cuando se importa con destructuring, exportar TANTO el nombre largo COMO el corto (`registerSeguimientoIncapacidadHandlers: registerHandlers`) para evitar `undefined` cuando hay inconsistencia.
8. **Patrón "validar schema con Python sqlite3 antes de integrar"**: el bug del schema con columnas duplicadas pasó 2 versiones porque el try/catch silenciaba el error. Verificar el schema con `python -c "import sqlite3; ..."` antes de mergear.
9. **NO commitear sin autorización explícita** del usuario. "procede" = SOLO autoriza hacer cambios de código. "dale/OK/commit/perfecto" = autoriza commit. "realiza solo el commit" = autoriza commit sin push. "pushea y procede con el release" = push + bump + release.

---

## 🧪 Tests smoke (en `main/test-*.js`)

Desde v0.1.120, el proyecto tiene **tests smoke** en `sgsst-electron-app/main/test-*.js` que validan que los cambios no rompen nada.

**OJO — hay dos grupos:**
- Los `test-fixes-loopN.js` / `test-compose-bem.js` (históricos, 📦 de la Bandeja vieja) **están en
  `.gitignore`** (no se commitean).
- Los de la Bandeja Integrada premium **SÍ se commitean** (van con el cambio): `test-bandeja-premium-v2.js`,
  `test-firma-imagen.js`, `test-bandeja-toolbar-compacta.js`, `test-bandeja-paginacion.js` y
  `test-bandeja-paginacion-funcional.js`.

### Archivos de test
| Archivo | Checks | Qué valida |
|---------|--------|------------|
| `test-compose-bem.js` | 58 | BEM refactor 4 componentes (email-row, thread-header, quoted-thread, compose-panel) |
| `test-fixes-loop1.js` | 18 | 5 fixes visuales del loop 1 (hover fecha, word-break, quote, "para: —", chip "Recibidos") |
| `test-fixes-loop2.js` | 20 | Features 4-7 (adjuntos, firma, badge N mensajes, auto-refresh) |
| `test-fixes-loop3.js` | 11 | Badge N mensajes + auto-refresh 5 min |
| `test-fixes-loop4.js` | 14 | Operadores de búsqueda con chips visuales |
| `test-fixes-loop5.js` | 14 | 4 fixes visuales Gmail-style del loop 5 (body limpio, email no cortado, "hace X horas", chip) |
| `test-fixes-loop6.js` | 4 | 2 errores runtime (m is not defined + tailwindcss) |
| `test-fixes-loop7.js` | 8 | 3 mejoras visuales del preview de Z.ai (avatar 32px, sort, footer) |
| `test-fixes-loop8.js` | 10 | 3 ajustes de la imagen objetivo (para plano, 1 de N, weekday) |
| `test-bandeja-premium-v2.js` | 42 | Migración premium v2 (📦752): topbar, KPI cards, sidebar, capa CSS y contrato DOM |
| `test-firma-imagen.js` | 88 | Firma con imagen (📦753): MIME en línea, `cid:`, adjuntos, cupo de Gmail, no-leídos, respuesta rápida |
| `test-bandeja-toolbar-compacta.js` | 50 | Toolbar compacta (📦754): 1 fila de acciones + fila de carpetas, menú "Más", fix del helper `el()` |
| `test-bandeja-paginacion.js` | 48 | Paginación (📦755): esquema, sync `append`, scroll infinito, botón "Cargar más", fixes del cupo |
| `test-bandeja-paginacion-funcional.js` | 22 | **FUNCIONAL** (📦755): páginas sin solaparse, contador, `page_token` y ventana de fechas — contra SQLite real |
| `test-skeleton-encaje.js` | 26 | Encaje del esqueleto (📦756): compara radio/borde/padding/gap/alto del esqueleto contra las tarjetas reales, en los 7 homes y en el submódulo Mantenimiento |
| `test-chart-overflow.js` | 20 | El gráfico no se sale de su tarjeta ni deforma su texto (📦757+📦758): sin alto/ancho en línea, sin `preserveAspectRatio="none"`, sin texto dentro del dibujo, los 7 homes usan `.kair-bar-chart` + `.kair-chart--flow`, y cache-bust |
| `test-grafico-se-ve-bien.js` | 39 | Los gráficos se ven bien (📦758): **EJECUTA el código real** de los 7 homes con un DOM mínimo y verifica el HTML producido (porcentajes de cada barra, textos, filas) + las reglas CSS que impiden que se pisen |
| `test-evaluacion-inicial-premium.js` | 43 | Evaluación Inicial del SG-SST — ronda anterior (📦759): conserva las verificaciones de que el modo oscuro cubra `dark` Y `dark-legacy` y de que NO vuelva el CSS global inyectado desde el `.js`. Lo específico del rediseño v2 lo cubre el test de abajo |
| `test-evaluacion-inicial-v2.js` | 64 | Evaluación Inicial del SG-SST v2 (📦761): **EJECUTA la vista real** con un backend simulado y verifica la estructura del diseño nuevo (barra superior, pestañas, 3 indicadores clicables, medidor SVG, PHVA, los 5 modales), el adaptador `findings → estándares`, que los planes se guarden y se borren contra la base, el modo oscuro en los DOS atributos y el contrato con `renderer.js` |
| `manual-test-evaluacion-inicial-bootstrap.js` | 22 | **Necesita ventana: `npx electron main/manual-test-evaluacion-inicial-bootstrap.js`.** Choque con Bootstrap (📦761): monta el módulo con `bootstrap.min.css` cargado y **mide la geometría** del modal contra la ventana (que no quede `position: fixed`, que no se estire a todo el alto, que quede centrado y con su ancho de 420px) y que las tarjetas no hereden el fondo de la librería. Usa la copia local `main/_bootstrap-5.3.0.min.css` para no depender de la conexión |
| `test-evaluaciones-medicas-v2.js` | 85 | Evaluaciones Médicas Ocupacionales v2 (📦762): valida el **puente de base** (nombre, cédula, tipo, concepto, fechas y la regla de "Apto con recomendaciones" — todo ANTES de tocar la base), la **construcción** del módulo (clases prefijadas `emo-`, 107 ids del contrato, marcado balanceado, todos los selectores bajo `.emo-scope`, tokens fuera de `:root`), el **registro en la app** (los 4 puntos del patrón puente + `renderer.js` + **que la hoja esté linkeada en `index.html`**) y la **regla legal** de la renovación (certificado nuevo enlazado al anterior). Verificación visual: `npx electron main/_preview-emo.js` |
| `test-archivo-retencion-premium.js` | 50 | Archivo y Retención en premium (📦760): **EJECUTA la vista real** y verifica el adaptador de campos contra la forma exacta del backend (que el Tipo salga de los 4 booleanos, que la hoja se lea de `hojaOrigen`, y que el payload mande `disposicion` y no `disposicionFinal`), la estructura nueva, la edición en línea, el guardado masivo, los `type` del puente y el modo oscuro en todos los bloques |
| `test-mapeo-estructura-863.js` | 36 | Contrato del mapeo de estructura (📦863, Fase 0 del plan de 5 fases): **EJECUTA `Portear/src/map_directory.py` de verdad** contra un fixture temporal y parsea el stdout completo (si no hay Python, ese bloque se omite con un check aclarado); `root`/`structure.path` absolutos, `structure.name`, `subdirectories` como **dict** con las carpetas del fixture como claves; el pipeline (`map-directory` → `execFilePromise(pythonPath, [pythonScriptPath, directoryPath])` → `JSON.parse(stdout)` → `getPython()` → `config-viewer` → `preload`); y las dos consumidoras **extraídas y ejecutadas** (`searchInStructure`, `formatStructureForLog`). **A propósito NO chequea** `checksum`, `files[]`, `file_count`, indentado ni `scan_date`: las fases 2/3/4 los sacan. En 📦864 (Fase 1) el pipeline pasó a `execFilePromise(pythonPath, [...], { maxBuffer: 64 MB, timeout: 30 min })` y el test sigue 36/36: los invariantes fueron escritos para sobrevivir a las 5 fases |
| `test-mapeo-estructura-865.js` | 15 | Velocidad del mapeo de estructura (📦865, Fase 2 del plan de 5 fases): verifica en el **código** de `Portear/src/map_directory.py` (con `soloCodigoPy()`, que quita comentarios y docstrings para que el comentario que documenta la eliminación no dispare el guard) que **NO** existan `hashlib`, `_calculate_checksum` ni el campo `'checksum'`, que SÍ se use `os.scandir` y NO `os.walk`/`rglob`, que `scan_date` salga con `datetime.now().isoformat()` (no `null`), y que los errores de lectura se reporten; en `main.js`, los límites `maxBuffer: 64 MB` y `timeout: 30 min`; y una **corrida real** contra un fixture temporal (JSON parseable, `scan_date` ISO dentro de 48 h, búsqueda profunda de cualquier clave `checksum` en toda la salida, semántica de symlink con omit si la máquina no tiene permiso). **Prueba de mordida**: los 6 checks de cambio FALLAN contra el código de HEAD (con hashlib) y PASAN contra el nuevo; los 3 checks guardia pasan en ambos. Escrito para sobrevivir a las fases 3/4 (no chequea `files[]` ni indentado) |
| `test-mapeo-estructura-866.js` | 20 | Tamaño del mapeo de estructura (📦866, Fase 3 del plan de 5 fases): verifica en el **código** de `Portear/src/map_directory.py` (con `soloCodigoPy()`) que **NO** se emitan `files[]`, `file_count`, `dir_count` ni `indent=2` en el `json.dumps`, que los errores de lectura vayan a `stderr` (`file=sys.stderr`) para que el stdout siga siendo JSON puro en una línea (requisito de la Fase 4), que **SÍ** sigan `total_files`/`total_folders` (llenados con el contador de módulo `_contador`, reiniciado en `map_directory()` — los consumen `renderer.js:7158/7160` y `main.js:4337/4338`), y que `formatStructureForLog` siga guardando `if (node.files)`; más una **corrida real** contra un fixture temporal (stdout en UNA sola línea, JSON parseable, misma forma de claves contractuales `root`/`structure.name`/`path`/`subdirectories` dict, sin claves `files`/`file_count`/`dir_count` en los nodos, `total_files`/`total_folders` numéricos coherentes). **Prueba de mordida**: los 8 checks de cambio FALLAN contra el código de HEAD (con `files[]`) y PASAN contra el nuevo; los 12 checks guardia pasan en ambos. Escrito para sobrevivir a la Fase 4 (no chequea `stderr` ni progreso) |
| `test-mapeo-estructura-867.js` | 44 | Progreso real del mapeo de estructura (📦867, Fase 4 del plan de 5 fases): verifica en el **código** de `Portear/src/map_directory.py` (con `soloCodigoPy()`) que exista `_avisar_progreso()` con `time.monotonic()`, umbral de 0,25 s, formato `[PROGRESO] archivos=%d carpetas=%d`, `flush=True`, **nunca** `file=sys.stdout`, y que haya las tres llamadas (forzada de arranque dentro de `map_directory`, amortiguada en la recursión, forzada justo antes de `print(json.dumps`); que **stdout siga siendo un único `print(json.dumps(structure`** (contrato de la Fase 3). En `main.js` (con `soloCodigo()`, un stripper de comentarios que respeta strings — un replace con regex no sirve: el código tiene URLs con `//`) que `execFilePromise` ya no sea un `promisify(execFile)` pelado y cuelgue `.child`, que se lea `child.stderr`, que se envíe por `mapeo-progreso` con `archivos`/`carpetas` numéricos, con guard de `event.sender.isDestroyed()`, y que **NO** se hayan perdido `maxBuffer: 64 MB` ni `timeout: 30 min` de la Fase 1; en `preload.js` que `onMapDirectoryProgress` se suscriba al canal y **devuelva la función de baja**; en `config-viewer.html` que la copia "10-60 segundos" ya no exista, que exista `mapping-progress`, que la vista se suscriba, pinte `progreso.archivos`/`progreso.carpetas` y **suelte el listener en los tres caminos de salida**. Más una **corrida real** contra un fixture (stdout parseable y en UNA línea, sin `[PROGRESO]`; stderr con líneas bien formadas, la primera forzada `0 y 0` y la última cerrando con los totales reales contados aparte en JS) y un **bite test**: el mismo script con el progreso redirigido a stdout debe dejar de producir un JSON parseable. **Prueba de mordida**: 11 mutaciones (sin `.child`, `promisify` pelado, sin guard `isDestroyed`, progreso a stdout, sin `timeout`, preload sin baja, "10-60 segundos" de vuelta, un camino sin soltar, sin `flush`, `time.time()` en vez de `monotonic`, canal mal escrito) — **las 11 hacen caer al menos un check** |
| `test-google-oauth-868.js` | 57 | Credenciales de Google **de la app**, no del usuario (📦868): verifica que exista `shared/google-oauth-config.js` (fuente real, versionada) con `available` **derivado de que existan las DOS** credenciales —no un flag manual que pueda mentir—, que el `client_secret` es **NECESARIO**: el endpoint de canje de Google responde `client_secret is missing` cuando falta, y **no** se debe usar `clientAuthentication = 'None'` porque esa librería entonces omite el secreto y Google lo rechaza; además que los handlers de OAuth escriban en `sendLog` (con `console.error` un fallo del canje no deja rastro en `main.log` y no hay forma de diagnosticarlo); que el aviso de "faltan credenciales" del log juzgue con el **mismo criterio que `available`** (si no, gritaba en el log mientras `available` decía que todo estaba bien), que `google-auth.js` lo use y que el `.env` haya quedado como **override** (`process.env.X || oauthConfig.x`), que NO se haya quedado solo con `process.env` (el bug original), y que el puerto/`redirect_uri` salgan del config. En `main.js`: que el guard esté en la línea del `if (!googleAuth.available)` y **antes** de `startAuth()` —se localiza con `match` y no con `indexOf`, porque el comentario del guard también nombra `googleAuth.available` y una mutación que lo movía pasaba inadvertida—, que no abra el navegador, y que el detalle vaya a `sendLog`; que `google-oauth:status` exponga `available`. En `config-viewer.html`: que la vista guarde `available`, lo consulte antes de ofrecer el botón, y lo esconda si no puede funcionar. **CHECKS INVERTIDOS** (§7.3: invertir, no borrar): NINGÚN mensaje al usuario puede contener `.env`, `GOOGLE_OAUTH_CLIENT_*`, "OAuth", "flow", "tokens", "instalación", "código de autorización" ni el error crudo de Google —para eso toma los literales de `onGmailConnectClick` y **excluye los que van a `console.**, porque antes el mensaje iba directo al `alert` y el extractor no veía nada—; y que el error crudo no se concatene al `alert`. Además lee el **grafo de carga real** (los `<script src>` de `index.html` y `bandeja-integrada/index.html`, 140 scripts) para afirmar que la única ruta viva es la vista de Gmail y que `calendar-operations.js` sigue muerto (está entre los 12 huérfanos de `AGENTS.md:2549`; este paquete cayó en esa trampa y revirtió su cambio). **Prueba de mordida**: 21 mutaciones (volver a `process.env` solo, quitar el override, quitar `available`, `available` manual, guard movido, sin `sendLog`, botón ofrecido igual, jerga de vuelta, error crudo de vuelta, `available` fuera del status, `.env.example` diciendo obligatorio) — **las 11 hacen caer al menos un check**. Complemento fuera del repo: prueba funcional de la cadena con `process.env` vacío (15/15) |

> **Validación de integración (fuera del repo):** se extrajeron y ejecutaron el wrapper
> `execFilePromise` y la regex del listener **tal como están en `main.js`**, contra
> `map_directory.py` real sobre un fixture de 2.500 archivos — 15/15. Las muestras de progreso
> llegaron a los 81 ms y 114 ms, **antes** de que el proceso terminara (125 ms). Eso prueba lo
> que ningún check por forma puede probar: que el `stderr` se escucha **en vivo** y no llega
> bufferizado junto con el resultado. Un fixture local tarda ~125 ms, así que solo da 2 muestras
> (arranque y cierre); con una carpeta real en Drive, que tardó 1.241 s, daría ~5.000. Sigue
> sin decidir si entra al repo como test.

**Nota:** el total puede variar si se agregan o quitan tests. Correr los del módulo que se toca antes de commitear.

### ⚠️ Tests FUNCIONALES: se corren con Electron, no con `node`
`better-sqlite3` está compilado para el ABI de Electron, así que un test que abra la base con `node`
a secas falla con `ERR_DLOPEN_FAILED`. Hay que correrlo con el Node de Electron:
```powershell
env:ELECTRON_RUN_AS_NODE=1; npx electron main/test-bandeja-paginacion-funcional.js
```
(`ELECTRON_RUN_AS_NODE=1` ejecuta Electron como Node puro: sin ventana, sin GPU, sin problemas de sandbox.)


### Patrón de test
Cada test sigue el mismo patrón:
```js
const fs = require('fs');
const path = require('path');
const appPath = path.join(__dirname, '..', 'renderer', 'bandeja-integrada', 'app.js');
const appSrc = fs.readFileSync(appPath, 'utf8');

const checks = [];
checks.push({ name: 'JS: feature X existe', ok: /patron regex/.test(appSrc) });
// ... más checks

// Reporte
var failed = 0;
checks.forEach(function (c) { /* ... */ });
process.exit(failed === 0 ? 0 : 1);
```

### Cómo correr los tests antes de commitear
```powershell
cd sgsst-electron-app
node tools/run-all-tests.js            # la suite completa: 111 tests
node tools/run-all-tests.js sidebar    # filtro por substring
node main/test-bandeja-sidebar-850.js  # uno solo
```
> 📌 **Corregido 2026-10-03.** Esta sección mandaba correr `test-fixes-loop$i.js`, que ya no existen.
> El runner real es `tools/run-all-tests.js`: descubre por **regex de nombre** `/^test-.*\.js$/` y solo
> en `main/`. Los 30 tests de `tests/` **no los ve nadie**.
>
> ⚠️ El runner parsea el `N/M OK` del stdout por regex. Si un test no lo imprime, lo cuenta como verde.
> Por eso el formato de salida no es opcional.

### Reglas
- **SIEMPRE** agregar un test nuevo cuando se implemente una feature (incrementar el contador)
- **SIEMPRE** correr los tests antes de commitear
- **NO** commitear si algún test falla (investigar y arreglar primero)
- **Nombre:** `test-<slug>-<paquete>.js`. El número al final, `test-` al principio (obligatorio para el discovery).
- Los tests son **estructurales** (validan invariantes leyendo el código), no de GUI. **No hay tests de
  Playwright ni de Electron real**; lo más parecido es levantar un contexto `vm` con DOM mínimo.
- **Para trabajo de UI, el patrón `checks[]` no alcanza.** Casi todo lo que se rompe es un texto que dejó
  de estar, y eso es trivial de "probar". El estándar de UI es factorizar como
  `evaluar(htm, css, js) -> {f, n}` y llamarlo con **mutaciones en memoria**, con tres guards:
  normalizar a LF antes de mutar, contar los **mutantes vacíos** por separado, y verificar
  `mut(x) !== x` antes de culpar a un check. Ejemplos canónicos: `main/test-bandeja-sidebar-850.js`
  (48 checks, 20 mutantes) y `main/test-bandeja-chip-851.js` (16 checks, 10 mutantes).
  Reglas completas en `PROMPT.md` §7.2 y en las lecciones de mutation testing al final de este archivo.
- **Cuando borras algo, invierte los checks que lo afirman; no los borre.** Un check borrado es un hueco.
  Si varios checks lo afirman, invierte **todos**: si no, reintroducir el código sin el markup pasa verde.
- **No hay lista de tests preexistentes en código.** Para afirmar que un fallo es preexistente hay que
  **probar que también falla en HEAD limpio** y decirlo con esas palabras.

---

## 🔍 Workflow de auditoría visual (v0.1.120+)

Cuando el usuario pide una **auditoría visual** (compara una imagen objetivo con el código actual), seguir este workflow:

### Pasos

1. **Recibir la imagen objetivo** (screenshot, URL de preview, o descripción)
2. **Comparar con el código actual** de la Bandeja Integrada:
   - Render del detail (thread grouping, header, recipients, action icons)
   - Render de la lista (avatars, sender, subject, snippet, time, attachments, labels)
   - Estado de los correos (unread, read, selected, hover)
   - Filtros y ordenamiento
   - Footer / versión
3. **Listar las diferencias** en una tabla priorizada:
   - 🔴 Críticos (rompen la apariencia)
   - 🟡 Importantes (no coincide con objetivo)
   - 🟢 Nice to have (mejoras menores)
4. **Aplicar fixes priorizados** con prefijos descriptivos (`🎨 audit:`, `📧 audit:`, `🐛 fix:`, `📚 docs:`)
5. **Agregar test smoke** que valide cada fix (en `main/test-fixes-loop<N>.js`)
6. **Commitear** con mensaje que liste los cambios

### Ejemplo: `🎨 audit(objetivo): 3 ajustes para coincidir con imagen objetivo`
- 3 cambios: "para:" como texto plano, "1 de N" dinámico, "Dom" weekday
- 1 commit: `89bbf28`
- 1 test: `test-fixes-loop8.js` (10 checks)
- Si el user no está conforme: `git revert 89bbf28` → commit `1fd5c0f`

### Skills útiles para auditorías
- `ui-ux-pro-max` — Análisis de diseño con base de datos de patrones UI
- `code-reviewer` — Review de confianza para validar que los fixes son correctos
- `code-simplifier` — Simplificar el código de los fixes sin perder funcionalidad

---

## 📦 Skills de opencode-power-pack (instalados en v0.1.120, 📦564)

Además de los 14 skills de superpowers, hay **11 skills de opencode-power-pack** instalados en `.opencode/skills/`. Cada uno tiene su propio SKILL.md que se carga con `skill({ name: "<nombre>" })`.

| Skill | Propósito |
|-------|-----------|
| **brainstorming** | Refinar ideas antes de codificar |
| **code-architect** | Diseñar arquitectura antes de implementar |
| **code-explorer** | Entender código existente antes de modificarlo |
| **code-reviewer** | Review de bugs/seguridad/calidad |
| **code-simplifier** | Simplificar código manteniendo funcionalidad |
| **commit-workflow** | Crear commits y PRs con mensajes significativos |
| **dispatching-parallel-agents** | Workflows concurrentes con subagentes |
| **doc-coauthoring** | Co-autoría de documentos estructurados |
| **feature-dev** | Workflow de features nuevas (7 fases) |
| **finishing-a-development-branch** | Decidir merge/PR/keep al completar tareas |
| **receiving-code-review** | Responder a feedback de code review |
| **requesting-code-review** | Checklist pre-review |
| **security-review** | Review de seguridad (inyección, auth bypass, RCE) |
| **silent-failure-hunter** | Cazar errores silenciosos en try-catch |
| **subagent-driven-development** | Desarrollo rápido con subagentes |
| **test-driven-development** | Ciclo RED-GREEN-REFACTOR |
| **using-git-worktrees** | Branches aislados para desarrollo paralelo |
| **using-superpowers** | Introducción al sistema de skills |
| **verification-before-completion** | Verificar antes de declarar completo |
| **visual-page** | Crear página HTML visual para conceptos complejos |
| **writing-plans** | Crear planes de implementación |
| **writing-skills** | Crear nuevos skills |

**Nota:** Esta lista puede crecer. Verificar `.opencode/skills/` para los disponibles.

---

## 🎨 Sistema de Skeleton Screens (v0.1.110+, 📦483-491)

El proyecto tiene un sistema centralizado de placeholders de carga que reemplazan los spinners genéricos. **API expuesta como `KairSkeleton.*`** con 10 componentes (SkeletonCard, SkeletonTable, SkeletonKPI, etc.).

**Cuándo usar:** cualquier vista que muestre datos asíncronos (KPIs, listas, tablas) antes de tener los datos reales.

**Patrón canónico para homes de módulo** (orden crítico para evitar parpadeos):
1. `container.innerHTML = '<div class="kair-skeleton-home">…</div>';` (mostrar skeleton YA)
2. `main.appendChild(container);` (montar en DOM)
3. `setTimeout(() => { loadStats(); }, 200);` (esperar 200ms para que el browser pinte el skeleton)
4. Dentro de `loadStats()`: hacer fetch, render real, `container.innerHTML = …` (reemplazar skeleton)

### Patrón canónico para homes de módulo

```js
async render() {
    this.container.innerHTML = '';
    // ... setup de layout ...

    const mainArea = document.createElement('div');
    mainArea.className = 'main-area';
    mainArea.style.flex = '1';

    // 1. Inyectar skeleton EN mainArea
    mainArea.innerHTML = KairSkeleton.kpiStrip(5) + KairSkeleton.chartBars(12) + KairSkeleton.chartDonut();

    // 2. Agregar al DOM (skeleton visible)
    contentContainer.appendChild(mainArea);
    layout.appendChild(contentContainer);
    this.container.appendChild(layout);

    // 3. Retardo 200ms (ojo registra el skeleton)
    await new Promise(r => setTimeout(r, 200));

    // 4. Cargar datos (skeleton visible mientras espera)
    await this.refreshStats();  // o await this.loadXxxStats();

    // 5. Renderizar widgets (limpia skeleton primero)
    await this.renderMainArea(mainArea);
}

async renderMainArea(container) {
    container.innerHTML = '';  // SIEMPRE limpiar antes de pintar
    // ... crear widgets y charts con datos reales ...
}
```

### Reglas críticas

1. **📦756 — EL ESQUELETO TIENE QUE ENCAJAR CON EL CONTENIDO REAL.** El bloque sombreado
   que se ve mientras cargan los datos debe ocupar **exactamente el mismo espacio** que el
   contenido que lo reemplaza; si no, al llegar los datos todo salta de lugar.
   Medido en 📦756, los homes usaban `KairSkeleton.kpiStrip(4)`, que dibujaba 4 tarjetas
   genéricas con OTRA forma:

   | Medida | Esqueleto viejo (`.ks-kpi-card`) | Tarjeta real (`.kair-metric-card`) |
   |---|---|---|
   | Radio | 12px | **20px** (`--kair-radius-card`) |
   | Padding | 20px fijo | clamp(15px, 1.6vw, 22px) / clamp(15px, 1.6vw, 20px) |
   | Alto mínimo | 104px | **clamp(110px, 10vw, 140px)** |
   | Layout | fila con avatar de 48px | **columna** (label / valor / descripción / barra) |
   | Contenedor | gap 16px + margin-bottom 24px, sin gutter | `.kair-health`: gap clamp(10,1.2vw,16) + gutter clamp(4,0.6vw,8) |
   | Borde | `--border-color` (#e2e8f0) | `--kair-line` (#e8ebee) |
   | Estructura | 4 tarjetas iguales (+ chart de 280px) | hero oscuro (2 columnas) + 3 métricas + 2 tarjetas + grilla de submódulos |

   **Solución (la definitiva)**: los generadores `KairSkeleton.home()`, `homeHero()`,
   `homeContent()`, `homeModules()`, `metricStrip()` y `metricCard()` **reutilizan las clases
   REALES** (`.kair-health`, `.kair-hero-card`, `.kair-metric-card`, `.kair-content`,
   `.kair-card`, `.kair-chart`, `.kair-legend`, `.kair-task`, `.kair-modules`,
   `.kair-module-grid`, `.kair-module`) y sólo cambian el texto por barras `.ks-bar`. El
   radio, el borde, el padding, el gap y el alto mínimo son idénticos **por construcción**:
   no hay una segunda hoja de estilos que se pueda desincronizar.
   - Los 7 homes de módulo usan `mainArea.innerHTML = KairSkeleton.home({ metrics: 3, rows: 4, modules: 6 })`.
   - El CSS `.ks-*` que sí sigue existiendo (para tablas, listas, formularios y KPIs) quedó
     **alineado** a las medidas premium y expone variables (`--ks-kpi-min`, `--ks-kpi-gap`,
     `--ks-kpi-pad`, `--ks-kpi-radius`, `--ks-kpi-minh`, `--ks-kpi-align`, `--ks-kpi-text`).
   - Un submódulo con KPIs de otra medida alinea su esqueleto **sin tocar styles.css**,
     declarando las variables en el contenedor. Ejemplo real (📦756) en
     `mantenimiento.css`: sus tarjetas son de 180px y centradas, así que el esqueleto hereda
     `--ks-kpi-min: 180px`, `--ks-kpi-pad: var(--kair-mnt-space-4) var(--kair-mnt-space-5)`, etc.
   - `kair-skeleton.js` se cargaba **sin `?v=`** en index.html → ahora tiene cache-bust.

   **Regla práctica**: antes de usar un esqueleto genérico, mirá el componente REAL que va a
   reemplazarlo y compará radio, borde, padding, gap y alto mínimo. Si difieren, hay salto.

2. **`?.` y `||` con default**: `KairSkeleton.show(container, 'table', { rows: 12 })` inyecta
   `.ks-skeleton-state` dentro del target; `hide()` borra ese wrapper. El `show` guarda el
   HTML previo en `dataset.ksPrev` (no lo restaura solo).


1. **Orden del DOM**: `appendChild` debe ir ANTES del `await renderMainArea/loadStats`. Si invertís el orden, el await termina antes de que mainArea sea visible.
2. **Retardo 200ms**: `setTimeout(200)` mínimo entre `appendChild` y `await`. `requestAnimationFrame` (16ms) es insuficiente.
3. **Limpieza en renderMainArea**: `container.innerHTML = ''` SIEMPRE al inicio, sino el skeleton queda apilado con los widgets reales.
4. **Conteo correcto**: el skeleton debe coincidir con la cantidad y tipo de widgets/charts que `renderMainArea` realmente crea.

### Bug detector automatizado

```bash
node -e "
const fs=require('fs');
const path=require('path');
const homes=['modules/gestion-integral/gestion-integral-home.js','modules/recursos/recursos-home.js','modules/gestion-salud/gestion-salud-home.js','modules/gestion-peligros/gestion-peligros-home.js','modules/gestion-amenazas/gestion-amenazas-home.js','modules/verificacion/verificacion-home.js','modules/mejoramiento/mejoramiento-home.js'];
homes.forEach(f=>{const code=fs.readFileSync(f,'utf8');const renderStart=code.indexOf('async render()');const body=code.slice(renderStart,renderStart+3000);const awaitIdx=body.indexOf('await this.renderMainArea');const appendIdx=body.indexOf('this.container.appendChild(layout)');if(awaitIdx>0&&appendIdx>0&&awaitIdx<appendIdx){console.log('⚠️  '+f);}else{console.log('✅ '+path.basename(f));}});
"
```

---

## 🔄 Dual-tree workflow (instalador ↔ git clone)

El proyecto se mantiene en DOS árboles paralelos:

- **Instalador built** (`D:\K-AIR-Installer-v<X>\resources\`) — artefacto empaquetado, runtime "source of truth"
- **Git clone** (`C:\Proyectos de Programación\Clone de Git\SG-SST-E\sgsst-electron-app\`) — repositorio de desarrollo

### Flujo

1. El usuario trabaja en la app instalada (la ejecuta como usuario final)
2. Periódicamente sincroniza el clon con el contenido del instalador para commitear cambios
3. La sincronización es **unidireccional D → C** (instalador → clon)
4. El clon recibe los cambios, se commitea, se pushea a GitHub

### Reglas

- **NO** copiar wholesale el `package.json` del instalador — solo trae `dependencies` (runtime), pierde `scripts`/`build`/`devDependencies`. Merge selectivo: deps del instalador + scripts/build/devDeps del clon.
- **Verificar** que `D:\` NO tiene `.git` antes de copiar (para no pisar nada por accidente)
- **Después de copiar**: `git status --short` puede reportar muchos "modified" pero el `git commit` real capturará menos (autocrlf).
- **Al reportar al usuario**, NO fiarse del conteo de `git status`. Decir "se copiaron N archivos pero solo M tenían cambios reales vs HEAD" si hay discrepancia.
- **Bump de versión** en `package.json` lo hace el USUARIO manualmente (no automático), 1 commit dedicado.
- **NO** commitear sin autorización ("sí"/"dale"/"commit"). Delegaciones por fase son puntuales, no transferibles.

### Script de sync típico

```bash
# Antes de sincronizar, verificar que D:\ no tiene .git
ls "D:\K-AIR-Installer-v0.1.110\resources" | Select-String ".git"

# Sincronizar selectivamente
Copy-Item "D:\K-AIR-Installer-v0.1.110\resources\modules\gestion-integral\gestion-integral-home.js" `
            "C:\Proyectos de Programación\Clone de Git\SG-SST-E\sgsst-electron-app\modules\gestion-integral\gestion-integral-home.js" -Force

# Verificar
cd "C:\Proyectos de Programación\Clone de Git\SG-SST-E\sgsst-electron-app"
git status --short
```

---

## 📊 Snapshot actual del proyecto (snapshot 2026-07-19)

- **Versión:** 0.1.120
- **Working tree:** limpio
- **Último commit:** `1fd5c0f` (Revert "🎨 audit(objetivo): 3 ajustes")
- **Commits principales recientes (en orden inverso):**
  - `1fd5c0f` — Revert "🎨 audit(objetivo): 3 ajustes" (deshizo el `89bbf28`)
  - `89bbf28` — 🎨 audit(objetivo): 3 ajustes (REVERTIDO)
  - `e44ddde` — 🎨 audit(preview-z-ai): 3 mejoras visuales (avatar 32px, sort, footer)
  - `dd577fe` — 🐛 fix(bandeja-integrada): 2 errores runtime
  - `b68b316` — 📧 audit(thread-grouping): refactor Gmail compacto
  - `6c0fb4b` — 📦564 # Instalar skills oficiales
  - `25a51d6` — 📚 docs: actualizar documentación completa v0.1.120
  - `383a96f` — 🔖 Bump version 0.1.120
  - `aef69d9` — 📦563 # Bandeja Integrada (release principal)
- **Sistema de Skeletons:** completo (📦483-491, 9 commits)
- **Bandeja Integrada:** completa y validada (📦563, 22 archivos, 11,285 líneas). Coexiste con K+AIR Calendar. OAuth + SQLite cache + Gmail-look UI + BEM refactor 4 componentes + 7 features. **Tests: 172/172 OK** acumulado. Ver la sección "🆕 Bandeja Integrada" más abajo en este archivo para los detalles completos.
- **9 módulos + 48 submódulos con lógica + ~58 submódulos menú + Bandeja Integrada (nuevo módulo de correo)**
- **Pendientes próximos (post-Bandeja Integrada):**
  - F3.C — Google Calendar write (eventos creados en Bandeja Integrada → Google Calendar real)
  - Refactor total legacy → BEM puro (sin compat con `.kair-mail-row`)
  - Vista diferenciada Enviados vs Recibidos (mostrar destinatario como sender en Enviados)
  - Drag & drop visual de correos al calendario
  - Bandeja Integrada v2 features: drag&drop archivos al compose, undo, snooze, mail icons overlay en calendar

---

## 📊 Snapshot actualizado (snapshot 2026-07-24)

- **Versión:** 0.1.136 (publicada, sin bump nuevo)
- **Working tree:** limpio
- **Último commit:** `7eb39dc` (📦603-fix)
- **Commits nuevos en esta sesión (📦601-📦603-fix):**
  - `a687a04` — 📦601 feat(calendario): RSVP modal + banner invitacion ICS en emails + auto-refresh 1 min
  - `a2a71e1` — 📦602 feat(bandeja-integrada): email viewer estilo Gmail (banner ICS, divider, translation banner, reply footer)
  - `b332f34` — 📦602-fix feat(bandeja-integrada): alinear banner ICS con header (padding 0 20px)
  - `5621989` — 📦603 fix(bandeja-integrada): 2 fixes importantes (sync no borra threads antes; banner+divider+footer alineados)
  - `7eb39dc` — 📦603-fix feat(bandeja-integrada): preservar messages al refrescar state.mails (FIX REAL del bug)
- **Commits REVERTIDOS esta sesión:**
  - `c76eb3d` — 📦604 (scroll interno + sidebar sticky). User pidió revertir. **NO commiteé sin autorización explícita** (ver regla abajo).
- **Logros del email viewer (📦602):**
  - Banner de invitación ICS entre header y cuerpo del correo (estilo Gmail)
  - Icono Calendar 4-colores en esquina superior derecha del banner
  - Botones Sí/No/Tal vez + "Proponer otro horario" + ⋮
  - Divider "Según este correo electrónico" con feedback 👍/👎
  - Banner de traducción con detección simple EN/ES
  - Header de adjuntos "X archivo adjunto · Analizado por Gmail"
  - Footer Responder/Reenviar con iconos SVG inline
  - Padding 20px en divider/footer/botones para alinear con cuerpo
- **Logros del F3.C Google Calendar sync (📦601):**
  - `shared/google-calendar.js` (nuevo, 360 líneas) con 7 funciones
  - 6 IPCs nuevos en main.js: `google-calendar:list/create/update/delete/sync/respond/upsert-from-ics`
  - preload.js expone `googleCalendar.*` en contextBridge
  - `sendUpdates: 'all'` en create/update/delete (envía invitación a attendees)
  - RSVP buttons (Asistiré/Tal vez/No) en modal con `responseStatus`
  - Parser RFC 5545 mínimo (parseIcs) en renderer
  - Banner invitación Calendar en email viewer
  - Auto-refresh cada 1 minuto
- **Bug crítico del sync resuelto (📦603 + 📦603-fix):**
  - **Causa 1 (backend)**: `deleteThreadsByFolder` borraba TODOS los threads antes del re-insert. Fix: mover delete después + nueva función `deleteThreadsByIds`.
  - **Causa 2 (frontend, MÁS SUTIL)**: `syncInboxInBackground` reemplazaba `state.mails` con objetos NUEVOS sin `messages`/`body`/`body_html`/`attachments`. Fix: mergear datos del cache con mails existentes por ID, preservando campos lazy-loaded. Más red de seguridad en `renderMailDetail` con flag `_loadingBody`.
  - **Lección**: cuando un bug persiste después de un fix "obvio", buscar la causa en otro lugar. En este caso el fix backend era correcto pero incompleto.
- **Tests: 189/189 OK** acumulado (de submódulo 3.1.3)

---

## 📊 Snapshot actualizado (snapshot 2026-07-27 — file-viewer + v0.1.137)

- **Versión:** 0.1.137 (publicada)
- **Working tree:** con cambios sin commitear (file-viewer feature, ver abajo)
- **Último commit pusheado:** `80fba542` (📦606 release notes)
- **HEAD:** `80fba542`
- **Tamaño `renderer/file-viewer-assets/`:** 29.16 MB (después de limpieza de carpetas no usadas; era 139 MB original)
- **Pendiente próximo commit:** 1 commit único con todo el feature de file-viewer (Pendiente de autorización del user)

**Commits pusheados desde snapshot anterior (📦604-📦606):**
- `a578c09b` — 📦604 feat(skills): emilkowalski/skills (8 skills) + snapshot 2026-07-24
- `7eb39dc7` — 📦603-fix feat(bandeja-integrada): preservar messages al refrescar state.mails
- `5621989` — 📦603 fix(bandeja-integrada): 2 fixes importantes (sync no borra threads antes; banner+divider+footer alineados)
- `b332f34d` — 📦602-fix feat(bandeja-integrada): alinear banner ICS con header
- `a2a71e1` — 📦602 feat(bandeja-integrada): email viewer estilo Gmail
- `a687a04` — 📦601 feat(calendario): RSVP modal + banner invitación ICS en emails + auto-refresh 1 min
- `f0b0bbb6` — 🔧 chore(build): excluir skills de opencode del paquete
- `a87e001d` — 🔖 Bump version 0.1.136 → 0.1.137
- `9643ea93` — 📦605 feat(bandeja-integrada): scroll interno sidebar + lista correos
- `80fba542` — 📦606 feat(release): release notes con `releaseInfo.releaseNotesFile` apuntando a `release-notes.md`

**Commits REVERTIDOS esta sesión:**
- `c76eb3d` — 📦604 (scroll interno + sidebar sticky). User pidió revertir. Lección: hacer un panel a la vez y validar entre cada uno.

---

El user me lo recordó FIRME el 2026-07-24 después de que commiteé `📦604` sin pedirle OK.

**REGLA**: 
- **NUNCA** hacer commit/push sin que el user diga explícitamente: "dale", "OK", "commit", "perfecto" o "procede"
- Si dice "sin commit hasta X", respetarlo estrictamente
- Si dice "revierte" o "elimina", hacer `git reset --hard` al commit anterior INMEDIATAMENTE
- El user acumula cambios en working tree, los valida visualmente, y solo después autoriza el commit
- Asumir "quedo bien" = "hace commit" es MAL

**Patrón de trabajo**:
1. Hacer cambios, dejar en working tree
2. Mostrar resumen claro de qué se cambió
3. Preguntar: "probá y decime si está bien. Si está OK, commiteamos"
4. Esperar la palabra clave
5. SOLO entonces hacer commit

**Caso real (esta sesión)**: commiteé `c76eb3d` (📦604) sin pedir OK. User lo revirtió con `git reset --hard 7eb39dc`. No volver a repetir.

---

## 🆕 Layout Bandeja Integrada: scroll interno en paneles (2026-07-27)

El user pidió "que todo quepa en la app sin desplazamientos" — el scroll debe ser INTERNO de cada panel, no de la página completa.

**Patrón validado** (commit `9643ea93`, 📦605 — pasos 1 y 2):

```css
html, body { height: 100%; overflow: hidden; }  /* bloquea scroll de página */

.kair-panel {                                    /* cualquier panel (sidebar, lista, detalle, calendar) */
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;                                 /* CRÍTICO: permite que el item flexible se encoja */
  overflow: hidden;
}
.kair-panel > .fijo { flex-shrink: 0; }                       /* header/search/footer NO se encojen */
.kair-panel > .scroll { flex: 1; min-height: 0; overflow-y: auto; }  /* contenido con scroll INTERNO */
```

**Requisito para que `height: 100%` funcione**:
- El padre debe ser flex O grid (NO `display: block`)
- En grid: `grid-template-rows: 1fr` + `align-items: stretch` explícitos
- `min-height: 0` en CADA nivel de flex/grid anidado

**Pasos aplicados**:
- **Paso 1 (sidebar, ✅ validado)**: mini-cal fijo arriba, leyenda flexible con scroll, integración fija abajo
- **Paso 2 (lista correos, ✅ validado)**: header + buscador + filtros fijos, items con scroll
- **Paso 3 (pendiente)**: detalle del correo con header sticky + footer fijo + body scrollable
- **Paso 4 (pendiente)**: calendar slide con toolbar fija + grid scrollable
- **Paso 5 (pendiente)**: resize handler en `renderer.js` para que el iframe se reajuste al cambiar tamaño de ventana

**Lección del 📦604 revertido (vs 📦605 que funciona)**:
- **604**: hizo los 3 cambios a la vez (sidebar + lista + detalle + sticky) sin debuggear → se rompió
- **605**: hace UN panel a la vez, validando con el user en cada paso → funciona
- El user prefiere ir paso a paso con validación visual entre cada uno

---

## 🆕 Skills de emilkowalski instaladas (2026-07-27)

Commit `a578c09b` (📦604). 8 skills de diseño + animación instaladas:
- `emil-design-eng` — skill principal (UI polish, animación, component design)
- `review-animations` — review estricto contra estándares altos
- `improve-animations` — audit + planes priorizados
- `find-animation-opportunities` — búsqueda de oportunidades de motion
- `animation-vocabulary` — glosario de términos correctos
- `apple-design` — principios de diseño de Apple
- `pick-ui-library` — picker de UI library
- `prototype` — múltiples versiones de UI

**Instalación**: `npx skills@latest add emilkowalski/skills --all`

**Estructura creada**:
- `.agents/skills/` — 8 skills fuente universal (SKILL.md reales)
- `.opencode/skills/` — 8 junctions (mklink /J) → `.agents/skills/` (para opencode)
- `.claude/skills/` — 8 junctions → `.agents/skills/` (para Claude)
- `agent/skills/` — 8 junctions → `.agents/skills/` (otros agentes)
- `skills-lock.json` — metadata con hashes para restaurar

**Total en `.opencode/skills/`**: 21 skills (13 que ya teníamos + 8 nuevas).

**Para Windows**: el instalador oficial crea symlinks Unix que no funcionan en Windows. Hay que usar `cmd /c "mklink /J ... ..."` o `New-Item -ItemType Junction` con paths absolutos (los paths relativos con `..\..\..\.agents\skills\` se resuelven mal).

---

## 🆕 @file-viewer — preview nativo de Office/PDF (2026-07-27, working tree)

User aprobó integrar [flyfish-dev/file-viewer](https://github.com/flyfish-dev/file-viewer) para reemplazar los 3 IPCs de preview actuales (`get-pdf-preview`, `get-word-preview`, `get-excel-preview`) que dependen de Python + LibreOffice (lentos, baja fidelidad, sin búsqueda, sin selección de texto).

**Estrategia: migración gradual (Opción B)** — los 3 IPCs viejos siguen vivos (no se rompe nada), el file-viewer se agrega como camino nuevo para los formatos Office (PPTX, DOCX, XLSX, imágenes, etc.). PDF queda en el flujo viejo por ahora (decisión aparte, ver "Pendientes próximos").

**Arquitectura del flujo nuevo**:

```
Renderer (browser)
  ├─ PDF actual:    getPDFPreview   ─┐
  ├─ DOCX actual:   getWordPreview  ─┤  ← MANTENER (prescindibles gradualmente)
  ├─ XLSX actual:   getExcelPreview ─┘
  └─ PPTX + resto:  readFileBytes (NUEVO) → Blob → <flyfish-file-viewer>
                                                │
Main process (Node)                              │
  ├─ IPCs actuales (sin cambios) ────────────────┤
  └─ IPC NUEVO read-file-bytes  ──────────────── ┘
```

**Componentes implementados (en working tree, sin commitear)**:

1. **NPM deps nuevas**:
   - `@file-viewer/web@2.2.3` (production) — bundle IIFE del viewer
   - `@file-viewer/preset-office` (production) — solo PDF/Word/Excel/PowerPoint (no trae CAD/3D/drawio/typst)
   - `pptxgenjs` (dev) — generador del sample de prueba

2. **IPC nuevo `read-file-bytes`** (`main.js`):
   - Recibe `filePath`, valida ruta accesible
   - Whitelist de extensiones (~200 formatos Office/PDF/imagenes/video/audio/EML/ZIP/3D/CAD/Mermaid/PlantUML/XMind/draw.io)
   - Validación de tamaño máximo **100 MB** (configurable vía `KAIR_FV_MAX_BYTES` env)
   - Retorna `{ success, data: { bytes: Uint8Array, name, ext, size } }` o `{ success: false, error }`
   - NO convierte a PDF, NO llama Python/LibreOffice — bytes crudos

3. **Preload** (`preload.js`):
   - `window.electronAPI.readFileBytes(filePath)` → IPC

4. **Helper compartido** (`shared/file-viewer.js`):
   - `window.kairFV.openWithFileViewerFromPath(filePath)` — abre el modal global con file-viewer
   - `window.kairFV.openFileViewerFromFile(file)` — variante con File API (input file)
   - `window.kairFV.closeFileViewer()` — cierra el modal
   - Crea el DOM del modal (full-screen) si no existe
   - Carga el bundle IIFE del viewer
   - Configura `setDefaultFullAssetBaseUrl('renderer/file-viewer-assets/')` para que los workers carguen desde el directorio local

5. **Bundle IIFE + helper cargados en `index.html` raíz** (renderer global):
   - `<script src="renderer/file-viewer-assets/flyfish-file-viewer-web.iife.js">` antes de `renderer.js`
   - `<script src="shared/file-viewer.js">` después del bundle
   - **CSP ajustada** para permitir `blob:` en `frame-src`/`child-src`/`img-src`/`script-src`/`object-src` (necesario para que el viewer renderice con Blob URLs)

6. **Switch del orquestador** (`renderer.js:1215`):
   - Cuando llega cualquier `*-preview-request`, decodifica `payload.filePath`
   - Detecta la extensión
   - Si es Office (no PDF) → dispara `kairFV.openWithFileViewerFromPath()` y responde al módulo con un **PDF dummy 1×1px** (base64 hardcoded) marcado con `handled: 'file-viewer'` para que el módulo no rompa su flujo de mostrar el response en un iframe
   - Si es PDF → llama al IPC viejo (sin cambios)
   - **Workaround documentado**: la integración limpia en los 46 submódulos (que detecten `handled: 'file-viewer'` y no muestren nada) queda pendiente

7. **Demo standalone en Bandeja Integrada** (`renderer/bandeja-integrada/{app.js,index.html,styles.css}`):
   - Botón "Probar FV" en el header (temporal pero útil para probar archivos que no estén en el flujo)
   - Input file oculto que acepta 200+ formatos
   - Modal full-screen con header (extensión coloreada por tipo, nombre, tamaño) + body con `<flyfish-file-viewer>` + cerrar con ESC o click fuera
   - 2 variantes: `openFileViewerFromFile(file)` (File API) y `openWithFileViewerFromPath(filePath)` (IPC)

8. **Sample PPTX** (`assets/samples/sample-sgsst.pptx` + `scripts/generate-sample-pptx.js`):
   - 8 slides con contenido SG-SST realista: portada, marco legal (Decreto 1072, Resolución 0312), política, objetivos, ciclo PHVA, indicadores, cierre
   - 175 KB, generado con `pptxgenjs`
   - Se puede regenerar con `node scripts/generate-sample-pptx.js`

9. **Script de setup reproducible** (`scripts/setup-file-viewer.js`):
   - Reinstala los assets oficiales via `file-viewer-copy-assets` (~139 MB)
   - Borra las carpetas que no usamos con `preset-office` (drawio 59 MB, typst 36 MB, model 7.4 MB, cad 6.3 MB, data 0.6 MB) → **queda en 29 MB**
   - Reporta el tamaño final
   - **Uso**: `node scripts/setup-file-viewer.js` (idempotente, se puede correr cada vez que se actualice el paquete)

**Limpieza de assets** — análisis del tamaño original de `renderer/file-viewer-assets/`:

| Categoría          | Tamaño   | Usado |
|--------------------|---------:|:-----:|
| vendor/drawio/     | 59.29 MB | NO    |
| wasm/typst/        | 36.25 MB | NO    |
| vendor/ppt/        | 17.29 MB | SÍ    |
| vendor/pdf/        |  9.18 MB | SÍ    |
| wasm/model/ (3D)   |  7.40 MB | NO    |
| wasm/cad/          |  6.26 MB | NO    |
| vendor/libarchive/ |  1.01 MB | SÍ (ZIP)  |
| vendor/xlsx/       |  0.79 MB | SÍ    |
| wasm/data/ (sql)   |  0.63 MB | NO    |
| vendor/pptx/       |  0.55 MB | SÍ    |
| vendor/docx/       |  0.32 MB | SÍ    |
| **Total**          | **139 MB → 29 MB** | |

**Cosas que NO se tocaron** (preservadas para no romper):
- Los 3 IPCs viejos (`get-pdf-preview`, `get-word-preview`, `get-excel-preview`) — siguen funcionando
- El flujo de PDF — el switch del orquestador mantiene el camino viejo cuando ext === 'pdf'
- Los 46 submódulos que llaman a los IPCs viejos — no se modificó ningún `*-logic.js` ni `*-component.js`
- El modal genérico de la Bandeja Integrada (`#modal-overlay` / `#event-modal`) — el modal de file-viewer es independiente (`#fv-overlay` / `#fv-body`)

**Pendiente de validación por el user** (working tree, sin commitear):
- PPTX: abrir `assets/samples/sample-sgsst.pptx` desde Bandeja Integrada (botón "Probar FV")
- XLSX: abrir un Excel desde cualquier submódulo → file-viewer modal global
- DOCX: abrir un Word desde cualquier submódulo → file-viewer modal global
- PDF: el flujo viejo (sin cambios, sigue funcionando)

**Pendiente para iteración futura** (no urgente):
- Integración limpia en los 46 submódulos (que detecten `handled: 'file-viewer'` y no muestren el PDF dummy)
- Decisión sobre PDF (mantener flujo viejo o migrar a file-viewer)
- Empaquetado: verificar que el `files: ["**/*"]` del package.json incluye `renderer/file-viewer-assets/` y que el .exe no excede ~270 MB (243 + 29)
- Probar auto-update end-to-end
- Rotar `GH_TOKEN` (comprometido, sigue pendiente)

---

## 🆕 Gotcha: copy-assets.mjs crea duplicado en public/file-viewer/ (📦629, 2026-07-29)

**Síntoma**: VS Code muestra "Cambios 2911" con archivos "U" (Untracked) sin razón aparente.

**Causa raíz**: El script oficial `node node_modules/@file-viewer/web-full/scripts/copy-assets.mjs`
siempre copia los assets a `public/file-viewer/` (carpeta de la app original de file-viewer).
Pero nuestro proyecto Electron usa `renderer/file-viewer-assets/` (ver `shared/file-viewer.js:455`
y `scripts/setup-file-viewer.js`). El duplicado en `public/` no se usa, pesa 176.84 MB, y
queda como 2910 archivos untracked que el `.gitignore` del subdir no cubría.

**Fix aplicado** (commit `aa3a7e32`, 📦629):
- `sgsst-electron-app/.gitignore`: agregar `public/file-viewer/` y `docs/`
- `public/file-viewer/` (176.84 MB) → papelera con `mavis-trash`

**Regla para futuro**:
- Si VS Code reporta >100 untracked, **asumí .gitignore gap primero**, NO display bug
- Después de correr `copy-assets.mjs`, **verificar** con `git ls-files --others --exclude-standard | wc -l`
- Diagnosticar con `git ls-files --others --exclude-standard` (canta la verdad), NO solo `git status` (agrupa por dir)
- Si aparecen 2900+ untracked justo después de un upgrade de file-viewer, es ESTO

---

1. 🔐 **URGENTE**: rotar `GH_TOKEN` (sigue expuesto en respuestas anteriores)
2. Probar auto-update end-to-end: instalar v0.1.136 manual, bumpear a v0.1.137 trivial con `.\scripts\release.ps1`
3. **Bug pre-existente `.gitignore`**: `test-*.js` ignora `main/test-fixes-loop48.js` (161 tests) y `main/test-profesiograma-*.js` (189 tests). Fix: cambiar regla a `test-tmp-*.js`. **Commit aparte** porque toca `.gitignore`.
4. **Backlog K+AIR**:
   - Optimizar python-embed: pymupdf → pypdfium2, strip `__pycache__`
   - asar + asarUnpack bien configurado (F3.C puede meter assets)
   - Bandeja Integrada v2: drag&drop archivos al compose, undo, snooze
   - F3.C ya hecho (sync bidireccional) — falta polish
5. **Layout Bandeja Integrada — Pasos 3, 4, 5**:
   - Paso 3: detalle del correo con header sticky + footer fijo
   - Paso 4: calendar slide con scroll interno
   - Paso 5: resize handler en renderer.js para ajustar iframe al cambiar tamaño

## 🆕 Ciclo Laboral 1.0 cerrado en Gestión Humana (📦767 + fix, v0.1.191, 2026-08-31)

A partir de **v0.1.191** el submódulo de Base Personal (Gestión Humana) tiene el **ciclo laboral completo del bp** cerrado: ACTIVO → RETIRADO → ACTIVO (vía REINGRESO o RECONTRATACION), con eventos transaccionales en `gh_eventos_personal` y barrera en backend, import y frontend. **Esta es la única fuente de verdad para reglas de transición de ciclo. Si una futura sesión de AI tiene que tocar algo de esto, léase esta sección primero.**

### Arquitectura de las 4 transiciones atómicas

| Handler | Transición | Tabla afectada | Evento generado | Atomicidad |
|---|---|---|---|---|
| `gh:cambiar-estado` (estado=retirado) | ACTIVO → RETIRADO | UPDATE `estado='retirado', fecha_retiro=...` | `RETIRO` en `gh_eventos_personal` | BEGIN+UPDATE+INSERT+COMMIT (ROLLBACK ante error) |
| `gh:cambiar-estado` (estado=activo) | RETIRADO → ACTIVO | UPDATE `estado='activo', fecha_retiro=NULL` | `REINGRESO` en `gh_eventos_personal` | BEGIN+UPDATE+INSERT+COMMIT |
| `gh:recontratar-personal` | RETIRADO → ACTIVO + nueva CT | UPDATE bp + INSERT `contrataciones` + UPDATE vincula | `RECONTRATACION` en `gh_eventos_personal` (con `contratacion_id`) | BEGIN+INSERT+UPDATE+UPDATE+INSERT+COMMIT |
| `gh:delete-personal` | (ninguna de ciclo) | UPDATE `activo=0` | (ninguno) | atómico pero NO genera evento |

### REGLA DE ORO (no violar en futuras sesiones de AI)

**`gh:cambiar-estado` es la ÚNICA autoridad para RETIRO y REINGRESO.**
**`gh:recontratar-personal` es la ÚNICA autoridad para RECONTRATACION.**

`gh:update-personal` **NO puede** modificar:
- `estado` (ciclo) — bridge rechaza con `PROTECTED_FIELD`
- `fechaRetiro` (ciclo) — bridge rechaza con `PROTECTED_FIELD`
- `fechaIngreso` (ciclo) — bridge rechaza con `PROTECTED_FIELD`

El rechazo es **atómico**: si llega un campo protegido junto a campos válidos (`cargo`, `salario`, `email`, etc.), no se aplica NADA. Rollback completo. Esto evita que un payload mixto actualice parcialmente la BD.

### Defensa en 3 capas

1. **Bridge (`main/gestion-humana-bridge.js`)**: autoridad. Rechaza en backend.
2. **Frontend (`modules/gestion-humana/base-personal/index.js`)**: UX. `_saveDetailEdit` filtra `PROTECTED_FIELDS`. Tab "Datos Laborales" muestra los 3 campos como read-only.
3. **Import (`gh:import-personal`)**: la politica estricta CASE WHEN. No pisa `fecha_retiro` ni `estado retirado` de bp existente.

### Reglas de import (crítico, fácil de romper)

| Campo del bp existente | Valor en Excel | Acción del import-update |
|---|---|---|
| `estado = retirado` | (cualquier) | **CONSERVAR** (no pisar) |
| `estado = activo` | (cualquier) | Actualizar (revisión administrativa legítima) |
| `fecha_ingreso` con valor | (cualquier) | **CONSERVAR** |
| `fecha_ingreso` NULL | nueva fecha | **COMPLETAR** (excepción permitida) |
| `fecha_retiro` con valor | (cualquier) | **CONSERVAR SIEMPRE** (incluso si Excel trae otra fecha) |
| `fecha_retiro` NULL | nueva fecha | **NO COMPLETAR** (preservar NULL) |
| bp activo + `fechaRetiro` en Excel | (cualquier) | **REPORTAR WARNING** (no asignar, no abortar la fila) |

### Estructura de `gh_eventos_personal`

- **12 columnas**: id (prefijo `ev-`), empresa_id, trabajador_id, tipo_evento, fecha_evento, estado_anterior, estado_nuevo, fecha_referencia, contratacion_id, metadata (JSON), usuario_id, created_at.
- **3 tipos**: RETIRO, REINGRESO, RECONTRATACION.
- **4 CHECK constraints** que validan coherencia (ej. RETIRO requiere `estado_anterior<>'retirado' AND estado_nuevo='retirado'`; RECONTRATACION requiere `contratacion_id IS NOT NULL`; REINGRESO/RECONTRATACION requieren `fecha_referencia IS NOT NULL`).
- **4 índices** para performance.
- **2 FKs**: empresa_id y trabajador_id.

### Tests E2E (153 asserts distribuidos en 3 archivos)

- `test-gestion-humana-bridge-e2e.js` (137 asserts): 11 escenarios base (T1-T11) + 8 de protección (T12-T19).
- `test-gestion-humana-bridge-import.js` (67 asserts): 11 escenarios base + 6 de política estricta (T20-T25).
- `test-gestion-humana-bridge-schema.js` (154 asserts): schema, índices, FKs, conteo de handlers.

### Flujo de UI correcto (lo que debe hacer el user)

1. **Retirar**: Base Personal → Trabajador → botón "Retirar trabajador" (visible si `estado=activo`) → confirma → backend ejecuta `gh:cambiar-estado` → se genera evento RETIRO.
2. **Reingresar**: Base Personal → Trabajador → botón "Reingresar" (visible si `estado=retirado`) → confirma → backend ejecuta `gh:cambiar-estado` → se genera evento REINGRESO.
3. **Recontratar**: Gestión Humana → Contrataciones → Nueva contratación → al escribir la cédula de un bp retirado aparece el modal "¿Recontratar?" con 4 opciones (Reingresar / Recontratar / Corregir cédula / Cancelar).

### BP de evidencia histórico

`bp-mthobzc0-uvkk` (CC 9999999999) es el bp que el user creó durante la prueba manual que descubrió el bypass. Tiene `estado=retirado, activo=1, fecha_retiro=NULL` y NO tiene evento RETIRO. Es la **evidencia** de que el bypass existió y fue cerrado. **No tocarlo a menos que se decida explícitamente restaurarlo u ocultarlo.**

### Auditoría de regresiones

Antes de cualquier cambio futuro que toque estos handlers, ejecutar:
- `node main/test-gestion-humana-bridge-e2e.js` (debe dar 137 OK)
- `node main/test-gestion-humana-bridge-import.js` (debe dar 67 OK)
- `node main/test-gestion-humana-bridge-schema.js` (debe dar 154 OK)

Si alguno da FAIL, parar y revisar antes de commitear. Los 2 fails preexistentes en `test-gestion-humana-bridge-write-extra.js` y `test-gestion-humana-bridge-newtables.js` son histórico y NO son de este módulo.

### Lo que NO se debe hacer

- ❌ NO agregar `estado`, `fechaRetiro` o `fechaIngreso` al whitelist de `_handlerUpdatePersonal` (re-abre el bypass)
- ❌ NO permitir `data.fechaRetiro` en `_handlerCreatePersonal`
- ❌ NO quitar los `CASE WHEN` de `gh:import-personal` (re-abre el bypass en import)
- ❌ NO quitar el filtro `PROTECTED_FIELDS` de `_saveDetailEdit` en el frontend
- ❌ NO restaurar `_openEditModal` (código muerto, pero si alguien lo reactiva sin filtro, es un bypass)
- ❌ NO borrar la tabla `gh_eventos_personal` ni los CHECK constraints
- ❌ NO usar `gh:update-personal` para transiciones de ciclo (es el bypass original)

---

## 🆕 Cascada CSS: fugas globales y blindaje por módulo (📦746, 2026-09-16)

### El problema

Los CSS de varios módulos se cargan **globalmente** en `index.html` y declaran clases **sin scope** (`.kair-card`, `.kair-kpi`, `.kair-chart`, `.kair-legend`, etc.). Esas reglas filtran propiedades a módulos que no las definen, y **ganan la cascada** porque el módulo destino **no declara esas propiedades** (la especificidad solo compite por propiedad declarada, no por regla completa).

Síntoma real en Inducciones: las KPI cards salían **centradas** (en vez de alineadas a la izquierda), las barras de progreso **invisibles** (el contenedor se encogía a ancho 0), y los gráficos **cortados** (labels del eje X recortados + SVG estirado).

### Fuentes que fugan (cargadas en `index.html` head)

| Archivo | Clases globales | Propiedades que fugan |
|---------|-----------------|----------------------|
| `shared/kair-components.css` | `.kair-card`, `.kair-chart`, `.kair-chart svg`, `.kair-legend` | `height:clamp(130px,13vw,170px)`, `position:absolute;inset:0`, `padding`, `border-bottom`, `background` |
| `modules/verificacion/revision-alta-direccion/revision-alta-direccion.css` | `.kair-kpi*`, `.kair-card*`, `.kair-tabs`, `.kair-toolbar` | `align-items:center`, `white-space:nowrap`, `overflow:hidden`, `padding`, `border-bottom`, `flex-wrap` |
| `modules/gestion-peligros/inspecciones/inspeccion.css` | `.kair-card`, `.kair-card__body`, `.kair-select` | `padding`, `width:100%` |
| `frecuencia/severidad-accidentalidad.css` (cargados dinámicamente por `renderer.js`) | `.kair-kpi`, `.kair-card` | `align-items:center`, `text-align:center`, `margin-bottom` |

### Cómo diagnosticar una fuga

```bash
# 1. ¿Quién define la clase SIN scope?
rg -n "^\.kair-card[ ,{]" --glob "*.css" | Where-Object { $_ -notmatch "inducciones" }
# 2. ¿Qué CSS se carga siempre?
rg -n "\.css" index.html
# 3. ¿El módulo realmente usa la clase que voy a tocar?
rg -n "<clase>" modules/<ruta>/ -g "*.js" -g "*.html"
```

### Fix aplicado (patrón de blindaje)

1. **Blindaje en el módulo destino** (`modules/recursos/inducciones/inducciones-view.css`, bloque `BLINDAJE anti-fugas` al final): declarar **explícitamente** las propiedades que fugan, para que ganen por especificidad (2 clases vs 1). Cubre `overflow`, `margin-bottom`, `padding`, `border-bottom`, `flex-wrap`, `height`, `position`, `inset`, `align-items`, `text-align`, `white-space`.
2. **Limpieza de dead code** en `revision-alta-direccion.css`: el módulo usa **solo** `.kair-rad-*`; se eliminaron las reglas globales `.kair-kpi*` y `.kair-card*` (verificado con `rg` que ningún JS/HTML del módulo las usa y que otros módulos tienen las suyas propias).

### Reglas para futuros módulos

- **Siempre** scopear las clases nuevas bajo el contenedor del módulo (`.inducciones-container`, `.kair-rad-*`, etc.).
- **Nunca** declarar `.kair-card`, `.kair-kpi`, `.kair-chart`, `.kair-legend`, `.kair-tabs`, `.kair-toolbar` sin scope — son nombres genéricos compartidos.
- Si un módulo sufre un desajuste visual inexplicable (centrados, recortes, alturas fijas, padding doble), **sospechar primero de una fuga global** y aplicar el patrón de blindaje.
- Al eliminar reglas "muertas", verificar con `rg` que el módulo no las use **y** que las clases estén cubiertas en `shared/` o en el CSS propio de cada módulo que las use.

### Cache-bust Inducciones

Token actual: `INDUCCIONES-20260915-v21-chart-scope-fix`. Bumpear en 4 lugares:
- `modules/recursos/inducciones/inducciones-view.html` (línea 1, `<link>`)
- `modules/recursos/inducciones/inducciones-logic.js` (`INDUC_TOKEN`)
- `index.html` (2 `<script>` tags)
- `main/test-inducciones-premium-v2.js` (3 checks)

Test: `node main/test-inducciones-premium-v2.js` → debe dar **87 OK**.

---

## 🆕 Bandeja Integrada · Sincronización con Gmail (📦747-748, 2026-09-16)

### Modelo de tokens (DOS conceptos, no confundir)

| Concepto | Significado | Dónde vive | Se usa para |
|----------|-------------|-----------|-------------|
| `connected` | Hay cuenta vinculada (tokens guardados) | `config.json` → `googleOAuth` | Mostrar el **cache real** de correos (no mocks) |
| `tokenValid` | Los tokens funcionan AHORA (refresh OK) | `config.json` → `googleOAuth` | Permitir **sincronizar** |
| `needsReauth` | Hay cuenta pero los tokens ya no sirven | derivado (`connected && !tokenValid`) | Mostrar "Sesión expirada · Reconectar" |

**Regla de oro**: `state.gmailConnected` = "hay cuenta" (carga el cache). `state.gmailTokenValid` = "puedo sincronizar". **NUNCA** usar `connected` para decidir si sincronizar, ni `tokenValid` para decidir si mostrar el cache (si no, se ven correos demo de `renderer/bandeja-integrada/data.js`).

**Fuente de verdad de tokens**: `config.json` → `googleOAuth` (vía `shared/google-tokens.js`). La tabla `email_connections` (SQLite) guarda SOLO metadata (`id`, `email`, `provider`) — `saveConnection()` siempre escribe `access_token: null, refresh_token: null`. No buscar tokens ahí.

### Gmail API — Rate limiter (cuello de botella real)

`shared/google-gmail.js` tiene un **token bucket global** (`GmailRateLimiter`):
- **40 req/min** (era 20). Gmail permite 250 units/user/min; `messages.get` cuesta 5 units → 50/min es el tope seguro.
- **El sync pide 1 request por mensaje** (detalle `format:'full'`), así que el tiempo ≈ `N correos / 40` minutos.
- **`email-sync.js` usa `maxTotalResults: 25`** (era 500 → ~25 min, parecía colgado; luego 50). 25 alcanza para poblar la lista.
- **Nunca** subir `maxTotalResults` sin subir el rate limiter proporcionalmente.

### Anti-cuelgue (timeouts obligatorios)

| Capa | Timeout | Archivo |
|------|---------|---------|
| Refresh de token (red a Google) | 10s (`_withTimeout`) | `shared/google-auth.js` |
| Callback server OAuth | 5 min + `server.on('error')` para EADDRINUSE | `shared/google-auth.js` |
| IPC `email-cache:sync-inbox` | 120s (`Promise.race`) | `main.js` |
| Guard anti-apilamiento | `_syncInFlight` | `renderer/bandeja-integrada/app.js` |

**Por qué**: sin el guard, el auto-refresh (cada 1 min) lanzaba un sync nuevo cada minuto y se apilaban en la cola del rate limiter → **ninguno terminaba**. Sin el timeout del IPC, la UI quedaba en skeleton infinito.

### Logs del proceso principal

Los `console.log` de `main/` van a la **terminal** (no a DevTools). Para verlos en el renderer, `email-sync.js` acepta `options.log` y `main.js` le pasa `sendLog`. Los `[email-sync] syncInbox inicio/listInbox OK/FIN` ahora aparecen en DevTools con tiempos.

### Diagnóstico rápido

```bash
# Estado de tokens (sin exponer secretos)
node -e 'const os=require("os"),p=require("path"),f=require("fs");const c=JSON.parse(f.readFileSync(p.join(os.homedir(),"AppData","Roaming","sgsst-electron-app","config.json"),"utf8"));const t=c.googleOAuth||{};console.log("access:",!!t.access_token,"refresh:",!!t.refresh_token,"expiry:",t.expiry_date,"now:",Date.now());'
# Cache de correos
node -e 'const os=require("os"),p=require("path"),{DatabaseSync}=require("node:sqlite");const db=new DatabaseSync(p.join(os.homedir(),"AppData","Roaming","sgsst-electron-app","kair.db"),{readOnly:true});console.log(db.prepare("SELECT folder, COUNT(*) c FROM email_threads GROUP BY folder").all());'
```

Nota: `better-sqlite3` está compilado para Electron → usar `node:sqlite` (nativo) para inspeccionar la DB con Node plano.

---

## 🆕 Dashboard Principal · Premium v2 (📦748, 2026-09-16)

El **Panel de Control** (dashboard de empresa, `renderDashboard` en `renderer.js`) fue migrado al estilo **premium v2** (mismo sistema que los homes de módulo y que la referencia `kair-dashboard.html`).

### Estructura (de arriba hacia abajo)
```
.kair-dashboard            ← contenedor (scroll interno, tokens premium)
  .kair-page
    nav > .kair-breadcrumb
    .kair-topbar           ← .kair-module-id (icono + "Panel de Control") + acciones (chip empresa + Actualizar)
    .kair-dash-top          ← 📦840 wrapper. En ventana el hero esta OCULTO y las 4 cards
                              toman todo el ancho en 4 columnas; desde 1400px el hero
                              aparece al lado (1fr / 2.15fr). CSS no puede detectar
                              "maximizado", solo el ancho.
      .kair-hero            ← Estado General: #hero-title, #hero-sub, #hero-pct, #hero-meter
      .kair-grid-kpis #kpi-slot      ← 4 .kair-kpi (render JS)
    .kair-card .kair-mod-grid #mod-grid   ← 7 .kair-mod (render JS)
    .kair-card #sec-radar
      #tasks-panel-header  ← título + .kair-seg #seg-filtros (Todos/Críticos/Hoy)
      .kair-task-grid #tasks-container   ← .kair-task (render JS)
      .kair-empty #task-empty
  .kair-toasts #dash-toasts
```

### CSS
Todo el CSS vive en **`shared/kair-premium.css`**, **scoped bajo `.kair-premium`** para no filtrar al resto de la app (lección de la cascada CSS). Los tokens `--kair-*` vienen de `shared/kair-design-tokens.css`.

> ⚠️ Antes este bloque decía `styles.css` + scope `.kair-dashboard`. Eso quedó obsoleto: `styles.css` ya no contiene reglas de dashboard y el scope real es `.kair-premium`. Verificado el 2026-10-02 contra `shared/kair-premium.css` y el `<link>` de `index.html`.

**Regla**: nunca agregar reglas `.kair-hero`, `.kair-kpi`, `.kair-mod`, `.kair-task`, `.kair-seg` sin el prefijo `.kair-premium`.

### Funciones JS (top-level en `renderer.js`)
| Función | Rol |
|---------|-----|
| `loadDashboardData()` | Llama a `getDashboardSummary` y orquesta los renders |
| `renderDashHero(data)` | Título humanizado + `%` frentes críticos + meter |
| `renderDashKpis(data)` | 4 `.kair-kpi` desde `data.kpis` |
| `renderDashModules(data)` | 7 `.kair-mod` con chips de estado (IDs `module-badge-<name>`) |
| `renderTasks(tasks)` | `.kair-task` con chip de severidad (`critical`→rojo, `warning`/`warn`→ámbar, resto→azul) |
| `updateModuleBadges(status, rec, salud)` | Pinta los chips de cada `.kair-mod` |
| `updateModuleSelection(name)` | Marca `.kair-mod.is-active` |
| `updateFilterUI(moduleName, count)` | Conteos del `.kair-seg` + subtítulo del radar |
| `filterDashboardTasksByModule(name)` | Filtra tareas por módulo (click en `.kair-mod`) |
| `navigateToModule(mod, sub)` | Navega al submódulo (click en `.kair-task`) |

### Datos reales (`getDashboardSummary`)
```js
{ success, data: {
    kpis: { accidents_year, pric_active, overdue_docs, compliance,
            recursos_alerts, gestion_salud_alerts },
    tasks: [{ priority, module, submodule, title, desc, icon }],
    module_status: { recursos: 'ok'|'warning'|'danger', ... }
} }
```

### Cache-bust
En `index.html`:
- `styles.css?v=20260916-dashboard-premium`
- `renderer.js?v=20260916-dashboard-premium` (⚠️ `renderer.js` **no tenía token** antes — se le agregó)

### Lección: parchear funciones grandes con un script Node
Para reescribir funciones de >50 líneas en `renderer.js` (7000+ líneas), usar un script Node con un helper `replaceFunction(src, signature, newCode)` que:
1. Busca la firma exacta (`function foo(...)`).
2. Encuentra la `{` de apertura.
3. Cuenta llaves hasta el cierre balanceado.
4. Reemplaza el bloque completo.

Validar con `new Function(src)` ANTES de escribir, y luego `node --check renderer.js`. Fue más confiable que el edit tool para bloques de ~80 líneas.

---

## 🆕 Playbook · Migrar un submódulo al estilo premium (📦749, 2026-09-16)

### Sistema oficial: `shared/kair-premium.css` (scoped bajo `.kair-premium`)

El **"dialecto premium"** (hero, KPI cards, chips, tasks, modules, segmented) vive en **`shared/kair-premium.css`** y está scopado bajo `.kair-premium`. Para usarlo, agregar `class="kair-premium"` al wrapper raíz del módulo/submódulo.

```html
<div class="inducciones-container kair-premium">   <!-- o .kair-dashboard kair-premium -->
```

El archivo se carga globalmente en `index.html` (junto a `kair-design-tokens.css` y `kair-components.css`).

### Componentes disponibles

| Clase | Qué es |
|-------|--------|
| `.kair-page` | contenedor de página (padding + ancho fluido) |
| `.kair-breadcrumb` | ruta de navegación |
| `.kair-topbar` + `.kair-module-id` (`__icon/__title/__desc`) | encabezado del módulo |
| `.kair-chip` (+ `--soft-green/amber/red/slate/blue`, `--sm`) | pills de estado |
| `.kair-btn` (+ `--primary/outline/ghost`) | botones |
| `.kair-seg` (+ `__n`) | control segmentado (filtros) |
| `.kair-grid-kpis` | grid de 4 columnas para KPI |
| `.kair-hero` (+ `__label/__row/__title/__sub/__cta/__aside/__pct/__pct-label/__meter/__meter-fill`) | panel navy "Estado General" |
| `.kair-kpi` (+ `__top/__label/__icon/__value/__sub/__bar/__fill`) | tarjeta de KPI |
| `.kair-card` (+ `__head/__title/__sub`, `--plain`) | tarjeta de sección |
| `.kair-mod-grid` + `.kair-mod` (+ `__top/__icon/__name/__sub`, `.is-active`) | grid de módulos |
| `.kair-task-grid` + `.kair-task` (+ `--critical/--warn/--info`, `__top/__code/__title/__bottom/__icon/__desc/__arrow`) | grid de pendientes |
| `.kair-empty` (+ `__icon/__title/__sub`) | estado vacío |
| `.kair-toasts` + `.kair-toast` (+ `--success/warn/info/error`) | notificaciones |
| `.kair-boot` + `.kair-skel` | skeleton de arranque |

### Checklist de migración

1. **Agregar `kair-premium`** al wrapper raíz (junto a la clase del módulo).
2. **Estructura**: breadcrumb → topbar → `.kair-dash-top` (hero + `.kair-grid-kpis` en la misma fila) → `.kair-card` (módulos) → `.kair-card` (tareas) → toasts.
3. **Datos**: mantener el IPC/selector existente; solo cambia el render.
4. **Scopear** cualquier clase NUEVA específica del módulo bajo el wrapper (nunca global).
5. **Eliminar** las copias locales de las clases del dialecto (`.kair-hero`, `.kair-kpi`, `.kair-chip`, `.kair-task`, `.kair-mod`, `.kair-seg`) — ya están en el shared.
6. **Cache-bust**: bumpear `?v=` de `styles.css`, `renderer.js` (si aplica) y el `<script>` del módulo.
7. **Verificar**: visual en maximizada y ventana + smoke tests.

### Reglas de oro

- **Nunca** declarar `.kair-hero`, `.kair-kpi`, `.kair-chip`, `.kair-task`, `.kair-mod`, `.kair-seg` sin el prefijo `.kair-premium` (o el scope del módulo).
- **Nunca** usar `margin: 0 auto` en headers que comparten container con cards.
- Para scroll interno: `flex: 1` + `min-height: 0` en TODOS los niveles de la cadena.
- Si un módulo necesita un ajuste puntual, declararlo bajo su propio scope (`.mi-modulo .kair-kpi{...}`) — gana por orden de carga.

### Estado de migración

| Módulo | Usa `kair-premium` | Notas |
|--------|--------------------|-------|
| Dashboard principal | ✅ (📦749) | Piloto — referencia de implementación |
| Configuración | ✅ (📦751) | No usa `kair-premium`: capa propia scoped `.kair-config` + Header System v2 |
| Bandeja Integrada | ✅ (📦752) | No usa `kair-premium`: capa propia `premium.css` (tokens + remapeo legacy) + topbar/segmentado propios. Es un iframe con scope aislado |
| Perfil de Cargo y Profesiograma | ✅ (📦772) | No usa `kair-premium`: tokens premium en su `:root` propio (iframe aislado) + Header System v2 |
| Reportes de Accidentes (FURAT) | ✅ (📦773) | No usa `kair-premium`: tokens premium en su `:root` propio (iframe aislado) + Header System v2 |
| Gestión del Cambio (2.11.1) | ✅ (📦774) | No usa `kair-premium`: capa propia scoped `.gdc-scope` + tokens `--gdc-*` + Header System v2 (marcado EMBEBIDO en el `.js`, no iframe) |
| Restricciones y Remisiones (3.1.6) | ✅ (📦775-779) | No usa `kair-premium`: portal scoped `.rm-portal-scope` + Enviar (flujo completo de 3 pasos, `.remenv-scope`), Control (`.remctl-scope`) y Estadísticas (`.remstat-scope`) embebidos + visor con tokens remapeados; paleta alineada a `kair-design-tokens` |
| Investigación de Accidentes (3.2.2) | ✅ (📦780) | No usa `kair-premium`: portal scoped `.inv-portal-scope` + Realizar/Ver con Header System v2 y tokens `--inv-*` remapeados; se quitó el `<link>` global que filtraba `html`/`body`/`.k-section-card` |
| Registro y Análisis Estadístico (3.2.3) | ✅ (📦783) | No usa `kair-premium`: tokens `--k-*` remapeados a la canónica + Header System v2; se quitaron `.k-section-card`/`.header-back-btn` (clases GLOBALES) y se scopearon las reglas `.k-*`; gráficos Chart.js theme-aware |
| Frecuencia de la Accidentalidad (3.3.1) | ✅ (📦784) | No usa `kair-premium`: tokens propios `--freq-*` scoped + Header System v2; se quitó el `:root` + `*` + `body` GLOBALES y se scopearon 139 selectores; el gráfico SVG lee la paleta con `tok()` |
| Severidad de la Accidentalidad (3.3.2) | ✅ (📦785) | No usa `kair-premium`: tokens propios `--sev-*` scoped + Header System v2; se quitó el `:root` + `*` + `body` GLOBALES; 125 selectores scopados; modo oscuro en los 2 atributos (`dark` + `dark-legacy` con `[data-theme^="dark"]`); tabla blindada (`min-width:0 !important` + `table-layout:fixed`) con 7 anchos fijos que suman 100%; gráfico SVG leyendo la paleta con `tok()`/`palette()`; wrapper `.sev-duo` en paralelo (gráfico+tabla) en maximizada; meses grid 6/12; código muerto eliminado |
| Índice de Mortalidad (3.3.3) | ✅ (📦786) | No usa `kair-premium`: tokens propios `--mort-*` scoped + Header System v2; se quitó el `:root` + `*` + `body` GLOBALES; selectores scopados; modo oscuro en los 2 atributos (`dark` + `dark-legacy` con `[data-theme^="dark"]`); tabla blindada (`min-width:0 !important` + `table-layout:fixed`) con 7 anchos fijos que suman 100%; Chart.js theme-aware con gradientes dark/light; `tok()`/`palette()` en getStatusBadge/getValueColor/renderizar/renderizarTabla; resize handler con cleanup (`window.__mortResizeHandler`); código muerto eliminado (`escapeHtml`); renderer.js parcheado con TOKEN + cache-bust en 2 niveles + sanitizar `<link>` CDN; gráfico y tabla en paralelo en maximizada (`.mort-duo`, `📦786-fix`); test 46/46 |
| Prevalencia de Enfermedad Laboral (3.3.4) | ✅ (📦787) | No usa `kair-premium`: tokens propios `--prev-*` scoped + Header System v2; se quitó el `:root` + `*` + `body` GLOBALES; modo oscuro en los 2 atributos (`dark` + `dark-legacy` con `[data-theme^="dark"]`); tabla blindada (`min-width:0 !important` + `table-layout:fixed`) con 6 anchos fijos que suman 100% (12/12/16/28/10/22); Chart.js theme-aware con gradientes dark/light y `Chart.defaults`; `tok()`/`palette()` en getStatusBadge/getValueColor/renderizar/renderizarTabla/renderFallbackChart; resize handler con cleanup (`window.__prevResizeHandler`); código muerto eliminado (`escapeHtml` + 15 `console.log`); renderer.js parcheado con TOKEN + cache-bust en 2 niveles + sanitizar `<link>` CDN; gráfico y tabla en paralelo en maximizada (`.prev-duo`); test 46/46 |
| Incidencia de Enfermedad Laboral (3.3.5) | ✅ (📦788) | Módulo hermano de Prevalencia (3.3.4) — generado desde sus archivos ya migrados con renombres controlados (`prevalencia`→`incidencia`, `casosEL`→`casosNuevosEL` **case-sensitive** para no romper `totalCasosEL`, `--prev-`→`--inc-`, `__prevResizeHandler`→`__incResizeHandler`) y conservando las etiquetas propias (CASOS NUEVOS EL, Meta <5 Coordinador SST, párrafo extra de metodología, botón Reintentar). Tokens `--inc-*` scoped + Header System v2 + dark en los 2 atributos; tabla blindada con 6 anchos fijos 12/12/16/28/10/22; Chart.js theme-aware; `tok()`/`palette()`; resize con cleanup; gráfico y tabla en paralelo (`.inc-duo`); se agregaron los estilos del error (`kair-error-icon`/`kair-error-msg`/`kair-retry-btn`) que el HTML usaba y la hoja vieja no definía; código muerto eliminado; renderer.js con TOKEN + cache-bust en 2 niveles + sanitizar `<link>` CDN; test 46/46 |
| Medición del Ausentismo (3.3.6) | ✅ (📦789) | **Fase 1** (home + blindaje) + **vistas**: home premium v2 (Header v2 + SVG + dark + theme sync); blindaje de los **7 bloques `<style>`** inyectados en el `<head>` global (~684 líneas) scopados bajo `.aus-scope` (+ `:root --sp-*` → `.aus-scope`, selectores de etiqueta scopados, `@keyframes` genéricos renombrados a `aus*`); `.aus-scope` en el contenedor + los **6 nodos montados en `<body>`**; **Registrar** y **Ver Ausentismo** reescritas con clases premium + SVG (0 colores inline, 0 FA); **Seguimiento de Incapacidades** (KPIs, filtros, tabla, avatar, progress, badges) + **Estadísticas** (tokens `--aus-*` en los bloques `.k-*`/`.es-*` → dark automático); **Consulta de Trabajadores** (tokens canónicos + Header v2 + 7 SVG) y **Generar Informe** (**CDN → local** Google Fonts/FA + tokens + Header v2); **2 inyecciones de Font Awesome CDN eliminadas**; fix del panel de seguimiento (`.aus-scope.seguimiento-backdrop` — forma **self**); tests 110/110 |
| Seguimiento de Gestación (3.3.6) | ⏳ (📦790) | Home migrado: tokens `--v3-*` remapeados a la canónica + dark (2 atributos) + Header System v2 (transparente, título Manrope 800 20px, icon chip 44×44) + contraste del botón primario en oscuro. Quedan **antesala**, **mensual** y **reportes** (mismo patrón) |
| Inducciones | ⏳ | Dialecto propio en `inducciones-view.css` (scoped `.inducciones-container`) |
| Plan de Trabajo | ⏳ | Dialecto propio en `plan-view.html` |
| Otros submódulos | ⏳ | Migrar con este playbook |

### Historial

- **📦748**: Dashboard premium v2 (CSS scoped `.kair-dashboard` en `styles.css`).
- **📦749**: Extracción del dialecto a `shared/kair-premium.css` scoped `.kair-premium`; dashboard migrado como piloto; `styles.css` vuelve a su rol de estilos legacy.
- **📦751**: Configuración del Sistema migrada a premium v2 (capa scoped `.kair-config` + remapeo de tokens legacy; Header System v2 con breadcrumb + icono/título + tabs con subrayado; soporte dark/dark-legacy).
- **📦772**: Perfil de Cargo y Profesiograma (3.1.3) migrado a premium v2 (tokens premium en su `:root`; Header System v2 con breadcrumb + icono/título; tabs con subrayado azul estilo Evaluación Inicial; modo oscuro en los 2 atributos; `destroy()` + cache-bust).
- **📦773**: Reportes de Accidentes (3.2.1 · FURAT) migrado a premium v2 (tokens `--furat-*` remapeados en su `:root`; Header System v2; tabs con subrayado; modo oscuro cubriendo `dark` y `dark-legacy` con `[data-theme^="dark"]`; reset scoped; cache-bust triple).
- **📦774**: Gestión del Cambio (2.11.1) migrado a premium v2: de 6 archivos (logic + 2 css + html + viewer + index) a UN solo par CSS+JS con el marcado embebido; capa scoped `.gdc-scope` + tokens `--gdc-*`; overlays al `<body>` envueltos en `.gdc-scope`; vigía `MutationObserver` + `destroy()`; se conservó exacto el contrato de datos Excel (4 IPC) y la máquina de estados.
- **📦775**: Restricciones y Remisiones (3.1.6) — segunda pasada premium: portal del módulo migrado a premium y **scoped** (`.rm-portal-scope`, se corrigió la fuga de `:root`/`*` al inyectarse con `innerHTML`), visor (`remisiones-view.css`) e informe (`generar-informe-remision.css`) con tokens remapeados a premium + dark en el informe, header del informe alineado con el cuerpo, limpieza de 9 archivos muertos y ~600 líneas huérfanas; el test subió a 62 checks.
- **📦776**: Restricciones y Remisiones (3.1.6) — el flujo de **Enviar Remisión** ahora es UNO SOLO: los 3 pasos (Cargar PDF → Generar informe oficial → Enviar a la EPS) viven dentro del componente premium `enviar-remision-v2` (antes el paso 1 saltaba a la página vieja `generar-informe-remision.html` y a un modal de envío aparte, con otro diseño). El paso 3 trae **vista previa del informe** (nombre del documento + resumen + botón "Ver informe" que abre el visor) y un botón **Cancelar** con confirmación que reinicia el flujo sin borrar nada. Se borraron la página del informe, el modal de envío, `env-modal.css` y ~390 líneas más del `logic.js` (métodos + handlers del bridge viejo).
- **📦777**: Restricciones y Remisiones (3.1.6) — **alineación de la paleta** de `enviar-remision-v2.css` y `control-remisiones-v2.css` a la canónica de la app (`shared/kair-design-tokens.css`, la de Recursos / Gestión Integral). Traían una paleta propia (`#2456d6` azul, `#eef1f7` fondo, `#e3e8f2` borde, `Segoe UI`, radio 14px) que se veía distinta; ahora usan `#2057b8` / `#fbfcfb` / `#e8ebee` / `DM Sans` + `Manrope` / radio 20px, y el modo oscuro `#0f172a` / `#1a2334` / `#6ea8fe`.
- **📦778**: Control de Remisiones (3.1.6) — el Excel real `GI-FO-012` trae **encabezados repetidos y filas vacías** en el medio; el backend las contaba como registros (18 en vez de 8). Ahora `get-control-remisiones-data` **descarta filas vacías y encabezados repetidos** y devuelve **`rowNumbers`** (nº de fila real) para que el guardado por celda A1 no se desalinee.
- **📦779**: Estadísticas de Remisiones (3.1.6) — nueva sección que **deriva métricas del Control** (KPIs + 6 gráficos: sexo, tipo de evaluación, rango de edad, concepto médico, top cargos y estado civil), con normalización de valores inconsistentes del Excel y el mismo dialecto premium v2.
- **📦780**: Investigación de Accidentes e Incidentes (3.2.2) — las 3 vistas (portal + Realizar + Ver) al premium v2; se quitó el `<link>` **global** que filtraba `html`/`body`/`.k-section-card` a toda la app; Header System v2, tokens canónicos, `[data-theme^="dark"]` y cache-bust de los iframes.
- **📦781**: Investigación de Accidentes (3.2.2) — "Ver Investigaciones" ahora aprovecha **todo el ancho** en maximizada (`.inv-body` sin `max-width:1200px` centrado); buscador con tope (`clamp`) y toggle de vista al extremo derecho.
- **📦782**: Investigación de Accidentes (3.2.2) — la vista de LISTA pasa a **2 columnas** en maximizada (`@media (min-width:1360px)`, `repeat(2, minmax(0,1fr))`); la cuadrícula no se toca; el estado vacío y el esqueleto llevan `grid-column: 1 / -1`.
- **📦783**: Registro y Análisis Estadístico (3.2.3) migrado a premium v2 — Header System v2, tokens `--k-*` remapeados a la canónica, scoping total del CSS (se quitaron las clases GLOBALES `.k-section-card`/`.header-back-btn`), modo oscuro en los DOS atributos, chips con `color-mix` y los 9 gráficos Chart.js con colores de tema.
- **📦784**: Frecuencia de la Accidentalidad (3.3.1) migrada a premium v2 — Header System v2, tokens propios `--freq-*` scoped (se quitó el `:root` + `*` + `body` GLOBALES que pisaban tokens y márgenes de TODA la app), 139 selectores scopados, modo oscuro en los DOS atributos y el gráfico SVG leyendo la paleta con `tok()`.
- **📦785**: Severidad de la Accidentalidad (3.3.2) migrada a premium v2 — Header System v2, tokens propios `--sev-*` scoped (se quitó el `:root` + `*` + `body` GLOBALES que pisaban tokens y márgenes de TODA la app), 125 selectores scopados, modo oscuro en los DOS atributos (`dark` + `dark-legacy` con `[data-theme^="dark"]`), tabla con blindaje (`min-width:0 !important` + `table-layout:fixed`) y 7 anchos fijos que suman 100%, gráfico SVG leyendo la paleta con `tok()`/`palette()`, wrapper `.sev-duo` en paralelo (gráfico+tabla) en maximizada, meses grid 6/12, código muerto eliminado (`buildGridLines`/`buildChartPoints`/`escapeHtml`), renderer.js parcheado con TOKEN + cache-bust en 2 niveles + sanitizar `<link>` CDN, test 21/21, EOL normalizado a LF.
- **📦786**: Índice de Mortalidad (3.3.3) migrada a premium v2 — Header System v2, tokens propios `--mort-*` scoped (se quitó el `:root` + `*` + `body` GLOBALES que pisaban tokens y márgenes de TODA la app), selectores scopados, modo oscuro en los DOS atributos (`dark` + `dark-legacy` con `[data-theme^="dark"]`), tabla con blindaje (`min-width:0 !important` + `table-layout:fixed`) y 7 anchos fijos que suman 100%, Chart.js theme-aware con gradientes dark/light y Chart.defaults, `tok()`/`palette()` en getStatusBadge/getValueColor/renderizar/renderizarTabla, resize handler con cleanup (`window.__mortResizeHandler`), código muerto eliminado (`escapeHtml`), renderer.js parcheado con TOKEN `MORT-20260919-v1-premium` + cache-bust en 2 niveles + sanitizar `<link>` CDN, test 38/38, EOL normalizado a LF.
- **📦786-fix**: Índice de Mortalidad (3.3.3) — el gráfico y la tabla ahora van **en paralelo en maximizada**, igual que Frecuencia (3.3.1) y Severidad (3.3.2). Se envolvieron `#chartSection` + `#tableSection` en un `<div class="mort-duo">` con el mismo tratamiento que `.freq-duo`/`.sev-duo`: `grid-template-columns: 1fr` por defecto y `minmax(0,1fr) minmax(0,1fr)` en `@media (min-width:1360px)`, con las 2 tarjetas `display:flex; flex-direction:column` para que se estiren al MISMO alto (el de la tabla) y el `.kair-chart-container` `flex:1; min-height:0` para que el canvas (Chart.js `responsive:true` + `maintainAspectRatio:false`) ocupe el espacio libre sin deformarse. 🚨 **La trampa de este módulo (que NO tienen Frecuencia ni Severidad)**: el JS hacía `chartSection.style.display = 'block'` / `tableSection.style.display = 'block'` con **estilo EN LÍNEA**, y el estilo en línea le gana al CSS → el `display:flex` de la media query nunca aplicaba. Fix: el JS ahora pone `display = ''` (quita la propiedad del estilo en línea; las `<section>` vuelven a su `block` por defecto) y el CSS decide el display. **Regla**: si un módulo fija `display` con `style.display = '...'`, cualquier layout que necesite otro `display` (flex/grid) tiene que quitarse esa propiedad primero, o el CSS pierde. Cache-bust en 2 niveles (`MORT-20260919-v2-duo` + `renderer.js?v=20260919-mortalidad-duo`), test 46/46 (8 checks nuevos: wrapper del duo, grid 1/2 columnas, tarjetas flex, chart container flex:1 y que el JS no fije display en línea). **Medido con arnés real de Electron**: maximizada (inner 1904) → `cols 690px 690px`, chart y table 580×580, lado a lado, sin desborde; ventana normal (inner 1184) → `cols 1113px` (1 columna), apiladas, sin desborde.
- **📦787**: Prevalencia de Enfermedad Laboral (3.3.4) migrada a premium v2 — Header System v2 (breadcrumb + icon chip + título Manrope 800 + subtítulo + acciones con SVG inline), tokens propios `--prev-*` scoped (se quitó el `:root` + `*` + `body` GLOBALES que pisaban tokens y márgenes de TODA la app), modo oscuro en los DOS atributos (`dark` + `dark-legacy` con `[data-theme^="dark"]`), tabla blindada (`min-width:0 !important` + `max-width:100% !important` + `table-layout:fixed`) con **6 anchos fijos que suman 100%** (Mes 12 / Casos EL 12 / Trabajadores 16 / Prevalencia 28 / Meta 10 / Estado 22), Chart.js theme-aware (gradientes, los 4 plugins metaZone/barLabels/promedioLine/metaLine, `Chart.defaults` y tooltip/ejes leyendo la paleta con `tok()`/`palette()`), `tok()`/`palette()` en getStatusBadge/getValueColor/renderizar/renderizarTabla/renderFallbackChart, resize handler con cleanup (`window.__prevResizeHandler`, `removeEventListener` del anterior), **gráfico y tabla en paralelo en maximizada** (`.prev-duo` con el mismo patrón que `.freq-duo`/`.sev-duo`/`.mort-duo` y el `display = ''` en el JS para que el estilo en línea no pise el `flex`), iconos en **SVG inline** (se quitó el CDN de Bootstrap Icons y los `<i class="bi ...">` que nunca renderizaban porque el `<link>` del `<head>` se descarta al inyectar solo `doc.body`), código muerto eliminado (`escapeHtml` + 15 `console.log` de ruido, 2 convertidos a `console.error`), renderer.js parcheado con TOKEN `PREV-20260919-v1-premium` + cache-bust en 2 niveles + sanitizar `<link>` CDN, test 46/46, EOL normalizado a LF. **Medido con arnés real de Electron**: ventana normal (inner 1184) → `cols 1113px` (1 columna), apiladas; maximizada (inner 1904) → `cols 690px 690px`, chart y table 604×604, lado a lado, **0 celdas recortadas**, tabla sin desborde; `dark` y `dark-legacy` → idénticos (`#0f172a` / `#1a2334` / `#e8edf5`).
- **📦788**: Incidencia de Enfermedad Laboral (3.3.5) migrada a premium v2. Es **módulo hermano** de Prevalencia (3.3.4): los archivos originales eran **idénticos salvo renombres**, así que el CSS y el JS se **generaron desde los de Prevalencia ya migrados** con renombres controlados (script `_gen-incidencia.js`), y el HTML se escribió a mano para conservar sus etiquetas propias. Renombres: `prevalencia`→`incidencia`, `Prevalencia`→`Incidencia`, `PREVALENCIA`→`INCIDENCIA`, `PREV-`→`INC-`, `prev-`→`inc-`, `__prevResizeHandler`→`__incResizeHandler`, `prevSlideIn`→`incSlideIn`, `Submódulo 3.3.4`→`3.3.5`. 🚨 **La trampa del renombre masivo**: `casosEL`→`casosNuevosEL` tiene que ser **case-sensitive**; un `-replace` de PowerShell (que es case-INsensitive por defecto) convierte también `totalCasosEL` en `totalcasosNuevosEL` y rompe los totales. Con `String.split().join()` de Node (case-sensitive) `totalCasosEL` no se toca (tiene `C` mayúscula). **Regla**: al clonar un módulo hermano por renombre, usar reemplazos case-sensitive y verificar explícitamente que las variables que COMPARTEN substring (`casosEL` vs `totalCasosEL`) sobrevivan. Se conservaron las diferencias reales de Incidencia: KPI "CASOS NUEVOS EL (AÑO)", Meta "<5 (Coordinador SST)", el párrafo extra `<strong>Meta:</strong>` de la metodología, el `<strong>Interpretación</strong>` con "nuevos casos" y la sección de error con icono + mensaje + botón **Reintentar**. Se **agregaron a la hoja** los estilos del error (`.kair-error-icon`, `.kair-error-msg`, `.kair-retry-btn`) que el HTML usaba y la hoja vieja **no definía** (salían sin estilo). Todo lo demás igual que 📦787: tokens `--inc-*` scoped, Header System v2 con SVG inline (se quitó el CDN de Bootstrap Icons), dark en los 2 atributos, tabla blindada con 6 anchos fijos 12/12/16/28/10/22, Chart.js theme-aware (gradientes + 4 plugins + `Chart.defaults`), `tok()`/`palette()` en getStatusBadge/getValueColor/renderizar/renderizarTabla/renderFallbackChart, resize con cleanup, `.inc-duo` en paralelo en maximizada (con el `display = ''` en el JS), código muerto eliminado (`escapeHtml` + 15 `console.log`, 2 a `console.error`), renderer.js con TOKEN `INC-20260919-v1-premium` + cache-bust en 2 niveles + sanitizar `<link>` CDN, test 46/46, EOL normalizado a LF. **Medido con arnés real de Electron**: ventana normal (inner 1184) → `cols 1113px` (1 columna), apiladas; maximizada (inner 1904) → `cols 690px 690px`, chart y table 619×619, lado a lado, **0 celdas recortadas**, tabla sin desborde; `dark` y `dark-legacy` → idénticos (`#0f172a` / `#1a2334` / `#e8edf5`).

- **📦789**: Medición del Ausentismo (3.3.6) migrada a premium v2 en **dos fases**. **Fase 1 (home + blindaje)**: el home (iframe) pasó a Header System v2 + paleta canónica + modo oscuro (2 atributos) + 10 iconos SVG inline (0 Font Awesome) + `initThemeSync()` (pide el tema al padre y escucha `theme-changed`, porque el iframe se crea DESPUÉS de aplicar el tema); y se **blindaron los 7 bloques `<style>`** que el componente inyectaba en el `<head>` GLOBAL (~684 líneas con `:root --sp-*`, 95 clases sin scope y selectores de etiqueta como `textarea`): todos scopados bajo `.aus-scope` con un transformador CSS propio (respeta `@keyframes` verbatim, recurre en `@media`, preserva comentarios), el `:root` movido a `.aus-scope`, y los `@keyframes` genéricos (`fadeIn`/`slideDown`/`slideUp`) renombrados a `ausFadeIn`/`ausSlideDown`/`ausSlideUp`. 🚨 **Trampa del scopeado en nodos montados en `<body>`**: como el backdrop del panel se appendea a `<body>`, se le puso `.aus-scope` A SÍ MISMO — pero los selectores `.aus-scope .seguimiento-backdrop` exigen un **ancestro**, así que NO aplicaban y el panel quedaba en `translateX(100%)` (fuera de pantalla: el usuario lo reportó como "selecciono un trabajador y no lo muestra"). Fix: variante **self** (`.aus-scope.seguimiento-backdrop`), mismo patrón de 📦761. **Vistas**: Registrar y Ver Ausentismo reescritas con clases premium + SVG (0 colores inline, 0 FA, se conservaron los 15 IDs del form y las clases de delegación); Seguimiento de Incapacidades (KPIs, filtros, tabla, avatar, progress, badges, acciones SVG) y Estadísticas (los bloques `.k-*`/`.es-*` remapeados a tokens `--aus-*` → dark automático, radios 20/12, header v2); **2 inyecciones de Font Awesome CDN eliminadas**; `_injectPremiumViewsStyles()` se llama en `render()` (antes solo en 2 vistas → Seguimiento y Estadísticas quedaban sin estilos). **Consulta de Trabajadores** (tokens canónicos + dark + Header v2 + 7 SVG) y **Generar Informe** (**CDN → local** de Google Fonts y Font Awesome → ya funciona offline, + tokens + Header v2 + contraste del botón en oscuro). Se corrigieron además 2 tests que asertaban el token **compartido** de `renderer.js` en `index.html` (Mortalidad y Prevalencia venían fallando desde 📦788). Test 110/110.
- **📦790**: Seguimiento de Gestación (3.3.6) — **home migrado** (primera de 4 vistas): tokens `--v3-*` (azul viejo `#174ea6`, familia de `auditoria-anual.css`) remapeados a la paleta canónica, radios 20/12, fuente DM Sans; bloque `[data-theme^="dark"]` con los 20 tokens oscuros; Header System v2 (transparente, título **Manrope 800 20px**, icono convertido en **chip 44×44** radio 12 blue-soft); override de contraste del botón primario en oscuro. 🚨 **Bug propio detectado con Electron**: la inserción del bloque oscuro **consumió el `}` de cierre del `:root`**, así que el bloque oscuro quedaba anidado dentro de `:root` (CSS inválido) y **no aplicaba** — se detectó midiendo `getComputedStyle` en tema oscuro (el fondo seguía claro). Quedan **antesala**, **mensual** y **reportes** (mismo patrón).
- **📦791**: 2 fixes posteriores a la migración de Ausentismo/Gestión de la Salud. **(1) Consulta de Trabajadores — icono gigante**: al reemplazar los `<i class="fas ...">` por `<svg>` inline, la regla que les daba tamaño seguía apuntando a `i` (`.ct-empty-state i { font-size: 3rem }`), así que el `<svg>` quedaba **sin ancho/alto** y se estiraba a todo el contenedor (mismo patrón de 📦762). Fix: variante `svg` en las 3 reglas que apuntaban a `i` (`.ct-empty-state`, `.ct-search-title`, `.ct-modal-header h3`) con `width/height` explícitos. **Regla**: al cambiar un `<i>` por un `<svg>`, TODA regla que lo dimensionaba por `font-size` necesita su variante `svg` con `width/height`. Se auditó con Electron midiendo TODOS los SVG de las vistas migradas (home, Registrar, Ver, Seguimiento, Estadísticas): ninguno más tenía el problema. **(2) Home de Gestión de la Salud — la gráfica "Indicadores de Salud" mostraba 0.00 en las 4 barras**: `renderChartSalud()` leía `indicadores.frecuencia`/`.severidad`/`.prevalencia`/`.incidencia`, pero `excel-bridge.leerIndicadores()` NO devuelve esos escalares — devuelve `frecuenciaMensual[]`/`severidadMensual[]` (con `indiceFrecuencia`/`indiceSeveridad` por mes) y `config.prevalenciaEL`/`config.incidenciaEL` (sumas anuales). Como los 4 campos eran `undefined`, `Number(undefined) || 0` daba 0.00. Fix: frecuencia y severidad se derivan del **promedio de los meses con valor** (mismo criterio que el KPI del módulo 3.3.1) y prevalencia/incidencia de `config.*`; se sigue aceptando el escalar si el backend lo agrega (retrocompatible). Verificado con Electron (mock con la forma real del backend): 2.00 / 15.00 / 123.45 / 67.89 (antes 0.00). Tests: `tests/gestion-salud/test-home-indicadores.js` (8/8) + `tests/ausentismo/test-premium.js` 121/121 (11 checks nuevos de Consulta/Informe).
- **📦792**: Popover **"Pendientes" (KairAlerts)** modernizado a premium v2. Es el panel flotante que se abre con la campana (`shared/kair-alerts.js`, 698 líneas) y su CSS vivía en **`styles.css`** (bloque de 334 líneas: `.kair-alerts-panel` + `.kair-alerts-popover` + `.kair-alerts-list`/`__item`/`__empty`). **Estado que tenía**: 28 colores hardcodeados (`#174ea6` azul viejo, `#dc3545` rojo viejo, `#111827`, `#1f2937`, `#f8fafc`…), **0 tokens canónicos**, radio 10px, sombras genéricas y sin las fuentes del sistema; sí tenía dark mode (32 reglas `[data-theme=...]`). **Cambios**: tokens locales **`--ka-*`** scoped bajo `.kair-alerts-panel`/`.kair-alerts-popover` mapeados a la paleta canónica + bloque `[data-theme^="dark"]` con los 15 tokens oscuros (cubre `dark` + `dark-legacy`); **60 reemplazos** de colores hardcodeados → `var(--ka-*)`; radios 10px → **20px** (tarjeta) / 12px (controles); sombra del sistema; **DM Sans** (UI) + **Manrope** (título). 🚨 **Trampa del mapeo de color por valor**: `#111827` se usaba para DOS cosas distintas — **fondo** oscuro del header/footer y **color de texto** — así que un único mapeo (`→ var(--ka-ink)`) dejó el header **claro en modo oscuro** (el color del texto como fondo). Se separó: fondo → `var(--ka-soft)`, texto → `var(--ka-ink)`. **Regla**: antes de tokenizar por valor, verificar si ese hex se usa como superficie y como texto (mapear por PROPIEDAD, no solo por valor). **Dato clave**: `shared/kair-design-tokens.css` **NO tiene variantes dark** (los `--kair-*` son solo claros), por eso el popover necesita sus propios tokens + bloque dark. Verificado con Electron en claro/`dark`/`dark-legacy` (fondo `#ffffff`/`#1a2334`, radio 20px, header `#f3f6f6`/`#1e2738`, título Manrope). Cache-bust de `styles.css` → `20260920-alerts-premium`.
---

## 🆕 Especificaciones técnicas SG-SST · ST-01 a ST-08 (📦749, 2026-09-16)

Contrato técnico de los **próximos submódulos** del SG-SST, derivado del PDF
`kair-plan-trabajo-documento-tecnico` (v1.0) y **adaptado a la arquitectura Electron** de este repo.

📄 **`docs/especificaciones-tecnicas-sg-sst-v1.md`**

Contiene: estado actual, arquitectura y patrones obligatorios (tokens, componentes `.kair-*`,
`.kair-screen`, contratos IPC `{ success, data }`, logging `[K+AIRxxx]`, definición de "hecho"),
mapa de módulos y prioridades **P1/P2/P3**, las 8 especificaciones autocontenidas y el roadmap por
fases.

**Prioridades y carpeta real en el repo:**

| ID | Submódulo | Prioridad | Carpeta |
|----|-----------|-----------|---------|
| ST-01 | Plan de Trabajo SG-SST y presupuesto | P1 | `modules/gestion-integral/plan-trabajo` (+ `modules/recursos/presupuesto`) |
| ST-02 | Comités y Actas (COPASST / Convivencia) | P1 | `modules/recursos/copasst`, `modules/recursos/comite-convivencia` |
| ST-03 | Afiliación al SSSI y vigencias | P1 | `modules/gestion-humana/afiliaciones`, `modules/gestion-humana/documentos` |
| ST-04 | Incidentes, accidentes y PRIC | P2 | `modules/gestion-salud/investigacion-accidentes` |
| ST-05 | Matriz IPERC | P2 | `modules/gestion-peligros/identificacion-peligros` |
| ST-06 | Salud ocupacional (ausentismo y exámenes) | P2 | `modules/gestion-salud/ausentismo`, `modules/gestion-salud/evaluaciones-medicas` |
| ST-07 | Emergencias (brigada, simulacros, recursos) | P3 | `modules/gestion-amenazas/plan-prevencion` |
| ST-08 | Verificación y mejoramiento | P3 | `modules/verificacion/auditoria-anual`, `modules/mejoramiento/acciones-preventivas-correctivas` |

**Uso:** al iniciar cualquier submódulo nuevo, leer primero su ST-xx y seguir el ciclo
auditar → especificar → construir/verificar → documentar. Los contratos IPC propuestos
(`getPlanTrabajo`, `getComites`, `getAfiliaciones`, `getEventos`, `getIperc`, `getSaludOcupacional`,
`getEmergencias`, `getVerificacion`) se conectan en la fase correspondiente, con verificación
independiente.

> **Nota:** el PDF original asumía prototipos HTML autocontenidos en `public/`+`download/`. Este repo ya
> es Electron (`modules/` + `renderer.js` + `preload.js`), y el login/splash/selección de empresa ya
> está integrado → la "Fase 0" del PDF se reduce a conectar contratos reales faltantes.

---

## 🆕 Configuración del Sistema · Premium v2 (📦751, 2026-09-16)

La sección **Configuración** (`components/config/config-viewer.html`, ~7.4k líneas) se carga en un
`<iframe>` desde `renderer.js` → `showSettingsPage()`. Fue migrada al estilo **premium v2**.

### Estrategia clave: remapeo de tokens (no reescribir CSS)

El diseño legacy de Configuración era **100% variable-driven**: todo su CSS y sus `style="..."` en
línea usan `var(--primary)`, `var(--bg-card)`, `var(--text-muted)`, `var(--font-heading)`,
`var(--radius*)`, `var(--shadow*)`. Por eso **no se reescribió el CSS existente**: se cargó
`shared/kair-design-tokens.css` y se **remapearon esas variables** a los tokens premium dentro de
`.kair-config` (la clase del `<body>`). Resultado: todo el CSS previo + los estilos en línea adoptan
el look premium sin tocar el markup de las 6 secciones.

```css
.kair-config{
  --primary: var(--kair-blue); --primary-hover:#1a4a9e;
  --bg-general: var(--kair-canvas); --bg-card: var(--kair-card);
  --border-color: var(--kair-line); --border: var(--kair-line);
  --text-main: var(--kair-ink); --text-muted: var(--kair-muted);
  --font-heading: var(--kair-font-display); --font-body: var(--kair-font-ui);
  --radius: var(--kair-radius-control); --radius-md:10px; --radius-lg: var(--kair-radius-card);
}
```

**Bug fix incluido**: `--border` y `--radius-md` se usaban en el archivo pero **no estaban
definidos** (eran declaraciones inválidas); ahora quedan definidos en la capa premium.

> **Técnica reutilizable**: si un módulo/legacy es variable-driven, migrar por **remapeo de tokens**
> (1 bloque CSS) en vez de reescribir reglas una por una. Mucho menor riesgo.

### Header System v2 (patrón oficial)

El header sigue el patrón de `modules/recursos/capacitaciones/capacitaciones-view.html`:

```
.cfg-header                 ← transparente sobre el canvas (sin card/borde/sombra)
  .cfg-breadcrumb           ← Inicio › Configuración (último en negrita, "Inicio" → goHome())
  .cfg-header-row
    .cfg-header-left        ← .cfg-header-icon (42×42, radio 12, blue-soft) + h3 + p
    .cfg-header-right       ← .cfg-back-btn (outline)
  .cfg-tabs                 ← tabs con subrayado: border-bottom 1px gris + activa 2px azul
```

- **Iconos en SVG inline** (feather-style, stroke 1.8-1.9). ⚠️ `config-viewer.html` **NO carga**
  Font Awesome ni Bootstrap Icons: los `<i class="fas ...">` / `<i class="bi ...">` que quedan en el
  archivo **no renderizan**. Para iconos nuevos usar **SVG inline**.
- Se conservó la clase **`nav-tab`** en los botones de tab porque `switchTab()` y
  `validateUserPermissions()` la usan (`document.querySelector('.nav-tab[onclick*="\'usuarios\'"]')`).
  **No renombrar** `nav-tab` ni los `onclick="switchTab('x', this)"`.
- Los IDs `tab-<seccion>` y `goHome()` también se conservaron intactos.

### Modo oscuro

La capa premium incluye overrides de tokens para `[data-theme="dark"]` y `[data-theme="dark-legacy"]`
(el padre aplica el tema sobre `document.documentElement` del iframe).

### Cache-bust

El iframe se carga con token en `renderer.js` (`showSettingsPage`):
`components/config/config-viewer.html?v=20260916-premium`. **Bumpear al modificar el archivo.**

### Verificación

`node main/test-config-premium-v2.js` → **37/37 OK** (tokens, capa premium, header v2, tabs,
dark, integridad de llaves/HTML, cache-bust y handlers intactos).

---

## 🆕 Bandeja Integrada · Premium v2 (📦752, 2026-09-17)

La **Bandeja Integrada** (`renderer/bandeja-integrada/`) se migró al look premium v2 del
diseño objetivo `kair-bandeja.html` (prototipo autocontenido que pasó el user): topbar con
breadcrumb + icono/título + chip de fecha + segmentado **Agenda / Correo**, 4 KPI cards,
sidebar de tarjetas (mini-calendario, tipos de evento con contador, integración correo) y
el correo (toolbar, carpetas, lista, lector) + agenda (mes/semana/día/programar) re-skineados.

### Estrategia: 2 capas (mismo patrón que Configuración 📦751)

1. **Remapeo de tokens.** `styles.css` (5.778 líneas, legacy Gmail-style) es **100%
   variable-driven**. `premium.css` define los **tokens premium v2** (`--kair-surface`,
   `--kair-blue: #2057B8`, `--kair-sh-*`, `--kair-r-*`, `--kair-font-t/b`) y **remapea los
   tokens legacy** a sus equivalentes premium (`--kair-primary`, `--kair-bg-card`,
   `--kair-text-muted`, `--kair-text-light`, `--email-*`, `--kair-shadow-*`, `--radius`).
   Resultado: todo el CSS legacy adopta la paleta premium **sin reescribirlo**.
2. **Recetas de componentes** para donde la geometría legacy no coincide: topbar,
   KPI cards, sidebar, filas de correo, carpetas, lector, toolbar de agenda, celdas del
   mes, modales, redactor, toasts, scrollbar y responsive.

`premium.css` se carga **después** de `styles.css` en `index.html` → gana por cascada a
igual especificidad. **No usa la clase `kair-premium`** de `shared/kair-premium.css` (el
iframe tiene su propio scope y su propio dialecto, igual que Configuración con `.kair-config`).

### Archivos modificados

| Archivo | Cambio |
|---------|--------|
| `renderer/bandeja-integrada/premium.css` | **NUEVO** (1.788 líneas). Tokens + remapeo + recetas premium. |
| `renderer/bandeja-integrada/index.html` | Topbar premium (`.kair-top`), segmentado `#tab-agenda`/`#tab-correo`, KPI `.kpis`, sidebar sin tarjeta propia. |
| `renderer/bandeja-integrada/app.js` | `renderKpiStrip` (KPI cards que navegan), `renderSidebar` (mini/tipos/sidecard), `renderHeaderState` (segmentado + chip de fecha), `bindHeader` (tabs + guard del search), `setCalendarVisible()`. |
| `renderer.js` | Cache-bust del iframe `?v=683` → `?v=685`. |
| `main/test-bandeja-premium-v2.js` | **NUEVO**. Smoke test estático (37 checks). |

### Hallazgo crítico: 12 archivos JS huérfanos

`index.html` carga **solo `app.js`** (+ `data.js`, `icons.js`, `kair-calendar*.js`,
`colombia-festivos.js`, `file-viewer`). **No** carga `init.js`, `handlers.js`, `state.js`,
`helpers.js`, `mail-operations.js`, `calendar-operations.js`, `compose-modal.js`,
`event-modal.js`, `render-mail-list.js`, `render-mail-detail.js`, `render-sidebar.js`,
`render-calendar.js`. Esos 12 archivos tienen un **contrato DOM paralelo y divergente**
(emiten clases que no existen en vivo, p. ej. `kair-sidebar__minical`) y referencian helpers
inexistentes. **`app.js` es el único contrato vivo: cualquier rediseño se hace ahí.**
Ojo: `init.js:40` hace `innerHTML=""` de `#kair-app` y reconstruye el skeleton — si algún día
se agrega ese `<script>`, **destruye el topbar de `index.html`**.

### Contrato DOM del topbar (lo que NO se puede renombrar)

`bindHeader()` y `renderHeaderState()` corren en `init()` **sin guards**, así que estos IDs
deben existir siempre en `index.html`: `#btn-back`, `#btn-refresh`, `#refresh-icon`,
`#btn-compose`, `#btn-signature`, `#gmail-indicator`, `#gmail-indicator-text`, `#kpi-strip`,
`#sidebar`, `#content-area`, `#mail-list-container`, `#mail-detail-container`,
`#calendar-slide`, `#footer-events-count`, `#footer-view`, `#modal-overlay`, `#event-modal`,
`#toast-container` y los `#fv-*`. `renderFooter()` tampoco tiene guards.

### Cambios intencionales respecto de la versión anterior

- **Se eliminó `#panel-toggle`** (el botón-flecha entre sidebar y contenido) → lo reemplaza
  el segmentado Agenda/Correo, que **fija** el estado (`setCalendarVisible(true|false)`) en
  vez de alternarlo. Se conservan `#content-area[data-calendar-visible]` y
  `#calendar-slide[data-visible]`, que es de lo que depende el CSS del slide.
- **Se eliminó del topbar el buscador `#search-input`** (el binding quedó con guard): la
  búsqueda vive en `#mail-search-input` del panel de correo y escribe el mismo
  `state.searchQuery`. Antes era invisible igual, porque `styles.css` ocultaba el header
  completo (`.kair-header { display:none !important }`).
- **Se eliminaron** el chip de empresa `#company-name` (el scope de empresa se ve en el
  toggle "Todas las empresas" de la toolbar de la agenda), los iconos decorativos de
  notificaciones/configuración (no tenían handler) y el botón de prueba `#btn-fv-test`
  (`wireFileViewerDemo()` ya validaba con `if (btn && input)`; el preview de adjuntos sigue
  funcionando por `#fv-file-input`).
- **El CTA "Redactar" del topbar es solo icono** para no duplicar el "Redactar" con label de
  la toolbar del correo (que es donde lo pone el diseño objetivo).

### Cache-bust (doble)

1. `renderer.js` → `renderer/bandeja-integrada/index.html?v=685` (el iframe).
2. `index.html` → `styles.css?v=…`, `premium.css?v=20260917-premium-fix1` y `app.js?v=…` (los
   sub-recursos del iframe se cachean aparte del documento).

### Verificación

`node main/test-bandeja-premium-v2.js` → **42/42 OK** (topbar, contrato DOM crítico, render
premium en app.js, capa CSS, cache-bust y los 5 checks de regresión de los bugs de 📦752-fix1).
Correr también los smoke tests históricos de la bandeja (`main/test-compose-bem.js`,
`main/test-auditoria-visual.js`).
Nota: `test-compose-bem.js` y `test-auditoria-visual.js` ya venían fallando antes de 📦752
(buscan reglas `.message-block--expanded` y `.kair-mail-message__avatar{width:32px}` que no
existen en el repo).

### 🐛 Bugs de la primera pasada (📦752-fix1, encontrados en la validación visual)

La primera versión se veía **casi vacía y lavada**. Dos causas, ambas en `premium.css`:

1. **`.kair-layout` quedó con 3 columnas** (`250px 26px 1fr`) después de retirar el
   botón-flecha `#panel-toggle`. Al quedar solo 2 hijos (sidebar + área de contenido), el
   contenido se acomodó en el **carril de 26px** → la lista de correos y el calendario se
   veían como una tira vertical de ~5px. **Fix**: `grid-template-columns: 250px 1fr` (y las
   dos media queries: `224px 1fr` y `1fr`). Lección: al sacar un hijo de un grid, revisar
   SIEMPRE el `grid-template-columns` de las 3 declaraciones (base + 2 breakpoints).

2. **`.kair-modal-overlay` declaraba `display: flex` en la regla base.** El modal vive en
   `index.html` con el atributo `hidden`, y **quien lo oculta es la regla del NAVEGADOR**
   (`[hidden] { display: none }`). Como una regla propia gana sobre la del navegador, el
   overlay quedó **visible siempre**: un velo `rgba(...,.45)` + `backdrop-filter: blur(2px)`
   tapando toda la bandeja. **Fix**: la regla base NO declara `display`; el `display:flex`
   va en `.kair-modal-overlay:not([hidden])` (mismo patrón que el CSS legacy).
   **REGLA PARA FUTURAS CAPAS**: en este módulo, si un elemento del HTML lleva el atributo
   `hidden` (p. ej. `#modal-overlay`, `#fv-overlay`, `#mail-details-panel`), la capa nueva
   **NUNCA** debe declarar `display` en su selector base.

También se corrigió que `.kair-toast` no capturaba clicks: `#toast-container` es
`pointer-events: none` (para no bloquear la UI) pero la píldora necesita
`pointer-events: auto`, porque adentro viven los botones de "Deshacer" y "Posponer".

Los tres casos quedaron **blindados con checks de regresión** en
`main/test-bandeja-premium-v2.js` (bloques 6.a/6.b/6.c) → el test pasó de 37 a **42 checks**.

### Pendiente de validación visual

Falta revisar en pantalla: (1) que el scroll interno de la lista de correos y del lector
funcione bien tras cambiar `.kair-mail-stack` a 388px, (2) el aspecto del sidebar de 3
tarjetas en la columna de 250px, (3) contraste del modo oscuro si el padre aplica tema
(esta capa **no** define overrides dark).

---

## 🆕 Bandeja Integrada · Firma de correo con imagen (📦753, 2026-09-18)

El modal **"Firma de correo"** se rediseñó al estilo premium v2 y ahora permite **texto +
imagen**. La imagen viaja **dentro del correo** (no como archivo adjunto).

### Cómo viaja la imagen: inline con Content-ID (CID)

Un `data:image/...;base64` dentro del HTML **no sirve**: Gmail web y la mayoría de los
clientes lo bloquean al recibir. Un adjunto normal tampoco: el destinatario la vería como
archivo suelto. La forma correcta es **imagen en línea**:

```html
<img src="cid:kair-firma@kair" alt="Firma" style="max-width:420px">
```
```mime
Content-Type: image/png; name="firma.png"
Content-Disposition: inline; filename="firma.png"
Content-Transfer-Encoding: base64
Content-ID: <kair-firma@kair>
```

Esto obliga a envolver el `multipart/alternative` en un **`multipart/related`**. La
estructura MIME resultante (4 casos) vive en **`buildRawMessage()`**
(`shared/google-gmail.js`), que se **extrajo de `sendMessage()` y se exportó** para poder
testearla sin OAuth:

| Caso | Estructura |
|------|-----------|
| Sin adjuntos ni imagen | `multipart/alternative` (text/plain + text/html) — comportamiento original |
| Con imagen | `multipart/related` (alternative + imagen inline) |
| Con imagen + adjuntos | `multipart/mixed` ( `related`(alternative + imagen) + adjuntos ) |
| Solo adjuntos | `multipart/mixed` (alternative + adjuntos) — comportamiento original |

**REGLA**: el `related` va SIEMPRE adentro del `mixed` y **antes** de los adjuntos; el orden
inverso rompe la resolución del `cid:`.

### Contrato IPC (sin cambios de plomería)

`sendMessage()` acepta un campo nuevo opcional:

```js
window.electronAPI.googleGmail.sendMessage({
  to, cc, subject, body, inReplyTo, references, threadId, attachments,
  signatureImage: { name: 'firma.png', mimeType: 'image/png', data: '<base64 SIN el prefijo data:...>' }
});
```
`main.js` ya reenvía las options tal cual (`Object.assign({configPath}, options)`) y
`preload.js` también, así que **no hubo que tocar ni el IPC ni el preload**. Los otros 3
call sites de `sendMessage` no pasan el campo → comportamiento idéntico al anterior.

### Persistencia (localStorage)

| Clave | Contenido |
|-------|-----------|
| `kair.emailSignature` | Texto de la firma (como antes) |
| `kair.emailSignatureImage` | `{ dataUrl, mimeType, name, size }` |

- **Límite: 400 KB** (`SIG_IMAGE_MAX_BYTES`) — entra cómodo en la cuota de localStorage y en
  el peso del correo (base64 infla ~33%).
- Formatos: PNG, JPG, WEBP, GIF (`SIG_IMAGE_MIMES`). Cualquier otro se rechaza con toast.
- El helper `getSignatureImage()` devuelve `{name, mimeType, data}` **sin** el prefijo
  `data:...;base64,` (el backend espera base64 puro).
- La firma (texto e imagen) **no se agrega en reenvíos**, igual que antes.

### UI del modal (premium v2)

- ⚠️ **Bug corregido**: el CSS legacy pintaba `.kair-signature-modal__header` con
  `background: #404040` y el título en blanco. La capa premium sobreescribía la tipografía
  pero **no el fondo**, así que el título quedaba oscuro sobre oscuro. Ahora la regla premium
  fija `background: var(--kair-surface)` + `color: var(--kair-text)`.
- El modal pasó de 8px a **20px** de radio (`--kair-r-md`), con icono+subtítulo en el header,
  hint azul, labels en versalitas, caja de imagen (subir / miniatura + cambiar / quitar),
  vista previa en vivo (imagen arriba, texto abajo) y pie con "Borrar firma" en tono de
  peligro + Cancelar + Guardar.
- El overlay de firma mantiene `z-index: 450000` (debajo del modal de eventos 500000).

### Verificación

`node main/test-firma-imagen.js` → **60/60 OK**. No es un test de patrones: **ejecuta
`buildRawMessage()` y `extractAttachments()` de verdad** y valida la estructura MIME
(boundaries, `Content-ID`, `Content-Disposition: inline`, base64 partido en líneas de ≤76,
orden related→adjuntos) en los 4 casos, la clasificación inline vs adjunto de las partes, más
los checks estáticos de UI/CSS y del refresco.

### 🐛 Bugs encontrados en la prueba real de envío (📦753-fix1)

**1. La firma se veía como "1 archivo adjunto" y no dentro del cuerpo.** Dos causas:

- **`sanitizeHtml()` reemplazaba los `cid:` por un pixel transparente 1x1** (decisión de
  📦690 para evitar el `ERR_UNKNOWN_URL_SCHEME` en consola). Resultado: la imagen **nunca** se
  veía. **Fix**: ahora anota el Content-ID en `data-kair-cid` (y deja el pixel como src
  provisorio) y una función nueva, **`hydrateInlineImages(root, mail)`**, busca las partes en
  línea del mensaje, las descarga con `googleGmail.downloadAttachment` y cambia el `src` por un
  **data URL** (con caché en memoria por `messageId:attachmentId` para no re-descargar en cada
  render). Se llama al final de `renderMailDetail()`.
- **`extractAttachments()` listaba CUALQUIER parte con nombre de archivo como adjunto**, así que
  la imagen en línea aparecía en la barra "N archivos adjuntos". **Fix**: el parser ahora
  expone `contentId`, `disposition` e `isInline` (lee los headers `Content-ID` y
  `Content-Disposition` de cada parte); el renderer **excluye del listado** las partes en línea y
  `hasAttachment` solo cuenta las que no son inline (un correo con solo firma-imagen ya no
  muestra el clip en la lista).

**Persistencia**: `email_attachments` sumó las columnas `content_id` y `disposition`
(CREATE TABLE + migración idempotente en `EMAIL_MIGRATIONS_SQL`, mismo patrón que las columnas
de 📦647-fix2). El parser → `email-sync.js` → `email-db.saveAttachment()` las guardan.
⚠️ **Los mensajes ya cacheados** tienen esas columnas en NULL, así que su imagen aparece como
adjunto hasta que se re-sincronicen (el sync re-inserta los adjuntos de los últimos 25 hilos en
cada corrida: se auto-cura solo).

**2. La bandeja tardaba hasta ~2 minutos en reflejar un correo enviado.** Tres causas:

- El bloque post-envío sincronizaba **siempre INBOX**, pero el correo recién enviado vive en
  **Enviados** → no aparecía hasta el próximo auto-refresh. **Fix**: helper nuevo
  `refreshFolderNow(folder)` (sincroniza + relee + repinta **si esa carpeta es la visible**) y el
  post-envío refresca **la carpeta visible + SENT** al instante.
- El auto-refresh corría **cada 60 s**. **Fix**: **30 s**.
- Al volver a la app, `visibilitychange` solo **reiniciaba el timer** (hasta 60 s de espera).
  **Fix**: ahora sincroniza **de inmediato**.

Además, el merge de threads (preservar `messages`/`body`/`body_html`/`attachments` + las marcas
locales de leído/destacado) que estaba **duplicado en 2 lugares** se extrajo a
**`applyThreadsToState(threadsData)`**, usado por las 3 rutas de refresco.

### 🐛 Segunda ronda de la prueba real (📦753-fix2)

**1. La imagen de firma tardaba ~10 s en aparecer.** Causa raíz medida: el
`GmailRateLimiter` (`shared/google-gmail.js`) entrega **40 tokens por ventana de 60 s** y el
sync pide ~26 llamadas de golpe; cuando la ventana se agota, **todo** espera al próximo
refill (hasta 60 s). Abrir un correo y traer su imagen quedaba detrás del sync. Fixes:

- **Reserva de tokens para el user**: el tráfico de fondo nunca usa los últimos **8** tokens
  (`PRIORITY_RESERVE`). `GmailRateLimiter.run(fn, { priority: true })` sí puede usarlos; el
  sync va **sin** `priority`.
- **Prioridad** aplicada en `downloadAttachment` (imagen/adjunto) y `sendMessage` (enviar).
- **Caché en disco** en el handler `google-gmail:download-attachment`:
  `userData/email-attachments/<messageId>/<attachmentId>.b64`. Cada imagen se descarga **una
  sola vez**; después es instantánea y no consume cuota.
- **De-duplicación** de pedidos en vuelo (`_inlineImgPending`) y **placeholder**
  (`.kair-inline-img--loading`) mientras baja, para que no parezca que el correo no tiene imagen.

**2. Correos ya leídos volvían a aparecer como NO leídos.** Causa raíz: en
`email-db.saveMessage()` había un `UPDATE email_threads SET has_unread = 1` **incondicional**
para cualquier mensaje que no fuera del user (Loop2-fix). Como el auto-refresh re-guarda los
últimos 25 hilos en cada corrida, **cada sincronizado volvía a marcar como no leído** lo que
el user ya había leído (el mark-read local se perdía; el punto azul de la lista sale de
`thread.has_unread` → `threadToMail()`). Se notaba más al bajar el intervalo a 30 s.

Fix: **`recomputeThreadUnread(threadId)`** recalcula el flag desde los labels reales
(`label_ids LIKE '%"UNREAD"%'`, ignorando enviados y borradores) y se ejecuta **después** de
guardar el mensaje. Un correo nuevo sin leer se sigue marcando ✓; uno ya leído no revive.

### Verificación

`node main/test-firma-imagen.js` → **83/83 OK** (incluye la estructura MIME real, la
clasificación inline vs adjunto, el refresco, la reserva del rate limiter, el caché en disco,
el recálculo del "no leído" y el envío real desde la respuesta rápida).

### 🐛 Tercera ronda de la prueba real (📦753-fix3)

**La respuesta rápida no enviaba nada.** El botón **"Enviar"** de la barra de respuesta del
lector (`.kair-mail-detail__reply`) **no enviaba**: abría el redactor flotante con el texto
prellenado (`openComposeModal("reply", mail)` + un `setTimeout` que copiaba el texto). El user
creía que la respuesta ya había salido, cerraba el redactor, y **la respuesta nunca se enviaba
ni aparecía en Enviados** (de ahí que el último enviado fuera el correo de prueba anterior).

Fix: el botón ahora **envía directo** (como Gmail), reutilizando `sendComposedMail()`:

- Resuelve el destinatario con `getMailDisplayContact(mail)` (remitente en Recibidos,
  destinatario en Enviados), arma el asunto con `RV:` si no lo tiene, y manda
  `isReply: true` + `threadId` para que quede **en el mismo hilo**.
- Incluye la firma (texto + imagen) y el quote del original, igual que el redactor.
- Deshabilita el botón con "Enviando…" y lo restaura al terminar; limpia el input si salió bien.
- **`sendComposedMail()` ahora devuelve `true`/`false`** (antes devolvía `undefined` siempre) y
  **`opts.closeModal` pasó a ser opcional** (`typeof === 'function'`), porque la respuesta
  rápida no tiene modal que cerrar. Cambio backward-compatible: el redactor no usa el retorno.

### 🐛 Cuarta ronda: el sync vencía a los 120 s y Enviados nunca se actualizaba (📦753-fix4)

**Síntoma**: tras enviar desde la respuesta rápida, el correo no aparecía en Enviados, y en la
consola salía `[BandejaIntegrada] Background sync failed: El sync tardó más de 120s sin
responder`. Causa raíz **de mi propia optimización anterior** (📦753-fix2): al subir la
frecuencia de sincronizado (30 s + foco + post-envío) el consumo superó el cupo de Gmail.

**La cuenta del cupo** (esto es lo importante para no repetirlo):

- `GmailRateLimiter` entrega **N tokens por ventana de 60 s** y **todo** pasa por ahí.
- Un sync de 25 hilos cuesta **26 requests** (`messages.list` + 1 `messages.get` **por mensaje**,
  en lotes de 3 con 500 ms de espera) → ~5 s mínimo, y ~26 tokens.
- Con el cupo viejo (**40/min**, y encima 8 reservados → 32 para el fondo) **UN solo sync ya casi
  agotaba la ventana**. El segundo sync (Enviados) esperaba al siguiente minuto, y si se
  acumulaban dos ventanas **vencía a los 120 s** (timeout del handler IPC en `main.js:2020`).
- Resultado: la carpeta Enviados quedaba con datos viejos y el correo recién enviado no
  aparecía **aunque el envío hubiera salido bien**.

**El cupo real de Gmail** es 250 unidades/usuario/segundo y `messages.get` cuesta 5 unidades →
~3.000 lecturas/min. El valor de 40/min era ~1,3 % del cupo real (margen absurdo).

Fixes:

- **Cupo 40 → 120 requests/min** (`REFILL_RATE`) y **reserva del user 8 → 25**. Con eso el fondo
  tiene ~95 tokens/min: alcanza para 3 syncs/min y sobran tokens para lo interactivo.
- **Refresco de Enviados más barato**: después de enviar se piden **8 hilos** (el enviado es el
  más nuevo) en vez de 25 → ~9 requests en lugar de 26.
- **No apilar syncs por carpeta**: `_folderSyncInFlight[folder]` — si ya hay un sync corriendo
  para esa carpeta, se reutiliza esa promesa (el auto-refresh + el post-envío + el foco podían
  encolar 3 syncs idénticos y agotar el cupo).

**Lección**: al subir la frecuencia de un refresco hay que rehacer la cuenta del cupo
(`requests por sync × syncs por minuto ≤ tokens por ventana − reserva`). Un cupo pensado para
"un sync cada 60 s" no aguanta "un sync cada 30 s + uno por envío + uno por foco".

### Pendiente

- Re-validar en pantalla: (1) que la imagen aparezca rápido y con placeholder mientras baja,
  (2) que un correo leído **no** vuelva a marcarse como no leído tras un par de sincronizados,
  (3) que un correo enviado aparezca **en segundos** en Enviados (respuesta rápida y redactor),
  (4) que no vuelva a aparecer el error "El sync tardó más de 120s sin responder" en consola.
- Cache-bust: iframe `?v=690`, `premium.css?v=20260918-firma-imagen-fix2`,
  `app.js?v=20260918-firma-imagen-fix4`. → **superado por 📦754/📦755**: hoy es `?v=695`,
  `premium.css?v=20260918-paginacion-correos` y `app.js?v=20260918-paginacion-correos-fix2`.

---

## 📦754 · Bandeja Integrada — toolbar compacta (2 filas en vez de 5)

**Pedido del user**: "mejorar esta sección para ahorrar espacio y que sea más intuitiva, sin quitar
espacio y que este espacio sea aprovechado para tener más espacio para mostrar correos manteniendo
mi estilo premium" (apuntando a la zona `[+ Redactar] [⟳ Sincronizar] [≡ Reciente ▾]` + buscador +
3 filas de chips de carpetas).

### Antes vs después

| | Antes | Ahora |
|---|---|---|
| Filas de "chrome" antes del primer correo | **5** (acciones / buscador / 3 filas de carpetas) | **2** (toolbar / fila de carpetas) |
| Acciones | Redactar + Sincronizar (con etiqueta) | Redactar (**con** etiqueta) + Sincronizar (**solo icono**, tooltip) |
| Buscador | Fila propia (38px) | Dentro de la toolbar (32px, `flex: 1`) |
| Orden | Botón en la barra de acciones | Botón al final de la misma fila (solo icono + tooltip con el orden actual) |
| Carpetas | 11 chips en 3 filas (`flex-wrap: wrap`) | **2 chips** (Recibidos · Enviados) + `Más ▾` con **9 filtros** (No leídos, Marcados, Reuniones + las 6 carpetas de Gmail) |

### Decisiones y por qué

1. **El panel de correos mide 388px** (`330px` bajo 1280px de ventana, `1fr` en mobile — ver
   `.kair-mail-stack grid-template-columns`). Ese ancho manda: no entran 3 etiquetas + buscador.
   Por eso `Sincronizar` y `Orden` quedan **solo icono** con `title`. El orden no-default se pinta
   azul (`data-active="true"`) para que el estado se vea sin etiqueta.
2. **A la vista solo `Recibidos` y `Enviados` (fix7)**: con esos 2 chips + `Más ▾` la fila de
   carpetas es UNA línea y la bandeja queda en 2 líneas de controles en total (el pedido explícito
   del user). Todo lo demás vive en el menú `Más ▾`: las 3 vistas rápidas (`unread`, `flagged`,
   `meeting`) **primero**, un separador, y después las 6 carpetas de Gmail (`drafts`, `trash`,
   `spam`, `starred`, `important`, `archive`). El botón muestra la vista activa, así el filtro
   nunca se "pierde".
3. **`applyFilter(f)`** — la lógica del click (cambiar `state.mailFilter`, `_resetMailListScroll`,
   y recargar la carpeta si `isFolder`) se extrajo a una función y la usan **los chips y el menú**.
   Antes estaba inline en el forEach de los chips.
4. **La fila de carpetas usa `flex-wrap: wrap` + `display: contents` (fix6)**: la primera versión
   usaba UNA línea con `overflow-x: auto` y, con 388px de panel, el último chip visible quedaba
   **cortado a la mitad** (se veía como un error de dibujado, ver la captura del user). Con
   `.kair-mail-list-filters { display: contents }` los chips son items de la fila y envuelven junto
   con el botón `Más`. Desde el fix7 no hace falta envolver (son 3 elementos) pero el wrap queda
   como red de seguridad en ventanas angostas.
5. **El menú `Más` se ancla a LA FILA, no al botón**: `.kair-mail-filter-row { position: relative }`
   y `.kair-mail-folders-menu { position: absolute; right: 0; top: calc(100% + 2px) }`. Si se
   anclara al botón, al envolver el botón a la 2ª línea el menú de 198px se saldría del panel.
   Con 9 items además lleva `max-height: 70vh; overflow-y: auto` para no salirse en ventanas bajas.
6. **Un solo listener global** para cerrar el menú (`handleFoldersMenuOutsideClick` +
   `handleFoldersMenuEscape`, registrados al cargar y removidos en `destroy()`). Lo obvio era
   registrar el listener dentro del render de la lista, pero `renderMailList` corre en **cada**
   `render()` → se acumulaban handlers.

### Pitfalls confirmados (ampliación de la regla histórica)

1. **`display` + `[hidden]`**: `.kair-mail-folders-menu` NO declara `display` en su regla base;
   el `display:flex` vive en `.kair-mail-folders-menu:not([hidden])`. Si se declara en la base,
   pisa el `[hidden] { display:none }` del navegador y **el menú queda siempre abierto** (mismo bug
   que el `.kair-modal-overlay` del 📦752). El test lo valida explícitamente.
2. **El helper `el(tag, attrs)` de `app.js` NO soporta el atributo `hidden`** (solo `class`, `html`,
   `data-*`, `style`, `onClick/onInput/onChange`, `title`, `aria-label`, `type`, `placeholder`,
   `value`). `el("div", { hidden: true })` se ignora en silencio → hay que hacer `menu.hidden = true`
   después de crearlo.
3. **Especificidad de `:first-child`**: al sacar el botón de orden de `.kair-mail-compose-bar`,
   `:first-child` volvió a apuntar a "Redactar" (que es el que debe verse azul). Mover botones entre
   contenedores cambia qué elemento matchea `:first-child` — revisar los estilos que dependen de eso.

### Validación

- `node main/test-bandeja-toolbar-compacta.js` → **48/48 OK** (nuevo).
- `node main/test-bandeja-premium-v2.js` → 42/42 OK · `node main/test-firma-imagen.js` → 88/88 OK.
- Validado en pantalla por el user (2 rondas de capturas).

### fix6 (feedback visual del user sobre 📦754)

El user probó y mandó 2 capturas: la toolbar y el menú se veían bien, pero el chip **"No leídos"
quedaba cortado a la mitad** contra el borde de la tira (la fila tenía `overflow-x: auto` y con
388px de panel no entraban las 6 carpetas). Ajustes aplicados:

- `.kair-mail-filter-row`: `flex-wrap: wrap` + `position: relative` (bloque contenedor del menú).
- `.kair-mail-list-filters`: `display: contents` → sus chips son items de la fila y envuelven
  junto con el botón `Más` (el wrapper deja de aportar caja; ya no hay scroll horizontal).
- Etiqueta `all`: "Bandeja de entrada" → **"Recibidos"** (la tab de arriba ya dice el nombre largo).
- Chips más compactos: fuente 11.5px, padding `5px 10px`, gap 5px.
- `@media (max-width: 1280px)`: se esconden los iconitos de las carpetas (el panel baja a 330px).
  El chevron del botón `Más` NO se esconde.
- **El menú `Más` ahora se ancla a la FILA** (`right: 0` contra `.kair-mail-filter-row`): al
  envolver, el botón puede caer en la 2ª línea y, si el menú se anclara a él, se saldría del panel.

### fix7 (pedido explícito del user: "así lo quiero", 2 líneas)

**Línea 1**: `[+ Redactar] [⟳] [buscador flexible] [≡ ▾]` — sin cambios.
**Línea 2**: `[Recibidos 22] [Enviados] [Más ▾]` — `PRIMARY_FILTERS = ["all", "sent"]`.

Todo el resto vive en el menú `Más ▾`: **primero las 3 vistas** (`unread`, `flagged`, `meeting`),
un **separador** (`.kair-mail-folders-menu__sep`) y después las **6 carpetas** de Gmail. Con 9 items
el menú lleva `max-height: 70vh; overflow-y: auto` para no salirse en ventanas bajas.

Lección: un contenedor con `overflow-x: auto` para "que entre todo" es una trampa cuando el panel
es angosto — el último elemento visible queda cortado y se lee como error de dibujado. Y cuando el
panel tiene ancho fijo, la única forma de garantizar UNA línea es reducir la cantidad de elementos
visibles (mover el resto a un menú), no achicar infinitamente los chips.

---

## 📦755 · Bandeja Integrada — ver TODOS los correos (paginación)

**Pedido del user**: "como podemos ver todos los correos... ya que actualmente no tenemos esa opción
de ver todos los correos bien sea con la barra de desplazamiento o con una paginación".

### El diagnóstico

La Bandeja **solo podía mostrar los 25 correos más nuevos** por dos topes que se sumaban:

1. **El sync** (`email-sync.syncInbox`) pedía siempre **la PRIMERA página** de Gmail
   (`maxResults: 25`, sin `pageToken`) y después **borraba del cache todo lo que no estuviera en esa
   página** (limpieza de huérfanos). O sea: el cache nunca podía tener más de 25 threads por carpeta.
2. **La lista** leía el cache con `getThreads({ maxResults: 25 })` fijo, sin offset.

No había scroll infinito ni botón de "cargar más": el final de la lista simplemente terminaba.

### La solución (4 capas)

| Capa | Cambio |
|---|---|
| **Schema** | Nueva tabla `email_sync_state` (folder PK, `page_token`, `loaded_count`, `pages_loaded`). Idempotente: `CREATE TABLE IF NOT EXISTS` dentro de `EMAIL_SCHEMA_SQL`, que `main.js` ejecuta en cada arranque → las bases existentes la crean solas. |
| **email-db.js** | `getThreadsFromCache` acepta `offset` (`LIMIT @maxResults OFFSET @offset`); nuevo `countThreadsFromCache`; nuevos `saveSyncState` / `getSyncState` / `resetSyncState`. El WHERE se extrajo a **`buildThreadsWhere()`** para que la lista y el contador usen EXACTAMENTE el mismo filtro (si no, "Mostrando 25 de 137" mentiría). El contador va envuelto en una subquery porque el operador `to:` necesita el `last_to_list` que sale de `email_messages`. |
| **email-sync.js** | `syncInbox({ append: true })` = traer la **página siguiente** desde el `nextPageToken` guardado, **agregando** al cache. Devuelve `nextPageToken` + `hasMore` y guarda el estado. `fetchAll: false` (una página por vez, explícito). |
| **Renderer** | `state.mailLoaded` (ventana cargada) + `loadMoreMails()` + scroll infinito + pie "Mostrando X de Y" con botón. |

### Decisión clave: la limpieza de huérfanos NO puede borrar lo que el user cargó

`syncInbox` borraba los threads de la carpeta que no venían en la respuesta de Gmail (para limpiar
los que se borraron/archivaron). Con paginación eso es **destructivo**: el sync de fondo trae solo la
página 1, así que habría borrado las páginas 2, 3, … que el user acababa de pedir.

Fix: **ventana de fechas**. Se calcula la fecha más vieja de la página traída (`cutoff`) y solo se
consideran huérfanos los threads **dentro** de esa ventana (`last_message_date >= cutoff`). Los más
viejos pertenecen a páginas siguientes y no se tocan. Además la limpieza se saltea por completo en
modo `append`. El test funcional lo verifica: sin la ventana se habrían borrado 35 correos de 60.

### Los dos caminos de "cargar más" (en este orden)

1. **Cache local primero** (`mailTotal > mostrado`): solo se amplía `state.mailLoaded` y se relee el
   cache. **Cero requests a Gmail** → instantáneo.
2. **Gmail después** (el cache ya se agotó): `syncInbox({ append: true })` con el `pageToken`
   guardado → 1 request de listado + 25 de detalle ≈ 40s (mismo costo que el sync normal, respeta el
   cupo de 120/min del 📦753).

El **scroll infinito** dispara lo mismo al llegar a 220px del final; el **botón del pie** es la
acción visible para quien no scrollea y también el indicador de "Cargando correos…". El pie se
repinta SOLO él (`updateMailPagerFooter`) cuando llega el total: si se re-renderizara la lista, el
scroll del user saltaría.

### Pitfall encontrado en el camino: `el()` ignoraba `id`

El helper `el(tag, attrs)` de `app.js` soportaba `class`, `html`, `data-*`, `style`, `onClick`,
`onInput`, `onChange`, `title`, `aria-label`, `type`, `placeholder` y `value`… **pero NO `id`**: se
ignoraba en silencio. Consecuencia real: el botón de orden (`#mail-sort-toggle`) se crea con
`el("button", { id: "mail-sort-toggle", ... })` desde el 📦754, quedaba **sin id**, y el handler que
lo busca con `$("#mail-sort-toggle")` **nunca se enganchaba** (el botón no hacía nada).

Fix: `el()` ahora soporta `id` (y `hidden`). **Regla**: antes de crear un elemento con `el()` y
buscarlo después por id, verificar que el helper soporte ese atributo — o setearlo a mano
(`node.id = "x"`), como se hacía con `menu.hidden`.

### Validación

- `node main/test-bandeja-paginacion.js` → **48/48 OK** (estructural, nuevo).
- **`test-bandeja-paginacion-funcional.js` → 22/22 OK** (FUNCIONAL contra SQLite en memoria:
  páginas sin solaparse, contador que coincide con la lista, `page_token` por carpeta, y la ventana
  de fechas de la limpieza). ⚠️ Se corre con
  `$env:ELECTRON_RUN_AS_NODE=1; npx electron main/test-bandeja-paginacion-funcional.js` porque
  `better-sqlite3` está compilado para el ABI de Electron (con `node` a secas da `ERR_DLOPEN_FAILED`).
- `test-bandeja-toolbar-compacta.js` 50/50 · `test-bandeja-premium-v2.js` 42/42 ·
  `test-firma-imagen.js` 88/88.
- Cache-bust: iframe `?v=695`, `premium.css`/`app.js?v=20260918-paginacion-correos-fix2`.

### fix (prueba real del user: log de consola)

El user probó la paginación y **funcionó**, pero en el medio apareció un toast
**"No se pudieron cargar más correos · No se pudo obtener el perfil de Gmail"** y el log mostró
**10+ "Cargando la página siguiente de INBOX desde Gmail..." encadenados**. Diagnóstico:

1. **El scroll infinito encadenaba páginas.** Al agregar 25 filas la lista crecía y volvía a
   disparar el evento de scroll (y el navegador emite varios eventos por gesto). Cada página son
   **26 requests**; 4-5 páginas seguidas + el auto-refresh cada 30s (26 requests más) superan el
   cupo de Gmail (120/min, ver 📦753) → el sync empezó a fallar y uno de los pedidos reventó en
   `getProfile`.
2. **`getProfile` abortaba todo el sync.** Si esa llamada fallaba (rate limit, hipo de red) el sync
   devolvía `No se pudo obtener el perfil de Gmail` aunque los tokens estuvieran perfectos y el
   email ya estuviera guardado en `email_connections`.

Fixes:

- **Scroll infinito "armado"**: se dispara UNA página por llegada al final. Si el user sigue
  bajando, el primer evento de scroll queda lejos del final (se agregaron 25 filas) y vuelve a
  armarse (`if (remaining > 400 || sinceLast > 5000) state._autoLoadArmed = true`). Más un
  **cooldown de 1,5s** entre cargas automáticas.
- **No apilar syncs**: `isAnySyncInFlight()` (sync de fondo + syncs por carpeta). "Cargar más"
  posterga si hay otro sync corriendo, y el **auto-refresh se saltea el ciclo** si se acaba de
  cargar una página (`mailLoadingMore` o `_lastLoadMoreAt < 15s`). Prioriza la acción del user
  sobre el refresco automático.
- **`getProfile` con fallback**: si falla, se usa el email de `emailDb.getAllConnections()[0]`.
  Solo se aborta si tampoco hay conexión guardada.
- **Toast con throttle** (`notifyLoadMoreError`, 30s por mensaje distinto): si el user insiste o el
  scroll dispara varias veces, no recibe 5 toasts iguales.

**Lección**: al agregar paginación sobre una API con cupo (Gmail), el scroll infinito es un
multiplicador de requests. Hay que ponerle freno explícito (armado + cooldown) y hacer que las
tareas automáticas (auto-refresh) cedan prioridad a la acción del usuario.

---

## 🆕 Perfil de Cargo y Profesiograma · Premium v2 (📦772, 2026-09-18)

El submódulo **3.1.3** (`modules/gestion-salud/perfiles-cargo-profesiograma/`) se migró al estilo
**premium v2** siguiendo el patrón de Evaluación Inicial (📦761) y Evaluación y Selección (📦770).

### Cómo se monta (iframe)

`renderer.js` hace `new PerfilesCargoProfesiogramaComponent(container, company, module, sub, safeBackToModuleCallback)`
y el componente carga un **iframe** con la UI completa → per el patrón 📦761, el HTML se queda como
archivo y el **wrapper versiona la URL**. El componente ahora tiene **`destroy()`** (remueve el
listener de mensajes y limpia el contenedor) y el render hace
`removeEventListener` + `addEventListener` para que **un render repetido no duplique el listener**.

### Estrategia: tokens premium en su `:root` propio

El CSS vive en un bloque `<style>` DENTRO del HTML (iframe aislado, no envenena la app). El diseño
era variable-driven (`:root` con tokens genéricos `--primary`, `--bg-card`, `--border`…) — se
**remapearon los valores** al dialecto premium (#2057B8 / #14213D / #748096 / #E8EBEE / sombras
rgba(20,33,61,…)) y se agregaron variables nuevas (`--row-hover`, `--slate-soft`, `--dirty-bg`,
`--sk-1/--sk-2`) para los colores que estaban hardcodeados.

### Header System v2

```
.app-header                    ← transparente sobre el canvas (sin card/borde)
  .breadcrumb                  ← Gestión de la Salud › 3.1.3 › Inicio (SE CONSERVÓ: el JS
                                 lo usa — switchView escribe #bc-current con el nombre de la vista)
  .app-header-row
    .app-header-left           ← .header-icon (44×44, radio 12, blue-soft, SVG stethoscope)
                                 + .app-title (Manrope 800, 20px) + .app-sub
    .header-actions            ← 3 .header-btn (outline; Volver en primary) con SVG inline
.tabs-bar                      ← transparente + línea gris 1px + tabs con subrayado
```

- **Tabs con subrayado** (patrón Evaluación Inicial): activa = `color: var(--primary)` +
  `border-bottom-color: var(--primary)` (2px que se monta sobre la línea con `margin-bottom:-1px`);
  hover SOLO cambia el color (sin fondo); contenedor con `flex-wrap: wrap` (no `overflow-x`).
- **Iconos en SVG inline** en el header y las 7 tabs. El resto del módulo conserva Font Awesome
  (el iframe lo carga por CDN — deuda conocida offline).
- **Se conservó intacto**: los ids `btn-import`/`btn-export`/`btn-back`, los `data-view` de las 7
  tabs, los 3 badges, el contrato postMessage `{ action: 'backToModule' }` (campo `action`, no `type`)
  y TODA la lógica del viewer.js (sin cambios).

### Modo oscuro

Bloque de tokens para `[data-theme="dark"]` **y** `[data-theme="dark-legacy"]` (theme-manager.js
propaga el tema a TODOS los iframes). Cubre superficies hardcodeadas: tags (5 variantes soft),
toast (`.toast:not(.success):not(.error)` para no pisar los toasts de éxito/error), dialog-overlay
e inputs/selects del formulario. El CSS del explorer (prestado de `responsable-sg-view.css`) ya
tiene su propio modo oscuro.

### Fixes incluidos

- **`.view:not(.active) { display: none }`** — el toggle `.view`/`.view.active` tenía igual
  especificidad (lección 📦759; funcionaba por orden, ahora es a prueba de reorden).
- **Colores tokenizados**: gradiente del hero premium (#2057B8 → #14213D), tablas
  (`th` → `var(--bg-body)`, `td` → `var(--border)`, hover → `var(--row-hover)`), ipr-cells,
  dirty-row, skeleton, botones, search-box, dialog y detail-panel → todo con variables que el
  bloque oscuro remapea.

### Cache-bust (triple)

1. `component.js` → URL del iframe `?v=PCP-20260918-premium`.
2. `viewer.html` → script del viewer `?v=PCP-20260918-premium`.
3. `index.html` → script del componente `?v=PCP-20260918-premium`.

### Verificación

`node tests/profesiograma/test-premium-v2.js` → **39/39 OK** (tokens, header v2, tabs, fix .view,
colores, dark, componente con destroy/cache-bust, integridad JS/HTML). Los 12 tests históricos del
módulo (`tests/profesiograma/test-*.js`): 6 pasan; 4 requieren el Excel GI-FO-047 en Temp (no está
en esta máquina) y 2 tienen 1 FAIL preexistente de lógica del bridge (export: primera fila del
Excel; prof-id: grupoOcupacional null) — el bridge NO se tocó en esta migración.

### Pendiente

- Reemplazar los iconos FA del cuerpo (KPIs, module-cards, hero, diálogos) por SVG inline y quitar
  los 3 CDN (deuda offline, mismo pendiente de los viewers EMO).
- Divergencia de nombres en el bridge: `matriz` devuelve `tipoExamenId` (camelCase) pero
  `cargos:get` devuelve `tipo_examen_id` (snake_case) — revisar si algún día se toca el puente.

---

## 🆕 Reportes de Accidentes (FURAT) · Premium v2 (📦773, 2026-09-18)

El submódulo **3.2.1** (`modules/gestion-salud/reportes-accidentes/`) se migró al estilo **premium v2**
siguiendo el patrón de Evaluación Inicial (📦761), Evaluación y Selección (📦771) y Perfil de Cargo
(📦772). Es un módulo **FURAT** (reporte de accidentes de trabajo) con dashboard, biblioteca de
archivos por año y modales de carga/metadata.

### Cómo se monta (iframe)

`renderer.js` hace `new ReportesAccidentesComponent(container, company, module, sub, safeBackToModuleCallback)`
y el componente carga un **iframe** con `reportes-accidentes-view.html`. El wrapper versiona la URL y
ahora **`setupFrameCommunication` remueve el listener anterior antes de agregar** (un render repetido no
duplica el listener; `destroy()` ya existía y lo remueve).

### Estrategia: tokens premium en su `:root` propio

El CSS (`reportes-accidentes-view.css`, ~3.2k líneas) ya tenía su propio namespace `--furat-*` en
`:root`. Como el módulo vive en un **iframe aislado**, remapear los valores ahí es seguro (no filtra a
la app). Se remapearon al dialecto premium: azul `#2057b8`, tinta `#14213d`, muted `#98a2b3`,
borde `#e8ebee`, canvas `#fbfcfb`, sombras `rgba(37,56,82,…)`, tipografía DM Sans + Manrope. Se
agregaron variables nuevas para las superficies que estaban **hardcodeadas** (`--furat-row-hover`,
`--furat-slate-soft`, `--furat-blue-soft`, `--furat-header-icon-bg`, `--furat-line-soft`).

### Header System v2

```
.furat-header-v2               ← transparente sobre el canvas (sin card/borde)
  .furat-breadcrumb            ← Gestión de la Salud › 3.2.1 › Reportes de Accidentes
  .furat-header-row
    .furat-header-left         ← .furat-header-icon (44×44, radio 12, var(--furat-header-icon-bg), SVG shield)
                                 + .furat-title (Manrope 800, 20px) + .furat-subtitle
    .furat-header-actions      ← .furat-header-company (SVG building + #header-company-text)
                                 + .furat-back-btn (outline) con SVG inline
  .em-tabs                     ← tabs con subrayado (ver abajo)
```

- **Contrato conservado**: `#backBtn` (el viewer postea `back-to-module-request`), `#header-company-text`,
  `.em-tabs` / `.em-tab` / `.em-tab--active` (el viewer engancha el click y alterna la clase) y
  `data-view="dashboard|library"`. **No renombrar** esas clases: el JS las busca por nombre.
- **Iconos SVG inline** en el header y las 2 tabs. Se quitó el CDN de **Bootstrap Icons** (no se usaba
  en ningún lado). Font Awesome se conserva para el cuerpo del módulo (KPIs, tablas, modales).

### Tabs con subrayado (patrón Evaluación Inicial)

La línea es del contenedor (`border-bottom: 1px solid var(--furat-border)`) y la tab activa monta su
subrayado de 2px encima (`margin-bottom: -1px`). Hover **solo cambia el color** (sin fondo). El
contenedor usa **`flex-wrap: wrap`** (no `overflow-x`, lección del chip cortado 📦754).

### Modo oscuro: los DOS atributos con UN selector

🚨 **Truco reutilizable**: la app aplica `data-theme="dark"` (tema Sistema) y `data-theme="dark-legacy"`
(Oscuro manual). En vez de duplicar las **128 reglas** oscuras, se usa el selector de atributo
**`[data-theme^="dark"]`** (empieza con "dark"), que matchea ambos. Un solo reemplazo global
`[data-theme="dark"]` → `[data-theme^="dark"]` cubrió todo el archivo.
- El bloque de tokens oscuros define también las variables nuevas del header (`--furat-header-icon-bg`, etc.).
- Se eliminaron las reglas viejas de header con hex fijo (`#1e1e2f` / `#3a3a4d`): ya no hacen falta porque
  todo el header está tokenizado.

### Higiene de CSS

- **Reset scoped**: `* { … }` → `body, .furat-app, .furat-app * { … }` (por si algún día se linkea fuera
  del iframe).
- **Código muerto eliminado**: el bloque viejo `.furat-header*` (0 usos) tenía **propiedades huérfanas y
  una llave de más** (el archivo venía desbalanceado 623/624). Con la limpieza quedó **596/596**. También
  se eliminó el bloque **duplicado** de `.k-section-card` / `.header-back-btn` / `.em-tabs` (había dos
  copias del mismo header).
- Se reemplazaron los tokens viejos `#f8f9fa` / `#dee2e6` / `#5a6378` / `#174ea6` (ya no existen en el CSS).

### 🐛 Fallo de diseño encontrado en la validación visual: el BODY scrolleaba

El usuario mandó una captura donde se veían **solo las tabs pegadas al borde superior** y el header
(breadcrumb + título + Volver) había desaparecido. Diagnóstico con un arnés de Electron que mide
geometría (`getBoundingClientRect` + `scrollHeight`): el body medía **1310px** contra un viewport de
**755px** y `.kair-container` medía **1038px** (se estiraba con el contenido). Causa: el CSS tenía
`body { min-height: 100vh; overflow-y: auto }` y `.furat-app { min-height: 100vh }`. Con `min-height`
el contenedor **crece con el contenido**, así que el `overflow-y: auto` interno nunca se activa y el
que scrollea es el **body** → al bajar, el header se va de pantalla. Es exactamente el gotcha 📦682 de
este archivo ("Body debe ser `height:100vh + overflow:hidden`, no `min-height`").
- **Fix**: `body { height: 100vh; overflow: hidden }`, `.furat-app { height: 100vh; min-height: 0;
  overflow: hidden }` y `.kpi-strip { flex-shrink: 0 }`. Medido después: `body.scrollHeight == innerHeight`
  (755) y al scrollear el contenido (`.furat-view` → `scrollTop 555`) el header queda en `top: 0`.
- **Segundo arreglo**: el `.kpi-strip` iba **a todo el ancho** (flush) mientras el header y las cards
  están inset ~23px → se veía desalineado. Ahora lleva
  `margin: 0 clamp(16px, 1.8vw, 28px) 16px`.
- **Receta de verificación visual** (arnés temporal, en `.gitignore`): cargar la vista real en un
  `BrowserWindow`, `showInactive()`, y medir con `executeJavaScript`: rect del header/tabs/kpi, `body.scrollHeight`
  vs `innerHeight`, el scroller real y su `scrollHeight`, y las fuentes/colores calculados. Con la ventana
  **sin mostrar** Electron mide todo en 0 → hay que usar `win.showInactive()`. Y ojo: el scroller de este
  módulo es **`.furat-view--active`** (no `.k-main-content`).

### 🐛 fix2 — el iframe no llenaba el alto (contenido recortado)

Segunda captura del usuario: **"no se ve nada"** — se veían el header y las tabs, pero ni la franja de
KPIs ni el contenido. Diagnóstico con un arnés que monta el componente dentro de la cadena REAL de la
app (`#main-content → .main-canvas → .module-content-area → .submodule-content`, sin login):
- La cadena SÍ es definida (`#main-content` = 735px en 1280×800, 508px en 1146×573).
- Con el arnés, el iframe mide 715px y la franja de KPIs aparece en `top: 175`. Con las dos variantes
  (vieja y nueva) de `logic.js`. O sea: la cadena por sí sola no explicaba el síntoma.
- Lo que sí era frágil: `logic.js` ponía el **contenedor en `height: auto` + `min-height: 100%`** y el
  **iframe en `min-height: 100%`**, una resolución circular que en algunos contextos cae al alto por
  defecto del iframe (~150px) → solo se veía el header y el resto quedaba recortado (más aún con
  `overflow: hidden`).
- **Fix**: el iframe se estira con `flex: 1; height: 100%; min-height: 0; display: block` (el
  contenedor ya es `flex column`), y el contenedor pasa a `height: 100%; min-height: 0; overflow: hidden`
  (el scroll vive DENTRO del iframe, no en el contenedor padre). Se quitó `height: auto` +
  `min-height: 100%` y el `scrolling`/`overflow` del iframe.
- **CSS**: se cambió `height: 100vh` por `html, body { height: 100% }` + `body { height: 100% }` y
  `.furat-app { height: 100% }` — es el patrón que ya usan `frecuencia-accidentalidad` y
  `severidad-accidentalidad` (iframes hermanos que sí funcionan). `vh` dentro de un iframe anidado
  puede desincronizarse; `%` contra la cadena real es lo probado en esta app.
- **Cache-bust**: se bumpeó el token a `FURAT-20260918-premium-fix2` (CSS + viewer + logic.js en
  `index.html`) — el arreglo anterior se había hecho SIN bumpear el token, así que el usuario podía
  seguir viendo el CSS viejo cacheado. **Regla**: cada vez que se toca el CSS/HTML/JS del módulo,
  bumpear el token, aunque sea el mismo día.
- Test: `node tests/reportes-accidentes/test-premium-v2.js` → **47/47 OK** (se agregaron 2 checks del
  iframe y 2 del contenedor).

### 🚨 EOL: el diff salía como "todo el archivo cambiado"

`git ls-files --eol` mostró que **todo el directorio está `i/lf w/crlf`**: el índice guarda LF y el
working tree tiene CRLF (checkout de Windows). Git **no marca** los archivos que no se tocan (usa la
caché de stat), pero al **tocar** un archivo compara el CRLF del working contra el LF del índice y el
diff sale de **miles de líneas**. Fix: normalizar los archivos editados a **LF** (el EOL del índice).
Con eso el diff bajó a 298/377 en el CSS y 32/24 en el HTML. **Regla**: antes de editar un archivo,
correr `git ls-files --eol -- <ruta>`; si dice `i/lf w/crlf` y lo vas a tocar, normalizá a LF al final
(o esperá un diff gigante).

### Cache-bust (triple)

1. `logic.js` → URL del iframe `&v=FURAT-20260918-premium`.
2. `view.html` → `<link>` del CSS y `<script>` del viewer con `?v=FURAT-20260918-premium`.
3. `index.html` → script de `reportes-accidentes-logic.js?v=FURAT-20260918-premium`.

### Verificación

`node tests/reportes-accidentes/test-premium-v2.js` → **41/41 OK** (tokens, header v2, tabs, dark con
`^="dark"`, reset scoped, componente con guard/cache-bust, integridad JS, cache-bust triple, CDN).
Los 2 tests funcionales del módulo quedan como deuda (el módulo no tenía tests antes de 📦773).

### Pendiente

- Reemplazar los iconos FA del cuerpo (KPIs, tablas, modales, dropzone) por SVG inline y quitar el CDN
  de Font Awesome (deuda offline, mismo pendiente que los viewers EMO y el 3.1.3).
- El `.kpi-strip` sigue a ancho completo (flush) mientras el header está inset: es el diseño previo; si
  se quiere alinear, envolverlo con el mismo `clamp(...)` del header.

---

## 🆕 Gestión del Cambio · Premium v2 (📦774, 2026-09-19)

El submódulo **2.11.1** (`modules/gestion-integral/gestion-del-cambio/`) se migró al estilo **premium v2**.
Es el módulo de **gestión del cambio** (GI-FO-058 / GI-FO-059): registro de cambios con pipeline de 5
etapas, lista de chequeo de 13 ítems, evaluación de riesgos y plan de cierre.

### De 6 archivos a 1 par (marcado EMBEBIDO, no iframe)

La implementación vieja tenía 6 archivos: `gestion-cambio-logic.js` (componente) + `gestion-cambio-view.html`
(marcado) + `gestion-cambio-view.css` + `gestion-cambio-modal.css` + `gestion-cambio-viewer.js` + `index.js`
(CommonJS). **Los 6 se eliminaron.** Ahora hay solo:

| Archivo | Rol |
|---------|-----|
| `gestion-cambio-v2.js` | Componente + marcado EMBEBIDO en la constante `MARCADO` |
| `gestion-cambio-v2.css` | Todos los estilos, bajo `.gdc-scope` |

`renderer.js` (línea ~5359, **sin cambios**) hace
`new window.GestionDelCambioComponent(contenedor, empresa, módulo, sub, safeBackToModuleCallback)` y
`render()`. **No es iframe**: el componente inyecta su propio marcado (`this.raiz.innerHTML = MARCADO`) →
regla de 📦761. El `index.html` dejó de cargar `gestion-cambio-logic.js` y ahora carga la hoja + el `.js` v2
con cache-bust `GDC-20260918-v1-premium`.

### CSS: capa scoped `.gdc-scope` con tokens propios

- **Todos** los selectores van bajo `.gdc-scope` (el test lo verifica recorriendo el CSS y falla si alguno
  queda suelto). Tokens propios `--gdc-*` (azul `#2057B8`, tinta `#14213D`, borde `#E8EBEE`, sombras
  `rgba(20,33,61,…)`, radios 20/14/10/8, transición 180ms).
- **Sin `:root` global**: los tokens viven en `.gdc-scope` para no pisar la paleta de la app (lección 📦762).
- **Modo oscuro** para `[data-theme="dark"]` **y** `[data-theme="dark-legacy"]` (los dos que aplica
  `scripts/theme-manager.js`).
- Clases con prefijo `gdc-` (el prototipo viejo usaba `kair-gc-*`). Sin nombres genéricos sueltos
  (`badge`, `card`, `btn`, `modal`, `overlay`…) — el test lo verifica.

### Overlays al `<body>` ENVUELTOS en `.gdc-scope` (patrón 📦761)

El modal del asistente y los toasts son `position: fixed`; adentro de un contenedor con `flex`/`transform`
`fixed` se comporta como `absolute` y no cubre la ventana. Por eso se **mueven al `<body>`**, pero
**envueltos en un `<div class="gdc-scope">`** — si no, como el CSS usa selectores descendientes
(`.gdc-scope .gdc-modal`), al salir del árbol del componente perderían TODOS los estilos.

### Vigía de navegación (por qué hace falta)

`renderer.js` solo llama `destroy()` del componente activo cuando el **siguiente** se monta por
`createComponentSafely`; los montajes directos **no avisan**. Como el componente deja capas en el `<body>`,
al navegar a otro submódulo quedarían flotando (era el bug del "modal flotante"). Solución: un
**`MutationObserver`** sobre `documentElement` que, si el host O la raíz salen del documento
(`!host.isConnected || !self.raiz.isConnected`), llama a `#limpiarCapas()` (retira los nodos del body,
desconecta el observer, suelta el ESC y desbloquea el scroll). `destroy()` hace lo mismo de forma explícita.
Un `render()` repetido también llama `#limpiarCapas()` primero (no duplica capas).

### Contrato de datos EXCEL (intacto)

El componente usa **exactamente 4 canales** IPC (verificado por el test):
`loadGestionCambioData(empresa)` · `saveGestionCambioData(empresa, data)` ·
`generateGestionCambioId(empresa)` · `updateGestionCambioEstado(empresa, id, estado, extra)`.
Los handlers viven en `main.js` (líneas ~17762-17973) y NO se tocaron. La máquina de estados y la lista de
chequeo de 13 ítems (Rh1-4, Rl1-3, Sst1-6) y los 8 tipos de cambio se conservan igual.

### Validaciones de transición (no se pueden saltar)

- **Aprobado** exige la lista de chequeo **completa** (los 13 ítems vía `CLAVES`) y el **nivel de riesgo**.
- **En Ejecución** exige **al menos una aprobación** (SST o área).
- **Cerrado** exige **fecha de ejecución** y **fecha de cierre**.

### Verificación

- `node main/test-gestion-cambio-v2.js` → **69/69 OK** (registro en `index.html`, construcción del
  componente, CSS bajo `.gdc-scope` + dark, contrato de datos y validaciones).
- Verificación funcional con arnés temporal (`main/_preview-gdc.js`, en `.gitignore`): monta el componente
  real con un puente simulado y confirmó **5 filas**, KPIs `pend 3 / alto 2 / activos 4 / mes 1`, pipeline
  `1/1/1/1/1`, el asistente **"Paso 1 de 4"** con **8 tipos** y **13 ítems** de checklist, y el modo oscuro
  (`dark-legacy`: fondo `#131824`, texto `#E8EDF5`, tarjeta `#1B2230`). **Sin errores de consola.**

### Limpieza de código muerto

- Se eliminaron los 6 archivos viejos del módulo (nada los referenciaba; solo quedaba un comentario en
  `main.js` que se actualizó a `gestion-cambio-v2.js#renderPipeline`).
- El comentario de `classifyCambioPipeline` en `main.js` tenía un placeholder `📦XXX` (preexistente).

### Pendiente

- El CSS usa `font: … 'Inter', …` pero la app **no carga Inter** → cae a `system-ui`. Si se quiere
  consistencia con el resto del sistema premium, cambiar a `'DM Sans'` (el `--kair-font-ui` de la app).
- Iconos: el header y el modal usan **SVG inline**; revisar si quedó algún `<i class="fas">` en el cuerpo
  que dependa de un CDN (el módulo no carga Font Awesome).

---

## 🆕 Restricciones y Remisiones · Premium v2, segunda pasada (📦775, 2026-09-19)

El submódulo **3.1.6** (`modules/gestion-salud/restricciones-medicas/`) tiene 5 interfaces. Una pasada
previa (sin número de commit, en curso) migró **Enviar Remisión** y **Control de Remisiones** a
componentes embebidos premium (`.remenv-scope` / `.remctl-scope`). En 📦775 se completó el resto.

### Estado de las 5 interfaces

| Interfaz | Cómo se monta | Estado |
|----------|---------------|--------|
| Portal (home del módulo) | `fetch` + `innerHTML` en el documento principal | 📦775 premium + scoped |
| Ver Remisiones Médicas (visor) | `<iframe>` → `remisiones-view.html` | 📦775 tokens premium |
| Enviar Remisiones | componente embebido | ✅ v2 (pasada previa) |
| Control de Remisiones | componente embebido | ✅ v2 (pasada previa) |
| Generar Informe | `<iframe>` → `generar-informe-remision.html` | 📦775 tokens premium + dark |

### 🚨 El portal FILTRABA tokens a toda la app (bug tipo 📦766)

`restricciones-medicas-logic.js#render()` hace `fetch` del portal y
`this.container.innerHTML = html`. El HTML traía un `<style>` con **`:root`** (`--primary: #174ea6`,
`--bg-card`, `--text-dark`, `--border`, `--radius`, `--shadow-lg`) y un **reset `* { margin:0; padding:0 }`**.
Un `<style>` insertado por `innerHTML` aplica a TODO el documento, así que mientras el submódulo estaba
abierto la app entera heredaba esos nombres genéricos (mismo patrón del portal de EMO, 📦766).

**Fix (doble candado):**
1. El portal se reescribió como **fragmento** con TODO bajo `.rm-portal-scope` (el `*` quedó como
   `.rm-portal-scope *`), sin `:root`. Los tokens locales (`--rmp-*`) mapean a `--kair-*` con respaldo.
2. En `render()` se **sanitiza** el HTML antes de inyectarlo:
   `html.replace(/<link[^>]*>/gi, '')` (los `<link>` del portal cargaban CDNs en global). Se eliminaron
   los CDN de Font Awesome y Bootstrap Icons (los iconos ahora son **SVG inline**).

Verificado con un arnés de Electron: tras inyectar el portal, `--primary`, `--bg-card` y `--text-dark`
del `documentElement` quedan **vacíos** (antes los pisaba).

### Portal premium

- Breadcrumb + icon chip + título Manrope 800 + botón "Volver al Menú".
- 2 acciones principales (Ver Remisiones = card primaria con gradiente azul; Enviar = card con icono verde).
- 4 tarjetas de herramientas (Control, Estadísticas, Exportar, Configuración) con iconos SVG.
- **Contenido centrado** en pantallas anchas: `.rm-portal { max-width: 1120px; margin: 0 auto; }`.
  En maximizada (1920px) antes quedaba pegado a la izquierda (tenía el `max-width` SIN centrar);
  verificado con un arnés que mide el hueco izquierdo/derecho (392px y 392px a 1904px de host).
- Modo oscuro para `[data-theme="dark"]` y `[data-theme="dark-legacy"]`.
- Cache-bust en el `fetch` del HTML y en el `<script>` del home (`?v=REM-20260919-v2-portal-premium`).

### Visor e informe: remapeo de tokens (iframe aislado)

Ambos viven en `<iframe>`, así que sus `:root` están aislados. Se aplicó la **técnica de remapeo de
tokens** (📦751) en vez de reescribir reglas:
- **Visor** (`remisiones-view.css`): `--kair-primary #174ea6 → #2057b8`, `--kair-bg-app #f8f9fa → #fbfcfb`,
  texto `#1a1a2e → #14213d`, borde `#dee2e6 → #e8ebee`, fuente Roboto → **DM Sans**; el bloque oscuro pasó
  a la paleta premium (`#0f172a`/`#1a2334`/`#6ea8fe`). Se reemplazaron los 3 hex sueltos que quedaban
  (`rgba(77,166,255)` y el gradiente del skeleton). Se agregó el `<link>` de DM Sans + Manrope y cache-bust.
- **Informe** (`generar-informe-remision.css`): `--env-*` remapeados a premium; **se agregó modo oscuro**
  (no tenía) para los dos atributos; el header tenía colores **en línea** hardcodeados
  (`#ffffff`, `#dee2e6`, `#174ea6`, `#1a1a2e`) → tokenizados a `var(--env-*)` para que sigan el tema;
  el icono de empresa `kair-icon-building` (clase de `styles.css`, no disponible en el iframe) → SVG inline;
  fuente Roboto/Lexend → DM Sans/Manrope; cache-bust en el `<link>` y en la URL del iframe.
- **Alineación del informe (paso 3)**: el header tenía el **título pegado al borde izquierdo** mientras
  `.env-body` iba **centrado a 900px** → se veía desalineado de arriba a abajo. Se envolvió el contenido
  del header en **`.env-header-inner`** con el MISMO `max-width: 900px; margin: 0 auto; padding: 0 1.5rem`
  del cuerpo, así el título, el stepper y las tarjetas comparten los mismos bordes. Medido a 1904px de
  ancho: antes el título estaba en `x=81` y la tarjeta en `x=526`; ahora el stepper y la tarjeta quedan
  ambos en `x=526` (852px de ancho). **Regla**: cuando un header y su contenido no comparten contenedor,
  darles el mismo `max-width` + `margin: 0 auto` (y el mismo padding) para que los bordes coincidan.

### Cache-bust

- Portal: `?v=REM-20260919-v2-portal-premium` (fetch HTML + script home).
- Visor: `remisiones-view.css?v=REM-20260919-v2-premium` + `&v=REM-20260919-v2-premium` en la URL del iframe.
- Informe: `generar-informe-remision.css?v=REM-20260919-v2-premium` + `&v=…` en la URL del iframe.

### Verificación

- `node main/test-remisiones-v2.js` → **62/62 OK** (se agregaron 19 checks de portal/visor/informe).
- Arnés de Electron: portal sin fuga + claro/oscuro; visor con `--kair-primary #2057b8`; informe con
  `--env-primary #2057b8` (claro) y `#6ea8fe` (oscuro).
- ⚠️ **Nota del arnés**: el informe no se puede cargar con `loadFile` cuando el `<head>` tiene los CDN y
  no hay red (Electron rechaza con `ERR_FAILED`); para verificarlo se copia el HTML al módulo quitando
  los `<link>` con `https?` (conservando el CSS local) y se borra al terminar.

### Limpieza de código muerto (mismo 📦775)

El módulo tenía **9 archivos muertos** y ~600 líneas de código huérfano en el `logic.js`:

| Archivo | Por qué estaba muerto |
|---------|----------------------|
| `enviar-remision.html` / `.js` / `.css` | reemplazados por `enviar-remision-v2.*` |
| `control-remisiones.css` | su loader `_loadControlStyles()` **nunca se llamaba** |
| `restricciones-view.html` / `.css` / `restricciones-viewer.js` | 0 referencias (el visor real es `remisiones-view.*`) |
| `restricciones-component.js` | apuntaba a `restricciones-viewer.html` (archivo inexistente); solo lo listaba jsdoc |
| `index.js` | requería el `logic` (que **no** tiene `module.exports` y usa `window`) y nadie lo cargaba |

- **Métodos huérfanos del `logic.js`** (19, ~600 líneas): la cadena del explorador viejo
  (`showVerRemisionesPage` + `navigateToInitialPath`/`navigateToPath`/`updateNavBar`/`displayItems`/`previewDocument`),
  los helpers del flujo viejo (`createFileSelectionBox`/`createActionsBox`/`createDataDisplayBox`/`createLogBox`
  + `processSelectedPdf`/`displayExtractedData`/`handleGeneration`/`handleSendWhatsApp`/`handleSendEmail`),
  `createModernHeader`, `createHeader`, `_loadControlStyles` y `saveCellData`. Se eliminaron con un script que
  localiza la firma y **balancea llaves** (el `logic.js` pasó de ~1300 a 798 líneas, −37 %).
  Se verificó que ningún método vivo los llamara y que los nombres homónimos de otros módulos son independientes.
- **`modules/gestion-salud/index.js`**: se quitó el `require('./restricciones-medicas')` (ya no existe el `index`).
- **`jsdoc.json` + `scripts/generate-docs.js`**: se quitaron `restricciones-component.js` y `restricciones-viewer.js`.
- **Verificación**: `node --check` OK; `test-remisiones-v2.js` 62/62; y un **smoke funcional con Electron**
  (portal renderiza con sus 6 tarjetas → monta Enviar v2 → monta Control v2 → vuelve al portal, **0 errores de consola**).
- **Regla**: al migrar una pantalla, borrar los archivos que reemplaza y sus loaders. Un loader de CSS
  (`_loadControlStyles`) que nadie llama deja el `.css` huérfano y es fácil de pasar por alto.

### Pendiente

- El **portal** y el **visor** todavía cargan CDN (Google Fonts). Deuda offline conocida, igual que los
  viewers EMO. El **informe** que también cargaba CDN se eliminó en 📦776.
- El visor ya era `kair-*` v2.0 (jul-2026) con dark mode; solo se le remapearon los colores. Si se quiere
  el Header System v2 completo (icon chip + Manrope 800), es una pasada aparte.

---

## 🆕 Enviar Remisión · Flujo completo en UNA interfaz (📦776, 2026-09-19)

El flujo de **Enviar Remisión** (3.1.6) se veía como **dos pantallas distintas**: el componente premium
`enviar-remision-v2` (paso 1 "Cargar PDF") redirigía —tras extraer los datos— a la página vieja
`generar-informe-remision.html` (otro diseño, con su propio stepper de 4 pasos) y luego a un modal de
envío legacy (`env-modal.css`). El usuario pidió **continuidad y homogeneidad**.

### Qué se hizo

Se movieron los 3 pasos DENTRO del componente premium, con su track de 3 pasos:

| Paso | Acción | API directa (sin bridge) |
|------|--------|--------------------------|
| 1 · Cargar PDF | selecciona y procesa el PDF | `selectPdfFile` + `processRemisionPdf` |
| 2 · Generar informe oficial | muestra los datos extraídos y genera el documento | `generateRemisionDocument(extractedData, empresa)` |
| 3 · Enviar a la EPS | WhatsApp / correo con los contactos de la base | `getContactInfo(cedula, empresa)` + `sendRemisionByWhatsapp` / `sendRemisionByEmail` |

- El componente **ya no redirige**: `#mostrarPaso(n)` alterna las tarjetas (PDF / datos / enviar) y el
  track marca el progreso. Se eliminó el callback `onNavigateToInforme`.
- Como es un componente **embebido** (no iframe), llama a `window.electronAPI.*` **directo** — no usa el
  bridge de `postMessage`.
- **Vista previa ANTES de enviar** (buena práctica): el paso 3 abre con un panel "Vista previa del informe
  oficial" que muestra el nombre del documento, un resumen de los datos clave (trabajador, cédula, fecha,
  cargo) y un botón **"Ver informe"** que abre el `.docx` generado en el visor
  (`window.kairFV.openWithFileViewerFromPath(documentPath)`, con respaldo en `electronAPI.openPath`). Así
  el usuario corrobora el documento antes de elegir WhatsApp/correo.
- **Cancelar con confirmación**: en los pasos 2 y 3 el header muestra un botón **"Cancelar"** que abre un
  diálogo de confirmación; al confirmar, el componente limpia su estado (`extractedData`, `documentPath`,
  contactos) y vuelve al paso 1 **sin borrar los archivos ya generados**. El botón se oculta en el paso 1
  (no hay nada que cancelar) y el diálogo también se cierra al hacer clic en el fondo o en "Seguir".

### Limpieza

- **Borrados**: `generar-informe-remision.html/.js/.css` (la página vieja) y `env-modal.css` (el modal).
- **`logic.js`**: fuera `showGenerarInformePage`, `_renderSendOnlyPage`, `_loadContactInfo`,
  `_handleModalWhatsApp`, `_handleModalEmail`, `_closeSendModal`, `_loadModalStyles` y los 9 casos del
  bridge del flujo viejo (`select-pdf-file-request`, `process-remision-pdf-request`,
  `generate-remision-doc-request`, `send-remision-whatsapp-request`, `send-remision-email-request`,
  `informe-data-request`, `back-to-verify-request`, `continue-to-send-request`,
  `navigate-to-generar-informe-request`). Se **conservaron** los handlers del visor (preview, carpetas,
  descarga, `back-to-module-request`). El `logic.js` quedó en **~19 KB** (venía de ~60 KB).
- El módulo quedó con **10 archivos**, todos en uso.

### Verificación

- `node main/test-remisiones-v2.js` → **59/59 OK** (los checks del flujo viejo se reemplazaron por los del
  flujo nuevo: 3 pasos, `generateRemisionDocument`, `sendRemisionByWhatsapp/Email`, `getContactInfo`).
- **Smoke funcional con Electron** del flujo completo: clic en la zona de carga → paso 2 (6 campos
  extraídos, track en "Generar informe oficial") → "Generar Informe Oficial" → paso 3 (track en
  "Enviar a la EPS", contactos cargados) → clic en WhatsApp → enviado. **0 errores de consola.**
- Cache-bust: `?v=REM-20260919-v2-flujo-completo` en `logic.js` + `enviar-remision-v2.*`.

### Regla

Si un componente tiene un **track de pasos** pero delega los siguientes a **otra pantalla**, el usuario
verá un salto de diseño. La solución es traer todos los pasos al mismo componente (o replicar el mismo
Header/stepper/dialecto en la pantalla destino). Acá se eligió lo primero.

---

## 🆕 Control de Remisiones · filas basura del Excel (📦778, 2026-09-19)

El Control de Remisiones mostraba **18 "registros"** cuando en realidad había **8**. La causa estaba en el
archivo real `GI-FO-012 CONTROL DE REMISIONES.xlsx`: la hoja trae **una copia del encabezado en la fila 6**
(después de la primera tanda de datos) y **9 filas vacías** (7-15) antes de la segunda tanda.

- El handler `get-control-remisiones-data` (`main.js`) tomaba `allData[0]` como encabezados y
  `allData.slice(1)` como datos → el encabezado repetido aparecía como **fila de datos** (resaltada por
  `tbody tr:nth-child(even)`) y las filas vacías engordaban los KPIs (Pendientes).
- **Fix (backend)**: al leer se **normalizan** las filas (pad/truncate a las columnas del encabezado) y se
  **descartan** las filas vacías y las que repiten el encabezado. Log: `Filas de datos válidas: N
  (descartadas: X vacías, Y encabezados repetidos)`.
- **Fix crítico asociado**: al descartar filas, el **índice** de la fila ya no coincide con la **fila
  real** del Excel, y el guardado de la última columna (`updateExcelCell` con dirección A1) habría
  escrito en la fila equivocada. El backend ahora devuelve **`rowNumbers`** (nº de fila real, 1-based,
  por cada fila válida) y el componente lo usa para armar la dirección (`U17` en vez de `U7`).
- **Verificación**: contra el Excel real → 18 → **8 filas** (9 vacías + 1 encabezado descartados);
  KPIs `8 / 8 / 0`; mapeo `rowNumbers` correcto (la 6ª fila válida es la fila 17 del Excel). Test `65/65`.

### Regla

Un Excel "de control" puede tener **encabezados repetidos** y **filas vacías** en el medio (copiar/pegar,
bloques separados). Al leerlo para una tabla, **filtrar la basura en el backend** — y si se filtra,
devolver el **número de fila real** para que las escrituras por celda (A1) no se desalineen.

---

## 🆕 Estadísticas de Remisiones · nueva sección (📦779, 2026-09-19)

El card "Estadísticas de Remisiones" del portal 3.1.6 era un **placeholder** ("Próximamente"). Ahora es una
pantalla real que **deriva sus métricas del Control de Remisiones** (mismo origen: `getControlRemisionesData`
→ Excel `GI-FO-012`). No hay datos nuevos: se calcula sobre las filas del control.

### Métricas

- **KPIs**: total de remisiones, con seguimiento (última columna no vacía, igual que el Control), pendientes
  y **edad promedio**.
- **6 gráficos**: por sexo (donut SVG + leyenda), por tipo de evaluación (barras), por rango de edad
  (columnas `<30/30-39/40-49/50-59/60+`), por concepto médico laboral (barras), top cargos (barras, top 6)
  y por estado civil (barras).
- **Nota al pie**: cuántas remisiones se analizaron y cuántas no tienen fecha de atención.

### Decisiones

- **Normalización de valores** (`#normSexo`, `#normEval`, `#normConcepto`, `#normCivil`): el Excel real trae
  valores inconsistentes (`Masculino`/`MASCULINO`, `INGRESO`/`EVALUACIÓN MÉDICA DE INGRESO`,
  `Soltero(a)`/`SOLTERO(A)`/`SEPARADO PARENTESCO: NINGUNO`). Sin normalizar, cada variante sería una
  barra distinta.
- **Barras como cajas HTML** (lección 📦758): nunca SVG estirado. El donut sí es SVG (proporción fija).
- **Mismo dialecto premium v2** (`.remstat-scope`, tokens canónicos, dark en los 2 atributos), coherente
  con Enviar y Control.
- **Sin series por mes**: 5 de 8 remisiones no tienen "Fecha de Atención" en el Excel, así que una serie
  temporal saldría casi vacía. Se muestra la nota y se omite ese gráfico.

### Verificación

- Arnés de Electron con el Excel real: KPIs `8 / 8 / 0 / 47 años`, 6 gráficos (donut 2, eval 4, edad 5,
  concepto 2, cargos 6, EPS 3), claro y oscuro, **0 errores de consola**.
- Test `main/test-remisiones-v2.js` → **77/77 OK** (12 checks nuevos de Estadísticas).

### Archivos

- `estadisticas-remisiones-v2.js` + `.css` (nuevos), `restricciones-medicas-logic.js`
  (`showEstadisticasRemisionesPage`), `restricciones-medicas-home.html`/`.js` (`rmEnterEstadisticas`),
  `index.html` (CSS+JS con cache-bust `REM-20260919-v3-estadisticas`).

---

## 🆕 Investigación de Accidentes e Incidentes · Premium v2 (📦780, 2026-09-19)

El submódulo **3.2.2** (`modules/gestion-salud/investigacion-accidentes/`) tiene **3 vistas**, todas
montadas como **iframe** desde `investigacion-accidentes-logic.js`: el portal (`investigacion-home.html`),
"Realizar Investigación" (`investigacion-accidentes-view.html`) y "Ver Investigaciones"
(`investigaciones-view.html`). Se migraron las 3 al premium v2.

### 🚨 La fuga global más grave hasta ahora

`investigacion-accidentes-view.css` estaba linkeada **DOS veces**: dentro de su iframe (correcto) **y en
`index.html`** (línea 24). Esa copia global traía:

- `html, body { margin:0; height:100vh; overflow:hidden }` → forzaba el layout de TODA la app.
- `body { display:flex; flex-direction:column }` → global.
- `:root { --inv-* }` → global.
- `.k-section-card { … }` **sin scope** → afectaba a los ~20 módulos que usan esa clase genérica.

**Fix**: se **quitó el `<link>` global** de `index.html` (el iframe ya carga la hoja). Verificado con `rg`
que ningún elemento del app principal usa clases `inv-*` y que `styles.css` no define `.k-section-card`.

### Portal premium

- Marcado bajo `.inv-portal-scope` (sin `:root` ni `*` globales).
- Header System v2 (breadcrumb + icon chip + título Manrope + subtítulo + Volver).
- 2 KPI (Pendientes / Completadas) + 2 acciones principales + 4 herramientas, iconos SVG inline (sin CDN).
- Modo oscuro para `dark` y `dark-legacy`.

### Realizar / Ver: tokens + Header v2 + dark

- **Tokens** remapeados a la canónica (`#2057b8`, `#fbfcfb`, `#e8ebee`, DM Sans + Manrope, radios 12/16/20).
- **Header System v2** reemplazó el `k-section-card` viejo; los botones (`Visualizar/Imprimir/Volver`,
  `Actualizar/Volver`) conservan sus ids y pasaron a SVG inline (el botón Actualizar rota su SVG con la
  clase `fa-spin` que el JS ya agregaba → se define la animación `inv-btn-spin`).
- **Modo oscuro**: se usó el selector **`[data-theme^="dark"]`** (cubre `dark` Y `dark-legacy`) en TODO el
  CSS de las dos vistas (truco 📦773). En "Ver" la vista solo tenía 9 reglas oscuras (el header) → se
  agregó el bloque completo de tokens oscuros.
- **Bug de modo oscuro**: la card "Configuración" (`.inv-combined-left`) tenía `background:#fafbfc` +
  `[data-theme="dark"]` (sin `dark-legacy`) → quedaba blanca con el tema oscuro manual. Corregido.
- **Tipografía**: el header v2 vive FUERA de `.inv-layout` (que declaraba la fuente) → se movió
  `font-family: var(--inv-font-body)` al `body`.

### Cache-bust

- `index.html` → logic.js con `?v=INV-20260924-why-gaps`.
- `logic.js` → 4 URLs de iframe con tokens **independientes** por archivo tocado
  (`investigacion-home` = `INV-20260924-hf-config`, `investigaciones-view` = `INV-20260919-2col`,
  `investigacion-accidentes-view` = `INV-20260924-why-gaps`).
- Las hojas y scripts de cada vista con `?v=INV-…` — el token se bumpea en la vista
  (HTML) **y** en su URL de iframe (logic.js) cada vez que cambian.

### 📦781 — Aprovechar el ancho en maximizada

En **"Ver Investigaciones"** el contenido quedaba **centrado a 1200px** (`.inv-body { max-width:1200px;
margin:0 auto }`): a 1900px de ventana se perdían **~350px por lado**. Ahora:

- `.inv-body` → `max-width: none; margin: 0` + padding proporcional `clamp(14px, 1.6vw, 26px) clamp(14px, 1.8vw, 34px) 32px`.
- El buscador (con `flex:1` se estiraba a **~1300px**) → `max-width: clamp(340px, 30vw, 640px)`.
- El toggle de vista (grid/lista) → `margin-left: auto` (al extremo derecho de la barra).
- La vista **"Realizar" ya usaba todo el ancho** (su contenedor `.inv-main-wrapper`/`.inv-main-scroll` no tiene `max-width`); no se tocó.
- **Regla** (📦769): un `max-width` + `margin:0 auto` en el contenedor de contenido es una decisión de
  diseño que **desperdicia el ancho** en maximizada. Medir `getBoundingClientRect()` contra
  `window.innerWidth` antes de dejarlo.

### 📦782 — Lista en DOS columnas en maximizada

En "Ver Investigaciones" el modo **lista** (el que se ve por defecto; el botón muestra el icono
`fa-th-large` = "cambiar a cuadrícula") ponía las tarjetas a **todo el ancho** (~1884px con la ventana a
1900px), con muchísimo espacio vacío a la derecha. Ahora, **solo en maximizada**, la lista pasa a
**2 columnas**:

- `.inv-cards-list:not(.inv-cards-grid)` dentro de `@media (min-width: 1360px)` →
  `display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem 1rem; align-items: start`
  y las tarjetas pierden su `margin-bottom: 0.75rem`.
- **"Solo este modo"**: la vista de **cuadrícula** (`.inv-cards-grid`, `auto-fill minmax(340px,1fr)`)
  **NO se tocó** — verificado: a 1900px sigue dando sus 5 columnas de 350px.
- **Estado vacío y esqueleto**: al volverse grilla, `.inv-empty` y `.ks-list` (`KairSkeleton.list()`
  devuelve **UN** wrapper con N items) habrían quedado **a media columna**. Ahora llevan
  `grid-column: 1 / -1` (vale también para la cuadrícula, donde era un bug preexistente).
- **Medido** con un arnés de Electron (copia temporal del HTML sin los `<link>` de CDN): 1900px →
  `display:grid`, `cols: 900.09px 900.09px`, tarjetas lado a lado, `margin-bottom:0`; 1200px →
  `display:block`, 1 columna, `margin-bottom:12px`; vacío a 1900px → 1816px = ancho de la lista.
- **Regla**: para "N columnas solo cuando hay espacio" usar una **media query**, no `auto-fit` (en
  pantallas ultra anchas daría 3+ columnas). Y al convertir un contenedor a grilla, revisar **todos**
  sus hijos que no sean tarjetas (estados vacíos, esqueletos, avisos) y darles `grid-column: 1 / -1`.
- **Umbral**: `1360px` (cada columna ≈ 640px). Si en otra pantalla "maximizado" no alcanza, se ajusta
  ese número en la media query.

### 📦783 — Registro y Análisis Estadístico (3.2.3) al premium v2

El submódulo **3.2.3** (`modules/gestion-salud/registro-estadistico/`) es una tabla de 19 columnas
(paginada, filtrable, ordenable) + un tablero con 8 KPIs, 3 indicadores SG-SST (IFA/IG/PA), panel de
alertas, **9 gráficos Chart.js**, 2 tablas Top 5 y recomendaciones automáticas.

#### Cómo se monta (NO es iframe) — y su riesgo de fuga

`renderer.js#showRegistroEstadisticoContent` hace **`fetch` del HTML** y lo inyecta con
`container.innerHTML = doc.body.innerHTML` en el **documento PRINCIPAL**; el CSS se appendea al
`<head>` **global** y el JS también. O sea: el CSS de este módulo queda activo en TODA la app
mientras esté abierto (misma clase de riesgo que el portal de EMO 📦766 y el de Remisiones 📦775).

#### 🚨 Lo que se arregló: 2 clases GLOBALES de otros módulos

El header era una `.k-section-card` (clase que usan **~20 módulos**) y el botón usaba
`.header-back-btn`; el CSS definía `.kair-s323 .k-section-card { background:#ffffff; … }`. Eso
acoplaba este módulo con una clase compartida. Se reemplazó por un **Header System v2 propio**
(`.kair-s323-header-v2`, `.kair-s323-header-icon`, `.kair-s323-title`, `.kair-s323-btn`) y se
**borraron** esas reglas → el módulo ya no define ninguna clase genérica de otro módulo.

Además se scopearon las reglas que quedaban sueltas (`.k-spinner`, `.k-btn-sample`, `.k-action-btns`,
`.k-btn-action`, `.k-dash-actions`) y se renombraron los `@keyframes` globales
(`kSpinnerRotate`→`kairS323Spinner`, `kFadeIn`→`kairS323FadeIn`, `kSlideUp`→`kairS323SlideUp`).

#### Estrategia: remapeo de tokens conservando los NOMBRES

El JS escribe **estilos en línea** con `var(--k-text-muted)`, `var(--k-primary)`, etc. Por eso **no**
se renombraron los tokens: se conservaron los nombres `--k-*` y **solo se cambiaron los valores** a
la paleta canónica (`#2057b8` / `#14213d` / `#748096` / `#e8ebee` / `#fbfcfb`, DM Sans + Manrope).
Así los estilos en línea que genera el JS siguen funcionando sin tocar el JS.

- Se agregó `--k-radius-card: 20px` (los controles quedan en `--k-radius: 12px`) y se aplicó a
  tarjetas, toolbar, tabla, filtros y KPI cards.
- `--k-font` pasó de `'Segoe UI'` a `'DM Sans'`; los títulos usan `--k-font-display` (Manrope 800).

#### Chips y estados: `color-mix` en vez de 13 hex duplicados

Los badges (13 variantes), los estados SG-SST y las alertas tenían fondos hex fijos que se veían
mal en oscuro. Ahora el fondo **se deriva del color del texto**:

```css
.kair-s323-badge { background: color-mix(in srgb, currentColor 12%, transparent); }
```

y cada variante solo declara `color`. Sirve igual en claro y en oscuro sin duplicar reglas.

#### Modo oscuro: los DOS atributos con UN selector

Se reemplazó el bloque `[data-theme="dark"]` (que solo cubría el tema Sistema) por
**`[data-theme^="dark"]`**, que matchea `dark` **y** `dark-legacy` (el Oscuro manual).
⚠️ **Detalle que hay que recordar**: en oscuro `--k-primary` es un azul **claro** (`#6ea8fe`, para
que se lea como texto sobre fondo oscuro), así que **las superficies que usan `--k-primary` como
FONDO** (botón primario, cabecera del modal, badge de período, número de las recomendaciones,
paginación activa) necesitan un azul **oscuro** (`#2f5fa8`) o el texto blanco no se leería. Están
listadas en una sola regla agrupada.

#### Los 9 gráficos siguen el tema

Los datasets usaban la paleta vieja (`#174ea6`, `#28a745`…) y Chart.js no tenía colores de eje
propios → en oscuro los ejes quedaban grises sobre fondo oscuro. Ahora, al inicio de `renderCharts`:

```js
const _isDark = (document.documentElement.getAttribute('data-theme') || '').indexOf('dark') === 0;
Chart.defaults.color = _isDark ? '#98a6bf' : '#748096';
Chart.defaults.borderColor = _isDark ? 'rgba(255,255,255,0.08)' : 'rgba(20,33,61,0.08)';
Chart.defaults.font.family = "'DM Sans', system-ui, -apple-system, sans-serif";
```

(Chart.js usa esos defaults globales para ticks, leyenda y rejilla, así que con 4 líneas quedan los
9 gráficos alineados.) **Limitación conocida**: los colores se fijan al **renderizar** el tablero, así
que cambiar el tema con el tablero ya abierto no repinta los gráficos. En el flujo real no pasa: el
tema lo aplica `theme-manager.js` al arrancar, antes de que el módulo se cargue.

#### Verificación

- `node tests/registro-estadistico/test-premium.js` → **24/24 OK** (header v2, los **49 ids** del
  contrato con el JS, paleta canónica, cero selectores sueltos, cero `.k-section-card`, dark en los
  dos atributos, `color-mix`, keyframes con prefijo y los cache-bust).
- Arnés de Electron (con `window.Chart` simulado, porque el CDN no está offline): claro →
  `#fbfcfb` / `#2057b8` / tarjeta `20px` / título Manrope 800 20px; `dark` y `dark-legacy` → idénticos
  (`#0f172a` / `#6ea8fe` / `#1a2334`); pestaña Tablero → **8 KPIs, 3 SG-SST, 21 alertas, 2 Top 5,
  6 recomendaciones y los 9 gráficos** con sus ids; badge de período en oscuro → `#2f5fa8`;
  **0 errores de consola**.
- Cache-bust: token `RES-20260919-v1-premium` en el CSS, el HTML, el JS y el guard del `<link>`.
- ⚠️ **EOL**: el directorio es `i/lf w/crlf`. Al tocar los 3 archivos el diff salió de **miles de
  líneas**; se normalizaron a **LF** y el diff bajó a 246/147 (CSS), 29/18 (HTML) y 20/13 (JS).
  Mismo gotcha de 📦773.

#### Regla

Si un módulo se monta con `innerHTML` en el documento principal, **revisar qué clases GLOBALES usa
su HTML** (`.k-section-card`, `.header-back-btn`, `.card`, `.modal`, `.badge`…): mientras el módulo
esté abierto, su CSS puede redefinirlas para toda la app. Reemplazarlas por clases propias del módulo.

### 📦784 — Frecuencia de la Accidentalidad (3.3.1) al premium v2

El submódulo **3.3.1** (`modules/gestion-salud/frecuencia-accidentalidad/`) tiene una tabla mensual
**editable** (12 filas × AT/Trabajadores, se guarda al confirmar con Enter/blur), 5 KPIs, tarjeta de
meta, un **gráfico SVG nativo** (12 barras + línea de meta), 12 tarjetas de mes, 4 colapsables con
barras de progreso, la referencia del indicador y la metodología.

#### 🚨🚨 La fuga más grave de la serie: `:root` + `*` + `body` GLOBALES

`renderer.js#showFrecuenciaAccidentalidadContent` monta el módulo con `fetch` + `innerHTML` en el
**documento PRINCIPAL** y appendea su hoja al `<head>` **global**. Esa hoja traía:

1. **`:root { --kair-primary, --kair-card, --kair-text, --kair-shadow, … }`** → sobrescribía tokens
   de `shared/kair-design-tokens.css` (`--kair-card`, `--kair-text` y `--kair-shadow` chocaban por
   NOMBRE EXACTO). Como el `:root` del módulo va después en la cascada, **podía dejar el tema oscuro
   en blanco** mientras el módulo estaba abierto.
2. **`* { box-sizing; margin:0; padding:0 }`** → **borraba los márgenes y rellenos de TODA la app**.
3. **`body { overflow:hidden; height:100% }`** → forzaba el layout de la ventana completa.
4. **~60 clases `.kair-*` sin scope** (`.kair-card`, `.kair-kpi`, `.kair-table`, `.kair-btn`,
   `.kair-badge`, `.kair-empty`, `.kair-toast`, `.kair-input`, `.kair-progress-*`, `.kair-collapsible*`,
   `.kair-month-card*`, `.kair-target-*`, …) que **chocan** con `shared/kair-components.css`,
   `shared/kair-premium.css` y `styles.css` (p. ej. el `.kair-kpi` del módulo imponía
   `text-align:center` a los `.kair-kpi` premium de otros módulos).

#### Cómo se arregló

1. **Tokens propios `--freq-*`** (renombrados los 104 usos) y movidos de `:root` a
   `.frecuencia-container`. Se conservaron los NOMBRES originales solo cambiando el prefijo, y los
   valores se remapearon a la paleta canónica (`#2057b8` / `#14213d` / `#748096` / `#e8ebee` /
   `#fcfbfb`, DM Sans + Manrope, radios 20px tarjeta / 12px control).
2. **Reset scoped**: `*` → `.frecuencia-container, .frecuencia-container *` (box-sizing) y
   `.frecuencia-container *` (margin/padding). `body` → se fusionó en la regla del contenedor.
3. **139 selectores scopados** bajo `.frecuencia-container` con un script. ⚠️ **Ojo con los
   selectores MULTILÍNEA**: un script que solo mira líneas que terminan en `{` deja la PRIMERA línea
   de un selector partido sin scopar (pasó con `.kair-table thead th,` dentro de 2 `@media`). Hay que
   verificar con una búsqueda de selectores sueltos, no confiar en el script.
4. **Header System v2** propio (`.freq-header-v2`, `.freq-header-icon`, `.freq-title`, `.freq-btn`,
   `.freq-select`) y se **borraron** las reglas `.k-section-card` / `.header-back-btn` /
   `.header-action--ghost`.
5. **`@keyframes` renombrados**: `pulse`→`freqPulse`, `slideIn`→`freqSlideIn` (eran nombres globales).
6. **Modo oscuro con `[data-theme^="dark"]`** (antes solo `[data-theme="dark"]`, así que el tema
   Oscuro manual quedaba claro) + el detalle de que las superficies con acento de FONDO necesitan la
   versión oscura del acento (`#2f5fa8`) para que el texto blanco se lea.

#### El gráfico (y las celdas) ahora leen la paleta

Todos los colores del gráfico SVG, de la tabla, de las tarjetas de mes y de las barras de progreso
estaban **hardcodeados en el JS** (`#174ea6`, `#28a745`, `#ffc107`, `#dc3545`, `#6c757d`, `#212529`…)
y no seguían ni la paleta ni el tema. Ahora hay 2 helpers:

```js
function tok(name, fallback) {           // lee un token CSS del módulo
  var host = document.querySelector('.frecuencia-container') || document.documentElement;
  return getComputedStyle(host).getPropertyValue(name).trim() || fallback;
}
function palette() { return { bg: tok('--freq-bg','#fbfcfb'), danger: tok('--freq-danger','#da5563'), … }; }
```

y `renderChart` / `renderTabla` / `renderColapsables` / `renderMonthCards` hacen `var C = palette();`
al entrar (se relee en cada render, así sigue el tema).

⚠️ **Nota sobre SVG**: `fill="var(--x)"` como ATRIBUTO no es confiable; por eso se lee el valor con
`getComputedStyle` y se concatena el color ya resuelto.

#### Limpieza

- **Código muerto eliminado**: `buildGridLines()` y `buildChartPoints()` (nunca se llamaban) y
  `escapeHtml()` (solo lo usaba el anterior).
- **Iconos**: el header usaba `bi bi-copy` / `bi bi-arrow-clockwise` de Bootstrap Icons, cuyo
  `<link>` vive en el `<head>` del HTML… que **se descarta** al inyectar solo `doc.body.innerHTML` →
  **nunca renderizaban**. Ahora son SVG inline.
- El SVG del gráfico ganó `display:block` (evita el hueco de línea base). Mantiene `height:auto`
  porque su contenedor usa `min-height` (no alto fijo), así que no aplica el riesgo de 📦757.
- El cache-bust del `<script>` pasó de `?_t=Date.now()` (rompía toda cache) a `?v=TOKEN`.

#### Gráfico y tabla en PARALELO en maximizada

En maximizada el gráfico ocupaba todo el ancho y la tabla quedaba debajo. Ahora, en
`@media (min-width: 1360px)`, `.freq-duo` (que envuelve las 2 tarjetas en el HTML) usa
`grid-template-columns: minmax(0,1fr) minmax(0,1fr)` → **gráfico y tabla lado a lado**. En ventanas
normales van uno debajo del otro (`grid-template-columns: 1fr`).

Detalle fino: la tabla mide ~773px de alto y el gráfico ~382px, así que con `align-items: start`
quedaba un hueco visible debajo del gráfico. Las tarjetas del `duo` se volvieron
`display:flex; flex-direction:column` con `.kair-chart-container { flex: 1 }` para que **se estiren
al mismo alto** y el gráfico se centre en el espacio libre **sin deformarse** (el SVG conserva su
proporción por el `viewBox` + el `preserveAspectRatio` por defecto, que lo escala para encajar).
Medido: a 1600px las 2 tarjetas miden 773px de alto; a 1200px vuelven a su alto natural (508 / 773)
apiladas.

**Regla**: al poner 2 tarjetas de contenido en paralelo, decidir explícitamente qué pasa con el
alto — `align-items: start` deja huecos si los contenidos difieren mucho; `stretch` + `flex: 1` en
el hijo que debe crecer da tarjetas alineadas.

**Y la tabla tiene que ENTRAR COMPLETA en su columna**: con `white-space: nowrap` en el `th`, el
ancho **mínimo** de la tabla era **836px** (los encabezados "Trabajadores" e "Índice Frecuencia" no
podían partir), así que en la columna de ~800px del layout en paralelo la última columna (**Estado**)
quedaba cortada y aparecía **scroll horizontal** — el usuario lo reportó con captura. Con
`white-space: normal` + `line-height: 1.2` en el `th` el mínimo bajó a **≤620px** y la tabla entra
completa (medido: a 620/660/700/740/780/820/900px NO desborda, y el encabezado sigue en **una** línea
de 40px porque las palabras caben). **Regla**: si una tabla va a vivir en una columna, su `th` no
puede llevar `nowrap`; hay que medir el `scrollWidth` contra el `clientWidth` a varios anchos.

**Y después el usuario pidió ANCHOS FIJOS en maximizada** (que la tabla no se reparta según el
contenido): dentro del mismo `@media (min-width: 1360px)` se agregó `table-layout: fixed` +
`width` por columna (`th:nth-child(n)`) más `overflow:hidden; text-overflow:ellipsis` en `th`/`td`
como red. Reparto final (**suma exacta 100%**): **Mes 10% · AT 8% · Trabajadores 24% ·
Índice Frecuencia 28% · Meta 8% · Estado 22%**. Medido (con **0 celdas recortadas** y sin desborde):

| Pantalla | Ancho tabla | Mes | AT | Trabajadores | Índice Frecuencia | Meta | Estado |
|---|---|---|---|---|---|---|---|
| 1920 (vw 1904) | 845px | 84.50 | 67.59 | 202.80 | 236.61 | 67.59 | 185.95 |
| 1900 (vw 1884) | 835px | 83.53 | 66.83 | 200.50 | 233.92 | 66.83 | 183.84 |
| 1760 (vw 1744) | 768px | 76.81 | 61.45 | 184.38 | 215.11 | 61.45 | 169.05 |
| 1600 (vw 1584) | 691px | 69.14 | 55.31 | 165.94 | 193.59 | 55.31 | 152.16 |
| 1440 (vw 1424) | 615px | 61.45 | 49.16 | 147.50 | 172.11 | 49.16 | 135.27 |

Por debajo de 1360px vuelve a `table-layout: auto` (la tabla se apila y ocupa todo el ancho).

⚠️ **Gotcha de los porcentajes con `table-layout: fixed`**: si los 6 `width` **no suman 100%**, el
sobrante se reparte proporcionalmente y los anchos reales NO son los declarados (p. ej. con
8.5/10/19/22/12/20 = 91.5% la columna AT terminó midiendo 92px en vez de 84px). Dejar la suma en 100.
⚠️ **Gotcha de la simulación**: el arnés usaba los meses COMPLETOS ("Septiembre") y reportaba
recortes que en la app no existen, porque el Excel trae las **3 letras** (ENE, FEB, SEP…). Verificar
el dato real antes de "arreglar" un ancho por un recorte que no ocurre.
⚠️ **Límite real**: el badge automático (🤖, que marca un mes con AT contado desde la caracterización)
necesita ~58px, así que con AT por debajo de 8% se recorta en ventanas de ≤1600px (en maximizada no).

⚠️🚨 **Lección de cache-bust — son DOS niveles y costó 2 rondas de validación**: hay un módulo que se
monta desde `renderer.js` (`showFrecuenciaAccidentalidadContent`), así que el cache-bust tiene **dos
eslabones**:

1. `index.html` → `<script src="renderer.js?v=...">` (el token del PROPIO renderer).
2. `renderer.js` → `const TOKEN = 'FREQ-...'` (el que versiona el CSS/HTML/JS del módulo).

Si se bumpea **solo el 2**, la app sigue cargando el `renderer.js` **cacheado**, que contiene el
`TOKEN` viejo → el navegador sirve el CSS viejo y **el cambio no se ve NUNCA** (el usuario mandó
captura dos veces de la tabla cortada creyendo que el arreglo no funcionaba). Pasó exactamente eso:
se bumpéo `TOKEN` a `v6` pero `index.html` seguía con `renderer.js?v=20260916-premium-split`.
**Regla: al tocar `renderer.js` hay que bumpear LOS DOS tokens.** El test ahora lo verifica
(`index.html: el <script> de renderer.js lleva un token`), pero eso solo comprueba que EXISTA uno —
si el cambio "no se ve", **lo primero es revisar si el `renderer.js` del `index.html` quedó viejo**.

#### 🚨🚨 El `min-width` AJENO: por qué la tabla medía 900px en un contenedor de 584px

Síntoma: `table-layout: fixed` + `width: 100%` + 6 columnas que suman 100%… y la tabla **igual** medía
**900px** con scroll horizontal y la columna "Estado" cortada.

Receta de diagnóstico que lo cerró (pedírsela al usuario para la consola):

```js
const t = document.querySelector('.kair-table');
const w = document.querySelector('.kair-table-wrap');
console.log('wrap', w.clientWidth, w.scrollWidth);
console.log('table', getComputedStyle(t).width, getComputedStyle(t).tableLayout);
[...t.querySelectorAll('thead th')].forEach((th, i) => console.log(i + 1, getComputedStyle(th).width));
```

Dio `layout: fixed` (o sea, **la hoja nueva SÍ estaba cargada**) pero `cssWidth = 900px` y las
columnas exactamente 12/9/22/25/9/23% **de 900** → `width: 100%` no se respetaba: algo **externo** le
imponía un ancho mínimo. Y sí: otros módulos traen reglas **SIN SCOPE** como
`table.kair-table { min-width: 1080px }` (Archivo y Retención, `archivo-retencion-view.css:181`) que se
inyectan en el `<head>` **global**.

**Fix — blindar la tabla**:
```css
.frecuencia-container .kair-table {
  width: 100%;
  min-width: 0 !important;
  max-width: 100% !important;
  table-layout: fixed;
}
```
**Regla**: cuando un módulo usa una clase **GENÉRICA** del design system (`.kair-table`, `.kair-card`,
`.kair-kpi`, `.kair-empty`…), **otro módulo puede estar redefiniéndola globalmente**. Antes de pelear
con el layout, volcar las reglas que matchean el nodo y ver quién setea `width`/`min-width`/`max-width`.
Y ojo: acá se gastaron **3 rondas de validación** suponiendo que era caché cuando el CSS ya estaba bien.

#### Alto de filas, alto del gráfico y grilla de meses (los 3 ajustes finos que pidió el usuario)

1. **Alto de filas**: lo maneja el `padding` de `td`/`th` + el de las celdas editables. Bajó de **48 a
   35px** con `td { padding: 0.3rem }`, `th { padding: 0.5rem }` y `.kair-editable { padding: 0.1rem 0.4rem }`
   (y los mismos valores en los `@media` de ≥1920 y ≥2560, si no vuelven a crecer en monitores grandes).
2. **Alto del gráfico**: el `viewBox` tenía un **tope de ancho** (`baseWidth` 800/1200/1400) y un alto
   fijo del **40% del ancho**, así que dentro de la tarjeta estirada dejaba franjas vacías. Ahora el
   viewBox se ajusta **exactamente** al contenedor:
   ```js
   var W = Math.max(320, Math.round(containerWidth));
   var H = Math.max(320, Math.round(W * 0.4), container.offsetHeight || 0);
   ```
   Con eso el SVG (que va con `width:100%`) llena la caja: el intervalo del eje pasó de **48 a 86px**.
   ⚠️ **Hay que renderizar la TABLA ANTES del GRÁFICO** en `renderizar()`, porque el gráfico mide el
   alto de su contenedor y ese alto depende de la tabla (que es la que estira la fila del `duo`).
   ⚠️ Y hay que **re-renderizar al redimensionar** (debounce 250 ms) guardando **UN solo** handler en
   `window.__freqResizeHandler` (con `removeEventListener` del anterior) para que reabrir el módulo no
   acumule listeners ni deje closures con datos viejos.
3. **Grilla "Detalle por Mes"**: `repeat(6, minmax(0,1fr))` en ventana (2 filas de 6) y
   `repeat(12, minmax(0,1fr))` en `@media (min-width: 1360px)` (1 fila de 12). Con 12 columnas hay que
   achicar un poco el contenido de la tarjeta (`padding`, nombre, valor y detalle) o el texto se corta
   (medido: 139px por tarjeta a 1920, 101px a 1453, **0 recortes**).

#### Verificación

- `node tests/frecuencia-accidentalidad/test-premium.js` → **28/28 OK** (incluye "NO hay `:root`
  global", "NO hay reset `*` global", "NO hay regla `body` global", "TODOS los selectores están bajo
  `.frecuencia-container`" y "los 32 ids del contrato siguen presentes").
- Arnés de Electron con el puente simulado: claro → contenedor `#fbfcfb`, `--freq-primary` `#2057b8`,
  tarjetas 20px, título Manrope 800, **5 KPIs, 12 filas, 12 tarjetas de mes, 4 colapsables, 9 barras**
  y el gráfico (580px) con rellenos `#fbfcfb` + `#1bb888`×10 + `#e7a224`×2; `dark` y `dark-legacy` →
  idénticos (`#0f172a` / `#6ea8fe` / `#1a2334`) y el gráfico **cambia a `#3ecf9a` / `#f0b45a`**;
  badge en oscuro `#2f5fa8`; **0 errores de consola**.
- Cache-bust: token `FREQ-20260919-v1-premium` en el CSS, el HTML, el JS y el guard del `<link>`.
- EOL: el directorio es `i/lf w/crlf`; se normalizaron los 3 archivos a **LF** (diff final:
  395/332 CSS, 33/24 HTML, 41/45 JS).

### Verificación

- Arnés de Electron (una vista por proceso): portal OK; "Realizar" con `headerV2:true`, `#2057b8`, DM Sans;
  "Ver" con `headerV2:true`, DM Sans; claro y oscuro. **0 errores de consola** (el único
  `KairSkeleton is not defined` es del arnés: en la app el shim lo toma del padre).
- Test `tests/investigacion-accidentes/test-premium.js` → **28/28 OK**.
- ⚠️ Nota del arnés: `loadFile` con `query` y el encadenado de vistas en el mismo proceso daban
  `ERR_FAILED`; se resolvió cargando **una vista por proceso** y sin `query`.

### Regla

Cuando un CSS se linkea **globalmente** además de dentro de su iframe, revisar si trae `html`/`body`/`*`
o clases genéricas (`.k-section-card`): aunque el módulo "funcione", está pisando a toda la app.

---

## 🆕 Remisiones · Alineación a la paleta canónica (📦777, 2026-09-19)

Al validar contra los módulos principales (**Recursos**, **Gestión Integral**), los dos componentes
embebidos de Remisiones (`enviar-remision-v2` y `control-remisiones-v2`) traían una **paleta propia** que
no coincidía con el resto del sistema. Se remapearon sus tokens (técnica 📦751) a los valores canónicos de
`shared/kair-design-tokens.css`:

| Token | Antes (propio) | Ahora (canónico) |
|-------|----------------|------------------|
| azul | `#2456d6` | `#2057b8` |
| azul oscuro | `#1b3f9e` | `#172c4c` |
| azul suave | `#e8eefc` | `#eaf1fb` |
| fondo | `#eef1f7` | `#fbfcfb` |
| borde | `#e3e8f2` | `#e8ebee` |
| tinta | `#16233b` | `#14213d` |
| muted | `#66738c` | `#748096` |
| faint | `#93a0b8` | `#aab1bd` |
| verde | `#0f9d63` | `#1bb888` |
| verde suave | `#e3f6ec` | `#e6f5ef` |
| ámbar | `#b97e12` | `#e7a224` |
| ámbar suave | `#fbf1da` | `#fbf0db` |
| rojo | `#d64550` | `#da5563` |
| rojo suave | `#fbe7e9` | `#fae6e9` |
| radio | `14px` / `10px` | `20px` / `12px` |
| fuente | `'Segoe UI', 'Manrope'` | `'DM Sans'` (UI) + `'Manrope'` (títulos) |
| sombra | `0 1px 2px …, 0 8px 24px rgba(22,35,59,.07)` | `0 2px 7px rgba(37,56,82,.08)` |
| oscuro | `#0f1622` / `#1a2434` / `#5b8def` | `#0f172a` / `#1a2334` / `#6ea8fe` |

- Los **títulos** (`.remenv-header__title`, `.remenv-card__title`, `.remctl-header__title`,
  `.remctl-card__title`) pasaron a `Manrope` 800 y subieron 1px (18/15px) para el look display canónico.
- Se agregó `--remenv-font-display` / `--remctl-font-display` (Manrope).
- **Verificación**: arnés de Electron que compara los tokens computados del v2 contra los canónicos →
  **`alineado: true`**, sin fallos; fuentes `DM Sans`, radio `20px`, títulos `Manrope`. Test `63/63`.
- **Regla**: al migrar un submódulo, **usar la paleta canónica** (`shared/kair-design-tokens.css`), no una
  propia. Si el diseño trae su propia paleta, remapear los tokens a los valores canónicos (no reescribir
  reglas). Un azul distinto (`#2456d6` vs `#2057b8`) se nota al lado de los demás módulos.

### 📦793 — Inspecciones Sistemáticas (4.2.4) — hub al premium v2

El **hub** (landing) del submódulo `4.2.4 Inspecciones Sistemáticas a las Instalaciones, Máquinas o Equipos`
(`modules/gestion-peligros/inspecciones/`) migra al **Patrón A premium** (mismo que los 8 módulos home rediseñados
en 📦730-737). Las 7 vistas funcionales (dashboard, historial, detalle, 4 formularios) **quedan intactas** y siguen
usando el header legacy `.k-module-header` — `buildHeader()` en `inspeccion-templates.js` no se toca.

#### Estructura nueva del hub (de arriba a abajo)

1. **Page-header premium** (`.kair-page-header`): icono decorativo en chip 44×44 (`.kair-badge-ico`, fondo
   `--kair-hover-soft` + color `--kair-primary`), título Manrope 800 20px (`.kair-title`), subtítulo muted 12.5px
   (`.kair-sub`), 2 acciones a la derecha (`.kair-actions` con `Ver Historial` outline + `Volver` ghost).
   **Sin breadcrumb pills, sin chip de empresa** — limpio como la referencia Evaluación Inicial.
2. **Hero card con score compuesto** (`.kair-hero-card`): bloque grande con score `X%` (color `--kair-primary`,
   42px/800) a la izquierda separado por border-right, título "Realizar Nueva Inspección" + descripción a la
   derecha. Fondo `linear-gradient(135deg, var(--kair-card) 0%, var(--kair-hover-soft) 100%)`.
   **Score** = `closedCount / total * 100` donde `closedStatuses = ["Ejecutado","Completada","Cumplida"]`.
3. **3 metric cards** (`.kair-metric-strip` + `.kair-metric-card`): grid 3-col con icono 42×42 a color (blue/amber/red)
   + valor 24px/800 + label uppercase 11px + sub 11px muted. Cálculos:
   - `Inspecciones del mes` (azul): `count(date >= firstOfMonth)`
   - `No conformidades` (amber): `count(status ∈ {Pendiente, Vencida, Sin Iniciar})`
   - `Próximas a vencer` (rojo): `count(status ∈ {Pendiente, Programada, Sin Iniciar} ∧ date ∈ [now, now+7d])`
4. **Chart SVG nativo** (barras horizontales, sin Chart.js): label "Nombre" + valor "X (Y%)" arriba, barra
   coloreada con el `accent` del tipo (que ya viene en `INSPECTION_TYPE_LIST`). Empty state si `total === 0`.
5. **Module grid** (`.kair-module-grid`): 4 cards de tipos (botiquín/extintores/instalaciones/equipos_emergencia)
   con chip de código (`.kair-module-card__code`, fondo `hover-soft` + color `primary`) + revisión + título +
   descripción + **flecha a la derecha** que se desplaza 2px al hover.
6. **Inspecciones Recientes** (5 últimas): header de sección (`.kair-section-head`) con título uppercase + botón
   ghost "Ver historial completo", tabla intacta.

#### Layout flex chain (crítico para scroll interno)

```js
var wrap = tpl.el("div", { className: "kair-app" });
wrap.style.cssText = "height:100%;display:flex;flex-direction:column;min-height:0;";

var main = tpl.el("main", { className: "insp-hub-home" });
main.style.cssText = "flex:1;min-height:0;overflow-y:auto;padding:0 1.5rem 1.5rem;box-sizing:border-box;";
```

Sin `display:flex;flex-direction:column;min-height:0`, el contenido se desborda sin scroll (mismo bug histórico
que 📦735 Amenazas).

#### CSS (~451 líneas nuevas)

- 11 clases premium nuevas scopeadas bajo `.kair-app .kair-*`: `.kair-page-header`, `.kair-badge-ico`,
  `.kair-titles`, `.kair-title`, `.kair-sub`, `.kair-actions`, `.kair-btn` (+ variantes `primary`/`outline`/`ghost`),
  `.kair-hero-card` (+ 6 sub-clases), `.kair-metric-strip`, `.kair-metric-card` (+ 6 sub-clases + 3 variantes
  `--blue`/`--amber`/`--red`), `.kair-chart-svg` + `.kair-chart-row` (+ 4 sub-clases + `.kair-chart-empty`),
  `.kair-module-section`, `.kair-section-title`, `.kair-section-head`, `.kair-module-grid`,
  `.kair-module-card` (+ 7 sub-clases).
- Tokens **locales** del scope (no toca el design system global): `--kair-primary`, `--kair-hover-soft`,
  `--kair-text-muted`, `--kair-text-soft`, `--kair-card`, `--kair-border`, `--kair-muted-bg`, `--kair-radius-sm`,
  `--kair-radius-md`, `--kair-shadow-card`, `--kair-transition`, `--kair-font`.
- **Responsive**: `@media (max-width: 1024px)` → metric strip a 2-col + grid 1-col + hero en columna.
  `@media (max-width: 640px)` → metric strip a 1-col + header wrap.
- **Dark theme** con selectores `[data-theme="dark"]` + `[data-theme="dark-legacy"]` (8 overrides para hero,
  page-header, badge-ico, metric card, module card).
- **Sintaxis validada** con `node --check` exit 0.

#### Cache-bust

- `inspeccion.css?v=20260915-hero-scope-fix` → `?v=20260920-hub-premium`

#### Lo que NO se tocó

- `inspeccion-templates.js` — `buildHeader()` queda legacy (lo siguen usando dashboard, historial, detalle,
  4 formularios).
- `api.js`, `store.js`, `router.js`, IPC, BD — intactos.
- `inspeccion.css` línea 116-240 (`.k-module-header` legacy) — sigue ahí para las otras vistas.

### 📦794 — Identificación de Peligros (4.1.2) migrada al premium v2

Migración completa del submódulo `4.1.2 Identificación de Peligros` al dialecto premium v2 (mismo patrón
aplicado en 📦783 Registro, 📦784 Frecuencia, 📦785–792). Incluye:

- **Bridge IPC** (`main/identificacion-peligros-bridge.js`): reescrito con tokens scoped, modo oscuro en
  ambos atributos (`[data-theme^="dark"]`), BOM/EOL normalizado a LF.
- **Sub-componentes JS** (`kair-matriz-peligros-{header,matriz,indicadores,priorizacion,service}.js` +
  `kair-matriz-peligros.js`): migrados al dialecto premium v2 con Header System v2, tokens scoped, sin
  colores hardcodeados, sin selectores globales.
- **CSS** (`kair-matriz-peligros.css`): scoped bajo `.km-wrapper`, modo oscuro completo, donut theme-aware
  con helpers `tok()`/`palette()` que leen tokens CSS computados (en vez de hex hardcodeados).
- **Home del módulo padre** (`gestion-peligros-home.js`): ajustes de integración.
- **Test nuevo** (`main/test-identificacion-peligros.js`, 149 líneas, 9 contratos): valida tokens nuevos en
  `.km-wrapper`, modo oscuro con re-definición de tokens (ambos atributos), reglas de especificidad oscuras,
  sin colores sueltos en secciones claras, integridad estructural del CSS, donut con clase + sin atributos
  stroke muertos, colores inline theme-aware, iconos 0 Font Awesome con Bootstrap local, cableado intacto.

#### Reglas recordadas (ya estaban, ahora aplicadas a 4.1.2)

- Scope `:root` + `*` + `body` GLOBALES son la fuga más grave: pisar tokens y márgenes de TODA la app.
  Mover a scope del módulo (`.km-wrapper`).
- Modo oscuro debe cubrir **ambos atributos** (`data-theme="dark"` + `data-theme="dark-legacy"`) con
  selector `[data-theme^="dark"]`.
- Gráficos que dependen del tema: helpers `tok()` / `palette()` que leen tokens CSS computados con
  `getComputedStyle`, en vez de hex hardcodeados.
- Tests de contratos: validar IDs, scopes, ausencia de selectores globales y de colores hardcodeados.



### 📦796 — Inspecciones Sistemáticas (4.2.4): premium completo de las 7 vistas

Cierre de la migración iniciada en 📦793 (hub). Las 7 vistas funcionales (hub, dashboard de programa anual,
historial, detalle y los 4 formularios) migran al header premium v7 (`buildHeader` con clases `kmi-*`,
transparente, breadcrumb + Sincronizado + Volver), manteniendo intacto todo el flujo de datos.

- **Header premium v7** en `inspeccion-templates.js` → heredan las 7 vistas; cache-bust `20260921-premium-v2-inspecciones`.
- **Hub reescrito** (referencia): hero oscuro con score compuesto + donut SVG nativo + 4 KPIs + formatos
  verticales + recientes/avance.
- **Historial**: filas con píldoras de filtro por tipo; **Dashboard/Programa**: tabla mensual con tokens;
  **Detalle + 4 formularios**: tokens del sistema + modo oscuro redefinido bajo `[data-theme] .kair-app`.
- **Verificación visual** en claro/oscuro, maximizado y ventana 1000px.

### 📦797 — Mantenimiento Periódico (4.2.5): header premium

`mantenimiento-component.js` + `mantenimiento.css` alineados al header premium (mismo lenguaje visual
del v7): título Manrope 800, acciones consistentes, tokens canónicos. Cache-bust `20260921-premium-header`
(5 referencias en `index.html`). El cronograma y el resumen (vistas funcionales) no cambian de flujo.

### 📦798 — Inspecciones (4.2.4): reconexión a la carpeta real de la empresa

El submódulo vuelve a leer/escribir la carpeta SG-SST de la empresa en Drive (la conexión existió en
📦332/338 de mayo 2026 y quedó desactivada en la reconstrucción 📦500; la firma `getCompanyRootPath`
llegaba por deps pero no se usaba).

- **Programa anual desde el Excel real**: `programa:obtener` lee `PROGRAMA DE INSPECCIONES.xlsx` de la
  carpeta 4.2.4 (encabezados de mes detectados por texto Ene…Dic, no por posición fija — el Excel del
  cliente tiene filas desalineadas; celdas de error `#VALUE!` y zona de firmas ignoradas; códigos
  `p`=programado, `c`=cumplido). `programa:actualizarActividad` con id `excel:<empresa>:<año>:<fila>`
  escribe la `c` en el Excel con **respaldo automático en `backup/` antes de cada escritura** (patrón
  📦332). Cache en memoria por mtime (el calendario itera mes a mes). Sin carpeta/Excel → cae a la
  libreta interna como antes.
- **Histórico visible**: nuevo canal `inspeccion:explorarHistorico` escanea `Inspeciones realizadas/
  <Sede>/<DD-MM-AAAA>/` y la vista de Historial muestra la sección "Archivo histórico · carpeta de la
  empresa" (visitas con conteo de fotos/formatos + formatos sueltos tipo `GI-FO-026 1-2026.xlsx`),
  con `inspeccion:abrirRuta` (shell.openPath) para abrir cada carpeta.
- **Archivado**: `inspeccion:archivar` genera el formato oficial de la inspección y lo guarda en
  `Inspeciones realizadas/<sede>/<fecha>/`; botón "Archivar en carpeta" en el detalle.
- **Migración legado**: `inspecciones_data.json` de la carpeta (formato 📦332) se importa a la libreta
  interna una sola vez, idempotente por id (`meta.legacyFolderImportedFor`).
- **Fix de fechas** (todo el submódulo): `formatDate` parseaba las ISO sin hora como UTC y en Colombia
  (UTC-5) mostraba un día atrás; ahora se construye fecha local.
- **Preload**: 3 métodos nuevos (`inspeccionExplorarHistorico`, `inspeccionAbrirRuta`, `inspeccionArchivar`).
- **Test nuevo** `main/test-inspecciones-carpeta.js`: **26/26** contra copia de la estructura real
  (Excel intacto verificado). Cache-bust `20260921-carpeta-v1`.

### 📦799 — Home Gestión de Peligros y Riesgos: fix de datos reales en hero, tarjetas y gráficas

El home premium (📦754) mostraba TODO en cero aunque la empresa tuviera datos. Dos fallos combinados:

1. **La información nunca llegaba a la vista**: `refreshStats()` guardaba las respuestas en la caché
   global de sesión pero jamás asignaba `this.peligrosStats` (lo que lee `renderMainArea()`). Mismo
   patrón de "datos en la bodega, no en el tablero" que 📦791 (gráfica de Salud).
2. **Nombres incompatibles**: la vista leía `inspecciones.total/realizadas/vencidas` y
   `mantenimiento.total/completados/atrasado`, pero los puentes devuelven
   `programaTotal/programaCompletadas/programaPendientes` (o `totalInspecciones/completadas/pendientesMes`)
   y `totalActividades/completadasMes/pendientesMes` → todo `undefined` → 0.

Fix: mapeo explícito en `refreshStats()` + asignación real de `this.peligrosStats`. **Mediciones y EPP**
(como nunca tuvieron puente de datos) pasan a "sin datos" (`null`): el score compuesto los excluye en
vez de mostrar 0/0 eternamente, y la barra de Mediciones solo se dibuja cuando exista un canal que la
alimente. Incluye los 2 ajustes pendientes de la auditoría de Mantenimiento (📦797): carga CSS
duplicada sin versión (`mantenimiento-component.js`) y tipografía Manrope/DM Sans (`mantenimiento.css`).
Cache-bust `GESTION-PELIGROS-20260921-fix-home-datos`. REGLA: cuando una vista compuesta lee de varios
puentes, verificar el nombre exacto de cada campo en el puente (no asumir) y confirmar que el resultado
termina asignado en el estado que la vista realmente lee.

### 📦800 — Auditoría Anual (6.1.2): botón "Nueva auditoría" abría un modal sin estilo

El botón "Nueva auditoría" (hub y lista) no mostraba el formulario. Dos fallos:

1. **Cero CSS para el modal**: `.kair-aud-modal`, `__backdrop/panel/head/body/foot/close/error`,
   `.kair-aud-form-row`, `.kair-aud-btn*`, confirm y toast fallback **no tenían ninguna regla** en
   `auditoria-anual.css`. Sin `display:none` base ni `--open { display:flex }`, el modal quedaba
   como bloque visible al final del body (o invisible según el cascade), y los `--v3-*` no
   resolvían porque el nodo vive en `<body>`, fuera de `.kair-v3-module`.
2. **Vista de lista con placeholder**: el handler de `[data-action="new-audit"]` solo mostraba
   "En la versión enterprise…"; la fachada `openAuditoriaForm` fallaba en silencio si
   `__kairAudInstance` era null. Además el guard `_clickBound` del hub impedía re-bindear tras
   destroy+re-render → al re-entrar al módulo el botón del hub dejaba de funcionar.

**Fix**: +432 líneas de CSS (modal/confirm/toast con tokens `--aud-*` declarados EN el modal +
dark con `[data-theme^="dark"]`), `console.warn` en la fachada, handler real en la lista,
bind en cada render del hub (sin `_clickBound`), cache-bust `AUD-20260921-modal-css` en 3 niveles
(index.html + loadCss CSS + loadScript list-view), EOL normalizado a LF. `node --check` OK.

**Regla**: un modal montado en `<body>` necesita sus propios tokens (no hereda los del scope del
módulo) y su propia regla `display:none` + estado abierto; verificar que toda clase generada por
el JS tenga regla en la hoja.

### 📦801 — Matriz de Control Operacional (7.1.1): premium v2 + fix de scroll del editor

Migración al dialecto premium v2 (mismo patrón que FURAT 📦773 y Profesiograma 📦772) y arreglo del scroll roto en la vista de edición que el usuario reportó con captura.

**Premium v2**: tokens en `:root` (iframe aislado → seguro), Header System v2 con SVG inline, dark con `[data-theme^="dark"]` (los 2 atributos), fix del selector roto `'\.kair-form-section'`, `_syncMejoramientoStore()` → `MejoramientoStore.update('711', …)` con guard, contrato DOM del header intacto.

**Scroll del editor (3 causas)**:
1. `.kair-editor` tenía `align-items: start` → la fila `main` del grid no se estiraba, `overflow-y: auto` nunca activaba y `.kair-app { overflow: hidden }` recortaba. Quitado (el sidebar ya tiene `align-self: start`).
2. Faltaba `min-height: 0` en `.kair-editor__main` → el item del grid no podía encogerse bajo su contenido.
3. La vista lista usaba `class="kair-app-main"` (clase huérfana: 0 reglas) en vez de `.kair-main` (que sí tiene `flex:1; min-height:0; overflow-y:auto`).

**Verificación**: test `tests/mejoramiento/test-premium-v2.js` → 39/39 OK (4 checks de regresión del scroll); arnés Electron midió `clientHeight 492 / scrollHeight 5258`, `scrollTop 400`, `alignItems: normal`. Cache-bust `APC-20260921-v2-scroll` en los 4 sitios + test.

**Regla**: en un layout grid `1fr auto`, si un hijo debe scrollear necesita `min-height: 0` Y su fila no puede quedar con `align-items: start` en el contenedor; verificar también que la clase del HTML exista en la hoja (un nombre huérfano = 0 reglas = sin scroll).

### 📦802 — Verificación: Definición de Indicadores (6.1.1) + Despliegue Estratégico (6.1.3)

Migración premium v2 de los 2 submódulos que quedaban en working tree, con conexión al Excel real de la empresa.

**6.1.1 Definición de Indicadores**:
- Bridge nuevo `main/indicadores-verificacion-bridge.js` (`registerVerificacionIndicadoresHandlers(app, { getCompanyRootPath })`): lee `INDICADORES <año>.xlsx` de `6. Verificación/6.1.1 …` (misma resolución de carpetas por variantes de acento que inspecciones 📦798). Hojas de definición RESULTADO/ESTRUCTURA/PROCESO + hojas de datos con series mensuales (doble fila: valor y denominador/"N° Trabajadores"). Match por nombre normalizado sin tildes. Sin carpeta → `{ source: 'none' }` y el frontend cae a la libreta de ejemplo.
- Cableado: require + try/catch en `main.js`, `preload.js` → `verificacionIndicadores.obtener`.
- Frontend: header premium `kair-page-header` (badge de origen Excel vs ejemplo), KPIs con tokens canónicos, Exportar con acción real, dark `[data-theme^="dark"]`. Cache-bust `index.html` (`?v=20260921-premium-v6` CSS, `-v2/-v3` scripts).
- Tests: `main/test-indicadores-carpeta.js` **37/37** (Electron + Excel real: 18 indicadores, series, año, fallback).

**6.1.3 Despliegue Estratégico**:
- Vista premium v2: Header v2 (`kair-rad-despliegue-header` + badge-ico + Volver→`ctx.navigate('hub')` + Refrescar→`ctx.refresh()`), 4 metric cards, tabla blindada, `tok()`/`palette()`, IPC `listarIndicadores` con fallback mock.
- Tokens scoped `--rad-desp-*` bajo `.kair-rad-view-despliegue` + dark `[data-theme^="dark"]` (sin `:root`/`*`/`body` globales). Cache-bust `?v=20260921-premium-v2`.
- Test: `main/test-despliegue-estrategico-premium.js` **38/38**.

**Nota**: los comentarios `📦800` en el código de 6.1.1 son numeración provisional de la sesión previa (📦800 real = Auditoría Anual); el commit es 📦802. `renderer.js` solo depura 2 mensajes de `console.warn`.

---

## 🆕 Notificaciones persistentes (correo + eventos) (📦807-808 commiteado · 📦809 fix duplicación + tabs + tamaño)

Feature de notificaciones persistentes en el proceso main (detección + persistencia + UI completa).

**Archivos**: `main/notifications-bridge.js` (4 handlers IPC + tabla `notificaciones` con `dedupe_key` UNIQUE + índice único compuesto + **`GLOBAL_COMPANY='*'`** y migración one-shot que consolida correos), `main/notifications-service.js` (detección con 12 fuentes de calendario + backoff + guard de reentrada), `main/notifications-email.js` (detector de correo del cache — **UNA fila global `company_key='*'` por thread, sin fan-out por empresa**), `main/notifications-gate.js` (gate de bandeja fail-closed, mismo criterio que el bridge de permisos 📦702); cableado en `main.js` + `preload.js` (`window.electronAPI.notifications`); UI en `renderer.js` (badge + toast con escape HTML), `shared/kair-alerts.js` (**tabs Pendientes/Notificaciones** con `_state.activeTab` + `localStorage['kair-alerts-tab']`, listar `soloNoLeidas`, correo global siempre navega, ventana 15m/1h/6h/24h persistida, **footer en ambas pestañas**, **`_pinPopoverHeight`/`_state.panelMinH` para tamaño estable al conmutar**), `styles.css` + `index.html` (estilos tabs, dark, notifs-list **sin `max-height`**, cache-bust `20260923-notifs-size`) y `assets/js/update-notifications.js`.

**Seguridad**: sesión obligatoria en los 4 canales (`UNAUTHORIZED`), `companyKey` ajena a la sesión → `FORBIDDEN_COMPANY` (nunca empresas ajenas; `marcarLeida` solo marca ids de la sesión + globales `'*'`), gate `bandeja_integrada_enabled` fail-closed, y **sin log de `access_token`** en notifications-*.

**Tests** (correrlos antes de commitear; bridge/service usan better-sqlite3 → con Electron):

```powershell
node tests/notificaciones-toast-e2e.js    # 25/25 — E2E del flujo toast → "Ver" (jsdom, sin Electron)
env:ELECTRON_RUN_AS_NODE=1; npx electron main/test-notificaciones-bridge.js   # 32/28
$env:ELECTRON_RUN_AS_NODE=1; npx electron main/test-notificaciones-service.js  # 10/10
node main/test-notificaciones-email.js     # 17/7
node main/test-notificaciones-wiring.js    # 11/11
node main/test-notificaciones-fuentes.js   # 52/52
node main/test-notificaciones-ui.js        # 52/36
node main/test-notificaciones-seguridad.js # 23/23
```

> 📦823 — la E2E (`tests/notificaciones-toast-e2e.js`) carga `shared/kair-alerts.js` y
> `assets/js/update-notifications.js` **reales** en un jsdom y hace clic de verdad en
> `.btn-toast-action`. Regla del harness: el JSDOM debe llevar `url: 'https://kair.local/index.html'`.
> Con `file://` el `localStorage` lanza `SecurityError: localStorage is not available for opaque
> origins`, el módulo no carga ni una línea y el error sale como un `DOMException {}` sin mensaje
> útil (costó una vuelta entera de debug).

### ⚠️ Gotcha de schema: `CREATE TABLE IF NOT EXISTS` NO altera tablas que ya existen (📦823)

Es el error clásico de agregar una columna y jurar que "ya estaba". Si la tabla `notificaciones`
se creó en una versión anterior, el `CREATE TABLE IF NOT EXISTS notificaciones (...)` del
`SCHEMA_SQL` se ejecuta, **no hace nada**, y la columna nueva no existe → el `INSERT` revienta en
producción y no en el test (el test crea la BD nueva desde cero, así que pasa siempre).

**Patrón correcto cuando se agrega una columna** (el de este repo en 📦823):

```js
// 1) la columna va en el CREATE TABLE (BDs nuevas)
'  remitente     TEXT,'

// 2) y ADEMÁS un ALTER TABLE idempotente aparte (BDs existentes)
function migrateNotificaciones(db) {
  var info = db.prepare('PRAGMA table_info(notificaciones)').all();
  if (info.some(c => c.name === 'remitente')) return;   // ya está
  db.exec('ALTER TABLE notificaciones ADD COLUMN remitente TEXT');
}

// 3) y se exporta para que la ejecute el service también, no solo el bridge:
//    el timer del service puede hacer su primer INSERT antes de que main.js
//    registre los handlers del bridge.
module.exports = { migrateNotificaciones: migrateNotificaciones };
```

**Regla:** toda columna nueva en una tabla de producción va con su `ALTER TABLE` idempotente
exportado, y **la migración tiene que correr desde más de un punto de entrada** si hay más de un
proceso que escribe (bridge IPC + service por timer).

---

### ⚠️ Handler que borra y reinserta: el snapshot va ANTES del DELETE (📦824)

`presupuesto:bulk-save` hacía `DELETE FROM presupuesto_partidas WHERE presupuesto_id = ?` y
reinsertaba el payload. La grilla **no viaja** la categoría (col B del Excel), el `numero_excel` ni
los agregados, así que los tres se perdían en cada guardado.

Lo que lo hace difícil de ver: la preservación del `ejecutado` **sí** se leía antes del borrado
(`ejecutadoPrevio`), o sea que el ejecutado se salvaba y hacía pensar que el handler ya estaba
seguro. La categoría, en cambio, se "preservaba" consultando `presupuesto_partidas` **dos líneas
después del DELETE** — sobre la tabla ya vacía. Siempre `undefined` → `NULL`.

**Regla:** en un handler que borra y reinserta, **toda** la preservación debe leer de un snapshot
tomado ANTES del `DELETE`. Si un campo se preserva y otro no, sospechá que el que no se preserva
lee después del borrado.

```js
// MAL: la consulta va sobre la tabla que el DELETE de arriba ya vació
localDb.prepare('DELETE FROM presupuesto_partidas WHERE presupuesto_id = ?').run(id);
// ...
var previo = db.prepare('SELECT descripcion FROM presupuesto_partidas WHERE id = ?').get(id); // NULL

// BIEN: snapshot antes, y un UPDATE que lo use
var snap = db.prepare('SELECT numero, descripcion FROM presupuesto_partidas WHERE presupuesto_id = ?').all(id);
localDb.prepare('DELETE FROM presupuesto_partidas WHERE presupuesto_id = ?').run(id);
// ... snap.get(numero).descripcion
```

**Y si la UI no puede garantizar un campo, se RECALCULA en vez de preservarse:** los agregados se
derivan con subconsultas sobre el detalle, así que por construcción no pueden discrepar del
detalle. Lo que **no** se puede recalcular es un dato que viene de una fuente externa — ese se
preserva, nunca se deriva.

### ⚠️ Un dato derivado NUNCA puede ser la fuente de la verdad (📦824)

El ACT-FO-043 tiene la asignación **anual** en la columna D y la **ejecución mes a mes** en G-R.
No trae presupuesto por mes. Como `presupuesto_valores_mensuales` tiene `asignado` y `ejecutado`
por mes, el import inventaba `asignado = anual/12` — y la grilla mostraba ese invento
(`20.000 / 208.333,33 / 166.666,67` en partidas que en el Excel tienen el mes en cero) mientras la
ejecución real no aparecía en ninguna parte.

Peor: se llegó a **recalcular el anual sumando los 12 meses inventados**, y un solo mes en cero
comía $20.000 del total oficial.

| Dónde | Qué es | Fuente |
|---|---|---|
| `presupuesto_partidas.asignado_anual` | asignación anual | col D — **verdad** |
| `presupuesto_valores_mensuales.ejecutado` | ejecución del mes | cols G-R — **dato real** |
| `presupuesto_valores_mensuales.asignado` | curva "programada" | `anual/12` derivado — **nunca en la grilla** |

**Reglas:**
1. El anual sale de la columna D y **se preserva**. Nunca `SUM(meses)`.
2. Al repartir un total entre N, redondear a 2 decimales y poner el remanente en el último período,
   para que la suma dé exactamente el total. Sin eso, `10.000.000/12` deja
   `9.999.999,999999998` y ninguna suma cuadra.
3. Antes de guardar algo derivado, preguntarse de qué dato del documento sale. Si no sale de
   ninguno, es invención y no debería estar en pantalla.

### ⚠️ ExcelJS: escribir en una celda ESCLAVA de un merge corrompe la columna (📦824)

El ACT-FO-043 combina la categoría en `B11:B22` (un texto que cubre 12 partidas). Si la BD tiene
otra distribución, escribir sobre una celda esclava **no agrega texto**: ExcelJS lo guarda en el
**master** del merge. El archivo exportado quedaba con 12 filas mostrando la categoría
equivocada, y si el `TOTAL` o el IPC caían dentro del rango, sus valores se perdían.

```js
// 1) desarmar los merges que se SOLAPAN con el rango donde van los datos
ws.model.merges.slice().forEach(m => {
  var mm = String(m).match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
  if (!mm) return;
  if (+mm[4] >= FILA_DATOS_INI && +mm[2] <= FILA_DATOS_FIN) { try { ws.unMergeCells(m); } catch (e) {} }
});
// 2) escribir la categoría en la fila donde abre cada bloque
// 3) rearmar por bloque real: ws.mergeCells('B' + ini + ':B' + fin)
```

**Nunca confíes en que la plantilla tiene la misma distribución de filas que tus datos.** Los merges
están calibrados al layout de SU archivo. Y al leer, `getRow(n).getCell(c).value` en una esclava
devuelve el valor del **master** — que es justo lo que vería un humano al abrir el Excel, así que
sirve para verificar.

### ⚠️ Un typo en el dispatch de `postMessage` no lo caza ningún test (📦824)

`handleIframeMessage` llamaba `this._handleOpenBudgetFromDB` cuando el método se llamaba
`_handleOpenBudgetFromBD`. TypeError en runtime, el módulo se caía al cambiar de período. Los 442
tests de backstory no lo detectaron: **todos son de backend** (bridge/IPC), y el `postMessage` del
renderer nunca se ejecuta en un test.

**Regla:** un dispatch por `postMessage` necesita un test **estático** que lo cubra, no uno que lo
ejecute. `main/test-presupuesto-824-dispatch.js` parsea el `switch` y verifica que cada `case`
llame a un método que exista y que cada `action:` que mandan los iframes tenga su `case`. Al
escribir ese parser: cortar entre un `case` y el siguiente (no buscar el `break;` con un regex de
tamaño fijo), acotar el análisis al método (el archivo tiene más de un `switch`) y aceptar
indentación de 2 y de 4 espacios — con solo 4 salen ~30 falsos positivos.

Vale la pena correr ese chequeo sobre los 34 módulos `*-logic.js` cuando se toque cualquier
`switch` de mensajes: en este barrido apareció 1 crash real más.

### 📦824 — Tests de Presupuesto

```
npx electron main/test-presupuesto-824-real.js            # 38/38  import del Excel real de Drive
npx electron main/test-presupuesto-824-aislamiento.js     # 23/23  un año no daña a otro
npx electron main/test-presupuesto-824-export-plantilla.js# 34/34  export sobre la plantilla oficial
npx electron main/test-presupuesto-824-roundtrip.js       # 21/21  import → guardar como la grilla
node    main/test-presupuesto-824-dispatch.js             #  7/7   dispatch de postMessage
node    main/test-presupuesto-bridge-{schema,read,write,import,export,granular}.js
npx electron main/test-presupuesto-flow-completo.js       # 31/31
```

> 📦824 — `roundtrip` es el que faltaba: **importa el Excel real y guarda con el payload que
> realmente manda la grilla**. Los demás importaban y ya, nunca guardaban después de importar, y por
> eso 442 checks en verde mientras el bug destruía datos en producción. Al reintroducir el bug baja
> a 14/17 con el síntoma exacto `0/14` categorías.
>
> **Al testear exports con plantilla, derivá la aritmética de filas de la longitud de tus datos**
> (`FILA_TOTAL = 10 + N`), no hardcodees números de fila. Y **dá valores DISTINTOS a asignado y
> ejecutado** en los datos de prueba, para que el test detecte si se vuelven a confundir.

---

## 🆕 Gotcha: los globals del shell se PISON entre módulos — nunca llamar `window.render()` (📦821, 2026-09-28)

**Síntoma**: al pulsar un botón "Volver" en una vista inyectada, la app LANZA y queda inservible:

```text
TypeError: Cannot set properties of undefined (setting 'innerHTML')
    at render (rendicion-viewer.js:138:29)
```

El error apunta a un archivo de un **módulo sin relación** (Gestión Integral / Rendición de Cuentas) y nunca a la vista donde se hizo clic. Esa es la pista: **si la traza nombra un archivo que no estás tocando, estás llamando a un global que te robó otro módulo.**

### Por qué pasa

Todos los módulos se cargan como **classic scripts en el MISMO documento** (`index.html`). Las declaraciones de nivel superior (`function render() {}`) se convierten en propiedades de `window`. Como no hay módulos ES ni namespaces, **el último script en cargar gana el nombre**:

```js
// modules/gestion-integral/rendicion-cuentas/rendicion-viewer.js
async function render() { … this.container.innerHTML = … }   // ← gana window.render

// modules/gestion-salud/ausentismo/informe-pri-builder.html (inyectado)
if (typeof window.render === 'function') { window.render(); } // ← cree que es el suyo
```

Invocado como `window.render()`, el `this` es `window`, no la instancia del componente → `this.container` es `undefined` → revienta al asignar `innerHTML`. Y como ya había tocado otras cosas, la app entera se cuelga.

### Regla

1. **NUNCA** invocar un global genérico desde código inyectado en el shell: `render`, `init`, `load`, `update`, `close`, `open`, `show`, `reset`. Compiten con los de todos los demás módulos.
2. Para repintar contenido usar **solo** las APIs con nombre propio del shell, todas en `renderer.js`:
   - `showModuleContent(moduleName)` — el módulo completo
   - `showSubmoduleContent(container, moduleName, submoduleName)` — un submódulo
   - `showHomePage()` — el home
3. ⚠️ **`showSubmoduleContent` exige los 3 argumentos.** Llamarla con uno solo hace que el `container` reciba un string y el retorno no ocurra en silencio. (Hoy el handler `back-to-submodule-home` de `renderer.js:1606` tiene justo ese bug — no lo uses como referencia.)
4. `currentModule` y `currentSubmodule` son `let` de nivel superior en `renderer.js`: **no viven en `window`** pero sí en el ámbito léxico global, así que se leen como identificadores sueltos desde otro classic script (`typeof currentSubmodule !== 'undefined' ? currentSubmodule : null`).

### Bonus: el `postMessage` de "volver" SÍ funciona sin iframe

`renderer.js` acepta mensajes **de la propia ventana** (línea ~1396):

```js
const isFromSelf = event.source === window;   // "Allow messages from the window itself"
```

Así que cuando una vista se inyecta en el mismo documento (vía `loadModuleViewInContentArea()`, que monta el HTML en `contentArea > .main-canvas` **sin iframe** y re-ejecuta los scripts), `window.postMessage({ type: 'back-to-module-request' }, '*')` es un camino válido — mucho más seguro que adivinar a qué función global llamar.

**Referencia**: `modules/gestion-salud/ausentismo/informe-pri-builder.html` → `closeReportBuilder()` (📦820-822), con las 3 ramas de contexto, el guard anti-doble-clic y la red de seguridad en cascada.

---

## 🎨 UI: el bloque con marco es COMPARTIDO, no se re-declara por pantalla (📦824, 2026-09-29)

### La regla

El patrón "encabezado de bloque (chip + título + bajada) **fuera**, panel blanco **dentro**" que usan
el home de recursos y el selector de presupuestos está definido **una sola vez** en
`shared/kair-components.css`:

| Clase | Qué es |
|---|---|
| `.kair-block` | bloque + su separación vertical |
| `.kair-block__head` | fila del encabezado (flex) |
| `.kair-block__chip` / `__text` / `__title` / `__sub` | chip, caja, título y bajada |
| `.kair-block__panel` | el marco (fondo, borde, radio, sombra, padding) |
| `.kair-block__grid` | grid base del panel (`auto-fit`, gap `clamp(12px, 1.3vw, 18px)`) |

**Cada pantalla declara solo lo suyo**: el `minmax` de su grid (una card de período y un tile de
Drive no usan el mismo piso de ancho) y lo que sea layout local (`grid-column` en el selector,
flecha en las tarjetas grandes del home). Si una pantalla vuelve a declarar el marco, el marco
vuelve a poder quedar distinto en cada una.

### ⚠️ NO reutilizar el nombre `.kair-panel`

Ya está tomado con **otro significado**: `modules/verificacion/revision-alta-direccion/revision-alta-direccion.css`
lo usa como panel de layout con hijos `.fijo` / `.scroll`, y está documentado más abajo en este
archivo como "cualquier panel (sidebar, lista, detalle, calendar)". Por eso el marco del bloque se
llama `.kair-block__panel`.

**Antes de crear una clase `kair-*` nueva, grepear el repo**: `kair-` no es un namespace libre.

### Por qué importa

El selector tenía su propia copia del marco y el home la suya. Las dos se veían iguales **por
casualidad**, no por construcción: al cambiar el borde en una, la otra se quedaba vieja. Con la
definición compartida, home, selector y gestión se leen como pantallas hermanas por diseño.

---

## ⚠️ `auto-fill` reserva columnas vacías: el espacio sobrante se mete DENTRO del marco (📦824)

`repeat(auto-fill, ...)` crea las columnas aunque no haya contenido y les asigna ancho; `auto-fit`
colapsa las vacías y reparte su ancho entre las que sí tienen elementos.

Con pocos elementos y `auto-fill`, el hueco no desaparece: **se muda de lugar** — de los márgenes
laterales al interior del recuadro, que se ve peor porque el marco lo delata.

**Regla**: en un grid dentro de un panel, `auto-fit`. Y si además la pantalla estaba topeada
(`max-width: 1400px` + `margin: 0 auto`), quitar el tope: los dos efectos se suman y el usuario
reporta "espacios vacíos a los lados".

Caso real: selector con 2 períodos cargados en una ventana de 1913px.

### Card que se estira: cuidado con `align-items: center` de la base

`.year-card` (base compartida) es `display: flex; flex-direction: column; align-items: center`, así
que **cada hijo se encoge a su contenido**. Con una card angosta no se nota porque el contenido ya
llena; al ensancharse, todo se amontonaba en el centro. Para una card que debe ocupar su ancho:
`align-items: stretch` en la variante.

### Reacomodar sin media query

Con `auto-fit` + `minmax`, un panel de contenido ancho se reparte solo. Para que una card interna
pase de apilada a dos columnas según el espacio, usar `flex-wrap` con `flex-basis` (no `@media`):
si no caben las dos zonas, se apilan y el diseño angosto queda idéntico al anterior.

En una app Electron de escritorio los breakpoints menores al ancho mínimo de ventana son código
muerto. El home NO tiene ningún `@media` y se adapta solo por `auto-fit`.

---

## ⚠️ Toast oculto: `translateY(150%)` NO lo esconde (📦824)

`transform: translateY(150%)` es un porcentaje de **la altura propia del elemento**, no de la
distancia que hay que cubrir. Un toast a `bottom: 2rem` con 53px de alto, bajado 1,5 alturas,
queda a `32px − 0,5×alto` del borde: ~4px de franja blanca **siempre visible** (con su filete de
color, el único indicio en pantalla).

```css
/* mal: asoma una franja */
.k-toast { bottom: 2rem; transform: translateY(150%); }
/* bien: baja la altura completa + el margen, y opacity evita el asomo */
.k-toast { bottom: 2rem; transform: translateY(calc(100% + 2rem)); opacity: 0; }
.k-toast.show { transform: translateY(0); opacity: 1; }
```

Mismo patrón copiado en `modules/gestion-integral/politica/politica-view-temp.html` (archivo
**muerto**: el módulo carga `politica-view.html`). No tocar salvo que se reviva ese archivo.

---

## ⚠️ Verificar UI con ventana Electron OCULTA: el reloj de animaciones está congelado (📦824)

Al verificar una vista con un arnés de Electron (`new BrowserWindow({ show: false })` +
`capturePage()`), **Chromium no produce frames**, así que:

- las transiciones CSS no avanzan (el reloj de animación está congelado);
- `getComputedStyle()` devuelve el valor **anterior** al cambio de clase, con un paso de atraso;
- `capturePage()` puede devolver un frame viejo.

El síntoma es desconcertante: el elemento tiene la clase de "visible", el DOM confirma que la
clase está puesta, y aun así la captura muestra el estado escondido. **Casi hace "arreglar" CSS
que estaba bien.**

**Cómo verificar bien**: inyectar `* { transition: none !important; animation: none !important }`
para medir el estado final al que la animación *debería* llegar, o mostrar la ventana. Con eso el
estilo computado y la captura coinciden con lo que verá el usuario.

---

## ⚠️ No construir texto con acentos en PowerShell (📦824)

`[char]0xED` y las concatenaciones `+` dentro de un arreglo de líneas **parten la cadena en varios
elementos**: el archivo quedó con `Ajustar rubros, categor` en una línea y `í`, `as y l`, `í`,
`mites de gasto del sistema.</div>` en las siguientes, y el HTML se rompió de paso.

**Regla**: para texto con acentos, escribir el bloque con la herramienta de escritura (UTF-8
correcto) en un archivo auxiliar y empalmarlo por PowerShell leyendo ese archivo
(`[System.IO.File]::ReadAllLines` + `WriteAllText` con `UTF8Encoding($false)`), nunca armando el
texto en la consola. Después de empalmar, **contar `<div>` abiertos vs cerrados**: un
`RemoveRange` mal calculado deja `div` huérfanos que el navegador compensa silenciosamente.
## ⚠️ Un sidebar que descarta clics en silencio es peor que uno roto (📦843, 2026-10-02)

### El síntoma

Un clic en el sidebar no hacía nada: sin error, sin alerta, sin cambio en pantalla. El motivo estaba a la vista en el código:

```js
if (currentSubmodule && currentModule !== item.name) {
  console.log(`Ignorando click en "${item.name}" porque estamos en submódulo`);
  return;
}
```

Y había un **segundo** candado más abajo, en `showModuleContent`, rotulado `✅ SOLUCIÓN TEMPORAL`:

```js
if (currentSubmodule) {
  console.warn(`...bloqueado...`);
  return;            // <-- se cuela 10 líneas ANTES de esto:
}
...
currentSubmodule = null;   // la limpieza ya estaba en la función
```

### Las tres reglas

1. **Un candado con `return` y sin efecto visible en pantalla es un bug, no una validación.** Si el usuario no puede entender por qué no pasa nada, el comportamiento está mal. Un candado legítimo avisa o explica con un texto en pantalla.
2. **Al navegar hay que hacer teardown, no solo limpiar estado.** La teardown vive en `_salirDeSubmodulo()`: destruye `currentActiveComponent` y recién después limpia `currentSubmodule`. Sin el `destroy()` quedan vivos los watchers, los modales al `body` y el CSS inyectado en el `<head>`.
3. **El orden importa y hay que testearlo.** Si se llama a `showModuleContent()` *antes* de limpiar el estado, el candado vuelve a tragarse la navegación: el código "se ve bien" y el sidebar sigue mudo. `test-sidebar-nav-843.js` tiene un check dedicado a ese orden.

> El candado de `showModuleContent` **se conserva** a propósito. Con el sidebar ya limpiando el estado nunca se dispara desde ahí, pero sigue protegiendo a los iframes y a las tareas del dashboard. Quitar la única red sin reemplazarla es peor que dejarla.

### El bug espejo que salió al arreglar este

Había **dos** callbacks de "Volver": la "normal" y la "segura". La normal **nunca destruía el componente**, solo limpiaba el estado. Existía la segura por esa razón, y estaba duplicada. Cuando dos caminos resuelven lo mismo, el que no tiene el `try/catch` es el que nadie revisa.

## ⚠️ El `padding` de un hijo NO colapsa con la fila del grid (📦842, 2026-10-02)

## ⚠️ Un `title` nativo se dibuja ENCIMA de tu popup, y no hay z-index que lo baje (📦847, 2026-10-02)

### El síntoma

Un popup propio y el `title` del botón se muestran a la vez, con el del navegador flotando encima.

### Por qué

El `title` lo dibuja el navegador en una **capa del sistema, fuera del documento**. Ningún `z-index`, `overflow` ni `position` de la página lo afecta: no es un elemento, es una ventana del sistema operativo.

### La regla

Si un elemento ya muestra su propia información al hover, **no le pongas `title`**. Es la misma información dos veces, y la del navegador se queda encima. Si el `title` hacía falta como pista, muévela al popup.

### Y si el `title` es el único aviso

Déjalo, pero solo donde no compita con nada: en los días **sin** eventos el `title` es la única pista y no hay popup que lo estorbe. Un elemento puede tener `title` en unos casos y no en otros.

### Trampa al escribirlo

El helper `el()` hace `setAttribute` sin mirar el valor, así que `title:undefined` deja `title="undefined"` en el DOM. Si la condición va dentro del objeto de atributos, hay que **sacarla afuera** y asignarla aparte.

## ⚠️ "Mismo dato" en el popup y en la grilla exige la MISMA función (📦848, 2026-10-02)

### El síntoma

El popup dice "Todo el día" de un evento que la grilla dibuja de 9:00 a 11:00.

### Por qué

Inventé un criterio propio —"si el rango es 00:00-23:59 es de todo el día"— y resultó falso: **5 generadores en `main.js` crean eventos con exactamente ese rango** (recordatorios, inspecciones). La grilla no los trata como todo el día, pero el popup sí.

### La regla

Antes de escribir un criterio para "qué es un evento de todo el día", **busca si la app ya tiene uno**. Aquí era `isAllDayEvent()`, y `renderDayView` ya la usaba para partir los eventos en dos grupos. El fix fue que el popup llamara **la misma función**, no una segunda regla.

El criterio general: **si dos lugares muestran el mismo dato, no pueden tener dos reglas.** Con una función compartida no pueden discrepar ni en el futuro.

### Y el que se traga al test

Mi test pasó con el bug porque sus datos de prueba usaban la forma de los **mocks** (`startHour` numérico) y el bug solo afectaba a la forma real (`start`/`end` como texto). Cuando el test valida un contrato, **los datos tienen que ser del mundo real**, no los que facilita el código.

## ⚠️ Un guard que matchea tu propio comentario no guarda nada (📦849, 2026-10-02)

### El síntoma

Un check que busca "esto ya no está" falla, porque un comentario explica que se eliminó y menciona el nombre.

```
// 📦849 — "Tu día". Reemplaza la tarjeta "Integración correo"...
check("no queda Integración correo", app.indexOf("Integración correo") < 0);   // FALLA
```

### La regla

Los guards de "lo que ya no está" tienen que mirar **código**, no el archivo entero. Por eso los tests del repo usan `soloCodigo()` antes de grepear:

```js
function soloCodigo(x) {
  return x.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
}
```

Un comentario que explica **por qué** se quitó algo es valioso y hay que conservarlo. El problema no es el comentario, es el guard.

## ⚠️ Un `title` de caché escrito a mano se rompe en cada bump (📦849, 2026-10-02)

### El síntoma

Un test de la bandeja se cae en cada paquete, y el arreglo "es editar el test".

### Por qué

El check era `/premium\.css\?v=20260918-paginacion-correos/`: una **lista blanca del token del día**. Cada bump obligaba a editar el test, así que el test dejó de proteger nada y pasó a ser un trámite.

### La regla

Un guard de caché valida la **forma**, no el valor:

```js
/^\d{8}-/.test(token)   // existe y tiene forma de fecha
```

Y además, si dos archivos se cargan juntos, sus tokens deben **coincidir**:

```js
check("premium.css y app.js comparten token",
  premiumV !== "" && premiumV === appV);
```

Si difieren, el navegador puede servir el JS nuevo con el CSS viejo, y la pantalla queda a medias sin que nada falle visiblemente.

### Apareció 3 veces en esta tanda

En `test-bandeja-paginacion`, `test-bandeja-toolbar-compacta` y `test-minical-hover-846`. Cuando un mismo defecto se repite, el defecto no es del test: es del patrón que todos copiaron.


### El síntoma

Un header con `grid-template-rows: 1fr → 0fr` se colapsaba a **8px** en vez de 0: quedaba una franja blanca abajo.

### Por qué

- `min-height: 0` sí deja llegar el **content box** del hijo a 0.
- Pero el `padding` vive **fuera** del content box. Un `border-box` nunca puede medir menos que su padding.
- Con `padding: 4px 16px` la fila `0fr` se detiene en **4 + 4 = 8px**, y el header se queda con esa franja.

### La trampa

El comentario que había en el código decía lo contrario de lo que hacía: *"el padding se mueve al hijo para que el colapso no deje resto de padding"*. **Moverlo al hijo fue justo lo que creó el resto.**

```css
#app-header.app-header-collapsed .header-content {
  padding-top: 0;
  padding-bottom: 0;
}
.header-content { transition: padding 0.4s ease-in-out; }
```

### Y: medir una transición sin esperar da un falso positivo

La primera medición de este bug dio **48px** colapsado, o sea "el colapso no funciona en absoluto". Era falso: se aplicó la clase y se midió en el acto, con la transición de 0.4s a medias, así que se leyó el valor de partida.

**Regla:** para medir un estado que tiene `transition`, esperar a que termine. Un test que mide sin esperar puede dar verde con el bug presente, o rojo con el código sano.

## 📦850-851 · Botón que pliega su propia columna, y checks que se auto-disimulan

### 1. Un botón que PLEGA la columna que lo contiene no puede vivir dentro de ella

La regla más obvia del mundo y la que más se rompe. El botón del 📦850 pliega el `<aside class="kair-sidebar">`. Si el `<button>` estuviera dentro de ese `<aside>`, se iría con él y no quedaría forma de volver a abrir la columna: el requisito explícito del owner era "que sea claro para mostrar esta sección".

Vivió entonces como hermano, dentro de `.kair-layout`. Eso además trajo una propiedad gratis: `renderSidebar()` hace `container.innerHTML = ""` sobre el `<aside>`, no sobre el layout, así que el botón sobrevive a cada `render()` y su listener se enlaza **una sola vez** en `bindHeader()` en vez de en cada render.

**Regla:** antes de poner un control dentro de una región plegable, preguntate dónde se va ese control cuando la región se pliega. Si la respuesta es "con ella", el control va afuera.

### 2. Para que el contenido CREZCA hay que animar un ancho, y el ancho del track del grid no es confiable

La regla de la casa dice "animaciones GPU-only (transform/opacity)". Aquí no se podía cumplir, y estaba bien: para que el correo **gane** espacio hay que animar un ancho. La pregunta es cuál.

| Opción | Qué pasó |
|---|---|
| `grid-template-columns: 250px 1fr` → `0px 1fr` con `transition` | Depende de que el navegador interpole el track. Chromium 138 lo hace, pero es una capacidad, no una garantía. |
| `grid-template-columns: auto 1fr` + `width` en el hijo | `width` se anima en todas partes, y `auto` hace que la columna mida lo que mida el hijo. **Esta** |

Con la segunda, además, el contenido crece **durante** la transición en vez de saltar al final, que es lo que se ve bien.

La parte que sí se compone (la que el ojo sigue) queda en `transform`/`opacity`: el sidebar se desliza y se apaga, y el botón se mueve con `translateX`. El `width` afecta una sola caja, no la pantalla.

### 3. El ancho de una columna y la posición de un botón anclado a su borde salen de la MISMA variable

El botón del 📦850 se ancla al punto exacto donde la columna termina y el contenido empieza, en dos ventanas distintas (250px y 224px) porque hay un breakpoint a 1280px. Con dos números sueltos, cambiar un breakpoint descuadraba el botón del borde sin que nada fallara.

Por eso `--side-w` y `--side-pad`: el `<aside>` mide `var(--side-w)` y el botón usa `calc(var(--side-pad) - 13px)` más `translateX(var(--side-w))`.

**Regla:** si un valor depende de otro, que los dos lean de la misma variable. Un número repetido en dos lugares es un bug esperando el próximo breakpoint.

### 4. Un mutante vacío SIEMPRE "pasa", y se reporta como "el check no muerde"

Tres mutaciones de `app.js` en el test de 📦850 estaban escritas con `"\n"` mientras el archivo está en **CRLF**. El `String.replace` no encontraba nada, devolvía el archivo idéntico, y el check pasaba siempre.

El reporte decía "3 checks no muerden", pero los checks estaban bien: **nunca se habían probado**. Peor: esas mismas 3 mutaciones se habían reportado como detectadas en la corrida anterior, cuando el check estaba mal escrito y fallaba por otro motivo. El bug del check tapaba al mutante vacío.

**Dos guards, ambos obligatorios:**

1. Normalizar a LF antes de mutar: `raw.replace(/\r\n/g, '\n')`. El EOL se verifica aparte contra el crudo, porque normalizar para evaluar no debe perder la señal de "este archivo está en CRLF".
2. Contar los mutantes vacíos **por separado** y hacerlos fallar.

**Cómo se distinguen las dos fallas.** "Check mal escrito" y "mutante vacío" se ven IGUAL en el reporte —el check pasa cuando debería fallar—:

| | El archivo | Diagnóstico |
|---|---|---|
| Mutante vacío | **no cambió** (`mut(h) === h`) | La mutación está mal escrita |
| Check mal escrito | **sí cambió** | El check no mira lo que dice mirar |

**Regla:** antes de culpar a un check, verificá `mut(x) !== x`. Siempre.

### 5. Un regex con rango fijo se rompe cuando agregás un comentario

Un check usaba `/\.kair-layout[\s\S]{0,300}flex:\s*1/`. Al agregar el comentario que documenta `--side-w`, el `flex: 1` se empujó fuera de la ventana y el check se puso rojo **sin que el layout hubiera cambiado**.

Se arregló acotando a la misma llave:

`.kair-layout { /* comentario largo... */ grid-template-columns: auto 1fr; ... flex: 1; }`

`/\.kair-layout\s*\{[^}]*flex:\s*1[^}]*\}/`

**No prefixes el rango a ciegas.** Estirarlo para "que no falle" destruye el check: si el `flex: 1` estuviera en otra regla, dejaría de detectarlo, y eso es justo de lo que trata.

### 6. Un check que busca un texto en TODO el archivo pasa con la mitad del código

El riesgo real de borrar el chip de fecha (📦851) no era que algo se rompiera: era que alguien se llevara el mes **por error** y el toolbar del calendario quedara en blanco sin que nadie lo notara.

El toolbar tiene **dos** caminos para el mes: al pintarse (el `${`}` del template) y al actualizarse (la rama `else` de day/week/schedule). Un check `/state\.viewMonthLabel/.test(codigo)` pasaba con cualquiera de los dos, e incluso con ninguno si el texto aparecía en otro lado. Son dos checks distintos, uno por camino.

**Regla:** un check de "este texto tiene que estar" solo vale si además dice **dónde**. Si no, no sabe distinguir el código bueno del código roto que lo contiene.

### 7. Cuando eliminas algo que dos checks afirman, invierte los DOS

El chip de fecha era afirmado por dos checks de `test-bandeja-premium-v2.js`: uno mirando el HTML (`id="chip-fecha"`) y otro el JS (`chipFecha.textContent = ...`). Invertir uno y borrar el otro deja un agujero: reintroducir el **código sin el markup** pasa verde, porque el check del HTML sigue conforme.

**Regla:** cuando borras algo, busca cuántos checks lo afirman. Un check borrado es un hueco; uno invertido sigue protegiendo. Y si son varios, se invierten todos.

## 📦858-860 · El día como eje, la pila de redactores, y la fecha que faltaba

### 1. Un filtro que se compone con otro filtro no puede salir temprano

En 📦858 el día elegido en el mini-calendario se compone con el chip activo, la búsqueda y los
labels. El filtro de la bandeja hacía esto:

`B`js
if (sel === "unread" && !m.unread) return false;
if (sel === "starred" && !m.flagged) return false;
// …y acá venía la comparación de fecha
`B`

Con **"No leídos"** activo, la función salía en la primera línea y **nunca llegaba a mirar la
fecha**: el filtro por día se ignoraba en silencio y la bandeja respondía "no hay correos ese
día" sobre un día que sí tenía 12. Un filtro compuesto es un **y**, y un "y" escrito como una
cadena de salidas tempranas deja de ser un "y" en cuanto agregás una condición.

**Regla:** un filtro que ya compone dos ejes tiene que seguir la forma booleana única
(`return a && b && c`) aunque sea menos legible. La versión "un return por chip" se rompe
con el primer eje que se agregue, y se rompe **sin error**: la consulta sale vacía y parece un
bug de datos. Hay check y mutación dedicados a que no vuelva.

### 2. El día vive en su propio estado, y el mes también

El mini-calendario tenía `viewYear` / `viewMonth`, que son del calendario grande. 📦858 le
dio `state.miniMes` y `state.mailDia` aparte. No por purismo: si el mini hubiera escrito
en `viewMonth`, cambiar de mes en Correo habría movido el calendario grande que está detrás,
y volver a Agenda lo habría dejado descolocado.

### 3. Un estado alterno tiene que anular los `min-*` de la base, uno por uno

Ya está en `PROMPT.md` §7.6 y en el changelog de 📦859. Lo que se lleva para otro lado es el
método: **el bug no se huntó leyendo el CSS del estado alterno**, se huntó midiendo la caja en
la app. `max-height: 48px` se veía correcto en el archivo y en la pantalla no pasaba nada.
Cuando un estado alterno "no hace nada", el culpable es casi siempre un `min-*` heredado que
el estado no está anulando.

### 4. Un selector de CSS puede hacer que un check se satisfaga con la regla equivocada

El hover de la fila de correo es un selector partido:

`B`css
.kair-mail-row:hover .kair-mail-row__time,
.kair-mail-row:hover .kair-mail-row__fecha { opacity: 0; }
`B`

Un check que buscara la cadena `.kair-mail-row__fecha {` —para verificar que la fecha tiene
estilo— encuentra **la del hover**, no la de `.kair-mail-row__fecha {`. O sea: el check pasa
aunque la regla de estilo **no exista**, porque encuentra la palabra en otra regla.

**Regla:** un check de CSS tiene que anclar a **la regla que le importa**, no a "cualquier
mención del selector". Si la palabra puede aparecer en dos reglas, el check necesita exigir
algo que solo la regla buena tiene: una declaración propia, el selector pelado, el orden.

### 5. Ningún test del repo abre la base de datos, y eso se notó en 📦860

El detalle completo está en `PROMPT.md` §7.7. Lo que va a la bitácora: la fecha de la fila
(📦860) tenía 34 checks en verde y podía **no dibujar nada en pantalla**, porque `fechaFila`
exige `typeof ms === "number"` y la hipótesis "la columna viene como número" no estaba
verificada contra nada. Se verificó a mano contra `kair.db`: es `INTEGER`, llega como
`number` en las 150 filas, 0 sin fecha.

**Regla:** un feature que dependa de la forma de un dato de la base **no está terminado**
hasta que alguien lo corrió contra la base. El script va en `Temp/` y **no** en la suite,
porque la suite tiene que correr en la máquina de cualquiera.

## 📦861 · Un módulo replicado 15 veces, y un bug que se paga 15 veces

### 1. El 1.1.1 no es un módulo: es el original de quince

La auditoría del 1.1.1 (Responsable del SG) encontró tres bugs. Antes de arreglar nada se
contó: hay **15 exploradores de archivos** en `modules/`, y el 1.1.1 es el **original** del
que se copiaron los otros catorce (los catorce usan exactamente 86 espaciados de la misma
escala `--kair-space-*` y pesan ~52 KB). Un bug en el 1.1.1 es **quince bugs**.

Corolario de diseño: cuando un módulo es una copia, arreglarlo **uno solo** deja al módulo
rarísimo al lado de sus catorce gemelos. O se arreglan los quince, o se arregla ninguno.

### 2. Comparar archivos por BLOQUE, nunca por posición

Al principio comparé los viewers línea por línea y el informe salió "1593 líneas
distintas" entre dos archivos que son casi idénticos. **Era falso**: los archivos tienen
distinto número de líneas, así que al desalinearse todo se ve distinto.

La comparación útil es **por función**, extrayendo el bloque por llaves balanceadas y
comparando su hash. Así se vio la verdad: **14 son idénticos y uno (`evaluaciones`) es
variante**, con 1 524 líneas en LF contra 1 580-1 700 en CRLF.

**Regla:** dos archivos con tamaños distintos no se comparan por índice de línea. Se
compara la unidad que importa (la función, el bloque) y se cuenta cuántos valores distintos
sale.

### 3. Verificar que el resultado COMPILE, no solo que las llaves balanceen

El script que aplicó los cambios validaba **llaves balanceadas** y no más. Con una cadena sin
cerrar, el conteo de llaves da **cero igual**: el archivo pasaba la verificación y quedaba
roto. Revienta al cargar el módulo en la app — donde nadie lo ve, porque **ningún test de
este repo abre la app**.

**Regla:** antes de escribir un archivo generado, `node --check` sobre el resultado. Y
contar llaves solo como filtro barato, nunca como prueba de que compila.

### 4. Un ancla con la indentación equivocada da 0, y el mensaje miente

El mensaje de error decía "el ancla no es única" cuando en realidad no existía: la línea
buscada tenía **8 espacios** de indentación y el ancla pedía 20. **Un ancla que da 0
apariciones parece un problema de unicidad y es un problema de escritura.**

**Regla:** el guard de singularidad tiene que distinguir `x0` de `x2`. Hoy dice "aparece
0 veces (0 = el ancla no existe)".

### 5. Un regex para un color tiene que ser GENERAL

El patrón que cambiaba el azul viejo a_WRITE`rgba(23, 78, 166, 0.12)` y
`rgba(23, 78, 166, 0.35)`, hardcodeados. Quedó un **tercero con 0.08**, y el test lo
agarró. Un color escrito a mano como `rgba(r, g, b, a)` tiene tantas variantes como
opacidades existan: el patrón tiene que ser `rgba\(23,\s*78,\s*166,(\s*[\d.]+\s*)\)`.

**Regla:** si el valor es una tupla, el patrón tiene que capturar la tupla, no sus
ejemplos.

### 6. Un script que busca sin filtro se pasa de alcance

El limpiado de los `rgba` floated sobre **23 CSS** en vez de los 15 del grupo de
exploradores, y cambió 7 módulos que nadie pidió (Objetivos SST, Plan de Trabajo,
Investigación de Accidentes, Reportes de Accidentes, Capacitaciones, Roles y
Responsabilidades, Investigaciones). Se revirtieron con `git checkout`.

**Regla:** un script de cambio carries la lista explícita de archivos que puede tocar, o
un filtro que no pueda salir del alcance. "Buscar todos los `*-view.css`" es un alcance
distinto de "los 15 exploradores", aunque hoy coincidan.

### 7. Y el guard de singularidad evitó el peor error posible

La primera versión del fix usaba anclas literales de varias líneas sobre los 15. En **0 de
15** coincidieron (cada archivo tiene su propia forma), y el script **no escribió nada** en
ninguno. Sin ese guard, se habrían escrito 15 archivos con la mitad de los cambios.

**Regla:** el guard no es burocracia. Es lo que separa "no hice nada" de "rompí quince
módulos".

### 8 · El PDF tenía DOS visores, y la causa estaba escrita en el código

El owner lo reportó con una captura: el PDF se abría con el visor **nativo del navegador**
(la barra oscura con "1/2" y "96%") y Word/Excel con el de K+AIR. La causa estaba en
`responsable-sg-logic.js`:

`B`js
const isOfficeRequest = (apiFunctionName === 'getExcelPreview' || apiFunctionName === 'getWordPreview')
    && fileExt && fileExt !== 'pdf';   // ← el PDF, excluido a propósito
`B`

Y el comentario de **arriba** de esa función decía `Office / PDF`. O sea: la exclusión fue
un descuido, no una decisión. El IPC `read-file-bytes` de `main.js` también dice
`Office / PDF` y tiene el PDF en su whitelist.

**Lo que no se hizo, y por qué:** el fix del PDF quedó **solo en el 1.1.1**. El inventario
mostró que los 15 **no comparten la arquitectura del preview**: hay **4 variantes** de
`_loadPDF` (`_displayPDF`, `_renderPreview(result, filePath)`, `_renderPreview(result)`,
y una casi igual) y los `logic.js` lo enrutan de **3 maneras** (switch, tabla de acciones,
`if`); tres módulos no tienen `logic.js`. Replicarlo sin poder abrir la app sería cambiar
quince módulos a ciegas, y el PDF es justo lo que más se nota si se rompe.

**Regla:** "son copias" no significa "se arreglan igual". Antes de replicar, contar cuántas
variantes hay. Si hay más de una, el módulo de referencia se arregla solo y se valida.

### 9 · Imprimir salía en blanco y registraba éxito

`_printConvertedDocument` concatenaba `result.data` dentro de
`data:application/pdf;base64,`. Con Office, `result.data` es un **objeto** (del
`mode: 'file-viewer'`), así que la URI quedaba `base64,[object Object]`: diálogo de
impresión vacío y `_log('PRINT_DOC', 'SUCCESS')` igual. El navegador tampoco sabe
imprimir un `.docx`; eso hay que decirlo, no dejarlo imprimir en blanco.

### 🔴 Una PC recién formateada rompió 2277 archivos y `git status` no lo dijo (2026-10-05)

No es un bug del código. Es el que se repite cada vez que alguien clonea el repo en una máquina
nueva, y por eso vale más que los otros.

**El síntoma:** en un escritorio recién formateado, la app no arrancaba y **cinco tests de EOL
fallaban con el mismo mensaje**:

```
premium.css sigue en LF  [CRLF, esperado LF]
mutaciones: 15/15 mordieron, 0 vacíos
```

Un solo mensaje, cinco tests, todos igual. Eso no es una regresión de UI: es el archivo.

**Por qué se rompió.** El instalador de Git for Windows escribe `core.autocrlf=true` en
`C:\Program Files\Git\etc\gitconfig`. Es **config de sistema**, así que:

- `git config --global core.autocrlf` devuelve **vacío** y parece que no hay nada configurado.
- Solo aparece con `git config --show-origin --get-all core.autocrlf`.
- Ese `true` convierte LF→CRLF **en el checkout**. Como este repo guarda en LF a propósito
  `main.js`, `preload.js`, `index.html`, `main/*-bridge.js`, `shared/*.css` y `premium.css`
  (los tests lo verifican uno por uno), el clon dejó **2277 archivos en CRLF** en disco.

**Lo que lo hace peligroso — y el motivo de esta entrada — es que `git status` dice que el árbol
está limpio.** Por dos razones que se refuerzan: el stat-cache del índice ya registró los tamaños de
los archivos convertidos, y al commitear Git normaliza CRLF→LF. El archivo está mal en disco y Git
no lo ve. El día del próximo `git add` se suben CRLF y aparece el diff de ~7000 líneas.

**El fix que costó encontrar.** Poner `core.autocrlf=false` a nivel de repo no alcanza:

```
git config --local core.autocrlf false
git checkout-index -a -f              ->  0 cambios. No reescribe.
git update-index --really-refresh     ->  0 cambios. No reescribe.
git read-tree --reset -u HEAD         ->  0 cambios. No reescribe.
```

Los tres reportan cero porque el stat-cache sigue afirmando que todo coincide con el índice. **La
única vía que funciona es reconstruir el índice**, para que se vea la diferencia de bytes:

```powershell
git reset            # rehace el índice desde HEAD, sin stat-cache: ahora sí ve los 2277
git checkout -- .    # restaura byte a byte -> LF donde el repo dice LF, CRLF donde dice CRLF
```

**Cómo se comprueba, sin creerse a `git status`:** contar bytes `0x0D 0x0A` en el archivo.

```powershell
$b = [System.IO.File]::ReadAllBytes('sgsst-electron-app/main.js')
$crlf = 0; $lf = 0
for ($i=0; $i -lt $b.Length; $i++) { if ($b[$i] -eq 10) { $lf++; if ($b[$i-1] -eq 13) { $crlf++ } } }
```

Antes: `main.js` 22295 de 22295 en CRLF. Después: 0. `app.js` quedó en CRLF — porque el repo lo
guarda en CRLF (`PROMPT.md` §5.4), y ese es el punto: renormalizar **no** uniforma, **restaura**.

**Resultado:** de 88 a 98 tests en verde sobre 119. Los 10 recuperados eran todos de EOL.

**Regla:** en una máquina nueva, antes de tocar código, `git config --local core.autocrlf false` y
renormalizar. Un clon nuevo no es una copia neutra del repo: llega con una convención de EOL que
Git no te va a señalar como cambio.

### 🔴 `better-sqlite3` se compila contra el Node equivocado (2026-10-05)

Segundo problema del mismo día, y de la misma familia: **el entorno no es una caja neutral**.

`npm install` corrió `node-gyp` contra **Node 26.10.0**, el Node del sistema. El módulo es nativo y
la app nunca corre con ese Node — corre **dentro de Electron 37.10.3, que usa Node 22.21.1 y ABI
136**. Los errores fueron:

```
error C2039: "GetIsolate": no es un miembro de "v8::Context"
error C2660: 'v8::External::Value': la función no acepta 0 argumentos
```

Son APIs de V8 **eliminadas** en versiones nuevas: no es que falte el compilador — `cl.exe` estaba
instalado. Y lo peor: al fallar, **npm revirtió el install entero** (913 paquetes → 2).

**El orden que funciona:**

```powershell
npm install --ignore-scripts                        # sin compilar nada todavía
node node_modules/electron/install.js               # el postinstall quedó sin ejecutar
npm rebuild better-sqlite3 --runtime=electron --target=37.10.3 --disturl=https://electronjs.org/headers
```

Y **verificar con un `SELECT` de verdad dentro de Electron**, porque compilar no es que funcione
(§7.7: ningún test de este repo abre la base):

```
DB OK -> electron 37.10.3, sqlite 3.49.2
```

Un dato aparte que salió del mismo trabajo: el `install.js` de Electron salió con código **0** tres
veces seguidas sin extraer nada, porque el zip de la caché había desaparecido y el proceso moría
sin error. Cuando `install.js` no hace nada, **verificar que `dist/electron.exe` exista**; el
código de salida no alcanza. Salió bien descargando el zip a mano y extrayéndolo.

**Regla:** `npm install` no compila el módulo nativo para el runtime correcto. En este repo eso es
siempre Electron, nunca el Node del sistema.

### 🔴 La rama del administrador era código muerto (📦862, v0.1.241)

**El síntoma.** El owner entra con `admin@kair.local`, hace login bien, y la app le responde
**"No tienes empresas asignadas. Contacta a administración."** — siendo él mismo administración.
Un mensaje que además no tiene salida: no hay empresa a la que asignarse porque no hay ninguna
registrada.

**Por qué se rompió.** `showHomePage` en `renderer.js` filtraba las empresas así:

```js
if (Array.isArray(overrideCompanies)) {        // SIEMPRE true
  dynamicCompanies = overrideCompanies;
} else if (assignedCompanies && ... && !checkIsAdmin()) {
  dynamicCompanies = assignedCompanies;
} else {                                        // ADMIN — nunca se ejecutaba
  const config = await window.electronAPI.loadConfig();
  dynamicCompanies = Object.keys(config.companyPaths);
}
```

`Array.isArray([])` es **`true`**, y `initializeApp()` se llama en **un solo** lugar
(`renderer.js:3604`) pasando siempre `assignedCompanies`, que es un array. O sea: la primera
rama ganaba **siempre**. Verificado con grep: `initializeApp(` aparece una vez en `renderer.js`
(el otro hit es una función homónima definida dentro de `seguimiento-incapacidades.html`).

Consecuencias, todas la misma causa:

- Un **admin** sin empresas asignadas veía **cero** empresas y el mensaje de un usuario normal.
- El `else` del admin era **inalcanzable**, así que el fallback
  `["Tempoactiva","Temposum","Aseplus","Asel"]` tampoco era código real.
- `checkIsAdmin()` **nunca se consultaba**: la rama que la usaba estaba detrás de código muerto.

El backend sí estaba bien: `validateSession` (`main.js:1021`) reconoce `admin@kair.local` y
devuelve `isAdmin: true`, y `auth-login-v1` lo reenvía. El diagnóstico desde la app dio la pista
equivocida durante un rato porque el mensaje **parecía** de permisos.

**Lo peligroso del arreglo obvio.** Agregar `&& overrideCompanies.length > 0` a la primera rama
**abre una escalada de privilegios**: un usuario **no** admin sin empresas caería en el `else`,
que carga `config.companyPaths` completo, y vería **todas** las empresas. El bug visible se
arregla y se crea uno peor, invisible.

**El arreglo correcto es decidir por rol primero**, no por forma del argumento:

```js
const esAdmin = checkIsAdmin();
if (esAdmin) { /* todas, desde config */ }
else if (Array.isArray(overrideCompanies) && overrideCompanies.length > 0) { /* override */ }
else { /* assignedCompanies */ }
```

Y el mensaje también pasó a decidir por rol: `esAdmin ? 'No hay empresas registradas...' :
'No tienes empresas asignadas. Contacta a administración.'`. Un administrador **nunca** debe ver
la frase que lo remite a sí mismo.

**El test (`main/test-admin-empresas-862.js`, 17 checks) ejecuta `checkIsAdmin()` y el bloque de decisión de
`renderer.js` y lo ejecuta** con roles distintos, en vez de buscar cadenas. Cubre los cinco
combinarios de (admin, asignadas, override) más los dos del mensaje.

La prueba de mutación es lo que le da valor: reintroduciendo el orden del bug **sobre el código
nuevo** (conservando `const esAdmin`, para que el check estructural siga pasando), fallan los
dos checks de comportamiento — `admin sin empresas recibió []` y `admin con override recibió
["Solo"]`. Un detector de cadenas habría pasado ese mutante.

**Regla:** en un filtro de permisos, **el rol se decide antes que la forma del dato**. Y cuando
la primera rama sea `typeof`/`Array.isArray` sobre un valor que el llamador siempre manda, hay
que verificar **quién la ejecuta** antes de escribir código que dependa de la segunda: puede
estar muerta y nadie se entera hasta que alguien queda encerrado sin salida.

## 🔴 "Mapeando Estructura de Documentos" nunca termina — plan de 5 fases (📦863, Fase 0, 2026-10-06)

**El síntoma.** El mapeo tarda **760+ segundos** y termina **siempre en error**. No es que esté
lento: termina mal.

**La causa raíz (dos mitades, ninguna visible hasta que se midieron):**

1. **`map_directory.py` calcula SHA-256 de cada archivo** (`_calculate_checksum`, línea 101) para
   ponerlo en el campo `checksum` de cada archivo. Sobre 1,73 GB de Google Drive eso es **~99,6 %
   del tiempo total**: el recorrido de carpetas en sí es instantáneo. Y el campo **no lo consume
   nadie** (grep: 0 lecturas de `checksum` fuera del propio script).
2. **El stdout tiene techo de 1 MiB.** `execFilePromise` (`main.js:4311`) se llama sin `maxBuffer`,
   así que Node corta la salida en 1 MB. El JSON completo pesa ~2,98 MB → `JSON.parse(stdout)`
   (`main.js:4322`) revienta **después** de las hora y media de escaneo. El esfuerzo se pierde
   entero.

**El contrato que NO se puede romper al optimizar** (es lo que fija `test-mapeo-estructura-863.js`):

- `root` (absoluto), `structure.name`, `structure.path` (absoluto) y `structure.subdirectories`
  como **diccionario** (no array) — 22 lectores y 12 copias de `findDirFlexible` dependen de eso.
- `searchInStructure` (`main.js:1401`) devuelve **la ruta en string** y recorre
  `node.subdirectories`; `formatStructureForLog` (`renderer.js:7546`) tolera nodos sin `files`.
- El pipeline: handler `map-directory` → `execFilePromise(pythonPath, [pythonScriptPath, directoryPath])`
  → `JSON.parse(stdout)`.

**Lo que SÍ se puede sacar (0 consumidores verificado con grep):** `checksum`, `files[]`,
`file_count`, `dir_count`, `errors` y el indentado `indent=2` del `json.dumps`.

**Las 5 fases aprobadas:**

| Fase | Paquete | Qué hace |
|---|---|---|
| 0 | 📦863 | Este test: contrato escrito ANTES de tocar nada (36 checks, con corrida real y fallback sin Python) |
| 1 | 📦864 | `maxBuffer` + `timeout` en el `execFile` — que el stdout no corte a 1 MiB |
| 2 | 📦865 | Velocidad: sin SHA-256, `os.scandir`, un solo pase, `scan_date` real (hoy sale `null`) |
| 3 | 📦866 | Tamaño: sin `files[]` ni indentado (el JSON baja de ~3 MB a mucho menos) |
| 4 | 📦867 | Progreso real: el script avanza por stderr → IPC → la UI. **HECHA**: `_avisar_progreso()` en `map_directory.py`, `child.stderr` en `main.js`, `onMapDirectoryProgress` en `preload.js`, contador real en `config-viewer.html`, y el texto "10-60 segundos" eliminado |
| 5 | 📦868 | Backlog (sigue sin arrancar: el mapeo ya no corta ni miente, no hay tarea viva que espere) |

**Regla para las fases siguientes:** el test de Fase 0 está escrito con invariantes que
**sobreviven** a las fases 1-4. Si una fase lo hace fallar, la fase está rompiendo el contrato,
no el test. Y **agregar** un check nuevo por fase en vez de editar los viejos.

**Regla general:** cuando un proceso largo falla *al final*, buscar primero **dos cosas
independientes**: qué tarda (perfil de tiempo) y qué se pasa de tamaño (peso real de la salida).
Arreglar solo una de las dos deja el mismo error.

---

## 🔴 El consentimiento decía tratar datos que K+AIR no maneja (2026-10-09)

**El síntoma.** No era un bug de código. El modal de consentimiento de `index.html` declaraba que
K+AIR trata *"historias clínicas, audiometrías, electrocardiogramas"*. **K+AIR no maneja ninguno de
esos tres.** Registra seguimientos médicos, consultas y certificados de aptitud médica.

**Por qué esto es más grave que un texto mal redactado.** Esos tres son, literalmente, los datos
sensibles de salud que la Ley 1581 protege con más fuerza. Un consentimiento que declara tratar lo
que no trata no es imprecisión: es una base que se puede impugnar.

**Lo que estaba mal en el mismo párrafo, y no era visible:**

1. La ley distingue **dos** autorizaciones y el texto las mezclaba. Datos personales requieren
   autorización **previa**, expresa e informada; datos sensibles requieren autorización **expresa e
   informada** (art. 6, sin "previa"). El texto decía "previa" para las dos.
2. Faltaba el **art. 25**: la empresa que usa K+AIR es **responsable** y K+AIR es **encargado**. Sin
   esa frase el rol del controlador queda indefinido, y el anexo de encargo se queda sin a quién
   se le responde.

**Regla general.** Cuando el documento legal de un producto se escribe una vez y queda congelado,
la primera pregunta no es si está bien redactado, sino **qué datos maneja realmente el producto**.
Esa respuesta está en el código, no en el documento: se verifica mirando qué se registra, no
releyendo el texto. El consentimiento describe una app, y la app se puede haber movido.

**Documentos que acompañan al cambio** (`sitio/`, fuera de la app): `anexo-encargo.html` y
`autorizacion-trabajadores.html`, ambos enlazados desde la barra de `privacidad.html` y
`terminos.html`, y referenciados entre sí.

**🔴 Abierto.** La clase `.kair-consent__aviso` (`styles.css:8961`) se agregó en este mismo cambio
pero **no se referencia en ningún archivo**: `grep` sobre `sgsst-electron-app/` devuelve un solo
resultado, su propia definición. Parece creada para una caja de aviso en el modal que nunca llegó
al HTML. Queda por decidir si se usa o se quita; no se tocó en el commit para no interpretar una
intención que no está escrita.


> ## 🚦 Arranque — leé esto primero
>
> Este archivo tiene **4 800+ líneas y es 89 % bitácora de bugs**. No lo leas entero: buscá con grep.
>
> | Leé esto | Para qué |
> |---|---|
> | **`../PROMPT.md`** | El prompt operacional. Rol, reglas de proceso, convenciones, trampas activas |
> | **`../Historial.md`** | **Dónde quedó el trabajo y qué falta.** Estado de cierre + cola acordada |
>
> Empezá por esos dos. Recién después volvés a buscar acá el "por qué" de algo puntual.
>
> ⚠️ **Este archivo contiene secciones que quedaron viejas.** Si contradice al código, **manda el
> código** y hay que corregir la sección. Las trampas conocidas están en `PROMPT.md` §9.
>
> 🔴 **Y una advertencia sobre este archivo en particular:** nada de lo que dice acá es una regla
> sin verificar. Hubo reglas "OBLIGATORIAS" que mandaban llamar funciones que **no existen**
> (`KairUI.esc()`, `KairHelpers.formatDate()`), una convención de commits con 270 versiones de atraso,
> y una referencia a un archivo CSS inexistente. **Grepeá antes de aplicar lo que leas acá.**
> La regla completa está en `../PROMPT.md` §5.9.

## Skills Disponibles

Todos los skills se activan con `skill({ name: "<nombre>" })`. El modelo decide cuando cargarlos segun la tarea.

### Skills de UI/UX

| Skill | Cuando usarlo | Activacion |
|-------|--------------|------------|
| **ui-ux-pro-max** | Diseno de interfaces, paletas, tipografia, animaciones, responsive, dark mode | OBLIGATORIO para UI/UX |
| **frontend-design** | Interfaces con alta calidad visual, estetica creativa, evitar look generico AI | Recomendado para UI nueva |

**ui-ux-pro-max** - Motor de busqueda Python (ejecutar antes de implementar UI):
```bash
python .opencode/skills/ui-ux-pro-max/scripts/search.py "<query>" --design-system -p "K+AIR"
python .opencode/skills/ui-ux-pro-max/scripts/search.py "<query>" --domain <domain>
python .opencode/skills/ui-ux-pro-max/scripts/search.py "<query>" --stack html-tailwind
```

**Stacks:** html-tailwind, react, nextjs, vue, svelte, swiftui, react-native, flutter, shadcn, jetpack-compose
**Dominios:** product, style, typography, color, landing, chart, ux, web, prompt

### Skills de Desarrollo (Superpowers)

| Skill | Cuando usarlo | Activacion |
|-------|--------------|------------|
| **feature-dev** | Desarrollar features nuevas (workflow 7 fases) | Al implementar features |
| **code-architect** | Disenar arquitectura antes de implementar | Antes de features grandes |
| **code-explorer** | Entender codigo existente antes de modificarlo | Antes de tocar codigo desconocido |
| **code-reviewer** | Review de bugs, seguridad, calidad (confidence >= 80) | Despues de implementar, antes de commit |
| **code-simplifier** | Simplificar codigo manteniendo funcionalidad | Despues de implementar, antes de commit |
| **silent-failure-hunter** | Cazar errores silenciosos y error handling deficiente | Despues de escribir try-catch o fallbacks |
| **security-review** | Review de seguridad: inyeccion, auth bypass, crypto, RCE, data exposure (confidence >= 8) | Despues de implementar, antes de commit, para codigo con input de usuario |
| **commit-workflow** | Crear commits, push, PRs con mensajes significativos | Al hacer commit o PR |

### Skills de Requisitos y Calidad (Addy Osmani · `.agents/skills/`)

Skills de `addyosmani/agent-skills` seleccionadas por complementar Superpowers sin duplicar. Se activan con `skill({ name: "<nombre>" })`.

| Skill | Cuando usarlo | Activacion |
|-------|--------------|------------|
| **interview-me** 🥇 | Extraer lo que el usuario realmente quiere: una pregunta a la vez hasta ~95% confianza. Mejor que brainstorming para pedidos vagos ("hazme X" sin detalle) | Pedido subespecificado; "interview me", "grill me", "are we sure?" |
| **constraint-driven-development** 🥇 | Formalizar y hacer cumplir las reglas duras del proyecto como contrato escrito (`CONSTRAINTS.md`). Detecta cuando un agente "suaviza" checks (tests saltados, suppressions, thresholds bajados) | Definir/auditar estandares de calidad; cuando se note que se relajan reglas de AGENTS.md |
| **doubt-driven-development** 🥈 | Revision adversarial fresh-context de cada decision no trivial antes de darla por buena: CLAIM → EXTRACT → DOUBT → RECONCILE. Seguro contra bugs de raiz escondida (caso Bootstrap 📦761) | Stakes altos (seguridad, auth, migraciones irreversibles); codigo unfamiliar; output "seguro" pero barato de verificar ahora |
| **deprecation-and-migration** 🥈 | Gestionar retiro/migracion de sistemas viejos, APIs o features. Expand/contract, eliminar codigo zombie | Limpiar modulos legacy del repo; decidir si mantener o sunsetear algo |
| **documentation-and-adrs** 🥉 | Architecture Decision Records: documentar el *porque* de decisiones arquitectonicas y cambios de API | Decisiones de arquitectura; shipping features; cambiar APIs publicas/IPC |

**Nota:** `git-workflow-and-versioning` de este pack NO se instalo a proposito — choca con la convencion `📦n` obligatoria del repo.

**Origen:** [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) (98k★, MIT). Todas Safe / Low Risk. Docs: `.agents/skills/<nombre>/SKILL.md`.

### Skills de Testing Electron (`.agents/skills/`)

| Skill | Cuando usarlo | Activacion |
|-------|--------------|------------|
| **desktop-testing-electron** | Tests E2E con Playwright `_electron.launch()`, unit tests de main/preload (mock de `electron`/`contextBridge`/`ipcRenderer`), stub de dialogos nativos, CI headless con `xvfb-run` | Al escribir o correr tests de la app Electron |
| **electron-playwright-cli** | Automatizar la app Electron en vivo: snapshots, clicks, typing, screenshots, extraccion de datos (CLI `electron-playwright-cli`) | Para interactuar/probar la app en runtime sin armar un test formal |

**Reglas criticas (desktop-testing-electron):**
- SIEMPRE `await electronApp.close()` en el teardown (procesos Electron rompen CI).
- Mockear el modulo `electron` en unit tests (las APIs solo existen dentro del runtime).
- Stub de `showOpenDialog`/`showSaveDialog` en E2E (bloquean el proceso).
- CI headless Linux: `xvfb-run` o `xvfb-maybe`.

**Config electron-playwright-cli:** crear `.playwright/cli.config.json` con `browser.launchOptions.args: ["main.js"]` apuntando al entry point del proceso main.

**Tests existentes del repo** (patron scripts sueltos con `node`, sin framework): `tests/test-*.js`, `main/test-*.js` — se corren con `node <ruta>`. Las skills de arriba son para tests E2E/formales de la app Electron completa.

### Skills de Superpowers (Plugin Global)

Se activan con `skill({ name: "superpowers/<nombre>" })`. El plugin inyecta bootstrap context automaticamente en cada conversacion.

| Skill | Cuando usarlo | Activacion |
|-------|--------------|------------|
| **superpowers/brainstorming** | Refinar ideas antes de codificar, diseno socratico | OBLIGATORIO antes de escribir codigo nuevo |
| **superpowers/writing-plans** | Crear planes de implementacion detallados | Despues de aprobar diseno |
| **superpowers/executing-plans** | Ejecutar planes en batch con checkpoints | Con plan aprobado |
| **superpowers/subagent-driven-development** | Desarrollo rapido con subagentes y review en 2 etapas | Alternativa a executing-plans |
| **superpowers/test-driven-development** | Ciclo RED-GREEN-REFACTOR | OBLIGATORIO durante implementacion |
| **superpowers/systematic-debugging** | Debugging sistematico en 4 fases, root-cause tracing | Al investigar bugs |
| **superpowers/verification-before-completion** | Verificar que algo esta realmente arreglado | Antes de declarar un bug como resuelto |
| **superpowers/requesting-code-review** | Checklist pre-review | Entre tareas del plan |
| **superpowers/receiving-code-review** | Responder a feedback de review | Al recibir comentarios |
| **superpowers/using-git-worktrees** | Branches aislados para desarrollo paralelo | Al iniciar feature branch |
| **superpowers/finishing-a-development-branch** | Verificar tests, decidir merge/PR/keep/discard | Al completar tareas |
| **superpowers/dispatching-parallel-agents** | Workflows concurrentes con subagentes | Para tareas independientes |
| **superpowers/writing-skills** | Crear nuevos skills siguiendo mejores practicas | Al crear skills personalizados |
| **superpowers/using-superpowers** | Introduccion al sistema de skills | Referencia general |

### Workflow Recomendado para Desarrollo

1. **interview-me** - Si el pedido es vago o subespecificado (antes de todo)
2. **constraint-driven-development** - Si no hay CONSTRAINTS.md o se estan relajando reglas
3. **feature-dev** - Workflow completo (7 fases: discovery, exploration, questions, architecture, implementation, review, summary)
4. **doubt-driven-development** - Si stakes altos o decision no trivial (antes de dar por bueno)
5. **code-simplifier** - Despues de implementar codigo
6. **code-reviewer** - Antes de commit
7. **security-review** - Antes de commit, para codigo con input de usuario o superficies de ataque
8. **commit-workflow** - Al hacer commit

**Cuando NO usar Addy en paralelo a Superpowers:** no invocar `using-agent-skills` (meta-router de Addy) junto a `using-superpowers` — dos routers activos pelean por el routing. Elegir uno como primario; en este repo el primario es **Superpowers**.

### Proyecto K+AIR (SG-SST Electron)
- Stack: Electron + vanilla JS + Python 3.11.9
- No usar frameworks frontend (React, Vue, etc.)
- Para UI usar: html-tailwind guidelines del skill ui-ux-pro-max

### Convencion de Commits (OBLIGATORIO)

El usuario usa su propio formato de commits con versionado incremental. El formato vigente es un **híbrido**: el número de paquete delante y conventional commits después.

```
📦<numero| rango>[-fix] # <tipo>(<scope>): <descripcion en espanol, tono casual, sin punto>
```

Ejemplos reales (`git log`): `📦850-851 # feat(bandeja): columna lateral plegable y sin etiqueta de fecha`

> 📌 **Corregido 2026-10-03.** Esta línea decía antes "**NO** usar conventional commits" y definía
> `📦<numero> # <descripcion>`. El equipo migró al formato híbrido y esta sección quedó vieja.
> **Verificá con `git log -15` antes de cada commit**: la convención de este repo cambió varias veces.

- El emoji 📦 es literal (no es un placeholder).
- `<numero>` es secuencial e incremental (último conocido: 579 → siguiente 580 al 2026-07-21).
- La descripción es en español, sin punto final obligatorio, tono directo (ej: "Fix y Update sistema actualizacion e iconos y accesos directos del escritorio").
- Para work-in-progress / doc-only / refactor sin cambio funcional visible, mantener el mismo formato 📦n #.
- Ejemplos reales del repo: `📦396 #`, `📦397 #`, `📦398 #`, `📦399 #`, `📦551+552 #`, `📦579 #` (loop 47b, menú nativo).

**Antes de cada commit, verificar el último `📦<n>` en `git log` para usar el siguiente número correcto.**
- Si la sesión trabaja con Mavis (agente), **ambos pueden usar numeración** — coordinarse con `git log` antes de cada commit para no colisionar. Si ya hay un 📦547 tuyo, yo uso 📦548+ (no 📦547+548).
- Cumplir Resolucion 0312 de 2019 (Colombia)

**Prefijos alternativos (no solo `📦<n>`):** además del formato principal `📦<n>`, se usan prefijos descriptivos para cambios no funcionales:
- `🐛 fix:` — Bug fix puntual (ej: `🐛 fix(bandeja-integrada): 2 errores runtime`)
- `🎨 audit:` — Mejora visual / auditoría de UI (ej: `🎨 audit(objetivo): 3 ajustes`)
- `📧 audit:` — Auditoría de email (ej: `📧 audit(thread-grouping): refactor Gmail`)
- `📚 docs:` — Documentación (ej: `📚 docs: actualizar documentación completa v0.1.120`)
- `🔖 Bump version` — Bump de versión dedicado (1 commit)
- `Revert "<mensaje del commit original>"` — Revertir un commit completo. Usar `git revert <hash>` (NO `git reset --hard`). El historial queda limpio (commit original + commit de revert).
- Después de un revert, si querés reaplicar los cambios: `git revert <hash-revert>` o `git cherry-pick <hash-original>`

### Regla de Comunicación - Explicación Simple

Cuando diagnostiques un error o propongas una corrección, SIEMPRE debes incluir al final de tu respuesta una sección explicativa en lenguaje sencillo (sin jerga técnica) que contenga:

1. **Qué está pasando** - Explicar el problema como si le hablaras a alguien que no programa
2. **Qué hace la propuesta** - Explicar en términos simples qué corrige tu solución
3. **Antes vs Después** - Mostrar visualmente el cambio con un ejemplo claro

Formato recomendado:

```
## Explicación Simple

### El problema
[Explicar qué pasa actualmente en lenguaje cotidiano]

### La solución
[Explicar qué hace la corrección de forma sencilla]

### Antes vs Después
ANTES (con bug): [Descripción simple]
DESPUÉS (corregido): [Descripción simple]
```

NO usar términos como: callback, listener, async, await, variable, función, línea, código, archivo, componente, hook, state, props, render, mount, unmount, **BEM, CSS variable, data-attribute, grid, flexbox, hover, transition, shadow, border-radius, z-index, media query, pseudo-clase, cascada, responsive, overflow, scrollbar, gutter, opacity, transform, animación, breakpoint, padding, margin, gap, font, weight, color, background, border, radius, sombra, opacidad, transición, evento, controlador, manejador, helper, utilidad, módulo, import, export, require, dependency, paquete, librería, framework, patrón, refactor, debug, log, consola, stack, trace, error, excepción, promesa, callback, hilo, thread, mutex, lock, cache, memoria, almacenamiento, base de datos, query, SQL, índice, transacción, commit, rollback, merge, branch, push, pull, request, response, endpoint, API, endpoint, payload, JSON, XML, HTTP, HTTPS, SSL, TLS, header, body, query string, param, GET, POST, PUT, DELETE**, etc.
SI usar términos como: sistema, mensaje, ventana, tema, preferencia, configuración, resultado, lista, tabla, tarjeta, botón, panel, formulario, campo, opción, calendario, fecha, hora, día, mes, año, correo, contacto, evento, reunión, cita, capacitación, inducción, evaluación, archivo, documento, empresa, empleado, persona, etc.

---

## 📦887 / 889 / 890 · El color no tenía tema — y tenía cuatro formas distintas de romperse

Entre los tres paquetes se corrigió el modo oscuro de los submódulos del módulo **Recursos**: el home,
1.1.2 Roles y Responsabilidades, 1.1.3 Asignación de Recursos y 1.1.5 Gestión del COPASST. Los cuatro se
veían en claro con el shell oscuro alrededor, y **ninguno compartía la misma causa inmediata**. El
subtítulo del paquete lo dice, pero conviene separarlas, porque son cuatro comprobaciones distintas y una
sirve para diagnosticar a la otra.

| # | Qué falta | Cómo se reconoce |
|---|---|---|
| 1 | **El CSS no tiene ninguna regla por tema** | Hay colores escritos a mano. Se ve texto claro sobre fondo blanco |
| 2 | **Otro `:root` se lleva los tokens por delante** | Los tokens oscuros **sí** llegan, pero `--kair-card` resuelve a `#ffffff` |
| 3 | **Es un iframe y el `data-theme` no cruza la frontera** | El CSS oscuro está perfecto y no aplica nada. **No hay error en consola** |
| 4 | **Las reglas apuntan al contenedor, no a `<html>`** | `[data-theme="dark"] .algo[data-theme="dark"]` no matchea nunca |

El 1 y el 2 se confundían con frecuencia: en el 887 el síntoma era "tarjetas blancas" y la causa era el
2, porque dos CSS de módulo (`inspeccion.css` e `revision-alta-direccion.css`) abrían un `:root` con la
paleta **clara** y se cargaban **después** de `shared/kair-design-tokens.css`. `:root` y
`[data-theme="dark"]` empatan en (0,1,0) y los dos matchean `<html>`, así que ganaba el último.

### Trampa 1 · `dark-legacy` no es alias de `dark`

El shell manda el tema resuelto por tres vías, y una de ellas trae el **oscuro manual** como
`dark-legacy`:

1. `get-theme-response` → `{theme: <ya resuelto>}` — `renderer.js:2006`
2. `theme-changed` → `{theme: <preferencia>, effectiveTheme: <resuelto>}` — `renderer.js:1756` y `7445`
3. escritura directa en `iframe.contentDocument.documentElement` — `renderer.js:1746` y `7418`

Un código que solo acepta `'dark'` recibe `'dark-legacy'`, lo da por claro y **le quita el atributo**. El
modo manual queda sin pintar mientras el de sistema funciona: **la mitad de las pruebas pasa y parece que
el arreglo funcionó.** Cualquier validación de tema tiene que probar los dos modos por separado.

**Las que NO llegan** son las de `scripts/theme-manager.js`, que espera `{theme, mode}`. Ese archivo existe
en disco y **no está cargado en el shell**. Código que dependa de su forma de mensaje está roto sin que
nada lo indique. Por eso existe `shared/kair-iframe-theme.js`.

### Trampa 2 · Un `:root` dentro de un `<style>` inyectado escribe en TODO el shell

`showRealizarActasInterface()` (📦890) crea un `<style>` con `document.createElement('style')` y lo cuelga
en un `div`. **Un `<style>` aplica a todo el documento sin importar dónde cuelgue, y un `:root` que no está
en el `<head>` sigue siendo el `<html>`.** Ese `:root` traía `--widget-bg-color: #ffffff`, que `styles.css`
usa en **44 lugares**. Como la hoja entra después, ganaba por orden contra `[data-theme="dark"]`: mientras
el formulario estaba abierto, **el shell entero se leía con superficies blancas**, y no solo el formulario.

**Regla:** un `<style>` inyectado por un componente **nunca** declara `:root`. Los tokens van en el
contenedor real, que es `.copasst-actas-container`. Y todo selector de clase de ese `<style>` lleva el
contenedor delante: una regla sin scope en algo inyectado en el shell es una regla global esperando que
otro módulo la pise. En el 890 el primer pase dejó **tres** selectores sueltos (`.acta-form-group textarea`,
`.acta-form-group textarea:focus` y `.acta-btn-remove:hover`) y **el test los encontró**.

### Trampa 3 · El `postMessage` llega DESPUÉS de la escritura directa

El Repositorio de Actas (📦890) se quedaba en claro con el sistema en oscuro, y el CSS estaba bien. La
cadena, en orden:

```js
// renderer.js:1743-1759
iframe.contentDocument.documentElement.setAttribute('data-theme', 'dark');  // 1. correcto
iframe.contentWindow?.postMessage({ type: 'theme-changed',
                                    theme: themeMode, effectiveTheme });     // 2. despues
```

El paso 2 llega **asíncrono**, así que siempre se procesa después. El sincronizador del visor traducía el
mensaje con la forma `{theme, mode}` de `theme-manager.js`: con `theme: 'system'` devolvía `null` y
terminaba en `removeAttribute`, **borrando lo que el paso 1 acababa de poner**. Ganaba siempre el paso que
rompía.

**Regla:** si un iframe recibe el tema por **escritura directa Y por mensaje**, hay que decidir cuál manda y
**quitar el otro**. Conservar el sincronizador viejo "por si acaso" es lo peor: es el bug, y volver a usarlo
lo reintroduce en silencio. Ahora solo queda `shared/kair-iframe-theme.js`.

### Trampa 4 · El sello `?v=` va en los TRES niveles

Documento del iframe, script, y **el `iframe.src` en el padre**. En 1.1.2 el `iframe.src` no tenía ninguno:
el arreglo completo no llegaba a la vista, y sin él Electron sirve del caché. Esto ya costó dos intentos en
esta sesión.

### Trampa 5 · Un arnés que miente es peor que no tener arnés

La primera versión del arnés mutaba `data-theme` con el DOM ya montado y medía con `getComputedStyle`.
Reportaba **16 fallas que no existían**. Sin un ciclo de render entre el cambio y la lectura, el navegador
devuelve el estilo del **estado anterior**.

**La firma del arnés mintiendo** es una que no se puede explicar por el CSS: en un mismo elemento y en el
mismo instante, la **variable de tema leída como oscura y el fondo leído como claro**. Si eso aparece, el
que mide está mal.

**Regla:** el tema viaja en el HTML **desde el parseo**, antes del primer `<link>`:

```html
<script>(function(){var m=/[?&]modo=([a-z-]+)/.exec(location.search);var x=m?m[1]:'dark';
if(x!=='claro')document.documentElement.setAttribute('data-theme',x);})();</script>
```

Y `void documentElement.offsetHeight` no sirve: no fuerza el recálculo de estilo. Lo que funciona es que el
navegador nunca haya visto otro estado.

### Lo que sí se midió, y cómo

Nada de esto se afirma por lectura de CSS. El contraste se **midió** en el navegador, componiendo el fondo
real (subiendo por el árbol juntando capas con alfa) y contra la tarjeta real de cada tema:

| Paquete | `dark` | `dark-legacy` | claro |
|---|---|---|---|
| 890 · Portal + Generador | 42/42 | 42/42 | 23/23 |
| 890 · Repositorio de Actas | 10/10 | — | — |

El contraste del claro se comprueba contra los **valores exactos que producía el archivo original**, leídos
del CSS antes de tocarlo: los 23 coinciden. Es la forma de probar el "no toqué el claro" sin inventar.

WCAG 1.4.3 (4.5:1 para texto normal) encontró tres cosas que **una revisión visual no ve**: los botones de
acento estaban en **2.56:1** y **1.75:1** con texto blanco en oscuro, y "+ Agregar tema" en **3.95:1**. En
oscuro un azul que sube a `#5da2ff` necesita **texto oscuro encima**, no blanco.
---

## 📦891 / 892 · 1.1.1: el atributo que dispara el CSS, y el canal que no existe

Dos fallos con la misma forma: **una pieza del contrato entre capas que nadie verifica**. En los dos, el
código estaba escrito suponiendo algo del otro lado, y el otro lado hacía otra cosa.

| # | Capa que dio por sentado algo falso | Dónde | Qué pasó |
|---|---|---|---|
| 1 | El viewer traducía `{theme, mode}`; `renderer.js` manda `{theme, effectiveTheme}` | `responsable-sg-viewer.js` vs `renderer.js:1755` | `mode` llegaba `undefined`, el fallback devolvía `null` en modo sistema, y el `postMessage` **borraba** el atributo que la escritura directa acababa de poner |
| 2 | El padre rutaba por `__fileViewerBytes`; el preload expone `readFileBytes` | `responsable-sg-logic.js:69` vs `preload.js:285` | La guarda `typeof electronAPI[n] === 'function'` mató el canal **antes** del ruteo: el PDF fallaba siempre y ~40 líneas quedaron muertas |

### Cinco trampas de este turno

**Trampa 1 · Un canal virtual no es una función del preload.** `__fileViewerBytes` es una bandera para
llegar al bloque que lee bytes. Si validás que exista como función **antes** de rutear, lo matás. Y si
dejás una red de seguridad "por si falta algo", tiene que estar **después** de la guarda: comprobá que sea
**alcanzable**, no que el código exista. El test 861 llevaba tiempo comprobando la red sin notar la guarda.

**Trampa 2 · `dark-legacy` no es alias de `dark`, y `postMessage` es asíncrono.** Cuando el shell escribe
directamente en `contentDocument` **y además** manda un mensaje, gana el mensaje. Quitar una de las dos
rutas.

**Trampa 3 · Un panel que no limpia el estado anterior miente sobre el documento actual.**
`_showLoading()` solo encendía el overlay. El fallo de una carga pasada quedaba pintado debajo. Con un
`.docx` en pantalla y un error de PDF encima, no había forma de saber cuál fallaba. Limpiá **antes** de
pedir, y rescatá el `emptyState`: vive **dentro** del contenedor, así que al vaciarlo se pierde para siempre.

**Trampa 4 · Leer `utf8` y escribir `latin1` destruye el archivo sin que se note.** Cada `═══`, `—` y `·`
pasa a `P` o `?`. **Un CSS sigue funcionando con los comentarios convertidos en basura**, porque el
navegador los ignora: nada falla en pantalla. Lo detectó un test al leer 0 tokens. **Todo script que
escriba un archivo del repo tiene que abortar si el resultado contiene `U+FFFD`.**

**Trampa 5 · Un check que compara posiciones de dos textos distintos da un fallo falso.** Para verificar
que el `<script>` de tema va antes del primer `<link>`, hay que sanear los comentarios **antes de sacar
los dos índices, y sobre el mismo texto**: el comentario del `<head>` documenta por qué algo va primero, y
es más largo que el gap que se quiere medir. También: un check que cuenta usos con regex cuenta la
definición de la función como un uso más, y una mutación que no encuentra su ancla es un **mutante
vacío**, que es un fallo del test, no un detalle.

### El patrón que sí funciona

Un test de tema que **lee los tokens del CSS y calcula luminancia**, en vez de comparar contra una tabla
escrita a mano. Si alguien cambia `--kair-primary`, el ratio se recalcula y el test falla porque el color
sobre él ya no alcanza — no porque alguien se acuerde de actualizar la tabla.
## 📦893 · La pantalla de selección de empresa: una clase de página no se monta en un overlay

Después de 891 y 892, el owner pidió rediseñar la pantalla con la que arranca la app. Vanta se
conserva, las tarjetas llevan borde redondeado de 20 px y el texto va sobre un panel de vidrio. Lo
que se vej en pantalla no es lo queapproved, y ahí están las cinco lecciones.

**Trampa 1 · `.kair-premium` es el ENVOLTORIO DE PÁGINA, no una clase de contenedor.**
`shared/kair-premium.css:22` la define con `background:var(--kair-canvas,#FBFCFB)`,
`height:100%`, `width:100%` y `overflow-y:auto`; la línea 265 le da su oscuro,
`background:var(--content-area-bg,#2d3748)`. Montarla sobre el overlay tapaba la animación de
Vanta con un bloque opaco. Compra dos cosas (la fuente del sistema y el color de texto) y arrastra
tres que en un overlay sobran. **Un overlay se declara autosuficiente**: no alquila nada de la
página. Por eso el bloque del 893 cuelga de `.kair-company-select` a secas y re-declara la fuente,
el `box-sizing` y las bases de `.kair-mod`, que viven todas bajo `.kair-premium`.

**Trampa 2 · Cancelar una cascada con `background:transparent` defiende el síntoma, no la causa.**
La regla del overlay ganaba por especificidad y el bloque opaco desaparecía. El CSS quedaba
**correcto**, y ningún test lo cantaba —ni lo cantaría con la causa presente, porque la causa no
afectaba el resultado del check. Ese es el peor tipo de defensa: una que hace que todo parezca
bien mientras el error de fondo sigue ahí. Cuando el síntoma se solve con una regla que compite,
preguntate cuál es el error de diseño que la regla está tapando.

**Trampa 3 · Un estilo en línea puede ser COMPORTAMIENTO, no decoración.**
La pantalla vieja llevaba `uiContainer.style.alignItems = 'center'`. Al pasarla a clases, los doce
estilos en línea se fueron, y con ellos el centrado. Un contenedor sin `align-items` sigue siendo
un contenedor **válido**: llaves cuadradas, sin color prohibido, sin error de sintaxis, y el test
en verde. **Ningún check de estructura lo ve; solo se nota mirando la pantalla.** Cuando saques
estilos en línea, leé cada uno preguntándote qué se pierde si desaparece.

**Trampa 4 · Un check que fija el `?v=` literal se rompe en el próximo bumpeo.**
`test-panel-tema-885.js` exigía que el sello de `kair-premium.css` contuviera `panel885`. Cuando el
893 lo bumpeó, el test falló **sin que hubiera ningún error de verdad**, y su mutación se volvió
vacía porque el `replace()` ya no encontraba su ancla. Lo que ese check quiere asegurar es que
Electron no sirva el CSS anterior desde su caché, y eso lo garantiza la **fecha** del sello, no su
texto. **Anclá a la fecha mínima, nunca al literal del paquete.**

**Trampa 5 · Cuando el CSS cambia de forma, las mutaciones se vuelven no-op en silencio.**
Al rehacer el bloque del 893, seis mutaciones seguían apuntando a selectores que ya no existían.
No fallaron: el arnés las reportó como `MUTANTE VACIO`, que es exactamente lo que un mutante
vacío esconde. Después de cada rediseño, **re-anclá las mutaciones y exigí `mutaciones vacias: 0`**.
Un mutante que no muerde es peor que no tener mutación, porque el arnés dice «todo bien» mientras no
cubre nada.

### El patrón que sí funciona

Un check que **lee el atributo y el contexto donde vive**, no el atributo suelto. El test del 893
exige que `renderer.js` cree el contenedor **sin** la clase de página y que ninguna regla del
bloque cuelgue de ella. Con eso, el error de fondo no puede volver ni aunque alguien lo intente
de nuevo. Y para el contraste: componer los `rgba` sobre el fondo real **antes** de medir, en vez
de escribir el ratio a mano en un comentario.

## 📦894 · Un submódulo montado en línea nunca recibe el tema

El owner reportó dos cosas en un mismo mensaje: el submódulo 1.2.1 Programa de Capacitación Anual no
aplicaba bien los temas Sistema y Oscuro, y en el mismo mensaje aparecíA un `console.warn` de "Cambio de
módulo bloqueado". Su frase fue "no sé qué decisión tomar no quiero dañar nada de lo que ya funciona".
Ni una decisión ni un código sin antes: primero el diagnóstico, luego el owner decidió, luego un test por
cada arreglo.

**Trampa 1 · El tema solo llega a `<html>` y a los iframes.** Ese es el contrato del shell, y es
correcto. Lo que no estaba contemplado es el tercer caso: un submódulo cuyo contenido se inyecta **en
línea** con `fetch` + `innerHTML`. Ahí no hay `contentDocument` al que escribirle y el contenedor nunca
recibe el atributo. Una vista en línea tiene que **espejar** el atributo desde `document.documentElement`,
o su CSS de tema es código muerto. Antes de asumir que un `[data-theme]` no calza, **contar las escrituras**:
en capacitaciones había 0 `setAttribute` y 1 solo `getAttribute`.

**Trampa 2 · Un `--kair-*` global SÍ hereda: por eso el defecto se ve a medias.** Las tarjetas del
submódulo salían oscuras porque leen los tokens globales de `:root`, que el shell sí actualiza. Solo se
rompían el fondo, el texto propio y los gráficos. El resultado es una pantalla "a medio tema" que hace
pensar que el CSS está mal escrito, cuando el problema es que **nunca se ejecutó**.

**Trampa 3 · Las "reglas muertas" suelen ser código correcto que no calza.** Las 47 reglas
`[data-theme="dark"]` de `capacitaciones-view.css` estaban registradas como deuda desde antes. No eran
basura: eran el tema entero del módulo, escrito bien yJamás ejecutado. Antes de borrar código muerto,
preguntarse **qué lo haríA vivo** — porque casi siempre la respuesta es "un atributo que nadie escribe".

**Trampa 4 · Recrear un gráfico para cambiarle el tema le borra los datos.** Los colores van horneados
en el momento de crearlo, así que un cambio de tema obliga a recrearlo. Pero `initializeCharts()` deja las
series en cero: sin el `updateCharts()` que va justo después, cambiar de tema deja los tres gráficos vacíos.
Se arregla la legibilidad y se rompe el dato. Hay check dedicado al **orden** de esas dos llamadas, y una
mutación que invierte ese orden.

**Trampa 5 · Un espejo mal hecho es un bucle silencioso.** Si `_syncTheme()` leyera el atributo del
propio contenedor en vez de `documentElement`, se realimentaría: primero null, luego null para siempre, y
el defecto original volvería con código nuevo. El test exige que lea de `documentElement` **y** que no lea de
`this.container` en el mismo método.

**Trampa 6 · Registrar el estado es parte de tomar la vista.** `showSettingsPage()` monta un iframe sobre
`contentArea` y no anotaba nada: `currentModule` seguía diciendo "Recursos" y `currentSubmodule` decía
"1.2.1". El candado de `showModuleContent` veía ese valor truthy y se descartaba. El `console.warn` que lo
delataba era **cosmético**: lo que pasaba es que el clic siguiente en el menú no hacíA nada, sin error y sin
aviso. **Cuando una superficie reemplaza a la anterior, el estado anterior tiene que soltarse**, y antes de
borrar el DOM, no después.

**Trampa 7 · Arreglar el síntoma del estado destapa otro defecto.** Al quitar el bloqueo, el bloque de
refresco de tema (que usa `currentModule` para recargar "el módulo visible") empezó a expulsar al usuario de
Configuración hacia Recursos en cuanto tocara el selector de tema. Por eso `currentModule = null` va
**explícitamente** en la misma línea lógica, y por eso el test exige que estén juntos.

**Trampa 8 · Un candado que se habilita no se quita.** El candado de `showModuleContent` segue ahí:

**Trampa 9 · `dark-legacy` no es "el mismo oscuro con otro nombre": es otra paleta.** El prefijo
`[data-theme^="dark"]` hace que las reglas apliquen a las dos, **pero el bloque que las declara solo trae los
valores de `dark`**. Resultado: una pantalla azul dentro de un shell gris, que es justo lo que el owner
detectó mandando una captura del home de Recursos. **Habilitar un tema no es heredar su paleta.** Un
bloque `[data-theme="dark-legacy"]` al final, con la misma especificidad, gana por orden. Y los valores se
leen del shell (`kair-design-tokens.css`), no de una tabla escrita a mano, para que si la paleta del shell
cambia el test avise.

**El detalle fino:** el prefijo es lo que hace que las 47 reglas apliquen a las dos, así que el problema
no es el selector sino **los valores del bloque**. Un `^=` bien puesto sobre un bloque que solo declara una
paleta deja la mitad de la app teñida. Antes de dar por bueno un "ahora sí sigue el tema", mirá **los
dos temas**, no solo el que fallaba.

evita que una recarga espuria pierda el estado del submódulo. Hay check de que no desapareció, y otro de que
siga avisando cuando bloquea.

### El patron que sí funciona

Reusar la teardown que el proyecto ya tiene en vez de inventar una nueva: `_salirDeSubmodulo()` (del 843) es
la misma que usan el menú y el botón Volver, y te da de regalo el `try/finally` que impide que un
`destroy()` con error tranque la navegación. Para el contraste, leer los tokens del CSS y medir, no escribir
el ratio a mano. Y para el estado, un check que compruebe el **orden**: la teardown tiene que ir antes de que
se borre `contentArea`, no da igual.

## 📦895 · El archivo que parece eldueño del módulo puede no serlo

El Plan de Trabajo tiene dos implementaciones en el disco. `plan-viewer.js` (1 604 líneas) se lee primero
y parece el módulo: tiene `renderTree()`, `selectActivity()`, gestión de períodos y guardado a Excel.
Es **código muerto**. Espera `#treeContainer` y `#ganttRows`, que **no existen en ninguna parte del
repo**. La pantalla real la pinta el script inline de `plan-view.html`, un documento autocontenido con su
propio `ARBOL`, su `findAct()` y su `selectAct()`.

Lo peligroso no es que esté roto: es que **está bien escrito y ejecuta sin errores**. Sus funciones
empiezan con `var container = document.getElementById('treeContainer'); if (!container) return;`, así que
salen en la primera línea y no dejan ni un aviso en la consola.

**Trampa 10 · Antes de parchear un archivo de un módulo, confirmá que su DOM existe.** El mótodo es
una sola pregunta al grep: `grep -r 'id="treeContainer"'`. Si el ID que el JS busca no aparece en ningún
HTML del repo, el archivo está muerto. **No verifiques que el código exista: verifica que sea
alcanzable.** Es el mismo error de fondo del `__fileViewerBytes` del 892.

**Trampa 11 · Un techo se cumple por construcción, no con un clamp.** El owner pidió que el contenido no
subiera por encima de una línea. Un clamp sería un número que alguien puede aflojar; lo que de verdad
lo garantiza es la **ausencia del código que lo movería**. `scrollIntoView()` recorre TODOS los
ancestros scrolleables, incluido el documento, así que usarlo habría movido la página y escondido el
encabezado. La solución fue escribir únicamente `sc.scrollTop` del contenedor. El test cuenta las
escrituras de `scrollTop` de todo el archivo y exige que sean una.

**Trampa 12 · Un check que mira el texto se puede equivocar en las DOS direcciones.** El de "no uses
`scrollIntoView`" falló porque el propio **comentario** del código decía por qué no se usaba. El
sintoma es el mismo de la trampa 25 del 885 pero al revés: un comentario puede **hacer fallar** un check
en vez de satisfacerlo. Sanear comentarios antes de verificar, siempre.

**Trampa 13 · El orden importa cuando algo se reconstruye.** `selectAct` llama a `renderGantt()`, que
vacia el contenedor y manda el `scrollTop` a 0. Por eso el auto-scroll va **después**: al revés mide una
tabla vieja y el elemento que midió ya no existe. Hay check del orden y mutación que lo invierte.

**Trampa 14 · Si algo se construye condicionalmente, su ausencia es un caso normal, no un error.** Las
filas solo se crean de las carpetas abiertas, así que la actividad seleccionada puede no estar en el DOM.
Un `scrollIntoView` ingenuo no haría nada **y no avisaría**: el síntoma sería "a veces funciona".

### El patron que sí funciona

Un test con dos mitades: **mirar el código** para la forma, y **ejecutar la función real** extraía del
archivo con `vm` contra un DOM simulado para la aritmética. Así se comprueba que al bajar se llega
hasta `scrollHeight - clientHeight` y no a un número inventado. Y cuando el navegador se satura (el arnés
con iframe del 895 dió tres timeouts), eso es una respuesta válida: se cambia de método y se dice qué
queda sin verificar.

---

## Bug histórico: cierre de clase faltante

El primer script Python de Gestión de Amenazas (📦734) perdió el cierre de clase `}` porque `post_block = original_lines[740:]` saltaba la línea 740 (cierre). Síntoma: `SyntaxError: Unexpected token '.'` en `window.X = X;` (línea final). Fix: incluir el cierre como `class_closure = original_lines[739]` antes del `post_block`. Lección: SIEMPRE identificar la línea de cierre de clase explícitamente.

## Bug histórico: llamadas inválidas en `updateWidgetsUI`

El primer script Python de Gestión de Amenazas (📦734) eliminó `renderArchivosChart`/`renderTiposChart` como "código muerto" pero `updateWidgetsUI` los invocaba desde `refreshStats`. Síntoma: `TypeError: this.renderArchivosChart is not a function` + skeleton infinito. Fix: antes de eliminar cualquier método, hacer `grep -c "nombreMetodo"` para confirmar 0 referencias activas. Lección: aplicar el grep SIEMPRE como paso previo a la eliminación en scripts futuros.

## Bug histórico: scroll interno faltante (📦735)

El primer rediseño de Gestión de Amenazas (📦734) tenía `layout.style.height = '100%'` SIN la cadena flex. Sin `display: flex; flex-direction: column; min-height: 0`, el contenido se desbordaba sin scroll. Fix: usar `cssText` con todos los estilos de flex chain. Patrón ahora documentado arriba.

## Bug histórico pre-existente: clase CSS copiada

4 módulos usaban clase `.gestion-integral-home` (copia literal del CSS de Gestión Integral): Verificación (📦736), Mejoramiento (📦737), Gestión Amenazas (📦734), Gestión Integral (📦731). Renombrados a sus clases correctas (`.<módulo>-home`) en cada rediseño.
## Gotchas CSS del submódulo Investigación Accidentes (lección 2026-06-27)
Patrones que aprendí corrigiendo problemas visuales. Aplicar a cualquier vista similar:
> Los puntos 2 a 6 de esta lista eran reglas generales, no relato: viven ahora en `AGENTS.md § Reglas CSS generales`.

1. **`.inv-layout` está roto**: muchas reglas están scoped a `.inv-layout` (ej. `.inv-layout .hidden { display:none !important }`) pero el body NUNCA tiene esa clase → la regla no aplica. Solución: usar selectores globales o aplicar `class="inv-layout"` al body. En este módulo se unificó la regla `.hidden` a global.

2. **`.emo-scope #emo-root` no coincide NUNCA** (submódulo Evaluaciones Médicas, sep 2026): `render()` le pone la clase `emo-scope` a la PROPIA caja raíz (`id="emo-root"`), así que un selector `.emo-scope #emo-root` exige un ancestro con esa clase que no existe → la regla queda muerta y el `display:flex` nunca aplica. La prueba de humo `CSS: TODOS los selectores están bajo .emo-scope` exige que cada selector EMPIECE con `.emo-scope`, así que la forma correcta es `.emo-scope#emo-root` (misma especificidad, mismo nodo, cumple la prueba). Síntoma: el arreglo "funciona" en un lab donde el `<body>` tiene clase `emo-scope` (el body actúa de ancestro) pero NO en la app real. Lección: validar los labs SIN clases auxiliares que la app real no tiene, y medir con `getComputedStyle` en la cadena real de contenedores (`.submodule-content` → `#emo-root` → `.emo-kair-main`) en vez de confiar en capturas.

3. **Los 5 Porqués deben ser EXACTAMENTE 5 niveles — el modelo chiquito NO obedece el prompt** (sep 2026): Qwen3.5-0.8B llegó a generar 36 niveles a pesar de que el SYSTEM_PROMPT dice "EXACTAMENTE 5" y "Detente" (log `Portear/src/llm_server.log`, 14:59: `Post-procesamiento aplicado a 36 niveles`). El prompt NO es defensa suficiente; el tope vive en el código y hay que mantener TODAS las capas: (a) `llm_server.py` → `stop: ["6. ¿Por qué", ...]` en las options de analyze y regenerate; (b) `_strip_post_level5_content` corta el texto en el próximo encabezado `\d+. ¿Por qué` y toma el **máximo** `end` entre los patrones de categoría (si no, "Medio Ambiente", que va ANTES que "Material" en cada nivel, sobrescribe el fin de corte y se come la línea Material del nivel 5); (c) `parse_5_whys` / `parse_5_whys_alternative` descartan todo nivel fuera de 1-5;    (d) el render read-only de `investigacion-accidentes-main.js` filtra `n <= 5` + `.slice(0, 5)` (la variante editable ya acotaba `[1..5]`). Si quitas cualquiera de las 4, el bug vuelve. Regresiones: `tests/investigacion-accidentes/test-hf-llm-canales.js` (sección G) y `test-premium.js` (sección F). Ojo: `python-embed/` NO está en git, así que los tests del repo son solo de estructura — la verificación funcional del parser se corre aparte con `Portear\python-embed\python.exe`.

4. **La cuantización Q4_K_M destruye un fine-tune LoRA sobre un modelo de 0.8B** (sep 2026): el modelo entrenado con Unsloth (`Reivaj640/qwen3.5-0.8b-ia-v2` + `dataset_v4_final.jsonl` — respuestas progresivas, preguntas sustituidas con causas reales, sin razonamiento previo) funcionaba PERFECTO en Unsloth (fp16/bf16) y salía DEGENERADO en Ollama con el GGUF Q4_K_M: copiaba la plantilla literal ("¿Por qué [causa principal del nivel 1]?") y repetía las mismas 5 causas en los 5 niveles — con el prompt del entrenamiento EXACTO, con parámetros del entrenamiento (`temp 0.1, top_p 0.8, top_k 20, min_p 0, rep_pen 1.15, presence 0`), con el system prompt byte-exacto, con `TEMPLATE {{ .Prompt }}` o con la plantilla nativa, con modelo limpio sin params, e incluso con una FILA VERBATIM del dataset (y además inventaba contenido ajeno, ej. "desenergizar" en un caso de lavado de cuchillos). Con razonamiento activo el Q4_K_M entraba en bucle "Wait..." infinito en inglés sin escribir jamás la respuesta (124k chars). **La versión BF16/F16 (1.6 GB, tag `hf-qwen3.5-0.8b.f16-qwen3.5-0.8b-ia-v3.1` o Q8_0) resuelve todo**: el análisis sale encadenado (intento 1 → 66 → feedback → intento 2 → score 90, 0 repeticiones, ~26s). Regla: para modelos fine-tuneados pequeños exportar SIEMPRE GGUF en `f16`/`q8_0` (`model.save_pretrained_gguf("model_out", tokenizer, quantization_method="f16")`), nunca Q4_K_M. Test de regresión: si la salida repite la misma causa en 2+ niveles consecutivos, sospechar primero del GGUF, no del prompt.

5. **Cadena anti-repetición en `llm_server.py`** (misma época): el validador (`_validate_backward_chain`) detecta celdas que repiten textualmente nivel anterior (`_norm_cmp`, `repetition_cells`, gate 6+ → `valid=False`); si está estancado, `analyze_via_ollama` NO usa feedback retry (a 0.1 de temp el modelo lo ignora — probado: intento 2 salió con 19 repetidas tras feedback) sino **cadena iterativa** (`_analyze_iterative_chain`: multi-turn, el servidor sustituye la causa real en cada pregunta, anti-copia `_is_stagnant_vs` reintenta con temp 0.35, y el dedupe pasa a N/A cualquier categoría que repita el nivel anterior).    Regla de comparación: cuando hay estancamiento, **gana el candidato con MENOS `repetition_cells` aunque su score sea menor** (70 pts/20 repetidas single-shot vs 68 pts/10 repetidas iterativa → gana la iterativa; el overlap léxico premiaba lo idéntico). `_build_pregunta` extrae la pregunta real del modelo y, si copió el placeholder literal ("causa principal del nivel N"), la sintetiza con la causa real del nivel anterior. Regresiones en `test-hf-llm-canales.js` secciones H/I/J (142 checks).

6. **Prompts del 5 Porqués = byte-exactos al dataset de entrenamiento (`dataset_v5_final.jsonl`)**: (a) `INSTRUCCIONES_PROMPT` en `llm_server.py` es la plantilla v5 VERBATIM — metodología VERTICAL "ANÁLISIS VERTICAL POR CATEGORÍA" (cadena causal INDEPENDIENTE por columna M: cada celda explica la causa de la MISMA M del nivel anterior) con las reglas HERENCIA DE N/A, DETENCIÓN POR CAUSA RAÍZ y CERO CRUCES — NO re-envolver párrafos, NO agregar salto inicial invisible (un `\n` al abrir el `"""` ya es divergencia), NO quitar líneas en blanco. (b) Las secciones del accidente van en TEXTO PLANO (el v5 eliminó los asteriscos que tenía el v4): `build_user_prompt` arma `\n\nDescripción del accidente:\n…\n\nContexto Adicional:\n…\n\nAnálisis de 5 Porqués:`. (c) El parser acepta los encabezados encadenados del v5 (`2. ¿Por qué ocurrieron las causas del Nivel 1?`) y `_build_pregunta` los extrae para la UI; la función `_uniform_preguntas` (forzaba el header constante "¿Por qué ocurrió el accidente?" en los 5 niveles) **existió 1 día y se eliminó** — chocaba con el formato del dataset v5. (d) `config.json` → `llmSystemPrompt` se sincroniza manual con la constante, y el botón "Restaurar por Defecto" de Configuración › IA lleva el MISMO texto — si uno cambia, cambiar los tres. **Aviso de calidad visible**: el servidor devolvía `validation_warning`/score y el frontend lo ignoraba; ahora `investigacion-accidentes-main.js` pinta un banner ámbar `.inv-quality-warn` si `validation_warning` o `score < 70` (`view.css`, con dark en `[data-theme^="dark"]`; cache-bust `INV-20260925-calidad-banner`).

7. **Splash de bienvenida con confetti estilo Stripe** (v0.1.214, 📦815): el check verde Bootstrap hardcoded (`#28a745`) del `loading-success-icon` se reemplazó por SVG con gradiente (`<defs><linearGradient id="kairSuccessGrad">` verde→azul), halo pulsante (`<circle r="52">` con `success-halo` 2s ease-out infinite), check con stroke gradiente (4.5px round caps) y 6 cuadrados confetti (`rect 6×6`) rotando ±180° mientras vuelan ±42px en 3 colores premium v2 (`--kair-blue`, `--kair-green`, `--kair-amber`). ViewBox 52→120 para que respire. Tokens nuevos: `--kair-blue`, `--kair-green`, `--kair-amber` (reutilizados, antes no existían). **Aplicado a AMBOS** overlays (`#kair-loading-success.active` activo + `.kair-transition-success` legado CSS huérfano) por consistencia si el componente se reactiva. Si el user pide cambiar colores, **NO** hardcodear — exponer como tokens `--kair-X` en `:root` y consumirlos desde el `stroke`/`fill` del SVG y desde los keyframes CSS. Cache-bust `styles.css?v=20260926-confetti-success`. Patrón completo en `design_system.md §15`.

8. **URLs relativas en HTML inyectado vía `fetch + innerHTML` se resuelven desde el documento PADRE, no desde el archivo fetched** (v0.1.215, 📦816 — bug en refactor home de Capacitaciones): contraste directo con el patrón de Presupuesto que se carga en **iframe** (donde las URLs se resuelven desde el iframe). Cuando un componente hace `const html = await fetch('./modules/.../foo.html'); container.innerHTML = html`, todos los `<link>`, `<img>`, `<a href>` dentro del HTML inyectado resuelven sus paths relativas desde el BASE URI del documento padre (`index.html`), no desde el archivo fetched. **Síntoma**: la página sale sin estilos (los `<link>` no encuentran el CSS). **Fix**: usar paths relativas a `index.html` (`./shared/...`, `./modules/...`) y agregar `<link>` explícito al CSS del módulo (no se hereda del archivo fetched). Patrón de E2E sin display: `tests/cap-home-e2e.js` con jsdom lee los archivos del disco y los inyecta como `<style>` en un wrapper HTML, valida 18/18 DOM + 15/15 CSS + 9/9 tokens + 11/11 estilos + callbacks. Útil cuando no se puede ejecutar Electron con GUI.

---

## 📦898 · La cadena de alturas: un eslabón faltante hace desaparecer la barra de scroll

**Lo que pidió el owner.** Que la barra vertical del costado derecho de la ventana empiece al mismo
alto que la tarjeta "Actividad ID", que está a la derecha. Ese scroll era **el documento entero**, que
no tenía `overflow` declarado, así que su barra arrancaba en el borde superior del visor, muy por
encima del contenido.

**El patrón que lo resuelve** es el de app shell: cabecera y pestañas fijas, y un contenedor interno
que lleva el scroll.

```css
html{height:100%}
body{height:100%;overflow:hidden}
.kair-page{height:100%;min-height:0;display:flex;flex-direction:column}
.kair-topbar{flex:0 0 auto}
.kair-tabs{flex:0 0 auto}
.kair-plan-scroll{flex:1 1 auto;min-height:0;overflow:auto}
```

**EL ERROR, Y POR QUÉ EL SCROLL DESAPARECIÓ.**

La primera vez se puso `height:100%` en `html` y **no en `body`**. Con `body` de altura automática, el
`height:100%` de `.kair-page` no tiene base definitiva: el porcentaje cae a `auto`, la columna flex no
se acota, `.kair-plan-scroll` crece hasta la altura completa del contenido y por eso **nunca tiene
desbordamiento que scrollear**. Mientras tanto `body` ya tenía `overflow:hidden`, así que el recorte no
dejaba ver nada. Resultado: **la barra desaparece**. El owner lo reportó como *"quitaste por completo el
auto scroll"*. No era el auto-scroll: era la barra del documento.

**La regla.** Una cadena de alturas porcentuales no acota nada si le falta un eslabón. Si el padre
directo no tiene altura definida, el `height:100%` del hijo no vale nada. Acá la cadena eran cuatro:
`html` → `body` → `.kair-page` → `.kair-plan-scroll`, y faltaba `body`.

**El síntoma que delata el error, y el orden para diagnosticarlo.** Un contenedor con `overflow:auto`
que no muestra barra **no está roto: no tiene nada que scrollear**. Antes de culpar al `overflow`,
medí `scrollHeight` contra `clientHeight`. En un diseño de app shell, el primer sospechoso de un
scroll "que no existe" es que el contenedor **creció en vez de encogerse**, y casi siempre la causa es
un eslabón faltante en la cadena de alturas.

**El otro error del mismo turno: no preguntar cuál barra era.** El owner pidió cambiar "la barra del
autoscroll" y se hicieron dos intentos antes de entenderlo. El primero movió la barra vertical del
Gantt. El segundo desactivó el scroll del documento. Los dos estaban equivocados, y el segundo además
rompió lo que funcionaba. Cuando por fin se preguntó, con las tres barras de la captura nombradas por
posición, la respuesta fue la que menos se sospechaba: **la del costado derecho de la ventana**.

La lección no es "preguntá más". Es que **"la barra de scroll" es ambigua en cuanto hay más de un
contenedor scrolleable en pantalla**. Nombrarlas por posición —"la vertical del costado derecho de
toda la ventana", "la horizontal al pie de la tabla"— desambigua en un mensaje, y listar las
candidatas con lo que se ve de cada una evita dos ciclos de trabajo perdidos.

**Lo que sí quedó verificado.** En navegador real: la barra aparece en el borde derecho con la punta
superior justo debajo de las pestañas, y el pulgar ocupa menos de la mitad del carril, o sea que hay
contenido real para scrollear. Estructuralmente, los 92 pares de `div` quedan balanceados y el CSS con
las llaves en cero. Y el auto-scroll del 895 intacto: `scrollActIntoView()`, `SCROLL_MARGIN = 24` y
`.kair-gantt__scroll{max-height:560px}` sin tocar.

**Lo que no se pudo verificar.** La pestaña Cronograma dentro del contenedor nuevo: el navegador
embebido se colgó dos veces con timeout de 275 s, el mismo síntoma del 891 y del 895. Queda pendiente
la confirmación del owner en la app instalada.

**Pendiente de una decisión.** Quedan ~20 px entre el inicio de la barra y la tarjeta, por el
`margin-top:20px` que ya traían los bloques de contenido. Quitarlo alinea exacto pero cierra el
aire entre las pestañas y las tarjetas.

---

## 📦899 · 3.2.3: la tabla no aprovechaba la ventana maximizada

**Lo que pidió el owner.** Con la ventana maximizada, la tabla de "Registro y Análisis Estadístico"
seguía mostrando las mismas 15 filas: *"no aprovecha el modo maximizado, solo sigue mostrando las
mismas 15"*. En la captura se veía exactamente eso — 85 registros, "Mostrando 1–15 de 85", 6 páginas
y media pantalla en blanco debajo de la última fila.

**La causa** no era de estilos: el tamaño de página era **un número fijo en el estado de la tabla**
(`pageSize: 15` en `tState`) y nada lo volvía a mirar cuando cambiaba el tamaño de la ventana. El
resto del módulo (columnas, filtros, scroll horizontal) sí era fluido, por eso el defecto se veía
solo en la cantidad de filas.

**La decisión de detección** la tomó el owner, y es doble: hay maximizada si el ancho es **≥ 1360 px**
(el mismo umbral de "maximizada" que usan las media query del 3.3.1/3.3.2/3.3.3) **o** si el sistema
reporta la ventana maximizada (`window.electronAPI.isMaximized()`). Lo segundo hace falta porque en
un portátil de 1280 o 1366 maximizado el ancho no llega a 1360 y, con solo el umbral, seguiría en 15.
`isMaximized()` es una consulta con respuesta diferida, así que se dispara con un respiro de 150 ms
después del redimensionamiento (el ancho se aplica en el acto, el estado de la ventana después).

**El candado que hizo falta, y por qué.** El script del módulo **se re-ejecuta cada vez que se abre
la pantalla** (`renderer.js` agrega un `<script>` nuevo con el mismo `?v=`), y cada ejecución trae su
propio estado con su tamaño de página y su página activa. Como la escucha de redimensionamiento se
pegaba a `window` sin dar de baja la anterior, a la segunda apertura ya había dos: la vieja repintaba
la tabla con su estado obsoleto y pisaba el pintado nuevo. Se registró **una sola escucha por
módulo** (dar de baja la anterior al iniciar) y un identificador de sesión
(`window.__kairS323Sesion`) que retarda la respuesta del IPC: si la consulta vuelve después de
reabrir, la carga vieja no pinta. Sin ese candado el test lo muestra: el pie viejo
("Mostrando 16–30") aparece sobre la tabla nueva.

**Regla de diseño de este fix: nada de capas solapadas.** El primer intento puso el candado de sesión
en tres lugares a la vez. La mutación "quitar el candado de `aplicarPageSize`" quedó **verde**, o sea
que un check no mordía: los candados se cubrían mutuamente y quitar uno no se notaba. Se aplanó a dos
capas con responsabilidades distintas — **dedupe al registrar** (escucha vieja) y **candado al
responder el IPC** (promesa vieja) — y los dos quedan mordidos por un mutante.

**Al achicar la ventana la página se recorta**, no se queda sin filas: si estabas en la página 6 con
15 por página y pasás a 50, la página 6 no existe (77 registros → 2 páginas), así que va a la última
posible. Sin eso, la tabla queda vacía y el pie escribe "Mostrando 251–77 de 77".

**Verificación.** Test nuevo `tests/registro-estadistico/test-paginacion-maximizada.js` (**23/23**)
que **ejecuta el JS real** con un DOM mínimo y dispara el redimensionamiento: 1100 → 15 filas,
1904 → 50, vuelta a 1100 → 15, recorte de página, 1280 maximizada por el sistema → 50, apertura ya
maximizada sin resize → 50, reapertura sin escuchas apiladas y sin pintado cruzado, y con la tabla
fuera del documento no revienta. **6/6 mutantes matan al test**: tamaño fijo, sin escucha de resize,
sin consulta al sistema, sin recorte de página, sin candado de sesión y sin dedupe. Además
`test-premium.js` 24/24 y `test-chart-overflow.js` 20/20.

**Cache-bust**: token de `renderer.js` a `RES-20261015-v2-maximizada-50` (1 línea, CRLF intacto: el
archivo sigue con 8069 CRLF / 0 LF, verificado por bytes porque es el que más ruido provoca).

---

## ⚠️ Un gate que compara contra una clave que nadie escribe pregunta lo contrario a lo que debe (📦898, 2026-10-16)

**El síntoma.** El gate de consentimiento de la Ley 1581 decide mal en las dos direcciones, y
como los dos errores se cancelan, nadie lo reporta:

- **Editar el texto legal no re-pregunta nada.** Nadie se entera de que los documentos
  cambiaron. Se publicó en 2026 una versión que declara datos de salud enviados a WhatsApp, y
  **sin el gate arreglado ese texto nuevo no habría llegado a ningún usuario existente**.
- **Cada bump de versión de la app sí re-pregunta a todo el mundo**, aunque el texto legal sea
  idéntico al que el usuario ya aceptó.

**La causa raíz, en tres frases.** `consent:estado` comparaba contra
`cfg.consentDocumentVersion`, una clave de `config.json` que **nadie escribía**, así que el
`|| 'v1'` la dejaba siempre en `'v1'` y `document_version` siempre coincidía con eso. En paralelo
comparaba `app_version`, que cambia en cada release. O sea: **el criterio era el build en vez del
documento**, y el fallback era una constante inventada en vez de la versión real.

**Lo que lo escondía.** El renderer **ya enviaba** la versión del documento y un SHA-256 real del
texto que el usuario leyó (`renderer.js:4046-4048`), y el backend **ya lo guardaba** en cada
aceptación. `version_terminos`, `version_privacidad` y `texto_hash` aparecían en el CREATE
(`main.js:521-528`) y en el INSERT (`main.js:2814`), y **no los leía nadie**. La máquina estaba
construida y le faltaba un cable.

**La regla, y es la parte transferible:**

1. **Un valor con fallback literal es una mentira con default.** `cfg.X || 'v1'` no es "una
   versión por defecto": es un valor que nunca cambia. Si el fallback existe, el que lo lee tiene
   que poder escribirlo, o el default **es** la respuesta.
2. **El criterio de re-preguntar debe ser el documento, nunca el build.** Un release cambia todo
   el tiempo; el documento cambia cuando su texto cambia. Un criterio que se dispara por algo que
   no es lo que guarda la información se dispara siempre.
3. **Un campo que se escribe y no se lee es un `TODO` disfrazado de evidencia.** `texto_hash`
   "parecía" protección. No protegía nada porque nadie lo comparaba. Un mecanismo de registro que
   nadie consulta no es un mecanismo.
4. **Dos mecanismos que deciden lo mismo se pisan.** Se evaluó subir un número a mano *y* comparar
   el hash; hacer ambos es crear dos fuentes de verdad que divergen solas. Se hizo uno, y el otro
   quedó para cuando el número a mano sea un problema real.

**Cómo se cierra para que no vuelva.** Una sola constante, `CONSENT_DOCUMENT_VERSION` en
`main.js`, usada por los dos canales, **más un test que ata esa constante a las dos del renderer y
a la `Versión` que se imprime en `sitio/terminos.html` y `sitio/privacidad.html`**
(`main/test-consent-version-898.js`, 22 checks). Con eso, olvidar de subir el número deja la build
**roja en la máquina de quien edita**, y no llega como un reclamo. Ese es el punto: elegir que el
error se manifieste donde se puede corregir, y no donde no se puede.

**Regla de la casa, en una línea:** *cuando un documento legal cambia, subí el número Y corré el
test.* El número solo existe para eso; sin el test es un comentario que nadie lee.

## ⚠️ Publicar un documento legal sin grep del código es publicar una afirmación sin fuente

📦898, 2026-10-16. El owner preguntó, con buen tino, si todo lo que la app hace aparecía ya en
las páginas. La respuesta fue no, y la encontró **un grep, no una lectura**: dos rutas de salida
(`web.whatsapp.com` y el SMTP de `emailSender.js`) con datos personales y de salud, ausentes de
las tres tablas de subencargos y de las dos viñetas del modal.

El orden importa: **el grep se hizo ANTES de publicar**, no después de recibir un reclamo. Con las
páginas ya en línea, el mismo hallazgo era "el sitio público afirma una lista de terceros a la que
le falta uno" — y eso no se corrige, se legenda.

**Chequeo mínimo cuando el texto legal describe qué sale de la aplicación:** listar los dominios
externos que el código realmente contacta, excluyendo `vendor/`, `node_modules/`, `assets/` y los
`.min.`, y contrastarlos uno por uno contra la tabla de la página. Los que estén en los test files
y no en código que se distribuye **no cuentan** como destino — se declaran igual si el destino
existe en la app real.

## El CDN no era un detalle: 30 archivos vivos sacaban código de internet

2026-10-16, trabajo sin commitear al momento de escribir esto. Arrancó como "una etiqueta de más"
en un archivo de incapacidades y terminó siendo el hallazgo más grande de la jornada.

**Cómo se descubrió la escala.** El subagente legal señaló cuatro `<script>` de CDN en
`components/seguimiento/seguimiento-incapacidades.html`, que es el módulo que maneja CIE-10. El grep
de su nombre en todo el código **no lo encontró en ningún `.js`**: lo único que la app carga de
`components/` es `config-viewer.html` (`renderer.js:7414`). Ese archivo es **código muerto**. El
script `medicion-ausentismo.js:462` construye esa vista con `document.createElement`, sin iframe.

Buscar el CDN real abrió el tarro: **30 archivos vivos** sacando de `cdn.jsdelivr.net`,
`cdnjs.cloudflare.com` y `fonts.googleapis.com`, de los cuales **5 ejecutan JavaScript de
terceros**. El más importante es **`index.html`**, la ventana principal — la del modal de
consentimiento. Abría la app y bajaba `three.js r134`, `vanta 0.5.24`, `chart.js` **sin versión
fijada** y Bootstrap 5.3.0 desde internet.

**La migración ya estaba empezada y documentada.** `assets/` tenía `chart.umd.min.js` (v4.5.1),
`bootstrap-icons.css`, `font-awesome.min.css` y `google-fonts.css` con sus `.woff2`, y **28
archivos ya los usaban**. `AGENTS.md:892` dice que el CDN duplicado de Font Awesome "se quitó";
`AGENTS.md:773` marca `evaluaciones-medicas-view.html` como "deuda conocida". Los 30 archivos
eran los que se quedaron atrás de una migración a medias.

**Y ya había pasado antes.** `AGENTS.md:621` registra un incidente real: el modal de consentimiento
salía "pegado arriba a la izquierda y estirado a todo el alto", y la causa anotada fue
`index.html` cargando `bootstrap.min.css` desde el CDN. **La dependencia de CDN ya rompió la
pantalla legal una vez.** Eso no es una hipótesis de riesgo; es historia del repo.

**Lo que se hizo, en orden de riesgo:**

1. **Las tres URLs sin versión fijada se apuntaron a la copia local.** Antes de hacerlo se verificó
   qué versión estaba sirviendo el CDN sin fijar: **4.5.1, exactamente la misma que la copia local**.
   O sea que el cambio fue neutro en comportamiento y quitó el "hoy te sirve una versión y mañana
   otra".
2. **`chart.js`, `bootstrap-icons` y `font-awesome` se apuntaron a sus copias locales** en 31
   archivos (38 reemplazos). Cero descargas: todo ya estaba en el repo.
3. **Las tipografías se descargaron** — 22 `.woff2` (839 KB) de Roboto, Lexend, Inter, Manrope y
   DM Sans, y `google-fonts.css` se regeneró con 22 `@font-face` locales. **Segoe UI NO se bajó a
   propósito**: es fuente de sistema de Microsoft, no existe en Google Fonts, y Windows ya la trae.
4. **Dos iframes quedaron sin fuentes y hubo que repararlos** (ver más abajo).

**Lo que casi sale mal — tres errores, todos por no verificar lo suficiente:**

- **Se quitó `chart.js` de `gestacion-reportes.html` porque el HTML no tenía ni un `new Chart`.**
  No se miró qué scripts carga ese documento: carga `gestacion-reportes.js`, y ese sí dibuja
  gráficas (`new Chart` en las líneas 196, 250 y 308). **Las gráficas de ese módulo dejaron de
  dibujarse.** Se detectó por una búsqueda posterior y se corrigió apuntando a la copia local.
  *Regla: antes de borrar una etiqueta `<script>`, hay que leer los scripts que ese documento
  carga. Un HTML puede no usar la librería y sí usarla su `.js` hermano.*
- **El regex de repuntado se comió el sufijo de versión** y dejó rutas como
  `chart.umd.min.js@4.4.1/dist/chart.umd.min.js`. Solo se vio porque se escribió un verificador que
  comprueba que **cada** referencia a `assets/` resuelva a un archivo real en disco. Un path mal
  calculado no da error: rompe en silencio.
- **El script entró a `dist/win-unpacked/`** y modificó un artefacto de compilación. Está ignorado
  por git (no entró al commit), pero la build hay que **reconstruirla**. Falta excluir `dist/`
  además de `vendor/`, `node_modules/` y `renderer/file-viewer-assets/`.

**Regla de la casa:** *un `<script>` o un `<link>` a CDN es una dependencia de tiempo de ejecución,
no un detalle de estilo.* En una app que guarda datos sensibles de salud, el chequeo mínimo es
listar los `<script src="https://…">` **de los archivos que el código realmente carga** — no de
todos los que existen en el repo — y decidir por cada uno entre vendorizarlo o borrarlo.

## ⚠️ `test-alcance-tokens-889.js` solo lee UNA regla por archivo CSS

2026-10-16. Se descubrió al intentar quitar un `@import` de Google Fonts de
`shared/kair-design-tokens.css` (ver la entrada anterior). Ese cambio legítimo, que no toca ni un
token, puso el test en **31/37 con 0/21 mutaciones**. En HEAD da **37/37 y 21/21**.

**La causa no era el `@import`.** El parser es:

```js
const re = /(^|})\s*([^{}@]+?)\s*\{([^}]*)\}/g;
```

Cuando consume el `}` de cierre de un bloque, el siguiente `exec` necesita **otro** `}` antes del
próximo `{` — y el `{` se cruza primero. **El parser extrae como máximo una regla por archivo.**

El test pasaba por casualidad: el `@import` del principio bloqueaba el match del primer bloque (su
`@` no lo deja ser selector), así que el parser sacaba el **segundo** bloque, que era justamente el
oscuro `[data-theme="dark"]`. La respuesta correcta por el motivo equivocado.

Se intentó arreglar (quitar comentarios antes de parsear, desempate por posición dentro del
archivo). Con eso el parseo queda correcto y aparece el problema de verdad: `resolver()` ordena
ascendente y devuelve `candidatos[0]`, o sea **el primero**, mientras su propio comentario dice
"gana el archivo más tardío". **El código contradecía al comentario.**

**Se revirtió una vez, y fue la decisión correcta en su momento** — porque se intentó sin
entender la causa y el test se puso peor. Rehecha con la causa entendida, sí se pudo: el parser
se reemplazó por uno que **recorre las llaves con un contador de profundidad** (saltando
comentarios y saltando los bloques `@media` completos, que no compiten por `<html>`), y `resolver`
pasó a desempatar **descendente** —gana la última regla dentro del mismo archivo, como en un
navegador—, que es lo que su propio comentario ya decía pero el código no hacía.

**El arreglo destapó dos bugs más, y el orden mattered:**

- `resolver()` ordenaba ascendente y devolvía `candidatos[0]`, o sea **el primero**, mientras su
  comentario decía "gana el archivo más tardío". **El código contradecía al comentario**, y por eso
  un `:root` de cabecera ganaba a un `[data-theme="dark"]` declarado más abajo en el MISMO archivo.
- El parser nuevo, en su primera versión, dejaba el selector como `/* c */:root`: al saltar el
  comentario de cabecera no movía el arranque del selector.

**Y las comprobaciones nuevas no son decorativas.** Se agregaron tres checks al propio test
(37 → 40). Uno de ellos —*`declaraciones()` ve TODAS las reglas, no solo la primera*— **detecta al
parser viejo** (extrae 2 de 3 reglas, el test exige 3). Otro —*el texto de un comentario no se pega
al selector*— **se puso rojo solo y así destapó el segundo bug antes de que llegara a producción**.

Resultado: **40/40 checks base y 21/21 mutaciones**, y el `@import` de Google Fonts salió del
archivo. K+AIR ya no pide ninguna fuente a internet.

**Lo que sigue siendo cierto:** este test ahora simula la cascada mucho mejor, pero **seguir siendo
una simulación**. La herramienta que la confirma de verdad ya existe en el repo: `AGENTS.md:901`
describe `main/_audit-gh.js`, un arnés que **montó el shell en Electron real y midió** los tokens
con `getComputedStyle`. Para una respuesta definitiva sobre la cascada, ese es el camino.

**Regla de la casa:** *un test verde solo vale lo que vale su simulador.* Si un test se pone rojo
por un cambio que no toca lo que dice medir, **el primer sospechoso es el test, no el código** —
y antes de revertir, verificá cuánto del test es real: contá qué leería un parser roto.

---

## 🆕 "Sale todo en cero" no siempre es un bug: puede ser que nunca haya habido datos (2026-10-16)

El owner revisó Incidencia y Prevalencia después del trabajo de CDN y reportó: **"sale todo sin
datos"**. La primera hipótesis fue una regresión de Chart.js, porque las gráficas y las tablas
se fueron a cero al mismo tiempo. **Era falsa.**

**Lo que realmente pasaba.** Los dos módulos no leen de la base de datos: leen de un archivo
`Indicadores*.xlsx` que debe estar en
`<empresa>/3. Gestión de la Salud/3.3.x <submódulo>/`. Ese archivo **no existe**. Las carpetas
están **vacías: 0 elementos**, recursivamente, en las 4 empresas de Drive (Tempoactiva, Temposum,
Aseplus, Asel). Cootracom ni siquiera tiene la carpeta `3. Gestión de la Salud`.

**Lo que lo hace peligroso es que no falla.** `leerIndicadoresIncidencia()`
(`main/excel-bridge.js:890-906`) construye `emptyMonthly` — 12 meses en cero — y ante una ruta
inexistente devuelve **`success: true`**. El renderer no tiene forma de distinguir "no hay datos" de
"hay 0 casos". La pantalla entonces pinta una tabla completa, con su gráfica y su estado, que es
**idéntica** a una tabla real en cero. Peor: con `meta = 0`, `getStatusBadge()` devuelve **CUMPLE**
siempre (`incidencia-enfermedad-laboral.js:107-109`), o sea que muestra un sello verde de
cumplimiento sobre datos que no existen.

Y la otra mitad: **editar a mano tampoco funciona.** El número nuevo se ve un instante y después
sale "Ruta de INDICADORES no configurada" (`excel-bridge.js:981-985`), porque intenta escribir en
el archivo que no está.

**El contraste que lo explica.** Ausentismo (3.3.6) **sí** está conectado a la base de datos, con su
propio puente (`main/medprev-sve-datos-bridge.js`), y por eso calcula solo. Incidencia y Prevalencia
nunca recibieron esa migración: quedaron esperando un Excel que nadie creó. Ausentismo también
tiene archivos en Drive y los demás tienen carpetas vacías — la diferencia no es el disco, es si
el módulo fue migrado.

**Decisión del owner:** se deja como está y se anota. Hay que **crear las tablas en SQLite** y
conectar las dos secciones, como se hizo con Ausentismo.

### Tres reglas que salen de acá

1. **`success: true` con datos de relleno es peor que un error.** Un módulo que no tiene datos tiene
   que decirlo, no fabricar un objeto con la forma correcta. La señal de "vacío" necesita viajar
   explícita hasta la pantalla.
2. **Un estado verde sin fuente es una mentira.** `CUMPLE` cuando `meta = 0` no es un bug de
   estilo: es una regla de negocio que nunca debate qué significa "sin meta".
3. **Para diagnosticar "no hay datos", el código no alcanza — hay que mirar el disco.** Toda esta
   sección salió de recorrer las carpetas del Drive de las 4 empresas. El código decía `readdirSync`
   y el disco respondió 0. Un `git diff` sobre los dos HTML involvenidos mostraba solo una línea de
   CDN: la prueba de que no era una regresión del día.

## 📦903 — Reabrir el enlace de firma: el callejón sin salida, y el caché que lo fingió

**El defecto.** El enlace de firma es un **bearer token de un solo uso**: identifica al firmante y
no se puede reutilizar. El flujo estaba diseñado para el camino feliz —abrir, identificar, OTP,
firmar— y el camino de regreso se había dejado como un `catch` que decía "el enlace no es válido
o expiró". Para el caso **más común de todos**, que es el del trabajador que ya firmó y vuelve a
abrir el correo horas o días después, eso significaba tres cosas malas: una pantalla que dice
"no disponible" sin decir **por qué**, sin decir si su documento corría riesgo, y sin **a dónde ir**.
Cualquier estado que no fuera `SIGNED` caía al mismo texto: uno vencía, otro ya se había usado y
otro ni siquiera existía.

**Por qué la verificación siempre estuvo disponible.** `/api/sign/:token/verify` llama
`resolveToken` con `skipExpirationCheck: true` a propósito: la consulta es de solo lectura, así que
el endpoint responde igual después de `fecha_expiracion`. Ese endpoint ya existía y ya decía la
verdad (estado, hashes, firmantes, integridad recalculada). Lo que no existía era **el camino de
navegación** que lo llevara. El deep-link `?verificar=1` es eso: una URL compartible y reabrible
que salta la máquina de estados, en vez de una función interna a la que solo se llegaba desde una
pantalla que el usuario de un enlace en error nunca alcanzaba.

**La lección sobre el botón "Volver".** Volvía a `screen-signed` a ciegas. El flujo nuevo permite
llegar a la verificación desde la pantalla de error y desde el deep-link, y en ambos casos
"volver" iba a mostrar "✓ Documento firmado" sobre una solicitud que nadie había firmado. El
arreglo no fue condicionar el destino sino **reejecutar `init()`** y dejar que la máquina de estados
decida. Un destino fijo es una mentira en cuanto aparecen dos caminos de entrada.

**Lo que la prueba en producción destapó por debajo.** Con el enlace real ya firmado, el owner
siguió viendo el JSON crudo y preguntó si el arreglo había funcionado. No: el backend devolvía la
mini-app (comprobado con `curl` directo al origen) y el túnel tampoco intervenía (`HTTP=200
tipo=text/html` por `https://firma.kair.fyi`). Era **el caché del navegador**, guardando el `410`
anterior al despliegue. La causa era real y no un artefacto de la prueba: **la respuesta de error en
JSON no llevaba `Cache-Control`**, así que un `404`/`410` de `/s/<token>` quedaba en disco — con el
token adentro. La superficie del firmante responde ahora `no-store` en las dos ramas.

**La regla que sale de ahí, y que aplica más allá de la firma:** *antes de decir que un despliegue
no funcionó, probá la misma URL por dos caminos y en ventana privada.* Un caché del navegador
convierte un fix desplegado y correcto en "no sirvió", y el diagnóstico se va hacia el lado
equivocado — en este caso a rehacer el despliegue de algo que ya estaba bien.

### El `npm install` que borró 2.624 archivos versionados

Al intentar dejar correr la suite, `npm install` en `sgsst-electron-app` **borró 2.624 archivos y
modificó 15 más** dentro de `renderer/file-viewer-assets/`, además de tocar `package-lock.json`.
La causa es el `postinstall` de `@file-viewer/web` (`node ./scripts/copy-assets.mjs --postinstall`),
que reconstruye ese directorio desde el paquete instalado. npm 11.19.1 avisó de los install
scripts no cubiertos por `allowScripts` y aun así los dejó correr: **"up to date, audited 914
packages"** y, tres segundos después, dos mil archivos fuera del árbol de trabajo.

Todo se restauró con `git checkout` desde `HEAD`, que estaba limpio, más la carpeta nueva que el
postinstall dejó sin trackear. Dos cosas que quedan como regla: **antes de cualquier
`npm install` en este repo, `git status` tiene que estar limpio**, porque la restauración se hace
desde `HEAD` y cualquier trabajo sin commitear se pierde; y **`node_modules` de `sgsst-electron-app`
comparten con `firma-service`**, así que un `npm install` para un servicio toca los assets del otro.

### La suite que no corre: el binario nativo es de otra versión de Node

`better-sqlite3` estaba compilado para Node 22 (`NODE_MODULE_VERSION 136`) y el Node instalado es
v26 (`147`), así que **los 973 tests no arrancan**: fallan en `tests/setup.js` al aplicar las
migraciones, no al correr pruebas. No hay binario precompilado para Node 26, y la compilación con
`npm rebuild better-sqlite3` falla con `EPERM` al no poder reemplazar el `.node`, porque Electron y
otros procesos `node` lo tienen abierto. **La suite no puede correr con el Node que hay instalado**;
las dos salidas sanas son recompilar con los procesos cerrados o trabajar sobre Node 22 LTS.

Lo que sí se pudo verificar sin la base de datos: los 30 tests nuevos de esta jornada
(`tests/middleware/errors.test.js`, 20, y `tests/web/miniapp-reabierto.test.js`, 10 con 9
mutaciones). Los dos evitan `setup.js` a propósito — uno monta una app express mínima y el otro lee
el HTML y el JS — así que corren aunque la suite entera no pueda.

### Los dos 400 que casi cuestan una vuelta a producción

El despliegue a producción del 20 de octubre salió bien: 16 migraciones aplicadas, el
Acuerdo legal vigente con su huella sellada, la base íntegra. Pero la creación de la
solicitud de firma falló **dos veces seguidas** con un 400, y las dos veces la culpa
era del cliente de prueba, no del servicio.

El primer 400: `Idempotency-Key no soportado en legacy mode`. El script mandaba esa
cabecera y el servicio la rechaza cuando se autentica con la llave interna, porque la
idempotencia exige `req.id_empresa` y en modo legacy esa empresa es `null` por diseño.
El propio código lo explica con un 400 explícito, que es mejor que un 500 — pero
tampoco ayuda: la lección es que **la incompatibilidad estaba documentada en el
código y yo no la busqué antes de mandarla**.

El segundo 400: `Falta el campo "metadata" en el form-data`. El endpoint no recibe
campos sueltos en el multipart: recibe **un** campo `metadata` con un JSON string. Y
adentro de ese objeto, el `metadata` anidado también es un **string** (`z.string()`),
no un objeto. Cada uno de los dos errores era un 400 de una línea de diferencia.

Lo que los dos errores tienen en común es que **los dos habrían costado una vuelta a
producción** (descargar un script, subirlo, parar y arrancar el servicio) y lo que
también tienen en común es que **los dos se habían atrapado en un ensayo de un
minuto**.

El ensayo: levantar el servicio real en el puerto 3099 con la base de tests,
publicar el Acuerdo legal, registrar la Empresa con su Anexo, y correr el script
contra `http://127.0.0.1:3099`. Es el mismo código que corre en producción, contra el
mismo router y el mismo schema. El error sale exacto, en local, sin tocar nada. Y
además deja ver lo que de verdad importa: qué ve el firmante cuando abre el enlace
(`GET /api/sign/<token>/acuerdo.txt` → el texto legal, sus 32.907 caracteres, con la
etiqueta "Versión del Acuerdo: v1.0" que ahora coincide con la del sistema).

**La lección, en una línea**: un mock de la API te dice lo que vos creés que pedís; el
servidor real te dice lo que espera. Y un ensayo local no es un lujo de la QA: es lo
que evita que un 400 de contrato se descubra en el único entorno donde no se puede
arreglar a tiempo.

El patrón que quedó, y que conviene repetir: **toda comprobación que se pueda correr
contra el servicio real, se corre contra el servicio real**. Eso incluye el ensayo de
las migraciones sobre bases con evidencia, el ensayo del script de limpieza (con sus
tres candados verificados uno por uno) y este. Los tres encontraron cosas que ningún
test unitario habría visto.

### El despliegue que casi se hace sin llave

El owner pidió validar el repo y el Acuerdo para cambiar producción y hacer una prueba. SSH estaba
denegado, así que el trabajo se volvió **preparar el despliegue y entrenarlo sin el servidor** — y
ahí aparecieron tres cosas que, de no buscarlas, habrían sido un incidente y no un cambio de
versión.

**La primera: el servicio no habría arrancado.** `src/crypto/keys.js` exige `TOKEN_ENCRYPTION_KEY`
en producción, y esa variable es **nueva** del commit `ab78ca92` (📦906-911). El código que estaba
corriendo en el servidor —el anterior a ese commit— **no la usaba**: el token era un hash SHA-256
pelado y el OTP un hash con sal en la misma fila. La variable no existía en `/opt/kair-firma/.env`.
El despliegue, tal como estaba, habría dejado `firma.kair.fyi` sin responder, y el síntoma (el
dominio caído) no señalaba la causa: habría parecido un fallo de las migraciones o del binario.
La lección es de orden, no de fondo: **antes de desplegar, grep por las variables que el código
*nuevo* exige y compáralas con el `.env` del servidor**. Una variable nueva es un requisito de
arranque, y un requisito de arranque que no se cumple no se negocia en caliente.

**La segunda: el health no dice la verdad.** `src/routes/health.js` arma la versión con una
literal: `'compatible-' + (env === 'production' ? '0.1.189' : 'dev')`. El health respondía
`compatible-0.1.189` y seguiría respondiendo exactamente lo mismo **después** del despliegue.
Un health en verde no es evidencia de que el código nuevo esté corriendo: es evidencia de que el
proceso está vivo. La prueba de verdad salió de leer las rutas: `POST /api/solicitudes` (el canal de
datos del 1.3) **da 404 con el código viejo y 201 con el nuevo**. Una ruta que solo existe en la
versión nueva es un detector de despliegue mejor que cualquier campo de versión, porque no depende
de que alguien se acuerde de actualizarlo.

**La tercera: el choque de versiones del Acuerdo no se resuelve con un `DELETE`.** La versión del
Acuerdo **no es una etiqueta**: es la llave con la que el consentimiento apunta al texto que el
firmante leyó y aceptó. `createVersion` rechaza con `409 ACUERDO_VERSION_EXISTS` publicar encima
de una versión que ya existe, y por eso la legal no se puede poner encima de una v1.0 de pruebas.
Pero borrar la fila tampoco es la salida: los consentimientos ya aceptados guardan su propia huella
(`hash_texto_acuerdo`), así que si el texto que hay detrás de esa versión cambia, la copia que el
firmante puede descargar deja de ser la que aceptó. La salida sana es **publicar la legal con un
número nuevo** y dejar las dos versiones resolviéndose; la condición para decidir entre una cosa y
la otra es una sola consulta: ¿hay consentimientos aceptados bajo esa versión?

**Lo que sí se pudo hacer sin el servidor: ensayar las migraciones sobre bases con evidencia.**
No alcanza con leer las migraciones y ver que son `ALTER TABLE ADD COLUMN`. Se copiaron dos bases
reales —una con la v1.0 legal publicada y activa, otra con firmas, consentimientos y eventos— y se
les aplicó el tramo pendiente **en modo producción**, que es lo que hace que los triggers
append-only se creen (llevan la directiva `@skip-when-env test`, o sea que en la suite **nunca**
se prueban). Resultado: las filas no se movieron, el Acuerdo publicado quedó intacto con su huella,
`integrity_check` dio `ok`, y las filas viejas conservaron sus columnas de algoritmo en `NULL`
—que es exactamente lo que dicen las migraciones: se reescriben solas al primer uso. Un ensayo
así cuesta minutos y contesta la pregunta que un `git diff` de SQL no contesta.

**Y un bug de la propia casa, que salió de escribir un test.** El test que verificaba que la llave
interna no se imprimía capturaba la salida parcheando `process.stdout.write`. Resultado: en modo
`--test`, el runner reportaba **2 de 11 tests** — y todos pasaban. El parche global interceptaba
también lo que escribía el reporter del runner, así que el conteo de la suite mentía en silencio,
sin un solo test en rojo. La forma sana: que el script **inyecte** su sumidero de salida
(`main(argv, { sink })`) y el test lo capture por ahí. Un test que verifica algo sobre la salida de
otro módulo no puede tocar la consola global: el que verifica es el que mide, y si mide la salida
del runner, mide mal.

### El e2e que daba verde sin probar el correo

El script de humo de producciónCreation dio **OK con 12 comprobaciones** y el firmante nunca
recibió nada. No era el correo: era el script.

**El endpoint de creación no manda la invitación.** `POST /internal/sign-requests` crea la fila,
devuelve el token y la URL y ya. El primer contacto con el firmante es un endpoint aparte,
`POST /internal/sign-requests/:id/notify-remote`, que es el que llama a `mailer.sendInvite()`.
El script solo llamaba al primero, así que su e2e probaba la mitad del recorrido: creaba la
solicitud y declaraba haber hecho "el recorrido completo".

**El aviso mentía.** La línea decía "[AVISO] Se mando un correo real a adminkair@gmail.com", y
era el script imprimiendo su propio argumento. El servidor no había confirmado nada: no había
evento `INVITE_SENT`, no había `messageId`, no había correo. Un aviso que no sale del
servidor no es evidencia de nada.

**La búsqueda del culpable fue al lado equivocado.** Cuando el correo no llegó, el primer
sospechoso natural es el servidor de correo, y se montó una buena theory: "Gmail acepta con
`250 OK` y después descarta, porque una cuenta que envía desde una IP de servidor está
marcada". Se midió el SMTP, se probó un envío real, y **el correo de prueba llegó** a la
bandeja. El SMTP estaba bien. El bug era nuestro, y estaba en el lado del que no se sospechó:
el paso que el script no daba.

**El señuelo que sirve.** El `sendInvite()` lanza si el envío falla, y el service lo convierte
en `502 INVITE_EMAIL_FAILED`. Un `201` con la invitación no enviada solo es posible porque
**nadie llamó al endpoint que envía**. El `201` de la creación no dice nada sobre el correo,
igual que un `health` en verde no dice nada sobre el despliegue.

**El arreglo y su check.** El script ahora llama a `/notify-remote` después de crear, y reporta
lo que el servidor conteste: `OK` si salió, `AVISO` con el `502 INVITE_EMAIL_FAILED` si el
correo no salió (el servicio está bien, el correo no). Tres tests nuevos, y el primero
muerde: si se quita la llamada a la notificación, el test falla (se comprobó con una
mutación real, no de palabra). El principio es el de siempre: **un check que no muerde no es un
check** — y este llevaba dos días dando verde sin haber tocado el correo.

**Y había un segundo hueco en el mismo recorrido.** `identify()` exige que la fila tenga
`identificacion_tipo` y `identificacion_numero_hash`: sin ellos responde `500
MISSING_IDENTIFICATION_DATA` y el firmante no puede ni identificarse. El script tampoco los
mandaba. O sea, el e2e probaba tres de los cinco pasos del recorrido y no lo decía. El
cliente (K+AIR) manda el SHA-256 del número de documento, nunca el número en claro, y el
servicio lo convierte en un HMAC con su llave maestra; sin sal, el hash previo es
`sha256(numero)`, así que el firmante tiene que escribir exactamente el mismo número que
el script usó para calcular la huella. El script ahora lo calcula, lo manda, **te dice en la
salida qué número escribir**, y tiene dos tests que muerden (verificados con mutación
real). La lección es la misma de siempre y es la que más duele: un e2e que recorre la mitad
del camino y sale verde es peor que uno que no corre, porque **se cree que probó**.

### El enlace que el servicio no sabía resolver

El 21 de octubre, en producción, ningún enlace de firma resolvía. Todos los tokens devolvían
`404 TOKEN_NOT_FOUND` en las rutas de datos (`/api/sign/<token>/verify`, `/acuerdo.txt`,
`/medios`, `/identify`); el único 200 era el HTML estático de la mini-app, que es lo que hace
que el firmante vea una pantalla en vez de un error. El correo había salido, el alta había dado
201, el Acuerdo estaba publicado y sellado. Todo en verde menos lo único que importa: que el
firmante pueda abrir su enlace.

**El primer diagnostico ربط mal la causa, y no fue casual.** El `journalctl` showed que el
servicio contestaba `TOKEN_NOT_FOUND` y el hash archivado no coincidía con ninguno de los
candidatos del token. La conclusión "la llave cambió" era correcta en su forma pero inútil:
decía dónde mirar sin decir qué mirar. Hubo que construir un diagnóstico que separara cinco
causas distintas —llave distinta, esquema de hash distinto, proceso con el código anterior,
token mal transcrito y fila inexistente— y el que las separó fue comparar **el código que
corría** contra **el código que estaba en disco**.

**Lo que estaba en disco era el correcto.** Siete archivos de la capa cripto, byte a byte
idénticos al repo. Y el proceso había arrancado a las 02:22:43, después de la copia. Todo
cuadraba, y por eso la contradicción era real: el hash archivado no se reproducía con el
código desplegado, la llave vigente ni con ámbito global ni por empresa, por firma ni por
solicitud. La fila la había escrito el servicio treinta segundos antes.

**El `mtime` no era la prueba que yo creí que era.** Los archivos del servidor tenían fecha
del 19 y del 20 de octubre, anteriores al arranque del servicio, y yo leí eso como "el proceso
cargó estos archivos". Falso: `tar` conserva las fechas originales, así que un archivo copiado
a las 02:25 conserva la de hace semanas. **Un `mtime` nunca prueba qué código tiene un proceso
en memoria.** La prueba es el `uptime_seconds` del `/health` (tiene que ser chico después de
un reinicio) y el hash del archivo que quedó corriendo.

**El token que copiamos estaba mal.** Al leer el token de la salida
del script (de una foto de terminal, no de un pegado de texto) se coló una diferencia de un
carácter: `O` por `0`. El `journalctl` conservaba la ruta exacta que había llegado al
servidor, y al compararla se vio la diferencia. Un `404 TOKEN_NOT_FOUND` dice exactamente lo
mismo en los cinco casos, así que no ayuda: hay que leer el token del log, no del recuerdo.

**Lo que arregló el servicio fue reiniciarlo, y eso es lo que duele.** Con el proceso nuevo
(código del disco, llave del `.env`, sin caches viejas), el token nuevo resolvió al primer
intento: `200` con la fila completa. El proceso anterior escribía con el esquema de token
viejo —el `app.bak` del despliegue todavía guardaba `token_hash = SHA-256(token)` sin HMAC— y
el lector del código nuevo no reconocía esas filas. **El despliegue había dejado el disco
nuevo y el proceso viejo**, y la única forma de saberlo es comparar el código que corre con
el que está escrito.

**El arreglo de fondo son dos checks que muerden.** El primero: el script de humo ahora abre
el enlace que él mismo crea y exige que resuelva (paso 5c). Sin ese paso, una corrida da
`RESULTADO: OK` con el servicio entero roto, y eso fue exactamente lo que pasó durante horas.
El segundo: el runbook del despliegue ahora obliga a verificar el proceso que quedó
corriendo, no el archivo del disco. Y el script de purga ganó un modo `--solo-firmas`,
porque el candado que protege el texto legal —que hizo bien su trabajo— dejaba al sistema sin
forma de limpiar sus propias filas de prueba una vez que el legal ya estaba publicado. La
solución no fue aflojar el candado, fue **separar las dos cosas**: borrar las filas de prueba
sin tocar ninguna versión del Acuerdo.

**La moraleja es la de siempre, pero con un nombre nuevo: el hueco no estaba en el código que
se probaba, estaba en el código que comprobaba.** Un e2e que recorre la mitad del camino y
sale verde es peor que uno que no corre, porque se cree que probó. Y un despliegue se prueba
con el hash de lo que quedó corriendo, no con el del archivo que se copió.

---

## 📦933 · El bloqueo que bloqueaba, la excepción que deja rastro y la mutación que muerde por el motivo equivocado

*23-oct-2026 · la respuesta 11A del abogado · retención de 20 años · token único · D-03*

### El abogado no estaba equivocado en la ley; estaba equivocado en el código

El pedido fue: «que el bloqueo de la habilitación de la Empresa se aplique en los cuatro
puntos y que la excepción sea un flag auditable, no un if silencioso». Lo segundo se hizo
tal cual. Lo primero tenía una sorpresa: el abogado escribió que hoy el sistema «avisa»,
y **eso era inexacto**. Con el default, el bloqueo ya lanzaba `409 EMPRESA_NO_HABILITADA`
—pero **solo en la creación de la solicitud**. El commit, la creación del consentimiento y
la doble firma no comprobaban nada.

La moraleja: una instrucción que describe el código hay que **contrastarla con el código**
antes de tocarlo, no después. Si se hubiera implementado «lo que el abogado dijo que
había», se habría escrito un aviso nuevo donde ya había un bloqueo, y el sistema habría
quedado bloqueando en un punto y avisando en los otros tres.

### El «if silencioso» tenía dos caras

El `FIRMA_EXIGIR_HABILITACION_EMPRESA=false` era la puerta de atrás: apagaba el bloqueo y
dejaba un `WARN`. No era silencioso, pero era **inrastreable**: nadie sabe quién lo apagó
ni a quién dejó firmar sin Anexo de Encargo.

La salida que quedó no es una bandera, es una **excepción con expediente**: autorización
escrita (quién, fecha y referencia del documento), alcance de una Empresa y un número
máximo de firmas, ruta en papel operativa el mismo día, fecha cierta con máximo 30 días, y
una bitácora **append-only por triggers** (migración 036) donde cada uso queda con usuario,
fecha, motivo, Empresa y número de firmas. Y una regla que no es del abogado y sí del
sistema: una Empresa **sin ningún Anexo** solo entra como **piloto autorizado**, con
quien lo autoriza.

**El límite tenía que contar firmas, no puntos de verificación.** La primera versión gastaba
una unidad de alcance cada vez que se levantaba el bloqueo, y una firma atraviesa tres
puntos: creación, consentimiento y commit. Con un alcance de 3 se autorizaba **una** firma,
no tres. La corrección fue distinguir el punto que **abre** una firma (gasta) del punto que
la **verifica** (solo consulta). Es el mismo tipo de error del `PUT` de la ficha de la
Empresa: un límite que dice una cosa y cuenta otra es un límite que no significa nada.

### La mutación que muerde por el motivo equivocado

La lección más cara del día no fue del dominio: fue del arnés de pruebas. Al renombrar
`MAX_TOKENS_ACTIVOS` a `MAX_TOKENS_VIGENTES`, quedó la referencia vieja en el
`module.exports`. El `ReferenceError` no apareció en un test: apareció al **cargar el
módulo**, y como treinta archivos de test lo importan, **treinta archivos fallaron a la vez**
con un error que no tenía nada que ver con el cambio.

Lo peligroso es lo que pasó después: el script de mutaciones.reportó **14 de 14
detectadas**. Y era mentira para las que tocaban ese módulo: con el `ReferenceError` presente,
los tests fallaban **con la mutación puesta y sin ella**, así que cualquier mutación parecía
detectada. El contador estaba contando mientras el check no había bosteado.

La regla que sale de ahí es una sola y no es nueva, pero se vio con nombre: **antes de
creer un «14/14 de mutaciones detectadas», hay que verificar que el código carga y que la
suite está verde**. Si una mutación sobrevive, el check no muerde. Si detecta de golpe, hay
que sospechar que está fallando por otro lado. Y el fix es de una línea:
`node -e "require('./src/services/signRequest')"`.

### Dos respuestas del abogado, y gana la que se puede probar de dónde salió

En el repo aparecieron dos documentos con el mismo nombre y fechas distintas: el `.txt` de
41 128 bytes, copiado byte a byte del asset que el owner pegó, y un `.md` de 71 367 bytes
creado a las 3:33 AM que **no aparecía en ningún snapshot de sesión, ni en `assets/`, ni en
los logs del runtime**. Se contradecían en lo decisivo: uno decía «80 años por defecto,
efecto en el código: ninguno» y el otro «Recomiendo bajarlo a 20 años… cambia una
constante: ANIOS_CUSTODIA de 80 a 20».

El `.md` era **más grande y más reciente**: por tamaño y por hora, ganaba. Pero **no se
puede probar de dónde salió**, y eso lo descalifica. El criterio que se aplicó es el
general: *¿se puede probar el origen?* Un documento sin origen no compite —se señala como
contradictorio y no se usa como fuente—. Y la regla de por qué importa: cuando dos
fuentes se contradicen, la tentación no es promediarlas ni elegir la más reciente, es
**preguntar de dónde salió cada una**.

### Lo que quedó escrito y lo que no

El texto final del abogado trae **28 huecos** que solo el owner puede llenar (NIT y
representante, ciudad y país del servidor, los DPAs de Cloudflare y Google, el tipo de
cuenta de Google, el responsable de respaldos/monitoreo/soporte con su RTO/RPO, la persona o
área y el canal del 10.7(b), la URL de la política de datos). **La v1.1 no se publica con
huecos**: el abogado dice que sin ella no hay primera firma. Así que el mapa de empalme
quedó escrito (los 49 numerales que cambian, con el texto final citado íntegro y la lista
de lo que falta) y la publicación quedó para cuando los datos existan.

El orden del abogado se respeta: cerrar 9A, 10.4 y D-03 → ajustar el 8.6 en el código →
publicar la v1.1 → encender el D-02 → firmar el Anexo de Nube → primera firma real. **Los
tres primeros ya están.**



## 📦934-935 · La purga en dos capas y el fallo que no hacia ruido

*23-oct-2026 · el texto legal en el codigo · el recibo de supresion · la purga que no se ejecutaba*

### La operacion que se declaraba completa y no hacia la segunda mitad

El `scripts/purga-ventana.js` es el ejecutor de la supresion de datos vencidos. Su guion, textual:

> "Capa 1: el registro de auditoria."
> "Capa 2: la fila y los archivos. Se hace dentro de la misma ventana y sobre el mismo lote, y vuelve a
> comprobar el hold de cada firma."

La segunda linea era una **intencion**, no un hecho. La capa 1 (`conservacion.purgar()`) **cerraba la
ventana de purga y vaciaba el lote** al terminar, y la capa 2 (`supresion.suprimir()`) exige ventana
vigente y lote armado. El resultado era que la segunda capa moria con "No hay ventana de purga abierta" y
el script salia con codigo 3.

Lo que la segunda capa borra es **el documento, la constancia y los archivos**, y lo que escribe es **la
lapida** (`gh_firma_purgadas`) con la que un enlace ya suprimido responde 410 CONSERVACION_VENCIDA. Es
decir: **la capa 2 nunca se ejecuto en produccion**. Las firmas vencidas habrian seguido con su PDF
original, su PDF firmado y su constancia en el disco, y la tabla de lapidas estaba vacia.

Lo unico que impedia que esto fuera un desastre era que en produccion hay **0 firmas**. El
incumplimiento del 8.6 y del 10.6 de la v1.0 **vigente** era real; el daño, todavia no.

La trampa de fondo no es el bug: es que **el guion describia el comportamiento deseado, y nadie lo
comparo con el comportamiento real**. El codigo de la capa 1 era el que decidia cuando se cerraba la
ventana, y el codigo de la capa 2 asumia lo contrario. Dos piezas que se contradician en silencio, cada
una con su test en verde.

### La regla que sale: la ventana la cierra el orquestador

El arreglo no fue "quitar el cierre" (eso habria dejado la ventana abierta para siempre, que es peor):
fue **sacar la decision del cierre de la capa y ponerla en el que orchestra**. La capa 1 acepta
`{ cerrar: false }` —el default sigue siendo cerrar, porque su unico llamador fuera del script es el
test que mira la secuencia del log— y el script cierra **despues** de las dos capas. Y si algo falla, la
ventana se cierra igual en el `catch`: una ventana abierta con un lote a medias habilitaria una purga
que el operador no pidio.

### La simulacion que decia "0 firmas, 0 archivos" y un segundo despues suprimia una y tres

El mismo script, en la parte de arriba, decia "Simulacion de la capa de datos: 0 firmas, 0 archivos" y
despues reportaba "filas suprimidas: 1, archivos eliminados: 3". La simulacion leia el **lote**, y el
lote existe solo cuando ya se abrio la ventana: antes de abrirla estaba vacio. Se probo sobre las mismas
firmas que el lote va a contener (las vencidas y elegibles), sin que la ventana tenga que estar abierta.

La leccion es mas general que el script: **una simulación que no dice lo que va a pasar es peor que no
tenerla**, porque hace creer que no hay nada que hacer. Y una simulacion que se calcula sobre un estado
posterior al que se va a comparar no simula nada.

### El fallo silencioso que casi se va: un `undefined` ligado como NULL no lanza

Al revisar el codigo del recibo de supresion aparecio un `SELECT` que no traia la columna `firma_id` y
la usaba despues como parametro de bind. La primera caracterizacion fue "reventaba la consulta".
**Era falsa**: `better-sqlite3` liga un `undefined` como `NULL` y no lanza. El `WHERE firma_id =
NULL` no encontraba la fila del recibo de purgas y el recibo salia **sin la ventana de purga, sin la
comprobacion del hold y sin el recuento de eventos**: un fallo silencioso, con un objeto que parecia
completo.

Lo que lo destapo fue la mutacion: **quitar esa columna del `SELECT` no ponia ningun test en rojo**.
No porque el test fuera flojo, sino porque **no comprobaba los tres campos que esa mutacion degrada**.
El arreglo no fue solo agregar la columna al `SELECT`: fue **agregar al test las aserciones de esos tres
campos**. Un check que no muerde no es un check, y la forma de saber si muerde es mutar el codigo y
mirar.

Y la regla sobre el diagnostico: **un diagnostico equivocado escrito en un comentario es la forma mas
larga de propagar el error**. La caracterizacion correcta ("no lanza; degrada en silencio") quedo escrita
en el codigo y en el test, porque la primera version habia quedado en un comentario que explicaba un
crash que no existia.

### El 3.6(g) exige cuatro cosas y la evidencia guardaba dos

El 3.6(g) pide que la lapida identifique **la solicitud, la fecha y hora, las categorias suprimidas y el
fundamento del plazo**, y que haya **un recibo que la Empresa entrega al Trabajador si lo solicita**. La
lapida guardaba el `firma_id` (un entero interno) y el `id_empresa`, y como la supresion borra la fila
de la firma entera, el identificador que el Trabajador y la Empresa conocen se perdia **para siempre**.

Lo que faltaba no era solo guardar la columna: era **la via de entrega**. Nadie podia obtener el recibo
para darselo al Trabajador: el 3.6(g) se cumplia a medias. Por eso los endpoints son **per-empresa** (la
Empresa es la Responsable del dato y la que se lo entrega al Titular, 10.7(e)), con `404` silencioso
entre Empresas y sin datos personales en la respuesta.

Y una decision que se tomo a proposito: la purga del registro de auditoria (el 10.5(d)) **no** escribe
en `gh_firma_purgadas`. Esa tabla no es solo el archivo de la evidencia: es **el mecanismo del 410**, y
`supresion.buscarLapidada()` busca por `token_tombstone`. Meter ahi filas que no son lapidas de tokens
podia hacer que un enlace que SIGUE VIVO respondiera "no disponible por vencimiento del plazo". La
salida fue darle al recibo de purgas las dos columnas que faltaban (la 041) y armar el recibo con la
fuente que las tenga. Mezclar el archivo de la evidencia con el mecanismo del 410 es la clase de error
que despues nadie sabe explicar.

### Lo que el texto no tocaba y el codigo si

La v1.0 **vigente** no contradecía el codigo nuevo: su 8.6 no fija plazo y su 3.4(c) si dice "token de un
solo uso". Lo que si estaba incumplido era el **3.4(e)**: "expira a los seiscientos (600) segundos
contados desde su envio". Por eso la expiracion del OTP se implemento aunque la v1.1 no este publicada:
**una brecha contra el texto vigente se cierra igual**, y no es lo mismo que una mejora.

Y el rechazo es `410 OTP_EXPIRADO` con codigo propio, **no** el 410 generico: el generico diria "el
enlace expiro", y el enlace sigue vivo. El codigo explicito le dice a la mini-app que lo que vencio es
el codigo, y le deja ofrecer el reenvio. Un 410 generico para un caso que no es un 410 es una mentira
en la respuesta.



## 📦939 · La falla que no era del despliegue y el hold que no se podía limpiar

*23-oct-2026 · el smoke que miraba el token viejo · el forzado del hold · las filas hijas que quedaban*

### El 5c fallaba por el motivo equivocado

El humo de producción dio 14 comprobaciones, 1 falla y 3 avisos. La falla era el 5c: "El token de la
prueba NO resuelve :: HTTP 404 TOKEN_NOT_FOUND". La primera lectura fue "el despliegue rompió el
token". Era falsa. El guion del smoke era este:

1. `POST /internal/sign-requests` → 201, devuelve el token A.
2. `POST /internal/sign-requests/:id/notify-remote` **sin** `token` → el servicio emite el token B y,
   por el 3.4(c) ("cada reemisión se registra y deja sin efecto el token anterior"), **el token A
   muere**.
3. El 5c abre **el token A** → 404 TOKEN_NOT_FOUND.

El correo que sí salió llevaba el token B, y el token B servía. O sea: el check no comprobaba "el
enlace que recibe el firmante": comprobaba un enlace que **el propio script había invalidado dos
pasos antes**. La válvula ya existía y funcionaba: `notify-remote` acepta `token` en el body,
verifica que sea de esa solicitud (`tokenPerteneceA`) y lo reutiliza **sin rotar**. El humo no la
usaba. El arreglo estuvo en el script, no en el servicio: el token de la creación se calcula ANTES de
notificar y se manda en el body, así que la invitación sale con el mismo enlace que el check abre.

La regla: **antes de declarar "fallo del despliegue", comprobar que la cosa que el check mira siga
siendo la cosa que el servicio produjo**. Un check que falla porque la operación invalidó su propio
insumo es un check con el sujeto equivocado.

### El rastro de prueba que no se podía limpiar

El e2e dejó una fila en producción (id=12, SIGN-2026-427494, PENDING, 1 PDF) y
`limpiar-rastro-prueba.js --solo-firmas` se negó a borrarla: "1 firma(s) tienen deber legal de
conservación (hold)".

El hold venía de la **regla de retención, no de la ficha de la Empresa**. La ficha del servidor tiene
`conservacion_por_deber_legal = 0` (verificado el 24-oct-2026 con `panel-firmas.js --json`): no
levanta ningún hold. El hold lo trajo la **regla `CONTRATO_ELECTRONICO`**, la del 2.2.1.1.12 — el
contrato electrónico se conserva **sin término** — y el smoke cae en ella porque crea la solicitud
con `tipo_identificacion: 'OTROSI'`, que el catálogo resuelve a la categoría `CONTRATO_TRABAJO`.
O sea: el hold era el **más fuerte** de todos, no una bandera de la Empresa.

Eso no cambia la limpieza: `--forzar-hold` abre solo para filas que nunca tuvieron un acto y con el
hold automático (motivo `deber_legal_*`, actor `sistema`), y esa fila cumplía las dos. Pero el
recibo dice ahora la verdad de por qué se forzó, y no dice una cosa que no era.

`--forzar-hold` es la válvula, y solo se abre para filas que cumplen **dos** condiciones:

1. **Que nunca haya habido un acto.** La fila no puede estar en SIGNED / DUAL_FIRMADO / REJECTED /
   REVOKED / CANCELLED, ni tener documento firmado, hash de evidencia, constancia o PDF firmado.
2. **Que el hold sea el automático.** El motivo tiene que ser `deber_legal_*`, el actor `sistema`, y
   no puede haber un hold vigente en `gh_firma_holds` declarado por una persona.

Si una sola fila del rango falla alguna de las dos, **no se borra nada** (código 4): no hay limpieza
a medias. Una firma que sí ocurrió conserva su hold para siempre.

Y el forzamiento queda escrito en el recibo append-only (`gh_firma_purga_log` y
`gh_firma_purga_registro`), con quién lo hizo y por qué. El hold no se "libera" antes de borrar: la
fila desaparece dentro de la misma transacción que la borra, así que en ningún momento queda una firma
real sin su protección.

### Las filas hijas que quedaban

El script borraba tokens, eventos, sesiones y lotes, pero **no** `gh_firma_holds`: el historial de
los declares de conservación cuelga de la firma por `firma_id`. Al borrar la firma, el hold quedaba
en la base apuntando a una fila que ya no existía. Eso no es limpiar el rastro: es cambiar de rastro.

Las tablas que cuelgan de una fila hay que **enumerarlas del esquema**, no de la memoria: son
`gh_firma_eventos`, `gh_firma_sesiones`, `gh_firma_purga_lote`, `gh_firma_tokens`, `gh_firma_holds`,
`gh_firma_firmas_papel` y `gh_firma_purgadas` (esta última es la lápida: append-only, no se borra).

### Y un aserto que no mordía

El test que comprueba "los tokens también están borrados" usaba `firma.id`. El helper devuelve
`{signRequest, token, url_publica}`: `firma.id` era `undefined`, `better-sqlite3` lo ligaba como
`NULL`, el conteo salía 0 y el test pasaba **sin comprobar nada**. Ahora usa `firma.signRequest.id`. Un
test que pasa porque su bind es NULL no es un test: es la misma trampa del `undefined`, vestida de
test.



## 📦940 · La guarda que se comió al seed y la salida que no abre la puerta de par en par

*23-oct-2026 · la guarda de texto legal · el seed DEV · la salida con condición verificable*

### El choque

Del otro lado del repo, sin commitear, apareció una guarda de publicación: desde la v1.1, un texto
con corchetes o con marcas de borrador ("ACUERDO DEV", "PENDIENTE DE COMPLETAR") **no se publica**.
La guarda vive en el servicio (`agreement.js` → `textoLegal.js`) y es correcta: un texto legal a
medio llenar no se publica ni se firma.

El seed de desarrollo rompe contra ella, y no por casualidad: `scripts/seed-dev-acuerdo.js` siembra,
por definición, un texto que lleva la marca "ACUERDO DEV — NO LEGAL" a propósito, para que nadie lo
confunda con el texto legal. Las cuatro pruebas del seed que publican bajo una versión posterior a la
v1.0 quedaron rojas, y el `AppError` además se escapaba de `main()`: el script moría con una
excepción en vez de devolver un código de salida.

Las dos cosas son correctas. La guarda protege el camino legal; el seed siembra, por definición, un
texto que no es legal. El problema no era la guarda: era que **faltaba el punto de encuentro**.

### La salida: angosta, en el seed, y con condición verificable

La salida NO está en relajar la guarda, y tampoco en tocar los archivos del otro trabajo (que no se
tocan). Está en el seed, que escribe la fila él mismo —mismo hash, misma transición atómica de la
activa— cuando se cumplen **las dos** condiciones:

1. El ambiente no es producción (el bloque duro de arriba ya lo impide).
2. **TODA versión que hay en la base es una semilla DEV.**

La segunda es la que importa, y no es una suposición: se comprueba contra las filas. Si esa base
tiene un Acuerdo legal publicado —la v1.0 real y sellada del servidor—, la condición no se cumple y
**no hay salida**: el seed dice por qué y sale con código 1. O sea: si hay texto legal en la base, el
seed no puede dejar un texto marcado. El seed tampoco puede abrir la puerta a una base vacía por
accidente: una base vacía no es una base con texto legal, y ahí lo que se siembra es el fixture de
desarrollo, que es lo que la base espera.

La fila sembrada por el seed queda marcada con `metadata.dev_seed = true`. Esa marca es lo que
permite después distinguir "esto lo sembró el seed" de "esto es un Acuerdo real", y es la que hace
que la condición sea comprobable y no una promesa.

### Lo que NO se relajó

El camino legal sigue igual de duro: `agreementService.createVersion()` con un texto marcado y una
versión posterior a la v1.0 **sigue tirando** `TEXTO_LEGAL_CON_PLACEHOLDERS`, y hay un test que lo
comprueba. El bypass vive solo en el script de desarrollo, y solo se abre si la base es de
desarrollo.

### La red

Seis pruebas nuevas. Las dos que importan son las que cierran la puerta: una siembra una v1.0 legal
en la base y verifica que el seed se niegue (código 1) y que no quede ninguna fila nueva, y la otra
mete una semilla DEV **y** un Acuerdo legal para verificar que una sola versión legal en la base
cierra la salida. Un check que solo se puede abrir y no se puede cerrar no es un check: es una puerta
que no tiene marco.



## 📦941 · El reporte que dice qué falta, sin inventar nada

*23-oct-2026 · los bloqueantes de la respuesta 11A · la guarda de texto legal · el manifiesto de evidencias*

### El problema que se veía y el que no

Hasta ahora, la pregunta "¿el sistema ya puede publicar la v1.1 y aceptar la primera firma real?"
vivía únicamente en la cabeza del operador. Y no por descuido: la respuesta estaba repartida en
archivos sueltos —el texto de la v1.1, el Anexo de Nube, el Anexo de Encargo, la ficha de las
empresas, el inventario de retención, la configuración— y en datos que solo tiene el owner (NIT,
canal de datos, responsable, URL de la política). Reunirlos era trabajo de cada vez, y el error
fácil era uno: **rellenar el hueco con un valor plausible**.

Ese es el error que este trabajo se propone no cometer. `legal-readiness.json` es un inventario de
**evidencias**, y todas sus claves de datos están en `null`: cada campo se llena solo con una fecha,
un archivo o una huella. Un `null` no es un olvido: es un pendiente con nombre. Y
`src/services/readinessLegal.js` recorre ese manifiesto, los documentos reales del repo, el código
y la base, y devuelve **38 items**: 4 ok, 31 pendientes, 1 aviso, 2 que no aplican, con **19
bloqueantes** para el gate de publicación y la acción concreta que resolvería cada uno.

El reporte no publica, no firma, no enciende el D-02 y **no escribe en la base**: es una
fotografía. Se puede pedir por HTTP (`GET /internal/admin/readiness-legal`, con la key de operador)
o por consola (`node scripts/auditar-readiness-legal.js --gate=publicacion --json`), y **los dos
paths llaman al mismo servicio**: una lista de requisitos duplicada en dos archivos se
desactualiza sola, y un reporte que dice "está listo" cuando dejó de estarlo es peor que no
tener reporte.

### La guarda: un texto legal a medio llenar no se publica

En el otro extremo, `src/utils/textoLegal.js` mira un texto y dice si tiene corchetes o marcas de
borrador ("ACUERDO DEV", "PENDIENTE DE COMPLETAR", "Revisión profesional pendiente", "por
diligenciar"). La v1.0 queda fuera: está publicada y sellada, y sus fixtures de desarrollo la usan
tal cual. Desde la v1.1, `agreementService.createVersion()` **rechaza** el texto con
`TEXTO_LEGAL_CON_PLACEHOLDERS` antes de tocar la base, y `publicar-acuerdo-legal.js` hace la misma
comprobación antes de enviar nada. El texto que se publica no puede salir a medio llenar, y el
código que lo publica dice por qué no.

### Lo que el reporte dice hoy

Con lo que hay en el repo ahora, el gate de publicación **NO está listo**, y el reporte lo dice sin
suavizar: falta el texto de la v1.1 (y por tanto su huella en el manifiesto), la URL del Anexo de
Encargo, la URL de la política de tratamiento, la persona y el canal de protección de datos, el
responsable y su acta, y el NIT del Encargado. El Anexo de Nube tiene 53 placeholders y una marca
prohibida; el Anexo de Encargo, una. Faltan las pruebas en el ambiente real de la 9A, la 10.4 y el
D-03, y las tablas de excepciones (migraciones 035 y 036) no están en esta base.

Eso no es un dato pessimisticista: es la lista de trabajo, escrita con lo que falta y con quién
falta.



## 📦944 · La v1.1 deja de estar bloqueada: los campos del sistema y el sello de versión

*24-oct-2026 · la guarda de texto legal · los campos que registra el sistema · el empalme de la v1.1*

### Lo que el empalme contaba y lo que la guarda bloqueaba

El empalme de la v1.1 reportaba nueve corchetes: **cinco huecos** (los del abogado, en el 1.5,
el 10.1 y el 10.7(b)) y **cuatro más**. Los cuatro ya venían en la v1.0 y están en el bloque de
Manifestación de Voluntad:

```
Fecha y hora de aceptación: [registrada por el sistema]
Versión del Acuerdo aceptada: [registrada por el sistema]
Huella digital del texto: [registrada por el sistema]
Firma del Trabajador: [registrada por el sistema]
```

La guarda de publicación (`src/utils/textoLegal.js`) contaba **los nueve** y rechazaba el texto:
`analizarTextoLegal` devolvía `ok: false` con cuatro huecos que nadie podía llenar. O sea: la
v1.1 no se podía publicar ni con los cinco datos listos, y el bloqueo no venía de un dato
faltante sino de una regla que no entendía la diferencia entre "falta esto" y "esto lo pone el
sistema".

### Lo que dice el código, medido

Antes de tocar nada se comprobó qué pasa con esos cuatro campos en runtime:

- **El sistema no los sustituye en el texto que ve el trabajador.** Las únicas apariciones de
  `[registrada por el sistema]` en todo el `firma-service` son el fixture y el test;
  `web/firma/app.js:650` pinta `acuerdo.texto` tal cual (`box.textContent = acuerdo.texto;`).
- **Los valores sí existen, pero en otro lado**: la base de datos y la constancia PDF
  (`src/services/pdfGen.js:696-704`: "Versión del acuerdo", "Aceptado el", "Hash del acuerdo").
- **La v1.0 ya está publicada, sellada y viva en producción con esos cuatro dentro** (la guarda no
  le aplica a la v1.0). El trabajador que acepte el Acuerdo hoy ve ese texto.
- **El Anexo de Nube —el documento que sí se firma— no usa esa fórmula**: sus 53 corchetes son
  huecos, y después del cambio siguen siendo 53 huecos (`huecos.total: 53`, `sistema.total: 0`).

### La salida: el texto legal manda, el código se ajusta

El texto legal es el que manda. La v1.0 sellada ya usa esa fórmula, así que la regla del código
era más estricta que el texto. `src/utils/textoLegal.js` ahora conoce **un** campo del sistema,
`[registrada por el sistema]`, y lo clasifica aparte: no es un hueco, no bloquea, **pero se
lista**. El conteo quedó partido en dos en todos los consumidores:

| | qué es | bloquea |
|---|---|---|
| `huecos` | lo que alguien tiene que llenar | sí |
| `sistema` | lo que registra el sistema al firmar | no |

Y la excepción es de **contenido exacto**: `[registrada por la empresa]` o `[registrada por el
sistema más adelante]` siguen siendo huecos y bloquean. Hay tests para esas variantes, porque
una excepción de guarda sin la prueba de que sigue bloqueando es un agujero, no una excepción.

### La trampa que apareció por el camino

El empalme (`scripts/empalmar-acuerdo-v1.1.js`) **tenía su propia copia del patrón** de
placeholders. Si se hubiera arreglado solo el módulo compartido, el script habría salido con
código 0 —el texto ya sin huecos— mientras su reporte seguía diciendo "9 placeholders": un check
que no muerde y un reporte mintiendo. La copia se borró: el empalme ahora **importa** la regla
(`buscarPlaceholders`, `esPlaceholderDelSistema`) y su control de consistencia compara las dos
cuentas, las de todas las ocurrencias y las de los huecos.

El reporte nuevo dice las dos cosas, sin fundirlas:

```
PLACEHOLDERS DEL TEXTO RESULTANTE (9 ocurrencias: 5 huecos por llenar y 4 campos del sistema)

Huecos que hay que llenar (traen el texto final de la v1.1):
  - [URL]  ->  numeral 1.5 (linea 35)
  ...

Campos que registra el sistema (ya venían en la v1.0; no son huecos y NO bloquean):
  - [registrada por el sistema]  ->  MANIFESTACIÓN DE VOLUNTAD (linea 498)
  ...
```

### El segundo bloqueo: el texto seguía diciendo «v1.0»

Con los cinco huecos llenos, la v1.1 **todavía no se publicaba**. El motivo era otro, y no
era un dato que nadie tuviera: el texto que armaba el empalme seguía nombrando la versión
equivocada, en **dos** lugares:

```
L4    Versión del Acuerdo: v1.0
L620  …mecanismo de firma electrónica de K+AIR, versión v1.0, que se me ha presentado en
```

El primero es la cláusula que el propio readiness exige (`readinessLegal.analizarAcuerdo`
busca `Versión del Acuerdo: v1.1`) → el texto salía con `faltan: [{id: "version"}]` y
`ok: false`. El segundo es el bloque de Manifestación de Voluntad, donde el trabajador
declara qué versión acepta.

O sea: **el check existía desde el 📦941 y mordía**; lo que faltaba era correr la cadena
completa (empalme → guarda → readiness) y no las partes por separado. Con los cinco datos
puestos y el texto todavía en «v1.0», la primera firma real seguía bloqueada.

### La salida: el sello de versión

El Acuerdo nombra su versión en dos lugares y los dos tienen que decir la misma. El sello
**no va en el mapa de cambios** (ese mapa es el texto del abogado, copiado íntegro del
`.txt` de la respuesta 11A): es una **propiedad de la versión**, y lo aplica el script
tomándola del campo `version` del propio JSON.

Las reglas son estrictas a propósito:

| Regla | Por qué |
|---|---|
| Tiene que haber **exactamente una** mención en el encabezado | si hay dos, no se sabe cuál es la buena; si no hay ninguna, el texto no dice su versión |
| Tiene que haber **exactamente una** mención en la Manifestación | ídem, y es la que el trabajador lee |
| Las dos tienen que **decir lo mismo** | un texto que se contradice a sí mismo no se puede sellar |
| El JSON tiene que **declarar** la versión | sin eso no se sabe qué hay que sellar |
| Después de sellar se **vuelve a verificar** | un sello mal escrito es un texto que miente |

La última regla se pagó sola: durante la implementación, el sello producía `vv1.1` (la "v"
estaba dos veces) y el propio check lo cazó. Un sello que no se verifica es un sello que
miente.

Resultado: con los cinco huecos llenos, el empalme escribe el archivo (código 0), la guarda
lo deja pasar y **el readiness dice `ok: true`, `faltan: []`**. Es la primera vez que el
texto de la v1.1 queda armable y publicable.

### Los cinco datos del owner: en un archivo aparte

Los cinco corchetes que dejó el texto del abogado los llena el owner, no el abogado. La
primera tentación era rellenarlos en el mapa de cambios, pero ese mapa tiene una garantía
escrita y probada: **cada texto aparece LITERAL en el `.txt` de la respuesta 11A**
(`tests/scripts/empalmar-acuerdo-v1.1.test.js`). Rellenarlos ahí la habría roto, y el mapa
quedaría con texto que el abogado nunca escribió.

Así que los datos van en su propio archivo —`scripts/fixtures/acuerdo-v1.1-datos.json`— y el
empalme los sustituye con las mismas reglas estrictas del sello: cada placeholder tiene que
aparecer **exactamente una vez**, el valor no puede traer corchetes (sería otro placeholder) y
al terminar no puede quedar ningún hueco. Si algo falla, el script se niega (código 3) y no
escribe nada.

| Placeholder | Valor (owner, 24-oct-2026) |
|---|---|
| `[URL]` (1.5) | `https://kair.fyi/anexo-encargo.html` |
| `[ciudad, país]` (10.1) | `Barranquilla, Colombia` |
| `[interno, a cargo de … / provisto por …]` (10.1) | `a cargo de Gesstiar S.A.S., de forma interna, sin proveedor externo` |
| `[correo o URL]` (10.7(b)) | `privacidad.kair@gmail.com` |
| `[nombre o cargo]` (10.7(b)) | `Cargo Representante Legal de Gesstiar` |

### El canal, en un solo lugar

El canal de protección de datos estaba en tres sitios distintos: el `.env` del servidor
(`privacidad@k-air.com`), el default de `config.js` (`privacidad.kair@gmail.com`) y el
manifiesto (`null`). El readiness comparaba el configurado contra el documentado y por eso
decía *"El canal configurado y el documentado no coinciden"*. Ahora los cinco sitios dicen lo
mismo: `.env` (local y servidor), `config.js`, `.env.example`, manifiesto y el texto del
10.7(b).

### El texto armado no se commitea antes de la aprobación

`scripts/fixtures/acuerdo-v1.1.txt` es la versión que se firma. Salió del empalme (38 969
bytes, SHA-256 `a88e41af…0b7bc5`) y está en `.gitignore`: sale de ahí solo cuando el abogado
lo apruebe, y ese momento queda visible en el diff. Mientras tanto `publicado` sigue en
`false` en el manifiesto y `v1_1_fecha` en `null`.

### Lo que quedó verificado

- Con los cinco datos del owner, el empalme **escribe** el archivo (código 0), la guarda lo deja
  pasar y el readiness del texto dice `ok: true`, `faltan: []`. Sin los datos, sale con código 2
  y no escribe nada.
- El sello tiene sus propias pruebas de negativa: sin versión en el texto, con el encabezado y
  la Manifestación en desacuerdo, sin `version` en el JSON, y con la versión del JSON distinta
  de la que se está armando → el script se niega (código 3) en los cuatro casos.
- La sustitución de los datos también: placeholder que no aparece, placeholder que aparece
  cuatro veces, valor con corchetes, y huecos que quedan sin llenar → el script se niega en los
  cuatro casos.
- `node --check` en los cinco archivos tocados; suite completa **1705 tests · 1703 pass · 0 fail ·
  2 skipped** (28 tests nuevos: 11 del módulo compartido, 3 de la guarda, 14 del empalme).
- El readiness del gate de publicación pasó de **4 ok / 31 pendientes / 19 bloqueantes** a
  **9 ok / 26 pendientes / 13 bloqueantes** (`texto_v1_1`, `hash_v1_1` y `canal_datos`}.
- La v1.0 sellada no se tocó: su huella sigue siendo `52a490a4…10c04`.

### Lo que entra en este mismo commit

Este paquete se commitéa **junto con el 📦945** (`src/utils/textoLegal.js` y
`src/services/readinessLegal.js` quedan tocados por los dos en las mismas líneas; separarlos
por hunks sería frágil). Además del texto de la v1.1 y la guarda, este commit trae:

- **El NIT de Gesstiar S.A.S. (`900987987`)** en el manifiesto (`encargado.nit`) y en los seis
  documentos (`legal/` y `sitio/`): política, términos y Anexo de Encargo. Con eso el
  aviso "por diligenciar" quedó en **cero** y el ítem `nit_encargado` del readiness pasó a
  `ok`. El NIT va **tal como lo dió el owner** (nueve dígitos base, sin dígito de
  verificación): no se completa con datos que nadie confirmó.
- **Los cinco datos del owner** en `scripts/fixtures/acuerdo-v1.1-datos.json`. El texto armado
  (38 969 bytes, sha256 `a88e41af…b7bc5`) **no entra al repo**: `.gitignore` deja
  `scripts/fixtures/acuerdo-v1.1.txt` fuera hasta que el abogado apruebe la v1.1.
- El **fix del readiness** (§945): los checks de cláusulas leían el HTML crudo y no veían
  las cláusulas del Anexo de Nube porque están escritas con entidades HTML.
## 📦945 · El readiness leía el HTML crudo y no veía las cláusulas del Anexo de Nube

> **Este paquete se commitéa con el 📦944**, no aparte: los dos tocan
> `src/utils/textoLegal.js` y `src/services/readinessLegal.js` en las mismas líneas y
> separarlos por hunks sería frágil. La número de paquete se conserva para la
> bitácora.

### El bug

`analizarAnexoNube` y `analizarAnexoEncargo` corrían sus checks de cláusulas sobre el
**archivo HTML crudo**. Los dos anexos están escritos con entidades (`d&iacute;as
h&aacute;biles`, `Auditor&iacute;a`, `supresi&oacute;n`, `Devoluci&oacute;n`, `20
a&ntilde;os`), y los patrones de las cláusulas buscan el texto con la letra:

```js
{ id: 'dos_dias', re: /dos\s*\(2\)\s*d[ií]as\s*h[aá]biles/i }
```

`"dos (2) d&iacute;as h&aacute;biles"` **no matchea**. El resultado medido: el Anexo de
Nube reportaba **6 cláusulas faltantes**, y **cuatro de ellas el documento sí las tiene**.
El check no estaba mirando el documento legal: estaba mirando el marcado.

### La corrección

El texto que firma el Titular es el **renderizado**, no el HTML. Ahora hay un
`_textoRenderizado()` que quita las etiquetas y resuelve las entidades (las que el repo
usa de verdad y las numéricas), y las cláusulas, los corchetes y los marcadores se leen
sobre ese texto. **El hash sigue siendo el del archivo, byte a byte**: la huella
identifica el documento, no su forma de marcado.

Medido sobre el Anexo de Nube real:

| | antes | después |
|---|---|---|
| cláusulas faltantes | 6 | **0** |
| `clausulasOk` | false | **true** |
| huecos | 53 | 53 (no se perdió ninguno) |
| hash | `f50ed32c…19628` | `f50ed32c…19628` (igual) |

> La tabla de arriba midió el modelo **con sus 53 huecos**. El 25-oct-2026 (📦954) el modelo se diligenció y su
> hash pasó a `5a2413b3…23f866`: la huella identifica el documento, y el documento cambió a propósito.

Las cuatro cláusulas que aparecían como faltantes —los veinte (20) años, los dos (2)
días hábiles, la devolución, la supresión y la auditoría— **estaban en el documento**.

### El segundo bug: un documento que dice "no firmar" podía estar `ok: true`

El aviso "NO FIRMAR HASTA COMPLETAR LOS DATOS" estaba en la lista de cláusulas
**requeridas** del Anexo de Nube, y ninguna marca del analizador legal lo reconocía. Las
dos cosas juntas producían una contradicción:

- con el aviso y sin huecos, el documento quedaba `ok: true` → **se podía publicar un
  documento que dice "no firmar"** (un check que no muerde en la dirección peligrosa);
- como el aviso era un requisito, **un documento final nunca podía quedar `ok`** → el
  ítem `documento_nube` bloqueaba la primera firma **para siempre**, porque el archivo
  del repo es el modelo y siempre tiene huecos.

Ahora el aviso es un **marcador** (`NO_FIRMAR`, en `src/utils/textoLegal.js`) y la
cláusula `banner` deja de ser un requisito permanente. La regla queda coherente en los
dos sentidos:

- **con datos pendientes, el documento tiene que advertirlo** (el aviso de no firmar o
  cualquier marca de borrador): si no, alguien lo diligencia a mano y se lleva un
  documento con huecos sin advertencia → el check reporta `aviso_sin_datos`;
- **sin datos pendientes, no puede llevar el aviso**: no se firma un documento que dice
  "no firmar" → el marcador lo bloquea.

El patrón vive **una sola vez**, en el módulo legal: el readiness lo pide con
`reDeMarcador('NO_FIRMAR')`, no con una copia del regex (la trampa 74).

### Verificación

- **12 tests nuevos**: 10 en `tests/readiness-documentos-html.test.js` (las entidades no
  esconden la cláusula; el texto plano y el HTML dan el MISMO resultado; el check muerde
  cuando la cláusula falta; la frase del aviso es una sola fuente; la regla del aviso en
  los dos sentidos; un documento que dice "no firmar" no se publica; el hash sigue siendo
  del archivo; los corchetes no se pierden) y 2 en `tests/readiness-legal.test.js`.
- Suite completa: **1717 tests · 1715 pass · 0 fail · 2 skipped**.
- `node --check` en los tres archivos; barrido de caracteres no latina limpio; EOL LF
  puro sin BOM en los cuatro.

### Lo que este paquete NO decide

El ítem `documento_nube` sigue en `pendiente`, y con razón: el modelo tiene 53 huecos.
Pero uno de ellos es una decisión de fondo que **no es del código**: si el archivo del
repo es el **modelo** (con los huecos por Empresa) o el **documento final** (diligenciado).
Hoy nadie diligencia el Anexo de Nube — el servicio nunca lo lee — y los tres huecos
por-Empresa (`[EMPRESA]`, su NIT y su representante) no tienen dueño. Eso es el punto 7,
y lo tiene que decidir el owner con el abogado.

## 📦946 · El NIT de Gesstiar S.A.S. y el dominio kair.fyi en los documentos publicados

*24-oct-2026 · la rama `gh-pages` · el CNAME · el NIT en los seis documentos*

Este es el commit de la **rama `gh-pages`** (la del sitio publicado), no de `Dev`. En `Dev` el
NIT entra dentro del 📦944; aquí es donde el documento **publicado** cambia.

### Los dos cambios

- **El `CNAME`** (9 bytes: `kair.fyi`): es lo que le faltaba a GitHub Pages para verificar el
  dominio. Sin el `CNAME` commiteado en la rama publicada, la página servía en
  `reignaj640.github.io` y `kair.fyi` nunca tendría certificado.
- **El NIT de Gesstiar S.A.S.** en los tres documentos del sitio (`anexo-encargo.html`,
  `privacidad.html`, `terminos.html`): `NIT 900987987` y `Datos de contacto:
  privacidad.kair@gmail.com`. En el sitio publicado ya no queda ningún "por diligenciar".

### El estado medido (no supuesto)

- `kair.fyi` resuelve a `185.199.108-111.153` (las cuatro IP de GitHub Pages): **DNS listo**.
- `http://kair.fyi/` responde **200**.
- `https://kair.fyi/` daba **error de certificado**: GitHub Pages aún no había verificado
  el dominio. La verificación se dispara con el `CNAME` commiteado; el certificado sale en
  minutos, no en días.
- El registro `firma.kair.fyi` (túnel `kair-firma`) **no se toca**: es otro nombre y otro
  destino.

### Lo que sigue sin dueño

En el manifiesto siguen en `null`, y por eso el `partes_encargado` y el banner del Anexo de
Nube no pueden quedar listos: `encargado.representante_legal`, `encargado.acta_designacion`,
`encargado.url_politica` y `encargado.url_anexo_encargo`. Ninguno se rellena con un ejemplo.

## 📦947 · El check pedía una migración que ya estaba aplicada

*24-oct-2026 · el readiness en el servidor · el nombre de la tabla de solicitudes del Titular*

### Lo que dijo el servidor

El despliegue del 24-oct-2026 (el commit `f26f8bc1`) terminó bien: los tres hashes en
disco coincidieron con los del commit, el servicio arrancó y el journal mostró
`"No hay migraciones pendientes","total":40`. Pero el readiness del servidor sacaba
**doce bloqueantes**, y entre ellos estaba uno que no podía ser cierto:

```
[pqrs] Tabla de solicitudes del Titular
    Falta la tabla de solicitudes del Titular.
    -> Aplicar las migraciones 028/029.
```

El journal de ese mismo arranque decía, línea por línea, que **028 y 029 ya estaban
aplicadas**. El reporte pedía aplicar unas migraciones que no había que aplicar: el
check no podía pasar nunca, y bloqueaba los dos gates.

### La causa, contrastada con el SQL

La migración 028 crea `gh_solicitudes_titular` — **sin el prefijo `firma_`**, a
propósito: esa tabla no cuelga de ninguna firma, y por eso la 5B (la supresión) no
la alcanza. El check buscaba `gh_firma_solicitudes_titular`, un nombre que **no
aparece en ninguna migración**. Los otros cuatro nombres del bloque
(`gh_firma_medios_trabajador`, `gh_firma_firmas_papel`,
`gh_firma_excepciones_habilitacion`, `gh_firma_excepciones_habilitacion_eventos`) sí
coincidían con sus migraciones (032 y 035); el quinto no.

La prueba no es la lectura del código: el test nuevo aplica el **SQL real** de la
migración 028 en una base en memoria y exige que el check vea la tabla. Con el
nombre viejo el test falla y `tabla_solicitudes` queda en los pendientes; con el
nombre correcto pasa.

### La segunda corrección: la acción que mandaba a hacer algo inútil

El ítem `hash_v1_1` ("Huella del texto registrada en el manifiesto") decía, cuando
faltaba el archivo de la v1.1:

> Calcular el SHA-256 del texto aprobado y registrarlo en legal-readiness.json.

La huella **ya estaba** en el manifiesto (`a88e41af…b7bc5`): lo que faltaba era el
archivo aprobado, que no entra al servidor hasta que el abogado apruebe el texto.
La acción mandaba al operador a registrar algo ya registrado.

Ahora la acción dice lo que falta, y el detalle sigue diciendo la verdad. Lo mismo
con la tabla: la acción pasó de "Aplicar las migraciones 028/029" a "Aplicar la
migración 028, que crea la tabla gh_solicitudes_titular".

### Verificación

- **2 tests nuevos** en `tests/readiness-legal.test.js`: uno aplica el SQL de la 028 y
  exige que el check vea la tabla; el otro exige que la acción no mande a registrar
  una huella que ya está puesta.
- **Mutación comprobada**: con el nombre viejo el primer test falla
  (`tabla_solicitudes` en los pendientes). Un test que no falla cuando se rompe el
  código no está probando nada.
- Suite completa: **1719 tests · 1717 pass · 0 fail · 2 skipped**.
- `node --check` en los dos archivos; barrido de caracteres no latina limpio; EOL LF
  puro sin BOM.

### Lo que este paquete NO hace

No publica la v1.1 ni los documentos finales: eso sigue esperando la aprobación del
abogado y las URLs (`encargado.url_politica`, `encargado.url_anexo_encargo`). Y el
Anexo de Nube sigue con sus 53 huecos: eso es el punto 7, y no es del código.

## 📦️948 · El Anexo de Encargo del servicio en la nube y las URLs del punto 3

*24-oct-2026 · el punto 3 cerrado · el Anexo de Encargo nuevo (reemplazo) · la politica del Encargado*

### Lo que habia

El punto 3 era "URLs del Anexo y de la política". La parte (a) —el DNS, el `CNAME` y el certificado—
ya estaba hecha y verificada. Faltaban (b) publicar los documentos y (c) declarar las URLs en el
manifiesto, y (c) no se puede hacer antes que (b): sellar una URL que todavía no sirve el
documento hace que el Acuerdo apunte a algo que no existe.

Al medir (b) apareció la sorpresa: **el Anexo de Encargo del repo era el de la app de
escritorio** (base de datos local en los equipos del cliente, control de acceso por cuenta de
Windows, Google Calendar, jsDelivr) y el Anexo de Nube no estaba en `sitio/`. Los dos
documentos describían un producto que ya no es el que se firma.

### Los tres documentos

- **El Anexo de Encargo nuevo** (`legal/anexo-encargo.html`, y su copia en `sitio/`): describe
  el `firma-service` —servicio en la nube— con las medidas que el código tiene de verdad (huella
  con sal, un solo token vigente por solicitud, OTP a los 600 segundos, bitácora de auditoría que
  no se altera, 48 horas de incidentes, dos días hábiles de traslado de PQRS, veinte años de
  custodia). Trae las cinco cláusulas que el checker exige y que el documento viejo no tenía: la
  remisión al Anexo de Nube, la **sustitución** (no un otrosí: la decisión del 24-oct fue
  (b) reemplazo), el art. 2.2.4.6.13, los veinte años y el servicio en la nube.
- **El Anexo de Nube**, copiado a `sitio/` y por fin en el menu del sitio. Sigue siendo el modelo
  v1.0 con sus 53 huecos y su aviso: diligenciarlo es el punto 7.
- **La política de tratamiento del Encargado** (`politica-firma.html`, nueva): la del **servicio
  de firma**, no la de la app. La que estaba publicada (`privacidad.html`) habla de conectar la
  cuenta de Google y de los tokens en el equipo: es de otro producto.

### El nudo que casi se pasa por alto

El `url_politica` del manifiesto se iba a llenar con `https://kair.fyi/privacidad.html`, que era
la decisión que estaba escrita. Al leer esa página resultó que es la política de la **app de
escritorio**: describe la conexión con Google, los tokens guardados en el equipo del usuario y
la revocación de esos tokens. Sellar esa URL como "la política de tratamiento" del Encargado
del servicio de firma habría sido **un sello falso**: el Acuerdo de la nube habría remitido a
un documento que no describe ese servicio.

El texto aprobado del Acuerdo (la v1.0, sellada) no obliga a esto: el 1.2 y el 10.7 remiten a la
política de la **Empresa** (la Responsable), no a la del Encargado. La del Encargado es un
documento propio, y por eso se redactó y se publicó aparte.

### El check del otrosí, que no admitía la sustitución

`REQUERIDOS_ENCARGO` exigía una cláusula de otrosí. Con la decisión (b) no hay otrosí: hay
sustitución, y un documento que no lleva la cláusula exigida no puede pasar un check.
El ítem ahora acepta **las dos redacciones** (`otros[ií]` o `sustitu`), porque son dos formas de
la misma cláusula y el requirement no es "otrosí" sino "que el documento diga cómo se
relaciona con el Anexo anterior".

### Verificación

- **3 tests nuevos**: la redacción de sustitución pasa; el Anexo de Encargo **real del repo** trae
  las cinco cláusulas; y las URLs del manifiesto apuntan a archivos que **existen en `sitio/`**.
  Ese último es el que ata el sello al documento: una URL que no sirve el archivo es un sello
  falso.
- Las tres URLs se **verificaron por HTTP** (200 y el contenido esperado) **antes** de sellarlas
  en el manifiesto, no después.
- Suite completa: **1722 tests · 1720 pass · 0 fail · 2 skipped**.
- El documento nuevo conserva la marca de revisión profesional pendiente: **lo redactó el
  modelo, no un abogado**, y quitar esa marca sin la revisión del abogado sería afirmar algo
  falso. Por eso el ítem `documento_encargo` sigue en pendiente y bloqueando la primera firma.

### Lo que este paquete NO cierra

El punto 7 (diligenciar el Anexo de Nube) y el punto 11 (la firma del Anexo de Encargo nuevo, que
necesita al abogado) siguen abiertos. El punto 3 era el de las URLs, y esas ya son verdad.

## 📦️949 · El acta de designación no era una obligación legal

*24-oct-2026 · el punto 5 · la designación de la persona o área · el acta que la ley no pide*

### Lo que pedía el check

El ítem `responsable_datos` del readiness exigía **dos** cosas: la persona o el área responsable de la
protección de datos **y** la referencia del acta de designación. Con la primera ya declarada (el cargo
del Representante Legal de Gesstiar) el ítem seguía en `pendiente`, y con él se bloqueaba la primera
firma.

El origen de la segunda condición era una línea de la respuesta 11A del abogado: *"Lo que debe
definir el owner antes de publicar: persona o área (con acta de designación), canal que alguien
atienda..."*.

### Lo que dice la norma

La norma que el check citaba es el **art. 2.2.2.25.4.4 del Decreto 1074 de 2015** (que reproduce el
art. 23 del Decreto 1377 de 2013): *"Todo Responsable y Encargado deberá designar a una persona o área
que asuma la función de protección de datos personales, que dará trámite a las solicitudes de los
Titulares..."*. Lo que exige es **designar**. Nada más.

Para responder si el acta formaba parte de ese "designar", se leyó la **Resolución 384 de 2026** de la
Secretaría Jurídica Distrital, que cita a la SIC: *"la Superintendencia de Industria y Comercio ha
precisado que la Ley Estatutaria 1581 de 2012 y sus normas reglamentarias no establecen un
procedimiento específico para la designación, ni determinan una profesión, tipo de vinculación o
dependencia particular..."*. Y esa misma resolución designa con una **Resolución**, no con un acta.

El texto aprobado del Acuerdo tampoco pide acta: el 10.7(b) final dice que la Empresa *"designa una
persona o área"* y que *"la persona o área responsable es [nombre o cargo]"*. La condición del acta
nunca llegó al texto final: era solo una nota de la lista de pendientes del Exchange.

### La decisión

Se quitó el acta del requisito bloqueante. El campo `acta_designacion` desaparece del manifiesto y el
ítem depende ya solo de la designación. La forma de documentarla es la **declaración pública**: el
Anexo de Encargo y la política dicen quién asume la función, con la cita de las dos normas, y ese
texto lo puede verificar un tercero sin pedirle nada a nadie. Un acta interna no se le puede pedir a
un tercero; una declaración publicada, sí.

### Los cuatro documentos

- `legal/anexo-encargo.html` y `sitio/anexo-encargo.html` (19 381 B, idénticos): el párrafo en el
  capítulo 1, el dato en el capítulo 11 y el art. 23 del Decreto 1377 de 2013 en la lista de normas.
- `legal/politica-firma.html` y `sitio/politica-firma.html` (10 366 B, idénticos): el párrafo en el
  capítulo 1 y la cita de las dos normas en el capítulo 7 (derechos del titular), que es donde el
  art. 23 aplica de verdad.

### Verificación

- **2 tests nuevos**: uno afirma que con solo la designación el ítem queda `ok` (y que **sin**
  designación sigue en `pendiente`), y otro ata el manifiesto real: si alguien vuelve a meter
  `acta_designacion` en `legal-readiness.json`, el test falla.
- **Mutación comprobada por los dos lados**: reintroducir el acta en el código (`&& !!_texto(enc.acta_designacion)`)
  rompe el primer test, y reintroducir el campo en el manifiesto rompe el segundo. Un check que se
  afloja sin que nada lo detecte es un check que ya no muerde.
- El reporte local: el ítem `responsable_datos` pasó de `pendiente` a `ok` — *"Persona o área
  designada: Cargo Representante Legal de Gesstiar."*
- Suite completa: **1724 tests · 1722 pass · 0 fail · 2 skipped** (antes 1722/1720/0/2: los dos
  tests nuevos son los de este paquete).
- Barrido de caracteres no latinos: limpio en los once archivos del paquete.

### Lo que este paquete NO cierra

Sigue faltando el **nombre** del representante legal de Gesstiar: con el cargo, la designación legal
está hecha; con el nombre, además, la identificación completa del Encargado en el Anexo de Nube
(`partes_encargado`). Ese nombre es del owner.

## 📦️950 · El nombre del representante legal y el canal único de PQRS

*24-oct-2026 · los puntos 2 y 6 · los datos que faltaban del owner · tres ítems que pasan a ok*

### Los datos

El owner respondió lo que faltaba del punto 2 y del punto 6 el 24-oct-2026 (18:57): el representante
legal de Gesstiar es **Javier Robles Fontalvo**, el canal único de PQRS es **adminkair@gmail.com** y el
responsable de PQRS es **Javier Robles Fontalvo**.

### Los cuatro campos del manifiesto

`encargado.representante_legal` (estaba en `null`), `encargado.responsable_datos` (que decía solo el cargo
"Cargo Representante Legal de Gesstiar" y ahora lleva el nombre), `pqrs.canal` y `pqrs.responsable` (los
dos en `null`).

### Los documentos

El nombre aparece en los cuatro documentos públicos —el Anexo de Encargo y la Política del Encargado, en
`legal/` y en `sitio/`— y los dos pares quedaron **idénticos byte a byte**.

### El canal se publica, no solo se declara

Un canal "único" que solo existe en un JSON interno no es verificable: el titular no lo ve. Por eso el
canal de PQRS **y su responsable** se imprimen en el Anexo de Encargo (§9) y en la Política (§7), y un test
comprueba que el valor del manifiesto aparece en `sitio/soporte.html`, `sitio/anexo-encargo.html` y
`sitio/politica-firma.html`.

### La aclaración que evitó una trampa

El correo `asepluscaribesas@gmail.com` —que estaba anotado en el tablero como el canal de PQRS del
servidor— es el de **ASEPLUS**, la empresa que remite las remisiones médicas (`Portear/`). **No** es un
canal de PQRS de K+AIR. Confirmarlo evitó declarar dos canales y llamar "único" a una cosa que son dos.

### Verificación

- **3 tests nuevos**: el manifiesto real declara los cuatro campos; con ellos los ítems `partes_encargado`
  y `canal_pqrs` quedan `ok`; y el canal declarado aparece en los tres documentos publicados.
- **Mutación comprobada por los tres lados**: sin representante legal, con otro canal o sin responsable de
  PQRS, los tests se rompen.
- Suite completa: **1727 tests · 1725 pass · 0 fail · 2 skipped** (antes 1724/1722/0/2).
- **Efecto medido en el readiness local**: tres ítems pasaron de `pendiente` a `ok` — `responsable_datos`
  (con el nombre), `partes_encargado` (*"NIT, representante y domicilio declarados"*) y `canal_pqrs`
  (*"Canal y responsable declarados"*).

### Lo que este paquete NO cierra

El texto de la v1.1 que va al abogado sigue diciendo **"Cargo Representante Legal de Gesstiar"**, no el
nombre: la designación por cargo cumple la norma (art. 2.2.2.25.4.4 del Decreto 1074 de 2015), y cambiarlo
obliga a re-empalmar el texto y a re-sellar su huella, así que el owner decide si lo quiere así. El Anexo
de Nube sigue siendo el modelo con sus 53 huecos (punto 7). Y este paquete está commiteado
(`8031c573`) y pusheado.

## 📦️954 · El Anexo de Nube: el modelo va diligenciado y el check deja de pedir lo imposible

*25-oct-2026 · el punto 7 · la decisión de fondo · el DPA de Cloudflare verificado*

### La pregunta de fondo

El punto 7 era "el Anexo de Nube", con una pregunta de fondo abierta: **¿el archivo del repo es el MODELO
o el DOCUMENTO FINAL?**

La respuesta es **modelo**, y no es una preferencia: es lo que dice el texto que escribió el abogado
(*"Este documento es un modelo del Anexo de Nube… se diligencia por cada Empresa que firme"*) y lo que
soporta el código:

- El §4 del modelo tiene **tres campos de la parte responsable** (nombre, NIT y representante legal de la
  Empresa): cambian en cada copia, no se pueden diligenciar en el repo.
- El aviso del documento dice que no se firma hasta que se complete la lista del bloque de pendientes.
- El servicio guarda `anexo_nube_firmado_at` **por Empresa**, y el manifiesto tiene un bloque `anexo_nube`
  con firmado, fecha, versión, hash y evidencia.

Lo que se firma, entonces, es **la copia diligenciada** que cada Empresa recibe del modelo. El archivo del
repo es la plantilla.

### El bug: el check pedía lo imposible

`documento_nube` exigía *"sin placeholders"*: cero corchetes. En un modelo por-Empresa eso **no puede pasar
nunca**, porque los tres campos de la Empresa son huecos por diseño. El pendiente le pedía al operador
"quitar todos los corchetes" y daba por hecho que eso era posible, cuando no lo era: era un bloqueo
permanente en el primer gate, y el punto 7 no se podía cerrar por más que se trabajara.

### La solución: una tercera clase de placeholders

En `textoLegal.js` hay ahora una **tercera clase** de placeholder, junto a los que registra el sistema:

| clase | quién lo llena | bloquea |
|---|---|---|
| hueco | alguien tiene que diligenciarlo | sí |
| campo que registra el sistema | el sistema, al firmar | no |
| **campo que diligencia la Empresa** | cada Empresa, en la copia que firma | no |

Son tres, de **contenido exacto** (`nombre de la Empresa`, `NIT de la Empresa`, `representante legal de la
Empresa`): cualquier variación sigue contando como hueco y bloquea. La excepción la aplica **solo el Anexo
de Nube** —el módulo legal dice cuáles son y el consumidor decide dónde— para que la v1.1 y el Anexo de
Encargo no cambien de comportamiento.

Y el analizador distingue dos estados: `ok` sigue significando *"este archivo sirve tal cual como el
documento que se firma"* (cero marcadores: un documento que dice "no firmar" no se publica), y `modeloOk`
significa *"este archivo sirve como modelo"* (todas las cláusulas y ningún dato del Encargado pendiente). El
aviso de "no firmar" es parte de la naturaleza de un modelo y no lo penaliza.

### El modelo, diligenciado

De 53 huecos (20 distintos) a **10** (10 distintos):

| | antes | después |
|---|---|---|
| huecos | 53 (20 distintos) | **10** (10 distintos) |
| los diligencia la Empresa | 3 (sin nombre) | **3** (con nombre; no bloquean) |
| dependen del owner | 50 | **7** |
| NIT de Gesstiar | `[ ]` | 900987987 |
| representante de Gesstiar | `[ ]` | Javier Robles Fontalvo, Representante Legal |
| ciudad y país | `[ciudad, país]` | Barranquilla, Colombia |
| respaldos / monitoreo / soporte | `[frecuencia, retención, cifrado, responsable]`… | a cargo de Gesstiar S.A.S., de forma interna, sin proveedor externo |
| subencargados | 5 filas (3 de ejemplo) | **2**: Cloudflare y Google |
| canal de derechos | `[correo/URL]` | privacidad.kair@gmail.com |
| responsable | `[nombre/cargo]` | Javier Robles Fontalvo |
| informe de auditoría | `[SOC 2 / ISO 27001 / propio]` | SOC 2 Tipo II, ISO/IEC 27001 e ISO/IEC 27701 de Cloudflare |
| plazo de incidentes | `[3] días hábiles` | cuarenta y ocho (48) horas, el mismo plazo de la Política |
| vigencia / terminación / versión | `[ ]` `[ ]` `[ ]` | desde la firma / al terminar el encargo / 1.0 |

Las tres filas de ejemplo (`[Respaldo]`, `[Monitoreo]`, `[Soporte]`) se fueron porque esos servicios los
presta el Encargado con su propio personal: no hay proveedor externo, luego no hay subencargado. Y el aviso
final pasó de "entra como otrosí" a "**sustituye**", que es lo que dice el Anexo de Encargo nuevo (📦948).

### Cloudflare: el DPA verificado en la fuente oficial

El bloque `subencargados.cloudflare` del manifiesto estaba en `false`/`null` (punto 8). Se llenó con lo que
dice la fuente oficial ([Data Processing Addendum](https://www.cloudflare.com/cloudflare-customer-dpa/),
v6.4, del 3 de abril de 2026):

- El DPA **forma parte del acuerdo de suscripción** y aplica **a los planes enterprise y self-serve**: no
  hay que migrar de plan.
- El apartado **3.i** obliga a devolver o eliminar los datos personales al terminar el acuerdo o el
  servicio.
- El apartado **5.2** habilita la auditoría mediante un informe de un auditor externo independiente de no
  más de trece (13) meses.
- El Anexo 2 declara ISO/IEC 27001, ISO/IEC 27701, PCI DSS L1 y SOC 2 Tipo II.

Con eso, `cloudflare_dpa` quedó en **ok**.

### Lo que sigue abierto (y es del owner)

Siete huecos, en cuatro datos:

| dato | por qué falta |
|---|---|
| tipo de cuenta de Google | decide si Google es subencargado o si el envío es transferencia internacional (art. 26 de la Ley 1581) |
| RTO y RPO | el respaldo es **manual**: hoy no hay cron, y sin copia automática no se puede declarar un RPO menor que el intervalo entre copias |
| plan de continuidad | no está declarado en ningún documento |
| plazo de supresión | el §6 lo exige y no está en el manifiesto ni en el config |

Y el bloqueo que ningún dato quita: **`firmado_nube`** (el Anexo de Nube firmado, con fecha, versión, hash y
evidencia). Ese lo firma la Empresa.

### La divergencia que nadie detectaba

`legal/anexo-nube-v1.0.html` y `sitio/anexo-nube-v1.0.html` **no eran el mismo archivo** (11 040 B contra
11 115 B): la versión de `legal/` no tenía el enlace a la Política en el menú. Los demás documentos sí se
mantenían idénticos byte a byte. Ahora los dos son el mismo archivo y hay un test que lo comprueba.

### Verificación

- **5 tests nuevos**: los tres campos de la Empresa no bloquean pero se listan; un hueco del owner sí
  bloquea; la excepción es de contenido exacto (un casi-exacto sigue bloqueando); el Anexo del repo es el
  modelo y le faltan solo datos del owner; los dos árboles son idénticos. Más dos del manifiesto: el DPA de
  Cloudflare y la seguridad física.
- **Mutación comprobada por los tres lados**: cambiar el texto de la excepción rompe 2 tests, volver
  `dpa: false` rompe 2, borrar `seguridad_fisica` rompe 1.
- Suite completa: **1735 tests · 1733 pass · 0 fail · 2 skipped** (antes 1727/1725/0/2).
- El pendiente ahora es accionable: *"Faltan 7 datos del owner (7 distintos): [RTO en horas] [RPO en horas]
  [plan de continuidad] [tipo de cuenta de Google]…"*, en vez de "quitar todos los corchetes".
- Dos ítems nuevos en **ok**: `cloudflare_dpa` y `seguridad_fisica` —este último existía en el manifiesto
  desde siempre y **ningún check lo leía**: un dato declarado que no bloqueaba nada.

### Lo que este paquete NO cierra

El punto 7 no se cierra entero: siguen el tipo de cuenta de Google, el RTO/RPO, el plan de continuidad y el
plazo de supresión (datos del owner), y la firma del Anexo de Nube por la Empresa. Lo que sí queda cerrado
es la **decisión de fondo**, el **modelo diligenciado**, el **check que ya no pide lo imposible** y el **DPA
de Cloudflare verificado**.

## 📦️955 · El paquete que no llevaba los documentos: el servidor reportaba huecos que no existían

*26-oct-2026 · el punto 7 y el despliegue · el tablero al día*

### Lo que el servidor decía y no era verdad

Al re-armar el tar de despliegue del 📦954 se encontró que `git archive` solo metía el service
(`src`, `web`, `scripts`, `package.json`, `package-lock.json`, `legal-readiness.json`). Pero
`readinessLegal.js` no lee los documentos legales de ahí:

```js
const SERVICE_ROOT = path.resolve(__dirname, '..', '..');
const REPO_ROOT = path.resolve(SERVICE_ROOT, '..');
const RUTAS_DEFAULT = {
  anexoNube: path.join(REPO_ROOT, 'legal', 'anexo-nube-v1.0.html'),
  anexoEncargo: path.join(REPO_ROOT, 'legal', 'anexo-encargo.html'),
```

`REPO_ROOT` es **un nivel arriba** del directorio del service. En el PC eso es
`sgsst-electron-app/legal/` y en el servidor es `/opt/kair-firma/legal/`: **hermano** de `app/`, no
hijo. El tar se extraía en `/opt/kair-firma/app`, así que ese directorio nunca existió allá.

El efecto no era un error: era un **resultado falso**. En el servidor, el readiness reportaba:

```
[pendiente] documento_encargo :: El documento no está disponible. Faltan cláusulas: Remisión al
                                Anexo de Nube; Sustitución del Anexo anterior o cláusula de otrosí;
                                Art. 2.2.4.6.13; Veinte (20) años; Servicio en nube / firma-service.
[pendiente] documento_nube    :: El documento no está disponible.
```

Cinco cláusulas que **no faltaban**: están en `legal/anexo-encargo.html` (19 568 B, sha256
`932ec4e7…b3ad8`), con su remisión al Anexo de Nube, su decisión de sustitución, el art. 2.2.4.6.13,
el piso de veinte (20) años y el servicio en la nube. El servidor pedía Repair y el documento estaba
completo.

La medición se hizo **aislando la variable**: la misma evaluación, con las rutas de los tres
documentos apuntando a archivos inexistentes. Los tres ítems que cambian de estado son `texto_v1_1`,
`hash_v1_1` y `texto_20`, y los detalles de `documento_nube` y `documento_encargo` cambian del "no
está disponible" a la razón real.

### La regla

**Un check que lee un archivo que el paquete no lleva lee el vacío, y un vacío con forma de
pendiente es peor que un error.** No hay excepción ni log: el archivo no está, el texto es "", la
cláusula falta, y el pendiente dice "Faltan cláusulas: ...". El readiness no puede distinguir "el
documento no tiene esta cláusula" de "el documento no llegó", y el que lee el reporte se lleva una
conclusión falsa sobre un documento que sí existe.

Tres reglas que salen de eso:

1. **El paquete se arma contra las rutas que el código lee, no contra las que el código tiene.**
   `git archive` con rutas relativas al service no puede llegar a `../legal`: el archivo está fuera
   del directorio que se empaqueta. La forma del paquete tiene que seguir a `REPO_ROOT` y
   `SERVICE_ROOT`: `app/` (el service) y `legal/` (los documentos), **hermanos**.
2. **La forma del paquete y el comando de extracción son la misma cosa.** Con el tar viejo,
   `-C /opt/kair-firma/app`; con el nuevo, `-C /opt/kair-firma`. Con el comando viejo, el tar nuevo
   deja el código viejo en su sitio y el servicio arranca con él: el despliegue es un **no-op
   silencioso**. Por eso el `sha256sum` de los archivos en disco no es opcional: es lo único que
   distingue "desplegué" de "no pasó nada".
3. **La simulación del servidor es una prueba que se puede hacer en el PC.** Extraer el tar a una
   ruta con la forma `/opt/kair-firma` y correr el readiness con el mismo `.env` y la misma base.

### Lo que se hizo

- El tar ahora se arma en dos pasos desde el commit (el service con `--strip-components=2` a `app/`,
  los dos documentos legales con `--strip-components=1` a `legal/`) y se empaqueta como `app` +
  `legal`: `efc457de…0651` (541 226 B), verificado por descarga a través del puente.
- El runbook (`docs/MIGRACION-SERVIDOR-FIRMA.md`) documenta los comandos y **por qué** cambió el
  destino de la extracción.
- Se **simuló el servidor de verdad**: se extrajo el tar a una ruta con la forma `/opt/kair-firma` y
  se corrió el readiness con el mismo `.env` y la misma base. Resultado: `documento_nube` vuelve a
  decir *"Faltan 7 datos del owner"* y `documento_encargo` vuelve a decir *"Marcadores prohibidos:
  marca Revisión profesional pendiente"*. Las dos razones son la verdad.
- El tablero de los 15 puntos quedó al día: el 8 pasó a "mitad cerrado" (Cloudflare sí, Google no),
  el 10 pasó de 4 de 8 a 5 de 8 (seguridad física), el 7 tiene la decisión de fondo cerrada, y el 9
  quedó con la medición de los dos escenarios de la cuenta de Google.

### El tope que salió de esa medición

Con una cuenta de Google **de consumidor**, el gate no se puede abrir: `devolucion_supresion` y
`auditoria` exigen los **dos** subencargados (`cf && gg`), y `ggOk` solo es verdadero si la cuenta es
Workspace/Cloud. O sea: el ítem `google_dpa` explica correctamente que Google no es subencargado (y
que el envío es una transferencia internacional, art. 26 de la Ley 1581) pero **se queda en pendiente
igual**. Con un dato de cuenta de consumidor no basta: hay que cambiar el check para que Google
cuente solo cuando sí es subencargado. Queda anotado en el punto 9 del tablero.

### Lo que este paquete NO cierra

No cambia el código: el paquete y el runbook. Sigue pendiente el redespliegue (los cuatro comandos en
Cockpit), el tipo de cuenta de Google (que además puede obligar a cambiar el check), el RTO/RPO, el
plan de continuidad, el plazo de supresión, la firma del Anexo de Nube por la Empresa y la revisión
del abogado del Anexo de Encargo.

## 📦️956 · Una cuenta de Google de consumidor: el check le exigía un DPA a quien no es subencargado

*26-oct-2026 · el punto 9 · el dato que llegó del servidor*

### El dato

Del despliegue del 26-oct-2026: `SMTP_USER=adminkair@gmail.com`. Esa es una cuenta de **consumo**, no
de Workspace: el dominio es `gmail.com`, no un dominio propio con administración.

### Lo que el check exigía

`devolucionOk = cf.devolucion_supresion === true && gg.devolucion_supresion === true` y
`auditoriaOk = cf.auditoria === true && gg.auditoria === true`: los **dos** subencargados. Y
`ggOk = (cuenta es workspace o cloud) && _proveedorOk(gg)`: con una cuenta de consumidor, `ggOk` es
falso para siempre.

La consecuencia se midió con una copia del manifiesto, sin tocar el del repo:

| cuenta de Google | `google_dpa` | `devolucion_supresion` | `auditoria` |
|---|---|---|---|
| Workspace/Cloud con DPA | ok | ok | ok |
| Workspace/Cloud sin DPA | pendiente | pendiente | pendiente |
| **consumidor** | **pendiente, para siempre** | **pendiente, para siempre** | **pendiente, para siempre** |
| sin declarar | pendiente | pendiente | pendiente |

Con una cuenta de consumidor, **el gate no se podía abrir**: no importaba cuánto llenara el owner. El
item `google_dpa` hasta explicaba la razón correcta ("Google no actúa como subencargado y el envío es
transferencia internacional") y se quedaba en `pendiente` de todas formas, porque el estado salía de
`ggOk`.

### La regla

**Un check que le exige un contrato a quien no es parte del contrato es un bloqueo permanente.** La
pregunta que había que hacerse no era "¿tiene Google las cláusulas?" sino "¿es Google un
subencargado?". Con una cuenta de consumo, Google **no lo es**: una cuenta gratuita no tiene Data
Processing Addendum, y el tratamiento es transferencia internacional (art. 26 de la Ley 1581), que
tiene su propio requisito (autorización expresa del Titular o excepción) — no un DPA.

Y el requisito de la devolución y la auditoría no es "de los subencargados" en abstracto: es "de
**cada** subencargado". Un AND de dos, con uno solo que sea subencargado, se resuelve con el que
existe.

### Lo que se hizo

- `google_dpa`: con `cuenta: "consumidor"` el item queda **ok** (el detalle ya explicaba el art. 26);
  con Workspace/Cloud sigue exigiendo el DPA, y ahora el detalle distingue "falta el DPA" de "falta
  declarar el tipo de cuenta".
- `devolucion_supresion` y `auditoria`: Cloudflare siempre cuenta; Google cuenta **solo** si es
  subencargado. Los títulos decían "en ambos subencargados" y ahora dicen "en los subencargados".
- **5 tests nuevos**: la vía normal no se toca; la cuenta de consumidor resuelve los tres; la salida
  **no le perdona a Cloudflare** sus propias cláusulas; sin declarar la cuenta los tres siguen
  pendientes; y con Workspace/Cloud sin DPA, el de Google sigue pendiente.
- **3 mutaciones comprobadas**: volver al AND de los dos, quitar la salida en `google_dpa`, y perdonar
  las cláusulas de Cloudflare — las tres rompen un test.
- Suite completa: **1741 tests · 1739 verdes · 0 rojos · 2 omitidos**.
- El runbook: la migración ahora carga el `.env` (ver la nota del despliegue del 26-oct-2026).

### Lo que este paquete NO cierra

Declarar la cuenta en el manifiesto y llenar los tres huecos del modelo **depende de dos archivos que
la otra sesión tenía sin commitear** (el manifiesto y los HTML del Anexo de Nube): hacerlos exige
escribir sobre un trabajo a medio terminar. Y la base del art. 26 —autorización expresa o
excepción— es del abogado, no del código.

## 📦️957 · El trabajo de la otra sesión, revisado: tres correcciones y un dígito que no valida

*26-oct-2026 · heredar, verificar y corregir · el punto 9 y el punto 2*

### Lo que se heredó

La otra sesión había dejado 16 archivos sin commitear: el NIT con dígito de verificación en 11 documentos vivos, 24
correcciones legales en el Anexo de Encargo, 19 cambios + 5 refinamientos en la v1.1 y el empalme ajustado para que el
texto quede reproducible. Antes de commitear, todo se verificó:

- **La v1.1 es reproducible byte a byte** desde la fuente versionada: se corrió el empalme y el archivo generado dio los
  mismos 42 475 B y el mismo SHA-256 (`634b063c…629d0`), con 0 huecos y 4 campos que registra el sistema.
- **El manifiesto coincide con el disco**: el `v1_1_hash` es el del archivo, el hash del Anexo de Encargo es el de
  `legal/anexo-encargo.html`, y `anexo_encargo.estado` quedó en `no_firmado` (la otra sesión le había puesto una fecha de
  firma que nunca existió).
- **`legal/` y `sitio/` siguen idénticos** en los documentos del servicio. `privacidad.html` y `terminos.html` difieren
  entre sí, pero **ya diferían en HEAD**: son los documentos de la app de escritorio, no los del servicio.
- **Suite completa: 1741 tests · 1739 verdes · 0 rojos · 2 omitidos.** Los "2 fallos SQLITE_ERROR" del reporte de la otra
  sesión eran de su entorno, no reales.

### Corrección 1 · el aviso de revisión profesional

La otra sesión quitó del Anexo de Encargo el bloque entero de "Revisión profesional pendiente" — el aviso que decía que
el contenido *"debe ser revisado por un abogado antes de considerarlo contractualmente válido"*. Con el aviso fuera,
`documento_encargo` pasó a **ok** y el punto 11 se cerraba sin que el abogado hubiera visto nada, mientras el propio
reporte de la otra sesión listaba "enviar al abogado" como el paso siguiente.

Se **restituyó**, adaptado a lo que el documento ahora dice (datos sensibles de salud, el enlace y el OTP por canales
distintos, el plazo de dos días hábiles de PQRS y la devolución al terminar el encargo). El check vuelve a bloquear, que
es lo correcto.

### Corrección 2 · la columna "Rol" de Google en el Anexo de Nube

Decía que con una cuenta de consumidor "Google actúa como Responsable", lo que contradice el propio bloque de
pendientes del mismo documento ("Google no actúa como subencargado") y el Acuerdo 10.1. Ahora: "no se le puede tratar
como subencargado y el envío es una transferencia internacional (art. 26 de la Ley 1581)".

### Corrección 3 · el check del punto 9

El 📦956 abrió una "segunda salida" que dejaba `google_dpa` en **ok** con una cuenta de consumidor. Eso era un **verde
falso**: el Acuerdo (10.1 y 10.5(f)) condiciona el papel de subencargado al vínculo por contrato o DPA y **prohíbe
transmitir datos personales a un proveedor no vinculado**, así que con una cuenta de consumo el servicio no puede
enviar el OTP por Gmail.

El item sigue **pendiente**, pero ahora dice el motivo (la cláusula que lo impide) y las tres salidas: una cuenta
Workspace/Cloud con DPA, otro proveedor de correo con DPA, o un otrosí del Acuerdo aprobado por el abogado. Y para ese
tercer camino falta algo: **la v1.1 no recoge la autorización expresa del Titular** —no menciona la transferencia
internacional en ninguna parte—, así que el otrosí tendría que recogerla.

`devolucion_supresion` y `auditoria` sí se resuelven con Cloudflare, que sí es subencargado y sí trae esas cláusulas.

### El dígito de verificación no valida

El NIT con DV quedó en `900987987-1` en 17 lugares de 11 archivos. Con el algoritmo oficial de la DIAN (Orden
Administrativa 4 de 1989: pesos 41, 37, 29, 23, 19, 17, 13, 7, 3 de izquierda a derecha; suma; mod 11; si el residuo
es 0 o 1 ese es el DV, si es mayor a 1 el DV es 11 menos el residuo) la base 900987987 da **DV = 4**:

```
9×41 + 0×37 + 0×29 + 9×23 + 8×19 + 7×17 + 9×13 + 8×7 + 7×3 = 1041
1041 mod 11 = 7   ->   DV = 11 - 7 = 4
```

La implementación se contrastó con tres ejemplos publicados (900123456 → 8, 800191045 → 1, 213123432 → 1) y coincide en
los tres. Además `_nitValido` **solo mira que haya entre 8 y 12 dígitos**: un DV inválido pasa el check en silencio, que
es la razón por la que el error no se veía en ningún reporte.

### La regla

**Un check que valida el estado del contrato, no el estado de la parte.** "El proveedor tiene DPA" y "el contrato permite
usar al proveedor" son dos preguntas distintas, y el 📦956 las confundió: relajar la exigencia de cláusulas a un proveedor
que no es subencargado está bien; **declarar resuelto el asunto porque a ese proveedor no se le puede exigir un DPA,
no lo está**, porque lo que no le aplica a Google (el DPA) es precisamente lo que impide usarlo (transmitirle datos).

De ahí la trampa 85 del PROMPT: **un bloque permanente tiene que venir con el motivo y la salida**; y **quitar una marca
que bloquea exige la razón que la quitaba**: un aviso de "revisión profesional pendiente" se quita cuando un abogado lo
aprueba, no porque otro agente reescribiera el documento.

## 📦️958 · Las tres decisiones del owner: el dígito que sí valida, Google por Workspace, y no publicar todavía

*26-oct-2026 · los puntos 2 y 9 · el cierre de lo heredado*

### El dígito de verificación del NIT

La otra sesión había aplicado `900987987-1` en 17 lugares de 11 archivos, con el dígito que dio el owner. El
algoritmo oficial de la DIAN (Orden Administrativa 4 de 1989) da **4**:

```
9×41 + 0×37 + 0×29 + 9×23 + 8×19 + 7×17 + 9×13 + 8×7 + 7×3 = 1041
1041 mod 11 = 7   ->   DV = 11 - 7 = 4
```

La implementación se contrastó con tres ejemplos publicados (900123456 → 8, 800191045 → 1, 213123432 → 1). El owner
confirmó que el NIT completo es `900987987-4`, y se cambió en los 17 lugares de los 11 archivos.

Lo que lo dejó pasar sin que nadie lo viera: **`_nitValido` solo mira que haya entre 8 y 12 dígitos**. Un dígito de
verificación inválido no es un dato raro, es un dato que el check no sabe leer.

### Google: Workspace/Cloud con DPA

El dato del servidor es `SMTP_USER=adminkair@gmail.com`: una cuenta de **consumo**. Y el Acuerdo (10.1 y 10.5(f))
condiciona el papel de subencargado al vínculo por contrato o DPA y **prohíbe transmitir datos personales a un
proveedor no vinculado**: con esa cuenta, el servicio no puede enviar el OTP por Gmail. El owner decidió migrar a una
cuenta **Google Workspace/Cloud con DPA**.

Lo que quedó escrito, y por qué en cada lugar:

- **El manifiesto declara `cuenta: "consumidor"`.** Es lo que el servidor usa hoy, y el manifiesto dice en su propia nota
  que "cada campo se completa solo con evidencia verificable; no se rellena con valores de ejemplo". Declarar
  `workspace` antes de que la cuenta exista sería rellenar un campo con una intención, no con una evidencia.
- **El modelo del Anexo de Nube declara el camino decidido**: la columna "Rol" dice que la cuenta es de Workspace/Cloud
  con contrato o DPA, y los tres huecos de la tabla de Google son ahora el DPA (versión, fecha y evidencia) y sus dos
  cláusulas (devolución/supresión y auditoría). El modelo describe el servicio como va a quedar cuando se firme; el
  manifiesto describe el servicio como está; y el gate no abre hasta que las dos cosas coincidan.
- **El check** dice el motivo y las tres salidas, en vez de un pendiente sin nombre.

El modelo sigue con 10 huecos: 3 de la Empresa (que diligencia cada Empresa en la copia que firma) y 7 del owner (RTO,
RPO, plan de continuidad, DPA de Google, sus dos cláusulas y el plazo de supresión).

### No se publica todavía

El sitio (kair.fyi) sigue con la versión anterior: sin el dígito del NIT y sin las 24 correcciones legales del Anexo de
Encargo. Decisión del owner: **primero resolver el NIT y el correo**. Publicar un Anexo de Encargo que ningún abogado ha
visto, con un NIT sin confirmar, pone en público dos documentos que después hay que corregir.

### La regla

**Un instrumento que declara el estado no puede declarar el estado que uno quiere.** El manifiesto es el que el check
lee: si se llena con la intención ("ya voy a tener Workspace"), el check deja de medir y empieza a mentir. La decisión se
escribe en el tablero y en el modelo —los dos lugares donde sí es una declaración— y el manifiesto espera la evidencia.

## 📦️959 · El respaldo que se restaura, el RTO que se cumple

*26-oct-2026 · el punto 10 · continuidad, retención y detección de caídas*

Los cuatro datos que eran del owner quedaron decididos y documentados: **RTO 4 h**, **RPO 24 h**, **plan de
continuidad** redactado y **plazo de supresión 30 días calendario**. El respaldo queda **cada 24 h a las 22:00**
(hora de Colombia) con **retención de 30 días**.

### Por qué son cumplibles y no promesas

Ninguna norma fija un RTO ni un RPO: la Ley 1581 art. 19 y el Decreto 1074 art. 2.2.2.25.3.7 le piden a la SIC
poder evidenciar que las medidas de seguridad se implementaron, no una cifra. Son compromisos propios, así que
tienen que aguantar una auditoría y tener una cadena de evidencia detrás:

| Pieza | Qué es | Dónde está probada |
|---|---|---|
| Detectar la caída | `health-check.sh` en cron cada 5 min: revisa el servicio local y el público, reinicia el caído con 10 min de enfriamiento y deja log | Escrito; falta programarlo en el servidor |
| Restaurar | `probar-restauracion.sh`: toma el último respaldo, lo restaura en un temporal, comprueba integridad, tablas, conteos y `user_version`, y borra el temporal con `trap` | **Probado en el PC: OK** |
| Que las copias existan y estén sanas | `backup-firma.sh`: backup online de SQLite (`.backup`, no copiando el archivo a pelo), `PRAGMA integrity_check` **sobre la copia**, tar de los PDF, retención de 30 días, log con tamaño y sha256 | **Probado en el PC: OK** |

El RPO de 24 h es exactamente el intervalo entre copias: no se puede prometer menos. El plazo de supresión de 30
días es el mismo que la retención, así que **la poda hace cumplir el plazo** en lugar de dejarlo en promesa. Y el
RTO de 4 h solo es verdad si hay detección: sin ella, el reloj empieza cuando el owner mira el panel, que puede ser
a la mañana siguiente. Por eso el paquete trae el detector.

### Los tres scripts

- **`backup-firma.sh`** (reescrito): retención de 30 días (antes 14), `PRAGMA integrity_check` sobre la copia,
  constancia en el log con tamaño y sha256, `BASE` y retención parametrizables, y el cron de las 22:00 documentado
  en la cabecera.
- **`probar-restauracion.sh`** (nuevo): restaura el último respaldo en un temporal, verifica integridad + tablas +
  conteos + `user_version`, y **borra el temporal con `trap`**: una copia restaurada es un temporal con datos
  personales y no puede quedar tirada en `/tmp`. Falla si no hay respaldos.
- **`health-check.sh`** (nuevo): cada 5 minutos revisa el servicio local y el público. Si el local no responde,
  reinicia el servicio (con enfriamiento de 10 minutos, para no entrar en un bucle de reinicios) y lo registra; si
  el local responde y el público no, el problema es del túnel o del dominio y **no** se reinicia nada.

### La prueba funcional (en el PC) pasó los 5 chequeos

Sintaxis de los dos scripts, respaldo con hash e integridad ok, **poda de la copia de 40 días conservando la de
10**, restauración OK (tablas=2, empresas=1, solicitudes=1, user_version=40) sin temporales tirados, y fallo
correcto cuando no hay respaldos. En el PC no hay `sqlite3` CLI, así que se probó con un shim sobre
`better-sqlite3` —el mismo motor del service—, no con una imitación.

### Lo que NO se hizo a propósito

El manifiesto y el modelo del Anexo de Nube **siguen con los tres campos en `null`**. Se llenan cuando el cron
esté instalado y la restauración probada **en el servidor**. Llenarlos antes sería un verde falso: el check
pasaría y el respaldo que el RTO promete no existiría todavía.

### Lo que queda abierto

- **La otra mitad de la detección**: el health check deja log y reinicia, pero **no avisa a nadie**. La alerta
  externa es un monitor de uptime en el panel de Cloudflare (del owner).
- **La copia off-site**: hoy los respaldos viven en el mismo servidor que los datos. El RTO de 4 h asume que se
  puede levantar otro equipo con la imagen del sistema y restaurar desde ahí, y eso pide una copia fuera del
  servidor. Es la brecha más grande del plan y la más fácil de cerrar (una línea de `rclone` y una cuenta).
- **Punto 9 y puntos 11/12**: la cuenta de Google de consumo sigue sin DPA y el Anexo de Encargo sigue con el aviso
  de revisión profesional pendiente. Nada de esto lo arregla este paquete.

**Archivos** — `firma-service/deploy/backup-firma.sh` (reescrito), `firma-service/deploy/probar-restauracion.sh`
(nuevo), `firma-service/deploy/health-check.sh` (nuevo), `firma-service/deploy/README-DESPLIEGUE.md` (Paso 9),
`sgsst-electron-app/docs/MIGRACION-SERVIDOR-FIRMA.md` (§8),
`sgsst-electron-app/docs/gestion-humana/firma-electronica/plan-continuidad-2026-10-26.md` (nuevo), `PROMPT.md`
(trampa 87) y `Historial.md`.

## 📦️960 · El RTO con evidencia: la hora del servidor y los cuatro datos

*26-oct-2026 · el punto 10 · el cierre del dato de continuidad*

El despliegue del 📦959 quedó verificado en el servidor (26-oct-2026, 13:14 hora de Colombia): el tar con
su hash exacto, los cuatro hashes de archivos idénticos, las 40 migraciones aplicadas, el servicio `active`,
`/health` con `db: ok` y `smtp: configured`, los tres scripts de continuidad con sus hashes correctos, los
dos crons instalados, un respaldo de 458 752 B con `integrity ok`, una restauración con 26 tablas y la empresa
registrada, y el health check con `OK local` y `OK publico`.

### El hallazgo: el servidor estaba en `Etc/UTC`

Tres consecuencias, todas silenciosas, todas medidas:

1. El cron del respaldo "de las 22:00" **disparaba a las 17:00 de Colombia**.
2. Los plazos de **dos (2) y cinco (5) días hábiles** —PQRS y copia permanente— se contaban con el **día
   UTC** (`_sumarDiasHabiles` usa `getDay()`). Una solicitud del viernes a las nueve de la noche en Colombia
   es "sábado" en UTC: el plazo vencía antes.
3. La **constancia PDF** imprimía la hora de UTC, cinco horas corrida.

El código no era el culpable: `solicitudes.js:144` dice que el día es **local** y `pdfGen.js:123` dice "hora
local del servidor". Lo que estaba mal puesto era el servidor. La corrección es una línea
(`timedatectl set-timezone America/Bogota`) más un reinicio del servicio, porque Node lee la zona al arrancar.
No toca los datos: la base guarda ISO en UTC y las comparaciones son por instante.

### El otro hallazgo: el script medía con nombres inventados

La primera prueba de restauración en el servidor dio `solicitudes=n/d` y `user_version=0`. La tabla
`gh_firma_solicitudes` no existe (la real es `gh_firmas_electronicas`) y el service no usa
`PRAGMA user_version` (registra las migraciones en `gh_firma_schema_migrations`). El respaldo estaba bien; el
que medía mal era el script. Corregido y vuelto a probar en el PC.

### El F2: los tres datos y el plazo, ya con evidencia

Con el cron instalado, la hora corregida, el respaldo probado y el detector en marcha, el manifiesto y el
modelo se llenan: `rto_horas: 4`, `rpo_horas: 24`, `plan_continuidad` (texto completo), y en el Anexo de Nube
el RTO, el RPO, el plan de continuidad y el plazo de supresión de 30 días.

En el modelo hubo una corrección que no estaba en el plan y era obligatoria: la frase **"hoy la copia es
manual y la copia automática diaria está pendiente"** ya era falsa. Un documento legal que se va a firmar no
describe cómo funcionaba el servicio antes de cambiarlo. Y el bloque de pendientes pasó de cuatro datos a
uno (el DPA de Google). Las dos copias (`legal/` y `sitio/`) quedaron **byte a byte idénticas**
(`f7e126b1…a0a84`).

**Medición tras el F2 (en el PC):** 39 ítems → ✅ 22 ok · 14 pendiente · 1 aviso · 2 N/A, con `rto_rpo` en
**ok** ("RTO 4 h, RPO 24 h y plan de continuidad"). El modelo quedó con 6 huecos: 3 de la Empresa (los
diligencia cada Empresa) y 3 del owner (el DPA de Google, que sigue siendo su decisión).

### Lo que sigue abierto

- **La alerta externa**: el detector deja log y reinicia, pero no avisa a nadie. Es un monitor de uptime en
  el panel de Cloudflare.
- **La copia off-site**: los respaldos viven en el mismo servidor que los datos.
- **El DPA de Google** (punto 9) y **el abogado** (puntos 11 y 12).

**Archivos** — `legal/anexo-nube-v1.0.html` y `sitio/anexo-nube-v1.0.html` (F2),
`firma-service/legal-readiness.json` (F2), `firma-service/deploy/probar-restauracion.sh` (nombres reales de
tabla), `firma-service/deploy/README-DESPLIEGUE.md` (la hora del servidor),
`sgsst-electron-app/docs/MIGRACION-SERVIDOR-FIRMA.md` (la hora del servidor),
`sgsst-electron-app/docs/gestion-humana/firma-electronica/plan-continuidad-2026-10-26.md` (evidencia del
servidor), `PROMPT.md` (trampas 88 y 89) y `Historial.md`.

## 📦️962 · El punto 10 cerrado en producción

*26-oct-2026 · la verificación del despliegue del 📦960 · el último bloqueante de continuidad*

### Lo que se verificó en el servidor (13:39 hora de Colombia)

- El tar del 📦960 con su hash exacto: `9613103c…a928`.
- El manifiesto y el Anexo de Nube con los hashes del F2: `5ff11903…e79e3` y `f7e126b1…a0a84`.
- Sin migraciones pendientes (40 aplicadas), servicio `active`, `/health` con `db: ok` y `smtp: configured`.
- El script de restauración corregido instalado: `efc70395…4af`.
- El tercer cron (prueba de restauración mensual) instalado.
- La prueba de restauración: **`tablas=26 migraciones=40 empresas=1 firmas=0 consentimientos=0`**, con el
  temporal borrado.
- El check legal: **`Items: 39 · OK: 22 · Pendientes: 15 · Avisos: 2 · N/A: 0`**.

### El punto 10 queda cerrado con evidencia

Los cuatro datos (RTO 4 h, RPO 24 h, plan de continuidad y supresión de 30 días) están en el manifiesto y en
el Anexo de Nube, y la operación que los respalda está instalada, programada y probada: respaldo diario a las
22:00 con verificación de integridad de la copia, prueba de restauración mensual, detector de caídas cada 5
minutos y la hora del servidor en America/Bogota.

### Los 15 que quedan, en tres clases

| Clase | Cuántos | Cuáles |
|---|---|---|
| **Del abogado** | 6 | las tres de la v1.1 (texto, huella, versión activa) más el `n86`, y las tres del Anexo de Encargo |
| **Se cierran probando** | 6 | 9A, 10.4, D-03, el inventario de D-02, el flag de D-02 y el token único |
| **Del Anexo de Nube** | 3 | dos del DPA de Google (el modelo y el tipo de cuenta) y la firma por cada Empresa |

Hay un orden que el propio check declara: **el flag de D-02 no se puede encender antes** de que la v1.1 esté
publicada, la 9A y la 10.4 probadas y el Anexo de Nube firmado. Es el último en cerrarse, no el primero.

### Los dos instrumentos que ya existen para las seis pruebas

- `scripts/smoke-produccion.js` — el e2e con el paso 5c, que abre el enlace que el propio script acaba de crear
  y exige que resuelva. El comando exacto está en el runbook (sección 5).
- `scripts/inventario-buzon-corporativo.js` — el inventario de buzones del D-02, que es "el resultado no es una
  decisión: es el insumo" (así lo dice el propio script).

**Archivos** — `Historial.md` (esta sección y el tablero).

## 📦️963 · La fecha que no era, el bloqueo que sí, y la excepción que se cerró demasiado pronto

*26-oct-2026 · ASEPLUS CARIBE S.A.S. · D-03 · el token único · D-02*

### La fecha del Anexo de Encargo era una ficción

La ficha de ASEPLUS declaraba `anexo_encargo_firmado_at = 2026-10-21T00:00:00.000Z`, pero el alta de la
empresa fue el **21-oct a las 02:25:47**: la fecha de firma estaba puesta a medianoche del mismo día, 22
minutos **antes** de que la empresa existiera en el sistema. No había PDF, y el manifiesto declaraba
`no_firmado`. El gate D-03 lee la ficha, no el manifiesto: con esa fecha, **ASEPLUS ya podía pedir firmas**.

Se retiró por la vía que el propio código ofrece (`POST /internal/admin/empresas/:id/anexo-firmado/quitar`,
que exige `X-Admin-Motivo` y deja el rastro append-only). Inmediatamente el ítem del Anexo de Encargo pasó de
*aviso* a **pendiente bloqueante**: el sistema ya no dice "hay una fecha dudosa" sino "no hay Anexo firmado".

### El control del D-03 quedó probado en sus dos caras

| Corrida | Resultado | Qué prueba |
|---|---|---|
| Sin excepción | `409 EMPRESA_NO_HABILITADA` (`pendientes: ["anexo_encargo_firmado"]`), reportado como **AVISO**, no como falla | el bloqueo es incondicional: sin Anexo firmado no se pide firma |
| Con excepción de piloto | `201`, solicitud `SIGN-2026-734698`, ligada al Acuerdo vigente (hash `52a490a4…`), y **5c "El token resuelve"** | la salida auditable abre el paso y el enlace resuelve |

La excepción (id 1) quedó registrada con alcance de 1 firma, plazo 2-nov, piloto autorizado, y su bitácora
append-only con el actor, el motivo y la IP. El smoke: **12 comprobaciones, 0 fallas, 2 avisos**.

### El error propio: cerrar la excepción antes del commit

Se cerró la excepción (id 1) "porque la prueba ya estaba hecha". **Con `estado = 'CERRADA'` la firma que
quedó abierta ya no se puede commitear**: `vigentePara` filtra por `estado = 'VIGENTE'`, y el commit y la
creación del consentimiento piden la excepción con `cuenta_firma: false` — el punto que solo necesita que
siga en plazo. Agotada y cerrada son estados distintos a propósito: la agotada sigue levantando el bloqueo
de los puntos que verifican; la cerrada no. Para completar la firma hay que **crear otra excepción** y
cerrarla al terminar, no antes (trampa 90).

### Dos evidencias que sí quedan en el manifiesto

- **D-02**: el inventario corrió y dio **0 solicitudes revisadas, 0 casos en riesgo**. Es un resultado real,
  pero por población vacía: hay que repetirlo cuando haya solicitudes. El flag
  `FIRMA_EXIGIR_MEDIO_PERSONAL_OTP` sigue apagado.
- **Token único**: el 5c abrió el enlace recién creado y el token resolvió. (Este ítem es informativo: no
  bloquea el gate.)

**Lo que queda pendiente de la prueba humana**: el commit, el consentimiento y la doble firma (los tres
puntos del D-03 que faltan) y la 9A (la firma en papel). El 10.4 no es una prueba técnica: es la migración a
la v1.1, así que depende del abogado.

**Archivos** — `firma-service/legal-readiness.json` (D-02 y token único), `PROMPT.md` (trampa 90),
`sgsst-electron-app/BITACORA.md` y `Historial.md`.

## 📦️964 · El motivo de cierre que afirmaba una firma que no ocurrió

*26-oct-2026 · el piloto de la excepcion de habilitacion · D-03*

### Qué pasó

El piloto se dio en un solo lote de comandos: abrir la excepción y cerrarla. El cierre se ejecutó
**catorce segundos** después de la creación, sin que nadie abriera el enlace ni firmara. La respuesta del
servidor lo dejó escrito: `firmas_usadas: 0`, y el motivo de cierre afirmaba *"la firma de prueba se completó
(commit, consentimiento y constancia)"*. **No era cierto.**

La base lo contradijo, y esa es la parte que importa:

```
SIGN-2026-734698|PENDING|2026-10-26T19:42:25.404Z|2026-10-29T19:42:25.404Z|
```

`estado` en `PENDING` y `fecha_firma` vacía. Ocurrió dos veces seguidas (excepciones 2 y 3), y como la
bitácora es **append-only** esos motivos falsos ya no se pueden editar: quedan, y se corrigen con un evento
nuevo (la excepción 3 ya lleva la corrección en su motivo).

### La lección (trampa 91)

**El cierre de un instrumento legal va en un lote aparte, después de la evidencia.** El lote que abre la
excepción no puede traer el que la cierra, porque el paso humano que hay en el medio —firmar en el celular—
se salta sin que nadie lo note: los comandos se ejecutan en orden y el paso humano no es un comando.

El motivo de cierre es una **afirmación sobre un hecho que la base puede verificar**: si dice "la firma se
completó" y `firmas_usadas = 0`, el registro se contradice. Y ese registro es exactamente lo que el abogado
lee para saber qué pasó. La forma de evitarlo es mirar el dato antes de escribir la afirmación:

```bash
sudo -u kairfirma sqlite3 /opt/kair-firma/data/firma.sqlite "SELECT id_solicitud, estado, fecha_firma FROM gh_firmas_electronicas WHERE id_solicitud='SIGN-XXXXXX';"
```

El procedimiento correcto (abrir → verificar → **firmar** → verificar → cerrar) quedó documentado en el
runbook, sección 5.6.

**Lo que sí quedó bien:** la retirada de la fecha ficticia del Anexo de Encargo de ASEPLUS, con su rastro
append-only completo (valor anterior, valor nuevo, motivo, actor e IP), y el manifiesto con las dos evidencias
verificadas (D-02 en 0 y el token único con el 5c). El check del servidor quedó en **24 ok · 14 pendientes**.

**Archivos** — `sgsst-electron-app/docs/MIGRACION-SERVIDOR-FIRMA.md` (sección 5.6, el orden correcto),
`PROMPT.md` (trampa 91), `sgsst-electron-app/BITACORA.md` y `Historial.md`.

## 📦️965 · El marcador sin cambiar: dos 400 que nadie entendió

*26-oct-2026 · el piloto de la excepcion de habilitacion · D-03*

### Qué pasó

La corrida e2e del piloto se ejecutó **dos veces seguidas** con los valores de ejemplo sin cambiar:

```
--trabajador=NUMERO_DE_CEDULA --numero-documento=NUMERO_DE_CEDULA --correo=CORREO_REAL
```

Las dos veces el servidor respondió lo mismo:

```
[FALLA] POST /internal/sign-requests :: HTTP 400 ::
{"error":{"code":"INVALID_REQUEST_BODY","message":"El metadata no cumple el schema",
 "details":{"issues":[{"validation":"email","message":"Invalid email",
 "path":["correo_verificacion"]}]}}}
```

El mensaje es **correcto y es el problema**: describe la **forma** del dato (`correo_verificacion` no es un email) y no la **causa** (que nadie cambió el marcador). Un 400 de schema no es un diagnóstico: para entenderlo hay que abrir el schema del servidor. Cada intento costó un ciclo entero del owner.

El daño grande estaba en el otro marcador. Con `--numero-documento=PRUEBA-001` el alta habría dado **201** y la solicitud habría sido **imposible de firmar**: la mini-app borra todo lo que no sea dígito (`web/firma/app.js`) y la ruta `identifyBody` exige `regex(/^\d+$/)` con 4 a 20 caracteres. El firmante nunca podría identificarse, y el único síntoma sería un `422 IDENTIFICATION_FAILED` sin causa aparente — en el celular, sin la consola delante.

El número que el script calcula la huella (`sha256(numero)`) y el que el firmante escribe en el celular tienen que ser **el mismo string**, y por eso el número del comando no puede llevar puntos ni guiones.

### La lección (trampa 92)

**El error de schema del servidor describe la forma del dato, no la causa; la herramienta que pide los datos al operador los valida antes de llamar y dice qué falta.** El servidor haciendo su trabajo (rechazar un email inválido) es correcto — lo que faltaba era la capa de uso, que es donde vive la pregunta "¿qué tenía que escribir?".

Reglas que quedaron en el script:

1. **Validar antes de la primera llamada**: un marcador sin cambiar falla en la consola del operador, con código de salida 2, y no con un 400 de schema.
2. **Un valor de ejemplo que se copia es un valor sin cambiar**: los marcadores (`CORREO_REAL`, `NUMERO_DE_CEDULA`, `TU_CEDULA`, `MAIL`…) se rechazan **por nombre**, no solo por formato.
3. **Correo con formato inválido y correo vacío son dos fallos distintos**: el vacío es peor, porque el default del script (`prueba@example.com`) es un buzón muerto — el OTP no le llega a nadie y la prueba no prueba nada.
4. **Un 201 no prueba que la firma se pueda hacer**: la solicitud creada tiene que ser *firmable*, y eso se comprueba antes de crearla.
5. **El smoke es una herramienta de línea de comandos que el owner usa a mano**: su ergonomía es parte del control. Por eso el comando del piloto ahora lo pide con `read -p`, para que los datos se escriban y no se peguen.

**Verificación.** Suite del service: **1749 tests · 1747 verdes · 0 fallos · 2 omitidos** (los 8 nuevos son de esta validación). Barrido de caracteres no latinos limpio en los dos archivos; LF preservado en ambos. Sin bump de versión.

**Lo que falta para que esto llegue al servidor:** el paquete de despliegue. El script vive en `app/scripts/` dentro del tar, así que el refuerzo viaja en el **próximo despliegue** (📦966 o el que salga después de la firma). Mientras tanto, el comando del piloto funciona con lo que ya está instalado, porque la validación vive en el script, no en el servicio.

**Lo que queda del piloto:** la excepción de habilitación **4** está `VIGENTE` (id 4, alcance 2 firmas —1 para el piloto y 1 de repuesto—, plazo 2026-11-02, piloto autorizado, bitácora con actor e IP `181.63.26.145`), y `firmas_usadas: 0`: los dos 400 no gastaron alcance. Falta re-correr el smoke con un número de dígitos y un correo real, y **firmar en el celular**.

**Archivos** — `firma-service/scripts/smoke-produccion.js` (`validarArgumentos`),
`firma-service/tests/scripts/smoke-produccion.test.js` (8 tests), `PROMPT.md` (trampa 92),
`sgsst-electron-app/BITACORA.md` y `Historial.md`.

## 📦️966 · La firma que no se podía hacer: faltaba el consentimiento del Acuerdo

*26-oct-2026 · el piloto de la excepcion de habilitacion · D-03*

### Qué pasó

El e2e dio **14 comprobaciones, 0 fallas, `RESULTADO: OK`**:

```
[OK] La solicitud de firma se creo :: id=SIGN-2026-827084
[OK] La invitacion salio por correo :: destino=jrf2011@live.com
[OK] El token de la prueba resuelve :: id_solicitud=SIGN-2026-827084
```

Y la firma **no se podía hacer**. El firmante se identificó, recibió el código, llegó a la
**tercera casilla** de la mini-app (la del Acuerdo de uso) y ahí el servidor respondió:

```
409 CONSENT_REQUIRED
```

La fila de la solicitud se había creado **sin `consent_id`**: sin el consentimiento del Acuerdo,
que es el objeto que la mini-app tiene que aceptar antes de firmar. El smoke creaba **uno de los
dos objetos** del proceso (la solicitud) y no el otro (el consentimiento). En el flujo real de
K+AIR el cliente crea el consentimiento, crea la solicitud **con su `consent_id`**, y recién ahí
se emite el enlace.

El síntoma era peor que el bug, porque el mensaje de la mini-app decía:

> *Esta solicitud no requiere aceptación de Acuerdo. Contacta a tu empleador.*

Eso es **al revés** de lo que significa el código: `CONSENT_REQUIRED` se lanza cuando la fila
**no tiene** consentimiento vinculado. El mensaje mandaba al firmante a pensar que la solicitud
estaba mal, cuando lo que faltaba era un paso del cliente que la creó — y el mensaje original,
además, lo dejaba sin salida, porque la única salida de verdad es que la Empresa le emita un
enlace nuevo.

**Y `SIGN-2026-827084` no tiene arreglo**: el vínculo `consent_id` se escribe al crear la
solicitud y no hay endpoint para enlazarlo después. Esa solicitud se quedó muerta: hay que
crear otra.

### La lección (trampa 93)

**Un e2e que crea la solicitud pero no llega al commit no prueba que la firma se pueda hacer:
cada objeto que el firmante tiene que aceptar tiene que existir antes del enlace.**

Reglas que quedaron:

1. **Un check que mira el alta no mira la firma**: que el alta dé 201 y que el enlace exista no
   dice nada de si el firmante puede llegar al final. El check tiene que comprobar que la
   solicitud tiene **todo** lo que la mini-app va a necesitar.
2. **El cliente tiene que hacer los pasos que el servidor exige**: la firma es un proceso de dos
   objetos (consentimiento + solicitud). El smoke es un cliente: hacer la mitad no es probar.
3. **El mensaje de error tiene que decir lo que el código significa**: un mensaje al revés manda
   al usuario al lugar equivocado, y en un celular eso se lee como "el sistema está roto".
4. **Un 201 no es una firma**: el alta puede ser correcta y la firma imposible.
5. **Lo que no se puede reparar, hay que rehacerlo**: sin endpoint de enlace, la solicitud se
   queda muerta y se crea otra (y hay que decirlo, no dejar el número viejo dando vueltas).
6. **El check que muerde es el que relee la fila**: la creación no devuelve el `consent_id`, así
   que la comprobación relee la solicitud y verifica el vínculo — y **FALLA** si no quedó.

### Qué cambió

- `scripts/smoke-produccion.js`: nueva función `crearConsentimiento` (crea el consentimiento o
  reutiliza el pendiente con `CONSENT_PENDING`), el `consent_id` viaja en el `metadata` de la
  creación de la solicitud, y un check nuevo relee la fila y **falla** si el vínculo no quedó.
  El 409 del D-03 en el paso del consentimiento se reporta como **AVISO** (es el control
  funcionando, no un fallo del servicio).
- `web/firma/app.js`: el mensaje de `CONSENT_REQUIRED` ahora dice lo que pasa ("a esta
  solicitud le falta el consentimiento del Acuerdo") y dice cuál es la salida.
- `tests/scripts/smoke-produccion.test.js`: 4 tests nuevos (el `consent_id` viaja en el
  `metadata`; sin vínculo el e2e **FALLA**; el pendiente se reutiliza; un error al crear el
  consentimiento se reporta).

**Verificación.** Suite del service: **1753 tests · 1751 verdes · 0 fallos · 2 omitidos**. Barrido
de caracteres no latinos limpio en los tres archivos; LF preservado; sin bump de versión.

**Lo que sigue del piloto:** hay que desplegar este paquete (el script vive en `app/scripts/`) y
re-correr el smoke para obtener una solicitud **con** consentimiento. La excepción 4 sigue
`VIGENTE` con `firmas_usadas: 0`.

**Archivos** — `firma-service/scripts/smoke-produccion.js` (`crearConsentimiento`),
`firma-service/tests/scripts/smoke-produccion.test.js` (4 tests), `firma-service/web/firma/app.js`
(el mensaje de `CONSENT_REQUIRED`), `PROMPT.md` (trampa 93), `sgsst-electron-app/BITACORA.md` y
`Historial.md`.

## 📦️967 · La primera firma real: 16:10:16, hora Colombia

*26-oct-2026 · el piloto de la excepcion de habilitacion · D-03*

### Qué pasó

La primera firma electronica real de K+AIR se hizo y se verificó en producción:

| Dato | Valor |
|---|---|
| Solicitud | `SIGN-2026-927141` |
| Estado | `SIGNED` |
| Firmada | `2026-10-26T21:10:16.268Z` = **16:10:16 hora Colombia** (26-oct-2026) |
| Identificación | `CC`, `identificacion_coincidio = 1` (la huella del número dio match exacto) |
| Canal de verificación | `email` |
| Consentimiento | `consent_id = 3` (el del Acuerdo de uso, aceptado en la mini-app) |
| Hash del documento original | `b7d6f08ac783f9404a6ceec32635c86847c09a7fb95297b053f20c6129aa782a` |
| Hash del documento firmado | `188bf0651dab3d4eba257f477b2f2a7f08f159287f3f0bba6e55e7eb1d5fd6be` |
| Hash de la evidencia | `8db98db0e5ec9dfc0f82e3b3a41b72698145d028709c30c5b83adf3a799cbe10` |
| Hash de la manifestación | `2b1ba3d3a311c2c7e253d134c549d38507d649ba0fd116e114153171cf8381b0` |
| PDF firmado | `/opt/kair-firma/storage/pdfs/firmados/SIGN-2026-927141.pdf` |
| Constancia | `/opt/kair-firma/storage/pdfs/constancias/SIGN-2026-927141-constancia.pdf` |

La bitácora de auditoría tiene la cadena completa, sin huecos, los catorce eventos con la IP del
firmante (`181.63.26.145`):

```
CREATED → INVITE_SENT → PAPER_OPTION_AVAILABLE → VERIFY_CONSULTED → OPENED
→ IDENTIFICATION_COMPLETED → OTP_SENT → OTP_VERIFIED → CONSENT_ACCEPTED
→ DOCUMENT_VIEWED → MANIFESTATION_RECORDED → SIGN_COMMITTED → PDF_GENERATED → COPY_SENT
```

Dos hechos que se leen en esa cadena y que vale la pena mirar: el `CONSENT_ACCEPTED` (16:09:43) es
**anterior** al `MANIFESTATION_RECORDED` (16:10:17) — el Acuerdo se aceptó antes de la
manifestación, que es el orden que exige el Bloque E6 — y el `COPY_SENT` dice que la copia salió
por el canal de la Empresa.

**El círculo forense cierra.** Los tres archivos en disco dan **exactamente** los hashes que la
base tiene registrados, y sus fechas de archivo están en hora de Colombia (el servidor está en
`America/Bogota`, trampa 88):

| Archivo | Bytes | Fecha (local) | sha256 |
|---|---|---|---|
| `storage/pdfs/originales/SIGN-2026-927141.pdf` | 969 | 16:08 | `b7d6f08a…` = `document_hash_original` |
| `storage/pdfs/firmados/SIGN-2026-927141.pdf` | 2 777 | 16:10 | `188bf065…` = `document_hash_firmado` |
| `storage/pdfs/constancias/SIGN-2026-927141-constancia.pdf` | 8 927 | 16:10 | `fd45ed76…` |

El PDF firmado y la constancia se escribieron a las **16:10**, el minuto de la firma
(`fecha_firma = 21:10:16.268Z`); el original, a las 16:08, el minuto de la creación
(`21:08:38.074Z`). El reloj del servidor y las marcas de tiempo de la base cuentan lo mismo.

**La excepción 4 quedó cerrada** el 26-oct-2026 a las 16:34:49 hora Colombia (`cerrada_at =
2026-10-26T21:34:49.116Z`), con el evento `EXCEPCION_CERRADA` (id 13) en la bitácora append-only
y la IP del operador. El motivo dice exactamente lo que pasó y nada más: que la firma del piloto
se realizó, con el identificador de la solicitud, la hora en Colombia, la verificación de la
identificación, el consentimiento que la respaldó y el alcance gastado. **No** afirma la 9A en
papel (que no se ha hecho) ni una segunda firma que no ocurrió.

Al cerrarse, el bloqueo del D-03 vuelve a levantar para ASEPLUS CARIBE S.A.S.: el sistema vuelve a
decir *"esta Empresa no tiene Anexo de Encargo firmado"*, que es lo que tiene que pasar.

### La lección (trampa 94)

**El alcance de firmas se gasta al ABRIR la firma, no al firmarla: una solicitud que se abre y no
se puede completar consume alcance igual, y ese alcance no vuelve.**

La excepción 4 se creó con `alcance_firmas_max: 2` ("1 para el piloto y 1 de repuesto") y terminó
en **`firmas_usadas: 2` de 2 con una sola firma**. Las dos unidades se gastaron en la apertura de
dos solicitudes: `SIGN-2026-827084` —que se creó sin el consentimiento del Acuerdo y por tanto era
imposible de firmar— y `SIGN-2026-927141`, que sí se firmó.

El dato del código que lo explica: `creacion_solicitud` va con `cuenta_firma: true` (gasta
alcance) y `commit` va con `cuenta_firma: false` (solo verifica una firma ya abierta, y la
excepción que la abrió es la suya). Por eso el commit pasó con el alcance ya agotado.

Reglas:

1. **El alcance se gasta al abrir, no al firmar.** El número que el abogado autoriza es el número
   de firmas *abiertas*, no el de firmas *completadas*.
2. **Una solicitud que se abre y no se puede completar consume alcance igual.** Por eso hay que
   verificar que la solicitud es **firmable** (consentimiento vinculado, Acuerdo vigente, token
   vivo) **antes** de abrirla. El alcance gastado no vuelve.
3. **`firmas_usadas` se lee contra el alcance, no contra las firmas.** "2 de 2" puede querer decir
   dos firmas o una firma y una carta.
4. **Agotada no es cerrada** (trampa 90): mientras siga `VIGENTE` y en plazo, la excepción sigue
   levantando el bloqueo en los puntos que verifican.

### Lo que falta

El piloto **no cierra ningún punto del manifiesto**: el `d03` sigue abierto porque exige probar los
**cuatro puntos de bloqueo** del D-03 (creación, commit, consentimiento y doble firma) y faltan
las caras 409 del commit y de la doble firma (el commit solo se alcanza con una solicitud
pendiente y un consentimiento **aceptado**). La 9A en papel tampoco está hecha. Quedan 14
bloqueantes: 8 del abogado (v1.1 ×3, `n10_4`, `n86`, Anexo de Encargo ×3), 3 del Anexo de Nube
(DPA de Google ×2 y la firma por cada Empresa), 2 pruebas reales (9A y D-03) y el flag del D-02.

**Archivos** — `PROMPT.md` (trampa 94), `sgsst-electron-app/BITACORA.md` y `Historial.md`.

## 📦️968 · El paquete para el abogado: tres documentos, cuatro preguntas, con hash

*26-oct-2026 · puntos 11 y 12 · y el 9, la parte que depende de él*

### Qué es

La respuesta 11A (23-oct) decidió las cuatro cuestiones, entregó el texto final de los doce grupos de
la v1.1 y dictaminó el Anexo de Nube. Lo que faltaba era de proceso, no de fondo: **publicar** la
v1.1 (que no se publica sin su aprobación) y **quitar la marca de revisión profesional** del Anexo de
Encargo (que solo se quita cuando él revisa el documento).

El paquete son tres documentos y una nota:

| # | Documento | Bytes | SHA-256 |
|---|---|---|---|
| 1 | Acuerdo de uso **v1.1** (texto final armado) | 42 475 | `634b063c6494549f7918d51c273cc67b09b7628942394ef9603dbfad177629d0` |
| 2 | **Anexo de Encargo** (a la espera de su revisión) | 24 768 | `891259196782e5c14231cc5a5a0263c096796d896055e574842dd512a64987ec` |
| 3 | **Anexo de Nube** v1.0 (el que reemplaza al anterior) | 13 704 | `f7e126b1be9ed79a486e3371e3e5a3e9a7e9f4f9dd1df322974bdeb2cb3a0a84` |

El texto de la v1.1 es **el suyo**: el script `empalmar-acuerdo-v1.1.js` empalma los doce grupos
sobre la v1.0 sellada **sin reescribir, parafrasear ni reordenar** nada. El texto no tiene ni un
hueco: los tres datos que él dejó entre corchetes (URL del Anexo, canal de protección de datos y
persona responsable) ya están definidos por el owner. El único corchete que queda —`[registrada por
el sistema]`— no es un hueco: es el campo que el sistema llena al aceptar el Acuerdo.

El Anexo de Encargo tiene **cero placeholders** y conserva la marca. La nota del paquete **copia las
cuatro cosas que la propia marca señala** (el tratamiento de los datos sensibles de salud, el envío
del enlace y del OTP, el plazo de dos días hábiles y la devolución de datos al terminar), para que
pueda responder sobre ellas sin releer el anexo entero.

El Anexo de Nube conserva **seis** corchetes: **tres** del DPA de Google y **tres** del bloque de
firma de la Empresa. Los tres de Google son los únicos que no podemos llenar nosotros, y la nota
los presenta como **pregunta cerrada con dos caminos**: (1) crear la cuenta Google Workspace/Cloud
con DPA —la recomendada, y con eso Google es Encargado y el Anexo dice «transmisión» sin
autorización del Titular—, o (2) mantener la cuenta de consumo y redactar la autorización expresa de
transferencia como instrumento separado.

### La lección (trampa 95)

**Al abogado se le manda un documento con hash: la respuesta va a venir contra ese texto, y sin hash
nadie puede probar cuál era.** El archivo que llega por correo es una copia; el `SHA256SUMS.txt` del
paquete es lo que permite verificar que el documento que tiene el abogado es el que tiene el
sistema, y la respuesta se aplica contra ese texto.

Y la marca de revisión pendiente **no se quita por buena voluntad**: se quita con la revisión, y el
motivo de la quitada dice quién revisó (trampa 86: el dato se llena con la evidencia).

### Verificación

Los tres hashes se recalcularon al armar el paquete y coinciden con los del manifiesto
(`legal-readiness.json → acuerdo.v1_1_hash`) y con los del §1 de la nota. La carpeta del paquete vive
**fuera del repositorio** (`%TEMP%\kair-paquete-abogado`), porque el texto de la v1.1 está en
`.gitignore` a propósito: no es el texto publicado y no debe viajar en el repo ni en el tar.

Barrido de caracteres no latinos limpio en los cuatro archivos del paquete.

**Archivos** — `sgsst-electron-app/docs/gestion-humana/firma-electronica/paquete-abogado-2026-10-26.md`
(nuevo), `PROMPT.md` (trampa 95), `sgsst-electron-app/BITACORA.md` y `Historial.md`.

## 📦️969 · El d03 del manifiesto: la evidencia dice dónde se probó cada parte

*26-oct-2026 · el punto `d03` del manifiesto · y una mina de aislamiento de tests*

### Qué se cerró

`legal-readiness.json` → `d03.probada: true`, con la evidencia del D-03 (2 926 caracteres).
**Solo cambió esa sección**: el parche compara el objeto entero antes y después e imprime qué
secciones cambiaron.

### Las dos fuentes de la evidencia, y la evidencia dice cuál es cuál

**1. La suite automatica** prueba los cuatro puntos del bloqueo **en las dos direcciones**
(`tests/excepcion-habilitacion.test.js`):

| Punto | Sin excepción | Con excepción |
|---|---|---|
| (i) creación | "sin excepcion NO se crea la solicitud" | "con excepcion la solicitud SI se crea" |
| (ii) commit | "sin excepcion vigente NO se firma" | "con excepcion vigente la firma pasa y queda escrita" |
| (iii) consentimiento | "sin excepcion NO se crea" | "con excepcion SI se crea" |
| (iv) doble firma | "sin excepcion vigente NO se crea el hijo" | — |

Más el ciclo de vida de la excepción: "agotado el alcance deja de servir", "cerrar la deja sin vigor y
queda escrito" y "la migracion 036 la vuelve append-only de verdad".

**2. La producción** (kair-server, 26-oct-2026) probar el mecanismo de punta a punta: la excepción 4
creada con las seis condiciones, usada 2 de 2, **cerrada con el motivo verdadero**, la cara **409
real** observada en el punto (i) creación, y la firma piloto verificada por hash (original
`b7d6f08a`, firmado `188bf065`, evidencia `8db98db0`, manifestación `2b1ba3d3`, 14 eventos).

### El límite, escrito de una

En el servidor real **no** se observaron las caras 409 de los puntos (ii) commit, (iii) consentimiento
y (iv) doble firma. No es un descuido: en el commit el chequeo del D-03 va **antes** de generar el
PDF, y en la doble firma el fallo queda en el **log** del servidor (`firma-dual: error creando hijo`),
no en la respuesta, porque el padre ya firmó legalmente. Esas tres caras están probadas por la suite
sobre el **mismo código** que corre en producción (mismo tar, mismo módulo).

### La lección (trampa 96)

**La evidencia de un control dice DÓNDE se probó cada parte: la suite que pasa no es el servidor que
corre.** Una corrida en el servidor no prueba todas las ramas, y una suite en verde tampoco es una
observación de producción. Un booleano de "probada" es una puerta: lo que la sostiene es el texto de
la evidencia, y ese texto tiene que poder auditarse — **límite incluido**. No se presenta como cierre
lo que es un límite.

### La mina (trampa 97)

Corriendo `node --test tests/readiness-anexo-empresas.test.js` **suelto**, tres tests fallan con
`{ code: 'SQLITE_ERROR' }`; dentro de la suite completa el mismo archivo pasa. No es el archivo:
depende del setup de otro y, solo, no encuentra el esquema.

El riesgo real no es el error: es que el que lo corre suelto **crea que rompió algo** — en este caso,
que el manifiesto estaba mal — y revierta un cambio que estaba bien. Por eso, antes de dar por rota una
cosa, se reprodujo con el estado anterior (fallaba igual con el manifiesto de `HEAD`) y se comparó el
manifiesto antes y después (solo cambió `d03`).

### Verificación

Suite del service: **1753 tests · 1751 verdes · 0 fallos · 2 omitidos**. Barrido de caracteres no
latinos limpio; el manifiesto queda en LF, sin BOM; el `JSON.stringify` con 2 espacios conserva el
formato del archivo.

**Lo que sigue.** El `d03` sale de los pendientes **si el gate lo confirma en el servidor**: el
manifiesto viaja en el tar, así que esto necesita un despliegue. Quedan 13: 8 del abogado (v1.1 ×3,
`n10_4`, `n86`, Anexo de Encargo ×3), 3 del Anexo de Nube (DPA de Google ×2 y la firma por cada
Empresa), la 9A en papel y el flag del D-02.

**Archivos** — `sgsst-electron-app/firma-service/legal-readiness.json` (solo `d03`), `PROMPT.md`
(trampas 96 y 97), `sgsst-electron-app/BITACORA.md` y `Historial.md`.

## 📦️970 · El cierre de la jornada: el bloque de estado y el tablero con las cifras reales

*26-oct-2026 · cierre de sesión*

### Qué es

El bloque de estado del 26-oct en el `Historial.md`: qué se hizo hoy con su evidencia, el gate
medido en producción (**39 items · 25 ok · 13 pendientes · 1 aviso**), los 13 pendientes **con su
dueño**, lo que **no** se hizo y por qué, las dos brechas que son de este equipo (alerta externa y
copia off-site) y dónde quedó cada cosa.

### El hallazgo del tablero (trampa 98)

Al reescribir el tablero aparecieron **cifras viejas**: la fila de la v1.1 decía *"38 969 B,
a88e41af…b7bc5"* y el manifiesto decía *"634b063c…"*. Las dos eran ciertas en su momento: la v1.1 se
re-empalmó con los doce grupos de la respuesta 11A del abogado y creció. El tablero se había escrito
con la cifra de la versión anterior y nadie lo actualizó al re-empalmar.

El riesgo no es un número viejo: es que **quien lo lea lo compare con el archivo, no coincida y
pierda la confianza en todo lo demás** — y, peor, que mande ese hash al abogado como si fuera el
del texto que se va a revisar. Las filas 1, 7, 9, 11 y 12 se actualizaron con las cifras reales
(42 475 B · `634b063c…29d0`), y cada fila pendiente dice **quién la cierra**: el abogado, el owner,
la Empresa o el sistema.

Reglas: las cifras se recalculan contra el archivo, nunca de memoria; el manifiesto y el tablero
dicen lo mismo del mismo objeto; cada paquete revisa las filas que tocó; y cada fila dice quién
la cierra.

### Lo que quedó abierto, dicho de una

1. **La confirmación del despliegue del 📦969** en dos comandos (los tres ítems del grupo `d03` en
   verde y la lista de los 13). El contador bajó de 24/14 a 25/13, que es lo esperado.
2. **El push de los paquetes 967, 968 y 969**: commiteados en `Dev`, no subidos a `origin/Dev`.
3. **La respuesta del abogado**: cuando llegue, el orden es quitar la marca del Anexo de Encargo
   (con su revisión como evidencia) → publicar la v1.1 → llenar el manifiesto → correr la migración
   del 10.4. **Cuatro bloqueantes de un solo movimiento.**
4. **La cuenta de Google Workspace/Cloud** (tú, en Google) y **la 9A en papel** (tú y un trabajador
   de ASEPLUS).
5. **Las dos brechas de este equipo**: el detector de caídas no avisa a nadie (el RTO de 4 h
   cuenta desde que el owner se entere) y los respaldos viven en el mismo servidor que los datos.

**Archivos** — `Historial.md` (bloque de estado + tablero), `PROMPT.md` (trampa 98),
`sgsst-electron-app/BITACORA.md` y este archivo.

## 📦️971 · El documento que describe un servicio y el servicio que describe el documento

**El pedido**: cambiar el enfoque para mantener la cuenta gratuita de Gmail y alinear el Acuerdo de
firma, el Anexo de Encargo y el Anexo de Nube, de modo que el uso de Gmail quede declarado de forma
transparente, limitado a las notificaciones necesarias y sin afirmar un contrato empresarial de
tratamiento con Google que no está acreditado.

**Lo que se encontró al medir antes de redactar.** Tres cosas que el texto decía y el código no:

1. **El correo post-firma adjuntaba el documento firmado y la Constancia** al buzón del firmante
   (`src/services/mailer.js`, `sendSignedCopy`). Con eso, la cuenta de consumidor no recibía "una
   notificación": recibía el contrato completo. Ningún texto podía decir "notificaciones necesarias"
   mientras eso fuera cierto.
2. **La §5 del Anexo de Nube afirmaba "cifrado en reposo", "respaldos cifrados" y "autenticación del
   personal"**. El código dice lo contrario: `better-sqlite3` sin SQLCipher (el cifrado de reposo del
   disco no está confirmado), `backup-firma.sh` hace `sqlite3 .backup` + `tar.gz` **sin cifrar**, y
   el acceso del personal es por `X-Admin-API-Key` sin segundo factor ni identidad por persona.
3. **La §3 del Anexo de Nube seguía diciendo que el servidor estaba en `Etc/UTC`** y que la prueba
   mensual de restauración estaba "pendiente de programar". Ambas cosas ya se habían corregido el 26 de
   octubre (`America/Bogota` verificado, los tres cron instalados). El documento describía un servicio
   que ya no existía.

**El tercer hallazgo es el más importante y el más difícil de ver**: el §3 de un Anexo puede volverse
falso **solo**, sin que nadie lo toque. El servicio cambió (la zona horaria, los cron) y el documento
siguió diciendo la verdad de hace un día. Un documento que describe cómo funciona el servicio no es un
documento histórico: es una **afirmación viva** que hay que contrastar contra el servidor cada vez que
la operación cambia. Por eso el §3 se reescribió con lo medido —copia diaria a las 22:00 hora de
Colombia con `integrity_check`, prueba de restauración mensual el día 1 a las 04:00, detección de caídas
cada 5 minutos **sin aviso a ninguna persona**— y no con lo que el documento ya decía.

**Lo que se hizo, en tres frentes con archivos disjuntos**:

- **Código** (`mailer.js`, `publicFlow.js`, `public.js`, `web/firma/`): el correo post-firma pasó
  a ser un **aviso con el enlace**, sin adjuntar el PDF firmado ni la Constancia, y se creó
  `GET /api/sign/:token/constancia.pdf` para que el firmante baje la Constancia desde el enlace. El
  botón "VER CONSTANCIA" de la mini-app estaba oculto justamente porque el trabajador la recibía por
  correo: ahora se muestra. **El flujo en papel conserva los adjuntos**, y no por convenience: en
  `registrarFirmaEnPapel` la solicitud queda `CANCELLED`, y con ese estado `resolveToken` lanza 410,
  así que el firmante no tiene enlace por el que bajar nada. Sin adjuntar, el firmante en papel se
  quedaría sin su copia.
- **Documentos**: los nueve (Anexo de Nube, Anexo de Encargo, política de la firma, Acuerdo, política
  de privacidad, términos, autorización de trabajadores, soporte e index) quedaron describiendo la
  operación real. Google es **proveedor externo de correo, no subencargado**, porque con una cuenta de
  consumo no hay DPA aplicable; el enlace y el OTP **no son dos factores independientes** porque salen
  por la misma cuenta a la misma dirección; y la cláusula que exige contrato o DPA a los proveedores que
  reciben datos **se conservó** (no se borró para tapar el problema) y se declaró no satisfecha, con sus
  dos salidas reales: migrar a una cuenta con DPA o la autorización expresa y separable del Titular.
- **Manifiesto**: el hash del Anexo de Encargo estaba desactualizado desde el 📦960 —decía
  `189c25b5…` y el archivo era otro— y el de la v1.1 apuntaba al texto viejo. Los dos se recalcularon
  contra el archivo, que es lo único que un hash puede registrar.

**La regla que dejó este trabajo**: *alinear un documento con la realidad no es reescribirlo, es
cambiar lo que el sistema hace y lo que el texto dice, y que los dos digan lo mismo*. Si el texto
dice "notificaciones necesarias" y el código manda el contrato adjunto, el que miente es el texto;
si el texto dice "cifrado en reposo" y la base no lo tiene, el que miente es el texto. **La dirección
de la corrección siempre es hacia el documento, salvo que el documento tenga una promesa que el
servicio cumple y que vale la pena defender** (el RTO de 4 h, el respaldo con verificación de
integridad y la prueba de restauración: esos se midieron y se dejaron).

**Lo que NO se hizo, y por qué**. No se borró la protección contractual del Anexo de Encargo, no se
declaró satisfecha la condición de Gmail, no se presentó el servicio como aprobado y el gate de
primera firma sigue **bloqueado** por ella: `google_dpa` sigue pendiente con el motivo real y las
tres salidas. Tampoco se amplió la vigencia del enlace para que el aviso post-firma no caducara:
eso tocaría la validez y la conservación, que no eran el objeto.

**Números**: suite `1770 · 1768 pass · 0 fail · 2 skipped` (los 2 skipped son pre-existentes); barrido
limpio en los 27 archivos; Anexo de Nube de **3 huecos bloqueantes a 1** (queda el de la condición
contractual, que debe quedar); Anexo de Encargo con 0 huecos; v1.1 de 42 475 B
(`634b063c…29d0`) a 46 579 B (`9b577998…26e7`) con la **v1.0 sellada intacta**
(`52a490a4…10c04`).

## 📦️976 · Las seis decisiones del abogado, aplicadas al código y a los tres documentos

### Lo que llegó, y por qué ninguna se pudo aplicar solo con texto

El abogado devolvió seis decisiones (1.a a 1.f) sobre el Acuerdo v1.1, contestando las seis
preguntas que le llevó el paquete del 27-oct. Tres de ellas **mueven el papel de un actor**:
la 1.a (la Empresa obtiene del candidato su correo personal verbalmente, durante la
contratación), la 1.b (la Empresa es quien remite, con sus propios correos; K+AIR es el puente)
y la 1.f (aprobar el texto no autoriza a publicar). Un texto solo no alcanza: si el Acuerdo dice
que la Empresa remite y el código sigue mandando todo desde la cuenta de K+AIR, el documento
vuelve a mentir, que es exactamente la trampa 99.

### La pregunta que la 1.b obligó a contestar: ¿de quién sale el OTP?

La 1.b, tal como la escribió el owner, es "la empresa es quien realiza el envío, con sus propios
correos". Implementada al pie de la letra, el OTP también saldría por la cuenta de la Empresa, y
eso **debilita la garantía central del servicio**: el código de verificación es el dato de
creación de la firma, y el art. 2.2.2.47.4 num. 1 del Decreto 1074 de 2015 exige que ese dato
corresponda exclusivamente al firmante. Si la Empresa remitiera el código, la Empresa custodiaría
el dato de creación, y el 3.7(a) del Acuerdo sería falso.

La regla que quedó, escrita en el código y no en el papel:

- **El enlace de acceso y el aviso de la firma** los remite la Empresa, desde la cuenta de correo
  que haya configurado en el servicio (`cuentaEnvio.js`, con la contraseña cifrada con la llave
  maestra y con rastro de cada cambio). Si la Empresa no tiene cuenta configurada, salen desde la
  cuenta de K+AIR, como hasta ahora.
- **El código de verificación sale SIEMPRE desde la cuenta de K+AIR.** `mailer.sendOTP` ignora la
  cuenta de la Empresa aunque se le pase, y deja el aviso en el log.

Eso tiene una consecuencia que es una **mejora**, no un problema: cuando el enlace sale de la
cuenta de la Empresa y el código de la de K+AIR, los dos viajan por canales distintos, y el que
tenga acceso al buzón de la Empresa no obtiene por sí solo el dato de creación. El texto viejo
("el enlace y el OTP salen de esa misma cuenta, y por eso no son dos factores independientes")
dejó de ser cierto en cuanto el enlace pudo cambiar de emisor, y se reescribió en los tres
documentos que lo decían.

### La 1.a: el medio personal que el Trabajador confirma (tres orígenes, no dos)

La 1.a resuelve el nudo que se había encontrado el 27-oct: el 3.4(e) describía una garantía
(medio personal obligatorio) que el código no exigía, porque el campo de la mini-app era opcional
y el flag `FIRMA_EXIGIR_MEDIO_PERSONAL_OTP` está apagado a propósito (sin la 9A probada, exigir un
medio personal sería una barrera de acceso al empleo).

Lo que quedó, con las tres decisiones que conviven:

1. La Empresa registra el medio personal al crear la solicitud (`correo_otp`), con la dirección
   que obtuvo del candidato en la contratación.
2. En la pantalla de firma, el Trabajador **confirma** esa dirección con una declaración fija
   ("Confirmo que esta dirección de correo es de mi uso exclusivo, que la Empresa no administra
   este buzón y que yo custodio el código de verificación que se envía a él"). La confirmación la
   exige el **servidor** (422 `MEDIO_OTP_CONFIRMACION_REQUERIDA`): una declaración que un cliente
   armado se salta no es una declaración.
3. El medio tiene **tres orígenes**, no dos: `TRABAJADOR` (lo escribió el Trabajador),
   `TRABAJADOR_CONFIRMADO` (lo registró la Empresa y lo confirmó el Trabajador) y `EMPRESA`
   (lo registró la Empresa y nadie lo confirmó).

El flag `FIRMA_EXIGIR_MEDIO_PERSONAL_OTP` **sigue apagado**: la 1.f-separated aprobación no
autoriza a encenderlo, y la 9A en papel todavía no está probada. Lo que sí cambió es que ahora el
texto y el código dicen lo mismo: el OTP va al medio que el Firmante confirma, o al contacto
registrado por la Empresa si no hay medio personal, con el caso registrado como advertencia
(`OTP_MEDIO_CORPORATIVO`).

### La 1.f: una barrera real, no una promesa

El abogado pidió que la garantía técnica fuera verificable y que **bloqueara** la publicación si
no se cumple. Eso no se puede hacer con un documento, así que se hizo en el código:

- `aprobacionPublicacion.js` y la tabla `gh_firma_aprobaciones_publicacion` (append-only)
  registran la aprobación **jurídica** y la **operativa** por separado, con versión, huella
  SHA-256 del texto, garantía, resultado de las verificaciones, responsable y fecha.
- `agreement.createVersion` con `activa: true` devuelve **409** si no hay autorización operativa
  registrada para esa versión **y ese texto**. Preparar el texto (`activa: false`) es libre:
  publicar no.
- El gate de readiness tiene un item nuevo, `aprobacion_operativa_vigente`, que mira la versión
  que está en vigor y bloquea los dos gates mientras no tenga la autorización.
- El documento nuevo `legal/constancia-aprobacion-acuerdo.html` (publicado en el sitio) lleva el
  texto del abogado íntegro y la garantía definida como se le pidió: qué protege, cómo se
  comprueba, qué bloquea la publicación y qué ocurre si deja de cumplirse.

**Lo que esto deja en manos del owner**: la autorización operativa es suya. Se registra por
`POST /internal/admin/aprobaciones-publicacion` con la versión y la huella del texto aprobado.

### Los tres documentos que tenían que cambiar juntos

El hallazgo del día: la 1.b no rompía **un** documento, rompía **tres**, y en el Anexo de Nube la
afirmación rota estaba en la §3, no en la §5 donde se mira primero.

- **Acuerdo v1.1**: 3.1, 3.3, 3.4(b), 3.4(e), 3.4(g), 3.7(a), 8.7, 10.1 y 10.5(f) reescritos.
  La 1.c quedó en el 3.4(g): versiones inmutables, sin retroacción, y la aceptación previa con su
  huella. La 1.d y la 1.e son el texto del abogado, con una precisión: el 10.5(f)(iv) pedía
  "revisar y corregir las direcciones de destinatario", y el código **rechaza** las direcciones
  inválidas, no las corrige: el numeral dice lo que el código hace. La 10.1 conservó, además del
  texto propuesto del abogado, el párrafo de infraestructura (que incorpora el Anexo de Nube por
  referencia) y la declaración de la condición contractual con sus dos salidas, porque el texto
  propuesto no los menciona y sin ellos el Acuerdo dejaría de incorporar el Anexo de Nube y de
  declarar la condición abierta.
- **Anexo de Encargo** (versión **2026-10-27-b**): §2, §3, §4, §5, §6 y §8. Se añadió la fila del
  **proveedor de correo de la Empresa** (que es proveedor del Responsable, no subencargado del
  Encargado), la obligación de la Empresa de autorizar por escrito el uso de su cuenta de envío
  y de obtener del trabajador su dirección personal, y el bloque de conservación del 8.7 del
  abogado, con los plazos de Google separados de los de Gesstiar.
- **Anexo de Nube** (modelo 1.0): la §3 y la fila de Google. El texto decía "ambos mensajes salen
  por la misma cuenta remitente y a la misma dirección del destinatario", que era falso en cuanto
  el enlace pudo salir de la cuenta de la Empresa.

**Copia publicada**: los siete pares `legal/` ≡ `sitio/` quedaron **idénticos byte a byte**, con el
enlace a la Constancia en la navegación de los seis documentos y en las dos páginas del sitio que
no viven en `legal/`.

### Lo que NO se hizo

No se encendió el flag del medio personal (depende de la 9A). No se declaró satisfecha la condición
contractual de Google: sigue abierta, con sus dos salidas. No se publicó la v1.1 en el servidor ni
se autorizó operativamente ninguna versión: la autorización operativa es del owner. No se cambió
la v1.0 sellada (`52a490a4…10c04`). Y el **Anexo de Nube no se versionó**: el modelo nunca fue
firmado por ninguna Empresa, así que su contenido se ajustó en el sitio y el manifiesto lleva la
huella del modelo nuevo en `anexo_nube.modelo`, con la nota de que no hay copia firmada.

### Verificación

- Suite completa: **1 856 tests · 1 854 pass · 0 fail · 2 skipped** (los 2 skipped son
  pre-existentes).
- El empalme de la v1.1 es determinista: **57 187 B**, SHA-256 `09d69065…123d2`, 0 huecos y 0
  marcadores. La v1.0 sellada sigue intacta.
- Manifiesto recalculado **contra los archivos**: `acuerdo.v1_1_hash`, `anexo_encargo.hash` y
  `anexo_nube.modelo.hash` son los del contenido real.
- Barrido limpio en los 51 archivos del paquete.

### La lección (trampa 100)

**Aprobar el texto de una versión y autorizar a publicarla son dos decisiones, con dos
evidencias.** Y una garantía que no bloquea la publicación no es una garantía: es una promesa.

---

## 📦️977 · La autorización operativa de la v1.0, registrada en producción

### Qué se registró, y por qué la v1.0 y no la v1.1

El gate de readiness tiene un item propio, `aprobacion_operativa_vigente`, que mira la versión que
está **en vigor** —la que firma la gente hoy— y exige que tenga autorización operativa registrada
para **su texto** (`readinessLegal.js`, `_aprobacionOperativaVigente`). En producción esa versión
es la **v1.0** (`52a490a4…10c04`), no la v1.1: la v1.1 todavía no está aprobada por el abogado, y
registrarle la autorización operativa sería **pre-autorizar la publicación de un texto que nadie
aprueba todavía**. Son dos actos separados (trampa 100) y el que se registró es el del texto que
ya está aprobado y en vigor.

Quedó en `gh_firma_aprobaciones_publicacion` con `id = 1`:

| Campo | Valor |
|---|---|
| version | `v1.0` |
| hash | `52a490a4f4ce922109d42fa01ac45632cd62d5242bb82bf6e1967ede55710c04` |
| tipo | `OPERATIVA` |
| fecha | `2026-10-27` |
| aprobado_por | Javier Robles Fontalvo, Representante Legal de Gesstiar S.A.S. |
| responsable_despliegue | Javier Robles Fontalvo, Representante Legal de Gesstiar S.A.S. |
| fecha_creacion | `2026-10-27T21:58:26.540Z` |

La garantía registrada es la del numeral 3 de la Constancia de aprobación (qué protege, cómo se
comprueba, qué bloquea y qué ocurre si deja de cumplirse), y el resultado de las verificaciones
declara las tres comprobaciones una por una. La tabla es **append-only**: lo que se escribió no se
edita ni se borra; una autorización corregida es una autorización nueva.

### Dos verificaciones que mentían, y por qué

El registro salió bien —`HTTP 201`, la fila existe, y la respuesta del servidor trae el texto con
las tildes correctas— pero dos consultas de verificación dieron negativo. Las dos **eran las
consultas**:

- `SELECT ... instr(garantia, char(233))` dio `REVISAR`. **233 decimal es la `é` (hex C3A9), no la
  `ó`: el código de la `ó` es 243 (C3B3)**. Y el texto de la garantía no tiene ninguna `é`, así que
  el `CASE` caía en la rama equivocada con el dato sano. Reproducido en local antes de corregir:
  `instr(texto, char(243))` = 12 y `char(243)` = `C3B3`.
- `grep 'aprobacion_operativa_vigente'` sobre el reporte no encontró nada. El reporte en texto
  imprime el **título** del item ("Aprobación operativa de la versión vigente"), no su id de
  máquina; y un item que ya pasó a OK **desaparece de la lista de "Faltan N bloqueante(s)"**. La
  ausencia era justamente la buena noticia.

El orden correcto es el que se aplicó: primero el registro, después las comprobaciones, y cuando
una comprobación contradice la evidencia que ya se vio, **el sospechoso es el verificador**. Esa
lección queda como trampa 101 en el `PROMPT.md`.

### El defecto del runbook que apareció en el camino

El runbook de despliegue usaba `$(cat /opt/kair-firma/admin-key.txt)` **sin `sudo`** (en
`docs/gestion-humana/firma-electronica/PLAN-DESPLIEGUE-PRODUCCION-2026-10-20.md`). Con el operador
`javier` eso da `Permission denied`: el archivo no es legible por el usuario de despliegue y el
`curl` se queda sin cabecera. Corregido a `$(sudo cat ...)` en este paquete.

### Qué sigue abierto

La v1.1 **no** está autorizada ni publicada: cuando el abogado apruebe su texto, esa versión
necesita su propia autorización operativa, con su propia huella. Siguen pendientes la 9A en papel,
la 10.4 (que solo se puede probar cuando exista una versión nueva activa), el flag del medio
personal (D-02), el envío del paquete al abogado, la publicación de `gh-pages`, la firma del Anexo
de Nube y del Anexo de Encargo por ASEPLUS, y una excepción de habilitación nueva para ASEPLUS.

---

## 📦️978 · Los ocho controles que el texto promete y el código no cumplía

### Lo que llegó

El abogado devolvió el Acuerdo v1.1 el 27-oct-2026 con **tres críticos, seis problemas de coherencia, tres de datos
personales, dos de conservación y ocho controles técnicos**, y una instrucción explícita: **no autorizó la publicación**.
Su orden fue: (1) corregir las contradicciones internas, (2) resolver y documentar la evaluación del canal de correo,
(3) verificar los controles técnicos, (4) pruebas documentadas de escenarios normales **y de fallo**, y (5) aprobar la
versión jurídica definitiva y, **por separado**, autorizar la publicación.

El 📦978 es el paso (3): el código que hace que las promesas del texto sean ciertas.

### Los ocho controles, y qué era verdad de cada uno

Se verificaron los ocho contra el código (no contra el texto), con dos exploradores independientes:

| Control | Lo que decía el texto | Lo que hacía el código |
|---|---|---|
| A · HMAC del OTP | la clave no está en la base | **cumplía** |
| B · caducidad 600 s / 5 intentos | expira a los 600 s, 5 intentos | **parcial**: el bloqueo era blando y la caducidad no se aplicaba a las filas heredadas |
| C · un token vigente | una sola firma viva | **cumplía** |
| D · verificación del correo personal | el Trabajador confirma el medio | **parcial**: con el flag apagado solo un `logger.warn` y el OTP salía igual |
| E · huellas de bytes exactos | el hash es del documento exacto | **cumplía** |
| F · Constancia con los anexos | la Constancia identifica los anexos | **parcial**: **lo prometido no existía** (cero coincidencias de "anexo" en los generadores) |
| G · conservación y respaldos | respaldos y supresión | **parcial**: los respaldos no se cifraban y la supresión no los alcanzaba |
| H · canal de correo | el aviso queda registrado | **cumplía con matiz**: el OTP salía siempre de K+AIR, pero el rastro no decía qué cuenta envió |

El caso I fue el que más dolió: el 3.4(e) promete que el aviso `OTP_MEDIO_CORPORATIVO` queda "en el registro de
operaciones del servicio" y que ese registro "no puede suprimirse". En el código, ese aviso era **una línea de
`logger.warn` a stderr**: no entraba a `gh_firma_eventos`, el logger redactaba el `id_empresa`, y el flag `riesgo_47_4`
se calculaba y se tiraba. El texto prometía un registro protegido que no existía. Esa es la trampa 99 al revés.

### Los cuatro cambios de código

1. **El buzón corporativo se rechaza SIEMPRE.** El control dejó de depender de `FIRMA_EXIGIR_MEDIO_PERSONAL_OTP`: o el
   código no sale a un buzón que la Empresa pueda leer, o no sale. Y el aviso es un **evento** (`OTP_MEDIO_CORPORATIVO`)
   en `gh_firma_eventos`, que es append-only. El rechazo se evalúa **antes de escribir nada**: resolver el destino
   después de generar el OTP dejaba la fila en `OTP_SENT` con un código que nunca salió por correo y sin evento que lo
   explicara. Una firma fantasma, con un código vivo que nadie tiene.
2. **La confirmación del medio es obligatoria para CUALQUIER destino.** Antes solo se exigía cuando el destino era
   exactamente el medio que había registrado la Empresa: el Trabajador podía declarar otro buzón, el código salía ahí sin
   que nadie declarara nada, y la confirmación quedaba archivada solo a veces. Ahora es la condición del envío. Y la
   dirección que se archiva es **la que recibió el código**, no la de la fila (que puede ser otra): con eso se cierra la
   trampa de `registrarConfirmacion`, que devolvía un 400 **después** de que el OTP ya había salido.
3. **El bloqueo del OTP es duro.** `OTP_LOCKED` estaba entre los estados que permitían reenviar, y el reenvío ponía los
   contadores en cero: el límite de cinco del 3.4(e) no era un límite, era una pausa. Ahora el bloqueo es terminal y la
   salida es una **nueva solicitud**. Esto cambia el texto: el 3.4(e) decía "se requiere un nuevo OTP o una nueva
   solicitud", y en la v1.2 queda "se requiere una nueva solicitud".
4. **La caducidad alcanza a las filas heredadas.** Sin `fecha_otp_enviado` no se puede probar que el código sea vigente, y
   un código del que no se puede probar la vigencia no se valida: se **falla cerrado**. El Trabajador no queda atrapado:
   el reenvío sigue funcionando en `OTP_SENT`, y ahora el `se_puede_reenviar` del error dice la verdad (si el destino es
   un buzón corporativo, el reenvío no procede y la salida es el papel).

Además: la Constancia incluye los anexos que rigen la firma con su versión y su huella SHA-256; hay una declaración
expresa por documento de que **no** contiene datos sensibles de salud (política de prohibición: el servicio no recibe
documentos con datos de salud); y los respaldos van cifrados, con una purga a nivel de registro que alcanza a las copias
y una poda que respeta el `hold_legal`.

### El script que rompió 24 archivos de test

Lo que más tiempo llevó, y casi dejó el working tree dañado, fue un script propio: uno que metía la confirmación del medio
en los 68 cuerpos de `/identify` de 24 archivos de test. La primera versión **metía los campos al principio del objeto**
en vez de al final, y dejaba los archivos con una línea así:

```js
.send({
, medio_otp_confirmado: true, medio_otp_version: '1.0'tipo_identificacion: 'CC',
```

Sintaxis rota en 24 archivos. Lo que lo hizo recuperable fue una regla que ya estaba en el `PROMPT.md`: **el `git diff`
contra `HEAD` tiene que ser exactamente el cambio que el script dice hacer**. El diff mostró los cambios de otro worker
(19 archivos de test que ya estaban tocados y **no** commiteados) mezclados con los míos. `git checkout` no servía:
se llevaba por delante el trabajo ajeno. Hubo que escribir un reparador que deshacía la transformación exacta, restaurar
un archivo desde `HEAD` (el único que no tenía trabajo ajeno) y **re-aplicar el script con el bug corregido**.

La lección queda como trampa 102: **un script que edita archivos en lote no se puede deshacer con git si los archivos no
están commiteados**.

### El 500 que era un ReferenceError

Cambiar el desbloqueo del reenvío dejó una referencia a una variable que ya no existía (`wasLocked`), y el `catch` genérico
se la comió a todos los errores de negocio: 14 tests de reenvío fallaron con **500 INTERNAL_ERROR** en vez del 422 que
corresponde. El síntoma no era "la lógica está rota": era una variable que no carga (la trampa 63, pero en local). Queda
como trampa 103.

### Lo que quedó

Suite completa: **1892 tests, 1890 pass, 0 fail, 2 skipped**. Barrido de caracteres no latinos: limpio en los 62 archivos
tocados. `pdfGen.js` sigue en CRLF puro (898) y `tests/routes/public.test.js` sigue en CRLF con BOM (976): el EOL de cada
archivo lo fija su test y no se movió.

Y sigue en pie la regla del 📦977: **aprobar el texto y autorizar a publicarlo son dos decisiones**. Este paquete deja el
código listo; la publicación de la v1.2 la autoriza el abogado, y después el owner.

## 📦985 · El listado de incapacidades salía vacío: un grep de "0 consumidores" que mentía

*28-oct-2026 · el mapeo del 📦866 · la lista de archivos de la estructura · los cuatro handlers de ausentismo*

### Lo que se veía

La pantalla "Registros de Ausentismo" de Tempoactiva salía vacía, con los dos
dropdowns en "Cargando años..." para siempre. **Los datos no faltaban**: el Excel
`GI-FO-076 AUSENTISMO POR ARL Y EPS 2024.xlsx` estaba en la carpeta 3.3.6 con
**1.275 registros** (hoja "Tempoactiva 2024").

### El bug de origen estaba en un commit de hace tres semanas

`33d40d90` (📦863-867, Fase 3) quitó el campo `files[]` del JSON que produce
`Portear/src/map_directory.py`. En el mensaje del commit está la razón:

> Fase 3, 📦866: fuera `files[]`, `file_count`, `dir_count`, `errors` por nodo
> ... esos mismos 0 consumidores (grep)

**Ese grep estaba mal.** `main.js` leía `node.files` en los cuatro handlers de
ausentismo: el listado, el PRI.xlsx, editar fila y eliminar fila. Cuatro
consumidores, cero registrados.

La consecuencia se midió el 28-oct-2026 en el portátil: Tempoactiva tiene
`files: []` en **sus 364 carpetas** (fue re-mapeada con la versión nueva) y 269
carpetas con archivos en disco. El handler no encontraba ningún `.xlsx`, lanzaba
`No hay archivos .xlsx en la carpeta de ausentismo` y el renderer capturaba el
error dejando la tabla vacía.

Las otras tres empresas (Temposum, Aseplus, Asel) no se han re-mapeado: guardan
la lista vieja y por eso a ellas les funciona. **Era una bomba de tiempo**: el
próximo re-mapeo de Temposum la reventaba igual.

### El segundo defecto: la pantalla mentía

Las tres ramas de error del renderer (falta el archivo, no hay registros, la
carga falla) **no llamaban a `populateDynamicFilters()`**. Los dropdowns
quedaban en "Cargando años..." para siempre: la pantalla **decía que estaba
cargando cuando ya había terminado con error**. Por eso el bug se veía como
"faltan los datos" y no como "el archivo no se encontró".

### El arreglo

`main/structure-files.js` (nuevo) resuelve los archivos de un nodo de la
estructura: si el nodo trae `files[]` se respeta (las empresas mapeadas antes
del 📦866), y si no, **lee la carpeta del disco**. `node.path` sí es confiable:
el mapeo siempre lo guarda. El formato es el del config viejo — `extension` CON
punto y con la capitalización original (`.xlsx`, `.XLSX`) — porque los handlers
comparan contra `'.xlsx'`, no contra `'xlsx'`.

Los cuatro handlers quedaron usando el helper, y el renderer llena los filtros
también en las tres ramas de error.

Medido end-to-end contra el Drive real: Tempoactiva pasa de 0 a 1.275 registros.
Temposum, Aseplus y Asel quedan igual que antes, porque su lista del config se
respeta. Además se comprobó que el índice que el listado manda al editor y el
que el Python usa para escribir (`fila_excel = 8 + row_index`) apuntan a la
misma fila en las cuatro empresas: 0 filas descartadas intercaladas por el
filtro del handler.

### Lo que hay que llevarse

**Un grep de "0 consumidores" es una afirmación, no una prueba.** Cuando se
quita un campo de un contrato, el grep tiene que buscar el *uso*, no el *nombre
del campo*: `node.files`, `node['files']`, `dir.files` y `files[]` son cuatro
formas de escribir lo mismo, y un grep del nombre literal se las pierde todas.
Acá se quitó `files[]` del JSON y el grep buscó `files` en el script Python, no
en `main.js`, que es donde estaban los cuatro consumidores.

La forma que sí funciona: **buscar el productor y el consumidor por separado**.
El productor es `map_directory.py` (qué campos escribe). El consumidor es quien
lee el JSON (`main.js`, los bridges, el renderer). Un campo no está "muerto"
porque nadie lo mencione en el archivo que lo produce.

Y el corolario: **un contrato que se ensancha en silencio es un contrato
roto**. El mapeo siguió funcionando, el mapeo se siguió ejecutando, y por eso
nadie notó que la app había dejado de encontrar archivos. Lo que rompió fue el
consumidor, tres semanas después, y sin ningún error visible.

---

## 📦986 · El Python embebido: un `.gitignore` se comió el runtime y nadie lo notó hasta que alguien quiso registrar una incapacidad

*28-oct-2026 · el runtime de Python · `Portear/python-embed` · lo que el instalador realmente lleva*

### El síntoma

El formulario de registro de incapacidades no funcionaba en el portátil. No por
el bug del 📦985: por otra cosa. `Portear/src/actualizar_ausentismo.py` hace
`import pandas as pd` en la línea 9, y **en esa máquina ningún Python tenía
pandas**.

### Lo que había

`Portear/python-embed/` tenía las 143 librerías instaladas — pandas 2.2.3,
openpyxl 3.1.5, numpy 2.4.3, todas compiladas para **cp311** — pero **le faltaba
el runtime**: ni `python.exe`, ni `python311.dll`, ni `python311.zip`, ni el
`python311._pth`. Es decir: un Python embebido al que le copiaron las librerías
y le olvidaron el intérprete.

Y `python-embed/` está en `.gitignore` (`.gitignore:46`). El runtime **nunca
estuvo en el repo**.

### Por qué la app no avisaba

`findPython()` en `main.js` recorría sus candidatos y sólo comprobaba
`python --version`. Eso deja pasar cualquier Python del PATH: el 3.14 de esta
máquina responde `--version` y no tiene pandas. El error aparecía **a mitad de
uso** — `ModuleNotFoundError: No module named 'pandas'` al registrar — sin
ninguna pista de que faltara el runtime.

El check de arranque (`check-dependencies`) tampoco lo veía: sólo miraba que
existieran los archivos `.py`. Y el comentario del propio código decía "Esto
garantiza que se use el Python con todas las dependencias instaladas", que no
era cierto.

### El agujero de verdad: el instalador

`extraResources` en `package.json` copia `Portear/python-embed` → `resources/python-embed`.
Pero como esa carpeta está en `.gitignore`, **en cualquier build sin preparar el
embed electron-builder no copia nada** y la app instalada queda sin Python.
Comprobado en el portátil: `C:\Program Files\K+AIR\resources\` tiene
`python-scripts` (los 19 `.py`) y **no tiene `python-embed`**.

El `Portear/README.md` afirma que "a partir de v0.1.80 Python está empaquetado
con el installer de K+AIR". En esta instalación no lo está. O el README miente
o el paso se saltó: `scripts/prepare-python-embed.bat` tiene que correrse **en
la máquina que compila**, antes de `npm run build:win`, y no hay nada en el
build que lo exija.

### El arreglo

`main/python-deps.js` (nuevo): `pythonTieneDependencias(pythonPath)` importa
pandas y openpyxl en el intérprete y responde true/false. Nunca lanza — para un
chequeo de arranque interesa saber "no sirve", no recibir una excepción.

`main.js`: `findPython()` valida las dependencias en los tres bucles (proyecto,
PATH y rutas comunes) y, si encuentra ejecutables que no las tienen, sigue al
siguiente candidato; si ninguno sirve, el error lo dice y menciona
`prepare-python-embed.bat`. `check-dependencies` calcula `hasDependencies` y
deja de contar como disponible un Python sin deps: **el error sale al arrancar**,
no cuando el usuario intenta registrar.

En el portátil se completó el runtime (embeedable oficial 3.11.9 de python.org,
11,2 MB; `python311._pth` apuntando a `Lib\site-packages` con `import site`),
reusando las 143 librerías que ya eran cp311. Verificado: el registro real,
corrido sobre una **copia** del Excel de Tempoactiva, escribió en la fila 1283
(la primera libre) con los datos correctos.

### Lo que hay que llevarse

**Un `.gitignore` no solo esconde archivos del repo: los saca del build.**
`extraResources` no avisa cuando la carpeta de origen no existe; simplemente
no copia nada, y el artefacto sale sin una pieza entera. Si una carpeta tiene
que estar en el instalador, su ausencia tiene que **romper** el build, no
pasar desapercibida.

Y el patrón de chequeo: **"responde" no es "sirve"**. `--version` prueba que el
binario arranca; no prueba que pueda importar lo que los scripts necesitan. Un
chequeo de dependencias tiene que hacer `import` de verdad, como hace ahora
`pythonTieneDependencias`.

## 🔴 El control que comparaba el Acuerdo contra una versión que ya no era (30-oct-2026 — línea legal v1.3)

### El rojo que nadie miró

La línea legal se cerró en v1.3 el 30-oct-2026, aplicando la especificación del abogado (T1, T2, D1, E1, E2,
N1 a N6). Al correr el readiness contra el texto nuevo, el control textual del Acuerdo salió **rojo**:
"Faltan cláusulas: Versión del Acuerdo: v1.1".

El texto no decía v1.1. Decía v1.2. Y el control llevaba **semanas** diciendo que el texto no servía, sin que
nadie lo notara.

### Por qué un control escrito a mano se queda viejo

`analizarAcuerdo(docAcuerdo.texto, 'v1.1')` recibía la versión **declarada a mano**, en el código. El archivo
que se revisaba sí venía del manifiesto (`acuerdo.v1_1_archivo`), y ese sí se actualizó cuando la v1.2 pasó a ser la
candidata. Pero la cadena con la que el texto se comparaba se quedó en la v1.1.

El resultado es un control que **parece** verificar el documento y en realidad verifica una constante: si el
texto hubiera seguido diciendo v1.1 para siempre, el control habría seguido en verde sin mirar el contenido. El
control no estaba roto por el texto: estaba roto por su propia forma de preguntar.

Y hay un segundo motivo por el que nadie lo notó: **el readiness no se corría contra el texto nuevo**. El
readiness es un script que se ejecuta; si nadie lo ejecuta contra el candidato, el candidato no existe para él. Un
control que no se corre no está en rojo ni en verde: no está.

### El gemelo: el control que exigía la regla que el abogado acababa de borrar

La segunda mitad del bug era más silenciosa y más fea. El control textual del 8.6 (`_textoRetencionV12`) exigía
**la redacción vieja**: que el texto dijera "retención por plazo no declarado" y "lo reporta a la Empresa".

D1 eliminó exactamente ese mecanismo. Así que, en el mismo cambio:

- el texto nuevo dejaba de decir la frase que el control exigía, y
- el control nuevo tenía que exigir la regla nueva (la tabla supletoria que administra K+AIR), y
- el **12.7** y el **3.6(g)** seguían prometiendo el mecanismo viejo, y el 12.7 hasta remitía al 8.6(h) como si
  su contenido fuera el de antes.

Un control de un numeral es un **contrato bidireccional**: tiene que exigir lo que el texto dice **y rechazar** lo
que el texto dejó de decir. El código tenía los dos problemas, pero con nombres distintos: el control pedía una
frase que ya no era, y el código hacía una cosa que el texto todavía prometía.

### Lo que se hizo

1. `_versionAcuerdoEsperada(datos, rutaArchivo)`: la versión esperada sale de `manifiesto.acuerdo.version`; si no
   está, del nombre del archivo; y solo si no está en ninguno de los dos, vuelve a `'v1.1'` como último recurso.
2. `_textoRetencionV13`: el control textual pasó a exigir la regla de la v1.3 (el piso de veinte (20) años desde el
   cese, la tabla supletoria que administra K+AIR a falta de plazo declarado, su fundamento y su punto de inicio,
   y que un cambio no recalcula históricos) **y a rechazar** la redacción vieja: si el texto vuelve a traer "hold
   por plazo no declarado" o "lo reporta a la Empresa", el control falla.
3. El barrido del texto por las frases del mecanismo retirado encontró el 12.7 y el 3.6(g). Los dos se corrigieron
   en la v1.3 antes de mandarse al abogado.
4. Test nuevo: `readiness · AUSENCIA: un texto que todavía promete el hold por plazo no declarado NO pasa`.

### Lo que hay que llevarse

**Un control que compara contra una constante no comprueba el documento: comprueba la constante.** Y un control
que no se corre contra el texto nuevo no está en rojo: no está.

El patrón general que dejó la jornada: **un documento legal que cambia de fondo tiene tres consumidores** — el
texto, el código que lo cumple y el control que lo verifica. Si se cambia uno y no los otros, el sistema no falla:
**se contradice en voz baja**. Por eso hoy, cuando una regla de fondo cambia, el orden es: (1) barrer el texto por
las frases del mecanismo retirado, (2) cambiar el código, (3) cambiar el control para que exija lo nuevo y
rechace lo viejo, y (4) correr los tres contra el mismo artefacto.

## 🔴 Un script que inserta una clave no es idempotente: la tercera corrida deja la clave repetida (30-oct-2026 — línea legal v1.3, despliegue)

### El síntoma

`legal-readiness.json` (el manifiesto legal) tenía **la misma clave repetida tres veces** en el bloque `acuerdo`:

    "version": "v1.3",
    "version": "v1.3",
    "version": "v1.3",

El archivo es **JSON puro** y `JSON.parse` lo aceptaba sin quejarse: en un JSON, la clave repetida no es un
error, gana la última. Es decir que el manifiesto llevaba tres `version` y la que mandaba era la última: el
archivo **parecía** correcto, el parser no daba ningún error, y casi todos los chequeos pasaban. Lo que no
pasaba era nada: la primera clave había desaparecido sin dejar rastro.

### Por qué pasó

`actualizar-manifiesto-v1.3.js` insertaba la clave con un reemplazo literal:

    m = m.replace(/"v1_1_fecha":\s*"[^"]*"/, '"version": "' + version + '",\n    "v1_1_fecha": "' + hoy() + '"');

El patrón `v1_1_fecha` **seguía estando después de la primera corrida** (el propio script lo volvía a escribir),
así que la segunda corrida volvía a encontrarlo e insertaba OTRA `version`. Y la tercera, la misma. El script
se había corrido una vez por cada ronda de la línea legal, y nadie miró el archivo crudo: se miraba lo que el
script imprimía, que se veía perfecto.

### El gemelo: las notas se buscaban por un prefijo de texto

El mismo script buscaba las notas del manifiesto por un **prefijo de texto** ("Modelo sin firmar: el 30-oct-2026
se migraron..."). Eso funciona **una vez**: en la segunda corrida la nota ya era la nueva, el prefijo viejo no
estaba, y el script salía con error sin tocar nada. Un script que se puede correr **una sola vez** es un script
que no se puede verificar ni re-ejecutar, que es justo lo contrario de lo que se le pide a un script que genera
evidencia.

### Lo que se hizo

1. La clave se **actualiza si ya está**, y solo se inserta si no está: el script ahora es **idempotente**, y se
   verificó corriendo dos veces seguidas — el archivo queda byte a byte igual.
2. Las notas se escriben con `ponerEnBloque`, que las busca por **la clave que las contiene** (`nota` dentro de
   `acuerdo`, de `anexo_encargo` y de `modelo`), no por un prefijo de texto.
3. `ponerEnBloque` ahora reconoce un **string JSON completo** (`(?:[^"\\]|\\.)*`) y no solo `[^"]*`: con el
   patrón viejo, un valor con comillas escapadas se cortaba en la primera.
4. `reemplazarNota` se eliminó: era código muerto.

### Lo que hay que llevarse

**Un JSON con la clave repetida no da error: da un archivo que parece correcto y una clave que desapareció sin
que nadie lo notara.** Y un script que genera evidencia tiene que ser **idempotente por construcción**: correrlo
dos veces tiene que dejar el archivo igual, porque la segunda corrida es la que verifica que el archivo es el que
creemos.

Un detalle que salió en el camino y que conviene no olvidar: el `SHA-256` del manifiesto **no cambió** al
arreglar la clave repetida, porque el manifiesto no se hashea a sí mismo. Lo que cambió fue el archivo. **Un hash
verifica un archivo, no dice si el archivo está bien formado.**

## 🐗 El 409 que tumbaba 33 firmas y el hash que se copiaba cinco veces (2026-10-30)

### El bloqueo que no pedía nadie

Al cerrar la línea legal del abogado, el servicio empezó a devolver **409 EMPRESA_NO_HABILITADA** en firmas
que antes pasaban: **33 pruebas en rojo de golpe**. El origen estaba en `manifiestoLegal.js`, en la función
que archiva los anexos de la firma, y el bloqueo era este: si la Empresa no tenía firmado el Anexo de
Encargo, no se archivaba nada y la firma se caía.

Tres cosas estaban mal, y ninguna se veía leyendo el código:

1. **No era lo que pedía el abogado.** El C-1 (el literal está en el Acuerdo v1.4, §3.6(h)) dice que, si la
   Empresa no ha suscrito el **Anexo de Nube**, el servicio no permite crear solicitudes de firma. El bloqueo
   que se inventó era por el **Anexo de Encargo**, que es otro documento y que el C-1 no menciona.
2. **Contradecía el invariante que el propio código documentaba.** En `publicFlow.js`, junto a la llamada, hay
   un comentario que dice que `registrarAnexosFirma` **no propaga errores a propósito**, porque si la migración
   045 todavía no está aplicada la firma no debe caerse. El bloqueo nuevo estaba **fuera** del `try`, así que sí
   propagaba: exactamente lo que el comentario decía que no iba a pasar.
3. **Estaba en el peor lugar posible.** `registrarAnexosFirma` se llama **dentro de la transacción** del commit,
   después de que la firma ya se escribió. Tirar ahí un error deshace la firma: el trabajador firmó, el
   sistema le dice que no firmó, y el estado del mundo no es ninguno de los dos.

Lo que sí era verdad es que la suscripción del Anexo de Encargo se exige **al crear la solicitud** (en
`empresa.js`, `verificarHabilitacionFirma`), con su excepción auditable. Si esa excepción existe es
precisamente para que exista una vía legítima: **una firma que llegó hasta el final por una vía legítima no
se deshace.** El archivado no juzga la suscripción, la registra.

### La receta del hash estaba copiada cinco veces

Con C-2 la composición del `evidence_hash` pasó de 17 campos a 26 (el alcance de la aceptación: los anexos que
rigen la firma, la matriz de finalidades, el medio y la fecha). Y eso destapó algo más valioso: **esa composición
estaba escrita cinco veces, una en cada prueba que recomputa el hash**, y cada copia era una receta distinta.
Las cinco fallaron a la vez, cada una por su cuenta, y el arreglo fue cinco ediciones.

Ahora vive en **una sola** función, `buildEvidenciaFirma` (`tests/helpers.js`), que es la receta de
recomputación por terceros. Las cinco pruebas la usan. `canonicalJSON` ordena las claves, así que lo que importa
no es el orden del objeto: es **el conjunto de campos**.

### Lo que hay que llevarse

**Un bloqueo es una afirmación sobre la ley, y hay que poder señalar de dónde sale.** Si el código dice "no se
puede" y el documento no lo dice, el código se está inventando la regla. Y cuando el documento **sí** lo dice,
tiene que decir **la misma cosa**: el C-1 habla del Anexo de Nube, no del Anexo de Encargo, y esa diferencia de
una palabra era la diferencia entre 2 059 pruebas verdes y 33 rojas.

**El comentario que explica un invariante es un contrato, no una nota.** Si el código dice "esto no propaga
errores", agregar un `throw` por encima del `try` no es un detalle de implementación: es romper el contrato en
silencio, y nada lo avisa hasta que la suite se pone roja.

**Una receta de verificación que está copiada en varios lados es una receta que se va a desincronizar.** El
`evidence_hash` es, por definición, un contrato con un tercero: ese tercero tiene que poder recomponer el
conjunto de campos desde los datos publicados y obtener el mismo hash. Si la definición del conjunto está
duplicada, el contrato tiene varias versiones y solo una puede estar bien.

Y un detalle que se lleva consigo: **la suite es la que dice la verdad sobre el alcance de un cambio.** El
bloqueo del 409 no lo detectó una revisión del código: lo detectaron 33 pruebas que fallaron a la vez, y la
pregunta útil no era "¿qué prueba se rompió?" sino "¿por qué se rompieron 33 a la vez?". La respuesta —un solo
bloqueo en un solo camino— era la que cambiaba todo.

## 🐗 La huella que estaba bien en un archivo y mal en otros, y el «pendiente» que convivía con la decisión (2026-10-31)

### La huella del Anexo de Nube

Una segunda revisión del paquete abrió seis puertas. La primera se llama «huella de A3 rota» y es
la más instructiva de las seis, porque **todo estaba en verde**.

El manifiesto legal declaraba `75deec1c…c286` (47 308 B) para el Anexo de Nube. El
`SHA256SUMS.txt` del paquete declaraba lo mismo. La nota al abogado declaraba lo mismo. El
programa que arma el paquete **verifica el manifiesto contra los archivos reales y sale con
código 3 si no coinciden**, y esa verificación pasaba.

Pero el **cuadro de 96 requisitos** y el **checklist** pedían aprobar ese mismo Anexo de Nube con
`263d81da…cc4d512` (46 816 B). Dos huellas del mismo archivo, en dos documentos distintos, en el
mismo paquete. El cuadro llevaba además **las dos**: la vieja en el §1.5 y en el §2.3, y la nueva
en el resumen.

La causa no fue un error de cálculo: fue que el Anexo de Nube **cambió de bytes** (por las
correcciones del abogado) y **el cuadro no se regeneró**. El manifiesto sí, porque lo regenera un
programa. El cuadro no, porque es un documento escrito a mano que replica datos de otros.

### Lo que hay que llevarse

**Una comprobación automática solo cubre los archivos que la comprobación mira.** Que el
manifiesto y el paquete coincidan no dice nada del cuadro: son dos consumidores distintos del
mismo dato, y el segundo era una transcripción manual.

**La huella no se escribe a mano en ningún documento que se entregue.** Se toma del manifiesto. Y
cuando cambia el archivo, quien cambia el archivo tiene que regenerar **todo** lo que lo nombra, no
solo lo que un programa produce. Un documento que replica datos de otro es un documento que se
puede quedar viejo, y un documento viejo que se entrega para aprobación es peor que uno ausente:
pide aprobar algo que no es lo que se va a aprobar.

### El «pendiente» que convivía con la decisión

La segunda puerta: cinco pasajes de los textos seguían diciendo que el papel de Google
«requería validación profesional escrita», **al lado** de la determinación del abogado que ya
decía otra cosa, con su literal, en tres secciones del Anexo de Encargo y en la ficha del Anexo
de Nube. El propio abogado lo había formulado: «un documento contractual no puede afirmar a la
vez que la calificación está pendiente y que ya está decidida».

Lo grave no es la frase: es que **el documento se contradecía a sí mismo**, y un documento que se
contradice a sí mismo no se puede aprobar por partes, porque no hay una versión que aprobar.

Hay tres formas de que una decisión quede escrita sin que el documento lo sepa:

1. **Queda un «pendiente» al lado.** La decisión se aplicó en tres secciones y en el cuarto
   pasaje sigue la duda. Es lo que pasó.
2. **Queda una nota vieja en el inventario.** El `legal-readiness.json` seguía diciendo que el
   papel de Google «queda pendiente de validación profesional escrita». El manifiesto no se
   regenera entero: su nota se envejece sin que nadie lo note.
3. **La tabla replica un dato que otro documento escribió.** El cuadro decía que las finalidades
   (d), (f) y (g) estaban habilitadas de forma condicional; la matriz de finalidades las traía
   como «Propuesta; no habilitada». El cuadro estaba bien según la letra de J4; el documento
   estaba mal. Y el documento es el que se firma.

**Regla que sale de esto:** cuando se aplica una decisión a un documento, **se busca en todo el
documento la misma decisión en otros lugares** —incluidos los inventarios, las notas de los
manifiestos y las tablas que replican datos— y se corrigen todos. No basta con corregir el
pasaje que la revisión señaló: hay que corregir los que nadie señaló y que dicen lo mismo.

Y una regla de fuente: **la matriz de finalidades se editaba en un lado y el documento mostraba
otro.** El documento se genera desde `config/matriz-finalidades.json` con un programa idempotente
que escribe `legal/` y `sitio/` a la vez; ese lado está bien. El lado que se editaba a mano era el
documento. Cuando hay una fuente única, **cualquier edición manual es una segunda fuente** que
tarde se contradice con la primera.

## 🐗 El deber del §6 sin puerta, y el recálculo que iba a mover de más (2026-10-31)

### El hueco: un deber escrito que el código no tenía cómo cumplir

La cuarta puerta de la segunda revisión era la única que era **código**, no texto. El Anexo de
Encargo §6 obliga a la Empresa a comunicar la fecha de terminación de la relación laboral
«por el canal que el Encargado habilite en el servicio», y el propio Anexo promete lo que
pasa después: «el Encargado registra la fecha con la evidencia de la comunicación y recalcula
el plazo de las filas afectadas, dejando registro de la operación. Mientras la fecha no se
reciba, la fila permanece retenida, no se calcula fecha de supresión y se revisa
periódicamente».

En el código no había **puerta**: el único mecanismo por el que una fila podía tener
`fecha_terminacion` era la creación de la solicitud. Una fila con `motivo_hold:
fecha_cese_pendiente` —el SG-SST del 8.6(b), que espera el cese real para correr los veinte
años— no tenía ninguna salida: quedaba retenida para siempre.

**Un deber legal que solo existe en el documento es un deber que el sistema no cumple.** Y en
este caso era peor de lo que parecía: la fila retenida tampoco desaparecía, así que el
servicio no fallaba — **funcionaba mal y en silencio**, que es la forma más difícil de
detectar. El caso que lo hace visible es el contrario: una fila del 8.6(b) que sí recibía su
fecha en la creación quedaba con el plazo bien corrido, y el sistema parecía completo.

### La trampa del recálculo

La primera versión de la solución era la evidente: al registrar la fecha, recalcular los
plazos. Y `conservacion.recalcularPlazosDeclarados(id_empresa, …)` ya existía y hacía
exactamente eso: recorría **todas** las filas de la Empresa con un motivo de hold
recalculable y les recalculaba el plazo.

Conectado así, el bug es serio y silencioso: una Empresa que comunica el cese de **un**
trabajador habría recalculado los plazos de **todas** las filas retenidas de **toda** la
Empresa. La operación es del derecho (la comunicación), pero el alcance del efecto es del
código, y no coincide.

La corrección no fue «filtrar con un WHERE más»: fue **darle al recálculo un alcance
explícito** (`opciones.firmas`), para que la operación diga a qué filas puede tocar. El
recálculo general —el que barre la Empresa cuando se activa la tabla supletoria— sigue siendo
general, porque ese sí tiene que serlo.

### El registro que tiene que ser inalterable

El Anexo dice «dejando registro de la operación», y eso suena a un log. No lo es: un log se
puede editar y una bitácora que se puede editar no deja registro de nada. Por eso la bitácora
del canal (`gh_firma_fecha_terminacion_eventos`, migración 053) lleva disparadores
`BEFORE UPDATE` y `BEFORE DELETE` que abortan, y lleva `@skip-when-env test` porque el
disparador impide limpiar la tabla entre pruebas: la inmutabilidad se prueba aplicando esa
misma migración a una base en memoria.

### Lo que hay que llevarse

**Cuando un cálculo se dispara desde un hecho individual, el cálculo tiene que poder acotarse
a ese hecho.** Un «recalcular la Empresa» invocado desde «comuniqué el cese de uno» es un
`UPDATE` con consecuencias legales sobre personas que no comunicaron nada.

**Y cuando un documento promete un mecanismo, hay que buscar en el código la puerta que lo
cumple.** El Anexo §6 ya decía, literalmente, «el canal que el Encargado habilite en el
servicio» — o sea, el documento describía una puerta que el servicio no tenía. La revisión
del abogado no encontró esa puerta: la encontró el cruce entre el §6 y `conservacion.js`.

## 🐗 Los cuatro textos que el abogado no listó, y el `<p>` que nadie miraba (2026-10-31, noche)

### El abogado encontró cuatro; había ocho

La tercera revisión del paquete llegó con seis contradicciones jurídicas, cinco inconsistencias de
huella y conteo, y **cuatro textos de retención** que describían un comportamiento que el código
ya no tiene: con la compuerta cerrada, el sistema **no** aplica «veinte años desde la firma»;
deja el registro retenido con el `hold` `tabla_supletoria_pendiente_validacion` y no calcula fecha
de supresión.

Los cuatro que él listó estaban en la nota de la compuerta, en el respaldo congelado del código, en
el helper de los tests y en la frase que viaja al **adjunto 05**, que es el documento que el abogado
va a leer.

Aplicándolos, la búsqueda por el **criterio** —no por la ubicación— encontró **cuatro más**:

| Dónde | Qué decía |
|---|---|
| Anexo de Encargo §8 (texto escrito) | El plazo supletorio «siempre existe» y «ninguna categoría documental queda sin plazo» |
| Anexo de Encargo §8 (bloque **generado**) | El mismo *lead-in*, que se regenera en cada corrida |
| Cuadro, 3.6 | «Mientras la compuerta siga cerrada el catálogo legado de veinte años desde la firma es el que aplica en la práctica» |
| Cuadro, 7.10 | «Con la compuerta cerrada el despliegue es **neutro**: mismo plazo por defecto» |

**Y uno de ellos viajaba en el documento que la Empresa firma**, que es donde un texto falso pesa
más: el Anexo de Encargo le decía a la Empresa que su registro nunca queda sin plazo, cuando con
la compuerta cerrada **sí** queda retenido y sin fecha.

### Lo que hay que llevarse

**Cuando la revisión señala N defectos de una clase, la clase tiene más miembros.** El abogado
señala lo que encontró; lo que no señaló es lo que nadie miró. La búsqueda que sirve no es «buscar
el texto X en el archivo Y», sino **«buscar cualquier texto que afirme Z»**, con Z siendo el
comportamiento real. En este caso Z era «con la compuerta cerrada se aplica el plazo por defecto»,
y aparecía en ocho lugares, no en cuatro.

**Y el bloque que se genera es un lugar más donde vive el mismo texto.** El §8 del Anexo de Encargo
tiene dos mitades: la escrita y la que genera `generar-anexo-encargo.js`. Corregir solo la escrita
deja la otra diciendo lo contrario, y la otra **vuelve al archivo en la siguiente regeneración**.
La corrección va en el generador, y el archivo se regenera.

### El `<p>` que nadie miraba

Al revisar que el HTML siguiera bien formado apareció algo que ninguna de las tres revisiones había
visto: en el Anexo de Nube, el bloque de «Respaldos:» (con Monitoreo, Soporte, Seguridad física y
Continuidad) **cerraba con `</p>` sin apertura**. El navegador lo tolera y el documento se ve bien;
el código fuente, no.

La comprobación cuesta dos líneas y encuentra en un segundo lo que tres revisiones no encontraron:

```js
const abre = (s.match(/<p[ >]/g) || []).length;
const cierra = (s.match(/<\/p>/g) || []).length;
```

**Un documento puede verse perfecto y estar mal formado.** Y un documento que se entrega para
aprobación tiene que estar bien formado, aunque el error no se vea: lo que se firma es el texto, y
el texto se lee en el código, no en la pantalla.

### El rojo que nadie abrió y el archivo que no viaja

Dos hallazgos de la misma jornada (31-oct-2026, cierre de la tercera revisión) y la misma clase de
problema: **algo que la suite cuenta y nadie mira**.

**El rojo crónico.** El `firma-service` llevaba semanas con **un** test rojo: `ADVE6.7`, que pedía
`201` al crear una solicitud y recibía `422`. El conteo siempre salía "1 rojo" y era el de siempre,
así que nadie lo abrió. Cuando se abrió, el `422` **no venía de lo que el test medía**: el test
medía la coerción de `"5"` a número en el schema, y el `422` era del control
`declaracion_datos_sensibles`, que la ruta exige **desde el `5534aca7` (📦978)** y que el test no
mandaba. El código estaba bien; la expectativa del test era de antes del control.

Reglas: (1) **un rojo crónico se abre una vez por cambio de código, no una vez por corrida**: si el
número de rojos no se mueve, hay que leer **por qué** falla ese rojo, no compararlo con la corrida
anterior; (2) **el código de error dice la causa**: `422 DECLARACION_DATOS_SENSIBLES_REQUERIDA` no
es "el `consent_id` está mal"; (3) **el arreglo de un rojo viejo es en el test, no en el código**:
el código cumplía el control y el test tenía la expectativa de antes del control.

**El archivo que no viaja.** Al abrir ese test se descubrió que **el archivo no está versionado**:
`firma-service/tests/_adversary-e6e7.test.js` arranca con guion bajo, y la regla `_*.js` del
`.gitignore` de `sgsst-electron-app/` (📦773, hecha para los scripts one-off de depuración) se lo
traga. El `package.json` del servicio corre `tests/*.test.js` y `tests/routes/*.test.js`, así que
**37 pruebas se ejecutan en esta máquina y no existen para nadie más**: ni el CI, ni otra PC, ni un
clon nuevo. Y lo que lo escondió fue que **`git diff` del archivo salía vacío**: sin cambios en el
árbol, el archivo parecía "uno que nadie tocó" — que era exactamente la explicación que se llevaba
en el informe.

Reglas: (1) **`git check-ignore -v <archivo>` es la forma de saber si un archivo está versionado**,
no `git status` ni el hecho de que exista en disco; (2) **el conteo de la suite incluye pruebas que
pueden no estar en el repo**, y eso hay que decirlo cuando se reporta el verde; (3) **un archivo de
prueba real no lleva el prefijo de los temporales**: la excepción va en el `.gitignore`, no en el
nombre del archivo.

**Y el error propio del día, que ya estaba documentado en el §5.11 del `PROMPT.md` y que igual se
cometió:** el ancla del parche era `version_kair:'0.1.189', consent_id:'5' };` — **dos** campos —
y el texto de reemplazo reponía solo el segundo. El `version_kair` desapareció, el archivo siguió
siendo JavaScript válido, y el síntoma fue un `422` de negocio: **un campo que falta no se ve como
un error de edición, se ve como un fallo del sistema.** Un ancla repone **todo** lo que tapa, campo
por campo, y el diff se lee antes de seguir.

### El manifiesto no es un archivo: es la salida de un script

El plan de cierre del abogado señalaba seis correcciones. Una de ellas —N-1— decía que en
`legal-readiness.json:87` seguía el texto viejo de la corrección de la ronda anterior.

Esa corrección **no se había perdido: se había emboscado**. El manifiesto lo reescribe
`scripts/actualizar-manifiesto-v1.4.js` desde constantes que el propio script declara
(`NOTA_ACUERDO`, `NOTA_ENCARGO`, `NOTA_NUBE`, `NOTA_CONSTANCIA`, `NOTA_MATRIZ`). La
corrección se aplicó **en el JSON**, a mano; la siguiente vez que corrió el script —que es lo
que se hace SIEMPRE después de tocar un anexo— la nota volvió a su texto anterior. Nadie lo
notó porque el `--check` pasaba: el script compara el manifiesto **consigo mismo**.

Y el mismo script tenía un defecto de la misma clase: cuando el bloque **ya existía** (el caso
normal, a partir de la segunda vez), refrescaba el `hash` y la `nota`, pero **no** el
`actualizado_at`. La fecha del bloque de la matriz se quedó en 2026-10-30 mientras su fuente
decía 2026-10-31: el manifiesto declaraba una fecha **anterior** al archivo que describe.

Reglas:

1. **Antes de editar un archivo, hay que saber quién lo escribe.** Si hay un script que lo
   regenera, la edición va **en el script**, y el archivo se regenera después.
2. **Un script que actualiza un bloque tiene que actualizarlo entero.** Y la comprobación es
   barata: la fecha que declara el manifiesto contra el `mtime` del archivo que describe.
3. **Un `--check` que compara el archivo contra sí mismo no puede detectar que el archivo
   está mal.** El `--check` del manifiesto valida las **huellas**; la coherencia de las
   **fechas** la tiene que mirar otra comprobación.

### El borde del párrafo: dos formas de perder texto sin que se note

**La primera: reemplazar un rango de líneas por su número.** La primera línea del rango era
la continuación de la frase del párrafo anterior: el contenido empezaba en la línea 71, pero
esa línea arrancaba en medio de una oración que había empezado en la 70. Al reemplazar el
rango, esa frase quedó sin principio. El documento no tenía ni una línea rota: estaba
truncado, y eso no lo delata ningún lint.

**La segunda: transcribir el texto viejo.** La aguja la escribí a mano, y el archivo decía
«subencargado» donde yo había escrito «subencargados». La operación **abortó** (bien: la
aserción de coincidencia única hizo su trabajo), pero el trabajo se estaba haciendo al revés.

Reglas:

1. **Reemplazar por rango de líneas exige imprimir el ANTES y el DESPUÉS.** El rango tiene que
   empezar donde termina la frase anterior y terminar donde empieza la siguiente.
2. **No se transcribe: se lee del archivo.** O se reemplaza por posición, o con una aserción
   que aborte si el texto no es el que se cree. Una coma de diferencia **aborta** la
   operación; una coma de diferencia silenciosa deja una frase rota.
3. **Documentar una comprobación no puede escribir lo que la comprobación prohíbe.** Al
   documentar la compuerta G0 puse las tres huellas viejas en la tabla del cuadro, y el
   propio barrido del abogado las encontró en el documento nuevo.

## 🐗 El control que apuntaba a la línea 274 y el hueco que no era un dato (2026-10-31, noche)

**El caso.** Al diligenciar los catorce marcadores del Anexo de Nube (los cuatro del RNBD y los diez
de la ficha del canal de correo), la compuerta G0 del abogado se puso en rojo con un único fallo:
`N-4: la linea 274 del A3 (texto del abogado) sigue intacta`.

**Por qué.** La comprobación no miraba el texto del abogado: miraba **la línea 274** y esperaba
encontrar ahí una frase. Eso solo coincide mientras el documento no crezca. Mis inserciones añadieron
dos líneas antes de ese punto, el texto del abogado pasó a la línea 276 —intacto, verificado
por contenido— y la comprobación señaló la línea equivocada.

**Lo que una verificación tiene que comprobar no es dónde está el texto, sino qué dice.** Un
control que apunta a una posición se rompe en cuanto el documento crece, y se rompe **falsa**: dice que el
texto del abogado no está, cuando está. Peor que no comprobar nada, porque el rojo se lee como un
defecto del documento y no como un defecto del control.

Reglas:

1. **Un control que verifica el texto de otro lo busca por contenido, no por posición**, y con una
   aserción de coincidencia **única**: si la frase aparece dos veces, el control aborta en vez de
   elegir una.
2. **Diligenciar un documento cambia su tamaño.** Todo verificador que apunte a una línea, un
   párrafo o un byte fijo hay que revisarlo el mismo día en que el documento crece.

### El hueco que no era un dato

El mismo Anexo, ya diligenciado, reportaba **un** hueco bloqueante: `[PENDIENTE]`. No era un dato sin
llenar: era **la palabra del abogado**, dentro de su propia regla del §10 (el Anexo «no se firma con
marcadores [PENDIENTE] pendientes»), y el analizador la contaba como un corchete sin llenar. Trece huecos
pasaron a uno, y el que quedaba era una mención.

Y al otro lado, un error mío de lectura: del hecho de que en la base de producción **no hubiera
filas de error de envío** concluí que el sistema no registraba los errores. Falso: el evento
`OTP_SEND_FAILED` **está implementado** en `publicFlow.js` y se registra con su código de error; lo que
no había pasado es que ningún envío hubiera fallado.

Reglas:

1. **La ausencia de filas no es la ausencia del mecanismo.** Antes de decir que un registro no existe,
   buscar el `INSERT` en el código. La base dice qué pasó; el código dice qué puede pasar.
2. **Un marcador puede ser una mención.** Cuando el control y el documento discrepen, la primera
   pregunta es si el control está contando algo que no es un dato.

## 🐗 La fila que decía «histórica» y la huella que se hacía pasar por vigente (2026-10-31, noche)

El abogado encontró en el checklist que firma una huella vieja del Anexo de Nube: el paquete
entregaba dos números distintos para el mismo documento, y el que el abogado leía no era el del
archivo. Eso se corrigió (dieciocho referencias actualizadas a la huella vigente) y se construyó un
control automático que barre todo hex de 64 caracteres de los documentos del paquete y lo compara
con el manifiesto: si encuentra una huella que no es la vigente y el mismo párrafo no la declara
histórica, **rechaza el paquete**.

El control pasó en verde. El paquete tenía el mismo defecto, en otra fila.

La fila D3 del checklist 11 decía: «**Aplicada.** La huella vigente del Anexo de Encargo es
`ebc294ac3f23…` (86 382 B), y es la que llevan hoy la nota, el manifiesto y el `SHA256SUMS.txt`».
`ebc294ac…` era la huella **vieja** del Anexo de Encargo: la vigente es `7d626ba9…` (86 407 B),
desde la corrección de la N-4. La fila se excusaba con la palabra «histórica», que estaba en
**otra celda** de la misma fila, en la descripción de lo que había pasado: el control leía la fila,
veía «histórica» y daba por buena la huella.

El defecto era del control, no del documento. El control buscaba huellas y las comparaba con el
manifiesto, pero no distinguía dos clases de referencia. Una **mención** («la huella anterior `X`
queda como histórica») está absuelta por la misma fila. Una **afirmación** («la huella vigente del
Anexo es `X`») es una afirmación sobre el archivo que se entrega: si `X` no es la vigente, el
documento no se contradice, **miente**.

Por el camino se probó una variante más estricta —juzgar cada celda por separado— y **se tiró**:
rompía el caso legítimo de la fila que dice «v1.3 (histórico)» en la primera celda y lleva la
huella en la tercera, que es una forma normal de tabular. El alcance de la declaración de
«histórica» es la fila; lo que hay que mirar celda por celda es la **afirmación de vigencia**, y se
lee sobre el segmento que precede a la huella.

Reglas:

1. **Mención y afirmación son dos clases de referencia, y se juzgan distinto.** La mención la
   absuelve la misma fila; la afirmación no se absuelve con nada.
2. **La afirmación de vigencia se comprueba antes que la mención**, y se calcula sobre el segmento
   que precede a la huella (con el separador de tabla, eso la acota a la celda donde está escrita).
3. **Un control que pasa en verde no está probado.** El que tiene que probarse es el que
   **rechaza**: reintroducir la huella vieja y ver que el script sale con error.
4. **La forma abreviada suelta no se puede juzgar.** En el paquete, `7298a943` es tanto una huella
   abreviada como un hash de commit (`5534aca7`, `e1d10728`). Juzgarla produciría falsos positivos
   que taparían los defectos reales; el límite queda escrito en el propio código.
5. **El control juzga el contenido real, no una copia.** La prueba en negativa se corrió sobre el
   archivo real del paquete, con la huella vieja puesta a mano y el texto intacto.

## 🐗 El despliegue que dejaba el árbol del servicio en 777 (2026-10-31, noche)

El pre-T4 de solo lectura encontró `/opt/kair-firma/app` **y todas sus subcarpetas en 777**, y una
base de prueba (`app/data/test.sqlite`, 303 104 B) dentro del despliegue. El abogado lo marcó como
bloqueante: con permisos 777, cualquier usuario de la máquina puede escribir el código que corre el
servidor de firma.

La causa no era del servidor ni del servicio: era de **cómo se arma el paquete**. El tar se arma
**en Windows**, con el `tar` de bsdtar, que no guarda permisos POSIX, así que todos los archivos
salen con modo 777 dentro del tar; y al extraerlo **como root**, el `tar` los preserva tal cual. El
despliegue documentado hace `sudo chown -R kairfirma:kairfirma`, y ahí está la otra mitad de la
confusión: **`chown` cambia el dueño, no los permisos**. El árbol quedó con dueño `kairfirma` y
permisos 777 al mismo tiempo, que es el peor de los dos mundos: el código era del usuario del
servicio, pero todo el mundo podía escribirlo.

El arreglo no rompe nada: la unidad systemd corre como `User=kairfirma`, o sea que lee su propio
código y no necesita ser root. Con 755 en los directorios interiores y 644 en los archivos, el
servicio arranca igual. Y como los secretos no viven en el árbol del código —el `.env` está en
`/opt/kair-firma/.env` (600) y la base de producción en `/opt/kair-firma/data/`— dejar leer a otros
no expone nada.

Lo que **no** lo arregla: el disco sigue sin cifrar (raíz sobre LVM sin LUKS, intercambio en
`/swap.img` plano). Eso es una decisión del owner y del abogado (LUKS o control compensatorio
documentado), no un efecto de los permisos, y queda anotado como tal.

Reglas:

1. **El `chown` no es el endurecimiento.** Un despliegue que dice «endurecer» y solo hace `chown`
   deja el árbol en 777.
2. **El `chmod` va pegado al `chown`**, en el mismo bloque del ciclo, sin pausas: un despliegue
   interrumpido entre pasos deja el servidor parado o a medio endurecer.
3. **La base de prueba se retira en el despliegue**, no «cuando alguien se acuerde».
4. **Permisos no es cifrado.** Son dos decisiones distintas, y cada una con su responsable.

## 🐗 La marca que ya se había quitado una vez, y la mención que sí era una mención (2026-11-03, tarde)

**El caso.** El owner trajo una tabla con dos "marcas prohibidas" y la pregunta de fondo: **si la
norma no las exige, quitarlas**. Las dos frases eran **nuestras**: ni la Ley 1581 ni el Decreto 1074
exigen «Revisión profesional pendiente» ni «PENDIENTE DE COMPLETAR ANTES DE FIRMAR». La decisión
fue reescribirlas ya, con la cadena completa de huellas. Pero antes de tocar un texto se comprobó
contra el **código**, no contra la tabla, y el código dijo otra cosa.

**Lo que el código decía, y la tabla no.**

1. La marca del Anexo de Encargo (línea 830) **no frenaba la firma en runtime**: el flujo usa
   `anexo_encargo_firmado_at` (la fecha que registra el administrador); el análisis del documento
   solo se usa en el readiness y en el validador de anexos. Lo rojo era el **gate de publicación**.
2. La marca del Anexo de Nube (línea 41) **no bloqueaba su ítem**: el ítem usa `modeloOk`, que ignora
   los marcadores. Lo que lo bloqueaba era el **hueco**.
3. Ese hueco **no era «del owner»**: los 14 apartados están diligenciados y el `[PENDIENTE]` de la
   línea 615 está **dentro** del aviso «Este Anexo no se firma con marcadores [PENDIENTE]
   pendientes». Es una **mención**, no un dato sin llenar. El gate además mentía: «Faltan 1 datos
   del owner: [PENDIENTE]».
4. Los puntos (iii) y (iv) están en la línea 44, no en la 41, y son prosa que describe lo pendiente
   de la validación del abogado: no son marcas y no bloqueaban nada.

### La marca que ya se había quitado una vez

El 31-oct-2026 la otra sesión quitó del Anexo de Encargo el bloque entero del aviso. Con el aviso
fuera, `documento_encargo` pasó a **ok** y el punto 11 se cerraba sin que el abogado hubiera visto
nada, así que se **restituyó**: «el check vuelve a bloquear, que es lo correcto»
(`BITACORA.md:7235-7244`).

El owner lo supo y decidió quitarla otra vez. **Lo que cambió esta vez es qué se quita:** no el
aviso, sino **la marca legible por la máquina**. El cuerpo del aviso sigue diciendo que el contenido
«debe ser revisado por un abogado antes de considerarlo contractualmente válido». El texto sigue
diciéndolo; lo que dejó de estar es el **cartel** que el gate leía.

**Y queda escrito, porque es un riesgo real:** con el aviso reescrito, **el sistema ya no bloquea
la primera firma por la revisión del abogado**. Es una decisión expresa del owner, no un descuido:
el control que lo frenaba se quitó a propósito.

### Una mención no es un hueco (y ya era una regla escrita)

La regla ya estaba escrita el 31-oct en esta bitácora: «Un marcador puede ser una mención». Hoy se
volvió código, con su test:

- `textoLegal.js` gana `RE_MENCION_DE_MARCADOR` y `listarMenciones()`.
- La regla es **deliberadamente estrecha**: solo un `[PENDIENTE]` **inmediatamente precedido** de
  «marcador» o «marcadores» es mención. «los marcadores del formulario: [PENDIENTE]» **no**
  coincide.
- `analizarAnexoNube` resta las menciones de `huecosBloqueantes` y las **lista** («es una mención,
  no un dato por llenar»), en vez de borrarlas en silencio.
- Test propio de 6 casos: `tests/legal-menciones-marcador.test.js`.

Reglas:

1. **Un control que busca un marcador tiene que distinguir el dato del nombre del dato.** Un
   documento puede **nombrar** lo que está pendiente sin **dejarlo pendiente**.
2. **La regla se hace estrecha a propósito.** Una mención se reconoce por su forma exacta
   (inmediatamente precedida de «marcador»). Ancharla es inviting a que el próximo texto se cuele.
3. **Una mención se lista, no se borra.** Si el hueco desaparece del conteo pero queda visible en el
   detalle, el que lee ve que se decidió algo; si desaparece en silencio, parece que nadie lo vio.

### El control que señalaba la frase verdadera

El G0 del abogado traía una comprobación («ya no queda «el archivo no fue modificado»») con el
patrón `/no se modific[oó] un (?:solo )?byte|sin un solo byte/`. Salió en rojo contra la frase
**verdadera** del checklist 11 y de la nota: «el servidor quedó sin un solo byte modificado», que es
el resumen de la verificación de solo lectura del T4. El patrón era demasiado ancho: lo prohibido es
la afirmación sobre el **archivo**, y la frase del **servidor** dice otra cosa.

Regla: **un control con el patrón demasiado ancho no se corrige quitando el control, se corrige
acotando el patrón**, y la acotación va por **línea**, no por documento: en una misma línea puede
estar la afirmación sobre el archivo y, al lado, la del servidor.

### El día que una edición de texto cambió el archivo entero

Al documentar la ronda se editó `CONTEXT.md` con la herramienta de edición de texto. Ese archivo
tiene **finales de línea mixtos por regiones** (CRLF en la cabecera y en los bloques nuevos, CR
sueltos en el cuerpo, heredados de scripts que escriben byte a byte). La herramienta los
**normalizó a CRLF entero**: el diff pasó de **265 líneas a 5 834**.

Se reconstruyó: se alineó el archivo con el blob de HEAD y **cada línea sin cambio de contenido
heredó su terminador de HEAD**; solo las líneas nuevas o editadas usan CRLF. El diff volvió a 265
líneas, que es el cambio real.

Reglas:

1. **Un archivo con EOL mixto no se edita con una herramienta de texto**: se edita con un script que
   escribe bytes, y el resultado se comprueba con `git diff --stat`.
2. **Después de editar, el primer control es el diff.** Si `git diff --stat` dice que cambió el
   archivo entero, el problema es de finales de línea, no de contenido: el contenido se puede
   recuperar, el EOL no se adivina.
3. **Un script escrito a mano se valida antes de correrlo** (`node --check`). Un regex mal cerrado
   produce un error que señala la línea equivocada (`Invalid regular expression: missing /`) y se
   parece a un fallo del código que se está probando.

## 🐗 El texto que afirma una regla que el código tiene detrás de una compuerta (2026-11-04)

El Acuerdo v1.4, en su 3.4(h), dice sin condicional: «Si la Empresa no ha suscrito el Anexo de Nube, el
servicio no permite crear solicitudes de firma». El código tiene esa regla, escrita y probada, **pero
detrás de una compuerta**: `config.exigirAnexoNube` sale de `FIRMA_EXIGIR_ANEXO_NUBE === 'true'`, y esa
variable **no está definida en el servidor**. O sea: el texto que se va a publicar afirma una cosa que el
sistema en producción no hace.

### Por qué no es un defecto del texto

La regla del 3.4(h) es el **literal del abogado** (el punto C-1 de su ronda del 30-oct), y el código la
implementa tal cual. Lo que está apagado no es el comportamiento: es la **compuerta**, y está apagada por
una razón que no es técnica. El Anexo de Nube v1.0 sigue siendo un **modelo sin publicar** y ninguna
Empresa lo ha suscrito, así que encender la compuerta dejaría a **todas** las Empresas sin poder firmar
(por eso el propio código lo explica: exigir la firma de un documento que el sistema todavía no publica
deja el servicio inutilizable). Y la v1.0 es la que está vigente en producción: su 8.6 remite a la tabla
de retención de la Empresa y no describe estos plazos.

### Lo que decidió el owner (4-nov-2026)

**Publicar la v1.4 con la compuerta apagada, y dejar la diferencia registrada.** No es que se passaram
por alto: es una diferencia **aceptada con nombre, con fecha y con su plan de cierre**, escrita en tres
lugares — la sección E del checklist definitivo (que es donde el manifiesto manda registrar las decisiones
del owner), esta bitácora y el estado al cierre de `Historial.md`.

Lo que cierra la diferencia: publicar el Anexo de Nube, que la Empresa suscriba (migración 050 y
`POST /internal/admin/empresas/:id_empresa/anexo-nube-firmado`) y encender `FIRMA_EXIGIR_ANEXO_NUBE=true`.
**Sin cambiar una palabra del Acuerdo.** El orden importa: el Anexo se publica y se suscribe **antes**
de encender, o el sistema queda bloqueado para todos.

### Por qué la correspondencia no lo detectó

La tabla texto-código da **26 de 26 implementadas**, y su propia fila del 3.6(h) dice que la regla «va
detrás de la compuerta». El control que usa esa tabla es de **presencia del ancla**: comprueba que la
regla esté *escrita* en el código, no que esté *encendida* en la configuración que va a estar viva. Las
dos cosas son distintas, y la segunda es la que importa cuando se publica.

Reglas:

1. **Una compuerta que el código no puede encender todavía es una precondición de publicación, no un
   detalle de implementación.** Va en el plan de publicación, con el orden de los actos: qué se publica,
   qué se suscribe, qué se enciende y en qué momento.
2. **La comprobación de publicación tiene que preguntar por la CONFIGURACIÓN VIVA, no por la existencia
   del código.** Una regla presente en el código y apagada en el servidor es una promesa que el sistema
   no cumple, por mucho que la línea exista.
3. **Una diferencia aceptada se escribe donde el que llega después la va a leer.** Si vive solo en una
   conversación, el próximo que lea el texto la va a «corregir» sin saber que fue una decisión — y eso es
   peor que un defecto visible.
4. **El texto puede prometer más que el código solo si alguien lo acepta por escrito.** La regla de oro
   («el texto no puede prometer lo que el código no cumple») admite una excepción, y la excepción tiene
   que tener la misma forma que la regla: escrita, con fecha, con responsable y con la condición que la
   cierra.

## 🐛 La puerta que comparaba el texto con una fecha, y el ítem que ya no aplicaba (9-nov-2026 — línea legal, cierre del punto 2)

**El caso.** El plan para cerrar el punto 2 (correo transaccional con DPA) traia tres hallazgos que no eran
de configuración sino de **control**: el gate decía "Anexo de Nube firmado" sin comprobar que la
firma fuera sobre el texto vigente; la compuerta de habilitación de la Empresa aceptaba cualquier
versión; y el ítem `google_dpa` seguía pendiente cuando la cuenta de consumo ya no existía.

**El falso positivo del hallazgo 3.3.** `firmadoOk` en `readinessLegal.js` exigía `firmado`, `fecha`,
`version`, `hash` y `evidencia`, y ya está. Lo que NO hacía era comparar esa `version` y ese
`hash` con el **modelo vigente**. Con la v1.1 publicada, el gate decía "suscrito" citando una suscripción
de la v1.1 — y cuando la v1.2 saliera, habría seguido diciéndolo. Un control que compara el
documento contra una constante no comprueba el documento: comprueba la constante.

La corrección se hizo **antes** de cambiar la versión, que es el orden que el plan pedía. Y se
aplicó al **otro** instrumento por la misma razón: el Anexo de Encargo tenía el mismo problema (su
`estado: "firmado"` declaraba una firma sobre un texto que el manifiesto ya describía distinto), así
que `encargoFirmadoOk` ahora también contrasta la huella con el texto vigente.

**La ruta escrita a mano (trampa 138).** La compuerta de readiness leía `legal/anexo-nube-v1.1.html`
mientras el módulo que suscribe `anexoNube.js` declaraba su propia ruta. Con la v1.2 publicada, los dos
controles habrían hablado de **textos distintos** y ninguno se habría enterado. La solución no fue
"actualizar la constante": fue sacarle la decisión al módulo. Ahora existe `src/services/anexoNubeModelo.js`,
sin dependencias, que declara `VERSION_MODELO`, `RUTA_MODELO` y `huellaModeloVigente()`; lo leen el
servicio que suscribe, la compuerta, el preflight y la habilitación de la Empresa. No puede vivir en
`anexoNube.js` porque ese módulo requiere a `empresa.js`, y `empresa.js` necesita la identidad del
modelo para comprobar que la Empresa suscribió el texto vigente: importarlo desde ahí sería un
ciclo. Un módulo sin dependencias no puede entrar en ningún ciclo.

**El ítem que ya no aplica no es un ítem cumplido (trampa 139).** El ítem legado `google_dpa` pasó
a `no_aplica`: **no** en `ok` (sería un verde falso) ni en pendiente (sería un bloqueo
permanente). El ítem vigente es `mail_provider_dpa`, que exige cuenta de empresa, rol de subencargado,
las cláusulas del CDPA y **la evidencia de que la cuenta lo tiene incorporado o aceptado**. Ese
último dato no lo tiene nadie todavía: por eso el gate lo deja honestamente pendiente, con la
acción que lo cierra.

**Lo que el CDPA no hace.** Tener DPA **no elimina la transferencia internacional**: la sección 10.1
deja que los datos se procesen en cualquier país donde Google o sus subencargados tengan
instalaciones. El texto del Anexo de Nube v1.2 y el del Anexo de Encargo 2026-11-09 lo dicen así, y
siguen rigiendo el numeral 3.2 del Título V de la Circular Única y el artículo 26 de la Ley 1581.
Tampoco se afirma en forma absoluta que "Google es Responsable" ni que "Google es Subencargado": el
papel queda **condicionado** a que el CDPA esté vigente y sea aplicable a la cuenta.

**Los datos de cuenta y de telemetria de Google no son los datos de la Empresa.** El CDPA obliga a
Google respecto de los datos del **servicio de correo**; los datos de la cuenta del administrador de
Workspace y la telemetria del servicio los trata Google por cuenta propia. La distinción queda
escrita en los dos anexos y en el manifiesto, porque es la que impide que K+AIR invoque contra Google
obligaciones que no puede invocar.

**El instrumento no se llamaba "DPA".** El plan apuntaba a `workspace.google.com/terms/dpa_terms/`, que
hoy da 404. El instrumento vigente es el **Cloud Data Processing Addendum**, texto del 30-oct-2026, con
URL canónica `admin.google.com/terms/apps/8/1/en/dpa_terms.html` y sus tres huellas SHA-256
registradas en la decisión A. Los documentos que lo llamaban "DPA" y apuntaban a una URL archivada de
2022 quedaron marcados como superados.

**El manifiesto es la salida de un script, no un archivo que se edita a mano.** `scripts/actualizar-manifiesto-1047.js`
recalcula las huellas desde los archivos reales, exige que las dos copias de cada HTML (`legal/` y
`sitio/`) sean **byte a byte** iguales y edita el manifiesto sobre el objeto, no sobre el texto: el
diff sale mínimo y legible. No declara ninguna firma que no exista: con el texto vigente publicado y
sin suscribir, el manifiesto dice `firmado: false` y `estado: "no_firmado"`, y las suscripciones
anteriores quedan en `versiones_firmadas`.

**Lo que queda, con responsable.** Diez pendientes, P1 a P10, todos del owner: la aceptación del CDPA
en la consola de Workspace (P1), la cuenta activa con 2SV y el método de autenticación (P2), los
alias de los canales de derechos y PQRS (P3), SPF/DKIM/DMARC (P4), el envío real de prueba (P5), la
revocación de las app passwords de la cuenta de consumo (P6), la respuesta escrita del abogado a las
cuatro preguntas del §8 del plan (P7), la suscripción de la v1.2 y la re-suscripción del Encargo por
ASEPLUS (P8), la publicación en `sitio/` y `gh-pages` (P9) y el despliegue (P10). Los canales de
derechos, PQRS e incidentes **no se migraron**: los alias de Workspace no están verificados, y
publicar una dirección de derechos que no recibe solicitudes dejaría sin canal real a los
titulares. Esa excepción queda **escrita**, con motivo y acción de cierre, en la decisión A, en el
manifiesto (`canales.excepcion_documentada`) y en el propio código (`src/config.js`).

**El texto de la v1.2 no afirma que esté suscrito.** Ni la v1.2 del Anexo de Nube ni la 2026-11-09
del Anexo de Encargo declaran una firma que no existe. Los dos textos dicen que son los que se
publicarán y remiten al otro instrumento con la cláusula de prevalencia del bilateral más
reciente.

**La compuerta no se encendió.** `FIRMA_EXIGIR_ANEXO_NUBE` sigue apagada y el preflight aborta con el
motivo real: no hay ninguna Empresa activa con el Anexo de Nube suscrito sobre el texto vigente. Un
preflight que aborta con el motivo correcto es un preflight que funciona.
## 🐗 El día que un documento vigente llevaba dentro un enlace al texto que ya no lo era (2026-11-09)

Al cerrar el punto 3 se revisó el Anexo de Encargo 2026-11-09 contra el Anexo de Nube v1.2, que es
el texto vigente. El §5 del Encargo decía, con su enlace correcto, «Anexo de Nube, versión 1.2». Pero
el §1 (la definición de Encargado) y el §9 (el servicio en la nube) tenían un `href` a
`anexo-nube-v1.1.html`: la versión histórica, la que Hayward suscribió el 5-nov-2026.

Nadie lo había notado porque las dos versiones del Anexo de Nube tienen casi el mismo nombre y el
mismo formato, y porque el documento se revisaba por su **prosa**, que sí estaba correcta. El error
no estaba en lo que el documento decía: estaba en **a dónde mandaba**. El lector del contrato
vigente terminaba en un texto que ya no era el vigente, y el manifiesto declaraba la huella de un
documento que remitía a otro.

Reglas:

1. **Un enlace interno es parte del contrato.** Al publicar una versión nueva se revisan los
   enlaces de todos los documentos vigentes, no solo su prosa: `grep -n 'href="anexo-' legal/ sitio/`.
2. **Un enlace a una versión anterior no es neutro**: es una remisión contractual a un texto
   histórico, y el lector no tiene forma de saberlo.
3. **Corregir un enlace cambia la huella del documento.** La del Encargo 2026-11-09 pasó de
   `4a647093…5b01` a `0cd6c05f…2a1e`. Toda huella citada fuera del manifiesto (plan, informe,
   mensaje) queda obsoleta en el mismo instante, y el manifiesto se recalcula con su script, nunca a
   mano.
4. **Un texto ya suscrito no se corrige jamás.** El Encargo 2026-11-06 se archivó byte a byte
   (`5cc7a346…0aa72`) antes de que el 2026-11-09 lo sustituyera: su huella es la que firmó ASEPLUS.
   Sus enlaces describen el estado del día en que se firmó, y eso es correcto.

## 🐗 El día que el manifiesto tuvo dos autores y el último borraba al primero (2026-11-09)

El manifiesto legal `legal-readiness.json` lo escribían dos scripts distintos y cada uno tenía su
propio bloque `anexo_nube`. El primero (`actualizar-manifiesto-1047.js`) publica el texto vigente y
reencontraba el bloque **entero**, con `firmado: false` SIEMPRE. El segundo
(`actualizar-manifiesto-anexo-nube.js`, nuevo en esta ronda) lee `gh_firma_anexo_nube_suscripciones`
y escribe el estado real de la firma.

En el orden natural —el que publica el texto, después el que lee la base— nada pasaba. En el orden
inverso, **el primero borraba la firma del segundo**: el manifiesto volvía a `firmado: false` sin
que nadie hubiera tocado la base, y el ítem `firmado_nube` del gate se caía solo. Es el mismo verde
falso del riesgo R1 del plan, pero por una vía que nadie había mirado: no por escribir una firma
inventada, sino por **borrar** una firma real.

Reglas:

1. **El script que publica el TEXTO conserva la firma si describe el texto vigente** (versión Y
   huella) y la mueve a `versiones_firmadas` si describe otro texto. La comparación es contra la
   huella del archivo, no contra la fecha.
2. **El script que lee la BASE es el único que declara una firma.** Nadie la escribe a mano: es lo
   único que hace que el `--check` de cualquiera de los dos scripts —que leen la base— detecte un
   `firmado: true` inventado.
3. **Los dos scripts se prueban en los dos órdenes**, no solo en el que conviene.
4. **Un script que "reinicia" un bloque no puede reiniciar un campo que otro script escribe.** Si
   dos scripts tocan el mismo objeto, uno de los dos tiene que leer lo que el otro dejó.

## 🐗 El día que el escaneo de secretos del historial encontró lo que el del paquete no (2026-11-09)

El plan del punto 3 decía, en la tabla de riesgos: «Secretos en el historial de Git: rotación hecha;
falta escaneo del historial y de artefactos». El escaneo del **paquete** salió limpio. El del
**historial** no:

- **Un token personal de GitHub** (`ghp_…`, 36 caracteres) en
  `sgsst-electron-app/docs/05-updates/v0.1.83-python-optimization.md`, en la línea que documenta
  `export GH_TOKEN=…` para el build. El archivo se borró en el 📦580 (limpieza de docs), pero el
  commit `5606ad1a` que lo introduce **está en `origin/Dev`**, y el repositorio es **público**:
  `https://api.github.com/repos/Reivaj640/SG-SST-E` responde `"private": false`. Es decir: el token
  estuvo —o está— en manos de cualquiera que sepa leer un historial.
- **Cuatro app passwords de Gmail de cuentas de clientes** (ASEPLUS, ASEL, TEMPOACTIVA, TEMPOSUM)
  en `sgsst-electron-app/Portear/src/remision_utils.py` y `Remisiones_v1.0.py`, desde el 📦 #31
  hasta el 📦931, que es el commit que las sacó del código y las pasó al `.env`.

Lo notable es que **el código del repo ya lo sabía**: el comentario que dejaron al sacar las
credenciales dice, literalmente, «este repo es público y estas app passwords de Gmail quedaron en el
historial de git». La contraseña dejó de estar en el código, pero no dejó de estar en el historial.
Y el código nuevo lee la contraseña del entorno con el nombre de la variable, de modo que el
problema **parecía** resuelto: el `.env` no estaba, el historial no se miraba.

Reglas:

1. **Sacar un secreto del código no lo saca del historial.** `git log -p` los devuelve: el
   `git grep` del árbol de trabajo no los encuentra y el escaneo del diff tampoco. Los dos escaneos
   que se hicieron (paquete e historial) tapaban zonas distintas: el primero no habría encontrado
   ninguno de estos dos.
2. **El escaneo del historial se hace con `git cat-file --batch` POR LOTES.** Con el filtro
   `--filter=blob:none` los blobs no están en local y `cat-file` responde «bad file» por cada uno;
   sin filtro, un solo volcado de los 25 105 blobs del repo revienta el búfer y el proceso muere sin
   decir nada útil. Un escaneo que termina sin imprimir su conteo de blobs revisados no es un
   escaneo: es un fallo silencioso.
3. **El patrón de la app password de Google matchea frases en cualquier idioma.** Cuatro palabras
   de cuatro letras: en el paquete marcaron «cada HTML sean byte» y «solo esta capa deja»; en el
   historial, 1 515 falsos positivos. Un escaneo que no distingue lo que el repo hace de lo que se
   busca produce un informe que nadie puede usar.
4. **Lo que un escaneo encuentra hay que reportarlo sin el secreto.** En los documentos del repo
   se escribe el prefijo y la ubicación, nunca el valor: publicar el token en el documento que
   denuncia el token lo publica otra vez.

Queda pendiente del owner, y es lo más urgente de la cola: **revocar el token de GitHub** y
**rotar las cuatro app passwords de Gmail**. Purgar el historial sin revocar no sirve: las copias
quedan en los clones, en los forks y en las cachés. Y purgarlo rompe las huellas de los anexos que
viven en el historial, así que es una decisión del owner, no una tarea de la noche.

## 🐗 El día que un instrumento de dos partes se midió con un solo acto (2026-11-09)

El texto vigente del Anexo de Nube (la v1.2, §10) no es un contrato de una parte: lo **suscribe** la
Empresa y lo **contrafirma** K+AIR, y el propio texto dice que el instrumento solo queda *ejecutado*
cuando los dos actos se han producido. El código, en cambio, solo sabía registrar el primero: la
suscripción por el enlace de un solo uso. No había una contrafirma que registrar, ni una columna que
la guardara, ni una ruta que la pidiera.

El resultado era un **verde falso de manual**: el manifiesto decía `firmado: true` y el ítem
`firmado_nube` del gate daba `ok` describiendo **la mitad** del instrumento. Nadie había escrito una
mentira: el código y el gate decían exactamente lo que sabían. Lo que no sabían era la otra mitad.

Lo interesante es que el hermano de este instrumento ya tenía la regla bien puesta. El **Anexo de
Encargo** separa los dos actos desde la migración 056/059 (`anexo_encargo_suscrito_*` para el
primero, `anexo_encargo_firmado_at` para el segundo), y la habilitación de la Empresa ya exigía la
fecha del **segundo** acto: el abogado lo había dicho textualmente —«la empresa no debería empezar a
usar el servicio hasta que K+AIR firme la otra parte»—. El Anexo de Nube se había quedado con la regla
anterior, que era correcta cuando el texto no exigía contrafirma.

Reglas:

1. **Antes de dar por cumplido un instrumento, se lee su texto y se cuentan los actos que exige.**
   No basta con que exista "la firma": hay que contar los actos. Un instrumento bilateral medido con
   un acto no es un instrumento: es su mitad.
2. **Cada acto se mide en su propio ítem del gate, con su propio detalle.** "Falta la suscripción" y
   "falta la contrafirma" son dos motivos y dos acciones: mandarlos al mismo texto obliga a la
   Empresa a repetir un acto que ya hizo, y esconde el que falta de verdad.
3. **El manifiesto declara los dos actos por separado** (`firmado` y `contrafirmado`, con fecha, actor
   y motivo de cada uno). Un solo campo que se pueda leer como "el instrumento está" vuelve a ser el
   verde falso por la vía del archivo.
4. **La habilitación de la Empresa cambia con el instrumento, no con el código.** Cuando un
   instrumento se vuelve bilateral, hay que revisar TODO lo que dependía de él: la habilitación, el
   gate, el preflight y el manifiesto. La compuerta apagada no justifica dejar la regla como estaba:
   la regla se escribe correcta y el encendido es otro acto.
5. **Fallar cerrado se decide por partes.** Sin la migración 060 en la base, el script que escribe el
   manifiesto sigue declarando "no hay suscripción del texto vigente" (eso no depende del segundo
   acto), pero **no** declara una firma: sale con 3 diciendo qué migración falta. Cerrar a secas
   rompía el preflight en un servidor sano; abrir declaraba una firma que nadie podía verificar.
6. **Una negativa escrita en un comentario es una afirmación que caduca sola.** Al hacer bilateral el
   Anexo de Nube quedaron tres textos diciendo "el Anexo de Nube NO es bilateral": un comentario en
   `src/routes/empresaAnexos.js`, la tabla comparativa de `FLOWS.md` y la nota de `API.md`. Eran
   verdad el día anterior y pasaron a ser mentira sin que nadie los tocara: un comentario no se
   actualiza solo, y un documento de API no se rederiva solo. El peor era el comentario, pegado a la
   función que devolvía el estado, que decía la razón de por qué ese estado era un `firmado` a
   secas. Cuando cambia la **naturaleza** de un instrumento, se busca el texto que afirma lo
   contrario y se corrige: `grep -rn "no es bilateral\|no tiene contrafirma\|no hay fase de" src/ docs/`.
7. **El camino descartado se documenta, no se borra.** La contrafirma se implementó **en el
   servicio** (que es lo que el plan recomienda cuando el servicio es el sistema de registro), pero
   la respuesta del abogado a P7 puede decidir que se firma **fuera**. En ese caso el código queda
   como andamiaje construido y no usado, y dos cosas dejan de poder funcionar: el manifiesto y el
   gate solo leen la base del servicio, y la habilitación de la Empresa depende de
   `anexo_nube_ejecutado_at`, una columna que escribe el servicio. Eso quedó escrito en
   `sgsst-electron-app/docs/gestion-humana/firma-electronica/contrafirma-anexo-nube-v1-2.md` (§5),
   que es el documento de operación del segundo acto: qué exige, qué escribe, cómo se ejecuta por
   HTTP y qué queda por hacer si P7 responde lo otro. Un andamiaje construido sin destino se confunde
   con una función terminada, y cuando la respuesta llegue, la próxima jornada no tiene que
   reconstruir el razonamiento para saber qué había que hacer primero.
8. **Cerrar el instrumento no es cerrar el código: el que MUESTRA el estado también hay que
   arreglarlo.** El gate, el manifiesto y la habilitación se corrigieron en la misma tarde, pero
   quedaron dos huecos donde el estado se ve: la lectura que hace el operador y el panel que lo
   pinta. Los dos seguían Midiendo el instrumento con un acto — la lectura devolvía `null` en los
   campos del segundo acto, y el panel pintaba un badge **verde** ("Firmado") con solo la
   suscripción. El detalle que más duele: el comentario de la función afirmaba "el Anexo de Nube
   NO es bilateral", y su propio código devolvía `null` en los campos de la contrafirma. Eso ya
   no era una descripción: era una fuente de verdad en falso. Y `API.md` listaba dos canales IPC
   de contrafirma del Anexo de Nube que **nunca se escribieron**: el documento afirmaba una
   capacidad que el código no tenía, y el título del apartado ("los once canales") era el que sí
   cuadraba sobre una tabla de trece filas. Reglas: (1) cuando un instrumento cambia de forma, se
   recorre **todo** lo que lo muestra, no solo lo que lo declara: el gate, el manifiesto, la
   habilitación, la lectura del operador y la vista; (2) una función que devuelve el estado de un
   instrumento lee la fila: si devuelve constantes, su comentario y sus constantes se contradicen y
   el que miente es el que se lee; (3) toda fila de un documento que nombre un canal, un método o un
   endpoint se contrasta contra el archivo que lo implementa antes de escribirla; (4) un botón sin
   canal IPC no se pone: el operador lo pulsa y no pasa nada, y eso es peor que un botón que no
   existe.

## 🐗 El día que el script que declaraba el estado pendiente estaba a punto de borrar el cierre que ya estaba hecho (2026-11-11)

Es la continuación directa de «El día que el manifiesto tuvo dos autores y el último borraba al primero» (2026-11-09). Esa vez el campo en disputa fue `anexo_nube.firmado`; esta vez es `subencargados.mail_provider.aceptacion`, que es el que enciende el ítem `mail_provider_dpa` del gate (P1).

El mismo `actualizar-manifiesto-1047.js` reconstruía el bloque `mail_provider` con `aceptada: false` SIEMPRE. El cierre de P1 lo escribe otro script (`actualizar-manifiesto-aceptacion-cdpa.js`, desde un acta). En el orden en que se corre todo —cerrar P1 y después regenerar el manifiesto— **el 1047 borraba la aceptación recién hecha** sin aviso: el gate volvía a «no listo» sobre un manifiesto que sí estaba cerrado. Nadie lo vio porque aún no existía el cierre que borrar.

El fix no es solo conservar el bloque: hay que conservar el «estado inicial» del verde. Mientras tanto se midieron dos cosas más:

1. **La fecha del CDPA era mentira.** El manifiesto declaraba `fecha: 2026-10-30`, una fecha que la página no declara (0 apariciones de «2026», «October» o «Last modified» en el texto). Ahora es la fecha de captura verificada (`2026-11-10`) con `fecha_declarada_por_google: null`: **lo que no consta queda en null, no en una fecha redonda**.
2. **Un `aceptada: true` sin evidencia habilitaba el ítem.** El gate leía solo el booleano. Ahora `_aceptacionCdpaOk` exige **modo + fecha + evidencia** (y el modo tiene que estar en `MODOS_ACEPTACION_CDPA`): un «sí» vacío ya no pasa.
3. **El acta podía registrarse con marcadores.** El registro de P1 se hace desde un acta JSON, pero una plantilla por completar («PENDIENTE», «por definir», «[nombre del owner]») habría quedado escrita como si el clic ya hubiera ocurrido. Ahora fecha, evidencia, responsable, cuenta y atestación rechazan marcadores (exit 2), y la captura acepta dos caminos honestos: el archivo en esta máquina (la huella se calcula y `verificado_localmente: true`) o la huella declarada desde otra máquina (`verificado_localmente: false`; si el archivo está y no coincide, exit 3).

Reglas:

1. **El `false` que escribe un script es el estado INICIAL, no el vigente.** Cuando dos scripts tocan el mismo objeto, el que regenera tiene que leer lo que el otro dejó (`aceptacionPrevia`) — misma regla 4 del caso «dos autores».
2. **Un campo de fecha solo se llena con lo que la fuente declara.** Si la fuente no declara fecha, el campo queda `null` y el manifiesto dice por qué; una fecha adivinada es tan mala como una evidencia inventada.
3. **Un control booleano sin sus campos de soporte es un verde falso al revés:** habilita sin evidencia. El gate tiene que exigir el conjunto completo (modo + fecha + evidencia), no un «inicio de cadena».
4. **Una plantilla nunca se registra como cumplida.** Los marcadores de «por llenar» se rechazan campo por campo, y la prueba de que funciona es que el acta real de P1 (`scripts/fixtures/aceptacion-cdpa-p1-2026-11-10.json`) **salió con exit 2 a propósito mientras el acto no existía** (la fecha era un marcador) y **el 10-nov-2026 se aplicó con la captura real** (la consola declara «Aceptado por kair@gesstiar.com el Nov 10, 2026»; `--aplicar` y `--check` en 0).
5. **Pruebas:** `actualizar-manifiesto-1047.test.js` 4/4 (incluye «conserva la aceptación previa»), `actualizar-manifiesto-aceptacion-cdpa.test.js` **39/39**, `readiness-legal.test.js` **56/56**.

**De paso, higiene de la entrada anterior.** La nota de estado del 2026-11-10 que se agregó a `Historial.md` quedó con 64 bytes de acentos en Latin-1 dentro de un archivo UTF-8 (mojibake, prohibido por `PROMPT.md` §5.5). Se repararon a UTF-8: HEAD tenía 0 bytes inválidos, así que la reparación solo tocó líneas sin commitear. Lección: **antes de dar por buena una escritura en estos documentos, validar el archivo entero como UTF-8** (un texto ilegible no lo atrapa `git diff` a simple vista).

## 🐗 El día que el acta decía QUIÉN firmó pero no CON QUÉ PODER (2026-11-11)

El abogado respondió P7: la contrafirma del Anexo de Nube **va dentro** del servicio, con el mecanismo que ya está construido. Y puso dos condiciones.

La primera —«La ejecución por una persona distinta del representante legal de Gesstiar S.A.S. requerirá acreditar previamente la facultad de representación o poder suficiente, que deberá conservarse en el expediente»— **no se cumplía**. El código demostraba la facultad de un lado y del otro no demostraba nada.

El cotejo que existía era el de la **Empresa**: `_cotejarFirmante` contrasta quién firmó contra el representante legal de la ficha de esa Empresa, y sin coincidencia no hay contrafirma. Del lado de **Gesstiar** —que es el otro firmante del instrumento bilateral— no había nada: el segundo acto se cerraba con el nombre que llegaba en la cabecera `X-Admin-Actor`, y ese nombre era un dato declarado, sin acreditación. El acta de contrafirma declaraba **quién** firmó por K+AIR pero no **con qué poder**. El manifiesto tampoco lo pedía: `contrafirma_nube` daba `ok` con fecha, actor y evidencia, y ninguno de esos tres campos era la facultad.

Es el mismo patrón de la entrada anterior, con la ropa puesta: **el instrumento se cerraba en el papel y no en el expediente**. Y el hueco estaba donde nadie mira: en un acta que se lee una vez.

Lo construido:

1. **El registro de poderes** (migraciones `061` y `062`): una fila por poder o delegación, con su documento (referencia **y** huella SHA-256), su vigencia y su motivo; y su rastro append-only. La revocación **no borra**: deja la fila en `REVOCADO` con su fecha y su motivo, y escribe el evento.
2. **La comprobación** (`services/poderesEncargado.js`): si quien contrafirma es el representante legal que declara el manifiesto legal, vale; si es otra persona, tiene que haber un poder **vigente** a su nombre. Sin actor declarado, o sin poder, o con uno vencido o revocado: `409 FACULTAD_NO_ACREDITADA` y el acto **no** se cierra.
3. **La misma comprobación en las DOS contrafirmas**: el Anexo de Encargo tenía exactamente la misma grieta. Arreglar solo una es dejar el hueco abierto en el gemelo.
4. **El dato por todas partes**: el acta (sección nueva), la evidencia del acto, el manifiesto (`contrafirma_facultad`) y el gate, que ahora **exige** la acreditación (`contrafirma_nube` y `estado_encargo` no pueden quedar `ok` sin ella).
5. **La vía administrativa**: tres rutas para el registro (alta, lectura, revocación) y una cuarta para **certificar** una contrafirma que se hizo con un despliegue anterior, sin tocar el acto ya ocurrido.

Y un efecto operativo que hay que decir de frente: **la contrafirma ahora exige un actor que sea el nombre de una persona**. El valor por defecto de la app (`K+AIR usuario@EQUIPO`) no lo es, así que con él la contrafirma se rechaza. Hay que definir `FIRMA_ADMIN_ACTOR` (o declarar `X-Admin-Actor` en cada llamada) y, si quien contrafirma no es el representante legal, registrar su poder antes.

Reglas:

1. **Un dato de identidad no es un dato de facultad.** Para poder firmar por una empresa hay que probar el poder: el poder se **guarda** (documento + huella + vigencia), no se deduce de un nombre. Un `actor` es una atribución; un poder es una acreditación.
2. **Una condición del abogado se implementa o se declara incumplida.** El texto de la respuesta se contrasta contra el código antes de dar el punto por cerrado: `grep -rn "contrafirmar\|X-Admin-Actor" src/services/`. Lo que se cumple a medias es peor que lo que no se cumple: aquí el acta afirmaba un acto completo.
3. **Lo que se exige en el acto se exige también en el manifiesto y en el gate.** Si el servicio exige la acreditación pero el gate no la mira, el manifiesto sigue diciendo «ejecutado» y el hueco queda abierto por el otro lado.
4. **La comprobación falla cerrada.** Sin la tabla de poderes (migración sin aplicar en el servidor) o sin actor declarado, la contrafirma se rechaza: no se «deja pasar por si acaso».
5. **El gemelo también.** Cuando un control se aplica a un instrumento, se busca su gemelo y se contrasta: la contrafirma del Anexo de Encargo y la del Anexo de Nube son el mismo acto con otro texto.
6. **Pruebas:** `poderes-encargado.test.js` **20/20** (registro, revocación, vigencia, cotejo de nombres, la contrafirma con y sin faculty, la certificación posterior, las rutas y el trigger append-only contra el archivo real), `anexo-nube-contrafirma.test.js` **20/20**, `readiness-legal.test.js` **59/59** (incluye «sin la acreditación, el ítem NO puede quedar ok», para los dos instrumentos), `admin-empresas-anexos.test.js` (la lectura trae la acreditación en las **dos** formas) y el guard de UI de `main/test-anexos-1038.js` (exige la línea en las dos vistas). Suite completa del firma-service: **2 574 tests · 2 572 pass · 0 fail**.
7. **El falso negativo es tan peligroso como el falso positivo.** La vista del Anexo de Encargo mostraba «Facultad acreditada: NO DECLARADA» con la faculty **ya acreditada en el expediente**, porque la lectura (`GET /internal/admin/empresas/:id/anexos`) no traía el `contrafirma_evidencia` en la forma del Encargo (en la del Nube sí venía). El operador concluía que faltaba un poder que ya estaba, y el trabajo de acreditación se repetía o se bloquea: es el mismo modo de falla del «FIRMADO» en verde, del lado contrario. **Regla de bolsillo: cuando se agrega un dato a una forma de lectura, hay que buscar las DOS formas — la del gemelo no se actualiza sola.** Y el falso negativo es el más caro de los dos, porque nadie se queja de una falta que no existe: se la cree.

## 🐗 El día que el test del verificador llevaba los números del documento escritos a mano (2026-11-12)

El mapa de la meta (27 puntos, con su tabla resumen) tiene un verificador: `scripts/contar-estados-meta-apertura.js` regenera la tabla desde el conteo real y **falla** si el documento no cuadra con su propio conteo. Es el mecanismo que impide que un documento de estado se pudra sin que nadie se entere. Y su test tenía un agujero.

El test `tests/scripts/contar-estados-meta-apertura.test.js` comprobaba dos cosas: que el verificador **detectara una tabla editada a mano**, y que `--escribir` **fuera idempotente**. Para las dos, el test **escribía a mano la fila que iba a alterar**:

```js
texto.replace('| **TOTAL** | **1** | **19** | **0** | **20** |', '| **TOTAL** | **99** | ...')
```

Ese texto era el estado del documento **en el momento de escribir el test**. Cuando el mapa pasó de 20 a 26 bloques y la fila se volvió `| **TOTAL** | **1** | **25** | **0** | **26** |`, el `replace` **no encontró nada**: la tabla no se alteró, el verificador dijo «cuadra» y el test de «detecta una tabla editada a mano» **falló** — no porque el verificador estuviera roto, sino porque el test dejó de probar lo que decía probar. Peor fue el de idempotencia: alteraba la misma cadena inexistente, corría `--escribir` y afirmaba que el `**99**` ya no estaba. Pasaba **siempre**, porque el `**99**` nunca se había escrito. Un test verde que no puede fallar no es una prueba: es un adorno.

El arreglo no fue poner el número nuevo: fue **dejar de escribir el dato**. La fila se deriva del documento en tiempo de ejecución, y el test **afirma que la alteración ocurrió** antes de afirmar nada sobre el resultado. Un test que necesita un número fijo en su cuerpo es un test que se rompe cuando el mundo cambia; un test que deriva el dato no se rompe nunca, y si el dato no está, falla diciendo por qué.

Reglas:

1. **Un test no lleva el estado del sistema escrito a mano.** Si el dato que el test altera es parte de lo que el sistema produce, el test lo **deriva** en el momento de correr. La alternativa —volver a escribir el número cuando cambia— es una bomba de tiempo con la caducidad del cambio.
2. **Un test tiene que poder fallar.** Si la alteración previa al `assert` no está verificada, el `assert` posterior no prueba nada. La alteración es parte de la prueba: se verifica **igual** que el resultado.
3. **Un test que falla porque el mundo cambio no se arregla cambiandolo: se arregla entendiendolo.** El fallo era la información: la fila del documento ya no era la que el testRecording decía. Se leyó el fallo, se derivó el dato y se volvió a correr.
4. **Pruebas:** `contar-estados-meta-apertura.test.js` **7/7** (estado inválido, bloque faltante, tabla editada a mano, idempotencia y origen declarado en cada bloque), `verificar-sumas-paquete-abogado.test.js` **6/6**, `probar-t6-medio-corporativo.test.js` **5/5**. Suite completa del firma-service: **2 624 tests · 2 622 pass · 0 fail · 2 skipped**.

## 🐗 El día que el script que actualizaba el documento duplicó el texto que acababa de escribir (2026-11-12)

Para poner al día el cuadro canónico de 96 requisitos con lo que el equipo había medido, se escribió `scripts/actualizar-cuadro-canonico-2026-11-12.js`: el cuerpo de cada requisito medido se copia **literalmente** del informe que lo midió (el cuadro no dice nada que el informe no sostenga), la palabra de estado se actualiza, y la tabla la regenera el verificador de siempre.

El script **duplicaba el texto**. La primera versión reemplazaba **solo el encabezado** (`**N.N · título — ESTADO.**`) y dejaba el cuerpo anterior **debajo** del nuevo: el documento quedaba diciendo lo mismo dos veces. El tamaño lo delató: el canónico pasó de **104 674** a **189 643** bytes en la primera corrida, y a **267 042** en la segunda, porque la segunda corrida le añadió **otro** cuerpo nuevo encima del que ya estaba duplicado. Un archivo que crece con cada corrida no es un archivo: es una fuga.

Había dos defectos en el mismo script, y el segundo solo se vio después de arreglar el primero:

- **Reemplazaba la coincidencia, no el bloque.** El regex encontraba el encabezado y el `replace` devolvía el encabezado nuevo: el cuerpo viejo quedaba vivo. Un parche de documento tiene que reemplazar **desde el encabezado del bloque hasta el encabezado del siguiente**, no lo que el regex casó.
- **Recalculaba la línea base contra el archivo que estaba reescribiendo.** El bloque dice «*Cambio de estado: en la ronda del 30-oct-2026 figuraba como X*». En la segunda corrida, X ya era el estado nuevo, así que la línea decía «figuraba como CERRADO» de un requisito que el 30-oct estaba pendiente. Y la tabla de la sección de revisión escribía «CERRADO -> CERRADO». **La línea base de una transformación idempotente no puede ser el archivo que ella misma reescribe**: tiene que venir de otro sitio. Aquí vino de **la tabla de la corrida anterior, dentro del propio documento**.

Reglas:

1. **Un parche de documento reemplaza el bloque entero**, del encabezado al siguiente encabezado. Si el cuerpo anterior sobrevive debajo del nuevo, el documento dice lo mismo dos veces y **nadie lo nota**: el texto nuevo es el que se lee.
2. **La línea base de una transformación idempotente no es el archivo de trabajo.** O viene de un archivo aparte, o se **recupera del propio documento** (lo que el documento ya dijo la vez anterior). Una transformación que depende de su propio resultado no es idempotente: es acumulativa.
3. **La idempotencia se comprueba sobre los BYTES, no sobre el resultado.** La segunda corrida tiene que dejar el archivo **igual**, byte a byte: `sha256` antes y después. Comparar «no se quejó» no es comparar nada.
4. **El tamaño del documento es un indicador de estado.** 104 KB → 190 KB → 267 KB en dos corridas: el numero dizia lo que el `git diff` escondía. Cuando un parche hace crecer un documento, se mira **por qué** antes de seguir.
5. **Pruebas:** el script corre **idempotente** (verificado con `sha256` del archivo antes y después de la segunda corrida) y la tabla del cuadro la regenera y la verifica `scripts/contar-estados-checklist.js` (74 cerrados / 22 pendientes sobre 96). Suite completa: **2 624 tests · 2 622 pass · 0 fail · 2 skipped**.

## 🐗 El día que dos documentos numeraban lo mismo y el conflicto se comió tres requisitos (2026-11-12)

La verificación del §7 del `SECURITY.md` (39 casillas de pre-producción) se escribió como informe con sus propios identificadores: `7.1` a `7.39`. El **cuadro canónico** también tiene una sección 7 —«Producción y despliegue»— con sus `7.1` a `7.15`. Dos vocabularios, el mismo espacio de nombres, sin que nadie lo dijera.

El actualizador del canónico lee **todos** los informes de `verificacion-cierre/` y parsea sus encabezados `### N.N`. Con los dos informes en la carpeta, los identificadores `7.1`, `7.3`, `7.4`, `7.5`, `7.6`, `7.7`, `7.8`, `7.9`, `7.11`, `7.12`, `7.13` y `7.15` aparecían **dos veces**. La regla que había coded era «si un identificador está duplicado, se salta el segundo». Resultado: **doce requisitos del canónico dejaron de actualizarse** (el script lo imprimió, pero como un aviso más), y **tres requisitos que solo existían en el informe del §7 —`7.2`, `7.10` y `7.14`— se escribieron en el canónico con el texto equivocado**: la casilla de seguridad, no el requisito de producción y despliegue. Los tres quedaron con una medición que no era la suya, y el verificador de conteo no lo notó: el estado es una palabra, y la palabra estaba bien puesta.

Lo que lo agravó: **el conflicto se resolvió en silencio**. El script avisaba «Sin tocar (encabezado multiple o estado duplicado en los informes)» y siguió escribiendo. Un salto silencioso en un paso que decide qué texto dice un documento es un salto silencioso en la verdad.

El arreglo fue de dos partes. **Los identificadores del informe del §7 llevan ahora prefijo de espacio de nombres** (`S7.1` a `S7.39`), y el documento lo declara: los subtítulos `## 7.x` son las subsecciones del `SECURITY.md` y no se renombraron. **Y un identificador duplicado es ahora un error que detiene el script** (sale con código 1 y **no escribe nada**), distinto del caso legítimo —un encabezado del canónico que cubre varios identificadores, como `**6.5 a 6.9**`—, que se informa aparte. Y como no hay forma de saber a quién pertenecía cada texto, el canónico se **restauró desde git** y se reaplicó desde cero: `git checkout -- <documento>` y el script otra vez. Con 34 requisitos medidos y 96 en total, la cuenta cuadra.

Reglas:

1. **Cuando dos vocabularios comparten un espacio de identificadores, los identificadores se prefijan.** El prefijo no es cosmético: es lo que evita que un requisito herede la medición de otro. Y el documento **declara** la regla, para que el que lea no tenga que deducirla.
2. **Un conflicto es un error, nunca un salto silencioso.** Un paso que decide qué texto dice un documento tiene que **parar** cuando no puede decidir. `git checkout` y volver a correr es barato; un documento con el texto equivocado en tres requisitos es caro: se lee, se cita y se pierde la confianza.
3. **«No se tocó» y «se tocó mal» se distinguen antes de seguir.** Un encabezado que cubre varios identificadores es un caso previsto; un identificador en dos informes es un conflicto. Printarlos juntos los mezcla y hides el segundo.
4. **Después de un cambio en la fuente, el documento se rehace desde el origen.** Si hay duda de qué quedó, se restaura desde git y se reaplica: el estado anterior del documento no es una fuente, es una hipótesis.
5. **Pruebas:** el script sale con **código 1 y sin escribir** cuando hay identificadores duplicados; el canónico cuadra con `scripts/contar-estados-checklist.js` (74 cerrados / 22 pendientes) y es **idempotente**. Suite completa: **2 624 tests · 2 622 pass · 0 fail · 2 skipped**.

## 🐗 El día que "es una copia" no significaba "se regenera igual" (2026-11-12)

El paquete del abogado (14 adjuntos) se arma con `scripts/armar-paquete-abogado.js`. Ese script **copia** cada adjunto desde su origen en el repositorio, **regenera** el `SHA256SUMS.txt` y **borra** los adjuntos que no estén en su lista. Es el generador del paquete, y por eso se corría al cerrar cada ronda.

El problema: **el generador está congelado en la ronda de la v1.4**. Su lista dice que el adjunto 01 es `01-acuerdo-uso-v1.4.txt` (73 208 B), que el 02 es el Anexo de Encargo, que el 03 es `anexo-nube-v1.0.html` y que el 04 es la Constancia de la v1.4. Hoy el Acuerdo vigente es la **v1.6** (75 961 B) y el Anexo de Nube vigente es la **v1.3**, ya suscrita y contrafirmada. Correr el generador hoy no habría "actualizado" el paquete: **habría devuelto textos viejos a un paquete que va al abogado**, y de paso habría borrado adjuntos que su lista no conoce. Un texto suscrito no se revierte por una herramientas de empaquetado.

Lo que se hizo fue lo contrario de correrlo: el **único** adjunto que había cambiado (el 09, la respuesta al checklist) se copió **byte a byte** desde el origen, se actualizó su fila en la nota al abogado (tamaño y huella), y el `SHA256SUMS.txt` se regeneró **desde los archivos reales**, con el mismo formato y el mismo orden del generador. Se añadió además una **guardia** (`scripts/verificar-sumas-paquete-abogado.js`, con su test) que detecta la deriva del manifiesto nombrando el archivo y **no escribe**.

Reglas:

1. **Antes de correr un generador, se lee lo que ESCRIBE, no lo que se supone que escribe.** Los generadores se congelan: su lista es una foto del pasado. El que arma el paquete hoy tenía cuatro meses de foto.
2. **Un generador que borra lo que no conoce no se corre "por si acaso".** `armar-paquete-abogado.js` borra los adjuntos que no están en su lista; correrlo sin revisar la lista es una apuesta con los adjuntos.
3. **El paquete es una copia del origen: cuando cambia un adjunto, se refresca ese adjunto, no se rearma el paquete.** Copia byte a byte, fila de la nota al abogado con el tamaño y la huella nuevos, y manifiesto de sumas regenerado desde los archivos reales.
4. **Un manifiesto de integridad sin quien lo verifique es una promesa.** La guardia nueva (`verificar-sumas-paquete-abogado.js`, 6/6) es la que convierte el `SHA256SUMS.txt` en un control y no en un adorno: es exactamente el fallo que se encontró en la ronda anterior —el manifiesto desactualizado desde el 📦1050— el que hizo aparecer la guardia.
5. **Pruebas:** `verificar-sumas-paquete-abogado.test.js` **6/6** (deriva detectada nombrando el archivo, archivo faltante, adjunto sin amparar, y que el verificador **no escribe**). Suite completa: **2 624 tests · 2 622 pass · 0 fail · 2 skipped**.

## 🐗 El día que el bloque decía "falta la validación escrita" y la validación llevaba cinco días escrita (2026-11-12)

El mapa de la meta de apertura (27 bloques) tenía esta frase en el bloque M.2: *"falta la validación escrita que el código exige"*. Suena a una carencia grave, y durante una ronda entera se trato como una carencia. No lo era.

La validación escrita **existed**: la decisión C la tomó el owner el 5-nov-2026 y está en el plan de cierre (§8, línea 100: «DECIDIDA el 5-nov-2026 por el owner: ENCENDERLA», con su orden obligatorio), repetida en el encabezado del plan (línea 5) y detallada en el §13 como guion de encendido paso a paso. Y la validación que el **código** exige no es un documento: es un control, el preflight (`scripts/preflight-anexo-nube.js`), que existe desde el 5-nov, que aborta con código 5 si no hay ninguna Empresa activa con el Anexo de Nube suscrito **y contrafirmado** sobre el texto vigente, y que **nunca se había corrido contra producción**.

Se corrió el 12-nov-2026 a las 19:56Z, contra una **copia** de la base hecha con `.backup` (la original no se abrió en escritura): **exit 0**. El texto vigente `legal/anexo-nube-v1.3.html` (85 143 B) está en el servidor con huella `fdd10551…b585d`, **igual** a la del manifiesto; hay 1 Empresa activa, `900829731` ASEPLUS CARIBE S.A.S., con el Anexo de Nube suscrito `2026-11-12T15:38:27.990Z` y contrafirmado `2026-11-12T16:13:54.106Z`; y `FIRMA_EXIGIR_ANEXO_NUBE` está **no definida** en el proceso.

La conclusión cambia el bloque por completo: **de la decisión y de la validación no falta nada; falta el acto**. Encender la bandera y reiniciar. El resto —qué se hace con las empresas que no tengan el Anexo— ya lo define la propia compuerta, que las bloquea hasta que suscriban.

Reglas:

1. **Un control que existe y no se ha corrido no es una validación pendiente: es una medición pendiente.** La diferencia importa porque una se resuelve escribiendo un documento y la otra con un comando.Aqui hay dos trabajos distintos y no se pueden intercambiar.
2. **Antes de decir "falta la validación", se busca la validación.** Un documento que afirma una carencia es una hipótesis, no un hecho. Este caso fue el inverso del habitual: no faltaba el documento, sobraba la corrida.
3. **La evidencia de un control se produce corriéndolo contra el sistema real, no con su código fuente.** El preflight existe desde el 5-nov; su exit code contra la base de producción del 12-nov es lo que decide si se puede abrir.
4. **Un control que lee la base se corre contra una copia.** La cuenta de servicio no puede abrir la base de producción en escritura; la copia con `.backup` es consistente y no deja el original con un byte distinto.
5. **Pruebas:** el bloque M.2 del mapa quedo reescrito con la evidencia y el comando; el acta `verificacion-cierre/acta-comprobacion-servidor-2026-11-12.md` deja el preflight con su salida íntegra.

## 🐗 El día que "qué código corre" no lo podía responder nadie (2026-11-12)

El despliegue de la firma electrónica se hace **copiando archivos**. El servidor **no tiene `.git`** (medido el 12-nov: `/opt/kair-firma/.git` no existe), así que `git log` no dice qué corre; y el manifiesto `legal-readiness.json`, que es byte a byte igual entre el repositorio y producción, describe los **textos** (el Acuerdo y los anexos), no el código. El `/health` tampoco sirve: devuelve `kair_version: "compatible-0.1.189"`, un valor **fijo** que no cambia con ningún despliegue.

El resultado fue que durante una ronda entera se dio por hecho que el 📦1051 (el bump de `proxy-addr` a 2.0.8, `express` a 4.22.3 y `qs` a 6.16.2) estaba desplegado, y no lo estaba: producción seguía con `proxy-addr 2.0.7`, que es la **crítica** que ese commit arregla. No lo delató el `npm audit` del servidor, ni el servicio, que estaba sano.

La respuesta se armó comparando el sha256 de cada archivo desplegable del repositorio con el de los mismos archivos en el servidor: **247 archivos en común, 6 diferentes, 0 sobrantes**. Los 6 son `package.json`, `package-lock.json`, dos scripts auxiliares y dos archivos de despliegue. Todo `src/` que corre es **byte a byte** el de `264d08df`. Eso es mucho más preciso que "el despliegue está al día" o "no está al día": el despliegue está al día **salvo un paquete de dependencias**, y eso se puede volver a medir en cualquier momento.

El hallazgo de fondo es otro, y es el que más cuesta: la afirmación "todo `src/` es idéntico" se apoya en una **hipótesis** —que el directorio `app/` del servidor se había copiado entero desde el repo— que resultaba falsa por la fecha de modificación del directorio (11-nov 13:52, anterior a dos commits). Se comprobó archivo por archivo antes de afirmarlo, y la hipótesis se cayó: el código de runtime sí estaba al día, copiado el 12-nov a las 09:30.

Reglas:

1. **"Qué código corre" se responde con una comparación de bytes, no con una inferencia.** La fecha de modificación de un directorio no dice qué hay adentro: se copiaron archivos sueltos sobre un árbol más viejo.
2. **Un despliegue por copia necesita un verificador que compare, o es una caja negra.** `scripts/comparar-despliegue.js` sale con código 1 y **nombra** los archivos que difieren mientras haya diferencias, y con 0 cuando el árbol desplegado es idéntico al repositorio.
3. **Un verificador de despliegue no se basta con medir: tiene que poder repetirse.** El script calcula el manifiesto del repositorio, lee el del servidor y compara; los tests (6/6) comprueban que detecta una diferencia nombrándola, que detecta un sobrante, que da el visto bueno cuando todo cuadra y que **no escribe ni un byte** en lo que compara.
4. **`node_modules` no se compara.** Las dependencias instaladas no son código desplegable: se comparan por separado, con su propio control (que es el `npm audit` del servidor).
5. **Pruebas:** `comparar-despliegue.test.js` **6/6**; la comparación real del 12-nov-2026 quedó en el acta `verificacion-cierre/acta-despliegue-2026-11-12.md`.

## 🐗 El día que el hito estaba en el Historial y no en la BITACORA (2026-11-12)

El requisito `8.10` del cuadro canonico pide que la documentacion del proyecto este al dia, y su
informe senalaba dos huecos concretos: "`BITACORA.md` sin el hito v1.6/P8" y "`CONTEXT.md` con un
estado que ya no existe". El segundo ya se habia cerrado (la ronda del 12-nov reescribio el bloque
de estado de `CONTEXT.md`). El primero seguia abierto, y la razon era comoda: el hito **si** estaba
escrito, en el `Historial.md`, que es donde vive. Escribirlo en la `BITACORA.md` no era informacion
nueva: era **mover el mismo hecho al documento donde lo busca quien lee**.

La `BITACORA.md` es el registro de **por que se rompio algo y que regla quedo**. Por eso esta entrada
no es "que se hizo el 12-nov", sino "que paso la primera vez que el servicio ejecuto una cadena de
actos completos en produccion, y por que el hito no se habia anotado".

**El hito, en corto.** El 12-nov-2026 se ejecuto el P8: la suscripcion y la contrafirma del Anexo de
Nube v1.3 y del Anexo de Encargo 2026-11-11, con ASEPLUS CARIBE S.A.S. como empresa de prueba. El
Acuerdo v1.6 (`08e1eb8b…f13e`) quedo publicado con vigencia del 11-nov-2026, la autorizacion
operativa quedo registrada en el servicio (registro id 4, append-only), las 61 migraciones estan
aplicadas y el gate `publicacion` responde **LISTO**, con 42 items, 0 bloqueantes y un solo aviso
(`empresas_nube`, que es la compuerta del Anexo de Nube apagada). El manifiesto quedo en
`191c08b8…f8a4013f`, byte a byte igual entre el repositorio y produccion.

**Lo que el hito NO es.** ASEPLUS es una empresa **de prueba**. El P8 fue un ensayo del circuito
completo, no la apertura: hoy no hay ninguna empresa real suscrita, y por eso el servicio no se puede
abrir todavia.

**Por que el hito no estaba anotado en la `BITACORA.md`.** La `BITACORA.md` registra lo que se
rompio, y el P8 no rompio nada: salio bien. Pero un hito que sale bien tambien necesita quedar
escrito, porque el dia que el servicio tenga que explicar **por que el 12-nov ya se habian
ejecutado los cuatro actos**, la respuesta no puede estar en la cabeza de nadie.

Reglas:

1. **Un hito que sale bien tambien se anota.** La `BITACORA.md` no es solo el Album de los fallos: es
   el registro de los hechos que cambian el estado del sistema.
2. **Un hecho que vive en un solo documento se busca antes de escribirlo en otro.** El P8 ya estaba
   en el `Historial.md`; copiarlo al registro de las reglas es lo que lo deja consultable.
3. **En la `BITACORA.md` se anota el hito con su alcance, no con su euforia.** "Se ejecuto el P8 con
   ASEPLUS, que es empresa de prueba" es un dato; "se abrio el servicio a empresas reales" seria una
   mentira, y esa clase de mentira es la que el expediente no puede permitirse.
4. **Pruebas:** el hito quedo escrito el 12-nov-2026, con el cierre de la ronda documentado en
   `Historial.md`.


## 🐗 El día que la regla estaba escrita en el repo y el script de producción no la cumplía (2026-11-12)

La prueba de la T7 (la reversión) encontró un defecto real: el borrado **por rango** de
`limpiar-rastro-prueba.js` borra `gh_consentimientos_firma` sin borrar antes sus filas de
`gh_consentimientos_eventos`, y la FK de la migración 010 no deja borrar el padre antes que el
hijo. Con un consentimiento que tenga eventos —el caso normal, porque los escribe
`src/services/consent.js`— la reversión falla con `FOREIGN KEY constraint failed`. La transacción
revierte, así que **no se pierde nada**, pero la reversión queda bloqueada y el operador recibe una
traza de pila en vez de un resultado.

Lo interesante no es el defecto: es que **la regla correcta ya estaba escrita en el repositorio**, en
`tests/helpers.js`, con el motivo explícito:

```js
// FASE 3 (A1.5.4-B): gh_consentimientos_eventos debe borrarse ANTES de
// gh_consentimientos_firma porque tiene FK a ella. Si se borrara al revés,
// el DELETE FROM gh_consentimientos_firma fallaría con FOREIGN KEY
// constraint failed.
```

El helper de los tests borra en el orden correcto porque **alguien se encontró el fallo una vez** y
lo anotó. El script de producción, que hace **la misma operación** sobre la misma tabla, nunca se
corrigió: el conocimiento estaba en el repo, pero en el archivo que solo se ejecuta cuando corren
las pruebas.

Y el detalle que lo hace másauhondeante: el modo `--solo-consentimientos` del mismo script **sí lo
hacía bien** (borra los eventos primero, línea 810). El fallo estaba **solo** en la ruta por rango. Un
programa con dos caminos hacia el mismo borrado, uno correcto y otro no, y **nada que lo comparara**.

Reglas:

1. **Un control que solo se ejecuta en las pruebas no protege la operación.** El helper de los tests
   sabía el orden correcto; el script de producción, no. El conocimiento tiene que estar donde se
   ejecuta, no solo donde se verifica.
2. **Un programa con dos caminos hacia la misma operacion necesita una comparacion.** Cuando dos
   rutas borran lo mismo, la pregunta «¿las dos respeutan el mismo orden?» tiene que responderse con
   algo, no con la memoria.
3. **Un defecto que se encuentra probando es un regalo; un defecto que se encuentra en produccion es
   un incidente.** Este se encontró al probar, con la base sembrada y el rastro de prueba sin
   importancia. En producción, con 0 eventos de consentimiento, **no se habria disparado**: era
   latente, y dormido hasta el primer flujo de firma real.
4. **La verificacion del defecto mira el esquema, no el dato.** Con tres consentimientos y cero
   eventos, el defecto no se ve en los datos: se ve en `PRAGMA foreign_key_list`. La consulta que
   lo revela es «¿qué tablas apuntan a esta?», y esa es la que hay que hacer **antes** de escribir el
   borrado, no después de que falle.
5. **Pruebas:** el borrado por rango borra primero los eventos y después el consentimiento, en el
   mismo orden que ya usaba el modo `--solo-consentimientos`; el recibo dice cuántos eventos de
   consentimiento se fueron. La corrección se midió contra el esquema real de producción, que se
   comprobó que `gh_consentimientos_eventos` es la **única** tabla con FK hacia
   `gh_consentimientos_firma`.

## 🐗 El día que la suite estaba en verde y el documento publicaba otra cifra (2026-11-12)

La última corrida de la ronda dio **2 665 tests · 2 663 pass · 0 fail · 2 skipped**, con `exit 0` y
179 archivos de prueba. La sección 7 del runbook publicaba **2 606 / 2 604**: una cifra que un día
fue correcta y que, leída como vigente, era un **verde falso**.

Lo interesante es que la corrección no era un trámite. El requisito 6.11 del cuadro canónico decía,
en su resumen, que la sección 7 «publica una cifra vencida», y el informe de verificación que lo
medía repetía la misma frase: **dos documentos que se copiaban el error del otro**. Y el cuadro
canónico se genera con un script que copia literalmente el texto del informe, así que un informe
equivocado no produce un cuadro equivocado por azar: produce un cuadro equivocado **con la
autorización del script**.

Reglas:

1. **Una cifra medida es un dato con fecha, no una constante.** El runbook publica la última
   corrida; cada vez que la suite cambia, el runbook se actualiza en la misma ronda. La §7 pasó de
   `2606 / 2604` a `2665 / 2663` con el dato de la corrida, no con una estimación.
2. **Un resumen que se copia de otro documento hereda sus errores.** Cuando el texto está
   duplicado, el error está duplicado. El resumen de la sección 6 del informe tenía dos filas
   vencidas (6.11 y 7.13) que nadie había contrastado con el cuadro canónico, donde 7.13 ya
   estaba **CERRADO** desde el acta de esa misma ronda.
3. **Un resumen se regenera, no se recuerda.** La tabla del cuadro canónico la produce
   `contar-estados-checklist.js` y falla si el documento no cuadra consigo mismo; el resumen de
   cada informe es texto de un informe, y se contrasta contra el cuadro, no contra la memoria.
4. **Un cambio en el origen obliga a resincronizar las copias.** El canónico es copia del adjunto 09
   del paquete del abogado: al cambiar el 6.11, el adjunto quedó desfasado y su huella en
   `SHA256SUMS.txt` dejó de cuadrar. Se resincronizó el adjunto (copia byte a byte), se regeneró el
   manifiesto desde los archivos reales y `verificar-sumas-paquete-abogado.js` dio **14/14**.
5. **Pruebas:** `node scripts/actualizar-cuadro-canonico-2026-11-12.js --escribir` (idempotente:
   la segunda corrida no escribió nada) y `node scripts/contar-estados-checklist.js --escribir`
   (**76 cerrados / 20 pendientes / 0 no aplica, 96 en total**). Suite completa del firma-service:
   **2 665 tests · 2 663 pass · 0 fail · 2 skipped** (Node 22.23.4, ABI 127, 317 s).

## 🐗 El día que el clon limpio daba verde y la suite ni siquiera arrancó (2026-11-12)

La ronda se commiteó (`e4dd5f31`) y el T1 —que llevaba dos rondas en PARCIALMENTE porque no había
commit— se podía cerrar de verdad: el clon sale del commit, `npm ci` y la suite, sin trasladar nada
a mano.

La primera corrida **abortó en 0 s**:

```
Error: [TEST SAFETY] No se pudieron aplicar las migraciones en la BD de tests.
  Error: The module '...better_sqlite3.node' was compiled against a different Node.js version using
  NODE_MODULE_VERSION 127. This version of Node.js requires NODE_MODULE_VERSION 147.
```

El mensaje habla de **datos** y de la base de tests. Y el guardia de `tests/setup.js:130` existe
justamente para que un problema de runtime **no se confunda** con uno de datos: el propio guardia
lanza el mensaje. Debajo estaba el ABI.

La causa: el runner oficial lanza la suite con `spawnSync(process.execPath, ...)`, y
`process.execPath` es **el Node con el que arrancó el proceso**, no el que está primero en el
`PATH`. El script se arrancó con el `node` del sistema (v26, ABI 147) aunque su `PATH` tuviera el
Node 22 primero — y `npm ci` **sí** corrió con el Node 22, porque npm sí resuelve el node por el
`PATH`. Instalación y ejecución, **dos runtimes distintos**, en la misma corrida.

Reglas:

1. **`npm` sigue el `PATH`; `process.execPath` no.** En una corrida con dos runtimes posibles, un
   `npm ci` en verde **no dice nada** del runtime con el que va a correr la suite.
2. **Un runner se invoca con la ruta absoluta del binario que se quiere usar.** Poner el Node 22
   primero en el `PATH` **dentro** del script no cambia el intérprete con el que ese script
   arrancó.
3. **«[TEST SAFETY] No se pudieron aplicar las migraciones» es un síntoma de runtime, no de
   datos.** Hay que leer el error hasta el final antes de culpar a la base.
4. **El vínculo al commit se cierra corriendo, no declarando.** El 6.11 del cuadro canónico y el
   M.17 del mapa decían exactamente lo mismo: «falta la corrida sobre el estado commiteado». Con
   el commit (`e4dd5f31`), el clon sale del commit y la corrida da **2 665 / 2 663 / 0 / 2**, exit
   0, con el **conjunto de los 2 665 nombres de prueba idéntico** al de la corrida del árbol del
   owner, y el clon **byte a byte** igual (4 810 archivos, 0 diferentes). Los dos quedaron
   **CERRADO**, y el cuadro canónico subió a **77 cerrados / 19 pendientes**.
5. **Pruebas:** el acta `verificacion-cierre/t1-corrida-desde-clon-limpio.md` §10, con los comandos
   literales, la salida del runner y el error del `process.execPath`. Trampa nueva en el
   `PROMPT.md`: la **156**.


## 🐗 El manifiesto que se contradecía a sí mismo y la firma que estaba en dos listas (2026-11-12, tarde)

El owner delegó en el equipo las siete decisiones de fondo. Tomarlas obligó a mirar el manifiesto con
luz de lámpara, y el manifiesto tenía un problema que no se ve en ningún test: **se contradecía a sí
mismo**.

El bloque `anexo_nube` decía, en la misma pantalla, `firmado: true`, `contrafirmado: true`,
`fecha: 2026-11-12T15:38:27.990Z` y `contrafirma_fecha: 2026-11-12T16:13:54.106Z`… y dos líneas más
abajo, en la prosa de la `nota`, decía **«el texto vigente todavía no está suscrito»**. Lo mismo en el
Anexo de Encargo: `estado: firmado` con fecha del 12-nov, y la nota diciendo **«NO está suscrito»**.

No era una contradicción de opinión: la **base de producción** tenía los dos actos (suscripción id 2,
`FIRMADA` y `CONTRAFIRMADA`, acta `050f223a3665cf7d`). La contradicción estaba en el **texto del
documento**.

Reglas:

1. **Un campo de estado y su prosa se actualizan en el mismo commit, o la prosa se deriva del estado.**
   El manifiesto se escribe con dos scripts distintos —uno lee la base y escribe los hechos, otro escribe
   la prosa— y la prosa tenía **literales fijos** que describían un estado viejo. Cuando los actos
   ocurrieron, los hechos se movieron y la prosa no. Un documento que se contradice a sí mismo no es un
   documento que se pueda corregir «un día»: es uno que hace dudar de los dos lados.
2. **La lista de versiones anteriores solo recibe lo que NO es el texto vigente.** El mismo script que
   escribe la prosa **empujaba a `versiones_firmadas` la firma que el propio manifiesto declaraba, sin
   comprobar si describía el texto vigente**. Efecto: la v1.3 —el texto vigente, suscrito y contrafirmado
   el 12-nov— quedaba registrada **dos veces**, una como vigente y otra **como si fuera una versión
   anterior ya superada**, y la entrada de la historia llevaba la evidencia del **primer** acto, sin la del
   segundo. Ahora el push exige una sola condición: a la historia solo pasa una firma que **no** describe
   el texto vigente. Hay **dos pruebas de regresión** que lo fijan (`tests/scripts/actualizar-manifiesto-1047.test.js`).
3. **Un control que compara contra un comando que no existe no es un control: es una hipótesis.** La
   rama `rclone` de `deploy/backup-offsite.sh` comparaba la huella del destino con **`rclone hash`**,
   un comando **inexistente** (medido con las dos versiones reales: la de `apt` 1.60.1 y la 1.76.0 dan
   `unknown command "hash"`). Es decir: el método `rclone` **nunca podía dar una copia por buena**. La
   huella del destino se calcula ahora **descargando el objeto y hasheándolo con SHA-256**, que es el
   mismo digest con el que se firma la copia local. *Un verificador que nunca se ejecutó contra el
   binario real no es una verificación.*
4. **Antes de una ventana de mantenimiento hay que saber qué más le toca al servicio.** La ventana de
   Node 22 se topó con el cron `kair-firma-health`, que **reinicia el servicio cada 5 minutos** si
   `/health` no responde: durante la ventana el servicio está reiniciándose a propósito. La ventana
   empieza desactivando ese cron y termina reactivándolo. *El mantenimiento no es solo el cambio: es todo
   lo que ese cambio descoloca.*
5. **Cuando un test que pasaba falla, primero se comprueba cómo se invoca.** Correr
   `node --test` sin `--require ./tests/setup.js` usa la **base de desarrollo** (`data/manual-8bc/`), donde
   las migraciones append-only **no se omiten** y el `DELETE` de limpieza aborta con
   `SQLITE_CONSTRAINT_TRIGGER`. El error parecía un defecto del manifiesto y era **una base equivocada**.
   El runner oficial sí lleva el `--require`.
6. **Cuando el repositorio va por delante de producción, la diferencia se declara con su motivo y con el
   acto que la cierra.** El manifiesto del repositorio lleva hoy `d9b59699…c9097b` y el de producción
   `191c08b8…a4013f`: difieren en **exactamente dos notas**, las que se corrigieron. **El despliegue es lo
   que alinea los dos**, y eso está escrito en el expediente, no escondido. *Un repositorio que va por
   delante sin decirlo es un repositorio que alguien va a «corregir» sin querer.*
7. **Las siete decisiones se toman con su fundamento medido, y lo que es de terceros se deja escrito como
   de terceros.** De las siete, **dos cierran** (la v1.1 sin contrafirma queda como registro histórico —no
   se contrafirma un acto que no ocurrió—; y la variable inerte deja de ser tratada como interruptor) y
   **cinco quedan a medias**, porque lo que falta es una firma, una credencial o la respuesta del abogado.
   El documento es `docs/gestion-humana/firma-electronica/decisiones-de-fondo-2026-11-12.md`; el mapa pasó
   de **5 cerrados / 22 pendientes** a **7 cerrados / 20 pendientes**.
8. **Un texto suscrito no se toca: se emite una versión nueva.** La v1.4 del Anexo de Nube y el Encargo
   que la remite se **arman mecánicamente** (11 de 11 anclas casando exactamente una vez) y quedan
   marcados como **no publicados y no firmables**: la **redacción final es del abogado** y la **firma es
   del owner**. *Abrir a un cliente con un contrato que afirma un estado que el servicio ya superó es
   abrir en falso.*


## 2026-11-12 (noche) — la revisión legal encontró dos defectos más de fondo, y los dos quedaron corregidos y medidos

El agente legal del repositorio (skill `asesoria-legal-sg-sst`, **solo consulta**) revisó los cuatro
puntos que quedaban de la mesa del abogado (L2 Circular 002/2025 y RNBD, L3 tabla supletoria de
conservación, L6 la v1.1 del Anexo de Nube, L7 la variable inerte) y el punto nuevo que abrió la
decisión de M.7 (L5, la transferencia internacional del respaldo, y L4, las tres adiciones a la v1.4).
Su entregable está en `docs/gestion-humana/firma-electronica/dictamen-legal-2026-11-12-tandas-2-y-3.md`
y en `pedido-6-backblaze-v1-4-2026-11-12.md`.

**El resultado: dos defectos reales de fondo, corregidos y medidos.** La suite oficial quedo en
**2 670 tests · 2 668 pass · 0 fail · 0 cancelled · 2 skipped** (179 archivos, `exit 0`, 360 s): los **+3**
sobre la corrida de la tarde son las tres pruebas de la compuerta de conservacion (M.30).

1. **La poda del destino no miraba el deber legal de conservación.** `deploy/backup-offsite.sh` borraba
   por edad (`rclone delete --min-age`) sin consultar `hold_legal`, mientras que la poda **local**
   (`backup-firma.sh`) sí lo respeta: si hay una firma con `hold_legal = 1`, no borra ninguna copia. El
   11-nov el log de producción decía «PODA RETENIDA: hay 5 firma(s)»: retenidas **en local** y a punto
   de borrarse **del bucket** a los 30 días. Como el bucket guarda la base **completa**, un solo hold
   vigente basta para que ninguna copia se pueda borrar. Y el §3 del Anexo de Nube v1.3 le promete al
   Titular que un hold «obliga a conservar sus respaldos»: el texto y el bucket decían dos cosas
   distintas. **Corregido** con `hay_hold_legal()` y con la poda que pregunta antes de borrar; además
   la poda dejó de tragarse su propio fallo (antes un `rclone delete` fallido se silenciaba y el log
   decía que la poda se había hecho). **Medido en el servidor**, con el script real y un `rclone`
   simulado que solo deja escrito qué habría borrado: **4 de 4 casos** (con hold no borra; sin hold
   borra; sin base legible no borra; con base sin la tabla de firmas no borra). Bloque **M.29**.
2. **La compuerta de conservación se abría con la bandera sola.** `validado_por` y `validado_at` —los
   dos campos que guardan **quién** validó los plazos y **cuándo**— **no los leía ningún código**:
   cambiar `aplicacion.activada` a `true` aplicaba los plazos de diez y cinco años sin que nada
   exigiera la validación que el propio archivo dice que los precede. La compuerta era un acto de
   disciplina humana, no un acto que la máquina pudiera auditar. **Corregido**: `_tablaActivada()` exige
   ahora los dos campos, con **tres pruebas nuevas** (sin validación no se abre, con la validación a
   medias tampoco, con la validación completa sí). Bloque **M.30**.

**Las seis afirmaciones que el propio expediente escribió y quedaron corregidas.**

- La tabla supletoria tiene **ocho** categorías, no cinco (las cinco son los registros del §8.6(b)).
- La regla `CUSTODIA_20_ANOS` **sigue en el código**: lo que se retiró fue su aplicación automática
  como plazo por defecto.
- El §8.6 **no** tiene un «compromiso contractual de 20 años»: los 20 años son el **piso legal** desde
  el cese.
- «La Circular 002/2025 no aplica» era demasiado amplia: no aplica al canal de correo (transmisión) y
  **sí** al segundo supuesto, la transferencia del software a la Empresa.
- «Bajo la v1.1 no se trató dato alguno» **no se sostiene**: hubo una firma electrónica completada el
  06-nov, dentro de la ventana en que la v1.1 era la única versión suscribida. Lo que corresponde es
  **declarar** ese tratamiento, no negarlo.
- La ficha publicada **ya** declara el control incondicional; los tres documentos internos que lo
  trataban como interruptor son el manifiesto, la migración 031 y un comentario obsoleto de
  `publicFlow.js` (este último ya corregido; los otros dos, por decisión, quedan explicados).

**Y el punto que abrió la decisión de M.7 quedó encuadrado.** La copia del respaldo a Backblaze B2 es
**transmisión internacional** (Encargado a Encargado), no transferencia: la prohibición del art. 26 no
se activa porque los Estados Unidos figuran en el numeral 3.2 del Título V de la Circular Única, y el
art. 24.2 del Decreto 1377 exonera de informar y de consentir al Titular porque existe contrato en los
términos del art. 25. **Ninguna de las cuatro vías** que se evaluaron era la vía. Y la **región del
bucket es condición de esa declaración**: Backblaze también guarda los archivos del cliente en Canadá y
en Países Bajos, que **no** están en la lista de nivel adecuado, así que el bucket debe crearse en la
región United States.

**Las ocho reglas de esta ronda.**

1. **Una revisión legal se aplica, no se archiva.** Un dictamen que encuentra dos defectos de código
   y seis afirmaciones falsas en el expediente no sirve si no corrige el código y los documentos. Los
   dos defectos quedaron corregidos **y medidos**; las seis afirmaciones, corregidas en los documentos
   vivos.
2. **La revisión legal mira el código, no solo los textos.** Los dos defectos encontrados —la poda y la
   compuerta— estaban en código que nadie había mirado con esa pregunta. *El texto decía una cosa y el
   código otra: eso es un falso verde con forma de línea de código.*
3. **Un script que sobrescribe lo que no debe, no se puede usar para «regenerar» nada.**
   `scripts/armar-paquete-abogado.js` se usó en esta ronda para regenerar el manifiesto de sumas del
   paquete del abogado y **copió cuatro adjuntos desde su origen encima de los adjuntos ya
   sincronizados**: el paquete dejó de ser el que se le envió al abogado. Se restauraron los cuatro con
   `git checkout` y el manifiesto de sumas se regeneró **a mano**, con el mismo formato, cambiando solo la
   línea del archivo editado. *Un script que reconstruye el paquete tiene que avisar antes de escribir.*
4. **El EOL de un archivo no se toca ni de paso.** `CONTEXT.md` es MIXTO (2 343 CRLF y 2 768 CR): todos
   los parches de esta ronda se hicieron **por bytes**, nunca con la herramienta de edición, y el perfil
   se comprobó al final: idéntico.
5. **Una decisión que abre un punto nuevo se anota como bloque propio, no escondida.** La transferencia
   internacional es el bloque **M.28**, con lo que ya está medido y lo que falta (que es del abogado).
6. **Las cifras de un mapa se propagan a mano y se comprueban con el script.** El mapa pasó a **30
   bloques: 9 cerrados y 21 pendientes**, y la cifra se propagó a `CONTEXT.md`, al guion de cierre y al
   documento de decisiones de fondo, distinguiendo siempre la foto histórica de la cifra vigente.
7. **Lo que un tercero tiene que hacer se escribe como de tercero, y lo que el equipo puede hacer se
   hace.** La redacción de la cláusula del proveedor (16 cláusulas) la puede escribir el equipo; la
   determinación y la firma, no.
8. **Un texto literal para pegar se entrega literal, con su aviso de estilo.** El texto de las tres
   adiciones a la v1.4 va en `pedido-6-backblaze-v1-4-2026-11-12.md`, con entidades con nombre y sin
   tocar los textos suscritos: la v1.4 son copias nuevas.

## 2026-11-12 (noche, 2) — dos corridas en el mismo árbol se arruinan entre ellas, y un marcador de «pendiente» sigue siendo un vacío

**El síntoma.** El worker de código corrió la suite completa con sus cambios y le salió **un** fallo, en un test
que **pasaba en aislamiento**. Para saber si era suyo, guardó sus cambios con `git stash` y midió una línea
base. La línea base salió con **26 fallos**: de pruebas que se sabían verdes. El árbol, en esos momentos, tenía
**dos corridas de la suite a la vez** (la del worker y la del agente general), y encima el `stash` se restauró
**mientras** la línea base seguía corriendo.

**Por qué se rompió.** La suite escribe y lee archivos del árbol de trabajo (la base de prueba, los fixtures, los
scripts que se invocan). Dos corridas simultáneas se pisan: una lee a medio escribir lo que la otra está
escribiendo, y los fallos que aparecen son de la **concurrencia**, no del código. Agravante: el `git stash`
**mueve el árbol de verdad**, así que una corrida que arrancaba sobre el árbol con cambios terminó sobre el
árbol limpio, y al revés.

**La regla que sale de ahí.**
1. **Nunca dos corridas simultáneas en el mismo árbol.** Ni la suite completa ni un subconjunto, ni la tuya y la
   de otro agente. Si alguien más está trabajando en el mismo árbol, se avisa y se espera.
2. **Para medir una línea base no se hace `git stash` en el árbol de trabajo.** Se mide en un **clon** (que es lo
   que ya se hacía con T1: un clon limpio del commit, y se comparaba byte a byte). El `stash` es para trabajo
   propio y momentáneo, no para medir.
3. **Un fallo que solo aparece en la suite completa se investiga antes de culpar al cambio**: primero se corre
   ese test en aislamiento, después se mira si hay **otra corrida** en el árbol. Un test que «pasa solo» y
   «falla en la suite» es, casi siempre, un problema de aislamiento (ya había una trampa con eso: la 97).

**Cómo se salió de esta.** Se **detuvo** el worker, se comprobó que el `stash` seguía **intacto** (el `stash list`
lo dijo), se restauró con `git stash pop`, se comprobó que el árbol tenía **exactamente** los diez archivos
modificados esperados, y se corrió la suite **en solitario**: **2 684 tests, 2 682 pass, 0 fail, 2 skipped**,
`exit 0`. La cifra que se publica es la de la corrida limpia; las otras dos no se cuentan, y no se corrigen en silencio.

**El segundo defecto, que es de fondo.** La tabla de conservación lleva los campos `validado_por` y
`validado_at`, y el código exigía que los dos tuvieran contenido. La pregunta era: **¿qué pasa si alguien
«llena» `validado_por` con un texto de cortesía?** Con la compuerta cerrada, da igual; pero si mañana alguien
abre la compuerta y solo pone la fecha, el código habría visto un campo «lleno» y **habría aplicado plazos que
nadie validó**. La solución: el marcador de pendiente («PENDIENTE: lo llena el abogado externo…») **se rechaza
por nombre** en `_tablaActivada()`, y hay una prueba que lo fija («un marcador de pendiente no es una
validación escrita»). **Un campo que dice «falta esto» sigue siendo un vacío: el código tiene que distinguir
«lleno» de «lleno de verdad»**, y esa distinción tiene que estar en el código, no en la buena intención de
quien lee el archivo.

**Y el tercero, de edición.** La fila de Google del §4 del Anexo de Nube traía **nueve `<td>` para ocho
columnas**: una novena celda que abría una columna que el encabezado no declara. No es un detalle de maquetación:
una fila que dice más cosas de las que la tabla puede mostrar es **una afirmación que no se puede auditar**. La
fila nueva lleva **exactamente ocho**, y el test del generador lo comprueba contando celdas, no leyendo el
texto.

**Las tres cosas que no se hacen.**
- **No se mide una línea base con `git stash` en el árbol de trabajo:** se mide en un clon.
- **No se cuentan las cifras de una corrida contaminada:** se repite la corrida sola y se publica esa.
- **No se reescribe un texto suscrito:** la v1.4 son copias nuevas, y las afirmaciones del manifiesto que la
  v1.4 corrige (la entidad de Google, la fecha de efectividad del CDPA) se corrigen **cuando el texto esté
  firmado**, con su huella real, no antes: un manifiesto que declara un texto que nadie ha suscrito es un gate
  mintiendo en verde.

## 2026-11-13 (tarde) — el verificador que comparaba la frase de conciliación por su primera línea, y el criterio de cierre que era solo una frase en prosa

**El defecto, y cómo se hizo visible.** `scripts/contar-estados-meta-apertura.js` reescribe la **frase de
conciliación** del mapa (la que va después de la tabla resumen) y compara lo que encuentra con lo que va a
escribir. La comparación era **por la primera línea del bloque**: si la primera línea coincidía, se reescribía
el bloque entero. Cuando la frase pasó a ocupar **dos líneas** —para nombrar las 21 solicitudes y aclarar que
*cerrado no es acto cumplido*—, la reescritura **perdió la línea en blanco** que separaba la frase del `---`
de abajo. El documento quedó con la frase pegada al separador, y **el script no se quejaba**: comparaba una
línea con una línea, y las dos coincidían.

**La regla que sale de ahí.**
1. **Un bloque se compara completo.** Si lo que se reescribe ocupa más de una línea, el comparador compara el
   bloque entero y el reescritor escribe el bloque entero: uno por líneas y el otro por bloques se contradicen.
2. **Un verificador que reescribe tiene que ser idempotente**: correrlo dos veces sobre el mismo archivo tiene
   que dejar el mismo archivo. La prueba del script comprueba eso, y el **mutante** (una copia con la línea en
   blanco quitada) tiene que salir en rojo.
3. **Un reescritor se prueba sobre una copia, y el diff se mira a ojo**: un `git diff` que muestra una línea en
   blanco desaparecida es el defecto entero.

**El otro asunto, que es de fondo y no de código.** El mapa decía, en prosa, que «un bloque cierra cuando lo
que su texto dice que falta está hecho y medido». Eso era una regla escrita **en el documento**, no en el
código: el script solo contaba palabras. Y la regla, además, era discutible, porque los 21 pendientes
eran casi todos **actos de terceros**: una firma, una credencial, una ventana de mantenimiento, una
respuesta. Cerrarlos por decreto habría sido un **verde falso** —el defecto exacto que el mapa existe para
evitar—; dejarlos abiertos para siempre, con el pedido ya escrito y con destinatario y fecha, era un
**conteo que no cuenta nada**.

El owner resolvió la discusión con dos decisiones: **«cierra al emitirse la solicitud»** (el bloque cierra
cuando el pedido sale) y **«emitida hoy, pendiente tu envío»** (la solicitud queda registrada como emitida,
con fecha, huella y destinatario; el envío lo hace él). Con eso, la **fuente de la verdad del conteo cambia**:
ya no es solo el estado de cada bloque, sino la **tabla de solicitudes** (`tabla-de-solicitudes-2026-11-13.md`),
con su estado, su fecha y su destinatario. El script la lee, y ahora **falla en los dos sentidos**: un bloque
que invoque una solicitud que no existe, y una solicitud que ningún bloque invoque.

**Las tres cosas que no se hacen.**
- **No se cambia un criterio de conteo sin cambiar la fuente de la verdad.** Cambiar el número y dejar la regla
  como estaba es cómo un «30 de 30 cerrados» se lee como «se hizo todo lo que faltaba».
- **No se declara cerrado un bloque que espera a un tercero.** La respuesta se sigue en la tabla, con su estado
  y su fecha; el bloque dice qué pedido salió, a quién y con qué fecha.
- **No se reescribe el registro de lo que se midió.** Los documentos que publicaban el conteo viejo llevan una
  **nota de la fecha** que dice cuál era su cifra y cuál es la vigente: el registro de una ronda no se corrige,
  se anota.

**Medido.** La frase de conciliación del mapa ahora nombra las **21 solicitudes (21 EMITIDA, 0 respondidas)** y
aclara que *cerrado no es acto cumplido*; el mapa queda en **30 bloques · 30 cerrados · 0 pendientes**, con la
leyenda que dice que el mapa **no afirma que el servicio pueda abrirse a empresas reales**; el test del script
tiene **11 pruebas** (cuatro nuevas: los 21 estados `EMITIDA`, el enlace de los 21 bloques, la solicitud
inexistente y la solicitud huérfana); y la suite completa dio **2 688 tests, 2 686 pass, 0 fail, 2 skipped**
(180 archivos, `exit 0`, corrida en solitario).

## 2026-11-13 (tarde, segunda parte) — la cita que estaba mal en la fuente, y el escrito que enviaba huellas viejas

**El defecto, y cómo se hizo visible.** El owner pegó la revisión de la **asesoría jurídica** sobre las cuatro
solicitudes al abogado. Traía **una corrección obligatoria**: S-01 decía que la operación del canal de correo
es una «transmisión internacional a un Encargado (**art. 2 num. 5 del Decreto 1377 de 2013**)». Esas
definiciones **no están en el art. 2**: el art. 2 es «Tratamiento de datos en el ámbito personal o doméstico»,
y las definiciones están en el **art. 3** (num. 4 Transferencia, num. 5 Transmisión). Verificado en la
compilación oficial de la Cancillería (Normograma) y en el PDF de la CVC.

El defecto era de fondo, no de forma: **la fuente legal estaba mal citada** y esa fuente alimenta, por
literales, **los dos textos que K+AIR va a firmar**. El arreglo correcto no era parcheando el texto final:
es corregir **la fuente** (`dictamen-legal-l1-2026-11-12.md` y `pedido-6-backblaze-v1-4-2026-11-12.md`),
registrar la corrección como **0.13** en el §0 del dictamen, y **regenerar** los dos candidatos con el
generador, que lee el literal del dictamen en runtime. Los textos **ya suscritos** (la v1.3 y el Encargo
2026-11-11) **no se tocan**: no tienen esta cita —usan la forma compilada `art. 2.2.2.25.1.3`, que es
correcta— y un texto suscrito se sustituye, no se corrige.

**El segundo defecto, que estaba en el mismo documento.** Al corregir la fuente, el dictamen L1 y el pedido 6
**cambiaron de bytes y de huella**, y el escrito al abogado **seguía declarando las viejas** (89 527 B /
`901b2ed9…` y `d5a44080…`). El abogado recibía dos números que ya no correspondían a los archivos del
repositorio. Un documento que se envía **con las huellas de sus insumos** es un documento que hay que
**remedir** cada vez que un insumo cambia; y el verificador tiene que **comparar la huella declarada con la
real del archivo**, o la tabla de insumos es una tabla de deseos.

**La regla que sale de ahí.**
1. **Una revisión que no es la respuesta cambia lo que se envía, no lo que está cerrado.** La revisión de la
   asesoría lo dice en su propio encabezado: «No sustituye la decisión del abogado matriculado ni del
   representante legal». S-01 a S-04 **siguen `EMITIDA` y 0 `RESPONDIDA`**; lo que cambió fue **el pedido**.
2. **Lo no verificado se marca como no verificado, en el documento que se envía.** El contenido de la
   **Circular Externa 002 de 2025** no se pudo leer: su aplicación al canal de correo y a la transferencia del
   software es **nuestra determinación**, y ahora S-01 lo dice y **pide la confirmación expresa**. Del mismo
   modo, la condición de **región United States** del bucket quedó marcada como **decisión conservadora de
   K+AIR** —no como exigencia legal verificada— con **la pregunta expresa** de si es una cosa o la otra.
3. **Una pregunta que decide una redacción se pregunta de forma expresa.** Si la respuesta cambia lo que se
   escribe en la v1.4 (obligación normativa frente a decisión propia), la pregunta **va en el escrito**, con
   su respuesta posible escrita, no implícita en un adjetivo.
4. **La huella de un insumo es la del contenido.** Se mide con `execFileSync`, nunca con un pipe de shell, y
   el documento que la cita se vuelve a medir cuando el insumo cambia.
5. **Un guard que nunca se ha visto fallar no es un guard.** El verificador de cierre de esta ronda tiene
   **cinco guards probados con mutantes**: (a) la cita errada vuelve al mapa; (b) el escrito declara la huella
   vieja de su insumo; (c) desaparece la pregunta expresa de la región US; (d) una solicitud de la tabla deja
   de estar `EMITIDA`; (e) el aviso de la Circular 002 como no verificada desaparece del escrito. Los cinco
   **salen en rojo** y el archivo queda restaurado.

## 2026-11-13 (tarde, tercera parte) — la decisión que no estaba en ningún registro, y el 0 pendientes que era cierto y estaba incompleto

**Cómo se hizo visible.** El owner preguntó «¿hay algo pendiente por decisión?». La pregunta se apoyó en el
expediente —el mapa, la tabla de solicitudes, el CONTEXT— y el expediente **no tenía la respuesta**. Buscando
decisiones abiertas aparecieron **cinco que el owner tenía pendientes desde el 31-oct-2026** y que no estaban
en ningún documento de cierre: las del §9 de `procedimiento-canal-fecha-terminacion-2026-10-31.md`, un
procedimiento con el estado «redactado, **pendiente de firma y de que el owner lo valide**».

**Lo que había.** El canal por el que la Empresa comunica al Encargado la fecha de terminación de la relación
laboral **está implementado**: `src/services/fechaTerminacion.js`, las migraciones 052 y 053 (la bitácora de solo
agregar), las rutas de administración interna y `tests/fecha-terminacion-canal.test.js`. La tabla de
correspondencia del §8.6(b) lo dice: **Implementado**. Lo que no había eran las **cinco decisiones** que
el propio procedimiento pedía: quién es el operador, si el llamante es la Empresa o K+AIR, qué evidencia se
acepta, el plazo máximo de espera y la frecuencia de la revisión periódica.

**La regla que sale de ahí.**
1. **Un requisito tiene dos caras, y son dos requisitos.** «Implementado» en la tabla de correspondencia
   describe **el código**. El §6 del Anexo de Encargo no dice «implementado»: dice «por el canal que el
   Encargado habilite». Si el papel no existe, el requisito **no está cumplido**, por mucho que el test pase y
   que el código esté bien escrito.
2. **Una decisión que no está escrita, no está tomada.** Cinco decisiones pendientes el 31-oct siguen siendo
   cinco decisiones el 13-nov. El hecho de que nadie las reclamara no las decidía: las escondía.
3. **El mapa que solo cuenta lo que ya se escriba deja los huecos fuera del conteo.** El mapa decía «30 bloques,
   31 cerrados, 0 pendientes», y el **0 pendientes era cierto y estaba incompleto**: un requisito sin registro
   no está pendiente, está **invisible**. Invisible no es cerrado, y un 0 que no cubre el universo es un verde
   falso con otro nombre.
4. **El conteo se mueve con el registro, y el registro es lo que se mueve.** La corrección no fue cambiar el
   número: fue **escribir el hueco** (S-22 y el bloque M.31), y el script regeneró el número desde el conteo
   real. Al revés —cambiar el número para que cuadre— es escribir la cifra a mano.

**Medido.** El mapa quedó en **31 bloques · 31 cerrados · 0 pendientes**, con **22 solicitudes (22 `EMITIDA`,
0 respondidas)**; el script del conteo (`contar-estados-meta-apertura.js`) declara los IDs que exige y su test
pasó a **22 filas**; la regeneración con `--escribir` es **idempotente** (la segunda corrida no cambió nada); las
cifras de las rondas 16 y 17 **no se reescribieron** (son registros con su fecha) y los documentos que publican
la cifra como vigente sí se actualizaron; suite completa **2 689 tests, 2 687 pass, 0 fail, 2 skipped**;
barrido de los archivos de la ronda **0 problemas**.

**Medido.** La corrección quedó en la fuente (con la fila **0.13** trazada) y llegó a los dos candidatos por
regeneración: **103 390 B / `fae2b26b…d8b416`** y **97 962 B / `7576b1a1…d9f3c`**, huellas que **no cambiaron**
porque el ajuste de «doce» a «trece correcciones» no entra en los literales que el generador lee. El barrido de
la cita errónea en todo el repositorio da **9 coincidencias, y las 9 son intencionales**: cuatro en la fila
0.13 que la traza, dos en el registro de la asesoría, tres en el guard del test. Fuera de esos tres contextos:
**cero**. El test de los candidatos tiene **9/9 verde**, con un guard nuevo que **falla si la cita errada
reaparece** en cualquiera de los dos textos firmables. Las huellas del dictamen L1 (90 936 B /
`f2e93023…`) y del pedido 6 (38 185 B / `464914b5…`) se actualizaron en el escrito enviable, y el
**manifiesto de sumas del paquete** se regeneró: **14 de 14**. La suite completa dio **2 689 tests,
2 687 pass, 0 fail, 2 skipped** (180 archivos de prueba, `exit 0`, 325 s, corrida en solitario): **+1**
sobre la ronda 16, que es la prueba del guard nuevo de la cita.

## 2026-11-13 (tarde, cuarta parte) — las cinco decisiones del canal escritas, y por qué el código no cambió

**El defecto que se cerró.** El canal por el que la Empresa comunica la fecha de terminación de la relación laboral
estaba **implementado y probado** (`src/services/fechaTerminacion.js`, migraciones 052 y 053,
`tests/fecha-terminacion-canal.test.js`) y su procedimiento estaba redactado, pero el procedimiento **no tenía las
cinco decisiones del owner** y su §9 lo decía: «pendiente de firma y de que el owner lo valide». El requisito del §6
del Anexo de Encargo —«por el canal que el Encargado habilite»— no estaba cumplido: había código y no había
papel. Eso quedó registrado como **S-22** (ronda 18) y como el bloque **M.31** del mapa, con las cinco decisiones
enumeradas una por una.

**Lo que cambió en el código. Prácticamente nada, y a propósito.** Las cinco decisiones son de procedimiento: el
código ya exigía `evidencia` y `canal` como campos obligatorios, y la regla que se escribió —«sí la evidencia no
cumple los cuatro datos mínimos, el operador no registra la comunicación y la fila sigue retenida»— es exactamente
el comportamiento que el texto ya determinaba. Lo que sí cambió en el código fue **el guard**:
`tests/scripts/contar-estados-meta-apertura.test.js` pasó de **11 a 12 pruebas**, y la nueva comprueba que **las cinco
decisiones están escritas** en el procedimiento (cinco marcas de decisión con fecha), que el **Anexo A** existe con sus
cuatro datos mínimos, que el procedimiento **ya no dice que una decisión operativa sigue pendiente**, y que la **S-22
está `CERRADA`**. Sin ese guard, volver a borrar una decisión del procedimiento no rompía nada: el expediente
volvería a decir «31 cerrados / 0 pendientes» con el hueco invisible, que es la misma trampa de la ronda 18 al revés.

**El estado se cuenta por su palabra clave, no por su posición.** La tabla pasó de **22 `EMITIDA`** a **21 `EMITIDA` y 1 `CERRADA`**:
S-22 se cerró porque la respuesta **se aplicó y se verificó**, que es lo que dice el ciclo `PREPARADA → EMITIDA →
RESPONDIDA → CERRADA` de la propia tabla. La frase de conciliación la regenera `contar-estados-meta-apertura.js` (es
idempotente) y ahora dice «21 EMITIDA, 1 CERRADA». **El bloque M.31 no cambió de estado**: un bloque cerrado por solicitud
significa «el pedido está emitido y medido», y que la respuesta llegara y se aplicara **no** lo convierte en un bloque
«cumplido»; lo que cambia es el «qué falta» del bloque, que ahora nombra al abogado y la primera operación real.

**Medido.** Suite completa **2 690 tests, 2 688 pass, 0 fail, 2 skipped** (180 archivos de prueba, `exit 0`, 338 s,
corrida en solitario): **+1** sobre la ronda 18, que es el guard nuevo. Test del script del conteo **12/12**. Mapa **31 bloques
· 31 cerrados · 0 pendientes**, **22 solicitudes (21 `EMITIDA`, 1 `CERRADA`)**. Barrido de los archivos de la ronda
**0 problemas**. Verificación de cierre: **sin inconsistencias**.

## 2026-11-13 (tarde, quinta parte) — un documento que dice «me falta X» genera un pendiente, y un guard que busca la cifra en todo el archivo se satisface con la entrada vieja

**El pendiente que nació de un estado, no de una tarea.** El owner volvió a escribir las cinco decisiones del canal de
`fecha_terminacion` y pidió aplicarlas. Al cotejar su texto con el procedimiento, **el contenido era el mismo** que ya
estaba escrito desde la ronda anterior: la **S-22 no se reabre** (sus criterios ya estaban cumplidos y verificados).
Lo que sí cambió fue el **encabezado** del procedimiento, que quedó con el estado «**pendiente de firma del owner** y de
la validación del abogado». Ese estado es un pendiente **con dueño**, así que se registró como la **S-24**: una fila
más, con destinatario, qué se pide, cómo se verifica y fecha. Sin esa fila, la firma que faltaba era un hueco invisible
—la misma trampa de la ronda 18 al revés— y el conteo no la cubría.

**El defecto que nadie vio: la línea viva del CONTEXT publicaba la cifra de la ronda anterior.** El CONTEXT describe la
META en su línea viva (la que se lee antes de tocar nada) y publicaba allí **22 solicitudes** con **21 `EMITIDA` y
1 `CERRADA`**, mientras la tabla ya iba en **23: 22 `EMITIDA` y 1 `CERRADA`**. El check de la ronda 20 no lo vio: buscaba
`/22\s+EMITIDA…1\s+CERRADA/` en **todo** el CONTEXT, y lo satisfacía la **entrada histórica** de la ronda 20 (que sí
decía 22 `EMITIDA` y 1 `CERRADA`). Un guard que busca en todo el documento se cumple con la coincidencia más antigua:
el registro con fecha convive con la línea viva y la tapa. La deriva llevaba una ronda entera publicada.

**El guard nuevo.** `tests/scripts/contar-estados-meta-apertura.test.js` pasó de 13 a **15 pruebas**. Las dos nuevas: una
exige que la **S-24 exista, sea `EMITIDA` y sea del bloque M.31**, y que el procedimiento declare «pendiente de firma del
owner»; la otra **deriva la cifra de la tabla** (la fuente de la verdad) y comprueba que la **línea viva** del CONTEXT la
publique, y que ya no diga la cifra de la ronda anterior. El mutante que devuelve la línea viva a la cifra vieja pone el
test **en rojo** —un guard que no se ha visto fallar no es un guard—.

**Nota de continuidad.** Esta entrada es la quinta. La **cuarta** (arriba) es la de la ronda 19 —las cinco decisiones
escritas y la S-22 cerrada—; la ronda 20 (la **S-23** y el guard de la huella real) **no llegó a la BITACORA**: quedó
registrada en el `Historial.md` y el `CONTEXT.md`, pero no aquí.

**Medido.** Suite completa **2 693 tests, 2 691 pass, 0 fail, 2 skipped** (180 archivos de prueba, `exit 0`, 318 s,
corrida en solitario): **+2** sobre la corrida anterior, que son las dos pruebas nuevas. Test del script del conteo
**15/15**. Mapa **31 bloques · 31 cerrados · 0 pendientes**, **24 solicitudes (23 `EMITIDA`, 1 `CERRADA`)**. Paquete al
abogado: **14 de 14** sumas coinciden. Barrido de los archivos de la ronda: **0 problemas**. Verificación de cierre:
**sin inconsistencias**.

## 2026-11-13 (tarde, octava parte) — el escrito que no era formal, la región que no era una exigencia legal, y el párrafo que salía roto

**El abogado respondió, y su respuesta no cerraba nada.** El owner entregó el escrito de un abogado matriculado
(13-nov-2026, 8 451 B, SHA-256 `cf300b15…52c0e`) en respuesta a las cinco solicitudes al abogado (S-01, S-02,
S-03, S-04 y S-23). Verificó la **base normativa** en fuente oficial y confirmó el núcleo de L1: el doble papel
de Google, la transmisión y no la transferencia, y que el art. 26 de la Ley 1581 no se activa. Pero **el escrito
no es formal** —sin nombre, fecha de suscripción ni huella— y el propio abogado escribió tres veces que no
cierra: «la fila NO cierra… yo no sustituyo el candado», «no puedo sustituir la redacción» y «lo que no puedo
verificar es un hecho, no una norma». **La S-02 pasó de `EMITIDA` a `RESPONDIDA`** y las cuatro filas ya
cerradas por resolución se anotaron como **ratificación, sin reabrir**: 24 solicitudes, **18 `EMITIDA`, 1
`RESPONDIDA`, 5 `CERRADA`**.

**El texto que se iba a firmar afirmaba lo que nadie había verificado.** El escrito dejó claro que el
**numeral 3.2 del Título V de la Circular Única y la lista de países con nivel adecuado no fueron verificados**,
y que **la condición de región United States no es una exigencia legal**: los arts. 24 num. 2 y 25 del
Decreto 1377 no condicionan el país del encargado. La v1.4 candidata afirmaba lo contrario en ocho lugares
—«Estados Unidos es país con nivel adecuado de protección» y «la región del bucket es condición de esta
declaración»—, es decir, le atribuía al cliente un riesgo que no era legal. La redacción final (con la
autorización del owner) cita el Título V **como marco sectorial de referencia, no como fundamento**, declara la
región US como **decisión conservadora de K+AIR**, dice que **la transferencia del software a la Empresa sí
cae en el supuesto (ii)** de la Circular 002 (el canal de correo sigue fuera), deja los hechos contractuales
del CDPA **pendientes de confirmación contra el contrato** y deja el plazo de 48 h como **compromiso propio del
Encargado**, no del CDPA.

**El defecto que nadie vio: un párrafo roto con un fragmento duplicado.** La determinación B.2 sustituía las
líneas **488-496** del texto base cuando el párrafo entero llegaba hasta la **507**: el texto nuevo terminaba
en «… que no están en el CDPA.» y el texto base continuaba con «<strong>Lo que el CDPA sí establece</strong>…».
El §4 del candidato salía con un párrafo roto y el fragmento duplicado. **El generador no lo detects**: su
guard comprueba que el ancla case una vez, y el ancla sí casaba una vez. La costura se mira: un verificador
compara el texto final con el base y busca fragmentos repetidos en la unión. Y el §8 afirmaba el derecho de
auditoría del §7.5.2(a) **sin la condición de la Ley Europea**, que es justo lo que el abogado verificó que
**no** se activa.

**El guard nuevo.** `tests/scripts/contar-estados-meta-apertura.test.js` pasó de 15 a **17 pruebas**. Las dos
nuevas: una exige que el **escrito del abogado esté archivado** con la huella del original y que declare el
punto exacto donde está truncado; la otra vigila el **texto de la v1.4** —que el Título V sea marco sectorial
y no fundamento, que la región sea decisión conservadora, que el supuesto (ii) esté declarado, que los hechos
contractuales estén pendientes, que el fragmento huérfano **no** esté duplicado y que los candidatos sigan en
**ASCII puro**.

**Medido.** Test del script del conteo **17/17**. Mapa **31 bloques · 31 cerrados · 0 pendientes**, con la tabla
resumen y la frase de conciliación **regeneradas por el script**. Candidatos: `anexo-nube-v1.4.html` **111 462
B / `ba664e6f…e3b47`** y `anexo-encargo-2026-11-12.html` **100 153 B / `d4df187a…4e2967`**; texto vigente y
manifiesto **intactos** (`fdd10551…`, `6308b1f7…`, `d9b59699…`). Barrido de caracteres prohibidos en los 12
archivos de la ronda: **0**.

## 2026-11-13 (tarde, octava parte, bis) — el guard que compara byte a byte encontró que el texto que se iba a firmar no era el texto que estaba escrito

**El fallo.** La suite completa de `firma-service` **no salió en verde**: **2 de 2 695** pruebas fallaron, y las
dos eran **de esta misma ronda**, en `tests/scripts/generar-candidatos-v1.4.test.js`.

**Qué era.** La determinación **B.8.5** sustituye el párrafo entero «Lo que queda pendiente» del Anexo de
Encargo (rango `L1-B85`, líneas 524-537). Su literal copiaba del texto base la línea que nombra la
suscripción —«…esta versión **2026-11-11** del Anexo de Encargo…»—, porque en el texto base esa era la
versión; en el candidato la versión que se suscribe es la **2026-11-12**, y el motor lo resolvía con un
fragmento aparte (`B6.4-535`). Al insertar el literal, **el fragmento cayó dentro del rango** y pasó a
reescribirlo: el **candidato** decía `2026-11-12` y el **dictamen** decía `2026-11-11`. El texto que se iba
a firmar no era el texto que estaba escrito, y **el generador no se quejó** (el ancla casaba exactamente
una vez). La segunda falla era más tonta y también real: el motor llevaba un `§` (2 bytes) en una nota, y
su propia cabecera afirma que el archivo es ASCII puro.

**Lo que se hizo (en la fuente, no en la salida).** El literal **B.8.5** lleva ahora `2026-11-12`, que es la
versión que este Anexo de Encargo suscribe; el fragmento `B6.4-535` **se eliminó** del motor; la fila 535
de **B.6.4** del dictamen quedó anotada como **ya resuelta por el literal**; y el `§` de la nota se
escribió en ASCII. **Los candidatos no cambiaron de bytes** —`ba664e6f…e3b47` y `d4df187a…4e2967`—: lo que
cambió fue **de dónde salía** el texto, que es justo lo que el guard mide.

**Guard nuevo.** «ningún fragmento del motor reescribe el literal de una determinación»: compara cada ancla
de cada fragmento contra todos los literales del dictamen y del pedido. **El mutante es el defecto
completo** —el dictamen con la fecha vieja **más** el fragmento—: con él mueren el guard de identidad byte a
byte y el guard estructural. Un mutante a medias (solo el fragmento) falla por otra razón —el generador se
niega a escribir— y no prueba nada.

**Lo que también se anotó.** El escrito al abogado (`solicitudes-al-abogado-2026-11-13.md`) y la revisión
de asesoría declaraban huellas de insumos que ya no correspondían a los archivos del repositorio (el
dictamen pasó de 90 936 B a **114 882 B**): los dos se **anotaron** con las huellas vigentes, sin reescribir
el registro con fecha.

**Medido.** **Medido.** Suite completa de `firma-service` (180 archivos): **2 696 tests, 2 694 pass, 0 fail, 2 skipped** (183 s).
Test del generador **10/10** (con el guard nuevo) y test del script del conteo **17/17**. Mapa **31 bloques · 31 cerrados · 0
pendientes**. Candidatos: `anexo-nube-v1.4.html` **111 462 B / `ba664e6f…e3b47`** y `anexo-encargo-2026-11-12.html` **100 153 B /
`d4df187a…4e2967`** — **sin cambios de bytes**: lo que cambió fue de dónde salía el texto. Texto vigente y manifiesto
**intactos** (`fdd10551…`, `6308b1f7…`, `d9b59699…`). El motor `determinaciones-v1.4.js` **sí cambió** (22 902 B /
, el generador `generar-candidatos-v1.4.js` **también** (sus diez `§` pasaron a `Seccion`: su cabecera afirma que es ASCII puro y el guard ahora lo comprueba — **14 549 B / `323d6d87…`**), y el dictamen L1 quedó en **114 882 B / `d77e6d8b…`**.

## 2026-11-13 (tarde, novena parte) — la compuerta que pedía un escrito que ya no es requisito, y el §8 que seguía diciendo que sí

**El hallazgo que abrió la ronda.** Antes de tocar la regla se leyó el **Acuerdo vigente**: la **v1.6**,
publicada y activa desde el 11-nov-2026. Su **numeral 8.6(a)** dice que la tabla supletoria de conservación
la administra K+AIR, que es configurable, que **cada regla ha de tener fundamento y punto de inicio**, que
se publica en el Anexo de Encargo y que un cambio en ella no altera los plazos ya calculados. La tabla
cumple los cuatro: las ocho categorías declaran su fundamento y su punto de inicio, y la tabla se publica
en el Anexo de Encargo. Y el numeral **no exige** una validación escrita de un tercero.

**Lo que el código exigía y por qué estaba mal.** Desde el 12-nov-2026, `_tablaActivada()` exigía
`activada: true` **y** `validado_por` **y** `validado_at` reales, y rechazaba el marcador `PENDIENTE`. El
motivo era bueno (un interruptor sin rastro no es auditable) pero la condición elegida era de K+AIR, no
de la norma: el Acuerdo no pedía ninguna validación. Y el campo nunca exigía **un abogado**: exigía un
texto no vacío. Cambiar la regla **no es cambiar el nombre de nadie**.

**La regla nueva.** `aplicacion.activada` en `true` **más** `activado_at` con fecha. La fecha es lo que
sustituye al escrito: es el rastro auditable del acto del owner. Sin ella, `activada` volvería a ser el
interruptor sin cuándo que el 12-nov se tapó. El rechazo del marcador se conserva (un `PENDIENTE` es la
ausencia del acto escrita), y el *hold* `tabla_supletoria_pendiente_validacion` conserva su nombre porque
es un identificador de las filas ya escritas en la base, no una frase: lo que espera es la **activación**.

**Por qué el texto que se firma también tenía que cambiar.** El §8 del Anexo de Encargo **firmado** el
11-jun-2026 dice que la tabla «existe una vez validada y activada» y que sus plazos «están sujetos a la
validación jurídica pendiente». Un texto suscrito no se corrige: **se sustituye**. El v1.4 es un texto
nuevo, así que el generador de candidatos recibió una **fase 3** —cuatro anclas literales, solo en el
Anexo de Encargo— que deja el §8 diciendo la regla vigente, y que hace que el §8 publique la **fecha real
de su fuente**. El Anexo de Nube no se tocó, y su huella no se movió.

**Los guards, en las dos direcciones.** La prueba que fija la regla nueva es «la compuerta **no** exige la
validación escrita de un tercero»: si alguien volviera a meter `validado_por` como condición, falla. Y
falla la que exige la fecha. Los **dos mutantes se aplicaron y se verificaron**: reintroducir la
validación **mata doce pruebas** (entre ellas la de la regla nueva) y quitar la fecha **mata** la que la
fija. Un guard que solo mira un lado no sabe qué regla está vigente.

**Lo que se dejó intacto a propósito.** La compuerta **sigue cerrada** (`activada: false`,
`activado_at: null`): abrirla es un acto del owner, con su fila (S-25) y su fecha. El texto firmado no se
tocó. El manifiesto no se tocó. Y la ratificación externa de L1, L2, L4, L5 y de las condiciones C1 a C4
sigue pendiente **en el mundo**: la regla del código cambió, no el mundo.

## 🐗 El gate que mandaba a registrar una versión que ya estaba vigente (📦1078, 2026-11-14)

### La medición que se hizo contra una copia de la base sin el WAL

**El síntoma.** El gate de readiness medido en el servidor dio cinco bloqueantes, y uno de ellos decía
«la versión activa es v1.5, pero el manifiesto declara v1.6». De ese texto salió una tarea: registrar la
v1.6 como versión vigente en `gh_firma_acuerdo_versiones` y registrar su aprobación operativa. **Las dos
cosas ya estaban hechas desde el 11-nov-2026**: la v1.6 era la versión activa (`id 5`, `activa = 1`, desde
`2026-11-11T19:51:42.036Z`) y su autorización operativa estaba en `gh_firma_aprobaciones_publicacion`
(`id 4`, `tipo = OPERATIVA`, 2026-11-11, `aprobado_por` el owner de K+AIR, con la huella `08e1eb8b…` que es
la que declara el manifiesto). La tarea no era un recordatorio: era **trabajo que ya no había que hacer**, y
de trabajo inventado salen actos administrativos reales.

**Por qué se rompió.** La medición no pudo correr contra la base viva (es de `kairfirma` y el `.env` es
`600 root`), así que corrió contra una **copia**: la del script, hecha con `cp` del **archivo principal**.
Con el servicio corriendo en **WAL**, el archivo principal no contiene lo último que se escribió: contiene
el estado del **último checkpoint** (en el servidor, el de las 12:13 del 11-nov). En ese mundo la v1.5
seguía vigente, la Empresa no había suscrito nada y la v1.6 no estaba registrada. O sea: **la copia era de
otro día**, y el gate —que es una fotografía— fotografió ese otro día con la misma fidelidad con que
fotografía el de hoy. Lo peor: el número parecía legítimo (42 items, 5 bloqueantes, un detalle que se lee
como verdad) y el detalle era **consistente con la copia**: un bloqueante inventado por una copia vieja no
se delata, porque en esa copia es verdad.

**Por qué no se vio antes.** La **§5.37** (6-nov-2026) ya lo decía, con su propio caso real: «la copia se
hace con `sqlite3 .backup`, no copiando el archivo». La regla existía, estaba escrita y se violó. **Una
regla escrita no es una regla cumplida**, y una medición que no nombra el insumo no es auditable: el
informe decía «el gate» y no «el gate contra esta copia, tomada el 14-nov a las 17:49».

**La prueba: un experimento controlado, no una interpretación.** Con la misma copia **sin WAL**, el gate
reproduce **exactamente** los números de la medición anterior: `Items: 42 · OK: 35 · Pendientes: 4 ·
Avisos: 2`, `Bloqueantes: 37 · Pendientes: 5`, con el item `publicado` pendiente y su detalle «la versión
activa es v1.5». Con una copia **consistente** (`sqlite3 .backup`, que sí incluye el WAL), el mundo real:
la v1.6 en vigor **es** la que declara el manifiesto y el item queda en verde. La contradicción entre las
dos mediciones dejó de ser una contradicción: eran **dos mundos**.

**Lo que queda del caso, medido contra la misma base y con la variable del servicio vivo
(`FIRMA_EXIGIR_ANEXO_NUBE=true`):**

| manifiesto | gate | listo | items | OK | pendientes | bloqueantes pendientes |
|---|---|---|---|---|---|---|
| el viejo (el desplegado) | `publicacion` | sí | 42 | 37 | 3 | 0 |
| el viejo (el desplegado) | `primera_firma` | **no** | 42 | 37 | 3 | **4** (`firmado_nube`, `contrafirma_nube`, `estado_encargo`, `empresas_base`) |
| el nuevo (con la firma) | `publicacion` | sí | 42 | 41 | 0 | 0 |
| el nuevo (con la firma) | `primera_firma` | **sí** | 42 | 41 | 0 | **0** |

Los cuatro bloqueantes del manifiesto viejo son, uno por uno, los que el manifiesto nuevo resuelve.

**Las reglas.**

1. **Un bloqueante medido contra una copia no se ejecuta: primero se reproduce.** Si el número no se
   reproduce contra la base viva (o contra una copia consistente), el bloqueante no existe — y la tarea que
   genera tampoco.
2. **La copia de la base se hace con `sqlite3 .backup`**, no copiando el archivo (§5.37). Con el servicio
   corriendo, el archivo principal puede no incluir el WAL: es un mundo viejo, con su propia historia.
3. **Reproducir el número viejo es la prueba del diagnóstico.** Cuando dos mediciones se contradicen, la
   que se reproduce con la copia sospechosa es la que explica a la otra.
4. **Toda afirmación «en producción pasa X» dice contra qué base y con qué copia se midió.** Sin eso, una
   medición de laboratorio se cuenta como un hecho del servidor, y el Historial y las trampas heredan el
   error.
5. **Un item que dice «no hay nada que hacer» tampoco prueba que no haya nada que hacer.** El gate mide
   contra la base que le das: un «no hay nada que publicar» puede ser el texto equivocado de un item
   pendiente, y un «todo en verde» puede ser un mundo al que todavía no le falta ningún acto.

**Lo que se corrigió en el registro.** La **trampa 183** (el `_accionSi` con tres argumentos, que devolvía
el texto del caso contrario) decía «en producción» algo que solo ocurrió en esa copia sin WAL: el defecto
era **latente** — el item `publicado` estaba en verde, porque la v1.6 ya estaba en vigor, así que la acción
equivocada nunca se imprimió. Se corrigió **antes de commitearla**, porque un registro que afirma un hecho
falso del servidor es peor que un registro que falta.

**Medido.** Suite completa de `firma-service`: **2 709 tests · 2 707 pass · 0 fail · 2 skipped** (Node 22,
en solitario). Manifiesto regenerado desde la base viva: `115a94e7…58d72`. Sello del despliegue vivo:
`2a48678f4656` (255 archivos).

## 🐗 El sitio que servía tres documentos atrás del repo (📦1080, 2026-11-16)

### El `index.html` que nadie miraba porque "el repo ya estaba al día"

**El encargo.** El owner pidió actualizar `sitio/index.html` para que apuntara al Anexo de Nube v1.4 y usara la
cuenta de correo vigente. La tarea parecía de tres líneas. Era de cinco documentos y una rama.

**El hallazgo.** Al medir de dónde salía la cuenta "vigente" (el manifiesto `canales.transaccional` y el Anexo de
Nube v1.4: la **cuenta empresarial `kair@gesstiar.com`**, con el CDPA aceptado el 10-nov-2026) y al medir
también **dónde se publica el sitio**, salieron dos cosas:

1. **Cuatro documentos públicos afirmaban el mundo viejo.** El `index.html` decía «cuenta gratuita de Gmail
   (cuenta de consumidor)» y apuntaba al Anexo de Nube **v1.1**. La Política de la firma decía «**No se utiliza
   Google Workspace**», «Google no ofrece un DPA empresarial… **no actúa como encargado**» y que el envío es una
   «**transferencia internacional del artículo 26**… pendiente de revisión jurídica». `privacidad.html`,
   `terminos.html` y `autorizacion-trabajadores.html` repetían lo mismo. Los instrumentos **ya firmados** (el
   Anexo de Nube v1.4 y el Anexo de Encargo 2026-11-12) decían lo contrario: la cuenta empresarial con CDPA,
   Google como subencargado y una **transmisión internacional a un Encargado** (artículo 3, numeral 5, del Decreto
   1377 de 2013), por lo que el artículo 26 de la Ley 1581 de 2012 **no se activa**. Y la **trampa 143** ya decía
   lo que pasa si se toca solo el enlace: «cambiar el enlace sin cambiar el texto deja el sitio PEOR».

2. **El sitio no sale de `Dev`.** kair.fyi se publica desde la rama **`gh-pages`**, y esa rama iba **más atrás que
   el repo**: publicaba el Anexo de Nube **v1.3** y el Anexo de Encargo **2026-11-11**, con el `index.html` viejo.
   Tres documentos de atraso, y **un commit en `Dev` no cambia ni un byte de lo que el mundo ve**. Peor: la rama
   tiene un `CNAME` (`kair.fyi`) que **no está en `sitio/`**: "copiar `sitio/` encima" sin él rompe el dominio.

**Por qué se rompió.** El repo se mantuvo al día (la v1.4 se publicó, se firmó y se contrafirmó) y cada
verificación daba en verde porque todas miraban **el repo y el servidor**. El sitio es un **tercer árbol**, con su
propia rama y su propio ciclo de publicación, y nadie lo midió: no estaba en el checklist. Un documento público
describe el servicio y se vuelve falso **solo**, sin que nadie lo toque (trampa 89), y esta vez el que se quedó
viejo fue **el conjunto**: cuatro documentos que nadie releyó cuando la migración del 10-nov se ejecutó.

**Lo que se hizo.** Con el **acto expreso del owner** y sobre los **hechos verificados** (P1, P2 y P5 cerrados el
10-nov-2026, con su evidencia en el manifiesto), se corrigieron los cinco documentos con el texto tomado de los
instrumentos firmados —no de una decisión de redacción—, y se regeneró la rama `gh-pages` **conservando el
`CNAME`**, con su commit, su push y su verificación por HTTP. Las cuatro copias de `legal/` quedaron byte a byte
idénticas a las de `sitio/` (trampa 81), y **los anexos ya suscritos no se tocaron**: el v1.0, el v1.1, el v1.2, el
v1.3, el Anexo de Encargo del 6-nov y el del 11-nov conservan el contenido de su época, porque son instrumentos, no
páginas vivas.

**Reglas que salieron de aquí.**

1. **El sitio público se mide como un árbol más.** Rama propia (`gh-pages`), `CNAME` propio, y su verificación es
   por HTTP contra el mundo real, no por el estado del repo.
2. **Publicar es un acto, no un efecto secundario.** Commit en la rama, push, y comprobación de lo que se sirve.
3. **Un hecho del servicio se corrige en todos los documentos que lo afirman**, y las copias de `legal/` y `sitio/`
   quedan byte a byte idénticas.
4. **Un instrumento suscrito no se reescribe** por estar viejo: se conserva, y el texto vigente va aparte.

**Medido.** Barrido de afirmaciones vencidas sobre los documentos públicos vivos: **0**. Copias `legal/`/`sitio/`:
**idénticas byte a byte** en los cuatro documentos. EOL LF sin BOM en los ocho archivos. Test de readiness que ata el
canal de PQRS a los documentos publicados: **63/63**.

### 16-nov-2026 (tarde) — El mensaje del commit de publicación de `gh-pages` salió con BOM, y un commit ya publicado se corrige con `--amend` + `--force-with-lease`

**El defecto.** El commit que publica el sitio (`gh-pages`, `cb4fadc`) salió con el **BOM (U+FEFF) al inicio del
mensaje**: el archivo del mensaje se escribió con `Set-Content -Encoding UTF8`, y en PowerShell 5.1 esa codificación
**escribe BOM**. El árbol publicado estaba **correcto** —las siete rutas de kair.fyi servían byte a byte igual al
repo—, así que el defecto **no se veía en el sitio**: estaba en el texto del mensaje, y `git log --oneline` se lo
come (el terminal traga el carácter invisible).

**Por qué importa.** Un mensaje de commit es **un archivo**, y se mide como cualquier otro del repo: sin BOM, sin CR,
con solo `📦` y `§` como no-ASCII. Un BOM ahí es un defecto real que sale publicado en la rama y rompe cualquier
verificación que compare el mensaje byte a byte. Y, ya publicado, no se puede corregir con un push normal: el
commit viejo no está en la punta y el push se rechaza sin decir por qué.

**Lo que se hizo.** Se comprobó **antes de pisar** que el commit a corregir era **propio** (mismo padre `f99a686f`,
mismo autor `K+AIR Dev`, y nadie más publica esa rama) y que el **árbol no cambiaba** (`e7e7c2ccc50fc5e34eed95f121316a7390df39b9`
antes y después): el `--amend` era una corrección del texto, no del contenido. Se escribió el mensaje con la
herramienta de archivos, se midió (217 B, sin BOM, sin CR, 0 bytes no-ASCII) y se enmendó: `a7a4097c`. El push fue
`--force-with-lease=gh-pages:cb4fadc631c5453fa55049c754ee5b16925d2b35`, **nunca `--force` a secas** (§5.31).

**Reglas que salieron de aquí.**

1. **El mensaje de un commit se escribe con la herramienta de archivos o con Node**, y se mide antes de commitear.
   `Set-Content -Encoding UTF8` **no sirve** para eso en PowerShell 5.1: deja BOM.
2. **El BOM de un mensaje es invisible en `git log`**: se lee con `git cat-file commit <hash>` y se comparan bytes.
3. **Un commit ya publicado se corrige con `--amend` + `--force-with-lease=<rama>:<hash-esperado>`**, previa
   verificación de que lo que se pisa es el commit propio y de que **el árbol no cambia**.
4. **Después del force-push se vuelve a verificar lo que se sirve**: las siete rutas de kair.fyi, por HTTP.

**Medido.** Mensaje del commit: 217 B, **sin BOM**, sin CR, 0 bytes no-ASCII. Árbol `e7e7c2cc…` idéntico antes y
después del `--amend`. Remoto: `origin/gh-pages = a7a4097ccdec983b2a5970e4931c93f87c32c52c`. Por HTTP, las siete
rutas (`index.html`, `anexo-nube-v1.4.html`, `anexo-encargo.html`, `politica-firma.html`, `privacidad.html`,
`terminos.html`, `autorizacion-trabajadores.html`) respondieron **200** y son **byte a byte idénticas** a los
archivos del repo.

### 16-nov-2026 (tarde) — EL SEGUNDO ACTO DEL ANEXO DE NUBE EXISTÍA EN EL SERVICIO PERO NO EN LA APP: AHORA TIENE CANAL, BOTONES Y PRUEBAS

**El hueco.** El **segundo acto** del Anexo de Nube —la contrafirma de K+AIR— tenía sus dos rutas en el servicio
desde el 9-nov-2026 (`POST .../anexo-nube/contrafirmar/codigo` y `POST .../anexo-nube/contrafirmar`), con su acta,
su rastro y el cotejo de faculty. En la app de escritorio **no había camino**: ni handler en `main/firma-bridge.js`,
ni método en `preload.js`, ni botón en el panel del operador. El operador lo ejecutaba **por HTTP a mano**, con el
paso a paso escrito en un documento del expediente. La primera corrida real de la v1.4 (14-nov) salió por ese carril.

**Por qué es un defecto y no una manía.** Un carril paralelo **no se mide**: nadie lo corre en la suite, nadie lo ve
en la vista, y el que faltaba era justo el segundo acto —el que hace que un instrumento bilateral quede
**EJECUTADO**. El gemelo del Anexo de Encargo sí tenía los tres botones.

**Lo que se hizo (📦1082).** Cuatro capas, en el mismo orden en que las recorre un clic:

1. **`main/firma-client.js`**: `adminPedirCodigoContrafirmaNube` y `adminContrafirmarNube`, que pegan a las rutas
   **del Nube** (`anexo-nube/contrafirmar/*`), mandan `acepta: true` y el motivo en `X-Admin-Motivo`.
2. **`main/firma-bridge.js`**: los handlers `firma:anexo:nube-contrafirma-codigo` y `firma:anexo:nube-contrafirmar`,
   registrados, con el motivo obligatorio antes de gastar un HTTP.
3. **`preload.js`**: `firmaAnexoNubeContrafirmaCodigo` y `firmaAnexoNubeContrafirmar`.
4. **`modules/gestion-humana/firma-operador/index.js`**: los dos botones en el detalle del Anexo de Nube
   ("Pedir codigo de contrafirma" y "Contrafirmar"), y el `_modo` que decide a qué instrumento va el acto.

**La invariante que más muerde.** El modal tiene que saber **de qué instrumento** es: el `_modo` lo decide. Sin eso,
el botón contrafirma el instrumento equivocado —y el service lo acepta sin quejarse, porque las dos rutas son
gemelas. Los guards de comportamiento (no de texto) comprueban que, con el modo del Nube, el acto va al método del
Nube, y con el modo del Encargo, al del Encargo.

**Lo que NO cambió, y es importante.** El Anexo de Nube **no tiene** el paso de `verificar-representante` que
tiene el Encargo: ese cotejo (el firmante de la suscripción contra el representante legal de la ficha, y la
faculty de quien contrafirma por Gesstiar) lo hace el propio service, con `FIRMANTE_NO_COINCIDE` y
`FACULTAD_NO_ACREDITADA`. Un botón de "verificar" para el Nube apuntaría a un paso que no existe, y por eso un
guard nuevo **prohíbe** que aparezca.

**El check invertido (PROMPT.md §7.3).** El test del 📦1038 **prohibía** el botón del Nube, porque en ese momento
no había canal IPC: un botón que no hace nada es peor que un botón que no existe. Ese check se **invirtió** —no se
borró— después de escribir los dos handlers: el hueco que el 📦1047 abrió (la tabla de canales de `API.md` listaba
dos canales que nunca se escribieron) se cerraba **escribiendo los canales**, no borrando la advertencia.

**Reglas que salieron de aquí.**

1. **Si el service tiene el acto y la app no lo expone, el acto se hace a mano**: es la señal de que falta el
   camino, no una forma de trabajar. Un documento con el paso a paso del `curl` es la huella de un camino que falta.
2. **Cuando el canal existe, el botón tiene que existir**; y cuando el botón aparece, el check que lo prohibía se
   invierte.
3. **Un modal que ejecuta un acto tiene que saber de qué instrumento es** (el `_modo`): sin eso, es un acto a ciegas.
4. **Los dos instrumentos se parecen pero no son el mismo**: el Encargo tiene `verificar-representante` y el Nube no,
   y `anexo-encargo/contrafirmar` no es `anexo-nube/contrafirmar`.
5. **El guard que cruza bridge, preload y vista** es el que muerde: un método en el preload sin handler en el
   bridge es un botón que no hace nada.

**Medido.** Suite de la app: **153 tests, 153 en verde, 0 con fallos** (4 sin resumen verificable, los conocidos).
Test nuevo `main/test-anexos-nube-contrafirma-1082.js`: **14/14**. Los tests de anexos que ya existían
(`test-anexos-1038.js`, `1039`, `1041`): **27/27**. Los del cliente y el bridge: **141/141**. El `?v=` del panel del
operador se bumpeó a `GH-20261116-contrafirma-nube`, porque sin eso el navegador sirve la versión vieja.

### 16-nov-2026 (noche) — LA APP INSTALADA ERA LA RELEASE DEL 28-OCT (98 COMMITS ATRÁS) Y, ADEMÁS, EL CACHE-BUST DE LA VISTA DE ANEXOS IBA A DOS VELOCES

**Lo que abrió la conversación.** El owner preguntó: en la app **instalada** (`C:\Program Files\K+AIR`) la
configuración de la firma se ve distinta de la que se ve con `npm run dev`. La pregunta era por qué.

**La causa, medida (no deducida).** La app instalada es la release **`v0.1.252`**, publicada el **28-oct-2026**: los
archivos del `.exe` y del `app.asar` son de esa fecha, y `git rev-list --count v0.1.252..Dev` da **98 commits**. El
trabajo de anexos en la app es **del 7-nov en adelante**: 📦1037 (los handlers IPC de anexos) y 📦1038 (el panel del
operador), más 📦1039/1041/1047 y el 📦1082. Escaneando el `app.asar` instalado (1,4 GB) con marcas: **0 apariciones**
de `modules/gestion-humana/firma-operador`, de `firma:anexo:contrafirmar` y de `firma:empresa:anexos`. La app
instalada **no tiene ninguna parte** del trabajo de anexos — y por eso el modal «Configurar Firma Electrónica» no
tiene el panel de anexos al final. `npm run dev` corre el **working tree** (`electron .`), que sí lo tiene.

**El segundo defecto, encontrado al medir.** El 📦1082 bumpeó el `?v=` del **script** del panel y dejó el de la
**hoja** del mismo panel y el del **iframe** (`renderer.js`, `components/config/config-viewer.html?v=…`) con los
tokens viejos. El código estaba bien y el botón del Nube existía, pero el panel del operador **no aparecía** en un
navegador con cache. El síntoma era «no hay nada», y la causa estaba en un archivo que **nadie había tocado**.

**Lo que se corrigió (📦1083).** Los tres `?v=` de la vista de anexos van al compás: `GH-20261116-contrafirma-nube`
en la hoja y el script del panel, y `20261116-contrafirma-nube` en el iframe (el del panel sin el prefijo `GH-`,
porque el test del 📦751 exige el formato `\d{8}-[\w-]+`). `renderer.js` se parcheó **por bytes**: es CRLF puro
(8069 CRLF, 0 LF) y el editor de texto no encuentra la línea.

**Reglas que salieron de aquí.**

1. **Un `?v=` nombra UN archivo**: tocar un archivo obliga a subir su `?v=` **y el de quien lo carga**.
2. **Si una vista tiene hoja y script, los dos tokens son EL MISMO** (si no, la página carga dos versiones).
3. **El token del documento y el de la vista van al compás**, y no puede retroceder.
4. **La app instalada es una release, no el repo**: para ver lo último hay que **reconstruir el instalador**, y
   como `artifactName` es `K-AIR-Setup-${version}.${ext}`, hay que **subir la versión** antes (si no, el
   instalador nuevo se llama igual al viejo y el auto-updater no lo ve).

**El riesgo que queda abierto (y NO se puede resolver sin medir).** El 📦1042 —el panel embebido al final del modal
de Configuración— **nunca se ha probado en un `.exe`**: la release publicada es anterior. Y el empaque es delicado:
`components/config/**` está en `asarUnpack` (fuera del asar) mientras el panel vive **dentro** del asar, y se carga
por ruta relativa (`../../modules/gestion-humana/firma-operador/index.js`). Que esa ruta resuelva en el asar hay que
**medirlo en el build**, no suponerlo.

**Medido.** Guard nuevo `main/test-cache-bust-anexos-1083.js`: **6/6**, con **3 mutaciones que mueren** (dejar la hoja
con el token viejo, dejar el iframe con el token viejo, y dejar el script con un token distinto del de la hoja). El
EOL de `renderer.js` sigue CRLF puro y el de `config-viewer.html` sigue LF puro, con su propio check.


**Lo que abrió la conversación.** El owner autorizó corregir los `.bat` del repo después de que se probara que
**no funcionan**: los seis estaban con LF solo y `cmd.exe` los desarma. Y de paso, que el runtime de Python se
comprobara en el build.

**Los tres defectos, medidos.** (1) **EOL**: los seis `.bat` versionados estaban con LF solo (172 LF, 0 CRLF, sin
BOM). Con LF, `cmd.exe` lee cada comando perdiendo sus primeros caracteres: `"ipt"` en vez de `"script"`,
`"ython"` en vez de `"python"`, `"N_EMBED_URL"` en vez de `"PYTHON_EMBED_URL"`. `build-and-publish.bat` tenía lo
mismo. (2) **El cálculo del `.pth`**: `prepare-python-embed.bat` buscaba
`python%PYTHON_VERSION:~0,1%%PYTHON_VERSION:~2,1%._pth`, que con 3.11.9 da `python31._pth` y no `python311._pth`.
El paso 4 fallaba con *"No se encontró el archivo .pth"*, `import site` nunca se activaba, y los dos pasos de pip
morían con *"No module named pip"*: **las dependencias nunca se instalaban**. (3) **El script mentía**: terminaba con
`✓ pip`, `✓ site-packages` y *"¡Python Embeddable listo!"* sin que nada hubiera pasado, porque los `✓` solo
miraban que el archivo existiera. Se midió: quedaron **10 paquetes y 19 MB** (pip, setuptools, wheel, packaging) en
vez de los 48 que necesitan.

**El defecto de fondo, y lo que dejó fuera de la release.** `Portear/python-embed/` está en `.gitignore`: el
runtime no viaja en el repo y `extraResources` lo copia **si existe**. No existía en la máquina que compiló, así
que el instalador salió **sin el runtime**: 360 606 327 B al lado de los 488 539 521 B de la v0.1.252 publicada.
Los 128 MB de diferencia eran el runtime entero. En la PC del cliente quedan muertas el registro de incapacidades,
las actas COPASST y de comité, los indicadores y la conversión Word/Excel → PDF, sin un solo aviso.

**Lo que se corrigió (📦1085).** Los seis `.bat` a CRLF (por bytes, sin BOM). `prepare-python-embed.bat`: el `.pth`
se **busca** por patrón, `import site` se activa con `findstr` + `echo` (nunca con `Set-Content`, que en
PowerShell 5.1 escribe BOM y rompe el `.pth`), se comprueba que el intérprete **vea pip** antes de instalar, y la
verificación final **importa pandas y openpyxl** y sale con código 1 si no. Y un guard nuevo,
`main/_verificar-runtime-python.js`, enganchado en `build.beforePack`: sin runtime, sin `.pth`, con `import site`
comentado o sin dependencias, **el build se detiene** con un motivo que dice qué hacer. Los motivos son **códigos**
(`SIN_RUNTIME`, `SIN_PTH`, `PTH_SIN_IMPORT_SITE`, `SIN_DEPENDENCIAS`), no frases: el texto libre no distingue un
fallo de otro.

**El enganche, dos veces mal, y las dos veces lo cazó una medición.** Primero se puso en `scripts.prebuild`, que
es un hook de **npm**: el flujo de release es `npx electron-builder --win --publish=always`, que no pasa por npm
y se habría saltado el guard en todas las publicaciones. Después se puso como `build.scripts.beforePack`, que
**no existe** en el esquema de electron-builder 26: el build ni siquiera arrancaba (*"configuration has an unknown
property 'scripts'"*). La forma correcta es `build.beforePack` con un **path a un módulo** que exporta la
función: electron-builder lo resuelve con `require.resolve` y llama a su export `beforePack`.

**Reglas que salieron de aquí.**

1. **Un `.bat` es un archivo de Windows: CRLF.** No es estilo, es requisito de `cmd.exe`.
2. **Un script que dice "OK" tiene que IMPORTAR lo que la app importa**, no mirar que el archivo exista.
3. **Un archivo de configuración se busca, no se calcula.**
4. **Lo que no viaja con el repo se comprueba en el build, y el build CORTA.**
5. **Un guard se prueba corriéndolo**, y su motivo de fallo es un código.
6. **Un hook de build es un módulo**, y el enganche se prueba con un build de verdad.

**Medido.** Guard nuevo `main/test-scripts-batch-1085.js`: **18/18**, con **9 mutaciones que mueren** (volver el
`.bat` a LF, volver al cálculo del `.pth`, quitar la línea de `import site`, quitar la comprobación de pip, volver
a `Set-Content`, quitar el enganche en `beforePack`, dejar el guard solo en npm, y dos que tocan el guard: que no
compruebe el `.pth` y que no compruebe las dependencias). Los cuatro escenarios de comportamiento son reales: el
guard se **ejecuta** contra un runtime inexistente, contra uno con el `.pth` comentado, contra uno sin
dependencias y contra el runtime bueno. End-to-end: `npx electron-builder --win` **se detiene** con el runtime
vacío (*"Build detenido: el runtime de Python no esta preparado (MOTIVO: SIN_RUNTIME)"*), y **pasa** con el runtime
real.


**Lo que abrió la conversación.** El owner actualizó la app de escritorio y vio la sección de firma con una
empresa ya firmada y contrafirmada. Preguntó si la firma electrónica estaba lista, y su respuesta fue que
**ASEPLUS era una empresa de prueba** (los correos se pusieron a propósito porque estaban disponibles) y que había
que **limpiarla del servidor: las firmas, todo**, para que quedara limpio para cuando vinieran las empresas
reales.

**El inventario, medido antes de tocar nada.** (1) La base de la **app de escritorio** (`kair.db`, 6,8 MB) está
**limpia**: 0 filas con `900829731`, `Aseplus`, `Lilia` o `jrf2011` en sus 60 tablas. (2) En el **servidor** están
la ficha, **2+2 suscripciones** de anexos con sus eventos, **5 firmas** con sus eventos y sesiones, los
consentimientos, los holds, 2 solicitudes de titular, la **client key** y las **actas PDF**. (3) El **sitio
público** (kair.fyi) publica cuatro páginas que nombran a ASEPLUS con su NIT 900.829.731-1, el firmante y su
IP: el texto del anexo es de K+AIR y ya está suscrito, así que **no se reescribe**; eso se resuelve con la
**v1.5** del Anexo de Nube, que hay que publicar de todos modos para la primera empresa real.

**La decisión (del owner, medida con `ask_user`).** *Borrado físico* de todo en el servidor, y **el sitio público
no se toca**. Con una consecuencia que conviene tener presente: el código de contrafirma sale al buzón **fijo**
de K+AIR (`privacidad.kair@gmail.com`) y el de suscripción al correo del firmante (`jrf2011@live.com`) — los dos
buzones son del owner—, así que el botón de contrafirma del 📦1082 **podía** estrenarse con la misma empresa de
prueba. Se decidió **borrar ya**: que lo estrene la primera empresa real, que es el escenario real, y no dejar
más rastro de prueba en el servidor.

**Lo que se construyó (📦1087): `scripts/limpiar-empresa-prueba.js`.** Descubre las tablas **por el esquema
real** (`PRAGMA table_info` + `PRAGMA foreign_key_list`), no por una lista escrita a mano: una lista se queda
corta en cuanto alguien agrega una migración, y el script "limpia" y deja la fila. Cascada **por FK y por
convención del nombre de la columna** (las tres que cuelgan sin FK declarada: `gh_firma_holds`,
`gh_consentimientos_eventos`, `gh_solicitudes_titular_eventos`). Respaldo con `VACUUM INTO` antes de la primera
escritura. Triggers append-only **bajados y re-puestos textualmente** con lo que hay en `sqlite_master`. Borrado
en una transacción, hijos antes que padres. Archivos (actas PDF, PDF de firmas, constancias) borrados **dentro del
árbol de almacenamiento**: un archivo fuera del árbol no se toca. Recibo escrito en `gh_firma_purga_log` (los
recibos no se borran: son la prueba). Al final, `integrity_check`, `foreign_key_check` y re-inventario de la
empresa: tiene que dar **0**.

**Lo que el agente NO pudo hacer.** El servidor **no tiene SSH para el agente** (`Permission denied
(publickey,password)`) y la base es del usuario `kairfirma`: el borrado lo corre el owner con `sudo`, en seis
pasos que están escritos en la cabecera del script (subirlo con `scp`, parar el servicio, simulación, borrado
real, copiar el respaldo, reiniciar y verificar). El script **no adivina la ruta** de la base —la sale del `.env`,
root 600—, mira candidatos, **dice cuál usó** y se niega en vez de crear una base vacía donde no es.

**Los tres bugs que cazó el propio test (y que habrían sido errores en producción).** (1) `Object.keys(map)` sobre
un `Map` devuelve **vacío**: la cascada por convención no encontraba **nada** —ni los holds, ni los consentimientos,
ni las solicitudes— y el script "limpia" y dejaba huérfanos. (2) Un trigger `BEFORE DELETE` **no se dispara** si la
fila no existe: el check de "el trigger sigue puesto" borraba un id inexistente y **pasaba sin comprobar nada**.
(3) La base de pruebas **no tiene** los triggers append-only (los helpers los quitan a propósito, porque los tests
limpian esas tablas entre casos): el test tiene que ponérselos para probar el script y quitárselos al final, o
rompe el `resetDb` del archivo siguiente.

**Reglas que salieron de aquí.**

1. **Una empresa de prueba se borra COMPLETA o no se borra.**
2. **Las tablas se descubren por el esquema real.**
3. **La cascada es por FK y por convención del nombre de la columna.**
4. **Los triggers se reponen textualmente, con lo que hay instalado.**
5. **Los recibos no se borran: se escriben.**
6. **Antes de escribir, un respaldo; al final, las verificaciones.**
7. **Un script que borra en producción no adivina la ruta: dice la que usó.**
8. **El servicio se para antes de borrar, y el script corre como el usuario del servicio.**
9. **El sitio público y la base son dos capas.**

**Medido.** El test propio `tests/scripts/limpiar-empresa-prueba.test.js`: **14/14**, con **4 mutaciones que
mueren** (que no reponga los triggers, que no borre los archivos, que no haga el respaldo, que borre de más). Y la
suite completa del service: **2 723 tests, 2 721 pasan, 0 fallan, 2 skip**.

**El defecto que encontró la corrida en producción (📦1088).** El script del 📦1087 imprimía el encabezado
`=== LIMPIEZA DE EMPRESA DE PRUEBA (SIMULACION) ===` y la frase `SIN --ejecutar no se toca nada.` **también en la
corrida con `--ejecutar`**, que es la que borra. La pantalla decía una cosa y el script hacía otra: el owner leyó
«no se toca nada» y, debajo, tenía **243 filas borradas en 18 tablas y 19 archivos borrados**. **Ningún test lo
vio**, porque todos los tests miraban el estado de la base, que estaba bien; ninguno miraba lo que el script
imprime. Lo delató la salida real que el owner pegó, después de que el borrado ya estuviera hecho y con todas las
verificaciones en verde (`integrity_check: ok`, `foreign_key_check: 0`, re-inventario: 0).

**Lo que se corrigió.** El encabezado dice `(EJECUCION)` o `(SIMULACION)` según el modo, y la frase «no se toca
nada» se imprime **solo** en la simulación. Con la corrección se agrega el **check nº 11** del test propio
(`la corrida dice en la pantalla si borra o simula`): **captura el `stdout`** del script en las dos corridas y falla
si la ejecución vuelve a decir «no se toca nada». También se corrigieron dos erratas en la cabecera del script
(`Including` → `incluso`, `sePONEN` → `se PONEN`).

**Regla que sale de ahí.** **Un script que borra en producción no puede decir en pantalla lo contrario de lo que
hace.** La pantalla es la única interfaz del script con el operador, y lo que el operador lee es lo que decide si
sigue o corta. Queda en `PROMPT.md` §5.59 (regla 10) y en la trampa 193.

**La entrada local que quedaba (resuelta, y con un hallazgo que quedó en la trampa 194).** El
`secrets.enc` de la app (`%APPDATA%\sgsst-electron-app\secrets.enc`) sí está cifrado con el
`safeStorage` de Electron (prefijo `v10`), pero **no lo descifra un Electron cualquiera**: el master key
que usa `safeStorage` en Windows vive en el **`Local State` del `userData` de la app**, y un Electron
lanzado sin `--user-data-dir` usa otro `userData` con otra clave — y falla con el mismo error de un
archivo corrupto. Con una **copia aislada** del `Local State` de la app el archivo descifra: tenía
**una sola empresa** (`Aseplus`, NIT 900829731) y, además, la URL del servicio, el `clientInstanceId` y
el `adminApiKey`. Con la app cerrada se quitó **solo** esa entrada y se reescribió el archivo con el
mismo cifrado (421 B → 252 B); la verificación vuelve a leer el archivo y confirma **0 empresas**, URL y
`adminApiKey` intactos. El respaldo quedó restaurable y verificado (descifra y trae la entrada).

**El defecto que queda en la app (no corregido en esta ronda).** El botón «Eliminar» de Configuración →
Firma Electrónica manda `revokeRemote: true`, y `_handlerEmpresaRevokeApiKey`
(`main/firma-bridge.js:2067-2095`) **aborta sin borrar lo local** cuando el backend responde `404`:
`if (!r.success) return r;`. Con la empresa ya borrada del servidor, la configuración local queda
**zombi**: el botón no la borra y «Recrear vínculo» no sirve (crea un cliente nuevo en el servidor, que es
justo lo contrario de lo que se quiere). El arreglo —borrar lo local aunque el servidor ya no tenga la
empresa— está pendiente de que el owner lo pida.

**El botón «Eliminar» dejaba la configuración local zombi (📦1089).** El caso se destapó cuando la empresa de
prueba se borró del servidor: el botón manda `revokeRemote: true`, el bridge llama `adminRotateClient`, el
servidor responde `404 CLIENT_NOT_FOUND` (ya no hay cliente activo para esa empresa) y
`_handlerEmpresaRevokeApiKey` (`main/firma-bridge.js:2067-2095`) hacía `if (!r.success) return r;` — **aborta
antes de borrar la entrada local**. La configuración quedaba **zombi**: presente en la app, inservible (su key
ya no existe en el servidor) y **que ningún botón podía quitar**. «Recrear vínculo» tampoco servía de salida:
crea un cliente **nuevo** en el servidor, o sea lo contrario de lo que se quería.

**Lo que se corrigió.** Un `404 CLIENT_NOT_FOUND` se trata como un **estado**, no como un fallo: si el
servidor ya no tiene la empresa, **no hay nada que revocar allá y la configuración local se borra igual**. La
respuesta lo dice (`revokedRemote: false`, `alreadyGoneOnServer: true`), y el cliente se invalida igual que en
el camino normal. **Un error que NO es ese (un `500`, un timeout) NO borra nada local**: si la red falla, la
configuración sigue valiendo y no se pierde sin necesidad.

**Medido.** `main/test-firma-bridge.js`: **69/69** (eran 67), con **dos** tests nuevos: el del `404` (borra lo
local) y el del error de red (**no** borra lo local). El **mutante**: deshacer el fix deja la suite en **68/69**
— el test nuevo **muerde**. `main/test-firma-client.js`: **74/74**, y el guard del modal «Recrear vínculo»
(`main/test-firma-modal-recreate.js`): **21/21 OK**.

**Lo que este fix NO arregla todavía.** El cambio está en el **código fuente**: la app instalada (0.1.253) no
lo tiene hasta que salga una release nueva. No es urgente —la entrada local de la empresa de prueba ya se
borró del `secrets.enc`—, pero el botón «Eliminar» de la app instalada sigue sin efecto contra un
`404 CLIENT_NOT_FOUND`.

**Lo que quedaba en el PC (📦1090): los trabajadores de prueba y sus firmas en la base local de la app.** El
owner vio en la pestaña «Firma electr.» tres personas de prueba con sus firmas («PRUEBA FIRMA», 3 documentos;
«PRUEBA 2 FIRMA», 1; «Prueba 3 Firma», 1) y pidió que también se limpiaran, porque también eran pruebas. La
pestaña **no consulta el servidor**: lee la base local (`gh_documentos` + `gh_personal`,
`modules/gestion-humana/firma-electronica/index.js`: «NO consulta firma-service en Fase 1. Solo lee datos
locales de K+AIR»).

**El peligro real, medido antes de tocar nada.** `empresa_id` **no es el dueño de la fila**: es el **sello de la
empresa activa**. Con ASEPLUS configurada como empresa activa, **209 empleados REALES y 26 sedes REALES** del
owner quedaron con `empresa_id = 'Aseplus'` (los 2 603 registros de personal, menos 209, son de otras
empresas). Borrar «todo lo de la empresa de prueba» por `empresa_id` se llevaba al cliente entero. Por eso el
script borra a las personas **por cédula** (explícita en la línea de comandos) y solo purga por empresa las
tablas donde la fila **es** de la empresa: `empresa_datos_firma`, `empresa_representante_legal`, `companies`,
`gh_templates`, `gh_carpetas_categorias`, `notificaciones`.

**Lo que se construyó: `scripts/limpiar-empresa-prueba-local.js`.** Descubre el esquema real (la tabla de
personal es la que tiene `cedula` y `nombres` **y** es destino de una FK; las hijas se alcanzan por FK y por
convención del nombre de la columna, incluidas las que no tienen FK declarada). Respaldo con `VACUUM INTO`
antes de la primera escritura. Los archivos se borran **dentro del árbol del `userData`** y después se quitan
las carpetas que quedaron vacías. Al final: `integrity_check`, `foreign_key_check`, re-inventario en 0 y el
**guard** (cuántos empleados reales quedan con el sello de la empresa y cuántas filas hay de otras empresas: si
un número se movió, la limpieza **falla** con código 4). Simulación por defecto; pide `--actor` y `--motivo`.

**Medido (y ejecutado en el PC del owner).** Test propio `scripts/test-limpiar-empresa-prueba-local.js`:
**9/9**, con **2 mutaciones que mueren** (que el script borre por `empresa_id`, y que se apague el guard que
avisa del exceso de borrado). En la base real: **31 filas borradas en 12 tablas** y **11 archivos** (5 PDF de
firmas, 3 PDF de plantillas, 1 JPEG del expediente, 2 PNG de soportes de contratación). Verificación
independiente: **0** personas de prueba, **0** documentos firmados, **0** filas de ASEPLUS en sus tablas; y
siguen ahí los **206** empleados reales con el sello de la empresa, los **2 394** de otras empresas, las **26**
sedes, las otras 3 empresas y los **266** correos de la bandeja (no se tocan: el owner los dejó fuera a
propósito). Respaldo: `%APPDATA%\sgsst-electron-app\backups\kair-antes-limpieza-Aseplus-<sello>.sqlite`
(6 799 360 B, con los 2 603 de personal y los 5 documentos de antes).

## 🐗 El día que el export guardaba el archivo y no le decía a nadie dónde (2026-11-17, tarde — 📦1091)

**La pregunta del owner, y lo que había debajo.** «1. porqwue cuando le doy exportar no se guarda el arcxhivo en la ruta que designo? 2. actualmente la app muestra la tabla pero es sobre la lectura del acrhivo de excel que se tiene, si yo lleno informacion en la aplicacion esa informacion se guarda tambien excel y en la tabla de sqlite?». La segunda se respondió con números (abajo). La primera resultó ser **tres fallos encadenados** — y **ninguno era la escritura**: el exportador **sí** escribía donde se le pedía.

**Los tres fallos.** (1) El evento `bd-export-result` caía **dentro del iframe del modal**, que solo lo cerraba y lo reabría: la app guardaba el archivo y **no le decía a nadie dónde**. (2) La UI nunca pasaba `plantillaPath` y el exportador tampoco miraba `archivo_origen`: **siempre** salía un archivo «pelado» —sin encabezado del sistema, sin merges de categoría y sin pie de firmas—, inservible para auditoría o ARL. (3) El `defaultPath` del diálogo era el nombre, sin carpeta: el guardado empezaba donde no era.

**Lo que se corrigió.** El export toma **por defecto el archivo oficial** del que se importó el presupuesto (`archivo_origen`); si la plantilla falla, **reintenta sin ella** y devuelve `avisoPlantilla` —el export nunca se pierde y la UI avisa que salió sin formato oficial—. Se **limpian las filas que la plantilla tenía de más** antes de escribir el TOTAL y el IPC: sin eso el archivo llevaba datos del año viejo, y además las fórmulas compartidas rompían el guardado (`Shared Formula master must exist above and or left of clone`). La **fecha del encabezado** pasa a la de hoy (el archivo oficial del cliente decía «12 de Diciembre de 2024» con los datos de hoy: un documento que se contradice a sí mismo). Y la UI avisa la **ruta exacta** y si salió con formato oficial o sin él, **desde el modal** donde se exporta, no solo desde el home.

**Medido contra la BD local y el archivo de G:.** El presupuesto de Aseplus 2026 (`p-mwlc7xbj-rsiz`, **17 partidas**, importado hoy 18:42:39) se exportó **sin pasar `plantillaPath`**, para comprobar que el archivo oficial se usa solo: `plantillaUsada` = la ruta de G:, `avisoPlantilla` = ninguno, hoja `PRESUPUESTO`, encabezado `ASIGNACION PRESUPUESTO ANUAL` / `DETALLE` / `CODIGO: GI-FO-043`, `Fecha de actualizacion: 17 de Noviembre de 2026`, y el **TOTAL AÑO** en **14.625.978 / 13.862.880 / 94,78 %** —los mismos números que muestra la pantalla. El archivo exportado se **reimporta**: 17 partidas, 14.625.978 de asignado, **0 avisos**.

**El defecto que solo apareció al verificar de verdad: el IPC volvía mil veces grande.** El archivo oficial guarda el IPC como **número** (`C28 = 0.052`); el export lo escribe como **texto** con formato español (`5,2%`), que es lo que se ve en pantalla. El importador lo leía con el parser de dinero —que solo quita las comas— y devolvía **52**: al reimportar el propio export, la base quedaba con un IPC de **5200 %**. Se corrigió con un lector propio (`_parseIpcValue`), que acepta `0.052`, `5,2%`, `5.2%` y `5.2` y siempre devuelve fracción. El **TEST 7** del archivo de tests del export muerde exactamente ese error.

**La suite, y una trampa de ambiente.** Los **12** archivos `main/test-presupuesto*.js` pasan: **496 aserciones, 0 FAIL**. Los 4 que fallaban al principio (`824-aislamiento`, `824-export-plantilla`, `824-real`, `824-roundtrip`) **no eran el código**: el `better-sqlite3` de la app está compilado para **ABI 136** (Electron) y se estaba corriendo con **node 22** (ABI 127) → `ERR_DLOPEN_FAILED` (§7.7 y §7.8). Con `ELECTRON_RUN_AS_NODE=1` pasan los 12. `NODE_PATH` **no** sirve: el `require` resuelve primero al `node_modules` de la app.

**La pregunta 2, con números.** La pantalla del presupuesto **no lee la base**: `presupuesto-gestion.html` rutea por `source`, y si no es `'BD'` lee el `.xlsx` (`readPresupuestoData(file.path)`). Al abrirla el 17-nov, las tablas `presupuestos` / `presupuesto_partidas` / `presupuesto_valores_mensuales` estaban **en 0 filas**: lo que se veía era la lectura del Excel de G: (17 partidas, 14 625 978 / 13 862 880 / 94,78 %). Hoy el owner lo **importó a la base** (18:42:39) y el período ya se ve en la BD. **Guardar** escribe en **un solo lado**: la ruta **EXCEL** escribe solo el `.xlsx` (`saveBudgetFile`) y la ruta **BD** escribe solo SQLite (`presupuesto:bulk-save`); nunca los dos. Hoy las dos copias están **desincronizadas** (base 17-nov, Excel 7-nov), y sigue **sin definirse cuál es la verdad**.

## 📦 El ausentismo que no tenia duena: SQLite primero, Excel por copia (📦1095, 2026-11-23)

### El Excel oficial tiene DOS formatos de hoja de datos, y las hojas "TD" son pivotes

El PI/PG/GI-FO-076 y el A-FR-31 guardan el historico en hojas con **dos** formatos: `<Empresa> <anio>`
(25 columnas: `CEDULA`, `N° DIAS DE INCAPACIDAD`, `CODIGO`, `> 10 Dias`, `A. Inc.`, `M. Inc.`…) y
`<anio>` (13 columnas). El encabezado esta en la **fila 7** en los dos, y hay una tercera clase de hoja:
`TD <anio>`, que es una **tabla dinamica** de resumen — tiene "N° DIAS DE INCAPACIDAD" pero **no tiene
columna de cedula**. Un lector que se fija en la posicion de las columnas se equivoca con los dos
formatos; el que se fija en la posicion se equivoca **con las TD**.

**La regla.** El mapeo es **por NOMBRE de encabezado** (se busca la columna que se llama "dias de
incapacidad" y la que se llama "cedula", sin importar el orden), y una hoja **sin columna de cedula se
descarta**. Asi el mismo lector sirve para los 4 formatos y para las 3 empresas, sin tocar un solo
Excel del cliente.

### `actualizar_ausentismo.py` no servia, y openpyxl perdia los graficos

El Python que ya estaba en el repo tiene dos problemas medidos:

1. **Fija el anio 2024** y su fallback por hoja termina en la **pivote "TD 2024"** — o sea, escribia
   la tabla dinamica, no la de datos.
2. **openpyxl reescribe el workbook COMPLETO**, y ahi se pierden imagenes y graficos: el PI-FO-076
   paso de **969 165 B** a **827 682 B**, y el PRI de **1 539 613 B** a **973 278 B**. Un entregable
   para el SG-SST que pierde el logo del sistema no es entregable.

**La regla.** El export **copia** el archivo oficial a uno nuevo y anexa las filas **ahi**: el original
**nunca** se toca (hash verificado). Y el exportador nuevo (`Portear/src/exportar_ausentismo.py`) es un
**archivo nuevo**: `actualizar_ausentismo.py` queda intacto, por si el cliente lo usa para otra cosa.

### ExcelJS no lee el PI-FO-076, SheetJS si, y openpyxl si escribe

Al intentar leer el PI-FO-076 con ExcelJS: `TypeError: ... reading 'anchors'` — el archivo tiene
dibujos y ExcelJS no los soporta. Con SheetJS se lee sin problema. Y **solo** openpyxl puede escribir
ese archivo. O sea: **leer y escribir son herramientas distintas**, y la regla que sale de ahi es que la
lectura vive en JS (SheetJS) y la escritura vive en Python (openpyxl), con el **mapeo de columnas en un
solo lado**: en Node. El Python solo escribe celdas.

### La consulta que la base real no iba a cazar

El autollenado del formulario busca a la persona en `base_personal`. La consulta se armó con
`ORDER BY p.activo DESC`, y contra la base de produccion daba 9/9 OK (la columna `activo` existe).
El **test** del bridge arma su propio `base_personal` de 5 columnas, **sin `activo`**, y ahi la consulta
reventaba: `table base_personal has no column named activo`. 2 checks en `FAIL`. El fix: el `ORDER BY`
se agrega **solo si la columna esta** (ver §5.62 del `PROMPT.md`).

### Dos trampas de ambiente que Nobody suspects

- **`set VAR=%VAR% &&` en `cmd` deja un espacio al final del valor.** El `require` falla con
  `MODULE_NOT_FOUND` sobre una ruta que **si** existe, y el error muestra una ruta con un espacio
  antes de la barra. La ruta ademas lleva "Programación" con tilde, asi que el sintoma parece de
  codificacion (ver §5.63 del `PROMPT.md`).
- **`electron.exe` es una app GUI: PowerShell con `&` no espera.** `$LASTEXITCODE` queda vacio y el
  runner marca FAIL en todos los tests **sin ejecutar ninguno**. Con `cmd /c` si se lee el codigo.

## 📦 Las vistas del 3.3.6 tambien leen de la base (📦1096, 2026-11-24)

### Lo que la app leia y no se veia

Medido contra el codigo, no de memoria: el handler `get-ausentismo-data` (`main.js`) no menciona
`ausentismo_registros` ni SQLite en sus 9 000 lineas, y el log de arranque lo dice — "Archivo de
ausentismo encontrado: G:\...\PI-FO-076...". Las tres vistas que consumian el historico leian **el
Excel de G:**:

| Vista | De donde leia |
|---|---|
| "Ver registros" | `loadAusentismoData` → `readAusentismoData` (Excel de G:) |
| "Estadisticas" | `loadEstadisticasData` → `readAusentismoData` (Excel de G:) |
| Wizard de seguimiento | lectura directa del Excel + `PRI.xlsx` |

La consecuencia era concreta: un registro nuevo para Aseplus/Tempoactiva/Temposum iba **solo** a
SQLite y **no aparecia en la app**. El registro y el export si usaban la base; las vistas no. La base
era la fuente de verdad a medias.

### El Excel oficial trae el historico DOS veces

El archivo oficial guarda el historico en la hoja `<Empresa> <anio>` (25 columnas, 656 filas de
2016-2026) **y** ademas en las hojas sueltas `<anio>` (13 columnas) con **los mismos casos** en el
formato viejo. Medido sobre los 3 archivos:

| Empresa | Filas importadas antes | Repetidas | Filas reales |
|---|---|---|---|
| Aseplus | 1 102 | 349 | 753 |
| Tempoactiva | 2 325 | 824 | 1 501 |
| Temposum | 2 166 | 877 | 1 289 |
| **Total** | **5 593** | **2 050** | **3 543** |

Sin deduplicar, la tabla de "Ver registros" iba a mostrar 1 102 filas con duplicados en vez de 753.

**La regla.** La deduplicacion va en el **importador**, no en la vista. La clave natural del caso es
`cedula | fecha_inicio | fecha_fin | dias | codigo`; gana la **primera aparicion** (la hoja de 25
columnas va antes que las sueltas en el libro) y la conservada se **completa** con los campos que la
repetida traia vacios. Dos casos **sin fecha** nunca se fusionan: sin fechas no se puede saber si son
el mismo caso, asi que se anaden.

### El adaptador tiene que devolver el MISMO objeto que devolvia el Excel

Migrar la vista no es cambiarle el `SELECT`: la logica de la tabla y de las estadisticas esta llena de
cadenas de respaldo (`row['15'] || row['F. INICIO'] || row.fecha_inicio`) y el filtro de mes compara
contra el **nombre** del mes. Por eso `_filasDesdeSqlite` reproduce el objeto del Excel tal cual:
claves por nombre de encabezado (recortadas, como las deja el main), los indices 0-based que usa la
UI (2=NOMBRE, 3=CEDULA, 9=MES, 11=CLASE, 14=AÑO, 15=F.INICIO, 16=F.FIN, 17=CODIGO), el MES como nombre
en mayusculas ("ABRIL") y el AÑO como texto.

**Lo que NO se copia: la columna "No".** La UI la calcula como `indice + 1` sobre el arreglo que esta
pintando, o sea que se renumera al filtrar. Copiarla desde la base dejaba numeros con huecos.

**Las fechas van en ISO.** El Excel traia texto M/D/YY ("4/1/24") — medido: el MES de la fila concuerda
con el mes de esa fecha en 595 de 596 filas de Aseplus, o sea que **es M/D, no D/M** — y ademas hay
celdas con typos ("30/10/22018", "31/06/2019"). La base guarda ISO, y el ISO es lo que necesitan los
calculos: el heatmap por dia de la semana y el "ultima incapacidad" comparan fechas.

### Lo que cambia en pantalla (medido, para que no sorprenda)

- La cedula sale **sin separadores** ("3729847" en vez de "3,729,847"): es el valor canonico de la base.
- Las fechas **F. INICIO / F. FIN** salen en ISO ("2024-04-01" en vez de "4/1/24").
- La tabla muestra **mas filas**: el historico completo, incluyendo los casos que solo existen en las
  hojas por anio (753 vs 656 en Aseplus, 1 501 vs 1 275 en Tempoactiva, 1 289 vs 1 151 en Temposum).
- El orden es **del mas reciente al mas viejo** (`ORDER BY anio DESC, mes_incapacidad DESC,
  fecha_inicio DESC`), no el orden del archivo.

### Lo que NO se migro, y por que

- **El wizard de seguimiento** sigue leyendo el Excel: ademas del `PRI.xlsx`, hace su propio parseo de
  fechas y su propia clasificacion de casos. Ojo: su parseo asume **D/M**, o sea que hoy ya confunde
  las fechas del Excel — es un defecto preexistente, no de este paquete.
- **El KPI del home** (`get-ausentismo-stats`) sigue cruzando Excel + `PRI.xlsx`: su clasificacion no
  esta en SQLite.
- El **export** no cambio: sigue copiando el oficial y anexando.

### El test que se muerde

`main/test-ausentismo-vistas.js` (43/43) extrae los metodos del archivo **real** con `new Function` y
mide **que claves lee la UI** sobre el archivo real: no una lista escrita a mano, sino las cadenas de
respaldo que aparecen en el codigo de la tabla y de las estadisticas. Para cada cadena basta que
**una** de sus claves exista en la fila que produce el adaptador (que es lo que la UI exige).

Y se **muto** para comprobar que el check muerde: quitando `'CLASE DE INCAPACIDAD'` y `'ENTIDAD'` del
adaptador, el test cae a 42/43 con esas dos cadenas rotas. Un check que nunca se ha visto fallar no es
un check (§7.7).

## 📦 La cedula que no estaba en tu empresa: el aviso que quedo dormido y volvio (📦1100, 2026-11-25)

**El sintoma.** El formulario de registro (3.3.6) autollenaba nombre, cargo, area, EPS y empresa usuaria
al tabular la cedula. Cuando la persona **no estaba en la empresa abierta**, la app decia *"Empleado no
encontrado. Diligencie manualmente."* — sin decir donde estaba esa persona. El owner lo pidio al pie: *si no
esta en mi empresa, buscala en las demas y decime en cual esta*.

**Por que el aviso existia y no aparecia.** El modal *"Empresa Diferente"* (`showEmpresaMismatchModal` en
`medicion-ausentismo.js`) venia del backup contra el Excel, donde cada fila traia su campo "empresa". En el
📦1099 la busqueda paso a la base de Gestion Humana **filtrando por `empresa_id`**, y el modal quedo **sin
llamadores**: la persona de otra empresa ya no llegaba nunca a ese codigo. El metodo se conservo porque
**dentro viven los `@keyframes ausFadeIn` y `ausSlideUp`** que usa el modal de seleccion de registro
(borrarlos rompia ese otro modal) — o sea: *un metodo sin llamadores no es codigo muerto, es deuda viva*.
El 📦1100 le devuelve el llamador y actualiza el texto: la nota ya no dice *"los datos se guardaran en el
archivo"* (ya no hay archivo) sino **"en la base"**.

**Lo que hay que decidir cuando la busqueda cruza empresas.** `base_personal` es una tabla **central**: las
empresas conviven ahi separadas por `empresa_id` (base real: 2 707 filas — Temposum 1 659, Tempoactiva 773,
Aseplus 274 — y **1 fila basura** con `empresa_id='1'`, que no esta en `companies`). Y hay **cedulas que
aparecen en dos empresas a la vez**. El owner fijo el desempate: **comparar la fecha de ingreso en ambas y
entregar la mas actual**. El orden completo quedo con cuatro niveles (empresa del usuario, **vigente antes
que retirada**, fecha de ingreso, `updated_at`). Ojo: la segunda columna NO es `activo` — ver el 📦1100-fix
abajo; y las fechas se normalizan a `YYYY-MM-DD` porque la base mezcla `2023-06-01` con
`2026-09-11T17:00:00.000Z`: sin normalizar, el orden es alfabetico y no temporal.

**La regla.** La busqueda global es **opt-in** (`buscarEnTodasLasEmpresas`): sin el flag, la consulta sigue
filtrando por `empresa_id` y devuelve una sola fila, exactamente como antes. Las filas cuya empresa no existe
se descartan contra la tabla `companies`, y una fila **sin `empresa_id`** se reporta como de la empresa
actual (no se puede probar que sea de otra, y sin esa guarda sale una falsa alarma con el nombre de empresa
vacio).

**El aviso se pone donde NO rompe el proceso.** El owner lo dijo asi: *"donde no afecte engativamente el
flujo del proceso"*. Quedo asi: en el **Formulario de Registro**, el modal de antes (el usuario decide:
Continuar llena los datos, Cancelar limpia); en el **modal Nueva gestante**, un aviso que **no** detiene y
que **no** autollena los datos de la otra empresa (aca se esta creando una gestante para TU empresa, con sus
datos de afiliacion); en la **antesala**, nada: el enriquecimiento de telefono y correo no bloquea y casi
nunca se nota.

**El detalle que casi se escapa.** El toast del modal Nueva gestante lo emite `window.parent.updateNotifier`
— vive en la **ventana principal**, no en el iframe. Si esa cadena no existe, el toast no aparece **y no
deja rastro**: los campos quedan vacios y el usuario no sabe por que. Por eso el aviso de "otra empresa"
**tambien** se escribe **en la pantalla** (una linea bajo el campo cedula) y el notificador tiene respaldo
en la consola. Un aviso que se pierde en silencio no es un aviso (§5.67).

## 📦 La revision independiente del 📦1100 encontro seis cosas reales (📦1100-fix, 2026-11-25)

**El como.** El 📦1100 se commiteo y se pusheo, y despues se lanzo una revision independiente sobre el
diff (`7d46901f..73ec0c24`). Salieron **seis hallazgos, todos con confianza alta**. La regla de este repo es
no implementarlos a ciegas: cada uno se **verifico contra el codigo y contra la base real** antes de
tocarlo. Los seis eran verdad, pero el del estado era **mas grave de lo que parecia**: un criterio que no
discriminaba NADA.

### 1) `activo` NO es el estado laboral: es el borrado logico (y no discriminaba nada)

**El error.** El desempate del 📦1100 ordenaba por `activo` antes que por la fecha de ingreso, con la
intencion de "la persona activa antes que la retirada". En `base_personal` hay **dos** columnas que parecen
el estado: `activo INTEGER DEFAULT 1` y `estado TEXT DEFAULT 'activo'`. Medido sobre la base real:

| `estado` | `activo` | filas |
|---|---|---|
| `A` | 1 | 124 |
| `activo` | 1 | 375 |
| `retirado` | 1 | **2 208** |

`activo` esta en `1` para **las 2 708 filas**: como criterio era un **no-op**, y **2 208 personas retiradas
seguian contando como "activas"**. El ciclo laboral esta en `estado` (`activo`, `A` —abreviatura del
importador legacy—, `retirado`, `incapacitado`, `vacaciones`, `permiso`, `maternidad`, `paternidad`,
`luto`).

**El impacto real.** Hay **33 cedulas** que aparecen en dos empresas con una fila vigente y otra retirada.
Con el criterio viejo esas 33 se resolvian por la fecha de ingreso (que hoy coincide: **0 cambian**), o sea
que el bug era **latente**, no visible: el dia que alguien reimportara una base con una fecha distinta, la
app entregaba el vinculo laboral ya terminado. Ademas, `activo = 0` (borrado logico) no se excluia: una fila
borrada por el usuario se ofrecia como si la persona estuviera en la empresa.

**El fix.** `_puntajeEstado(fila)`: 2 = vigente (`activo`, `A` y las situaciones permanentes), 1 = sin dato,
0 = `retirado`. Y las filas con `activo = 0` se **excluyen** de la busqueda global. Verificado contra las
**33 cedulas reales**: las 33 devuelven la persona vigente.

### 2) La busqueda que cruza empresas devolvia la FICHA COMPLETA de un tercero

`SELECT p.*` devolvia **48 columnas** de la fila de la otra empresa: salario, banco, numero de cuenta,
direccion, fecha de nacimiento, pension y contactos. La busqueda global no es una consulta a la ficha
completa de un tercero: es una consulta para avisarle al usuario en que empresa esta. El fix es una **lista
blanca explicita** de campos (`_CAMPOS_CRUCE_EMPRESAS`): nombre, cargo, area, EPS, ARL, empresa y fecha de
ingreso. La busqueda de la **propia** empresa NO se recorta (el wizard de Seguimiento de Incapacidades
autocompleta salario y fecha de nacimiento de ahi).

### 3) El modal "Empresa Diferente" interpretaba texto de la base como HTML

`message.innerHTML` y `extra.innerHTML` metian el nombre, la empresa encontrada, la empresa abierta y la
lista de empresas **sin escapar**. Los nombres vienen de un Excel importado: un nombre con una etiqueta
`img` y un `onerror` se ejecutaba dentro de la ventana (la CSP no lo detiene: `index.html` permite HTML en
linea). El fix escapa los cuatro valores con el `_escapeHtml` que ya tenia la vista. Verificado en un
**Chromium real** (Electron): 0 elementos creados, 0 ejecuciones, y el texto se ve tal cual.

### 4) La antesala copiaba el contacto de otra empresa al registro de la tuya

El enriquecimiento de telefono y correo tomaba el resultado de la busqueda global **sin mirar de que empresa
era**: una gestante de Asel recibia el correo de Tempoactiva. En la base local hay **2 de las 3 gestantes**
en esa situacion. El fix: el contacto solo se aplica cuando `esEmpresaActual !== false`.

### 5) El aviso de "otra empresa" se quedaba cuando el usuario borraba la cedula

En `_autollenarDatosPersonal` la limpieza del aviso estaba **despues** del `if (!cedula) return;`: al borrar
la cedula, el aviso se quedaba debajo del campo vacio, afirmando algo falso. El fix: limpiar **antes** de
cualquier salida temprana (limpiar → validar → buscar).

### 6) Una fecha compacta `YYYYMMDD` perdia siempre contra una ISO

`_fechaComparable` solo reconocia `YYYY-MM-DD`: cualquier fecha compacta quedaba por detras de cualquier
ISO, sin importar cual fuera mas nueva. Hoy la base real tiene **0 de 2 707** en formato compacto, pero el
importador de Gestion Humana las conserva a proposito (el Excel las trae asi), asi que el caso puede volver.
El fix normaliza `YYYYMMDD` y `YYYYMMDDHHMMSS` a `YYYY-MM-DD`.

**La regla que queda.** Una revision independiente no se implementa a ciegas: se verifica contra el codigo y
contra los datos reales, y se mide el impacto antes de afirmar que algo esta roto. Los seis fixes se
comprobaron con pruebas en rojo primero (y el del estado, ademas, con las 33 cedulas reales de la base).

## 📦 Los cinco campos del formulario con cara de desplegable propio (📦1101, 2026-11-26)

**El pedido.** Los cinco campos del Formulario de Registro de ausentismo (genero, clase de incapacidad,
tipo de incapacidad, fecha de inicio y fecha de fin) pasaron de selects e inputs nativos a desplegables
con la cara del boton "Acciones" de Base de Personal: boton con borde y chevron, menu flotante con
opciones, y para las dos fechas un calendario propio. El owner decidio: menu propio completo para los
tres selects y calendario propio para las fechas (no el picker nativo).

**La decision de diseno que sostiene todo: el nativo sigue vivo, solo se oculta.** El `<select>` e
`<input type="date">` conservan su ID original y quedan con la clase `aus-dd__native` en
`display:none`: son la fuente de verdad. `getFormData()`, `validateFormData()`, `limpiarFormulario()`,
`disableForm()` y el listener de `change` que autocompleta LUTO a Z63.4 **no se tocaron**: siguen
leyendo los mismos IDs. El menu se arma desde `native.options` (una sola fuente) y al elegir se escribe
`native.value` y se despacha `change` con burbuja, por lo que el autocompletado se dispara solo. Un
rediseño de cara no debe poder romper un contrato de datos.

**El bug que estuvo a punto de llegar a produccion: el rotulo abria y cerraba el menu en el mismo clic.**
El `label[for=...]` del campo es HERMANO de `.aus-dd`, no esta dentro: al hacer clic en el, el evento
burbujea hasta el documento, el listener de "clic fuera" ve un destino fuera del desplegable y cierra
el menu que el propio clic acaba de abrir. Se descubrio leyendo el orden de los listeners antes de correr
el arnes (el de documento se registra primero, en `_initAusDropdowns`). El fix es `stopPropagation()` en
el rotulo. **La regla:** cualquier elemento que ABRA el menu pero no este dentro de `.aus-dd` tiene que
frenar la burbuja, o el listener de "clic fuera" lo cierra de inmediato.

**La card recorta: el menu tiene que medir antes de abrirse.** `.aus-card` tiene `overflow: hidden`, asi
que un menu que no cabe hacia abajo se corta a la mitad y nadie ve las ultimas opciones. `_abrirAus`
mide el espacio disponible contra la interseccion de la card con la ventana y decide: cabe abajo, abre
normal; no cabe abajo pero cabe arriba, agrega `aus-dd__menu--up`; y si se pasa del borde derecho lo
ancla a la derecha del campo. Medido en Chromium real: el menu de fecha-fin (el mas abajo) abre hacia
arriba y queda entero en lo visible. **La regla:** en este repo cualquier menu flotante dentro de una
card con recorte debe medir su espacio y elegir direccion, no asumir que le cabe hacia abajo.

**La medicion que minto fue la transicion, no el estilo.** El arnes midio el borde del boton con el tema
oscuro puesto y dio el valor CLARO (`#d1d5db`), mientras el fondo ya estaba oscuro. La regla oscura
existia y matcheaba: el borde tiene una transicion de 120 ms y la medicion corrio en el mismo instante
del cambio de tema (el fondo, sin transicion, cambio de una). Separando el armado del tema de la
medicion (250 ms despues) el borde salio `#2a3446`, el token oscuro correcto. Lo mismo paso con el
chevron: midio sin girar a mitad de su transicion y despues dio `matrix(-1,0,0,-1,0,0)` (180°).
**La regla:** al medir un estilo animado, esperar a que la transicion termine; si despues de esperar
no cambia, ahi si sospechar de la regla.

**Verificacion.** Test nuevo `main/test-ausentismo-form-dropdown.js` (49 checks, en rojo primero),
bateria completa **162/162 en verde**, y arnes de Electron real con las 35 hojas de la app: los cinco
menus abren, LUTO escribe Z63.4, el calendario entrega ISO, un solo menu a la vez, Escape y clic
fuera cierran, Limpiar resetea todo, bloqueo del formulario, modo oscuro con los dos atributos y
0 errores de consola.

## 📦 El calendario que se cerraba al cambiar de mes (📦1101-fix, 2026-11-26)

**El sintoma.** El owner reporto, con captura, que en los dos calendarios (fecha de inicio y fecha de
finalizacion) **al pulsar la flecha de mes el calendario desaparecia**: habia que volver a hacer clic en
el campo para verlo de nuevo.

**Por que pasaba (leido en el codigo, no adivinado).** El calendario se dibuja con `innerHTML` y se
repinta entero en cada cambio de mes. Al repintarse, **el boton pulsado queda desconectado del
documento**: su camino hacia arriba (sus padres) queda cortado. El clic seguia subiendo hasta el
detector de "clic fuera" (que vive en el `document`), y ese detector preguntaba si el destino estaba
dentro de un desplegable con `ev.target.closest('.aus-dd')`. Como el boton ya no tenia padres, la
respuesta era no y el menu se cerraba. **El menu no se cerraba por el repintado: se cerraba porque el
detector de "clic fuera" dejo de reconocer el clic como interno.**

**El arreglo, con dos defensas.** (1) El listener del calendario **detiene la propagacion**: un clic
dentro del menu se queda ahi y nunca llega al detector. (2) El detector revisa `composedPath()` —la
ruta que el evento tenia **cuando se disparo**— y no solo el destino actual, asi reconoce el clic
interno aunque el nodo ya se haya desconectado. `closest()` queda como respaldo.

**La regla.** **Un menu que se repinta con `innerHTML` rompe el supuesto del detector de "clic
fuera".** Ese detector compara el destino actual contra un contenedor, y el repintado deja al destino
sin contenedores. Dos formas de no volver a tropezar: (a) que lo que esta DENTRO del menu frene la
propagacion (el clic nunca llega al detector) y (b) que el detector mire la ruta del evento
(`composedPath()`), que no cambia aunque el arbol se repinte. **La regla general: si un menu puede
repintarse, no puede confiar solo en `closest()` del destino.**

**El detalle que se corrigio de paso.** Al elegir un dia, la vista del menu queda ahora en **el mes de
ese dia**. Antes quedaba en el ultimo mes que se estaba mirando, asi que al reabrir el calendario
aparecia un mes distinto del de la fecha guardada. Medido: se elige el 1 de abril desde la grilla de
marzo y al reabrir abre en **Abril 2027** con ese dia marcado.

**El detalle del test que casi no muerde.** El primer check de este fix buscaba `stopPropagation()` en
todo el metodo y **no lo cazaba al mutar el fix**: la palabra tambien aparece en el listener del
rotulo (que si la necesita). Un check que nunca se ve fallar no es un check. Se reescribio para
mirar **solo el bloque del listener del calendario**, y se agrego una prueba de **comportamiento real**:
el detector de "clic fuera" se **extrae del archivo vivo y se ejecuta** con dos eventos simulados
(clic interno con el destino ya desconectado -> no cierra; clic de verdad afuera -> si cierra).
Mutacion comprobada: sin `stopPropagation` el test cae a 56/57, y con el detector en su version vieja
(sin `composedPath`) cae a 54/57.

**Verificacion.** Arnés de Electron real con las 35 hojas de la app: **5 meses adelante y 5 atras
seguidos sin que el menu se cierre** en los dos calendarios, elegir un dia del mes vecino
(01/04/2027), reabrir en el mes de la fecha con el dia marcado, el clic dentro del menu **no** cierra
y el clic de verdad afuera **si** cierra. 0 errores de consola.

## 📦 Las tarjetas de presupuesto con el esqueleto de Recursos (sobre 📦1101, 2026-11-26)

**Lo que se vio.** Las tres tarjetas de "Gestion de Presupuesto" mostraban solo rotulo y valor; las de Recursos tienen rotulo, valor, descripcion y barra de avance. El owner pidio la misma organizacion para las dos familias, con la barra de "Avance" debajo del valor y bien alineada, y dijo que el hero no se toca.

**Por que estaba a mano.** El esqueleto de la tarjeta de indicador ya existia y ya estaba escrito: `renderMetricCard()` (`modules/recursos/recursos-home.js:692`) arma las cuatro piezas, `shared/kair-components.css:82-91` tiene el CSS y `design_system.md:182` lo documenta como "KPI con titulo + valor + progress bar". Lo que faltaba no era el componente: era el **markup** de las tres tarjetas de presupuesto y el `updateSummary()` que las alimenta. **La regla: cuando dos vistas de la misma familia se ven distintas, la primera pregunta no es "que CSS escribo" sino "el patron ya existe en otra vista?".** Si existe, el trabajo es copiar su esqueleto, no inventar uno nuevo. Aqui la hoja de estilos compartida no se toco: se toco el markup.

**Las tres decisiones que se tomaron sin preguntar, y por que.** El Total va al 100% (es la referencia). El Ejecutado lleva el semaforo de Recursos (>=70 normal, >=40 ambar, <40 rojo), que ya era el lenguaje de la casa. El Saldo va en tono neutro (`--kair-slate`), no en el semaforo: **mas saldo no es un estado bueno ni malo**, y meterlo en un semaforo obligaria a mentir en una de las tres zonas. Y el ancho se acota a 0-100, con el porcentaje real en la descripcion: la barra no puede desbordarse ni mentir.

**El detalle que casi se rompe: el `?v=` de la vista.** `presupuesto-logic.js:39` pide la vista en un iframe con el sello `?v=PRE-20261014-889-theme`. Si el sello no sube, **Electron sirve el HTML viejo del cache y el cambio no llega a la app**: el codigo queda bien y el owner no ve nada. Por eso el sello de esa vista subio a `PRE-20261126-presupuesto-barras`. Y el test del 📦889 que tenia la fecha `20261014` escrita a mano paso a preguntar por la **forma** del sello (`[PREFIJO-]AAAAMMDD-desc`) y por un **piso** de fecha, que es como ya lo hacia el test del 📦887. **La regla: un `?v=` atado a un literal se rompe con el primer bumpee; se ata a la forma y a un piso.**

**El error que casi la manda.** Al parchar el HTML con `String.replace`, el texto de reemplazo traia un `$`. En JavaScript, `$'` dentro del texto de reemplazo significa **"todo lo que viene despues del match"**: el archivo quedo duplicado (66 920 -> 97 228 B) sin que nada fallara y sin error de sintaxis. Se restauro desde `git show HEAD:<ruta>` y se rehicieron los reemplazos con `split`/`join`. **La regla: el texto de reemplazo de `String.replace` no es texto, es una plantilla** (`$$`, `$&`, `$'`, `$1`): si puede llevar un `$`, se usa `split`/`join`, que no interpretan nada. Y `node --check` no lo caza: el archivo duplicado es JavaScript valido.

**Verificacion.** Test nuevo `main/test-presupuesto-barras-avance.js`: 14/14, escrito por contenido y nunca por numero de linea, con un check que se pone rojo si alguien le cuelga una barra o una descripcion al hero. Los que ya existian, en verde: `test-presupuesto-824-dispatch.js` 16/16, `test-alcance-tokens-889.js` 41/41 + 22 mutaciones, `test-tokens-tema-887.js` 109/109, `test-skeleton-encaje.js` 29/29. Barrido de caracteres no latinos y de fin de linea: 0 problemas. Maqueta con el CSS real inlineado (36 KB) abierta en el navegador: las tres tarjetas con la misma organizacion que Recursos, las barras alineadas al fondo, el saldo en tono neutro y el hero intacto.

## 📦 La cuarta card del home de ausentismo (sobre 📦1102, 2026-11-26)

**Lo que se vio.** Las tres tarjetas del home de "Medicion del Ausentismo" (Pendientes, Activos, Cerrados) contaban casos, pero no decian cuantos casos habia en total. El owner pidio una cuarta tarjeta y, antes, que se investigara la fuente para proponer opciones.

**La fuente, leida en el codigo.** El handler `get-ausentismo-stats` (`main.js:20011`) cruza GI-FO-076 (el Excel oficial) con PRI.xlsx (el registro de seguimiento) y clasifica cada caso: con cierre -> Cerrado, con seguimiento sin cierre -> Activo, sin registro en PRI -> Pendiente. Ese handler **ya devolvia `total`, `year` y `mes`**, y la vista no mostraba ninguno de los tres. El universo esta filtrado: solo incapacidades **de mas de 15 dias** (`main.js:20380`) del **anio en curso** (`main.js:20393`), y una por persona (el mapa deduplica por cedula).

**Las cuatro opciones que se propusieron y por que la elegida salio gratis.** (1) **Dias de Ausentismo**: mide el impacto, pero cuesta ~3 lineas en `main.js` porque hay que sumar los dias. (2) **Total de Casos**: el dato ya venia en la respuesta, **cero backend**. (3) **Tasa de Cierre %**: derivado, cero backend, pero con 7 casos el numero salta de 14 % a 29 % con un solo caso nuevo. (4) **Casos que Vencen Pronto**: hay que leer la columna `F. FIN`, y la ventana de dias tiene que quedar escrita como regla. El owner eligio la (2). **La regla: antes de inventar un dato, lee que devuelve la respuesta que ya tienes.** El denominador estaba ahi desde el principio y se estaba desperdiciando.

**La trampa del DOM falso: `textContent` coerciona a texto.** El primer run del test nuevo dio **3 checks rojos** contra una implementacion correcta: el DOM real convierte `7` en `"7"` al asignarlo a `textContent`, y el elemento falso guardaba el numero. Un doble que se parece al DOM en todo menos en una cosa hace fallar a un codigo que en la app funciona. **La regla: el doble tiene que coercionar como el DOM** (`textContent`, `classList`, `setAttribute`), o el test miente en lugar de probar.

**La trampa de la tarjeta nueva: TODAS las ramas degradadas tienen que conocerla.** `loadStats()` tiene cinco caminos (datos normales, archivo faltante, `success === false`, sin respuesta y el `catch`) y cuatro de ellos pintan "—" con la marca de "no disponible". Una tarjeta agregada a la fila pero olvidada en esas ramas muestra **un 0 donde deberia mostrar un raya**, y el 0 miente: dice "no hay casos" cuando en realidad no se pudo leer el archivo. **La regla: cuando se agrega un elemento a un conjunto que el codigo trata en varias ramas, se cuentan las ramas y se revisa una por una**; el test debe recorrer las cinco.

**La prueba que muerde.** `main/test-ausentismo-kpi-total.js`: 24/24. No se queda en leer el texto: **extrae `loadStats()` del archivo vivo y lo ejecuta** contra un DOM falso, con la respuesta real del handler. Comprueba que la cuarta tarjeta recibe "7", que si el handler no trae `total` muestra 0 y no "undefined", y que sin archivo las cuatro quedan con raya y marcadas. Cinco mutaciones y las cinco muerden: si no se pinta, si lee una clave mal, si no se marca en degradado, si la rejilla se queda en 3 columnas, si la tarjeta desaparece del markup.

**Verificacion.** Bateria del modulo en verde: 24/24 (nuevo), 121/121 (premium), 29/29, 57/57, 73/73, 43/43, 20/20, 85/85; los tres ultimos con `ELECTRON_RUN_AS_NODE=1`, porque con el node de la linea de comandos mueren por ABI del `better-sqlite3` y no por este cambio. Barrido de caracteres no latinos y de fin de linea: 0 problemas. Maqueta con el CSS real servida por HTTP y **medida**: 4 columnas de 256 px a 1265 px de ancho y de 202 px a los 903 px de la captura del owner, sin desborde horizontal, con los rotulos cabiendo y las cuatro tarjetas con la misma altura. En el navegador: 7 Total de Casos | 6 Casos Pendientes | 0 Casos Activos | 1 Casos Cerrados.

## 📦 La quinta card del home de ausentismo y el home que aprovecha la ventana (sobre 📦1102, 2026-11-26)

**Lo que se pidio.** El owner mando la captura del home de "Medicion del Ausentismo" en modo maximizado y pidio dos cosas: una card relacionada con los **seguimientos de gestion**, y **ampliar el tamano general del contenido**, que en una ventana ancha se veia pequeno y desperdiciaba los lados.

**La fuente, leida en el codigo.** Las cuatro tarjetas de ausentismo salen del Excel GI-FO-076 (`get-ausentismo-stats`). La quinta sale de **otra fuente**: la base SQLite de gestaciones (`main/gestacion-bridge.js`, handler `gestacion:getStats`), que devuelve `total`, `activas`, `enLicencia`, `altoRiesgo`, `proxLicencia` y `cerradas`. El proxy del padre (`medicion-ausentismo.js`) es generico (`api[data.channel](...args)`), asi que el iframe puede pedir `gestacionGetStats` por el mismo canal que ya usa para el ausentismo, y la empresa llega por `getCompanyName()`, el mismo valor que el padre manda en `SET_COMPANY_CONTEXT`.

**La decision que se tomo sin preguntar.** La quinta tarjeta se llama **"Gestantes en Seguimiento"** y pinta `activas` (las gestantes con seguimiento abierto), con una linea de detalle que dice cuantas estan en alto riesgo. Va con el **acento rosa** `--aus-pink`, el de la seccion "Salud Materna y Gestion", porque es **otro sujeto y otra fuente**: si se vistiera como las otras cuatro, el owner leeria el 4 como un caso de ausentismo mas, y no lo es.

**La regla: una carga por fuente, y las cargas no se mezclan.** `loadGestionStats()` va **aparte** de `loadStats()`. Si la base no abre, esa tarjeta muestra el raya y las cuatro de ausentismo siguen con sus numeros: un unico `try` compartido habria dejado las cinco en raya, y eso miente, porque los casos de ausentismo si se pudieron leer. Para eso `markKpiAsUnavailable()` ahora acepta un **motivo opcional**: el aviso de la tarjeta de gestion habla de la base de datos, no del archivo de ausentismo.

**La ampliacion del tamano.** El home vivia con `max-width: 1120px` dentro de un iframe que ocupa todo el ancho del modulo: al maximizar sobraban cientos de pixeles a los lados. El tope sube a **1680px** y la tipografia **escala con la ventana** mediante el tamano de la raiz: `html { font-size: clamp(16px, calc(0.95vw + 4px), 20px) }`. Todo lo que esta en `rem` crece con ella, asi que los valores, los rotulos, los titulos y los padding de las tarjetas crecen juntos. Medido: a 903px la raiz queda en 16px (nada cambia) y a 1866px llega a 20px, un 25% mas.

**La trampa de CSS: sumar un largo con un numero no existe.** La primera version de la escala era una variable, `--aus-scale: clamp(1, calc(0.0333vw + 0.7), 1.3)`, y las tipografias se escribian `calc(2rem * var(--aus-scale))`. En CSS **no se puede sumar un largo (`vw`) con un numero**, asi que el `calc` era invalido: la declaracion caia en "invalido en tiempo de valor calculado" y el navegador **la descartaba en silencio**, sin un error en consola. El sintoma era "el CSS no aplico": al medir el valor computado, todas las tipografias habian regresado a 16px, el tamano heredado. **La regla: una escala tipografica se hace con el tamano de la raiz y `rem`, o con `clamp()` de unidades homologas; y una regla CSS que no aplica no se ve: hay que medir el valor computado, no mirar el archivo.**

**La trampa de medicion: el ancho del body no mueve las media queries.** Para medir la maqueta a 903, 1265, 1600 y 1866px se quiso primero acotar `document.body.style.width`, y las media queries seguian aplicando como si el viewport fuera el del navegador: **las media queries le preguntan al viewport, no al body**. La solucion fue cargar la maqueta en **iframes con el ancho exacto** dentro de una pagina anfitriona: ahi si el viewport de cada iframe es el que se quiere medir.

**La prueba que muerde.** `main/test-ausentismo-kpi-gestion.js`: 51/51. No se queda en leer el texto: extrae `loadGestionStats()` del archivo vivo y lo **ejecuta** contra un DOM falso. Comprueba que la tarjeta recibe el 4, que la linea de detalle dice "2 en alto riesgo", que sin respuesta de gestion muestra el raya con su propio motivo, y lo importante: que **las cuatro tarjetas de ausentismo siguen con sus numeros (6 / 0 / 1)** cuando la base falla. Once mutaciones y las once muerden, incluida la que devuelve la escala a la variable invalida.

**Verificacion.** Maqueta con el CSS real servida por HTTP y **medida** en cuatro anchos: 903px -> 3 columnas de 266px (raiz 16px), 1265px -> 5 columnas de 224px, 1600px -> 5 columnas de 285px (raiz 19.2px), 1866px -> 5 columnas de 300px con el contenido topado en 1680px (raiz 20px). **Sin desborde horizontal en ninguno**, y el modo oscuro tambien: la tarjeta rosa usa el fondo de la tarjeta con un degradado rosa suave. En el navegador: 7 Total de Casos | 6 Casos Pendientes | 0 Casos Activos | 1 Casos Cerrados | **4 Gestantes en Seguimiento (2 en alto riesgo)**.

## 📦 El generador de actas del COPASST toma la fecha y las horas con calendario y reloj propios (sobre 📦1103, 2026-11-26)

**Lo que se pidio.** Replicar en el Generador de Actas del COPASST el sistema de fechas y filtros del formulario de registro de ausentismo (📦1101), en las tres casillas de Fecha, Hora Inicio y Hora Fin.

**El modelo, leido en el codigo.** El generador de actas vive en `modules/recursos/copasst/copasst-logic.js`, en `showRealizarActasInterface()`: el formulario se inyecta en el DOM del shell (no es un iframe) con un `<style>` propio, y sus tres campos eran `<input type="date" id="fecha">`, `<input type="time" id="inicia">` y `<input type="time" id="termina">`. El patron a replicar vive en `modules/gestion-salud/ausentismo/medicin-ausentismo.js`: CSS `.aus-scope .aus-dd*` / `.aus-cal*` y los metodos `_buildMonthGrid`, `_initAusDropdowns`, `_abrirAus`, `_cerrarAus`, `_cerrarTodosAus`, `_actualizarLabelDd`, `_pintarCalendario`.

**Lo que se hizo.** En `copasst-logic.js` (32 276 -> 61 175 B): CSS nuevo contenido en `.copasst-actas-container` (`.cop-dd*`, `.cop-horas`, `.cop-cal*`) con su bloque oscuro; el marcado de las tres casillas gana un wrapper `.cop-dd` con `data-cop-dd`, un boton `.cop-dd__toggle` (icono de calendario o de reloj, mas el chevron) y un menu `.cop-dd__menu`; y once metodos nuevos: `_buildMonthGrid`, `_buildTimeSlots`, `_initCopasstPickers`, `_abrirCop`, `_cerrarCop`, `_cerrarTodosCop`, `_actualizarLabelCop`, `_syncCopasstPickers`, `_pintarCalendarioCop`, `_pintarHorasCop` y `_centrarHorasCop`.

**La decision que sostiene el diseno: el input nativo sigue siendo la fuente de verdad.** El `<input>` queda oculto pero **intacto, con su ID**. `handleExportExcel()`, `prepareExcelChanges()` (que escriben las filas 7, 9 y 10 del Excel) y `handleAutoFill()` leen y escriben exactamente igual que antes. **La regla: cuando se cambia la apariencia de un campo, el campo se deja debajo.** Si el input nativo se hubiera quitado, habria que tocar el guardado, las filas del Excel y el autollenado; al dejarlo debajo, el guardado no cambio ni una linea. Y el autollenado, que cambia la fecha por fuera del desplegable, necesita `_syncCopasstPickers()`: sin eso el boton mostraria la fecha vieja y el Excel llevaria la nueva.

**La regla de negocio que se anadio (y que nadie pidio).** La Hora Fin no puede ser anterior a la Hora Inicio: esas casillas quedan deshabilitadas, y si se mueve el Inicio y el Fin habia quedado antes, el Fin lo sigue. Se aviso al owner por si la quiere quitar.

**La trampa: un elemento oculto no tiene medidas, y asignarle `scrollTop` no falla, no hace nada.** La rejilla de horas se pintaba con `menu.innerHTML = html` y el `scrollTop` se asignaba ahi. No pasaba nada y no habia error: el menu estaba en `hidden` (`display: none`), y un `display: none` **no tiene medidas** — `scrollHeight`, `clientHeight` y `offsetTop` dan 0, asi que la operacion se ejecutaba sobre ceros y la rejilla abria siempre arriba del todo. La correccion fue mover el centrado a `_centrarHorasCop(dd)`, que se llama **despues** de `menu.hidden = false`. **La regla: primero se muestra, despues se mide; y una asignacion silenciosa no es una operacion** (`scrollTop = x` no lanza error aunque no haya nada que scrollear). El sintoma es "no se ve", no una falla.

**La trampa de medir sin asidero: `offsetTop` es relativo al `offsetParent`, y el scroll no lo mueve.** El centrado se calcula con `activa.offsetTop - grid.offsetTop`, y eso sirve porque los dos son relativos al mismo ancestro posicionado (el menu). Si el contenedor con scroll y el elemento scrolleado no compartieran el `offsetParent`, la resta daria un numero sin sentido. **La regla: la medicion se hace con los mismos numeros que usa el codigo** (mismo `offsetParent`, mismo `clientHeight`), y se verifica que el resultado centrie de verdad.

**La segunda trampa: subir el sello del `?v=` pone rojo un test viejo que tenia la fecha escrita a mano, y un rojo de fondo apaga todas las mutaciones.** El `index.html:518` pide `copasst-logic.js?v=COPASST-20261014-v3-dark890`; el sello subio a `COPASST-20261126-v4-actas-pickers` y el `main/test-copasst-tema-890.js` **fijaba el literal viejo**: se puso rojo un check sin relacion con el cambio. Peor: el runner aviso "la linea base ya estaba roja, la mutacion no prueba nada" y **las 23 mutaciones dejaron de probar**. El arreglo no fue relajar el check: se actualizo la constante `SELLO_JS` al sello nuevo, y como la mutacion que "le quita el cache-bust" usa esa constante, **sigue mordiendo**. **La regla: un sello de `?v=` es una constante compartida** — si sube, se busca quien la tiene escrita y se actualiza en el mismo commit.

**La tercera trampa: el barrido de caracteres marca el payload del propio test.** La mutacion "E1 se cuela un caracter prohibido en el CSS" inserta un comentario con caracteres CJK en el CSS para probar que el detector muerde, y el barrido reporto 2 caracteres en cuanto el archivo del test entro en el conjunto de tocados (el barrido recorre **lo que git ve como tocado**, no una lista fija). Se resolvio **escribiendo el payload con escapes Unicode**: el archivo queda limpio y la mutacion sigue metiendo el mismo caracter en tiempo de ejecucion. **La regla: el payload de una prueba tambien es codigo prohibido.**

**La prueba que muerde.** `main/test-copasst-actas-pickers.js`: 75/75, con 8 mutaciones y las 8 muerden. No se queda en leer el texto: **extrae `_buildMonthGrid` y `_buildTimeSlots` del archivo vivo y los ejecuta** (noviembre 2026 arma 42 celdas con la semana en lunes; febrero 2026 tiene 28 dias y 2024 tiene 29; los 96 horarios van de 00:00 a 23:45 sin repetirse, en pasos de 15 minutos). Ademas comprueba que **el guardado sigue leyendo los tres IDs originales** y que el Excel sigue recibiendo las filas 7, 9 y 10: el desplegable no puede romper la exportacion.

**Verificacion.** Maqueta con el **CSS y el marcado REALES extraidos del archivo vivo** (no una copia a mano), servida por HTTP y medida. Calendario: "Noviembre 2026", 42 dias, el 26 marcado como elegido y como hoy, botones "Limpiar" y "Hoy". Rejilla de horas: 96 casillas; en Hora Inicio hay **0 deshabilitadas** y en Hora Fin **32** (todas las anteriores a las 08:00); el `scrollTop` queda en 90 px con el Inicio en 08:00 y en 117 px con el Fin en 09:00, o sea **centrado exacto** en los dos casos. Modo oscuro en las dos rejillas. Bateria: 75/75 (nuevo), 47/47 (tema 890), 24/24, 51/51, 121/121, 29/29, 57/57, 73/73, 43/43, 20/20, 85/85; los tres ultimos con `ELECTRON_RUN_AS_NODE=1`. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 El generador de actas del comite de convivencia toma la fecha y las horas con calendario y reloj propios (sobre 📦1104, 2026-11-26)

**Lo que se pidio.** Replicar en Conformacion de Comite de Convivencia el sistema de fechas y filtros del Generador de Actas del COPASST (📦1104), en las tres casillas de Fecha, Hora Inicio y Hora Fin.

**El modelo, leido en el codigo.** El formulario lo arma `showRealizarActasInterface()` (`modules/recursos/comite-convivencia/comite-convivencia-logic.js`): se inyecta en el DOM del shell (no es un iframe) con un `<style>` propio, y sus tres campos eran `<input type="date" id="fecha">`, `<input type="time" id="inicia">` y `<input type="time" id="termina">`. Es el mismo esqueleto del COPASST, con otro contenedor (`.convivencia-actas-container`) y otro Excel: la fecha va a la fila 9, el inicio a la 11 y el fin a la 12.

**Lo que se hizo.** El bloque de CSS y los once metodos **se extrajeron del archivo vivo del COPASST** y se adaptaron con sustituciones mecanicas (prefijo `cop-` a `ccv-`, contenedor, y los metodos con sufijo `Ccv`). La idea no es copiar a mano 250 lineas de CSS y JavaScript: es **extraerlas del codigo que ya funciona**, para que las dos implementaciones no puedan divergir. El archivo paso de 28 177 a 57 369 B, con el CRLF intacto (478 a 1012 lineas) y `node --check` en verde. **La regla: cuando el mismo patron va a dos modulos, se extrae de uno y se adapta; el copia a mano es donde los dos se separan sin que nadie lo note.**

**La regla que sostiene el diseno, y que ya venia del COPASST.** El `<input>` nativo queda oculto pero **intacto, con su ID**: `handleExportExcel()`, `prepareExcelChanges()` y el autollenado leen y escriben igual que antes. El desplegable es una vista encima del input, no un reemplazo. El autollenado, que cambia la fecha por fuera del desplegable, llama a `_syncCcvPickers()`: sin eso el boton mostraria la fecha vieja y el Excel llevaria la nueva.

**La regla de negocio que se anidio (y que nadie pidio, en las dos rondas).** La Hora Fin no puede ser anterior a la Hora Inicio: esas casillas quedan deshabilitadas, y si se mueve el Inicio y el Fin habia quedado antes, el Fin lo sigue. Se aviso al owner por si la quiere quitar.

**El arreglo de fondo: el formulario estaba EN BLANCO con el tema oscuro.** El bloque oscuro heredado usaba `.convivencia-actas-container[data-theme="dark"]`, con el atributo **en el contenedor**. Pero el tema lo pone la Isla 1 en **`<html>`** (`renderer.js` y `scripts/theme-manager.js` hacen `document.documentElement.setAttribute('data-theme', 'dark' | 'dark-legacy')`), asi que **ese selector no aplicaba nunca**: las 13 reglas de fondo eran codigo muerto y el formulario salia con la tarjeta blanca y el texto claro encima. Se corrigieron a `[data-theme^="dark"] .convivencia-actas-container`, la forma que exige `PROMPT.md` §4 y que el COPASST ya tenia desde el 📦890. **La regla: un selector de tema con el atributo en el contenedor parece correcto y no aplica nunca — y el codigo muerto se ve igual de bien que el que aplica.** Un bloque de 13 reglas que nunca se ejecutaron no se notaba en ninguna revision: se notaba recien cuando se puso un desplegable encima y se vio el contraste real.

**La trampa: una clase se llama distinto con punto y sin punto.** La sustitucion del CSS (`.cop-dd` a `.ccv-dd`) no alcanza al marcado: en el HTML las clases van **sin punto** (`class="cop-dd cop-dd--fecha"`), y en el JS hay `classList.contains('cop-dd--fecha')`. Con solo la sustitucion con punto, el boton quedaba con las clases viejas y el CSS con las nuevas: **el estilo lo busca una clase y el codigo otra**, y nada lo dice. **La regla: al renombrar un prefijo de clases hay que cambiar las dos formas** (la del selector y la del atributo o del `classList`), y un check tiene que preguntar por la forma **con su llave** (`/\.cop-dd\s*\{/`) para no dar por bueno un mutante que conserva la cadena.

**La tercera trampa: el check del cache-bust tiene que ser del archivo que cambio.** El sello viejo `CONVIVENCIA-20260915-v1-premium` **sigue vivo** en `comite-convivencia-portal-logic.js`, que esta ronda no toco (y no debe: no cambio). Un check que buscaba "el sello viejo no aparece en index.html" se puso rojo por eso, y la respuesta correcta no era relajar el check sino **acotarlo al archivo que si cambio**. **La regla: el sello sube por archivo, no por pantalla.** Cada archivo tiene el suyo, y el de uno que no cambio se queda como estaba.

**La prueba que muerde.** `main/test-comite-convivencia-actas-pickers.js`: 86/86, con 11 mutaciones y las 11 muerden. No se queda en leer el texto: **extrae `_buildMonthGridCcv` y `_buildTimeSlotsCcv` del archivo vivo y los ejecuta** (noviembre 2026 arma 42 celdas con la semana en lunes; febrero 2026 tiene 28 dias y 2024 tiene 29; los 96 horarios van de 00:00 a 23:45 sin repetirse, en pasos de 15 minutos). Ademas comprueba que **el guardado sigue leyendo los tres IDs originales**, que el Excel **sigue escribiendo la fecha en la fila 9, el inicio en la 11 y el fin en la 12**, que la rejilla se centra **despues** de mostrar el menu (la trampa 202 de la ronda anterior) y que **no queda ningun selector con el atributo de tema en el contenedor**.

**Verificacion.** Maqueta con el CSS y el marcado REALES extraidos del archivo vivo, servida por HTTP y medida. Calendario: "Noviembre 2026", 42 dias, el 26 marcado como elegido y como hoy, botones "Limpiar" y "Hoy". Rejilla de horas: 96 casillas; en Hora Inicio hay **0 deshabilitadas** y en Hora Fin **32** (todas las anteriores a las 08:00); el `scrollTop` queda en 90 px con el Inicio en 08:00 y en 117 px con el Fin en 09:00, o sea **centrado exacto** en los dos casos. Modo oscuro en las dos rejillas **y con el formulario entero oscuro**, que antes salia blanco. Bateria: 86/86 (nuevo), 75/75 (COPASST), 47/47 (tema 890), 24/24, 51/51, 29/29, 57/57, 73/73, 13/13, 52/52. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 El modal Editar Capacitacion toma la fecha, la hora y el tipo con desplegables propios (sobre 📦1105, 2026-11-26)

**Lo que se pidio.** Replicar en el modal "Editar Capacitacion" del Programa de Capacitacion el sistema de fechas y filtros que ya tienen el Generador de Actas del COPASST (📦1104) y el del Comite de Convivencia (📦1105), en las dos casillas de **Fecha Programada** y **Hora (opcional)**. Despues, en la misma ronda, el owner pidio el mismo tratamiento para la casilla **Tipo**.

**El modelo, leido en el codigo.** El modal vive en `modules/recursos/capacitaciones/capacitaciones-view.html` (se pide por `fetch` y se inyecta en el DOM) y su logica en `capacitaciones-logic.js`. A diferencia de los dos generadores de actas, aqui **no hay hora de INICIO ni de FIN**: hay **una sola hora, y es opcional** ("Hora (opcional)"). El campo nativo ya traia su ventana: `<input type="time" id="trainingHora" min="06:00" max="20:00">`. El modal se monta en `document.body` (`_mountModalToBody()`), o sea **fuera del contenedor con scope**.

**Lo que se hizo.** En `capacitaciones-view.html` (22 493 -> 25 510 B) las dos casillas de fecha y hora ganan un wrapper `.cap-dd` (`data-cap-dd="trainingDate"` / `"trainingHora"`), un boton `.cap-dd__toggle` (icono de calendario o de reloj, mas el chevron) y un menu `.cap-dd__menu`; el `<input>` nativo queda **oculto pero intacto, con su ID**, su `required` y su `min`/`max`. En `capacitaciones-view.css` (48 067 -> 54 946 B) el bloque nuevo de los desplegables, con su parte oscura. En `capacitaciones-logic.js` (94 336 -> 116 890 B) los once metodos (`_buildMonthGridCap`, `_buildTimeSlotsCap`, `_initCapPickers`, `_abrirCap`, `_cerrarCap`, `_cerrarTodosCap`, `_actualizarLabelCap`, `_syncCapPickers`, `_pintarCalendarioCap`, `_pintarHorasCap`, `_centrarHorasCap`), el cableado (`_initCapPickers()` al montar el modal, `_syncCapPickers()` al abrirlo y al limpiar la hora) y el `removeEventListener` de los listeners de documento en `destroy()`. En `index.html` el sello: `capacitaciones-logic.js?v=CAP-20261126-v3-pickers-tipo`.

**La regla que sostiene el diseno: el input nativo sigue siendo la fuente de verdad.** `saveTraining()`, `updateTraining()` y `handleExportExcel()` leen y escriben exactamente igual que antes. **El desplegable es una vista encima del input, no un reemplazo.** El autollenado, que cambia la fecha por fuera del desplegable, necesita `_syncCapPickers()`: sin eso el boton mostraria la fecha vieja y el guardado llevaria la nueva.

**La ventana 06:00-20:00 no esta escrita en el codigo del desplegable: se LEE del input.** La rejilla de horas toma `native.min` y `native.max`, y deshabilita lo que queda por fuera. El valor que ya tiene el campo **siempre queda alcanzable**, aunque venga de una importacion fuera de la ventana. **La regla: cuando la regla de negocio ya vive en el campo, el desplegable la lee; no se duplica en dos lugares, porque dos lugares se contradicen sin que nadie lo note.**

**La diferencia con las dos rondas anteriores: la hora es OPCIONAL y no hay INICIO/FIN.** Sin celda activa no hay a donde centrar, asi que el menu se abre en la **primera casilla habilitada** (06:00), no arriba del todo sobre las casillas invalidas. Y la etiqueta de la hora vacia dice **"Sin hora"**, no "Seleccione...".

**El TIPO es el tercer desplegable, y es una LISTA, no una rejilla.** La casilla "Tipo *" era un `<select>` nativo con dos opciones ("Seguridad (SST)" = `sst`, "Medicina Preventiva (PYP)" = `pyp`). Ahora tiene su boton propio (icono de etiqueta) y su menu con las opciones **alineadas a la izquierda** (en la rejilla de horas van centradas) y con la opcion elegida resaltada. Tres cosas que hubo que respetar: (1) **las opciones se LEEN del `<select>`**, no se escriben en el desplegable: `_pintarOpcionesCap()` recorre `native.options`, asi que el menu no puede quedar desactualizado con el campo; (2) **el boton muestra el TEXTO de la opcion** ("Seguridad (SST)"), no el valor interno ("sst"): el valor es lo que se guarda, el texto es lo que se lee; (3) **si el valor que ya tiene el campo no esta en la lista, se agrega igual**, con la misma regla de las horas: el usuario tiene que poder ver lo que hay y corregirlo.

**El defecto que se encontro y se corrigio: un token de CSS que no existe hace desaparecer el borde.** El CSS de los desplegables usaba `var(--border-color)`, un token que **no esta en `shared/kair-design-tokens.css`** (el que existe es `--kair-line`). En el COPASST y el Comite de Convivencia `--border-color` si existia, porque cada uno lo define en su propio contenedor; en Capacitaciones **nadie lo define**, y el modal vive en `document.body`, fuera del contenedor. Con un token inexistente la declaracion `border: 1px solid var(--border-color)` queda **invalida en tiempo de valor calculado**: el navegador la descarta en silencio, sin error en consola, y el shorthand `border` deja sus tres partes en su valor inicial (`border-style: none`). **El boton y el menu se veian SIN BORDE.** Se corrigieron las cuatro apariciones a `var(--kair-line, #e8ebee)`. **La regla: un token que no existe no da error, borra la regla entera; y un shorthand invalido deja el estilo en su valor inicial, no en el que se queria.**

**La trampa de la maqueta: el tema del modulo va en el contenedor, no en el `html`.** Este modulo aplica el tema con `.capacitaciones-container[data-theme^="dark"]`, o sea, **el atributo va en el contenedor**. Una maqueta que solo pone `data-theme="dark"` en el `<html>` deja el contenedor con los tokens claros: el modal sale **blanco** y no se ve el defecto del token. **La regla: una maqueta hay que armarla con el atributo donde el modulo lo pone, no donde el shell lo pone** — y si la maqueta y la app se ven distintas, primero hay que sospechar de la maqueta.

**La prueba que muerde.** `main/test-capacitaciones-pickers.js`: 121/121, con 21 mutaciones y las 21 muerden. No se queda en leer el texto: **extrae `_buildMonthGridCap` y `_buildTimeSlotsCap` del archivo vivo y los ejecuta** (noviembre 2026 arma 42 celdas con la semana en lunes; febrero 2026 tiene 28 dias y 2024 tiene 29; los 96 horarios van de 00:00 a 23:45 sin repetirse, en pasos de 15 minutos). Ademas comprueba que **el guardado sigue leyendo los dos IDs originales** (`trainingDate` y `trainingHora`), que la fecha sigue siendo `required`, que la hora sigue respetando `min="06:00" max="20:00"`, que el boton de limpiar hora sigue en el modal, que **el CSS no usa un token inexistente** y que el `?v=` nuevo sube en los dos sitios (el `index.html` y el `fetch` del HTML de la vista). Para el TIPO hay trece checks mas: que el `<select>` conserve su ID y sus dos opciones, que quede oculto, que la lista se lea del nativo, que el boton muestre el texto, y que **el guardado y la edicion sigan guardando el tipo por su ID**.

**Verificacion.** Maqueta con el **CSS y el marcado REALES extraidos del archivo vivo** (no una copia a mano), servida por HTTP y medida. Calendario: "Noviembre 2026", 42 dias, el 26 marcado como elegido y como hoy, botones "Limpiar" y "Hoy". Rejilla de horas: 96 casillas, **57 habilitadas (06:00 a 20:00) y 39 deshabilitadas**, la actual (08:00) resaltada y centrada (`scrollTop` 90 px); sin hora, **no hay celda activa y el menu arranca en la primera habilitada** (06:00, `scrollTop` 35 px). Lista del tipo: 2 opciones alineadas a la izquierda, la activa resaltada, y al elegir "Medicina Preventiva (PYP)" el valor nativo queda `pyp` y el boton lo muestra. Las tres interacciones probadas de verdad: elegir una hora (06:00), limpiar con el boton (la etiqueta vuelve a "Sin hora") y elegir un dia del calendario (20/11/2026). Modo oscuro: modal `#2d3748`, menu `#384151` con borde `#4a5568`, el dia elegido con texto oscuro (legible) sobre el azul claro. Bateria: 121/121 (nuevo), 63/63 (tema 894), 86/86 (convivencia), 75/75 (COPASST), 47/47 (tema 890). Barrido amplio de los 72 tests: **68 verdes**; los 4 rojos son los **preexistentes** de las rondas anteriores. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 Los cuatro filtros de la lista de capacitaciones tambien son desplegables propios (sobre 📦1106, 2026-11-26)

**Lo que se pidio.** Despues de cerrar el modal Editar Capacitacion, el owner pidio el mismo treatment para los **cuatro filtros del toolbar** de la lista: anios, tipos, estados y meses. Los cuatro eran `<select>` nativos del sistema operativo.

**El modelo, leido en el codigo.** Los filtros viven en `capacitaciones-view.html`, dentro de un `<label class="k-filter-pill">` con el `<select>` y un `<i class="bi bi-chevron-down">` al lado (el chevron del sistema). La forma era un **pill**: `border-radius: 999px`, `padding: 0.45rem 2rem 0.45rem 0.9rem` (los 2 rem de la derecha son el espacio del chevron), `font-size: 0.8125rem`, `font-weight: 500`. El filtro de **anios se puebla por fuera**: `_populateYearFilterFromSheets()` lee las hojas del Excel, arma las `<option>` y pone `yearFilter.value = this.currentYear`.

**Lo que se hizo.** Los cuatro `<select>` pasaron a desplegables propios con el prefijo `cap-` y la variante `cap-dd--filtro`: wrapper `.cap-dd` con `data-cap-dd="yearFilter|typeFilter|statusFilter|monthFilter"`, boton `.cap-dd__toggle` (el texto + el chevron, **sin icono**, para que el pill no crezca) y menu `.cap-dd__menu`. El `<select>` nativo queda **oculto pero intacto, con su ID y sus opciones**. El `<label class="k-filter-pill">` se cambio por `<div class="k-filter-pill">`: con el `<select>` dentro de un `<label>`, el label activaba el control (que ya no se ve) y el boton de dentro podia hacer doble trabajo. El `<i class="bi bi-chevron-down">` se quito: el boton ya trae su chevron, y dos chevrons en el mismo pill se ven mal.

**La logica que hubo que generalizar: los desplegables ya no viven solo en el modal.** `_initCapPickers()` buscaba `.cap-dd` **dentro de `#trainingModal`** (porque el modal se mueve a `document.body`). Con los filtros, que viven en el `.capacitaciones-container`, ese alcance los dejaba muertos. Se cambio por `document`: ahora un solo metodo inicializa los siete desplegables (3 del modal + 4 filtros). Lo mismo con `_cerrarTodosCap()` y `_syncCapPickers()`: antes se limitaban al modal, y con los filtros un clic fuera no habria cerrado su menu. **La regla: cuando el alcance de "todos los desplegables" cambia, se cambia en los tres metodos que lo usan (inicializar, cerrar y sincronizar), no solo en el primero.**

**La trampa: un desplegable que se puebla por fuera necesita resincronizarse.** El filtro de anios no lo elige el usuario en el desplegable: lo puebla `_populateYearFilterFromSheets()` con las hojas del Excel. Sin llamar a `_syncCapPickers()` despues, el boton seguiria mostrando "Cargando anos..." con el ano ya elegido adentro. **La regla: el boton es una vista del campo, asi que cuando el campo cambia por fuera del desplegable, hay que volver a pintar el boton.** Se resincroniza en los tres caminos: al poblar los anos, al poblarlos sin hojas ("Sin anos") y al crear un programa nuevo (que cambia el valor del filtro).

**El detalle de forma: el toolbar no puede cambiar de aspecto.** El boton del filtro reproduce el pill nativo (`border-radius: 999px`, el mismo padding y el mismo tamano de letra) y el menu se separa del boton con la sombra y el borde de los otros desplegables. Las opciones van alineadas a la izquierda y el menu scrollea (`max-height: 240px`), porque el de meses tiene 13 opciones. El menu tiene `min-width: max(100%, 190px)`: con 150 px el texto "Medicina Preventiva (PYP)" se partia en dos lineas.

**La regla que se mantuvo: el `<select>` nativo sigue siendo la fuente de verdad.** `applyFilters()` sigue leyendo `typeFilter`, `statusFilter` y `monthFilter` por su ID, y el listener del filtro de anios sigue cargando el ano con `loadDataForYear(parseInt(e.target.value))`. Al elegir una opcion, el desplegable dispara el `change` del `<select>` nativo, asi que **el filtro se aplica exactamente igual que antes**.

**La prueba que muerde.** `main/test-capacitaciones-pickers.js`: 152/152, con 26 mutaciones y las 26 muerden. Para los filtros hay 25 checks mas: que los cuatro tengan su desplegable, que conserven su ID, que sus `<select>` queden ocultos, que ya no quede el chevron del sistema, que el toolbar no use `<label>`, que la inicializacion, el cierre y la resincronizacion alcancen a los filtros, que el filtro de anos resincronice su etiqueta en sus tres caminos, y que el CSS le conserve la forma de pill, el scroll y la alineacion.

**Verificacion.** Maqueta con el **toolbar REAL extraido del archivo vivo**, servida por HTTP y medida. Los cuatro pills quedan con `border-radius: 999px` y 33 px de alto, y sus `<select>` con `display: none`. El filtro de meses abre con 13 opciones y scrollea (`scrollHeight` 369 px contra `clientHeight` 252 px); el de anos, con 2026/2025/2024 y 2026 resaltado. Probadas las cuatro elecciones: Marzo deja `monthFilter = 3`, Pendiente deja `statusFilter = pending`, Medicina Preventiva (PYP) deja `typeFilter = pyp` y 2025 deja `yearFilter = 2025`, **y las cuatro disparan el `change` del `<select>` nativo**, que es lo que aplica el filtro. Modo oscuro: boton `#2d3748` con texto `#e9ecef`, menu `#2d3748` con borde `#4a5568` y la opcion activa en `#1e3a5f` con texto `#5da2ff`. Bateria: 152/152 (nuevo), 63/63 (tema 894), 86/86 (convivencia), 75/75 (COPASST). Barrido amplio de los 72 tests: **68 verdes**; los 4 rojos son los **preexistentes** de las rondas anteriores. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 Induccion y Reinduccion: los seis campos tambien son desplegables propios (2026-11-26)

**Lo que se pidio.** Despues de cerrar las dos rondas de capacitaciones (📦1106 y 📦1107), el owner pidio el mismo tratamiento para **Induccion y Reinduccion**: los **cuatro filtros del toolbar** (ano y genero del dashboard, ano y estado del registro) y, en el **modal Editar induccion**, el **genero** y la **fecha de la induccion**. Los seis eran controles del sistema operativo.

**El modelo, leido en el codigo.** El modulo es `modules/recursos/inducciones/` y se inyecta en el DOM (no es un iframe): `render()` hace `fetch("./modules/recursos/inducciones/inducciones-view.html?v=" + INDUC_TOKEN)` y monta `_bindEvents()` a los 100 ms. Los `<select>` del toolbar (`d-anio`, `d-genero`, `f-anio`, `f-estado`), el `<select id="ind-genero">` y el `<input type="date" id="ind-fecha">` del modal. El CSS esta scopeado bajo `.inducciones-container` y el modulo define sus **propios tokens** en ese bloque (`--kair-surface`, `--kair-border`, `--kair-radius-sm`, `--kair-shadow-pop`, `--kair-t`, `--kair-blue-soft`, `--kair-blue-text`, `--kair-text-3`, `--kair-red-soft`): **todos existen**, verificados en el archivo (no estan en `shared/kair-design-tokens.css`, pero si en el bloque del modulo).

**Lo que se hizo.** Los seis campos pasaron a desplegables propios con el prefijo `ind-`: wrapper `.ind-dd` con `data-ind-dd`, boton `.ind-dd__toggle` (el texto + el chevron) y menu `.ind-dd__menu`, con las variantes `ind-dd--filtro` (los cuatro del toolbar), `ind-dd--lista` (el genero del modal) e `ind-dd--fecha` (la fecha). Los nativos quedan **ocultos pero intactos, con su ID y sus opciones**. La logica nueva son nueve metodos: `_buildMonthGridInd`, `_initIndPickers`, `_abrirInd`, `_cerrarInd`, `_cerrarTodosInd`, `_actualizarLabelInd`, `_syncIndPickers`, `_pintarCalendarioInd` y `_pintarOpcionesInd`. El sello subio a `INDUCCIONES-20261126-v23-pickers` en los **tres** sitios donde se pide un archivo del modulo: el `index.html` (el JS), el `fetch` del HTML de la vista y **el link del CSS dentro del propio HTML**.

**El detalle que casi se pasa: el sello del CSS va en su propio link.** El CSS de este modulo **no se carga desde `index.html`**: lo pide el `<link>` que esta dentro de `inducciones-view.html`. Por eso el sello se sube en los tres sitios y no en dos. (En las rondas de capacitaciones el link del CSS quedo con el sello viejo aunque el CSS si cambio: es un defecto preexistente de 📦1106/📦1107, no de esta ronda.)

**La trampa: un desplegable que se puebla POR FUERA necesita resincronizarse.** `populateAnios()` arma las `<option>` de `#d-anio` y `#f-anio` **por codigo** (lee los anos de los datos y les agrega un "Todos"). Sin volver a pintar el boton, se veria el texto inicial mientras el filtro filtra por 2026. **La regla: el boton es una vista del campo; todo lo que cambie el valor del campo por fuera tiene que volver a pintar el boton.** Se resincroniza en los cinco caminos: `populateAnios()`, `setAnio()`, `clearRegistroFilters()`, el boton "Ver reprobados" y la apertura del modal.

**La trampa que se encontro midiendo: un menu dentro de un scroller se RECORTA.** El cuerpo del modal (`.kair-modal__body`) tiene `overflow-y: auto` y el calendario mide **306 px** de alto. Un menu `position: absolute` dentro de un scroller **se recorta**: medido, solo se veian **202 px** y los botones "Limpiar" y "Hoy" quedaban **fuera de la pantalla**, sin error en consola. La correccion: cuando el menu **no cabe ni abajo ni arriba** dentro de su scroller, se **suelta** (`position: fixed`) y se mide contra la **ventana**, que es donde esta el espacio de verdad. Ademas el **scroll cierra los menus** (como los desplegables nativos), porque un menu suelto se quedaria pegado a un punto que ya no existe.

**La regla que se mantuvo: el campo nativo sigue siendo la fuente de verdad.** `setAnio()`, `clearRegistroFilters()`, `populateAnios()`, `openIndModal()` y `_onSubmit()` siguen leyendo los seis IDs. Al elegir una opcion, el desplegable dispara el `change` del campo nativo, asi que **el filtro se aplica y el guardado se comportan exactamente igual que antes**. `destroy()` tambien suelta los listeners globales de los desplegables (si no, se acumulan cada vez que el owner entra y sale del modulo).

**La prueba que muerde.** `main/test-inducciones-pickers.js`: **170/170**, con **41 mutaciones y las 41 muerden**. No se queda en leer el texto: **extrae `_buildMonthGridInd` del archivo vivo y lo ejecuta** (noviembre 2026 arma 42 celdas con la semana en lunes; febrero 2026 tiene 28 dias y 2024 tiene 29). Ademas comprueba que **el guardado sigue leyendo el genero y la fecha por su ID**, que el modal sigue llenandolos, que el filtro de anos se sigue pueblando por codigo, que **el borde de error se ve en el BOTON** (con el nativo oculto, el borde rojo del wrapper ya no se veia) y que el `?v=` nuevo sube en los tres sitios. Los dos tests que fijaban el sello viejo se actualizaron: **87/87** (premium-v2) y **70/70** (modal-1093).

**Verificacion.** Maqueta con el **modulo REAL** (el JS y el HTML vivos), datos falsos por IPC, servida por HTTP. Los seis desplegables existen con el valor correcto: el filtro de ano muestra "2026" y el de genero "Todos". Probadas las cuatro elecciones del toolbar: **Mujeres** deja `genero = M` y el conteo del dashboard baja de 14 a 7; **2025** deja `anio = 2025`, el conteo baja a 2 y **sincroniza el filtro de ano del registro**; **Reprobados** deja `estado = REPROBADO` y aparece el boton "Limpiar". En el modal: el genero abre con **"Hombre"** (el valor del registro) y cambiarlo deja `M`; el calendario abre en **"Septiembre 2026"** con 42 celdas, 30 del mes, el dia 9 marcado y el pie "Limpiar"/"Hoy" **visible completo** despues de corregir el recorte. Elegir el dia 15 deja `2026-09-15`, "Hoy" deja `2026-11-26` y "Limpiar" deja el campo vacio. **El contrato de guardado, medido**: al guardar con valores tomados del desplegable, el registro quedo con `fecha = 2026-11-20`, `genero = M` y `puntaje = 21`: **lo que se ve es lo que se guarda**. Con el genero y la fecha vacios, el modal **no cierra** y los dos wrappers quedan en error, con el **borde rojo en el boton** (`rgb(218, 85, 99)`, que es `--kair-red`). Modo oscuro: este modulo **no tiene bloque de tema propio** (define sus tokens y no cambia con el tema) y el desplegable se verifico **identico a las tarjetas y a los KPIs** del modulo, en claro y en oscuro. Bateria: 170/170 (nuevo), 87/87 (premium-v2), 70/70 (modal-1093). Barrido amplio de los 72 tests: **68 verdes**; los 4 rojos son los **preexistentes** de las rondas anteriores. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 Sidebar de dos niveles: primero las secciones, despues sus modulos (2026-11-27)

**Lo que se pidio.** El menu lateral era una lista larga y plana: los siete apartados de seguridad, luego Gestion Humana, todo seguido y sin orden por tema. Se pidio un menu de dos pisos: al abrir la app (o al elegir empresa) se ven solo dos puertas ("Seguridad y Salud en el Trabajo" y "Gestion Humana") y al tocar una se abren solo sus modulos, con una flecha para volver a las dos.

**Como quedo.** `createSidebarButtons()` en `renderer.js` ahora tiene dos vistas posibles. Las secciones viven en una constante **nueva**, al lado de `SIDEBAR_BUTTONS`: `SIDEBAR_SECCIONES` (`sst` con sus siete modulos, `gh` con el suyo). El estado son dos variables del modulo: `_sidebarSeccion` (en que seccion estas; `null` = raiz) y `_sidebarFiltro` (los modulos que la empresa abierta tiene permitidos). En la **raiz**: el titulo "MODULOS DEL SISTEMA" y las dos tarjetas de seccion. Dentro de una **seccion**: el nombre de la seccion con una flecha izquierda y los modulos de esa seccion. "Salir" siempre al final, con su separador. Nunca se ven las dos secciones a la vez.

**La regla que hace que funcione: el filtro de la empresa se acuerda.** `_sidebarFiltro` guarda los modulos permitidos de la empresa abierta y se vuelve a usar en cada reconstruccion del menu: la flecha y el clic de la tarjeta rearman con `createSidebarButtons(_sidebarFiltro)`, no a secas. Si se rearmara sin filtro, al volver de una seccion aparecerian modulos que la empresa no tiene.

**Los seis caminos que rearman el menu.** `initializeApp()` (raiz), el clic de la tarjeta de seccion (entra), la flecha (vuelve a la raiz), el cambio de empresa (raiz, con el filtro nuevo), el respaldo por error del cambio de empresa (raiz) y el cierre de sesion (raiz). `showHomePage()` NO rearma el menu: por eso **Home no reinicia el sidebar** y seguis viendo los modulos de la seccion en la que estabas.

**La regla: una seccion sin modulos no puede quedar muda.** Si el filtro de la empresa dejo a una seccion sin ningun modulo visible, esa seccion no se pinta y el menu vuelve a la raiz, en vez de mostrar un encabezado con flecha y nada debajo. Y como el estado y la vista quedan sincronizados, no reaparece sola mas tarde.

**La hoja.** `shared/kair-sidebar.css` (LF puro) gana tres reglas: la tarjeta de seccion deja el titulo en dos lineas sin puntos suspensivos (el nombre "Seguridad y Salud en el Trabajo" es largo), el encabezado con flecha y el boton de vuelta. Sin colores nuevos: solo tokens que ya existen (`--kair-radius-control`, `--kair-muted`, `--kair-blue`, `--kair-soft`, `--kair-transition`).

**El detalle chico: los iconos NO estan en `renderer.js`.** `SIDEBAR_ICONS` vive en `shared/sidebar-icons.js` (se expone en `window` para los homes); el SVG de la flecha si va inline en `renderer.js`. Quien arme una maqueta tiene que leer los iconos de su archivo, no del renderer.

**La trampa que se encontro de paso, en el test de otro paquete.** `test-sidebar-tonos-884.js` tenia una mutacion anclada al token viejo literal (`?v=SIDEBAR-20261014-dark-tokens884`): al bumpear el sello del CSS la mutacion dejo de morder (buscaba un texto que ya no estaba) y el test daba verde sin comprobar nada. Se arreglo con una **regex** (`?v=[^"]+`), que sigue mordiendo en cada bumpeo.

**La prueba.** `main/test-sidebar-secciones.js`: **33/33**. No mira el texto: recorta la funcion real (`SIDEBAR_BUTTONS`, `SIDEBAR_SECCIONES`, `SIDEBAR_ICONS` y `createSidebarButtons`) del archivo vivo y la ejecuta en un `vm` con un DOM minimo, y juzga lo que el menu de verdad pinta. Los otros dos del sidebar siguen verdes: **14/14** (843) y **82/82** (884).

**Verificacion visual.** Maqueta con el marcado que produce la funcion real y las hojas reales de la app (`styles.css`, tokens, componentes y `kair-sidebar.css`). Cinco paneles: raiz, SST y GH en claro; raiz y SST en oscuro. Medido: el titulo largo de la seccion baja a dos lineas sin cortarse; dentro de la seccion el titulo es el de la seccion con la flecha a la izquierda; los siete modulos salen en su orden y "Salir" queda al final con su separador. Lo que NO se verifico: la revision dentro de la app real, porque manejar la app de Electron pide `electron-playwright-cli`, que no esta en el PATH de esta maquina (ni `npx`), y hacerlo pediria instalar paquetes.

**Bateria.** 33/33 (nuevo), 14/14 (843), 82/82 (884). Barrido amplio de los 72 tests: **68 verdes**; los 4 rojos son los preexistentes de las rondas anteriores. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 Editor de datos del documento (GPEditor v1.1): Gestion Humana corrige los datos antes de exportar o mandar a firma (2026-11-27)

**Lo que se pidio.** En el flujo de firma electronica faltaba un paso: el documento se generaba y se mandaba a firma, pero nadie podia revisar ni corregir los datos del trabajador ni cambiar textos sueltos del documento. Se integro el "GPEditor v1.1" de la guia y la demo, empezando por la plantilla de contrato.

**De donde salio el codigo.** La guia (`GUIA_IMPLEMENTACION_DETALLADA.pdf`, 18 paginas) y la demo (`index (2).html`, 7081 lineas) traen el componente real: el CSS en las lineas 2278-2763, el modulo JS en 6216-6606 y el componente parcheado en 2932-6214. El diff contra el archivo del repo dio **142 inserciones y 0 borradores**: los 5 puntos de anclaje de la guia coinciden 1:1 con el codigo de la app. El modulo y su CSS se instalaron **verbatim**; lo unico que se le anadio fue el aviso del render.

**El hallazgo que define el diseno (leido en los PDF reales, no supuesto).** Las plantillas que sube la empresa son **formularios en blanco** ("NOMBRES:", "APELLIDOS:", "No. CEDULA:") y sus textos estan escritos con fuentes **Identity-H (CID)**: dentro del PDF no hay letras, hay **codigos de glifo**. Parchear ese texto es imposible sin la tabla de conversion. Lo que si se puede es saber **donde** esta cada etiqueta (pdf.js lee la capa de texto y da la posicion exacta) y **superponer** el valor encima, al lado de la etiqueta. Por eso el motor **no reescribe** la plantilla: la dibuja encima.

**El motor (nuevo: `main/gh-render-plantilla.js`).** (1) **pdf.js** ubica la etiqueta en la capa de texto; (2) **pdf-lib** dibuja el valor encima con Helvetica; (3) **verifica**: vuelve a leer el PDF resultante y comprueba que el valor quedo dentro. Lo que no se verifica **se reporta**, nunca en silencio. Para los **reemplazos de texto libre** tapa el texto viejo y escribe el nuevo en su lugar. El mapa de etiquetas por tipo (`main/gh-plantilla-campos.js`) es **dato, no codigo**: hay varias candidatas por campo y gana la que se encuentre; si la plantilla usa otra palabra, se agrega al final de la lista del campo sin tocar nada mas.

**El cableado (5 insertos en `firma-electronica/index.js`, 142 lineas).** El boton "Editar datos" en el expediente, la delegacion del clic, la **apertura automatica** al generar el documento, los metodos `_ensureEditorAssets` (carga el CSS y el JS del editor por ruta) y `_abrirEditorDatos`, y el guard de Escape (el editor es la capa superior). Del lado del backend, `gh:update-documento` paso a **async**: antes de responder aplica los datos al archivo y **devuelve el reporte del render** (`render`), que el editor muestra como aviso ("Datos guardados, con avisos") cuando algo no quedo verificado. Si el render falla, **el guardado NO se pierde**: la edicion queda guardada y el error vuelve en el reporte.

**La regla que evita el efecto acumulativo.** Se renderiza **siempre desde la plantilla original**, nunca desde el archivo ya renderizado (si no, cada guardado pondria los valores dos veces). Al crear el documento se deja una **copia pristine** de la plantilla (`<id>-plantilla<ext>`); para documentos anteriores sin esa copia, se busca la plantilla por empresa+tipo+nombre.

**Los tres fallos que destapo la verificacion visual (y que el test NO veia).** El motor aplicaba los 9 datos y el test daba verde ("el PDF trae el nombre del trabajador"), pero al **mirar el PDF** los valores caian en cualquier parte de la pagina. Eran tres fallos de verdad: (1) **la coordenada vertical estaba invertida**: el motor restaba `altura - y` creyendo que pdf.js mide desde arriba, pero pdf.js y pdf-lib miden **los dos desde abajo**, asi que el `y` de la etiqueta se usa tal cual; (2) **la etiqueta se ganaba por la primera coincidencia de abajo hacia arriba**: una clausula del cuerpo que mencionaba "el SALARIO MENSUAL pactado" le ganaba al campo "SALARIO MENSUAL:"; ahora gana la coincidencia mas fuerte (linea corta que **termina** en la etiqueta); (3) **el reemplazo de texto libre tapaba la linea entera** (en un contrato, eso es perder texto): ahora tapa **solo la frase buscada**, con el ancho medido con las metricas de la fuente y calibrado con el ancho real del item.

**La prueba.** `main/test-plantillas-editar.js`: **52/52**. La plantilla de prueba ahora es **realista** (los campos en filas y una clausula del cuerpo que menciona SEDE y SALARIO MENSUAL), porque con todas las etiquetas en una sola linea el fallo se escondia. Checks nuevos: **4q** (cada valor queda en la **misma linea base** que su etiqueta), **4p** (pdf.js recibe las fuentes estandar; sin eso avisa y puede no leer bien lo que el motor escribe) y **4r** (el reemplazo cae **en la frase**, con el resto de la linea intacto). **El check 4q tiene dientes**: se rompio el motor a proposito (volviendo a invertir la coordenada) y el test bajo a **49/50** con ese check en rojo; el archivo se restauro byte a byte y volvio a **50/50**.

**La verificacion visual.** Dos maquetas autocontenidas, hechas con el **CSS y el JS reales** y capturadas con el propio Electron: (a) el editor, con los 9 campos, el campo editado marcado ("editado") con su boton de volver, los filtros, los reemplazos de texto y los tres botones del pie; (b) la **plantilla en blanco contra el documento con los datos**, dibujados con pdf.js: los 9 valores quedan **al lado de su etiqueta**, la clausula conserva sus menciones a SEDE y SALARIO MENSUAL, y el reemplazo deja el resto de la linea vivo.

**Lo que NO se pudo verificar.** (1) La revision **dentro de la app real**: la maqueta usa el modulo y el CSS reales, pero no es la app corriendo. (2) La **plantilla de contrato real** (`contrato-base-2026.pdf`) no esta en esta maquina: en la app hay una sola plantilla viva (`autorizacion_datos`) y un solo documento, asi que el mapa del tipo `contrato` es **provisional** y se ajusta en `main/gh-plantilla-campos.js` (un archivo, sin tocar codigo). (3) El **asar**: `pdfjs-dist` se cargo con `require()` de un `.mjs` y se anadio a `asarUnpack`, pero **no se probo en un build empaquetado real**.

**Bateria.** 52/52 (nuevo), 209/209 (bridge de Gestion Humana). Barrido amplio de los 73 tests: **69 verdes**; los 4 rojos son los **preexistentes** (3 checks del link de Google Fonts y `tools/lab/test-evaluacion-inicial-v2.js`). Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 Piloto de mejora visual de las cards (modulo Recursos): el hero no se toca (2026-11-27)

**Lo que se pidio.** Una mejora visual general para las cards, con un diseno de referencia (rotulo, numero grande, badge de color, curva de tendencia y pie con flecha), probada primero en **Recursos** y **solo en las cards: el hero no se toca**.

**Donde viven las cards de Recursos.** `modules/recursos/recursos-home.js`: el strip es `renderMainArea()` -> un `<section class="kair-health">` con el hero (`.kair-hero-card`) y **3 metric cards** que salen de `renderMetricCard()`. La clase `.kair-metric-card` vive en `shared/kair-components.css` y la usan **7 modulos**.

**La decision que define la ronda: el piloto va con SCOPE, no tocando la clase compartida.** Editar `.kair-metric-card` en el archivo compartido habria movido las cards de los otros seis modulos y roto tres cosas blindadas: el **esqueleto** (se alinea con las medidas reales por `--ks-kpi-*`), el **patron de la card** de 4 piezas (`main/test-presupuesto-barras-avance.js`) y el **contrato de medidas** (`main/test-skeleton-encaje.js`). El piloto se metio con una clase nueva de scope, `.kair-recursos-home`, puesta en el contenedor del home de Recursos: **las cards de los demas modulos no se mueven**, y si el owner aprueba el diseno, el siguiente paso es llevar el mismo bloque al scope de cada modulo.

**La anatomia nueva.** Rotulo (igual) · **valor grande + badge de color** · bajada (igual) · **curva de los ultimos 12 meses** · **pie con la flecha al submodulo**. La **barra de progreso sale**: su dato (el % de cumplimiento) lo carga ahora el badge, y la curva le da la dimension que la barra no tenia.

**El badge dice lo que FALTA.** "108 / 108" ya dice que el 100 % esta listo, asi que el badge pone **"Al dia"**; "2 / 19" pone **"17 pendientes"**; "93.0 %" pone **"7.0 % sin ejecutar"**. El color sale del mismo semaforo de siempre (verde >= 70, ambar >= 40, rojo por debajo) y el tono lo toma el estado real de la card.

**La curva es dato de verdad.** Sale de las series mensuales que ya traia el modulo: `inducciones.mensual`, `capacitaciones.mensual.realizadas` y `presupuestoData.ejecutado`. Es **SVG nativo** (design_system 5.8, sin Chart.js), con area degradada, curva suave y punto final. **Sin dato no hay curva**: se dibuja una linea de puntos, nunca un invento.

**El pie lleva al submodulo y respeta el rol.** "Ver detalle" llama a `handleSubmoduleClick()`, pero **solo sale si el submodulo esta en la lista**, que ya viene filtrada por rol y por empresa.

**Las tres reglas del repo que hubo que respetar.** (1) **Nada de `preserveAspectRatio="none"`**: estira el dibujo y el punto final se volvia un ovalo; la curva escala **uniforme** (`viewBox` 200x34 + `width:100%` + `height:auto`). (2) **Los colores del piloto salen de tokens**, asi que **el modo oscuro sale solo** y no queda ningun color fijo que auditar. (3) **El esqueleto se alinea con el alto real** de la card nueva (`--ks-kpi-minh`).

**La prueba.** `main/test-recursos-cards-v2.js`: **28/28**. No mira texto: **recorta la clase real del modulo y la ejecuta en un `vm`** con un DOM minimo, y juzga el HTML que produce de verdad. Cubre que el hero quedo intacto, la anatomia nueva, que la curva sale de los 12 puntos de la serie y que **sin dato no inventa curva**, que el pie respeta el rol, que las reglas van con scope, que **no hay ni un color fijo**, que el esqueleto y la card miden lo mismo, y el cache-bust. Tres checks son de **mordida**: se rompe el piloto a proposito y se exige que los checks se caigan.

**La verificacion visual.** Maqueta **autocontenida** con el **JS y el CSS reales**, renderizada con **el home real de Recursos** (hero incluido) y datos de ejemplo, capturada con el propio Electron: **en claro y en oscuro**.

**Lo que NO se verifico.** La revision **dentro de la app real** (la maqueta usa los archivos reales, pero no es la app corriendo) y los **otros seis modulos**, que no se tocaron: el piloto es de Recursos, a proposito, hasta que el owner apruebe el diseno.

**Bateria.** 28/28 (nuevo), 29/29 (encaje del esqueleto), 14/14 (patron de la card), 109/109 (tokens y tema), 20/20 (graficos que no se deforman). Barrido amplio de los 74 tests: **70 verdes**; los 4 rojos son los **preexistentes**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.
## 📦 La card dentro de card (modulo Recursos): la aclaracion del owner (2026-11-27)

**Lo que se aclaro.** En la imagen de referencia no es una sola tarjeta: es **una tarjeta externa con un tono distinto que contiene una tarjeta interna blanca**, y el **"Ver detalle" va en la parte inferior de la externa**. La primera maqueta habia metido todo en una sola tarjeta blanca: el diseno estaba, pero la estructura no.

**Lo que se midio, no lo que se supuso.** La imagen se midio pixel a pixel (436 x 297): el fondo de la externa da **#f2f2f2**, la interna **#ffffff**, el texto del pie gris **#6f6f6f** y la flecha **#838383**. La lectura del owner quedo confirmada por los numeros, no por el ojo.

**El cambio en el codigo (solo `modules/recursos/recursos-home.js`).** La **externa** toma el tono suave (`--kair-soft`) y envuelve a la **interna**, que es la blanca (`--kair-card`) y lleva el diseno (rotulo, valor + badge, bajada y curva), con su propio borde (`--kair-line`) y su propio radio (`--kair-radius-card` menos 6 px). El **pie** vive en la externa: su borde superior cruza a todo el ancho de la externa y el texto queda alineado con el rotulo de la interna. La curva **bajo al fondo** de la interna (`margin-top: auto`) para que las tres cards alineen su curva abajo, y se le agrego la **guia vertical punteada** del ultimo punto, que es el detalle de la referencia.

**Por que los tonos salen de tokens y no de los medidos.** El #f2f2f2 medido es casi el `--kair-soft` del sistema (#f3f6f6), asi que se usa el token: el **modo oscuro se invierte solo** y la jerarquia se mantiene (en oscuro la externa queda #2f3a4d y la interna #384151, es decir, la de arriba mas clara). Poner el #f2f2f2 fijo habria sido un color quemado que no se invierte.

**La prueba crecio.** `main/test-recursos-cards-v2.js` paso de **28 a 35 checks**: los nuevos miran que el diseno vive dentro de la interna, que el pie queda fuera (despues de que la interna se cierre), que la externa usa el tono suave y la interna el color de card, que la interna tiene borde y radio propios, que el pie se apoya en la externa, que la curva trae la guia punteada, y **una mordida nueva**: si la interna desaparece del markup, el check tiene que caerse.

**Bateria.** 35/35 (nuevo), 29/29 (encaje del esqueleto), 20/20 (graficos que no se deforman), 14/14 (patron de la card), 109/109 (tokens y tema). Barrido de caracteres no latinos y de fin de linea: **0 problemas**.
## 📦 Las 4 rojas del barrido: una ruta movida y tres checks viejos de Google Fonts (2026-11-27)

**Lo que eran.** Las 4 rojas del barrido amplio no eran fallos de la app: eran **checks viejos que el proyecto ya habia dejado atras**. Se verificaron una por una antes de tocar nada.

**La ENOENT: el test apuntaba a una carpeta que no existe.** `tools/lab/test-evaluacion-inicial-v2.js` calculaba la raiz con `path.join(__dirname, '..')`, o sea `sgsst-electron-app/tools`, y de ahi buscaba `tools/modules/gestion-integral/evaluacion-inicial-sg-sst/`. **El modulo si existe**, pero vive en `sgsst-electron-app/modules/gestion-integral/evaluacion-inicial-sg-sst/` (con su `index.html`, su `evaluacion-inicial-view.css` y su `evaluacion-inicial-view.js`): lo que estaba mal era **un nivel de la ruta** en el test. La correccion es una linea (`'..', '..'`, como hacen los otros tests) y el modulo da **64/64**.

**Las 3 de Google Fonts: el check pedia algo que la app ya no hace.** Los tres modulos (Reportes de accidentes, Perfiles de cargo y Profesio-grama, e Investigacion de accidentes) cargan las fuentes **locales**: `<link rel="stylesheet" href="../../../assets/css/google-fonts.css">`, con los `.woff2` dentro del repo (`assets/fonts/google/`). Los checks seguian exigiendo el `<link>` de `fonts.googleapis.com`, o sea, el estado anterior a la mudanza a fuentes locales. **La solucion no es devolver el CDN**: la app tiene que trabajar sin internet (el cliente no siempre tiene red), y el proyecto ya trae DM Sans (400/500/600/700) y Manrope (500/600/700/800) en local, exactamente los pesos que los checks pedian.

**Que se reescribio (solo tests, la app no se toca).** Cada check de fuentes ahora exige el contrato que hoy vale: (1) que el modulo cargue la hoja local, (2) que **no** haya link al CDN, (3) que la hoja local declare las familias con los pesos que el modulo usa, y (4) el check nuevo: que **los `.woff2` que la hoja referencia existan en disco**. Con el CDN, un archivo que faltaba no se notaba; con fuente local, la app se queda sin tipografia y nadie se entera.

**Resultado.** 64/64 (evaluacion inicial), 48/48 (reportes de accidentes), 40/40 (profesiograma), 43/43 (investigacion de accidentes). Barrido amplio: **74 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.
## 📦 Prueba en vivo de las fuentes: las tipografias NO estaban rotas (2026-11-27)

**La pregunta que quedaba abierta.** Quedaba probar, con la app corriendo y no solo leyendo el codigo, que las fuentes de los tres modulos (Reportes de accidentes, Perfiles de cargo y Profesio-grama, e Investigacion de accidentes) **se cargan y de verdad se usan**, y que la app **no pide nada a internet**. Se hizo con el propio Electron, abriendo las tres vistas y midiendo dentro del navegador.

**El resultado.** En los tres modulos: **Manrope 600 y 700 cargadas**, **DM Sans 400 y 700 cargadas**, **una** hoja local (`assets/css/google-fonts.css`) por vista y **cero peticiones a internet**. Y la prueba de que no es la tipografia de maquina: el mismo texto midio **577 px con Manrope** y **562 px con DM Sans**, contra **616 px** con `monospace`; si fuera el fallback daria el mismo ancho.

**El tropiezo que hizo que la primera medicion mintiera.** La primera vez dio "Manrope no cargada" y el mismo ancho que el fallback. No era un problema de la app: `canvas.measureText()` **no espera** a que la fuente termine de cargar, asi que midio la tipografia de maquina. La medicion honesta primero **carga** las familias (`document.fonts.load(...)`) y **espera**, y recien ahi mide. Una prueba que mide sin esperar esta midiendo el camino rapido, no la app.

**Dos detalles de operacion que se comieron un rato.** (1) Los procesos de Electron de una corrida anterior **se quedaron vivos** y el arranque siguiente no imprimia nada: hay que cerrarlos antes de relanzar. (2) Con un `userData` propio, dos corridas no se pelean por el bloqueo del perfil.

**Lo que queda instalado.** Los tres tests de fuentes exigen el contrato vigente (hoja local + sin CDN + familias con los pesos que usa el modulo) y que **los `.woff2` referenciados existan en disco**. La prueba en vivo de esta actualizacion confirmo que ese contrato se cumple en la app real.
## 📦 Cards de Induccion y Reinduccion: el mismo diseno de card dentro de card (2026-11-27)

**Lo que se pidio.** Llevar a las **4 cards de indicadores del dashboard de Induccion y Reinduccion** el mismo diseno que quedo en Recursos: la **card dentro de card**, **sin tocar el hero**.

**Lo que se encontro (leido, no supuesto).** El modulo `modules/recursos/inducciones/` tiene un **dialecto propio**: su CSS (`inducciones-view.css`) esta **scopeado bajo `.inducciones-container`** y define sus **propios tokens** (`--kair-surface`, `--kair-track`, `--kair-border`, `--kair-green`, `--kair-red`, `--kair-amber`, `--kair-blue`, `--kair-radius-lg`...). O sea: **tocar su `.kair-kpi` no toca los demas modulos**, aunque `.kair-kpi` sea una clase que usan 45 archivos (cada modulo tiene la suya). Las 4 cards usaban rotulo + chip arriba, valor grande, bajada y **barra de progreso** (2 de las 4).

**El hero no se toco.** Ni una linea de su markup ni de su CSS: el test lo verifica (que el bloque del hero no gane la card nueva, y que el CSS del piloto no mentione el hero).

**Que cambio.**
1. La **externa** toma el tono suave (`--kair-track`) y envuelve a la **interna** (blanca, `--kair-surface`), que es la que lleva el diseno: rotulo, **valor + chip** (el chip baja a la fila del numero, como en la referencia), bajada y **curva**.
2. La **barra de progreso sale**: su dato (el %) ya estaba en el chip, y la curva le da la dimension del tiempo.
3. **Curvas con dato real** de los 12 meses del filtro: Total = inducciones del mes, Aprobadas = aprobadas del mes, Reprobadas = reprobadas del mes, Promedio = **promedio de puntaje del mes** (este ultimo se calculo: `prom` en `computeMetrics()`; sin el la curva seria inventada).
4. El **pie "Ver detalle"** vive en la externa: lleva al **Registro** y, en las cards de Aprobadas y Reprobasas, deja el filtro puesto (igual que hace el boton del hero). El desplegable de estado se **resincroniza** (`_syncIndPickers()`), que es la trampa 210.
5. La **escala del promedio** es la real (0 a 22 puntos), no la relativa: asi se ve que el promedio esta alto, y no solo que "se movio".

**Un detalle que se vio en la captura.** El **halo del punto final** se salia de la card blanca (el margen lateral del dibujo era menor que el halo): el `PADX` de la curva paso de 4 a 8. Se vio mirando la captura, no leyendo el codigo.

**La prueba.** `main/test-inducciones-cards-v2.js`: **38/38**. No mira texto: **recorta la logica real del modulo y la ejecuta en un `vm`** con un DOM minimo, y juzga el SVG que produce. Lo que mira: que el hero quede intacto, que las 4 cards tengan la estructura nueva, que **la curva de cada card sea la serie que le toca** (compara punto por punto las 12 contra la geometria esperada), que **sin dato no haya curva**, que la barra se fue, que el pie lleve al registro con su filtro, que los colores salgan de tokens, que el CSS siga scopeado, los sellos, y **5 mordidas**.

**Los sellos.** El modulo tiene su sello en **tres sitios**: `INDUC_TOKEN` (la logica), el `<link>` del CSS dentro de `inducciones-view.html` y el `<script>` en `index.html`. Subio a `INDUCCIONES-20261127-v24-cards` en los tres, y los tests que anclaban el sello viejo (`test-inducciones-premium-v2.js`, `test-inducciones-modal-1093.js`, `test-inducciones-pickers.js`) se actualizaron en la misma ronda.

**Lo que NO se cambio.** El hero. Las graficas. La tabla. Y el **modo oscuro**: este modulo **no tiene bloque de tema propio** (sus tokens son suyos y son claros), asi que las cards quedan claras como todo el modulo, eso es de antes, no de esta ronda.

**Bateria.** 38/38 (nuevo), 87/87 (premium v2 del modulo), 170/170 (desplegables), 70/70 (modal), 62/62 (tema), 20/20 (graficos), 29/29 (esqueleto), 35/35 (cards de Recursos), 109/109 (tokens).

## 📦 Cards de Presupuesto: la card dentro de card en el modulo 1.1.3 (2026-11-28)

**Lo que se pidio.** Llevar a las **3 cards de metricas de la vista de gestion de presupuesto** (`modules/recursos/presupuesto/presupuesto-gestion.html`) el mismo diseno que quedo en Recursos (📦1113) e Inducciones (📦1114): la **card dentro de card**, **sin tocar el hero**.

**Lo que se encontro (leido, no supuesto).** Esta vista es un **archivo unico** con el CSS y el JS dentro (69 KB), y se carga como **iframe** desde `presupuesto-logic.js:39`. El dato real no es el que se suponia: cada partida tiene `asignacion` (el total del ano) y **12 columnas de mes** que son la **ejecucion mes a mes** (al editar un mes, el acumulado se recalcula como la suma de los meses). El **plan mensual NO existe**: hay un solo total anual, asi que una curva "planeado" seria inventada. Las series que SI se pueden dibujar son: lo ejecutado por mes, lo ejecutado acumulado y el saldo acumulado.

**El hero no se toco.** Ni una linea: sigue con su `.kair-hero-card`, su `pres-hero-score` y su `id="totalArl"`. El test lo verifica (que al hero no le colguen curva, chip, pie ni barra).

**Que cambio.**
1. La **externa** toma el tono suave (`--kair-soft`) y envuelve a la **interna** (blanca, `--kair-card`), que lleva el diseno: rotulo, **valor + chip**, bajada y **curva**.
2. La **barra de progreso sale** y su dato (el %) pasa al **chip**: "Plan anual" (tono neutro) en el total, el % con el **semaforo** (verde/ambar/rojo) en el ejecutado, y el % en tono neutro en el saldo.
3. Entra la **curva de 12 meses** con dato real: total = ritmo de ejecucion mes a mes, ejecutado = acumulado mes a mes, saldo = lo que queda por ejecutar.
4. El **pie "Ver detalle →"** vive en la externa: baja a la tabla de partidas y **resalta la columna** que le toca (la asignada, la ejecutada, o las dos del saldo). Es navegacion interna: **no hace `postMessage`**.
5. El **ambito es propio** (`.kair-presupuesto-strip`): la clase compartida `.kair-metric-card` la usan 7 modulos y aqui no se toca.

**La curva se recorta al ultimo mes con ejecucion.** Los meses que todavia no llegan no son un dato: dibujarlos en 0 hacia que la curva se cayera al piso y se leia como un colapso del presupuesto. Ahora la curva muestra el avance real y termina con su punto final.

**El tropiezo que casi se va (y se vio en la captura).** Al reemplazar el bloque de CSS por un rango de lineas, la busqueda del ancla **se comio la regla del grid** del strip (`display: grid; grid-template-columns: 1.25fr repeat(3, 1fr)`): el hero y las 3 cards se apilaron en una sola columna. **Ningun test lo vio** (nadie miraba el grid): se vio mirando la captura. La regla se devolvio y quedo un check que la vigila.

**La prueba.** `main/test-presupuesto-cards-v2.js`: **42/42** + **9 mordidas**. No mira texto: **recorta el script en linea de la vista y lo ejecuta en un `vm`** con un DOM minimo, y juzga lo que produce (los chips, el semaforo, las 3 curvas, el recorte). Lo que mira: la estructura de card dentro de card, que las barras se fueron, los ids unicos, el semaforo (>=70 verde, >=40 ambar, <40 rojo), que el hero quedo intacto, que la curva escala uniforme y no se estira, el ambito propio, cero colores fijos, que el pie no habla con el padre, el sello, y **9 mordidas** (quitar el ambito, meter un color fijo, apagar la curva, estirar el SVG, volver la barra, colgarle una curva al hero, romper el semaforo, sacarle el grid, y hacer que el pie hable con el padre).

**El test viejo se renombro.** `main/test-presupuesto-barras-avance.js` (14/14) pedia el patron viejo de 4 piezas **con barra**: ese patron ya no existe en esta vista, asi que el test se reescribio y quedo como `main/test-presupuesto-cards-v2.js` (con `git mv`, para no perder la historia del archivo).

**Los sellos.** El sello vive en **dos sitios**: la URL del iframe (`presupuesto-logic.js:39`) y el `<script>` que carga esa logica (`index.html`). Los dos subieron a `PRE-20261128-presupuesto-cards`: si sube uno y no el otro, la app se queda con el HTML viejo (el archivo viejo pide el iframe viejo). El test del 📦889 que ancla la forma del sello (`test-alcance-tokens-889.js`) sigue verde, y el test nuevo vigila los dos sellos.

**Lo que NO se cambio.** El hero. La tabla. El resto de vistas. La clase compartida `.kair-metric-card` de `shared/kair-components.css`.

**Bateria.** 42/42 (nuevo) · 16/16 (dispatch de la vista) · 41/41 + 22 mutaciones (alcance de tokens) · 109/109 (tokens y tema) · 29/29 (esqueleto) · 20/20 (graficos) · 35/35 (cards de Recursos) · 38/38 (cards de Inducciones). Barrido amplio: **76 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 Cards del Panel de Control: la card dentro de card en el home del shell (2026-11-28)

**Lo que se pidio.** Llevar a las **4 tarjetas de indicadores del Panel de Control** el mismo diseno que quedo en Recursos (📦1113), Inducciones (📦1114) y Presupuesto (📦1117): la **card dentro de card**, **sin tocar el hero**.

**Lo que se encontro (leido, no supuesto).** El Panel **no es un modulo con iframe**: se arma en el **shell** (`renderer.js`), en un contenedor con clase `kair-dashboard kair-premium`, y su CSS es `shared/kair-premium.css` (dialecto propio, con su **bloque oscuro aditivo** dentro del bloque del 📦885). Las 4 tarjetas (`renderDashKpis`) traian rotulo + valor + chip + bajada y una **barra de progreso** (`kair-kpi__bar` / `kair-kpi__fill`) que pintaba con `requestAnimationFrame`. El hero (`renderDashHero`, `.kair-hero`, `kair-hero__pct`, `kair-hero__meter`) vive al lado y **no se toco**.

**Que cambio.**
1. La **externa** (`.kair-kpi--v2`) toma el tono suave y envuelve a la **interna** (`.kair-kpi__inner`, blanca): la interna lleva rotulo + icono, **valor + chip**, bajada y **curva**; el **pie "Ver detalle"** vive en la externa, **fuera** de la interna.
2. La **barra sale** y entra la **curva SVG nativa** (`dashSparkline`): `viewBox` fijo, `width:100%` + `height:auto` (escala uniforme, nunca `preserveAspectRatio="none"`), con area + linea + halo + punto final + guia.
3. **Series mensuales reales** en `dashboard_data.kpis`: `accidents_monthly` (accidentes del mes, con la fecha del Excel 3.2.3 convertida: serial de Excel, `Date` o texto), `overdue_docs_monthly` (documentos vencidos por mes **de vencimiento**) y `plan_monthly` (avance acumulado del Plan de Trabajo, que **termina en el mismo % que el KPI**).
4. La **ventana de la curva va de enero al mes en curso** (`Math.min(12, mes + 1)` + `slice(0, ventana)`), no "recortar ceros": en el Panel **un 0 es un dato real** (un mes sin accidentes).
5. El pie navega con la funcion del shell (`navigateToModule(mod, codigo)`): accidentes → investigacion 3.2.3 · PRIC → ausentismo 3.3.6 · documentos → capacitaciones 1.2.1 · plan → plan de trabajo 2.4.1.

**Sin dato no hay curva.** El KPI de PRIC (`pric_active`) se **declara** en `main.js` pero **nunca se asigna**: su serie llega vacia y la curva se dibuja como **linea de puntos** ("sin dato"), nunca como un invento. Eso ya venia de antes (preexistente), pero la curva lo dejo a la vista.

**El sello.** El Panel se carga en el shell (sin iframe), pero su CSS si tiene sello: `index.html:79` pide `shared/kair-premium.css?v=...`. Como el CSS cambio, el sello subio a `20261128-panel-cards`, y el test que lo anclaba (`test-empresa-893.js`, que exige el literal) se actualizo **en la misma ronda**: si sube uno y no el otro, Electron sirve el CSS viejo y el cambio no llega a la app.

**La prueba.** `main/test-panel-cards-v2.js`: **48/48** + **9 mordidas**. No mira texto: recorta `renderDashKpis` y `dashSparkline` del renderer vivo y los **ejecuta en un `vm`** con un DOM minimo, y juzga el SVG que producen. Lo que mira: la estructura de card dentro de card con el pie **fuera** de la interna, que las barras se fueron, que el **hero quedo intacto**, que la curva escala uniforme y no se estira, que **sin dato no hay curva**, que la ventana va de enero al mes en curso, que **las series del renderer son las mismas que las del backend**, que el pie navega con la funcion del shell (y **no** con `postMessage`), que el CSS sigue scopeado bajo `.kair-premium` con su contraparte oscura y **tokens** (no colores fijos), y que el render real produce 4 tarjetas con su pie y su curva.

**El test del 885 se actualizo, no se debilito.** Los tonos de la curva (`kair-kpi__spark--red/green/amber`) se agregaron a la lista de **exentas** de `test-panel-tema-885.js`: son **semanticos** y salen de tokens (`--kair-red`, `--kair-green`, `--kair-amber`) que ya cambian de tema, igual que `kair-kpi__fill`. **62/62**.

**Lo que NO se cambio.** El hero. La clase compartida `.kair-metric-card` de `shared/kair-components.css` (la usan 7 modulos). Las graficas. El resto del shell.

**Bateria.** 48/48 + 9/9 (nuevo) · 62/62 (tema del 885) · 73/73 (empresa 893) · 35/35 (fila del hero) · 109/109 (tokens y tema). Barrido amplio: **77 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 Cards del Programa de Capacitacion: la card dentro de card en el dashboard de 1.2.1 (2026-11-28)

**Lo que se pidio.** Con una captura del dashboard de "Programa de Capacitacion" (Recursos 1.2.1): "continua con programa de capacitaciones, no toques el hero". O sea, el mismo diseno de **card dentro de card** que ya quedo en Recursos (📦1113), Inducciones (📦1114), Presupuesto (📦1117) y Panel de Control (📦1118), y **el hero intacto**.

**Lo que se encontro (leido, no supuestos).** Este modulo **no es un iframe**: `CapacitacionesComponent` lo monta **en linea** en el shell, y su HTML se pide por `fetch('./modules/recursos/capacitaciones/capacitaciones-view.html?v=...')` desde la propia logica. Sus 3 tarjetas usaban la clase **compartida** `.kair-metric-card` (la usan 7 modulos) con rotulo + valor + bajada + **barra de progreso** (`kair-progress > i`). El hero (`.cap-hero`: eyebrow, titulo, mensaje, barra y score) vive en el mismo strip y **no se toco**.

**Que cambio.**
1. La **externa** (`kair-metric-card--v2`) toma el tono suave y envuelve a la **interna** (`kair-metric-inner`, blanca): la interna lleva rotulo, **valor + chip**, bajada y **curva**; el **pie "Ver detalle"** vive en la externa, **fuera** de la interna.
2. La **barra sale** y su dato pasa al **chip**: "11% del plan" (rojo si el plan va bajo), "Requieren gestion" (ambar) o "Al dia" (verde), y "Sin datos" (neutro) para la asistencia.
3. Entra la **curva SVG nativa** (`_curvaSVG`): `viewBox` fijo, `width:100%` + `height:auto` (escala uniforme, nunca `preserveAspectRatio="none"`), con area + linea + halo + punto final + guia.
4. **Una sola fuente de la serie**: `_seriesMensuales()` calcula `completadas[mes]`, `pendientes[mes]`, el **acumulado** de ejecutadas (que termina en el mismo numero que la card) y el **promedio de participantes por mes**. **Las cards y las graficas de Chart.js la usan las dos**: dos fuentes se contradicen en pantalla.
5. Los **pies** llevan al detalle de su dato: ejecucion -> el grafico de ejecucion mensual; pendientes -> "En tu radar"; asistencia -> el listado. Es navegacion **local** (no `postMessage`) y **no toca los filtros**: los desplegables de esta vista son propios (📦1107) y no se resincronizan solos.

**El 0 puede ser un dato o la falta de uno.** La curva de **asistencia** es el promedio de participantes por mes; si ninguna actividad tiene participantes registrados, todos los meses dan 0, y eso no es "cero participantes cada mes": es que **no hay dato**. La serie lo declara (`asistenciaConDatos`) y la curva se dibuja como **linea de puntos**, nunca como una curva plana en el piso. En las ejecutadas y las pendientes el 0 si es real (no se hizo nada ese mes).

**El sello vive en dos sitios.** Como el modulo pide su propio HTML por `fetch`, hay **dos sellos**: el del HTML va dentro de la logica (`capacitaciones-view.html?v=CAP-20261128-v5-cards`) y el del `<script>` en `index.html` (`capacitaciones-logic.js?v=CAP-20261128-v5-cards`). Suben **juntos**. El CSS del modulo se recarga en runtime (`?r=Date.now()`), asi que su sello estatico no importa.

**El test del 📦1107 se actualizo, no se debilito.** `test-capacitaciones-pickers.js` anclaba el sello viejo en los checks **y en las mutaciones**: al bumpear, la mutacion se quedo con el literal viejo, dejo de mutar y el test aviso "151/152 · mutante vacio". Se actualizo el ancla de la mutacion -> **152/152**. Y el contador de bloques de tema oscuro del modulo **sigue en 47**: las reglas nuevas son **solo tokens**, asi que el modo oscuro se invierte solo y no hizo falta un bloque de tema nuevo.

**La prueba.** `main/test-capacitaciones-cards-v2.js`: **46/46** + **10 mordidas**. No mira texto: recorta los 4 metodos de la logica viva (`_seriesMensuales`, `_curvaSVG`, `_pintarCurvas`, `_initKpiFoots`) y los **ejecuta en un `vm`** con un DOM minimo, y juzga lo que producen. Lo que mira: la estructura de card dentro de card con el pie **fuera** de la interna, que las barras se fueron, que el **hero quedo intacto**, que la curva escala uniforme y no se estira, que **sin dato no hay curva**, que **la card y el grafico usan la misma serie**, que los pies van a su destino y **no** hablan con el padre, que el CSS es scopeado y **sin colores fijos**, y que los sellos son los de esta ronda.

**Lo que NO se cambio.** El hero. Las graficas (siguen siendo Chart.js). El listado, los filtros y el modal. La clase compartida `.kair-metric-card` de `shared/kair-components.css`.

**Bateria.** 46/46 + 10/10 (nuevo) · 152/152 (pickers) · 63/63 (tema 894) · 29/29 (esqueleto) · 20/20 (desborde del grafico) · 43/43 (grafico bien). Barrido amplio: **78 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 Cards de Objetivos y Metas: la card dentro de card en el strip de 2.2.1 (2026-11-28)

**Lo que se pidio.** Continuar con el diseno de "card dentro de card" (📦1113 Recursos, 📦1114 Inducciones, 📦1117 Presupuesto, 📦1118 Panel de Control, 📦1119 Capacitaciones) en el submodulo **Objetivos y Metas** (Gestion Integral 2.2.1), **sin tocar el hero** (`.kair-hero-card` con "Plan estrategico / Objetivos del SG-SST / 7 objetivos definidos").

**Lo que se encontro (leido, no supuesto).** Este modulo **si es un iframe real**: la logica (`objetivos-sst-logic.js`) lo monta con un `<iframe>` y la vista (`objetivos-sst-view.html`) se pide con la URL `objetivos-sst-view.html?v=...`. La vista carga **tres** hojas y solo tres: `assets/css/bootstrap-icons.css`, `shared/kair-design-tokens.css` y `shared/kair-components.css`. Sus 2 tarjetas (`.kair-metric-card` peladas: rotulo + valor) usaban la clase **compartida** (la usan 7 modulos) y no tenian ni bajada, ni chip, ni curva, ni pie. El hero vive en el mismo strip (`grid-template-columns: 1.4fr 1fr 1fr`) y **no se toco** (ni una linea).

**Que cambio.**
1. La **externa** (`kair-metric-card--v2`) toma el tono suave y envuelve a la **interna** (`kair-metric-inner`, clara): la interna lleva rotulo, **valor + chip**, bajada y **curva**; el **pie "Ver detalle"** vive en la externa, **fuera** de la interna.
2. La **curva SVG nativa** (`_curvaSVG`): `viewBox` fijo (`0 0 200 34`), `width:100%` + `height:auto` (escala uniforme, nunca `preserveAspectRatio="none"`), con area + linea + halo + punto final + guia.
3. **El chip pasa a la fila del numero**: "N de M medidos" (ambar si faltan) en Indicadores, y "En regla · N%" / "En seguimiento · N%" / "Sin medir" en Seguridad.
4. Los **pies** van al detalle de su dato: Indicadores → la tabla de objetivos e indicadores; Seguridad → esa misma tabla con el **principio de Prevencion resaltado** (`highlightPrinciple(1)`). Es navegacion **local** (no `postMessage`) y **no toca los filtros**.

**Un indicador SIN resultado medido no es un 0.** La serie sale de `this.groups` + `getIndicatorResultado()` - **la misma fuente y el mismo metodo que pinta la tabla** - y solo entran los indicadores que de verdad tienen % medido: la regla es la de la tabla (`porcentajeReal > 0` y **no** es una tasa: frecuencia/severidad/accidentalidad, donde el numero no es un %). Lo que no esta medido **no se dibuja** (se excluye de la serie), y con un solo valor medido la curva es **punto + halo**, no la linea de puntos de "sin dato".

**Los porcentajes necesitan techo fijo.** A diferencia de las series de conteos de los otros modulos, aca los valores son **% de cumplimiento**: escalar al maximo de la serie mentiria (80 y 95 se leerian como 100/100). `_curvaSVG` recibe el **tope** como dato (`100`), no lo calcula: el que dibuja no decide la escala.

**El chip de Seguridad usa el MISMO umbral del backend, pero NO el mismo denominador (queda anotado).** El criterio de "cumplido" es el del backend: `porcentajeReal >= 70` (`UMBRAL_CUMPLIMIENTO`, `main.js:17628`). Pero el backend divide sobre el **total** de indicadores del principio (`cumplidos/total`, `main.js:17937` y `17957`), y ese total **incluye los que no tienen dato**. La card divide sobre los **medidos**. O sea: **mismo umbral, denominador distinto, y por lo tanto numero distinto** - el % de Prevencion que muestra el home de Gestion Integral (grafico de barras, `gestion-integral-home.js:1197`) puede ser **menor** que el de esta card. Aca se eligio **medidos** porque un indicador sin resultado no es un incumplimiento (es ausencia de dato, y el chip lo dice: "3 de 5 medidos"). **Queda como diferencia consciente y anotada**: igualar los dos numeros, si algun dia hay que igualarlos, es cambiar el denominador de `_pintarCurvas()` **y** el del backend, en la misma ronda.

**El CSS nuevo es SOLO tokens, asi que el modo oscuro se invierte solo.** No hizo falta un bloque de tema nuevo: el `<html>` de la vista tiene `data-theme="light"` fijo y lo **escribe el shell** (`renderer.js:1782-1792` y `7640-7653`), asi que las reglas con tokens cambian solas cuando llega el atributo.

**El destello del pie tiene que ser PROPIO del modulo.** La clase `.cap-kpi-flash` vive en `capacitaciones-view.css`, que este iframe **no carga**: se creo `.obj-kpi-flash` con sus `@keyframes` en el `<style>` inline de la vista. Lo mismo con las clases del diseno (`.kair-metric-inner`, `.kair-metric-row`, `.kair-metric-badge`, `.kair-spark`, `.kair-metric-foot`): **no existen** en `shared/kair-components.css` (viven en el CSS de Capacitaciones), asi que hubo que definirlas en el CSS inline de la vista, scopeadas bajo `.kair-premium-strip`.

**El sello vive en TRES sitios.** (1) La URL del iframe, en `objetivos-sst-logic.js`. (2) El `<script>` **dentro de la vista** (`objetivos-sst-viewer.js`), que **estaba SIN SELLO** - nadie lo habia bumpeado nunca porque esa vista no cambiaba desde antes del cache-bust. (3) El `<script>` de la logica en `index.html`. Los tres subieron a `OBJETIVOS-20261128-v5-cards`: si suben (1) y (3) y no (2), la app carga la vista nueva con el **viewer viejo** y el markup nuevo se queda sin su logica, sin ningun error.

**La prueba.** `main/test-objetivos-cards-v2.js`: **58/58** + **12 mordidas**. No mira texto: recorta los 4 metodos nuevos del viewer vivo (`_seriesIndicadores`, `_curvaSVG`, `_pintarCurvas`, `_initKpiFoots`) y los **ejecuta en un `vm`** con un DOM minimo, y juzga lo que producen. Lo que mira: la estructura de card dentro de card con el pie **fuera** de la interna, que el **hero quedo intacto**, que la curva escala uniforme y no se estira, que la escala es la del **techo 100** y no el maximo de la serie, que **sin dato medido no hay curva** (y con un solo dato, punto + halo), que la serie sale de la **misma fuente que la tabla**, que los pies van a su destino y **no** hablan con el padre, que el CSS es scopeado y **sin colores fijos**, y que los **tres** sellos son los de esta ronda. Prueba del propio test: mutando el codigo real (`medido: pct > 0 && !esTasa` → `medido: true`) el test cae a **48/58** con 10 checks rojos.

**Lo que NO se cambio.** El hero. La tabla. La clase compartida `.kair-metric-card` de `shared/kair-components.css` (la usan 7 modulos). El resto de vistas.

**Verificacion visual.** Maqueta con el markup, el CSS y la logica REALES + captura en Electron: en claro y en oscuro las 2 cards miden **473 × 254 px**, la interna 199 px, el svg 70 px y el pie 42 px, y el **hero queda en 254 px con el mismo `top` (42)**: las tres piezas alineadas. Los chips se ven ("3 de 5 medidos", "En seguimiento · 50%").

**Lo que sigue.** El diseno de la "card dentro de card" sigue en **Verificacion, Mejoramiento, Salud, Peligros, Integral y Amenazas**, **de a uno**, como se acordo. En **Verificacion** hay que mirar su captura primero: sus 3 cards ("Total Actividades", "Eficacia del Ciclo", "Hallazgos Criticos") **no tienen serie mensual real**, asi que el avance por seccion del ciclo RAD y los % por proceso son lo honesto, y "Hallazgos" no tiene serie.

**Bateria.** 58/58 + 12/12 (nuevo). Barrido amplio: **79 verdes, 0 rojos** (la lista paso de 78 a 79 con el test nuevo). Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 Cards del home de Gestion Integral: la card dentro de card en la tira del hero (2026-11-28)

**Lo que se pidio.** Con la captura del home de "Gestion Integral": "procede con las cards de gestion integral, no toques el hero". O sea, el mismo diseno de **card dentro de card** que ya quedo en Recursos (📦1113), Inducciones (📦1114), Presupuesto (📦1117), Panel de Control (📦1118), Capacitaciones (📦1119) y Objetivos y Metas (📦1120), y el **hero intacto**.

**Lo que se encontro (leido, no supuesto).** El home **no es un iframe**: se monta en el **shell** (`renderer.js`), y su HTML lo arma el propio `modules/gestion-integral/gestion-integral-home.js`. Su CSS tiene **dos fuentes**: la compartida `shared/kair-components.css` (`.kair-health`, `.kair-metric-card`, `.kair-hero-card`, `.kair-progress`) y su **propia**, inyectada por `injectStyles()` con el ambito `.gestion-integral-home`. Sus 3 tarjetas (`renderMetricCard`) eran planas: rotulo + valor + bajada + **barra de progreso** (`.kair-progress > i`), y el color de la barra salia de la regla `variant` (ok / warning / danger). El hero (`.kair-hero-card`: "Estado general", el mensaje y el score de cumplimiento) vive en la misma tira (`grid-template-columns: repeat(auto-fit, minmax(220px, 1fr))`, con el hero ocupando 2 columnas) y **no se toco** (ni una linea del markup ni del CSS).

**Que cambio.**
1. La **externa** (`kair-metric-card--v2`) toma el tono suave y envuelve a la **interna** (`kair-metric-inner`, clara): la interna lleva rotulo, **valor + chip**, bajada y **curva**; el **pie "Ver detalle"** vive en la externa, **fuera** de la interna.
2. La **barra sale** y su dato pasa al **chip**: "36% de avance" (Plan), "47% de cumplimiento" (Objetivos) y "3 hallazgos criticos" (Evaluacion inicial). El **tono sale de las mismas reglas que usaba la barra** (>=70 verde, >=40 ambar, si no rojo): el color no cambia, solo cambia donde se lee.
3. Entra la **curva SVG nativa** (`_curvaSVG`): `viewBox` fijo (`0 0 200 34`), `width:100%` + `height:auto` (escala uniforme, nunca `preserveAspectRatio="none"`), con area + linea + halo + punto final + guia.
4. Los **pies** van al detalle de su dato: Plan -> el grafico "Ejecucion del Plan Anual" (scroll + destello); Objetivos -> el submodulo **2.2.1 Objetivos SST**; Evaluacion inicial -> el submodulo **2.3.1 Evaluacion inicial del SG-SST**. Es navegacion **local** del shell (no `postMessage`).

**Las 3 curvas son reales y cada una sale de la MISMA fuente que el numero de su tarjeta.**
- **Plan de trabajo**: el avance **acumulado mes a mes** (`plan_trabajo.avancePorMes`), que **termina en el mismo % que el chip**. La ventana va de **enero al mes en curso** (`currentMonthIdx`): los meses que todavia no llegan no son un dato y la serie acumulada **repite** el valor actual (no son ceros), asi que sin recortar la curva quedaria plana.
- **Objetivos SST**: el **% de cada principio** (`objetivos.porPrincipio`), solo los que **tienen indicadores**: un principio sin indicadores no es un 0, es ausencia de dato.
- **Evaluacion inicial**: el **% de cada fuente** (Ministerio y ARL), que es de donde sale el combinado.

**Los porcentajes necesitan techo fijo.** Como en Objetivos y Metas (📦1120), las 3 curvas son **porcentajes**: escalar al maximo de la serie mentiria (una serie de 80 y 95 pegada al borde pareceria 100/100). `_curvaSVG` recibe el **tope** como dato (`100`), no lo calcula: el que dibuja no decide la escala.

**Sin dato NO es un 0.** Si no hay plan, o no hay indicadores, o no hay informe de evaluacion inicial, el chip dice **"Sin datos"** (neutro) y la curva se dibuja como **linea de puntos**, nunca como una curva inventada.

**El esqueleto tiene que crecer con la card.** El `skeleton` del home usa la **clase real** `.kair-metric-card` (`shared/kair-skeleton.js`), y su alto venia de `styles.css` (`--ks-kpi-minh`, 110-140 px): con la card nueva en 224 px, al llegar los datos **todo saltaba de lugar**. La altura se corrigio **en el ambito del modulo** (`.gestion-integral-home .kair-health .kair-metric-card`), que es lo que el propio `styles.css` documenta para alinear un esqueleto sin tocar el archivo compartido (lo usan los 7 homes).

**El CSS nuevo es SOLO tokens, asi que el modo oscuro se invierte solo.** No hizo falta un bloque de tema nuevo: los tokens que usan las reglas nuevas (`--kair-soft`, `--kair-card`, `--kair-line`, `--kair-mint`, los `*-soft`/`*-text` de los chips) ya cambian con el tema. Medido en los tres temas (claro, `dark` y `dark-legacy`): la externa pasa de `#f3f6f6` a `#2f3a4d` / `#242424` y la interna de `#ffffff` a `#384151` / `#292929`, y los chips cambian de fondo y de texto.

**El sello vive en UN sitio.** El home se carga con `<script src="modules/gestion-integral/gestion-integral-home.js?v=...">` en `index.html`: un solo sello, que subio a `GESTION-INTEGRAL-20261128-v1-cards`.

**La prueba.** `main/test-gestion-integral-cards-v2.js`: **38/38** + **14 mordidas**. No mira texto: recorta los metodos del home vivo (`_seriesTira`, `_curvaSVG`, `_pintarCurvas`, `_initKpiFoots`, `renderMetricCard`, `_chipHTML`) y los **ejecuta en un `vm`** con un DOM minimo, y juzga lo que producen. Lo que mira: la estructura de card dentro de card con el pie **fuera** de la interna, que el **hero quedo intacto**, que la barra salio y su dato esta en el chip, que la curva escala uniforme y **no se estira**, que la escala es la del **techo 100** y no el maximo de la serie, que **sin dato medido no hay curva** (y con un solo dato, punto + halo), que cada serie sale de la **misma fuente que el numero**, que la ventana del plan es de enero al mes en curso, que los pies van a su destino y **no** hablan con el padre, que el CSS es scopeado y **sin colores fijos**, y que el sello es el de esta ronda. **Prueba del propio test**: rompiendo el codigo real (el techo, el filtro de principios sin indicadores, la curva colgada al hero y el recorte de la serie) el test cae en los 4 casos.

**Lo que NO se cambio.** El hero. La tabla. El grafico de ejecucion del plan. "En tu radar". La grilla de submodulos. La clase compartida `.kair-metric-card` de `shared/kair-components.css` (la usan 7 modulos) y `shared/kair-skeleton.js`.

**Verificacion visual.** Maqueta con el markup, el CSS y la logica **REALES** (se ejecuta `renderMainArea` del archivo vivo) servida por HTTP y medida en el navegador. Medido a 1760 px de ancho: la tira mide **1716 x 230 px**, el hero **671 x 230** y las 3 cards **328 x 230**, todas con el mismo `top` (58): **hero y cards alineados**. La interna mide 304 x 177, el pie 304 x 41 y el svg 266 x 45. **Cero desbordes** de texto en las 3 cards. Repetido en `dark` y `dark-legacy` con las mismas medidas.

**Dos hallazgos que quedan anotados (preexistentes, no se tocaron).**
1. **El fondo del home es fijo**: `.gestion-integral-home { background: #f8f9fa }` (linea 118), asi que en modo oscuro el **canvas** del modulo sigue claro mientras las cards se ponen en oscuro. No es de este modulo: **los 7 homes** tienen lo mismo (Salud linea 1013, Peligros linea 683, Recursos con `--k-bg-app`). No se toco porque no se pidio y porque arreglarlo es una decision para los 7 modulos.
2. **El % de la card y el % del backend no usan el mismo denominador**: el chip de Objetivos es `objetivos.porcentaje` (`cumplidos/total` de todo el modulo, el mismo del backend) y la curva es el % de cada principio (cada uno con su denominador): la curva **no suma** el chip, muestra el detalle detras de el.

**Bateria.** 38/38 + 14/14 (nuevo). Barrido amplio: **80 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

## 📦 Cards del dashboard de Evaluacion Inicial del SG-SST

**La ronda (28-nov-2026).** El submodulo **2.3.1 Evaluacion Inicial del SG-SST** recibio el diseño de **card dentro de card** (el mismo de Recursos 📦1113, Inducciones 📦1114, Presupuesto 📦1117, Panel de Control 📦1118, Programa de Capacitacion 📦1119, Objetivos y Metas 📦1120 y el home de Gestion Integral 📦1121). La **externa** (`kpi-card--v2`) toma el tono suave y envuelve a la **interna** (`kpi-inner`, clara): la interna lleva rotulo, **valor + chip**, bajada y **curva**; el **pie** ("Ver estado general", "Ver hallazgos", "Ver planes") vive en la externa, **fuera** de la interna.

**El modelo del modulo (leido, no supuesto).** No es un iframe: se monta en el shell (`renderer.js` le pasa un contenedor) y el marcado lo inyecta el propio componente (`marcadoVista()` en `evaluacion-inicial-view.js`). El CSS es `evaluacion-inicial-view.css`, scopeado bajo `.ev-scope`, y el modulo tiene **su propia isla de tokens** (`:root` en claro + `[data-theme="dark"] .ev-scope` y `[data-theme="dark-legacy"] .ev-scope`). La tira era `.kpi-strip` con 3 tarjetas planas: icono + numero + rotulo.

**Los datos de las 3 curvas.** Cada curva sale de la **misma fuente que el numero de su tarjeta**: (1) **Cumplimiento**: el **% de cada capitulo del estandar** (el codigo es "1.1.1": el primer segmento es el capitulo), con el **mismo denominador** del numero grande (`cumplidos / totalItems`); (2) **Hallazgos criticos**: los criticos de cada capitulo, con la **misma definicion** del numero (no cumple y puntaje maximo 4 o mas), asi que la curva **suma** el numero; (3) **Planes pendientes**: los planes pendientes de cada **mes de vencimiento**; los que no tienen fecha se cuentan aparte ("N sin fecha") y no se inventan un mes.

**Solo el cumplimiento es porcentaje.** Su curva tiene **techo fijo 100** (como en 📦1120 y 📦1121): las otras dos son conteos y su escala es el maximo de la serie.

**Los chips usan el vocabulario del modulo** (`chip--green` / `--amber` / `--red` / `--slate`) y los umbrales son los **del propio medidor** (>= 80 verde, >= 50 ambar, si no rojo). Sin dato, el chip dice **"Sin datos"** y la curva es la **linea de puntos**.

**Los pies.** Cumplimiento -> el medidor de "Estado General de Cumplimiento" (scroll + destello propio `.ev-kpi-flash`, con sus `@keyframes`); criticos -> la pestana de Hallazgos; planes -> la pestana de Planes de Accion. Navegacion **local** del modulo: no hay `postMessage`.

**El destello tiene que ser PROPIO del modulo.** La clase `.ev-kpi-flash` vive en `evaluacion-inicial-view.css`, que es lo unico que este modulo carga: las clases `.obj-kpi-flash` y `.gi-kpi-flash` de otros modulos no entran (trampa 234).

**El buscador del componente es `querySelector`.** Un id **sin** almohadilla (`$q('spark-cumplimiento')`) devuelve `null` en silencio: `querySelector` busca una **etiqueta**, no un id. Las curvas se veian vacias, sin error, y solo la maqueta lo delato. El mock del test quedo estricto, como el `querySelector` real.

**Lo que NO se toco.** El medidor (arco, valor, chip y "Balance Ciclo PHVA"). Las pestanas. Las tablas de Hallazgos y de Planes. Los 5 modales. El backend. La clase compartida `.kair-metric-card` y `shared/kair-components.css`.

**La prueba.** `main/test-evaluacion-inicial-cards-v2.js`: **55/55** + **17 mordidas**. Ademas, **7 mutaciones sobre el codigo real** (el scope del CSS, el techo fijo, el denominador, los umbrales del chip, el destino del pie, la definicion de critico y la pestana equivocada) ponen el test en rojo, y el archivo queda restaurado.

**El test lab se actualizo en la misma ronda.** `tools/lab/test-evaluacion-inicial-v2.js` fijaba el markup viejo (`class="kpi-card is-click" id="kpi-criticos"`): con el diseño nuevo ese check es rojo por diseno, asi que se actualizo y se le sumo un check de "3 cards dentro de card".

**Verificacion visual.** Maqueta con el markup, el CSS y la logica **REALES**, servida por HTTP y medida en el navegador embebido. A 1760 px: la tira mide **1697 x 266 px** y las 3 cards **556 x 266**, todas con el mismo `top` (133). La interna 533 x 214, el pie 533 x 40, el svg 495 x 84. **Cero desbordes**. En `dark`: externa `#2f3a4d`, interna `#384151`. En `dark-legacy`: externa `#242424`, interna `#292929`.

**Bateria.** 55/55 + 17/17 (nuevo). Barrido amplio: **81 verdes, 0 rojos**.

## 📋 Home de Verificacion

**La ronda (28-nov-2026).** El home de **Verificacion** (`modules/verificacion/verificacion-home.js`, clase `VerificacionHome`) recibio el diseno de **card dentro de card** (el mismo de Recursos 📦1113, Inducciones 📦1114, Presupuesto 📦1117, Panel de Control 📦1118, Programa de Capacitacion 📦1119, Objetivos y Metas 📦1120, el home de Gestion Integral 📦1121 y Evaluacion Inicial 📦1122). La **externa** (`.kair-metric-card--v2`) toma el tono suave y envuelve a la **interna** (`.kair-metric-inner`, clara): la interna lleva rotulo, **valor + chip**, bajada y **curva**; el **pie** ("Ver detalle") vive en la externa, **fuera** de la interna.

**El modelo del home (leido, no supuesto).** No es un iframe: se monta en el shell (`renderer.js` le pasa un contenedor) y su HTML lo arma el propio componente. Su CSS **no esta en una hoja**: `injectStyles()` estaba **vacio** y todo salia de `shared/kair-components.css`. El contenedor lleva la clase `verificacion-home` (linea 53), que es el ambito del CSS nuevo. La tira es `.kair-health` con un hero (`.kair-hero-card`, "CUMPLIMIENTO DE VERIFICACION") + 3 `.kair-metric-card` **planas** (rotulo + valor + bajada + barra `.kair-progress`).

**Los datos de las 3 curvas.** Cada curva es el **desglose de SU propio numero, en su unidad**: (1) **Total Actividades (31)**: las **actividades de cada proceso** (18 + 4 + 6 + 3) - la serie **suma** el numero grande; (2) **Eficacia del Ciclo (72%)**: el **% de cada proceso** (78 - 75 - 67 - 67) - el numero grande es su **promedio** y la curva tiene **techo fijo 100** (es un porcentaje); (3) **Hallazgos Criticos (3)**: los **hallazgos por estado** (3 criticos - 7 abiertos - 24 cerrados) - el **primer punto** de la serie **es** el numero grande.

**"Sin dato" NO es un 0.** Si el numero de la eficacia viniera de un **ciclo real** (y no del promedio de los procesos), ese promedio ya no lo desglosa: la serie queda vacia, la curva se dibuja como **linea de puntos** y el chip dice **"Ciclo real"**.

**El backend NO devuelve `cicloActivo`.** El handler `cargarTodo` de `main/revision-alta-direccion-bridge.js` devuelve `revisiones`, `actas`, `indicadores`, `documentos`, `autoImport`, `fuente` y `seedIndicadores`: por eso el home **siempre** muestra el **estimado** (el promedio de los 4 procesos) y su bajada dice "Estimado por cumplimiento". El submodulo 6.1.3 si deriva el ciclo activo de `revisiones` (`revision-alta-direccion-component.js:808-813`): ese patron **no se aplico** al home en esta ronda (cambiaria el numero de una tarjeta sin que se pidiera) y queda anotado como decision pendiente.

**Los pies.** Actividades -> el grafico "Cumplimiento por submodulo" (scroll + destello propio `.ver-kpi-flash`); eficacia -> el submodulo **6.1.3 Revision de la alta Direccion** (el **titulo EXACTO** del maestro de `renderer.js`); hallazgos -> el panel "En tu radar" (scroll + destello). Navegacion **local** del shell: no hay `postMessage`.

**El CSS vive en `injectStyles()`**, scopeado bajo `.verificacion-home .kair-health`, **solo tokens** (el oscuro se invierte solo) y **sin un solo hex**. `shared/kair-components.css` y `shared/kair-skeleton.js` **no se tocaron** (los usan 7 modulos).

**El esqueleto tiene que crecer con la card.** `KairSkeleton.home()` dibuja las metricas con la clase **real** `.kair-metric-card`: hay una regla propia en el ambito del modulo (`min-height: clamp(200px, 17vw, 224px)`) para que al llegar los datos no salte todo de lugar. `styles.css` es de los 7 homes y no se toca.

**La barra salio y su dato paso al chip.** El tono sale de las **mismas reglas** que usaba la barra (>= 70 verde / >= 40 ambar / si no rojo; en la de eficacia >= 80 / >= 50): el color no cambia, solo donde se lee.

**Lo que NO se toco.** El hero. El grafico "Cumplimiento por submodulo" (sigue siendo el de barras HTML). El panel "En tu radar". La grilla de submodulos. `renderCumplimientoChart()` (el Chart.js legacy). La logica de datos (`submStats`, `hallazgos`).

**La prueba.** `main/test-verificacion-cards-v2.js`: **52/52** + **17 mordidas**. No mira texto: **carga el home vivo en un `vm`** con un DOM minimo y lo **ejecuta** (`renderMainArea`), y juzga lo que produce. Ademas, **12 mutaciones sobre el codigo real** (el scope, un color fijo, la barra de vuelta, el SVG estirado, la curva que se inventa el dato, la serie que ya no suma, el techo, el ciclo real, el destino del pie, el esqueleto, el destello y el sello) ponen el test en rojo, y el archivo queda restaurado.

**Un bug que solo aparece cuando el codigo corre.** La serie de la curva se declaraba `const` y despues se reasignaba (`serie = serie.map(...)`): en el modulo real eso es un `TypeError` ("Assignment to constant variable") que **rompe el home entero** al pintar las curvas. Un test que mira el texto no lo ve; uno que **ejecuta** el home, si.

**Verificacion visual.** Maqueta con el markup, el CSS y la logica **REALES** (se ejecuta `render()` del archivo vivo), servida por HTTP y medida en el navegador embebido. A **1280 px** de viewport: la tira mide **1217 x 231 px** con 5 columnas de 228 px (el hero ocupa 2), el hero **471 x 231** y las 3 cards **228 x 231**, todas con el mismo `top` (93): **alineadas**. La interna 204 x 177, el pie 204 x 41, el svg 166 x 28. **Cero desbordes** (`scrollWidth` = `clientWidth` = 1265). En `dark`: externa `#2f3a4d`, interna `#384151`; en `dark-legacy`: externa `#242424`, interna `#292929`. Cada curva toma el tono de su chip. Los pies desplazan el contenedor (225.9 y 201.2 px) y el destello se quita solo a los 1400 ms.

**Bateria.** 52/52 + 17/17 (nuevo). Barrido amplio: **82 verdes, 0 rojos**.

## 📋 Plan de Trabajo Anual SST

**La ronda (28-nov-2026).** El submodulo 2.4.1 ("Plan de Trabajo Anual SST") recibio el diseno de **card dentro de card** (el mismo de Recursos 📦1113, Capacitaciones 📦1119, Objetivos y Metas 📦1120, el home de Gestion Integral 📦1121, Evaluacion Inicial 📦1122 y Verificacion 📦1123) en sus **4 tarjetas del "Dashboard de Avance"** (Programadas, Realizadas, Pendientes y Vencidas). La **externa** (`.kair-kpi--v2`) toma el tono suave y envuelve a la **interna** (`.kair-kpi__inner`, clara): la interna lleva rotulo, **valor + chip**, bajada y **curva**; el **pie** ("Ver detalle") vive en la externa, **fuera** de la interna. El **hero no se toco** (lo pidio el owner).

**El modelo del modulo (leido, no supuesto).** Es un **iframe real**: `modules/gestion-integral/plan-trabajo/plan-trabajo-logic.js` monta `plan-view.html` en un `<iframe>`. `plan-view.html` es un documento **autocontenido** (HTML + CSS + JS inline): su CSS **no esta en ninguna hoja**, no carga el CSS de otros modulos y **no tiene modo oscuro** (no hay `data-theme` ni `prefers-color-scheme`), solo su `:root` claro con tokens propios.

**Los datos de las 4 curvas.** Cada curva es el **desglose de SU propio numero**: (1) **Programadas (254)**: el total de cada mes (ejecutadas + planificadas) - la serie **suma** el numero; (2) **Realizadas (119)**: las ejecutadas de cada mes - la serie **suma** el numero; (3) **Pendientes (135)**: las planificadas de cada mes - la serie **suma** el numero; (4) **Vencidas**: las planificadas de los meses **ya cerrados** - la curva **solo se dibuja si esa serie suma el numero que se muestra**.

**"Sin dato" NO es un 0.** El numero de vencidas se calcula en la app real (86 = 86). En el **dataset de muestra** es un **literal**, y el 28-nov-2026 paso de **41 a 87** (= ΣP de Ene-Oct, los meses ya cerrados): con 41 no cuadra con su propio reparto mensual y la curva no podia desglazarlo. El **test lo fija**: el literal tiene que ser una **suma de meses ya cerrados** (un prefijo de las P: 1, 2, 2, 2, 4, 17, 26, 45, 66, 87, 111, 135), con su propia mordida (87 -> 41). Si no cuadra: la curva **no se dibuja** (linea de puntos, en gris), el chip dice **"Sin desglose"** y la bajada dice **"El plan no desglosa las vencidas"**.

**El techo del scroll del modulo.** `plan-view.html` no scrollea el documento: el scroll lo lleva `#plan-scroll` (`overflow:auto`) y el titulo y las tabs quedan fijos. `main/test-plan-scroll-895.js` lo vigila: que **no** aparezca `scrollIntoView(`, que **no** se toque `window.scrollTo` ni `document.body.scrollTop`, y que haya **exactamente una** escritura de `scrollTop` (la del Gantt). El pie mueve **solo** `#plan-scroll` con `caja.scrollTo({top, behavior:'smooth'})`, con margen de 24 px y recorte a 0 y al maximo del contenedor.

**La trampa de los nombres.** El test 895 **muta el archivo buscando textos exactos** (`"if (desired < 0) desired = 0;"`, `"var SCROLL_MARGIN = 24;"`, `"var scR = sc.getBoundingClientRect();"`). Si el codigo nuevo usa esos mismos nombres, la mutacion pega en el codigo nuevo y el test **deja de detectar el defecto que vigila** (15/17). Por eso el pie usa nombres propios: `caja`, `destino`, `tope`, `margen`, `rectCaja`, `rectObj`.

**Los pies.** Programadas -> "Actividades por Estado" (`#ch-estado`); realizadas -> "Avance Mensual" (`#ch-avance`); pendientes -> "Actividades por Mes y Estado" (`#ch-mes`); vencidas -> la pestana **Cronograma** con un aviso que dice cuantas hay. Navegacion **local** del iframe: no hay `postMessage` en los pies.

**El CSS.** Vive en el `<style>` del propio modulo, scopeado bajo `.kair-kpis`, solo con tokens (`--kair-border-soft` en la externa, `--kair-surface` en la interna) y **sin un solo hex**. El destello del pie es **propio** (`.kair-card.plan-kpi-flash` + `@keyframes plan-kpi-flash`): esta pagina no carga el CSS de ningun otro modulo.

**El sello vive en UN sitio.** La vista se carga en un iframe, no con un `<script>` del `index.html`: su sello esta en `plan-trabajo-logic.js` (`?v=PLAN-20260916-v3-fullwidth` -> `?v=PLAN-20261128-v4-kpi-cards`).

**Lo que NO se toco.** El hero. Los 6 graficos y el panel "En tu radar". La logica de datos (`computeDerived`, `KPI`, `POR_MES`). El dataset de muestra. `plan-home.html/js` y el viewer legacy `plan-viewer.js`.

**La prueba.** `main/test-plan-kpi-cards-v2.js`: **117/117** + **22 mordidas**. No mira texto: **recorta las funciones del archivo vivo** y las **ejecuta en un `vm`** con un DOM minimo y una **fecha fija** (el test no puede depender del dia en que corre). Ademas, **16 mutaciones sobre el codigo real** ponen el test en rojo y el archivo queda restaurado.

**Verificacion visual.** Maqueta con el archivo real (dato de vencidas coherente con su dataset: 87) servida por HTTP y medida en el navegador embebido. A **1280 px**: las 4 cards **292 x 220** con el mismo `top` (361), la interna **268 x 166**, el pie **268 x 41**, el svg **230 x 39** (`viewBox` `0 0 200 34`). **Cero desbordes** (`scrollWidth` = `clientWidth` = 1280). Los pies bajan el grafico (el contenedor `#plan-scroll` de 0 a 212 px; el documento no se mueve) y destellan; el de vencidas abre el Cronograma.

**Bateria.** 117/117 + 22/22 (nuevo). `main/test-plan-scroll-895.js` (31/31). Barrido amplio: **82 verdes, 0 rojos**.


**Archivo y Retencion Documental (2.5.1) - las 4 tarjetas de indicadores ya son una card dentro de otra**

**El modelo.** Este modulo **es un iframe real**: `modules/gestion-integral/archivo-retencion/archivo-retencion.js` lo monta con un `<iframe>` (`index.html?v=ARCHIVO-20261128-v2-cards`). La vista (`index.html`) carga su CSS y su JS **con el mismo sello**, y **si tiene modo oscuro propio** (`:root` claro + los bloques `[data-theme="dark"]` y `[data-theme="dark-legacy"]`). Las 4 tarjetas (Total 114, Documentos 42, Registros 67 y Archivo muerto 0) eran **cards planas**: icono + numero + rotulo.

**Que cambio.** La **externa** toma el tono suave (`--kair-surface-2`) y envuelve a la **interna** (clara, `--kair-surface`), que lleva rotulo, **valor + chip**, bajada y **curva**. El pie vive en la externa, **fuera** de la interna. Salen los iconos: el color queda en el chip. Los **3 sellos** suben a `ARCHIVO-20261128-v2-cards` (el iframe, el CSS y el JS).

**El filtro por tipo (nuevo).** Aparece `f-tipo` en la barra de herramientas: es lo que permite que los pies de Documentos y de Registros lleven la tabla a su propio tipo. Es **aditivo** y simetrico con los filtros que ya habia (hoja y disposicion).

**Las 4 curvas son honestas: cada una desglosa SU propio numero, y las 4 dimensiones son distintas.** Total -> por **disposicion final** (Sin definir / Obsoleto / Muerto, los 3 canonicos siempre; otra disposicion va a Otros); Documentos -> por **ano de creacion** (los que hay + Sin fecha); Registros -> por **tiempo de retencion** (plazos canonicos + Sin plazo + Otros); Archivo muerto -> por **tipo**, con reparto **excluyente** (un registro puede ser documento Y registro a la vez: ese caso va en "Ambos"). Las 4 series **suman** el numero de su tarjeta.

**"Sin dato" NO es un 0.** Con 0 muertos no hay desglose: la curva es la **linea de puntos** (no un cero inventado), el chip dice "0% del total" (gris) y la bajada "Ninguno con disposicion Muerta".

**Los pies.** Total -> limpia los filtros y muestra el archivo entero; Documentos -> filtra por tipo Documento; Registros -> filtra por tipo Registro; Archivo muerto -> el filtro de Muertos que ya existia. Los tres primeros bajan a la tabla y la **destellan** (`.kair-card.arc-kpi-flash`, propio del modulo). Navegacion **local**: no hay `postMessage` en los pies.

**El CSS.** Vive en la hoja del propio modulo, scopeado bajo `.kpis`, solo con tokens (`--kair-surface-2` en la externa, `--kair-surface` en la interna) y **sin un solo hex**: el modo oscuro se invierte solo.

**Lo que NO se toco.** La otra vista del modulo (`archivo-retencion-dashboard.html/js`) y su sello. La tabla, los filtros que ya existian, el modal, la edicion en linea, el guardado masivo, el puente con el contenedor y la logica de datos.

**La prueba.** `main/test-archivo-retencion-cards-v2.js`: **106/106** + **29 mordidas**. No mira texto: **ejecuta la vista real** en un `vm` con un DOM simulado (que responde el puente) y juzga lo que produce. Ademas, **29 mutaciones sobre el codigo real** ponen el test en rojo.

**Verificacion visual.** Maqueta con el archivo real (el modulo es un iframe: la maqueta simula al padre y responde el `leer-todos`) servida por HTTP y medida en el navegador embebido. A **1280 px**: las 4 cards **293 x 220** con el mismo `top` (105), la interna **269 x 166**, el pie **268 x 41**, el svg **231 x 39** (`viewBox` `0 0 200 34`). **Cero desbordes** (`scrollWidth` = `clientWidth` = 1270). Los 4 pies filtran la tabla como deben y la tabla destella. En oscuro: externa `#161C28`, interna `#1B2230`, texto `#E8EDF5`.

**Bateria.** 106/106 + 29/29 (nuevo) + 61/61 (`test-archivo-retencion-premium.js`, actualizado en la misma ronda: fijaba el markup viejo). Barrido amplio: **84 verdes, 0 rojos**.

**Identificacion y Evaluacion de Bienes y Servicios (2.9.1) - las 4 tarjetas de indicadores ya son una card dentro de otra**

**El modelo.** Este modulo **no** es un iframe: vive en `modules/gestion-integral/evaluacion-proveedores/` y su CSS y su JS se piden desde el `index.html` del shell, con **dos sellos**. El HTML esta embebido en un template literal dentro de `evaluacion-proveedores.js`. Las 4 tarjetas (Total Evaluados, Aprobados, Pendientes, Rechazados) eran **cards planas**: icono + rotulo + numero. Los ids (`ep-kpi-total`, `ep-kpi-approved`, `ep-kpi-pending`, `ep-kpi-rejected`) se conservan.

**Que cambio.** La **externa** toma el tono suave (`--ep-surface-2`, token nuevo) y envuelve a la **interna** (clara, `--ep-surface`), que lleva rotulo, **valor + chip**, bajada y **curva**. El pie vive en la externa, **fuera** de la interna. Salen los iconos: el color queda en el chip (las pastillas `.ep-pill--*` que el modulo ya tenia). Los **2 sellos** suben a `PROV-20261128-v3-cards`.

**El estado NO viene del Excel: lo deriva el modulo del puntaje** (>= 80 aprobado, 1-49 rechazado, lo demas pendiente).

**Las 4 curvas son honestas: cada una desglosa SU propio numero, y las dimensiones son distintas.** Total -> por **tipo** (Bien / Servicio); Aprobados -> por **tipo**; Pendientes -> por **mes de evaluacion** (+ "Sin fecha"), porque lo que importa ahi es la antiguedad de lo que falta; Rechazados -> por **tipo**. El reparto por tipo es **excluyente** y las series **suman** el numero de su tarjeta.

**El chip del Total es el puntaje medio** de los evaluados (los pendientes sin puntuar no promedian): verde >= 80, ambar >= 50, rojo < 50, gris "Sin evaluados" si no hay ninguno. Los otros tres dicen el **porcentaje del total**.

**"Sin dato" NO es un 0.** Sin desglose: **linea de puntos**, chip gris y ningun valor inventado.

**Los pies usan el filtro que YA existia** (`ep-filter-status`), a diferencia de 📦1126, donde hubo que crear un filtro por tipo. El pie de Total limpia los filtros. Los pies mueven el scroll del **contenedor propio del modulo** (`.ep-content-scroll`) con `caja.scrollTo`, nunca `scrollIntoView` (trampa 253), y **destellan** la tabla con `ep-kpi-flash` (propio del modulo).

**Dos detalles de redaccion que salieron midiendo.** Los pies decian "Ver los 1" y el aviso "1 evaluacion rechazado": ahora concuerdan ("Ver el 1", "1 evaluacion rechazada").

**El CSS va en la hoja propia del modulo**, scopeado bajo `.evaluacion-proveedores .ep-kpis`, **solo con tokens** (`--ep-surface-2` nuevo; `--ep-surface` para la interna) y sin hex en el bloque nuevo. El **modo oscuro no se invento**: este modulo solo repinta el header en oscuro, asi que sus tokens no se invierten y las tarjetas se ven igual que en claro (queda anotado para el owner).

**Bateria.** 100/100 + 22/22 (nuevo, `main/test-evaluacion-proveedores-cards-v2.js`). Barrido amplio: **85 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

**Evaluacion y Seleccion de Proveedores y Contratistas (2.10.1) - las 4 tarjetas del dashboard ya son una card dentro de otra**

**El modelo.** Este modulo **no** es un iframe: vive en `modules/gestion-integral/evaluacion-seleccion/` y su CSS y su JS se piden desde el `index.html` del shell, con **dos sellos**. Todo el HTML va embebido en una **string** (`MARKUP_RAW`) dentro de `evaluacion-seleccion-v2.js`. Las 4 tarjetas (Asociados registrados, Evaluaciones pendientes, Reevaluaciones del mes, No conformidades activas) eran **cards planas**: icono + valor + rotulo, y **tres de las cuatro eran `<button>`**. El modulo **tiene modo oscuro propio** (tokens `--kair-*` + bloque `[data-theme="dark"]`) y **NO tiene scroll propio** (la pagina fluye en el documento).

**Que cambio.** La **externa** toma el tono suave (`--kair-surface-2`, token nuevo, declarado en claro y en oscuro) y envuelve a la **interna** (clara, `--kair-surface`), que lleva rotulo, **valor + chip**, bajada y **curva**. El pie vive en la externa, **fuera** de la interna. Salen los iconos: el color queda en el chip (cinco pastillas nuevas, todas con los tokens del modulo). Los **2 sellos** suben a `EVS-20261128-v3-cards`.

**Las 3 tarjetas que eran boton dejan de serlo** (un boton dentro de un boton es HTML invalido y el click se dispararia dos veces): ahora son `<article>` y **el pie es el boton**. La tarjeta entera sigue clicable como atajo de raton; el pie detiene la propagacion, asi que un click = una navegacion.

**Las 4 curvas son honestas: cada una desglosa SU propio numero, y las dimensiones son distintas.** Asociados -> por **tipo** (Proveedor / Contratista, reparto excluyente); Pendientes -> por **mes de registro** del asociado (+ "Sin fecha"), porque lo que importa ahi es la antiguedad de lo que falta; Reevaluaciones del mes -> por **resultado** (Bueno / Regular / Deficiente); No conformidades activas -> por **estado** (Abierta / En seguimiento). Las 4 series **suman** el numero de su tarjeta.

**Los chips.** Asociados -> el **porcentaje evaluados**; Pendientes y No conformidades -> el **porcentaje del total**; Reevaluaciones -> **el mes** ("nov 2026"), que es lo que le da sentido a "del mes".

**"Sin dato" NO es un 0.** Sin desglose: **linea de puntos**, chip gris y ningun valor inventado.

**Los pies llevan a SU detalle** (aqui no hay tabla a la que bajar: el destino es una **pestana**): Asociados -> Registro, Pendientes -> Evaluacion, Reevaluaciones -> Reevaluacion, No conformidades -> No Conformidades **con el filtro "Abiertas"**. La de Asociados **gano** navegacion: antes no era clicable.

**Dos detalles de datos.** El **estado** de un asociado no viene del servicio: el modulo lo deriva del puntaje. Y el servicio guarda el tipo en **MAYUSCULAS** (`PROVEEDOR` / `CONTRATISTA`): la serie por tipo acepta las dos formas.

**El CSS va en la hoja propia del modulo**, scopeado bajo `.evs-kpi-strip`, **solo con tokens**. El bloque va **antes** del `@media`: si fuera despues, ganaria por orden y la tira nunca se apilaria en movil. Se fueron las reglas muertas del diseno viejo (y con ellas un selector roto que dejo el minificador: `.evs-kpi-.evs-scope`).

**Bateria.** 121/121 + 22/22 (nuevo, `main/test-evaluacion-seleccion-cards-v2.js`). Barrido amplio: **86 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

**Gestion del Cambio (2.11.1) - las 4 tarjetas del dashboard ya son una card dentro de otra**

**El modelo.** Este modulo **no** es un iframe: vive en `modules/gestion-integral/gestion-del-cambio/` y su CSS y su JS se piden desde el `index.html` del shell, con **dos sellos**. Todo el HTML va embebido en una **string** (`MARCADO`) dentro de `gestion-cambio-v2.js`. Las 4 tarjetas (Pendientes, Alto riesgo, Activos, Este mes) eran **cards planas**: icono + valor + rotulo. El modulo **tiene modo oscuro propio** (tokens `--gdc-*` + bloque `[data-theme="dark"]`) y **NO tiene scroll propio** (la pagina fluye en el documento).

**Que cambio.** La **externa** toma el tono suave (`--gdc-surface-2`, token nuevo, declarado en claro y en oscuro) y envuelve a la **interna** (clara, `--gdc-surface`), que lleva rotulo, **valor + chip**, bajada y **curva**. El pie vive en la externa, **fuera** de la interna. Salen los iconos: el color queda en el chip (cinco pastillas nuevas, todas con los tokens del modulo). Los **2 sellos** suben a `GDC-20261128-v2-cards`.

**Los filtros de los pies hubo que crearlos.** El detalle de cada pie es la **tabla de registro**, que solo filtraba por estado y por riesgo. Se agregaron **"Pendientes"** y **"Activos"** al filtro de estado (son **grupos**: el filtro tiene que hablar el mismo idioma que la curva) y un **filtro de mes** nuevo (`gdc-f-mes`) para el pie de "Este mes".

**Las 4 curvas son honestas: cada una desglosa SU propio numero, y las dimensiones son distintas.** Pendientes -> por **estado** (Solicitud / En Evaluacion / Aprobado); Alto riesgo -> por **area ejecutora** (las 5 primeras + "Otras areas"); Activos -> por **tipo de cambio** (el primero marcado; los que no tienen, a "Sin tipo"); Este mes -> por **nivel de riesgo** (Alto / Medio / Bajo / Sin nivel). Las 4 series **suman** el numero de su tarjeta.

**Los chips.** Pendientes, Alto riesgo y Activos dicen el **porcentaje del total** (ambar / rojo / azul / gris); Este mes dice **el mes** ("nov 2026").

**"Sin dato" NO es un 0.** Sin desglose: **linea de puntos**, chip gris y el pie dice "Sin ..." y **se deshabilita** (el `disabled` va en el **boton**, no en el `span` del texto: un span dentro de un boton no lo deshabilita).

**El scroll.** Este modulo no tiene scroll propio: el pie baja al **ancestro scrolleable** con `scrollTo` (**nunca** `scrollIntoView`) y la tabla **destella** (`gdc-kpi-flash`, propio del modulo).

**Dos defectos que se corrigieron.** El mes se sacaba con `new Date(ch.fecha)`: el ISO se parsea como UTC y en Colombia el dia 1 caia en el mes anterior (ahora el mes se **lee del texto**). Y las metricas vivian sueltas en `#renderMetrics`: ahora salen de funciones puras (`metricasGdc`, `bucketGdc`) que tambien usa la tabla y los filtros.

**El CSS va en la hoja propia del modulo**, scopeado bajo `.gdc-scope .gdc-kpis`, **solo con tokens**. El bloque va **antes** del `@media`: si fuera despues, ganaria por orden y la tira nunca se apilaria en movil. Se fueron las reglas muertas del diseno viejo.

**Bateria.** 94/94 + 10 mordidas (nuevo, `main/test-gestion-cambio-cards-v2.js`); el test del submodulo sigue en 69/69. Barrido amplio: **87 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

**3.1.4 Evaluaciones Medicas - las 4 tarjetas del resumen ya son una card dentro de otra**

**El modelo.** Este **submodulo** no es un iframe: vive en `modules/gestion-salud/evaluaciones-medicas/evaluaciones-medicas-v2.js`, se pide desde el `index.html` del shell con **dos sellos** (`EMO-20261128-v9-cards`) y **inyecta su propio marcado** (`marcadoVista()`), con los **107 ids** del prototipo intactos. El CSS esta en su propia hoja (`evaluaciones-medicas-v2.css`), scope `.emo-scope`, y el modulo tiene **modo oscuro propio** (ya existia: `data-theme="dark"` y `dark-legacy`). El modulo **no tiene scroll propio**: el scroll lo lleva el ancestro scrolleable de la app, asi que el pie baja con `scrollTo` y nunca con `scrollIntoView`.

**Que cambio.** Las 4 tarjetas (Total certificados, Aptos y vigentes, Requieren atencion, Vencidos o no aptos) eran planas (icono + numero + rotulo) y tres de ellas eran `<button>` que filtraban la tabla. Ahora son **card dentro de card**: la **externa** con el tono suave (token nuevo `--kair-surface-2`) y el pie, la **interna** (clara, `--kair-surface`) con rotulo, **valor + chip**, bajada y **curva**. El pie es un **boton** (`data-emo-foot`) y vive **fuera** de la interna; la tarjeta sigue siendo clicable como atajo y el pie frena la propagacion (un click = una navegacion).

**Las 3 tarjetas de estado se reparten (decision del owner).** Total = Aptos y vigentes + Requieren atencion + Vencidos o no aptos. El reparto es **excluyente**: `vigente|sin-vencimiento` -> vigentes, `por-vencer|aplazado` -> atencion, `vencido|no-apto` -> criticos. Antes un certificado "por vencer" contaba en los dos primeros grupos y la suma de los 3 no daba el total.

**Las 4 curvas son 4 dimensiones DISTINTAS y cada una suma el numero de SU tarjeta.** Total -> por **tipo**; Aptos y vigentes -> por **mes de vencimiento** (12 meses + "Sin vencimiento" + "Mas de 12 meses", con el mes leido del TEXTO de la fecha); Requieren atencion -> por **concepto** de aptitud; Vencidos o no aptos -> por **area** (max 8 + "Otras areas"). Sin dato = **linea de puntos**, nunca un 0.

**Los pies necesitan 2 filtros de grupo NUEVOS.** `requieren-atencion` y `vencidos-o-no-apto`: cada pie filtra **exactamente** lo que cuenta su tarjeta (trampa 259). Se quito la opcion muerta "Historico".

**Tres defectos corregidos.** (1) El pie de atencion decia "SinCertificates que requieren atencion". (2) El `<select>` estatico usaba dos valores que **nadie filtra** (`porvencer`, `noapto`): ahora coinciden con los del runtime (`por-vencer`, `no-apto`). (3) Los chips de porcentaje decian "0% del total" cuando no habia datos: ahora dicen "Sin datos".

**Lo que NO se cambio.** El formulario de captura, la tabla, el detalle, el marco normativo, los documentos de referencia, el puente (`main/evaluaciones-medicas-bridge.js`), los 107 ids del contrato y el modo oscuro del modulo.

**Bateria.** 114/114 + 12 mordidas (nuevo, `main/test-evaluaciones-medicas-cards-v2.js`); el test del modulo sigue en 96/96. Barrido amplio: **89 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

**Home de Gestion Humana - las 3 tarjetas del Resumen ya son una card dentro de otra**

**El modelo.** Este **home** no es un iframe: vive en `modules/gestion-humana/gestion-humana-home.js`, su CSS en `modules/gestion-humana/gestion-humana-home.css`, y se piden desde el `index.html` del shell con **dos sellos** (`GH-20261128-v2-cards`). El home **tiene scroll propio** (`.gh-home-scroll { overflow-y: auto; }`), asi que los pies cambian de tab y no hacen scroll. Los tokens del modulo viven en `.gh-shell`, y el bloque oscuro es el que ya existia (`[data-theme="dark"] .gh-shell, [data-theme="dark-legacy"] .gh-shell`): ahi se agregaron los 5 tokens de los chips.

**Que cambio.** Las 3 metricas del tab Resumen (Contrataciones en proceso, Onboarding completados, Procesos cancelados) eran planas (rotulo + valor + bajada + **barra de progreso**). Ahora son **card dentro de card**: la **externa** con el tono suave (`--bg-color`) y el pie, la **interna** (clara, `--widget-bg-color`) con rotulo, **valor + chip**, bajada y **curva**. El pie es un `<button>` (`data-gh-foot`) y vive **fuera** de la interna.

**El HERO no se toco** (lo pidio el owner). La fila del hero y la de las metricas comparten altura (`align-items: stretch`), asi que las cards mas altas estiran el hero un poco: su diseno no cambia, pero su alto si.

**El chip dice lo que FALTA y el tono lo pone el DATO.** En proceso: "N por cerrar" (ambar) o "Al dia" (verde). Completados: "N finalizados" (verde) o "Ninguno finalizado" (gris). Cancelados: "N descartados" (rojo) o "Sin descartes" (**gris**: 0 cancelados no es una alarma). Sin contrataciones: "Sin datos" (gris). 5 tokens nuevos: `--gh-mint-soft`, `--gh-amber-soft`, `--gh-red-soft`, `--gh-slate` y `--gh-slate-soft`, con sus pares en oscuro (rgba .16).

**Las 3 curvas son la EVOLUCION de los ultimos 12 meses** (en un home la curva NO es un desglose que sume el numero de la card). Cada una mira su propio hecho: en proceso por mes de inicio (`memoFecha` o `createdAt`), completados por mes de finalizacion (`s400Fecha` o `updatedAt`), cancelados por mes de descarte (`updatedAt`). El mes se **lee del texto** de la fecha local y las marcas con hora (UTC) se pasan a la local. Sin dato = **linea de puntos**, nunca un 0.

**No hubo que tocar el backend.** El home ya traia la lista completa de contrataciones; ahora se guarda en `kpis.contratacionesLista` y de ahi salen las 3 series.

**Los 3 pies van a la vista "Contratacion".** El de cancelados dice **"Ver Contratacion"** y no "Ver los cancelados": esa vista tiene bloques EN PROCESO y COMPLETADOS y **no lista los cancelados**, asi que el pie no promete lo que la vista no muestra.

**Un defecto del arnes que se corrigio.** El mini-DOM del test del 3.1.4 (`main/test-evaluaciones-medicas-cards-v2.js`) **duplicaba** el nodo en `appendChild` (no lo movia de padre): las 4 tarjetas se contaban como 8. Ahora `appendChild` **mueve** el nodo, como el DOM real, y ese test sigue en 114/114.

**Bateria.** 74/74 + 12 mordidas (nuevo, `main/test-gestion-humana-cards-v2.js`); el test del 3.1.4 sigue en 114/114 y el existente del modulo en 96/96. Barrido amplio: **90 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

**Gestion Humana - la seccion de Afiliaciones sale del modulo (los 4 certificados quedan en la ficha)**

**La decision.** El owner decidio ELIMINAR la seccion (no fusionarla): el dato de seguridad social ya se ve y se valida en Base de Personal, asi que la vista transversal era duplicada. Del modulo salen el tab del nav, la tarjeta del grid de areas, el `case` del switch, el titulo, el componente y la carpeta `modules/gestion-humana/afiliaciones/` (index.js, index.css, index.html). El home pasa de 9 a 8 areas.

**Lo que la vista aportaba, y hay que separar ANTES de borrar.** (1) La VISTA TRANSVERSAL (5 KPIs 4/4 de toda la plantilla + tabla de quien falta que): era lo DUPLICADO y se va. (2) Los 4 CERTIFICADOS EN PDF: NO estaban duplicados, porque la ficha del trabajador solo mostraba el dato, no el archivo. Esos se REUBICARON a la pestana "Afiliaciones" de la ficha: cada tarjeta de afiliacion (EPS, Pension, ARL, Caja) lleva debajo su bloque de certificado, con los MISMOS 4 canales que usaba la vista (`ghListDocumentosAfiliaciones`, `ghSubirDocumentoAfiliacion`, `ghAbrirDocumentoAfiliacion`, `ghEliminarDocumentoAfiliacion`) y la MISMA tabla `gh_documentos_afiliaciones`. 0 backend, 0 migraciones, 0 datos.

**Lo que NO se toco.** El puente (los 5 handlers `gh:*documento-afiliacion`), el schema (la tabla y su `UNIQUE(empresa_id, trabajador_id, tipo_afiliacion)`), el preload, los 8 modulos restantes y Carpetas: Carpetas abre los soportes del pipeline en LECTURA (`_abrirSoporteContratacion`) y no lee datos de afiliacion.

**El conteo dejo de ser texto fijo.** El "9 vistas" estaba escrito en el HTML del home. Ahora sale de `CARDS.length`, con el `id="gh-areas-count"` que lo recibe: si manana vuelve o se agrega una vista, el numero se corrige solo.

**El hallazgo: los paneles del modal se ven TODOS.** Al medir la ficha aparecio que "Informacion Personal", "Datos Laborales" y "Afiliaciones" se muestran a la vez aunque solo uno este activo. La causa NO es de esta ronda: la regla `.bp-detail-grid { display: grid }` del CSS del modulo le gana al atributo `hidden` (el `[hidden]` del navegador es estilo de agente y una clase de autor lo sobrepasa), y tanto la regla como los paneles con `hidden` ya estan en `HEAD`. Este cambio solo mete una caja mas dentro de la tarjeta de cada afiliacion. Queda pendiente de una ronda propia con el owner.

**Bateria.** 74/74 + 12 mordidas (nuevo, `main/test-gestion-humana-sin-afiliaciones.js`); el test del 📦1132 sigue en 74/74 + 12 mordidas. Barrido amplio: **91 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

**Gestion Humana - se parte en DOS modulos (Fase A: el andamiaje)**

**La decision.** El modulo "Gestion Humana" deja de existir como nombre de modulo y queda en dos: **"Seleccion y Contratacion"** (frente de entrada: Resumen, Dashboard, Contratacion, Firma electronica) y **"Gestion del Personal"** (la vida del trabajador: Resumen, Dashboard, Base de Personal, Carpetas, Vacaciones, Permisos y Estados, Comunicacion). "Gestion Humana" **sigue siendo el rotulo de la seccion** del sidebar (el area no se parte), pero deja de ser clave en el codigo.

**El nombre es clave en 6 lugares.** `SIDEBAR_BUTTONS` (una entrada por modulo: sin ella el modulo NO se pinta, porque la tarjeta se busca por nombre exacto), `SIDEBAR_SECCIONES.modulos`, `ALL_SUBMODULES` (Seleccion y Contratacion -> Contratacion; Gestion del Personal -> Base de Personal), `MODULOS_VALIDOS` (backend), `MODULOS_USUARIO` y `MODULOS_POR_ROL["Recursos Humanos"]` (modal de permisos) y el dispatch (`showModuleHome` con una rama para los dos, `showSubmoduleContent` con cada vista en su modulo). Las dos listas de modulos (backend y modal) tienen que ser **IDENTICAS**: el checkbox manda el nombre exacto y el backend rechaza lo que no conoce, sin error visible.

**La migracion de permisos.** `INSERT OR IGNORE ... SELECT` (x2) + `DELETE`, dentro de `initDbOnce` y despues del `CREATE TABLE` de `usuario_modulos`, con `try/catch`. Quien tenia "Gestion Humana" recibe los dos con el mismo `permitido`; la fila vieja se borra; y lo que un admin haya puesto a mano NO se pisa (por eso es OR IGNORE y no OR REPLACE). El test lo prueba contra un SQLite real (node:sqlite).

**El filtro por normativa (el hallazgo).** `filtrarModulosPorNormativa` traduce el nombre del modulo a un numero del 0312 y, si no encuentra, **prueba por coincidencia parcial**. "Gestion Humana" caia por ahi al 2; **"Seleccion y Contratacion" no coincide con nada** (`startsWith("Gestion")` da falso) y **desaparecia del sidebar sin error de consola**. Se fijan los dos numeros a mano en 2: es el mismo numero que tomaba el modulo viejo, asi que el cambio de nombre no altera a quien le aparece el modulo.

**El home NO se duplico: se parametro.** Una sola clase `GestionHumanaHome`. El diccionario `GH_PERFILES` declara que vistas tiene cada modulo; de ahi salen el nav (`_navItems()`) y el grid de areas. El titulo del header y el breadcrumb dicen el **nombre del modulo** (`_updateModuleTitle()`) y las vistas se montan con `this.moduleName` (no el nombre viejo quemado). El nombre viejo se conserva como **perfil completo** (todas las vistas) para la migracion y las pruebas. **"Seleccion" todavia NO existe**: es la Fase B, y no se agrego al nav para no mostrar un area sin componente.

**Los sellos.** Cambiaron `renderer.js`, el home y `config-viewer.html`: los tres subiéron su sello. El shell del home se pide por `fetch` y **tambien** lleva sello, porque sin el el navegador sirve la version vieja (sin los `id` del titulo y el breadcrumb) y el titulo se queda en "Gestion Humana".

**Verificacion visual.** Maqueta con los componentes reales: el modulo 1 (claro y oscuro) con 4 pestanas y 3 areas, el modulo 2 (claro y oscuro) con 7 pestanas y 6 areas ("6 vistas"), y el **sidebar** con la funcion real del renderer: las 2 tarjetas nuevas **entran completas en una linea, sin elipsis**, en claro y en oscuro. Cero desbordes horizontales y 0 errores de consola.

**Bateria.** 35/35 + 13 mordidas (nuevo, `main/test-gestion-humana-dos-modulos.js`); el test del sidebar sigue en 33/33 (la seccion ahora lista 2 tarjetas) y el del 📦1132 en 74/74 + 12 mordidas (se le actualizo el sello del componente). Barrido amplio: **92 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

**Gestion Humana - la vista "Seleccion" (Fase B: el tablero de candidatos)**

**Que llego.** La vista nueva del modulo 1: un tablero de **3 columnas**, una por etapa de la seleccion (Memo por recibir, Por contactar, Examenes por coordinar), con su contador y las tarjetas de los candidatos. Cada tarjeta trae los datos del candidato (nombre, cargo, sede, cedula, fecha de ingreso) y el **estado de las 3 etapas con su fecha**. El **alta del proceso nace aca** (el pipeline arranca en el paso 1, que es el memo): la vista de Contratacion ya no ofrece el boton "Nueva Contratacion" y sus dos mensajes de vacio ya no lo prometen.

**No se duplico la maquinaria: es una SUBCLASE.** `SeleccionComponent extends ContratacionComponent`. El pipeline de 6 pasos, el modal de detalle, los soportes por paso y el alta ya existian y estaban probados: copiarlos era duplicar 1.300 lineas para que se desincronicen. Lo unico que cambia es el **ambito**, y eso esta en un hook: `_scopeFilter(c)` (la base: etapas 4 a 6 + los completados; la subclase: etapas 1 a 3 en proceso). Un candidato no aparece en las dos vistas, y uno cancelado no aparece en ninguna. **0 backend**: `gh:list-contrataciones` ya devuelve `pasoActual` y, por paso, su booleano y su fecha.

**Un bug preexistente que salio en el camino.** En `_loadSedes` la variable `self` no existia (el `ReferenceError` lo tragaba el `catch`), asi que `sedesById` quedaba vacio y **el nombre de la sede nunca se resolvia** en ninguna tarjeta. Agregada la linea que faltaba.

**Bateria.** 29/29 + 12 mordidas (nuevo, `main/test-gestion-humana-seleccion.js`): el test lee las **3 columnas del HTML real** (si la vista pierde una columna, el test cae) y comprueba que los ambitos no se crucen, que la vista sea una subclase y no una copia, que el alta nazca en Seleccion y que el home la monte. Barrido amplio: **95 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

**Gestion Humana - el Dashboard se parte por modulo (Fase C)**

**Un solo componente que bifurca por `this.moduleName`.** El modulo 1 muestra **metricas de ingreso** (6 KPIs: Procesos de Ingreso, En Seleccion, En contratacion, Completados, Ingresan Esta Semana, Cancelados) y **4 charts nuevos** (Candidatos por Etapa, Pipeline de Contratacion, Procesos por Estado, Ingresos por Mes). El modulo 2 sigue con lo de personal y ausencias, y su KPI de "Contrataciones" (que ya no aplicaba) se cambio por **"Vacaciones Registradas"**. Cada dashboard muestra **los accesos rapidos de SU modulo**.

**Cada modulo pide SOLO lo que usa.** Antes se pedian las 4 fuentes siempre y **"vacaciones" se descartaba**; ahora el modulo 1 pide una y el modulo 2 pide tres. De paso, un defecto real: **"Ingresan Esta Semana" contaba los cancelados**.

**La fila que no toca se oculta con `display`, no con `hidden`.** Las dos filas de charts viven en el mismo HTML y la del perfil se esconde con `style.display = "none"`: la fila es un `display: grid` de autor y el `[hidden]` del navegador es estilo de agente (trampa 282), asi que no la esconderia.

**Un bug que encontro el test.** En el chart de "Procesos por Estado" se usaba `this._escHtml(...)` **dentro de un `map`**: dentro del callback `this` no es el componente, y el chart reventaba al pintarse.

**Bateria.** 28/28 + 10 mordidas (nuevo, `main/test-gestion-humana-dashboard-modulos.js`): comprueba el perfil, que fuentes pide cada modulo, los KPIs de cada uno, los 4 charts de ingreso, que los accesos rapidos apunten a vistas del propio modulo (contrastados contra el perfil del home) y que la fila que no toca se oculte con `display`.

**Gestion Humana - la costura del paso 5 y los enlaces que cruzan (Fase D)**

**El bus valida el destino.** El bus `gh-shell-navigate` montaba la vista que le pidieran, viniera del modulo que viniera: un atajo podia sacar al usuario de su modulo. Ahora el home **solo navega a vistas de SU perfil**; si le piden una de otro modulo, **no navega** y le dice donde esta ("«Vacaciones» esta en el modulo «Gestion del Personal»."). Las **vistas transversales** (la ficha del trabajador) son la excepcion y estan declaradas a mano.

**El paso 5 lleva "Ir a la ficha del trabajador".** El paso 5 (Afiliaciones) es la costura entre los dos modulos: la **marca** vive en el pipeline (modulo 1) y el **dato** vive en la ficha del trabajador (modulo 2). El boton aparece si el proceso tiene `trabajadorId`; si no, dice que hay que vincular la cedula. Al pulsarlo **se cierra el modal** y se abre la ficha 360° del trabajador (datos personales, laborales, **seguridad social**, vacaciones, permisos y documentos). Esa vista (`TrabajadorDetalleComponent`) **ya existia en el repo pero nadie la montaba**: ahora es una vista transversal del home, y su boton "Volver" dejo de decir "Volver a Base de Personal" (ya no solo se abre desde alla).

**Bateria.** 16/16 + 8 mordidas (nuevo, `main/test-gestion-humana-costura.js`): el bus no saca al usuario de su modulo (y avisa donde esta), la ficha es transversal, el paso 5 lleva el enlace (y no aparece sin ficha), el boton manda al bus con el id y el home monta la ficha con ese id. Barrido amplio: **95 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.

**Las tres rondas siguen SIN COMMIT** (el owner accumulo para validar): en el arbol quedan las cuatro rondas (andamiaje, Seleccion, dashboard, costura), con sus cuatro tests nuevos, a la espera de autorizacion.
**Gestion Humana - el Resumen tambien es de un modulo (Fase F)**

**El Resumen era la ultima pantalla con la cara del modulo viejo.** Las mismas 3 tarjetas (todas de contratacion) y el mismo hero ("Talento humano bajo control - trabajadores activos") en los dos modulos. Ahora el modulo 1 mide el **ingreso** (hero "El ingreso, bajo control" + procesos en curso, con sus 3 tarjetas de siempre) y el modulo 2 mide **la vida del trabajador**, con 3 tarjetas propias y **0 backend**: **Trabajadores afiliados** (tienen EPS, pension, ARL y caja; el chip dice cuantos les falta), **Expedientes completos** (de los KPIs globales de expedientes) y **Ausencias registradas** (vacaciones + permisos de los ultimos 12 meses; el chip dice cuantas estan en curso).

**El bug que arregla.** El pie de cada tarjeta asignaba `currentView` **directo**, sin pasar por el bus validado de la 📦1138: desde "Gestion del Personal" se entraba a **"Contratacion"**, que es del modulo 1, y el home la montaba sin mirar el perfil (el usuario quedaba en una vista sin pestana activa). Ahora el pie pasa por el camino validado (`_irAVista`: si la vista es de otro modulo, no navega y avisa donde esta), el home tiene un **blindaje** (nunca monta una vista que no sea de su perfil) y las 3 tarjetas del modulo 2 apuntan a vistas suyas (Base de Personal, Carpetas, Vacaciones).

**Cada modulo pide SOLO lo suyo.** El modulo 1 pide el pipeline; el modulo 2, el padron + expedientes + vacaciones + permisos. Antes los dos pedian personal y contrataciones siempre.

**De paso, una serie de 12 meses en vez de dos:** la serie con filtro por estado ahora **delega** en la serie general, asi que la ventana se calcula una sola vez en el codigo.

**Verificacion visual.** Maqueta con el home real: el Resumen de los dos modulos en **claro y en oscuro**, con sus 3 tarjetas, sus curvas y sus pies; **0 elementos fuera de pantalla** (1280 = 1280) en los dos; y el blindaje probado en vivo (forzar "Contratacion" desde el modulo 2 vuelve al Resumen con el aviso).

**Bateria.** 25/25 + 8 mordidas (nuevo, `main/test-gestion-humana-resumen-modulos.js`): el perfil de cada modulo, que sus 3 tarjetas sean las suyas y con pies de su perfil, que el pie valide, que el home no monte vistas ajenas y que fuentes pide cada modulo. El test de cards-v2 se adapto (monta el modulo 1, que es el que tiene las tarjetas de contratacion) y sigue en 74/74 + 12 mordidas. Barrido amplio: **96 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.
**Las cinco rondas quedan commiteadas** en 📦1135-1139 (andamiaje, seleccion, dashboard, costura y Resumen), con sus cinco tests nuevos, y **pusheadas** a `origin/Dev-Port` (junto con 📦1133 y 📦1134).
**Gestion Humana - los `hidden` que no escondian (la ficha del trabajador)**

**El bug (preexistente).** El `[hidden]` del navegador es **estilo de agente**: una clase de autor que define `display` lo sobrepasa y el atributo `hidden` deja de esconder. En el CSS de Base de Personal faltaba la regla `[hidden] { display: none; }` en 4 clases. Lo que se veia (medido en el navegador, no supuesto): **los 3 paneles del modal de la ficha a la vez** (los 2 ultimos con `hidden=true` pero con 366 px y 377 px de alto), **el menu de Sede abierto encima de la tabla** sin hacer clic (tapaba la columna "Estado"), y en el **modo ver** el nombre **con sus inputs** y los **3 botones** (Editar, Cancelar y Guardar) a la vez.

**El fix: 4 reglas, con el patron que el archivo ya usaba.** `.bp-detail-grid[hidden]`, `.bp-sede-dropdown__menu[hidden]`, `.bp-detail-header__name[hidden]` y `.bp-detail-header__actions[hidden]` → `{ display: none; }`. El modulo **ya tenia** 2 reglas asi (`.bp-modal[hidden]` y `.bp-actions-dropdown__menu[hidden]`): el fix **completa el patron**. La del header va **despues** de `.bp-detail-header__name[data-edit]` porque empatan en especificidad. **El JS no se toco**: `p.hidden = true` si pone el atributo `hidden` en el DOM; el problema era 100% del CSS.

**Verificacion visual.** Maqueta con el componente y el CSS reales: antes 3 paneles visibles a la vez y el menu de Sede flotando sobre la tabla; despues **1 panel visible** y los otros 5 con alto 0, el cambio de pestaña levanta el nuevo y baja el anterior, en **modo ver** no hay ni un input a la vista y solo se ve "Editar", en **modo edicion** desaparecen el nombre y "Editar" y quedan "Cancelar" y "Guardar", y el menu de Sede queda cerrado hasta que se abre. En **claro y en oscuro**, con **0 elementos fuera de pantalla** (1280 = 1280).

**Bateria.** 11/11 + 6 mordidas (nuevo, `main/test-gestion-humana-ficha-paneles.js`). El check que importa es el **barrido**: cruza las clases del CSS que tienen `display` de autor con las que el JS esconde con `hidden` y exige que **ninguna** se quede sin su regla `[hidden]`, asi el bug no vuelve. Barrido amplio: **97 verdes, 0 rojos**. Barrido de caracteres no latinos y de fin de linea: **0 problemas**.
Gestion Humana - el Dashboard de Seleccion y Contratacion con las cards del Panel de Control (📦1142)

**Lo que pidio el owner.** Las cards de los indicadores de "Seleccion y Contratacion" con el estilo del Panel de Control, pero como una evolucion: 3 cards en vez de 6 numeros.

**El hallazgo que evita el calco.** El modulo **ya tenia** ese diseno en su propio Resumen (`.gh-metric--v2`, la 📦1132): card dentro de card con curva de 12 meses, chip de estado y pie "Ver detalle" que es el boton. El Dashboard era el unico que seguia con la barra vieja de 6 KPIs. Ademas, el CSS del Panel de Control esta scopeado bajo `.kair-premium` y el modulo **no tiene** ese scope: traerlo habria arrastrado todo el tema del Panel. La evolucion es reusar el lenguaje que el modulo ya usa, para que las dos pantallas del modulo se vean como una sola. **Cero reglas de CSS nuevas.**

**Una sola implementacion.** La ventana de 12 meses, la curva y el marcado de la card viven en `modules/gestion-humana/shared/kpi-cards.js` (`window.GHKpiCards`). El Resumen delego en el y el Dashboard lo usa: si se duplica, cada vista cuenta los meses por su cuenta y las curvas dejan de coincidir (trampa 293).

**Las 3 cards.** "Procesos de ingreso" (curva real de los iniciados por mes, `createdAt`), "En proceso" (**sin curva**: es el estado de hoy y la base no guarda el historico de estados, asi que dibuja la linea de puntos, nunca un 0 inventado) y "Completados" (curva real de los cerrados por mes, `s400Fecha`). Los 6 numeros de la barra vieja siguen TODOS a la vista: el total es el valor, y el desglose, los de esta semana y los cancelados van en el chip y en la bajada. El pie usa el bus del modulo (`gh-shell-navigate`), asi que el home valida que la vista sea de su perfil (trampa 292). El modulo de Gestion del Personal **no cambia** (decision del owner).

**Verificacion visual.** Maqueta con el componente y el CSS reales del repo, en claro y en oscuro. Medido en el navegador: viewport 1280, sin scroll horizontal, las 3 cards de 375 px y el chip mas largo (199 px) dentro.

**Bateria.** 33/33 + 9 mordidas (nuevo, `main/test-gestion-humana-dashboard-cards-v2.js`); bateria amplia 97/0; barrido CJK/EOL 0.

Gestion Humana - las cards del Dashboard, a la mitad de alto (📦1143)

**Lo que pidio el owner.** "Reduce a la mitad el alto: has que cuadren todos los elementos y textos de manera coherente para que no se vea mal con relacion a su espacio y estructura" (con una captura de la app real).

**La causa del alto.** Las 3 cards de la 📦1142 median **230 px** cada una. No era solo el aire: la curva se dibuja con `width:100%` + `height:auto` sobre un viewBox de 200x34, asi que en el Dashboard (donde la card es el doble de ancha que en el Panel) la curva **se estira con el ancho** y se come el alto de la card.

**Las dos piezas.** (1) **La curva plana**: el alto del viewBox pasa a ser un **parametro** del helper (`spark(serie, id, alto)`); el Resumen sigue con 34 y el Dashboard pide 12. El padding vertical y los radios (halo y punto) **se escalan con el alto**, para que el punto final no se salga. Sin `preserveAspectRatio`: la curva no se deforma, se ve baja. (2) **La variante compacta del CSS del Dashboard** (`.db-kpi-cards`): aprieta la interna, el rotulo, el valor, el chip, la bajada, la curva y el pie. El CSS del modulo (`gh-metric--v2`) **no se toca**: el Resumen queda igual.

**La trampa que casi se lleva la ronda (297).** La primera version de la variante compacta **no compactaba nada**: las reglas del modulo son `.gh-metric.gh-metric--v2 .gh-metric__inner` (3 clases) y las nuevas eran `.db-kpi-cards .gh-metric__inner` (2 clases) → **el modulo ganaba por especificidad** y la card seguia igual de alta (medido: 192 px; el aire no se habia movido). La variante tiene que llevar **un `.gh-metric--v2` mas** (4 clases). El test propio muerde esa regresion.

**Lo que quedo cuadrado.** El chip va **centrado** con el valor (`align-items: center`): con `baseline` (lo del modulo) el chip empuja la fila hacia abajo y la card crece. La fila del valor perdio el margen de 12 px (quedo en 3 px).

**Resultado medido en el navegador (no estimado).** La card paso de **230 px a 122 px** (el 53% del alto original), las 3 iguales, sin scroll horizontal (1280 = 1280) y nada desbordado: ni el chip mas largo ("3 en seleccion - 2 en contratacion", 181 px), ni los rotulos, ni las bajadas.

**Verificacion visual.** Maqueta con el componente y los CSS reales del repo, en claro y en oscuro: rotulos, valores, chips, bajadas, la curva (la real con su punto final y la de "en proceso" con la linea de puntos) y el pie "Ver detalle", todo dentro de su caja.

**Bateria.** 19/19 + 9 mordidas (nuevo, `main/test-gestion-humana-dashboard-cards-compactas.js`); el test de la 📦1142 se adapto y sigue en 33/33 + 9 mordidas; bateria de Gestion Humana 19/19; bateria amplia 96 verdes / 3 rojos de entorno (el Python embebido sin stdlib y el binding nativo de `@napi-rs/canvas` que necesita `pdfjs-dist`); barrido CJK/EOL 0.

Gestion Humana - Seleccion y Contratacion con las cards del modulo (📦1144)

**Lo que pidio el owner.** Las capturas de las vistas "Seleccion" y "Contratacion": sus indicadores seguian con la **barra vieja** de 4 numeros planos, mientras el Dashboard ya tenia las cards del modulo (📦1142, compactadas en la 📦1143). El modulo se veia de dos maneras.

**La decision que se le pregunto.** En la vista de Contratacion, si "En proceso" cuenta todos los procesos en curso o solo los de las etapas 4 a 6 que muestra esa pantalla. **El owner eligio solo las etapas 4 a 6**: el numero tiene que cuadrar con el tablero de abajo. (Al revisar el codigo se vio que el filtro `_scopeFilter` ya se aplicaba al cargar: la pregunta sirvio para dejarlo explicito y no cambiar el numero.)

**Las 4 cards de cada vista (ningun numero de la barra se pierde).** En Seleccion: Candidatos en seleccion, Memo por recibir, Por contactar y Examenes por coordinar. En contratacion: Total procesos, En proceso (el desglose de las etapas 4 a 6), Completados e Ingresan esta semana. Cada curva cuenta **la fecha de su etapa** (`memo_fecha`, `contacto_fecha`, `examenes_fecha`, `s400_fecha`, `fecha_ingreso`: el bridge las escribe cuando se marca el paso), asi que son REALES.

**El pie ya no cambia de vista: lleva a la seccion de la MISMA pantalla.** El pie de la card "Memo por recibir" baja a la columna del memo y la marca un instante (`gh-destacado`, la quita el mismo temporizador). El contrato de la card (trampa 296) dice que el pie es el boton, no a donde tiene que ir: eso lo decide quien la pinta (trampa 298).

**El CSS compacto se mudo al archivo COMPARTIDO del modulo** (`shared/kpi-cards.css`): lo usan las 3 pantallas y no son 3 copias que se desincronizan. El grid paso a `repeat(auto-fit, minmax(240px, 1fr))`: el mismo grid sirve para las 3 cards del Dashboard y para las 4 de cada vista. El CSS del modulo (`gh-metric--v2`) NO se toco: el Resumen sigue con su card alta.

**Un chip que no cabe hace crecer la card.** El desglose de "En proceso" (238 px) no cabia en la card de 282 px: la fila saltaba de linea y la card crecia 25 px. Se abrevio a "1 firma - 1 afiliacion - 0 activacion" (181 px) y las 8 cards quedaron en **116 px**. Medido en el navegador: viewport 1280, sin scroll horizontal y nada desbordado.

**Verificacion visual.** Maqueta con el componente y los CSS reales del repo, en claro y en oscuro: las 8 cards (4 por vista) con sus curvas, sus chips y sus pies, encima de su tablero real.

**Bateria.** 27/27 + 8 mordidas (nuevo, `main/test-gestion-humana-vistas-cards-v2.js`); los 4 tests afectados por la mudanza del CSS y los sellos se adaptaron; bateria de Gestion Humana 20/20; bateria amplia 97 verdes / 3 rojos de entorno (el Python embebido sin stdlib y el binding nativo de `@napi-rs/canvas` que necesita `pdfjs-dist`); barrido CJK/EOL 0.

Gestion Humana - las cuatro pantallas del modulo de Personal con las cards (1145)

**Lo que pidio el owner.** Las 4 capturas del modulo "Gestion del Personal" (Dashboard, Vacaciones, Permisos y Estados, Comunicacion): sus indicadores seguian con la **barra vieja** de numeros planos, mientras el Dashboard de ingreso ya tenia las cards del modulo.

**El owner cambio la decision de la 1142.** En la 1142 el modulo de personal se dejo con su barra; ahora pidio las cards tambien. Preguntado que contar en el Dashboard, **eligio 3 cards con la historia** (no 7 cards, una por numero): Total personal (chip "N activos - N retirados", curva de **altas por mes** con `fechaIngreso`), Ausencias de hoy (chip "N incapacitados - N maternidad", bajada "N en vacaciones - N permisos activos", **curva de puntos**: es un estado de hoy) y Vacaciones registradas (chip "N aprobadas", curva de **solicitudes por mes** con `fechaSolicitud`). Los pies van a vistas hermanas del modulo por el bus (`personal`, `permisos`, `vacaciones`).

**Las otras tres pantallas (1 KPI -> 1 card).** Vacaciones (4): Pendientes (curva de solicitudes), Aprobadas (curva de aprobaciones), Disfrutadas (curva de inicios) y Por notificar a cliente (estado de hoy, sin curva; el chip dice cuantas ya se avisaron). El pie **cambia el tab** de la tabla y baja a ella. Permisos (5): Permisos activos, Incapacidades, Maternidad, Paternidad y Luto; cada curva cuenta **la fecha de inicio de SU tipo** (con el historico, no solo lo abierto hoy) y el pie **deja la lista en el filtro** que explica ese numero. Comunicacion (4): Anuncios activos (curva de publicaciones), Urgentes (curva de publicaciones urgentes), Mensajes recibidos y Mensajes enviados (curva del `createdAt`); el pie **cambia el tab** (anuncios / mensajes) y baja al contenido.

**El "bajar y marcar" es UNO.** El helper compartido gano `GHKpiCards.irA(contenedor, ancla)`: baja a la seccion y la marca con `gh-destacado` un instante.

**El grid bajo a 220 px y hay un modificador para las 5 cards.** Con `minmax(240px, 1fr)` las 5 cards de Permisos quedaban **4 + 1** (una sola abajo, con un hueco al lado). El grid compartido bajo a `minmax(220px, 1fr)` y esa vista lleva `gh-cards--5`: **5 en una fila** y, si no caben, **3 + 2** (nunca una sola en la ultima fila).

**Medido en el navegador.** Viewport 1280: Dashboard **3 cards de 380 px** (122 px de alto), Vacaciones **4 de 282 px** (116 px), Permisos **5 de 223 px** (126 px), Comunicacion **4 de 282 px** (116 px). Sin scroll horizontal (1280 = 1280) y nada desbordado.

**Verificacion visual.** Maqueta con los componentes y los CSS reales del repo, en claro y en oscuro: las 16 cards con sus curvas, chips y pies, encima de sus tablas reales.

**Bateria.** 34/34 + 8 mordidas (nuevo, `main/test-gestion-humana-personal-cards-v2.js`); 4 tests de rondas anteriores adaptados (2 fijaban el estado viejo del modulo de personal y 4 fijaban sellos viejos); bateria de Gestion Humana 21/21; bateria amplia 97 verdes / 3 rojos de entorno; barrido CJK/EOL 0.

Gestion Humana - el Dashboard de Personal sin accesos rapidos (1146)

**Lo que pidio el owner.** Una captura del final del Dashboard de "Gestion del Personal": la fila de **ACCESO RAPIDO** (Base de Personal, Vacaciones, Permisos y Estados, Comunicacion) repetia el camino que ya hacen las 3 cards de arriba por su pie.

**Que se quito y que no.** El modulo de personal ya no pinta esa fila: se oculta la SECCION entera (con su titulo, no solo las cards; si no, queda el rotulo "Acceso rapido" sin nada debajo). El modulo de "Seleccion y Contratacion" conserva sus 3 accesos (Seleccion, Contratacion y Firma electronica), porque ese modulo si tiene vistas que sus cards no llevan. El oculto es con `display`, como el archivo ya oculta las filas de charts.

**Los numeros de la fila no se pierden.** El total (que decia "773 personas registradas") esta en la card "Total personal"; los permisos activos y los de vacaciones estan en la bajada de la card "Ausencias de hoy". Lo que si se pierde es el atajo a "Comunicacion": esa vista se sigue entrando por la pestana del modulo.

**Bateria.** 9/9 + 4 mordidas (nuevo, `main/test-gestion-humana-dashboard-sin-accesos.js`); 2 checks del test de modulos adaptados; bateria de Gestion Humana 22/22; barrido CJK/EOL 0.

Entorno - la bateria global vuelve a 100 verdes (1147)

**Lo que pidio el owner.** "Repara los 3 tests rojos del entorno y vuelve a ejecutar la bateria global." Los tres rojos llevaban varias rondas ahi, documentados como "de entorno" sin reparar: uno por el Python embebido y dos por el binding nativo de `@napi-rs/canvas` que necesita `pdfjs-dist`.

**Al Python embebido le faltaba la biblioteca estandar.** En la distribucion *embeddable* de Python la stdlib **no esta suelta en disco**: viaja comprimida dentro de `python311.zip`, en la raiz del interprete. Ese archivo nunca se habia copiado, asi que el interprete arrancaba pero no podia importar nada: el guard `pythonTieneDependencias` (`main/python-deps.js`) reportaba `SIN_DEPENDENCIAS` aunque `Lib\site-packages` tuviera `pandas` y `openpyxl` instalados, y el error que veia era de codificacion (`codigo null`), no de paquete. El arreglo: del zip oficial `python-3.11.9-embed-amd64.zip` se extrajo **solo** `python311.zip` (4.285.636 B) a `Portear/python-embed/`. La prueba: `python.exe -c "import pandas, openpyxl, encodings"` da pandas 2.2.3, openpyxl 3.1.5 y encodings OK (las dos del paquete y una de la stdlib: si el zip falta, la tercera falla). Esa carpeta esta en `.gitignore`: **no entra al commit**, viaja al instalador por `build.extraResources`, y en cada maquina nueva hay que correr `scripts\prepare-python-embed.bat` una vez.

**El binding nativo que PDF.js necesita en Node.** `pdfjs-dist` usa `DOMMatrix`, y en Node eso solo existe si esta `@napi-rs/canvas`. En esta maquina el paquete no estaba instalado en la raiz (solo anidado bajo `pdfjs-dist/node_modules/`), asi que el test de plantillas se caia al generar el PDF. Se instalo y **se declaro como dependencia directa** (`dependencies`, no de desarrollo): `main/gh-render-plantilla.js` lo usa en el **proceso principal** de la app, no en un test. `build.asarUnpack` ya cubria `**/node_modules/@napi-rs/canvas*/**`, asi que el binding nativo sigue saliendo del instalador.

**Bateria.** Los 3 reparados, uno por uno: `test-python-deps-guard-986.js` 18/18 + 5 mordidas, `test-scripts-batch-1085.js` 19/19 + 10/10 mutaciones, `test-plantillas-editar.js` 52/52 (el PDF se genera, se aplican los 8 datos y quedan verificados dentro). Bateria global: **100 verdes / 0 rojos** (antes 97/3). Barrido CJK/EOL: 0.

**Lo que NO se hizo.** No se toco codigo de la app: el commit 1147 es **solo** `package.json` + `package-lock.json`.

Gestion Humana - la baja logica con motivo y el modal que ya no se cierra solo (1153)

**Lo que pidio el owner.** Dos pedidos el 3-dic-2026: (1) borrar un aspireante dejando el registro del motivo de manera controlada; (2) implementar la baja logica con motivo obligatorio, autor, fecha y restauracion. Y despues, en la misma jornada: "estaba editando para ingresar un nuevo aspireante y se me cerro el modal".

**La baja logica.** El borrado era fisico y sin motivo (`DELETE FROM sel_eventos` + `DELETE FROM sel_aspirantes`, con `ON DELETE CASCADE`). ST-09 no define borrado logico: se le propusieron dos caminos y el owner eligio la baja logica sobre la misma tabla. Tres columnas nuevas (`eliminado_en`, `eliminado_por`, `motivo_baja`) con sus tres `ALTER TABLE` idempotentes; el motivo se guarda combinado (`motivo + ': ' + detalle`) y el evento `baja` conserva el texto completo aunque la fila se limpie al restaurar; el autor sale de la sesion (`validateSession` de `main.js`) y sin token valido queda `null` (la UI dice "sin autor registrado", no inventa un nombre); el log nunca imprime el motivo. El canal nuevo `restaurarAspirante` lleva el bridge de 9 a 10 canales, y un dado de baja no se edita, no avanza, no recibe observaciones ni proximo contacto, el import no lo resucita y el export lo excluye.

**El bug que hacia inalcanzable la feature.** El clic del menu de 3 puntos pasaba `btn.getAttribute('data-selg-accion')` (la cadena "menu") donde `_menuFila` espera el id del aspireante: el menu nunca abria. Corregido a `data-id`, con check de DOM montado y mordida que lo deshace. Sin ese fix, "Dar de baja" no se podia usar desde la tabla.

**Por que se cerraba el modal (la leccion de la ronda).** El owner perdio un formulario entero sin saber por que. Verificado en la app real con clics y teclas de verdad, cierran el modal y descartan lo escrito: (a) el clic en la zona oscura por fuera del cuadro, (b) un arrastre que empieza en un campo y termina afuera — el caso mas frecuente: seleccionar texto y que el mouse se escape — y (c) Escape. La causa es una sola: `backdrop.onclick = function (e) { if (e.target === backdrop) cerrar(); }`. En el caso del arrastre, el `click` se dispara en el ancestro comun del mousedown y el mouseup, que es el backdrop: el handler lo toma como "clic afuera" y cierra. El patron NO es de esta ronda (el modal de nuevo aspireante no se toco) y sigue vivo en otros modulos.

**El arreglo.** Los 7 modales de la vista preguntan antes de cerrar (clic por fuera, arrastre, X, Cancelar y Escape): "¿Cerrar el formulario? Si escribiste algo, se va a descartar.", con "Seguir editando" y "Cerrar sin guardar". Guardar cierra directo y Escape con una pregunta abierta cierra la pregunta, no el formulario. El owner eligio "siempre pregunta antes de cerrar" y solo en Seleccion y Contratacion.

**La trampa propia de la jornada.** Al cerrar la instancia de prueba de Electron se filtro por hora de arranque y se mato la app del owner, que habia reabierto 5 minutos antes. La base no sufrio (verificado sobre una copia: `integrity_check: ok`), pero la app quedo cerrada. Queda como trampa 307: los PIDs de tu instancia se anotan al lanzarla y se matan por PID.

**Bateria.** Test propio 219/219 checks + 25 mordidas (las 3 nuevas: el clic por fuera vuelve a cerrar, Esc vuelve a cerrar, la pregunta no ofrece "Seguir editando"); los otros tests del modulo 41/41, 23/23 y 35/35; bateria global 102 verdes / 0 rojos; barrido CJK/EOL 0; app real por CDP con los 5 escenarios del cierre y la baja completa (7 -> 6 activos, "Dados de baja (1)", restaurar -> 7 y 0 bajas).

**Lo que NO se hizo.** El arreglo del modal es solo de Seleccion y Contratacion: el mismo `backdrop.onclick` sigue en vacaciones, permisos, contratacion, documentos y ausentismo, donde un clic por fuera sigue descartando lo escrito.

Gestion Humana - el expediente y los modales por encima del header (1155)

**Lo que pidio el owner.** El 3-dic-2026, con la captura de su app real: "tengo un problema el modal aparece pero mal ubicado, ajustalo para que quede bien centrado". La tarjeta del expediente se veia cortada arriba por el header de la app y pegada al borde superior.

**El diagnostico, medido en la app real.** Eran dos problemas distintos y ninguno era de la ronda anterior. (1) El expediente vivia dentro del contenedor del modulo (`#gh-shell`, `position:absolute; z-index:1`), que es un contexto de apilamiento: el header de la app (`z-index: 200002`) se pintaba encima y le tapaba los primeros 57 px; medido con `elementFromPoint` sobre el borde superior de la tarjeta, devolvia el titulo de la app. Los modales si vivian en `document.body`, pero con `z-index: 9500`, tambien por debajo del header. (2) El overlay solo centraba en horizontal (`margin: 0 auto`): la tarjeta arrancaba pegada arriba, en y=24 sobre una ventana de 780 px.

**El arreglo.** El expediente se crea ahora en `document.body` (`_panelExpediente()`, una sola vez y se reutiliza) con `z-index: 200004`, y los modales pasan a `200006`: por encima del expediente, del header (200002) y de su franja de hover (200003). El overlay centra con `display:flex` + `margin:auto` en la tarjeta, que centra cuando cabe y arranca arriba cuando no cabe (con `align-items:center` un formulario mas alto que la ventana se corta por los dos lados y el tope queda inalcanzable). Se declaro `.selg-exp[hidden] { display:none }` porque el `display:flex` de autor pisa el `[hidden]` del navegador, y `width:100%` en la tarjeta porque en flex el ancho se ajustaba al contenido (946 px en vez de 1120).

**Verificacion.** App real (instancia de prueba, 1920x780 con el header desplegado): tarjeta en y=130 de 780, ancho 1120, y el header por detras del fondo oscuro en los tres puntos medidos; el modal abierto encima del expediente se ve arriba de todo y la pregunta de cierre encima del modal; ventana angosta (900x700) con el drawer igual que antes; ventana baja (420 y 480 px) con la tarjeta arrancando arriba y el overlay desplazable. Test propio 229/229 checks + 30 mordidas (las 5 nuevas: el expediente vuelve al contenedor, vuelve a quedar bajo el header, pierde el ancho, deja de centrarse y el oculto se pinta); bateria global 102 verdes / 0 rojos; barrido CJK/EOL 0.

**Lo que NO se hizo.** El modulo de Contratacion usa su propio fondo de modal (`.ct-modal-backdrop`, `z-index: 9999`): no se toco en esta ronda. El push no esta autorizado.

Evaluacion de la Salud - el certificado de aptitud del PDF se lee completo y avisa dentro del modal (1159)

**El formato de la IPS cambio y el extractor seguia leyendo el viejo.** El certificado real de Comfamiliar cambio de forma: el rotulo de la fecha quedo sin los dos puntos y con el valor varias lineas mas abajo; el tipo de evaluacion paso a CASILLAS; el nombre y la cedula quedaron en la misma linea; y el concepto cambio de rotulo. El extractor, que solo conocia el formato viejo, leia 3 de los 8 campos bien, 4 vacios y 1 CONTAMINADO: el nombre se tragaba el "DOCUMENTO: CC ..." porque la regex era codiciosa. Lo que mas duele de un extractor roto no es el campo vacio: es el campo LLENO con basura, que se guarda sin que nada lo frene.

**La regla que quedo.** Un dato que no se puede leer se deja VACIO y se reporta en `faltantes`: la vista lo dice ("Falta revisar: ..."). Y el tipo de evaluacion se lee de la CASILLA marcada: si hay 0 marcas o mas de una, queda vacio. Nunca adivina. La IPS escribe las casillas como "[X] Ingreso [ ] Periodica", y "la primera linea que mentions una opcion" no es una casilla marcada.

**El toast que no avisaba.** El mensaje "Datos leidos del PDF" salia como un toast flotante con las clases `emo-toast` / `emo-toast--ok`, pero la hoja del modulo define `emo-kair-toast` / `emo-kair-toast--ok`: las clases nunca coincidieron y el mensaje salia como texto suelto, sin fondo ni sombra, encima del pie del modal y afuera de la tarjeta. Y como el aviso vivia fuera del modal, se perdia en cuanto el usuario hacia otra cosa. El arreglo: el mensaje se pinta DENTRO del modal, en una caja al lado del boton de adjuntar, con el tono (info / warn / err) y sin toast.

**La trampa de la maqueta.** La maqueta visual (el DOM real montado con jsdom + la hoja real) no serializa el estado que el JS deja en los inputs: los valores se pasan a atributo a mano antes de escribir el HTML. Sin eso, la maqueta muestra campos vacios y parece un bug que no existe.

Bateria. Test propio nuevo 59/59 checks + 13 mordidas (las mordidas deshacen el aviso, el concepto y el mensaje flotante); los otros tests del modulo 114/114 y 96/96; bateria global 199 verdes con los mismos 4 "con fallos" de siempre; barrido CJK/EOL 0; el PDF real del owner por el handler real con 8/8 campos y `faltantes` vacio.

Evaluacion de la Salud - el certificado de otra empresa no se guarda en esta (1160)

**El certificado de otra empresa se archivaba como si fuera de esta.** El extractor ignoraba la seccion "2. DATOS DEL EMPLEADOR" del PDF (que si dice a que empresa pertenece el trabajador) y la tabla guardaba `empresa_id` = la empresa ACTIVA. El registro moria en silencio: el reporte contaba un certificado de un trabajador ajeno como si fuera propio, y no habia ningun aviso. En 3.1.6 (remisiones) el problema es aun mas explicito: `remisionUtils.forceAfiliacion` PISA la afiliacion que lei del PDF con la empresa que el usuario selecciono. El caso ya estaba resuelto en otro modulo (ausentismo, el modal "Empresa Diferente"), asi que el patron existia: lo que faltaba era aplicarlo.

**La trampa de comparar razon social por tokens.** La primera version comparaba los nombres por token comun y daba "EMPRESA DEMO" y "OTRA EMPRESA" como **la misma empresa**: las dos tienen el token "EMPRESA". Lo cazó el check B2 del test propio (el que compara nombres que se parecen a proposito: "ASEL" contra "ASEPLUS"). El arreglo: una lista de palabras que NO distinguen una empresa de otra (EMPRESA, SERVICIOS, GRUPO, SOCIEDAD, COOPERATIVA...), los sufijos societarios aparte (S.A.S., LTDA, CIA) y un minimo de 4 letras para que un token coincidente pruebe algo ("EST" en "TEMPOACTIVA EST SAS" no prueba nada).

**La base de personal es la fuente de verdad, no el PDF.** La app NO guarda el NIT de las empresas (`companies` solo tiene `company_key` y `display_name`), asi que el NIT del PDF no sirve para comparar y no se copia a ningun campo. Lo que si existe es `base_personal`, con `empresa_id` y `empresa_usuaria`: ahi se ve en que empresas esta registrado el trabajador y si esta en mision con la empresa activa. Por eso el orden es: primero la base, y el PDF solo cuando la base no dice nada. Y por eso un trabajador en mision NO se bloquea: su `empresa_usuaria` es la empresa activa.

**El bloqueo va en el puente, no solo en la vista.** El boton "Guardar y Archivar" queda apagado y el aviso vive dentro del modal, pero el puente TAMBIEN rechaza el guardado con `EMPRESA_DISTINTA`: un boton deshabilitado es una barrera de UI, no una regla de negocio, y el canal se puede llamar desde otro lado.

**La regla del nombre.** Un nombre de empresa se compara por tokens, no por igualdad, y las palabras genericas se descartan. La prueba que hay que escribir no es "el mismo nombre da el mismo resultado" (eso lo da cualquier codigo): es "DOS NOMBRES DISTINTOS que se parecen dan resultados distintos" ("ASEL" contra "ASEPLUS", "EMPRESA DEMO" contra "OTRA EMPRESA").

Bateria. Test propio nuevo 46/46 checks + 8 mordidas (6 del puente + 2 de la vista), con la vista montada en un DOM real; los otros tests del modulo 114/114, 59/59 y 96/96; bateria global 203 tests, 199 verdes con los mismos 4 "con fallos" de siempre; barrido CJK/EOL 0; el PDF real del owner por el handler real con 10 campos leidos y "ASEPLUS CARIBE S.A.S" sin el NIT; maqueta visual con el aviso rojo dentro del modal y el boton apagado.

Plan de Trabajo Anual y Rendicion de Cuentas - los errores de consola (1161)

**Las hojas que se pedian en /C:/assets.** El owner pego el registro de la consola y habia cinco lineas `Failed to load resource: net::ERR_FILE_NOT_FOUND` con la ruta `/C:/assets/css/google-fonts.css` y `/C:/assets/css/font-awesome.min.css`. Los portales del Plan y de Rendicion se cargan con `fetch` y se meten en la pagina con `innerHTML`: quedan en el DOCUMENTO PRINCIPAL, asi que sus rutas relativas se resuelven contra la RAIZ de la app y no contra su propia carpeta. Con `../../../assets/css/x.css` el navegador subia tres niveles por encima de la raiz de la app. La misma trampa estaba en `inducciones-view.html` y en el cargador generico de vistas del renderer, que copiaba al documento principal el `href` YA RESUELTO de las hojas.

**La ruta de un HTML depende de donde se inyecta.** En el documento principal es `assets/...`; en un iframe o en una ventana propia es `../../../assets/...` y NO hay que tocarla. Por eso un HTML que se usa de las dos maneras (el `informe-pri-builder.html` se inyecta en el portal de Ausentismo y tambien se abre en su propia ventana) NO se puede arreglar en el archivo: se arregla en el punto de carga, resolviendo la ruta contra la URL del PROPIO archivo (`new URL(ruta, urlDelArchivo)`). Ese es el `resolverUrlContraArchivo` que se agrego al renderer.

**El nombre del archivo del plan estaba inventado.** El guardado armaba el nombre a mano (`GI-FO-045 PLAN DE TRABAJO ANUAL {año} SST.xlsx`), pero el archivo del cliente es `GI-FO-045 PLAN DE TRABAJO ANUAL 2026 SST.xls`: ese `.xlsx` nunca existio. El proceso principal respondio "Archivo no encontrado" y, como la promesa no tenia `catch`, salio `Uncaught (in promise) Error: Archivo no encontrado` en la consola MIENTRAS el cambio del usuario se perdia en silencio. Ahora el guardado usa el nombre real del archivo (el que ya se leyo), atrapa el fallo y el aviso dice el motivo.

**Un `.xls` no es un `.xlsx` con otro nombre.** El que escribe es ExcelJS, y ExcelJS solo entiende `.xlsx`: con un `.xls` la lectura reventaba con un error de zip que no le decia nada a nadie. Ahora el proceso principal lo dice antes de tocar el archivo, con el mismo texto que usa el handler de capacitaciones. La reparacion automatica del plan (que deshace merges B:C) solo se intenta con un `.xlsx`: con un `.xls` no hay nada que reparar y el aviso "Auto-repair omitido" asustaba sin motivo.

**Un `<script>` con innerHTML no se ejecuta; un `<link>` si se pide.** Por eso el que ensucia la consola es el link, y por eso el script que el HTML trae inerte no es ningun problema: el componente lo carga aparte con la ruta buena.

Bateria. Test propio nuevo 24/24 checks + 11 mordidas (el JS real del modulo ejecutado en un vm: el nombre real del archivo, el catch, el motivo del aviso, la reparacion solo con .xlsx; el guard de main.js; las rutas de los 4 HTML; y el resolver del renderer EJECUTADO, comprobando que lleva la hoja a la raiz de la app); verificacion de links: 12 links resueltos contra disco, 0 rotos; bateria global 204 tests, 200 verdes con los mismos 4 "con fallos" de siempre; barrido CJK/EOL 0 (8 archivos, cada uno con su EOL: renderer.js sigue en CRLF).

Perfil de Cargo y Profesiograma - la portada "Inicio" se quita (1162)

**La primera pestaña no era una pantalla, era un indice.** El 3.1.3 abria con una pestaña "Inicio" (hero "Profesiograma GI-FO-047", franja de 6 KPIs y 6 tarjetas). Las 6 tarjetas repetian una por una las 6 pestañas de la barra de arriba, con su mismo texto: la portada no proponia datos propios, senalaba la barra de pestañas. El owner la quito porque "no es funcional ya que no concluye para la toma de decisiones".

**Quitar una vista es mas que borrar un bloque de HTML.** En esta ronda se fueron: la pestaña, el bloque `#view-home` (hero, franja de KPIs y rejilla de tarjetas), la etiqueta `home` del mapa del breadcrumb, el `state.view` inicial, la funcion `renderKpis()`, el `state.kpis`, el wiring de las tarjetas y del boton del hero, y el retorno a la portada despues de importar. El modulo ahora abre **directo en la Matriz de Examenes** (que es adonde apuntaba el boton de la portada) y el breadcrumb arranca en "Matriz de Examenes".

**Los numeros no se pierden: se mudan.** Los tres KPIs que el owner si usaba (cargos, tipos de examen y vacunas) ya vivian en los badges de sus pestañas: `loadKpis()` seguia llenandolos y ahora es lo unico que hace. Los tres que solo existian en la portada (grupos ocupacionales, examenes de ingreso, vacunaciones requeridas) no estaban en ninguna otra parte de la app: se anotaron en el historial y se quitaron. Un KPI que no vive en ningun lado no es informacion, es adorno.

**Los tests que estaban escritos contra la portada se actualizan, no se borran.** `test-premium-v2.js` contaba 7 pestañas: ahora exige que la pestaña "Inicio" NO exista y que sean exactamente 6. `test-profesiograma-explorer.js` buscaba la tarjeta "Perfiles de Cargo" del home: ahora exige que el explorer se entre por su TAB (con el cableado en el JS). Un test que se borra porque la pantalla se fue se lleva la cobertura con el; uno que se actualiza sigue vigilando lo que importa.

**El CSS que queda sin uso se deja quieto.** Las reglas `.hero`, `.kpi-strip` y `.module-card` viven en el `<style>` del propio visor y el test del modulo exige que conserven `background: var(--bg-card)`: borrarlas rompe el test sin ganar nada. El sello del modulo paso a `PCP-20261204-v2-sin-inicio` en los tres sitios (el script del visor, el iframe del componente y el `index.html`).

Bateria. Test propio nuevo 28/28 checks + 17 mordidas; los otros tests del modulo 40/40 y 20/20; barrido CJK/EOL 0 (8 archivos, todos LF); revision visual real del visor (servido por http y abierto en el navegador): abre en "Matriz de Examenes", 6 pestañas, sin hero ni KPIs ni tarjetas, el breadcrumb cambia al cambiar de pestaña y el explorer sigue entrando por su pestaña. Batería global: **205 tests, 201 verdes** (los mismos 4 "con fallos" de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos).

Evaluacion y Seleccion de Proveedores - el modal "Nuevo Asociado" vuelve a su lugar (1163)

**El modal se dibujaba fuera de la ventana.** El modulo mudaba sus capas (overlay y avisos) al `<body>` y les ponia `evs-scope` A SI MISMAS. El CSS del modulo es scopeado por descendiente (`.evs-scope .evs-overlay{position:fixed;...}`), asi que el overlay dejaba de aplicarsela su propia regla: perdia `position:fixed`, el fondo oscuro y el centrado. Como bloque normal al final del `<body>` (despues del contenedor de la app, que ocupa toda la ventana), el modal quedaba ABAJO A LA IZQUIERDA, tapando el pie: eso era la captura del owner.

**El "Cancelar" no cerraba nada.** `closeOverlay(id)` hacia `$("#" + id)` sin normalizar el prefijo del modulo, y los botones del markup usan `data-close="modal-asoc"` (el id real es `evs-modal-asoc`). `getElementById` devolvia `null` y el clic moria con `TypeError: Cannot read properties of null (reading "classList")`. El mismo fallo estaba en el cierre que se hace despues de guardar: el dato se guardaba, pero el modal no se cerraba y la tabla no se refrescaba.

**El formulario nuevo salia en rojo antes de escribir nada.** `abrirModalAsoc()` validaba antes de abrir. Un asociado nuevo mostraba "El nombre es obligatorio" y "El NIT es obligatorio" con los bordes en rojo y el boton Guardar apagado. Ahora el formulario abre limpio y los errores se revelan cuando el usuario pulsa Guardar (marcando los campos y avisando que falta); el boton ya no se apaga, porque un boton apagado sin explicacion no dice nada.

**El scope tiene que ser un ancestro, nunca el mismo elemento.** Ese es el fondo del bug: un selector de descendiente (`.evs-scope .evs-overlay`) no puede casar con el propio elemento que lleva la clase. Mudar una capa al `<body>` y ponersela encima rompe todas las reglas que dependan del scope. Las capas se quedan dentro de `.evs-scope` (el `position:fixed` sobrevive: ningun ancestro del modulo crea bloque contenedor) y se siguen registrando para retirarlas al navegar. De paso se arreglo el contenedor de avisos, que estaba roto por lo mismo: `.evs-scope .evs-toasts{position:fixed;right:20px;bottom:20px}` (los avisos salian en el flujo, no en la esquina inferior derecha).

**El mismo patron esta en el 3.1.4, pero ahi no duele.** `evaluaciones-medicas-v2.js` tambien muda capas al `<body>` poniendoles `emo-scope` encima, pero sus modales usan la clase `emo-kair-overlay`, que nunca se muda, y su CSS no depende de ella. El que sufria el bug era el modulo cuya clase del overlay SI estaba en la lista de mudanza.

Bateria. Test propio nuevo 19/19 checks + 11 mordidas (dos de ellas EJECUTAN el codigo real en un `vm`: `closeOverlay` con los dos ids, y `validarFormAsoc` en silencio y al revelar); los otros tests del modulo 66/66 y 22/22 mordidas; el check de la 771 ("mueve overlays y avisos al <body>") se actualizo al invariante nuevo; barrido CJK/EOL 0; revision visual con el codigo real (modal centrado, fondo oscuro, formulario limpio al abrir y "Cancelar" cerrando sin errores). Batería global: **206 tests, 202 verdes** (los mismos 4 con fallos de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos).
Remisiones Medicas - el extractor ya lee el PDF de concepto medico ocupacional (1164)

**El PDF si se leia; el extractor no.** El owner reporto el error ("Los datos extraidos no son validos. Verifique el PDF.") salia al elegir el PDF de Comfamiliar Atlantico. El lector de PDF devolvia sus 2 432 caracteres sin problema: el que no sabia leerlo era el extractor. Ese PDF viene en una TABLA DE DOS COLUMNAS, asi que el rotulo y el valor caen en RENGLONES DISTINTOS: "FECHA DE ATENCION" en un renglon y "24/11/2026" dos renglones mas abajo. Los cuatro extractores buscaban "rotulo: valor" PEGADOS, de modo que la fecha de atencion salia VACIA y `validateCriticalData()` (que solo exige `No. Identificacion` y `Fecha de Atencion`) rechazaba el PDF entero. El guard no distinguia "este PDF no se puede leer" de "a este PDF le falta un campo": por eso el mensaje era el mismo para cualquier PDF y no decia nada.

**Los otros campos que salian mal (medidos uno por uno).** `Cargo` vacio (el `$` del patron era el fin del ARCHIVO, no el del renglon); `Evaluacion Ocupacional` vacio (el tipo viene en CASILLAS, en el renglon siguiente); `Concepto Medico` = `NINGUNO` (el rotulo va con TILDE: "Concepto Medico"); `Incluir SVE` = `NINGUNO` (el valor esta en el renglon siguiente); `Estado civil` = "SOLTERO ETNIA: MESTIZO DISCAPACITADO: NO" (se comia el renglon); `Afiliacion` = "USUARIA (EN MISION): NIT:" (agarraba "Empresa usuaria" en vez del empleador). El unico campo que salia bien era la cedula, y de casualidad: la lista "DOCUMENTO: CC 1002014656" esta en un solo renglon.

**La ventana acotada.** La regla que salva estos PDF: el valor de un rotulo puede estar en el MISMO renglon o en alguno de los siguientes. Se busca con una VENTANA (el renglon del rotulo y los que siguen), y la ventana se CORTA en el siguiente rotulo ("DATOS DEL PACIENTE", "FECHA DE NAC") para no confundir la fecha de atencion con la de nacimiento. Nunca se mira el documento entero: un patron `[sS]*?` sin corte se traga media pagina y el dato que sale es de otro campo.

**El tipo de evaluacion viene en casillas.** El PDF trae "TIPO DE EVALUACION REALIZADA" y, en el renglon siguiente, la lista de opciones con una marcada ("X Ingreso Periodica programada Cambio de ocupacion..."). Se lee la casilla marcada; si hay CERO o MAS DE UNA, queda VACIO: un tipo de evaluacion inventado se guardaria en el Excel de control sin que nada lo frene (mismo criterio que el lector del certificado del 3.1.4).

**El encabezado no es el valor.** El documento se titula "6. CONCEPTO MEDICO OCUPACIONAL" y el concepto de verdad va unas lineas mas abajo como "Concepto Medico: Sin restricciones para el cargo". Un patron `Concepto\s*Medico[:\s]*(...)` sin tilde no encuentra el segundo (y con tilde encuentra el primero). Por eso el rotulo exige los dos puntos y mira que el valor no sea "OCUPACIONAL".

**El `$` es el fin del archivo salvo que digas lo contrario.** En `Cargo[:\s]*([^:\n]+?)(?=\s*Fecha\s*de|$)` el `$` se refieria al FIN DEL ARCHIVO: como el PDF seguia con mas lineas, el patron no cerraba y el cargo nunca se leia. Con la flag `m`, el `$` es el fin del RENGLON y el cargo sale. El mismo `$` sin `m` hacia que "Incluir SVE" (cuyo valor esta en el renglon siguiente) saliera vacio.

**Un error de validacion tiene que nombrar el campo que falta.** "Los datos extraidos no son validos. Verifique el PDF." no deja hacer nada: el owner no sabe si el PDF estaba danado, mal escaneado o si a la app le faltaba algo. Ahora el mensaje dice "falta Fecha de Atencion", y el metodo `camposCriticosFaltantes()` es el que sabe la lista (la misma que usa el guard).

Bateria. Test propio nuevo 33/33 checks + 8 mordidas (el codigo REAL de `utils/remisionUtils.js` cargado en una caja de arena y corrido contra el TEXTO REAL del PDF que fallo, mas el `main.js` real); los otros tests del modulo 77/77; barrido CJK/EOL 0 (`utils/remisionUtils.js` sigue en CRLF, `main.js` y el test en LF); el PDF real del owner por el extractor real: 20 campos, la validacion critica verde y la fecha 2026/11/24. Bateria global: **207 tests, 203 verdes** (los mismos 4 con fallos de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos).
Remisiones Medicas - la ficha del 3.1.6 ya se ve como el resto de la app (1165)

**El volcado plano de veinte cajas.** El owner miro el 3.1.6 (Nueva Remision) y dijo que el aspecto visual es "muy antiguo, no esta en ritmo con el estilo moderno de la app". Los datos del PDF salian como un volcado plano: VEINTE cajas con el rotulo en MAYUSCULAS y el valor debajo, y los textos largos (los examenes y las recomendaciones) apretados en media columna, en negrita y en mayusculas: ilegibles. El registro de actividad era una lista de cajas con borde de color a la izquierda. Y el modulo arrastraba la paleta vieja (#2456d6, #eef1f7, Segoe UI): por eso se veia de otra app.

**La ficha del trabajador.** La tarjeta de datos se reescribe como ficha: portada oscura con el trabajador (el nombre como nombre propio, "CC - edad - sexo - estado civil", el estado del concepto como chip de color y la fecha de atencion), TRES indicadores (tipo de evaluacion, cargo y empresa) y bloques con lo que el PDF dice ("Identificacion", "Concepto medico", "Examenes realizados", "Recomendaciones laborales" y "Otros datos del PDF"). Los textos largos son texto y no caja, y las recomendaciones salen como vinetas (el PDF mete dos recomendaciones en un solo tramo, asi que cada trozo se parte otra vez por punto-seguido-de-mayuscula). El registro de actividad paso a LINEA DE TIEMPO: punto de color, mensaje, etiqueta y hora.

**Presentacion no es dato.** `humanizar()` solo cambia COMO SE MUESTRA: lo que lleva numeros no se toca, las siglas (EPS, ARL, SVE, SG-SST) se respetan, "S.A.S." sobrevive porque la palabra se separa de su puntuacion antes de compararse, la razon social se muestra como la escribio la empresa (`KPIS[].crudo`) y el nombre propio se capitaliza (`nombrePropio()`). El valor guardado y el del informe Word NO cambian.

**El dato que faltaba (lo encontro el test).** La ficha mostraba el RESUMEN del concepto (el chip "Sin restricciones") pero NO el texto literal ("Sin restricciones para el cargo"): el dato se perdia en la pantalla. Ahora el bloque "Concepto medico" abre con la conclusion de la IPS destacada ("CONCEPTO DE LA IPS - Sin restricciones para el cargo") y abajo van las restricciones. De paso se definiio `--remenv-line-soft`, que estaba USADO y NUNCA DEFINIDO: el separador de las filas no se dibujaba y nadie lo notaba.

**La portada necesita su propio token.** La paleta del modulo quedo alineada con la canonica de la app (#2057b8, #fbfcfb, #14213d, #e8ebee, DM Sans / Manrope, radio 20 px), pero la portada oscura usa tokens propios (`--remenv-hero-bg`, `--remenv-hero-ink`, `--remenv-hero-muted`): en modo oscuro `--remenv-blue-ink` se aclara y dejaria el texto blanco ilegible. El sello paso a `REM-20261204-v3-ficha-moderna` SOLO en el CSS y el JS del modulo (el `restricciones-medicas-logic.js` no cambio y conserva el suyo).

Bateria. Test propio nuevo 30/30 checks + 9 mordidas (el COMPONENTE REAL montado en un DOM real (jsdom), alimentado con los DATOS REALES del PDF del owner y con la hoja real: se mira lo que queda armado, no lo que dice el codigo); los otros tests del modulo 77/77; barrido CJK/EOL 0; revision visual real (jsdom + componente real + hoja real + datos reales, servida por http y abierta en el navegador) en claro y en modo oscuro. Bateria global: **208 tests, 204 verdes** (los mismos 4 con fallos de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos).
Gestion Integral - el plan .xls del cliente se trabaja sobre una copia .xlsx verificada (1166)

**El problema que quedo abierto.** El plan del cliente es un .xls (BIFF8) y el que escribe es ExcelJS, que solo entiende .xlsx. En la 1161 el proceso principal rechazaba el archivo con un motivo entendible, pero convertir el archivo del cliente deformaria el documento oficial: no habia salida buena. Y el plan SI se leia bien (el lector es SheetJS, que entiende BIFF8), asi que el usuario veia su plan en pantalla y sus cambios se perdian.

**La decision del owner.** No convertir el archivo del cliente: trabajar sobre una COPIA .xlsx en la misma carpeta y dejar el .xls intacto como documento oficial. Y la copia se VERIFICA antes de usarla.

**Lo que se midio con el .xls real.** "GI-FO-045 PLAN DE TRABAJO ANUAL 2025 SST.xls" (285 696 B, BIFF8): 1 hoja, A1:Y308, 5 602 celdas de las que 900 tienen dato, 251 formulas, 21 merges, anchos y alturas. Conversion con SheetJS: 0 diferencias de valor, 0 de formula, 0 celdas perdidas, los 21 merges intactos. Y despues del guardado con ExcelJS: 0 diferencias y las 251 formulas siguen ahi.

**Lo que NO viaja.** El FORMATO: fuentes, rellenos y bordes. La version de SheetJS que usa la app no escribe estilos, asi que la copia tiene los datos pero se ve mas pelada. Convertir con el Excel instalado (COM) daria la fidelidad visual completa, pero exige que el cliente tenga Excel y puede colgarse con dialogos: la app no puede depender de eso.

**La conversion y su verificacion.** Cinco helpers nuevos en el main.js: `rutaCopiaXlsxPlan`, `celdasConDatoDePlan`, `verificarCopiaPlan` (compara hojas, valores, formulas y merges), `convertirPlanXlsACopia` (convierte, verifica y BORRA la copia si la verificacion falla) y `elegirArchivoPlan`. El handler ya no rechaza el .xls: crea la copia al lado, la verifica y guarda en la copia; el .xls no se toca. Si la verificacion falla no se guarda nada y el motivo dice que se perdio. El segundo guardado reutiliza la copia.

**La app sigue sobre la copia.** Al detectar los archivos del plan, si estan los dos gana el .xlsx (si no, el usuario veria el plan viejo y creeria que el cambio se perdio). Tras guardar, la interfaz apunta a la copia y se lo avisa. Y la reparacion (que deshace los merges B:C de un guardado anterior) usa ahora el hermano .xls como plantilla: es el mismo plan del mismo ano; la de utils/ es del 2025 y sus filas no coinciden con las del cliente.

**El test de la 1161 se actualizo, no se borro.** Comprobaba que el proceso rechazara el .xls; esa regla ya no existe. Sus protecciones siguen valiendo contra el codigo que la reemplazo: ahora exigen que el handler lea la COPIA y que conserve la rama del .xls. Quedo 25/25 checks + 11 mordidas (estaba en 21/24 con una mordida vacia).

Bateria. Test propio nuevo 35/35 checks + 8 mordidas (el main.js REAL ejecutado en una caja de arena contra el .xls REAL: la copia se crea, la verificacion cuenta las 900 celdas, el .xls queda intacto byte a byte (sha256), la marca queda en la copia y no en el original, el segundo guardado reutiliza la copia y la interfaz real sigue sobre la copia; la verificacion tambien se prueba en contra: con una copia rota tiene que detectarlo y decir que le falta, y una conversion que no conserva los datos tiene que borrar la copia); los otros tests del plan 23/23 mordidas y 31/31; barrido CJK/EOL 0; sellos PLAN-20261128-v4-kpi-cards -> PLAN-20261204-v5-copia-xlsx y PLAN-20260916-v3-fullwidth -> PLAN-20261204-v4-copia-xlsx. Bateria global: **209 tests, 205 verdes** (los mismos 4 con fallos de siempre: `test-cache-bust-anexos-1083.js` [0/0], real y preexistente, y 3 falsos rojos del runner que cuentan las mordidas como checks rojos).


### 📦1167 · La Matriz de Exámenes: el aire entre las casillas I/P/R no estaba donde parecía

**El síntoma.** El owner miró la Matriz de Exámenes (3.1.3) y preguntó cuánto espacio había entre cada casilla de I, P y R, y cuánto mide la fuente de la columna Descripción. En la hoja hay una regla que parece la culpable: `.ipr-group { display: flex; gap: 4px; }`.

**Por qué se rompió (la regla era código muerto).** `.ipr-group` **nunca se usó**: la matriz no mete los tres chips en un grupo flex, sino que arma **una `<td>` por chip** (`<td><span class="ipr-cell">I</span></td>` y así). El aire que se veía en pantalla no venía de ese `gap` de 4 px sino del **padding de la celda** (`.data-table td { padding: 10px 12px }`): 12 px a la derecha de una celda + 12 px a la izquierda de la siguiente = **24 px** entre casillas. Con tres casillas por tipo de examen, cada tipo se comía 52 px de ancho (28 del chip + 24 de aire) y la matriz se salía de la pantalla.

**El arreglo y su trampa.** La regla nueva da a las celdas del chip un padding propio de 2 px (`td.ipr-td` y `th.ipr-th`): el aire baja a 4 px y la columna a 32 px. **La trampa es el encabezado**: las letras I/P/R viven en `<th>` con el mismo padding de 12 px, así que si se compacta solo la `<td>` del chip, la letra se queda donde estaba y el chip se va 10 px a la izquierda — se ve descentrado. Por eso el `<th>` lleva la misma clase. Y el chip, que es un bloque de 28 px dentro de una celda que puede estirarse, lleva `margin: 0 auto` para no pegarse al borde.

**Lo que aprendió el test.** Las dos primeras mordidas (quitarle la clase a la celda del chip y a la letra) **no muerden** si el test busca los elementos por la clase que está midiendo: al quitarla, la búsqueda devuelve `null` y el test revienta con un error en vez de **medir** que el padding volvió a 12 px. El test toma los elementos por **posición** en el DOM que él mismo arma, y así la mordida se ve en la medición y no en un error.
